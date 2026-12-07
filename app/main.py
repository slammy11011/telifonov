"""Сервер магазина «Телифонов»: API на FastAPI, SQLite или PostgreSQL."""
import os
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

import bcrypt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import delete, inspect, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine
from app.models import ContactRequest, LoginSession, Order, OrderItem, Product, User
from app.seed_data import PRODUCTS

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "public"
EMAIL_PATTERN = r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
MAX_PASSWORD_BYTES = 72
SESSION_DAYS = int(os.getenv("SESSION_DAYS", "7"))


def migrate_schema() -> None:
    """Adds new nullable or defaulted columns without replacing existing data."""
    additions = {
        "users": {
            "address": "VARCHAR(255)",
            "phone": "VARCHAR(30)",
        },
        "orders": {
            "status": "VARCHAR(20) NOT NULL DEFAULT 'new'",
            "address": "VARCHAR(255)",
            "phone": "VARCHAR(30)",
        },
        "order_items": {
            "product_name": "TEXT",
        },
    }
    with engine.begin() as connection:
        for table, columns in additions.items():
            existing = {column["name"] for column in inspect(connection).get_columns(table)}
            for name, definition in columns.items():
                if name not in existing:
                    connection.exec_driver_sql(
                        f"ALTER TABLE {table} ADD COLUMN {name} {definition}"
                    )
        connection.execute(
            text(
                "UPDATE order_items "
                "SET product_name = (SELECT products.name FROM products "
                "WHERE products.id = order_items.product_id) "
                "WHERE product_name IS NULL"
            )
        )


def init_db() -> None:
    """Создаёт таблицы, обновляет схему и заполняет пустой каталог."""
    Base.metadata.create_all(engine)
    migrate_schema()
    with SessionLocal.begin() as db:
        if db.scalar(select(Product.id).limit(1)) is None:
            db.add_all(
                [
                    Product(
                        name=name,
                        brand=brand,
                        diagonal=diagonal,
                        ram=ram,
                        memory=memory,
                        battery=battery,
                        price=price,
                        description=description,
                        image=image,
                    )
                    for name, brand, diagonal, ram, memory, battery, price, description, image in PRODUCTS
                ]
            )
        else:
            for item in PRODUCTS:
                db.execute(update(Product).where(Product.name == item[0]).values(image=item[8]))


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Телифонов API", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(request: Request, error: RequestValidationError):
    names = [part for part in error.errors()[0]["loc"] if isinstance(part, str) and part != "body"]
    detail = f"Некорректное значение поля «{names[-1]}»." if names else "Некорректный запрос."
    return JSONResponse(status_code=422, content={"detail": detail})


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    """Определяет пользователя по токену из заголовка Authorization: Bearer <токен>."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Требуется вход в аккаунт.")

    token = authorization[7:]
    expires_after = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=SESSION_DAYS)
    user = db.scalar(
        select(User)
        .join(LoginSession, LoginSession.user_id == User.id)
        .where(LoginSession.token == token, LoginSession.created_at > expires_after)
    )
    if user is None:
        raise HTTPException(status_code=401, detail="Сессия недействительна. Войдите снова.")
    return user


class RegisterData(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=2, max_length=50)
    email: str = Field(pattern=EMAIL_PATTERN, max_length=100)
    password: str = Field(min_length=8, max_length=MAX_PASSWORD_BYTES)


class LoginData(BaseModel):
    email: str = Field(max_length=100)
    password: str = Field(max_length=MAX_PASSWORD_BYTES)

    @field_validator("email", mode="before")
    @classmethod
    def strip_email(cls, value):
        return value.strip() if isinstance(value, str) else value


class OrderItemData(BaseModel):
    product_id: int = Field(ge=1)
    quantity: int = Field(ge=1, le=20)


class OrderData(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    items: list[OrderItemData] = Field(min_length=1, max_length=50)
    address: str = Field(min_length=8, max_length=255)
    phone: str = Field(min_length=5, max_length=30)


class ChangePasswordData(BaseModel):
    current_password: str = Field(min_length=1, max_length=MAX_PASSWORD_BYTES)
    new_password: str = Field(min_length=8, max_length=MAX_PASSWORD_BYTES)


class ContactRequestData(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=2, max_length=50)
    email: str = Field(pattern=EMAIL_PATTERN, max_length=100)
    message: str = Field(min_length=10, max_length=500)


def create_session(db: Session, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(token=token, user_id=user_id))
    return token


def model_dict(model) -> dict:
    return {column.name: getattr(model, column.name) for column in model.__table__.columns}


def format_timestamp(value: datetime | None) -> str | None:
    return value.strftime("%Y-%m-%d %H:%M:%S") if value else None


@app.get("/api/products")
def list_products(
    brand: str | None = None,
    limit: int = Query(default=100, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = select(Product).order_by(Product.id).limit(limit)
    if brand:
        query = query.where(Product.brand == brand)
    return [model_dict(product) for product in db.scalars(query).all()]


@app.get("/api/products/brands")
def list_product_brands(db: Session = Depends(get_db)):
    return db.scalars(select(Product.brand).distinct().order_by(Product.brand)).all()


@app.get("/api/products/{product_id}")
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Товар не найден.")
    return model_dict(product)


@app.post("/api/register", status_code=201)
def register(data: RegisterData, db: Session = Depends(get_db)):
    if len(data.password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise HTTPException(status_code=400, detail="Пароль слишком длинный: не больше 72 байт.")
    password_hash = bcrypt.hashpw(data.password.encode("utf-8"), bcrypt.gensalt()).decode("ascii")
    user = User(name=data.name.strip(), email=data.email.lower(), password_hash=password_hash)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Пользователь с такой почтой уже зарегистрирован.")

    token = create_session(db, user.id)
    db.commit()
    return {"token": token, "name": user.name}


@app.post("/api/login")
def login(data: LoginData, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    too_long = len(data.password.encode("utf-8")) > MAX_PASSWORD_BYTES
    password_ok = user is not None and not too_long and bcrypt.checkpw(
        data.password.encode("utf-8"), user.password_hash.encode("ascii")
    )
    if not password_ok:
        raise HTTPException(status_code=401, detail="Неверная почта или пароль.")

    token = create_session(db, user.id)
    db.commit()
    return {"token": token, "name": user.name}


@app.post("/api/logout")
def logout(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    db.commit()
    return {"ok": True}


@app.get("/api/me")
def get_profile(user=Depends(get_current_user)):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "address": user.address,
        "phone": user.phone,
    }


@app.post("/api/me/password")
def change_password(
    data: ChangePasswordData,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if len(data.current_password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise HTTPException(status_code=401, detail="Неверная почта или пароль.")
    if len(data.new_password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise HTTPException(status_code=400, detail="Пароль слишком длинный: не больше 72 байт.")
    if not bcrypt.checkpw(data.current_password.encode("utf-8"), user.password_hash.encode("ascii")):
        raise HTTPException(status_code=401, detail="Неверная почта или пароль.")

    user.password_hash = bcrypt.hashpw(
        data.new_password.encode("utf-8"), bcrypt.gensalt()
    ).decode("ascii")
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    db.commit()
    return {"ok": True}


@app.post("/api/contact", status_code=201)
def create_contact_request(data: ContactRequestData, db: Session = Depends(get_db)):
    request = ContactRequest(
        name=data.name,
        email=data.email.lower(),
        message=data.message,
    )
    db.add(request)
    db.commit()
    return {"ok": True, "id": request.id}


@app.get("/api/orders")
def list_orders(user=Depends(get_current_user), db: Session = Depends(get_db)):
    orders = db.scalars(
        select(Order).where(Order.user_id == user.id).order_by(Order.id.desc())
    ).all()
    result = []
    for order in orders:
        items = db.execute(
            select(OrderItem.product_name, OrderItem.product_id, OrderItem.quantity, OrderItem.price)
            .where(OrderItem.order_id == order.id)
        ).all()
        result.append(
            {
                "id": order.id,
                "total": order.total,
                "status": order.status,
                "address": order.address,
                "phone": order.phone,
                "created_at": format_timestamp(order.created_at),
                "items": [
                    {
                        "name": name or db.get(Product, product_id).name,
                        "quantity": quantity,
                        "price": price,
                    }
                    for name, product_id, quantity, price in items
                ],
            }
        )
    return result


@app.post("/api/orders", status_code=201)
def create_order(data: OrderData, user=Depends(get_current_user), db: Session = Depends(get_db)):
    quantities: dict[int, int] = {}
    for item in data.items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity
    if any(quantity < 1 or quantity > 20 for quantity in quantities.values()):
        raise HTTPException(status_code=422, detail="Количество одного товара должно быть от 1 до 20.")

    lines, total = [], 0
    for product_id, quantity in quantities.items():
        product = db.get(Product, product_id)
        if product is None:
            raise HTTPException(status_code=404, detail=f"Товар №{product_id} не найден.")
        lines.append((product.id, product.name, quantity, product.price))
        total += quantity * product.price

    user.address = data.address
    user.phone = data.phone
    order = Order(
        user_id=user.id,
        total=total,
        status="new",
        address=data.address,
        phone=data.phone,
    )
    db.add(order)
    db.flush()
    db.add_all(
        [
            OrderItem(
                order_id=order.id,
                product_id=product_id,
                product_name=product_name,
                quantity=quantity,
                price=price,
            )
            for product_id, product_name, quantity, price in lines
        ]
    )
    db.commit()
    return {"id": order.id, "total": total}


@app.post("/api/orders/{order_id}/cancel")
def cancel_order(
    order_id: int,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id))
    if order is None:
        raise HTTPException(status_code=404, detail="Заказ не найден.")
    if order.status != "new":
        raise HTTPException(status_code=409, detail="Отменить можно только новый заказ.")
    order.status = "cancelled"
    db.commit()
    return {"id": order.id, "status": order.status}


app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
