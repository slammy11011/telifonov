"""Сервер магазина «Телифонов»: API на FastAPI, база данных SQLite."""
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

import bcrypt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from app.seed_data import PRODUCTS

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = os.getenv("DB_PATH", str(BASE_DIR / "telifonov.db"))
EMAIL_PATTERN = r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
MAX_PASSWORD_BYTES = 72  # ограничение алгоритма bcrypt
SESSION_DAYS = int(os.getenv("SESSION_DAYS", "7"))  # срок действия входа

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    diagonal REAL NOT NULL,
    ram INTEGER NOT NULL,
    memory INTEGER NOT NULL,
    battery INTEGER NOT NULL,
    price INTEGER NOT NULL CHECK (price > 0),
    description TEXT NOT NULL,
    image TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    total INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    price INTEGER NOT NULL
);
"""


def connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH, check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def init_db() -> None:
    """Создаёт таблицы и заполняет каталог, если он пуст."""
    with connect() as db:
        db.executescript(SCHEMA)
        if db.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
            db.executemany(
                "INSERT INTO products (name, brand, diagonal, ram, memory, battery, price, description, image) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                PRODUCTS,
            )
        # имена файлов с фото берутся из seed_data.py: после замены фото достаточно перезапустить сервер
        db.executemany("UPDATE products SET image = ? WHERE name = ?", [(item[8], item[0]) for item in PRODUCTS])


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
    connection = connect()
    try:
        yield connection
    finally:
        connection.close()


def get_current_user(authorization: str | None = Header(default=None), db: sqlite3.Connection = Depends(get_db)):
    """Определяет пользователя по токену из заголовка Authorization: Bearer <токен>."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Требуется вход в аккаунт.")
    user = db.execute(
        "SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.created_at > datetime('now', ?)",
        (authorization[7:], f"-{SESSION_DAYS} days"),
    ).fetchone()
    if user is None:
        raise HTTPException(status_code=401, detail="Сессия недействительна. Войдите снова.")
    return user


class RegisterData(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)  # пробелы по краям убираются до проверки длины

    name: str = Field(min_length=2, max_length=50)
    email: str = Field(pattern=EMAIL_PATTERN, max_length=100)
    password: str = Field(min_length=8, max_length=MAX_PASSWORD_BYTES)


class LoginData(BaseModel):
    email: str = Field(max_length=100)
    password: str = Field(max_length=MAX_PASSWORD_BYTES)


class OrderItemData(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=20)


class OrderData(BaseModel):
    items: list[OrderItemData] = Field(min_length=1, max_length=50)


def create_session(db: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    db.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id))
    db.commit()
    return token


@app.get("/api/products")
def list_products(brand: str | None = None, limit: int = Query(default=100, ge=1, le=100),
                  db: sqlite3.Connection = Depends(get_db)):
    if brand:
        rows = db.execute("SELECT * FROM products WHERE brand = ? ORDER BY id LIMIT ?", (brand, limit)).fetchall()
    else:
        rows = db.execute("SELECT * FROM products ORDER BY id LIMIT ?", (limit,)).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/products/{product_id}")
def get_product(product_id: int, db: sqlite3.Connection = Depends(get_db)):
    row = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Товар не найден.")
    return dict(row)


@app.post("/api/register", status_code=201)
def register(data: RegisterData, db: sqlite3.Connection = Depends(get_db)):
    if len(data.password.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise HTTPException(status_code=400, detail="Пароль слишком длинный: не больше 72 байт.")
    password_hash = bcrypt.hashpw(data.password.encode("utf-8"), bcrypt.gensalt()).decode("ascii")
    try:
        cursor = db.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (data.name.strip(), data.email.lower(), password_hash),
        )
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Пользователь с такой почтой уже зарегистрирован.")
    return {"token": create_session(db, cursor.lastrowid), "name": data.name.strip()}


@app.post("/api/login")
def login(data: LoginData, db: sqlite3.Connection = Depends(get_db)):
    user = db.execute("SELECT id, name, password_hash FROM users WHERE email = ?", (data.email.lower(),)).fetchone()
    too_long = len(data.password.encode("utf-8")) > MAX_PASSWORD_BYTES  # такой пароль не мог быть сохранён
    password_ok = user is not None and not too_long and bcrypt.checkpw(
        data.password.encode("utf-8"), user["password_hash"].encode("ascii")
    )
    if not password_ok:
        raise HTTPException(status_code=401, detail="Неверная почта или пароль.")
    return {"token": create_session(db, user["id"]), "name": user["name"]}


@app.post("/api/logout")
def logout(authorization: str | None = Header(default=None), db: sqlite3.Connection = Depends(get_db),
           user=Depends(get_current_user)):
    db.execute("DELETE FROM sessions WHERE token = ?", (authorization[7:],))
    db.commit()
    return {"ok": True}


@app.get("/api/me")
def get_profile(user=Depends(get_current_user)):
    return dict(user)


@app.get("/api/orders")
def list_orders(user=Depends(get_current_user), db: sqlite3.Connection = Depends(get_db)):
    orders = db.execute(
        "SELECT id, total, created_at FROM orders WHERE user_id = ? ORDER BY id DESC", (user["id"],)
    ).fetchall()
    result = []
    for order in orders:
        items = db.execute(
            "SELECT p.name, i.quantity, i.price FROM order_items i "
            "JOIN products p ON p.id = i.product_id WHERE i.order_id = ?",
            (order["id"],),
        ).fetchall()
        result.append({**dict(order), "items": [dict(item) for item in items]})
    return result


@app.post("/api/orders", status_code=201)
def create_order(data: OrderData, user=Depends(get_current_user), db: sqlite3.Connection = Depends(get_db)):
    quantities: dict[int, int] = {}
    for item in data.items:
        quantities[item.product_id] = quantities.get(item.product_id, 0) + item.quantity
    lines, total = [], 0
    for product_id, quantity in quantities.items():
        product = db.execute("SELECT id, price FROM products WHERE id = ?", (product_id,)).fetchone()
        if product is None:
            raise HTTPException(status_code=404, detail=f"Товар №{product_id} не найден.")
        lines.append((product["id"], quantity, product["price"]))
        total += quantity * product["price"]  # цена берётся из базы, а не от клиента
    cursor = db.execute("INSERT INTO orders (user_id, total) VALUES (?, ?)", (user["id"], total))
    db.executemany(
        "INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)",
        [(cursor.lastrowid, *line) for line in lines],
    )
    db.commit()
    return {"id": cursor.lastrowid, "total": total}


app.mount("/", StaticFiles(directory=BASE_DIR / "static", html=True), name="static")
