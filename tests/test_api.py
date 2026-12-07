import json
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
import uuid
from contextlib import closing
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def create_legacy_database(path: Path) -> None:
    with closing(sqlite3.connect(path)) as connection, connection:
        connection.executescript(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name VARCHAR(50) NOT NULL,
                email VARCHAR(100) NOT NULL UNIQUE,
                password_hash VARCHAR(100) NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE sessions (
                token VARCHAR(128) PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id),
                total INTEGER NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
                product_id INTEGER NOT NULL REFERENCES products(id),
                quantity INTEGER NOT NULL CHECK(quantity > 0),
                price INTEGER NOT NULL
            );
            """
        )


def request_json(base_url, path, method="GET", body=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    request = urllib.request.Request(
        base_url + path,
        data=data,
        headers=headers,
        method=method,
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read().decode("utf-8"))


class ApiFeedbackTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary_directory = tempfile.TemporaryDirectory()
        cls.database_path = Path(cls.temporary_directory.name) / "legacy.sqlite3"
        create_legacy_database(cls.database_path)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        cls.base_url = f"http://127.0.0.1:{port}"
        environment = os.environ.copy()
        environment["DB_PATH"] = str(cls.database_path)
        cls.server = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            ],
            cwd=ROOT,
            env=environment,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        for _ in range(100):
            if cls.server.poll() is not None:
                raise RuntimeError("The test API server stopped during startup.")
            try:
                status, _ = request_json(cls.base_url, "/openapi.json")
                if status == 200:
                    break
            except (OSError, TimeoutError):
                time.sleep(0.1)
        else:
            cls.server.terminate()
            raise RuntimeError("The test API server did not start.")

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        try:
            cls.server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            cls.server.kill()
            cls.server.wait(timeout=5)
        for attempt in range(10):
            try:
                cls.temporary_directory.cleanup()
                break
            except PermissionError:
                if attempt == 9:
                    raise
                time.sleep(0.1)

    def register(self, password="secure-pass-1"):
        email = f"student-{uuid.uuid4().hex}@example.com"
        status, response = request_json(
            self.base_url,
            "/api/register",
            "POST",
            {"name": "Student", "email": email, "password": password},
        )
        self.assertEqual(status, 201)
        return email, response["token"]

    def create_order(self, token, items=None):
        status, response = request_json(
            self.base_url,
            "/api/orders",
            "POST",
            {
                "items": items or [{"product_id": 1, "quantity": 1}],
                "address": "10 Example Street, Apt 2",
                "phone": "+1 555 0100",
            },
            token,
        )
        return status, response

    def test_existing_database_is_migrated_additively(self):
        with closing(sqlite3.connect(self.database_path)) as connection, connection:
            columns = {
                table: {row[1] for row in connection.execute(f"PRAGMA table_info({table})")}
                for table in ("users", "orders", "order_items")
            }
        self.assertTrue({"address", "phone"}.issubset(columns["users"]))
        self.assertTrue({"status", "address", "phone"}.issubset(columns["orders"]))
        self.assertIn("product_name", columns["order_items"])

    def test_login_trims_email_whitespace(self):
        email, _ = self.register()
        status, response = request_json(
            self.base_url,
            "/api/login",
            "POST",
            {"email": f"  {email.upper()}  ", "password": "secure-pass-1"},
        )
        self.assertEqual(status, 200)
        self.assertTrue(response["token"])

    def test_duplicate_order_rows_cannot_exceed_quantity_limit(self):
        _, token = self.register()
        status, _ = self.create_order(
            token,
            [
                {"product_id": 1, "quantity": 20},
                {"product_id": 1, "quantity": 20},
            ],
        )
        self.assertEqual(status, 422)
        status, order = self.create_order(token, [{"product_id": 1, "quantity": 20}])
        self.assertEqual(status, 201)
        _, orders = request_json(self.base_url, "/api/orders", token=token)
        self.assertEqual(orders[0]["items"][0]["quantity"], 20)
        self.assertEqual(orders[0]["id"], order["id"])

    def test_orders_keep_product_name_and_delivery_details(self):
        _, token = self.register()
        _, created = self.create_order(token)
        with closing(sqlite3.connect(self.database_path)) as connection, connection:
            original_name = connection.execute(
                "SELECT name FROM products WHERE id = 1"
            ).fetchone()[0]
            connection.execute(
                "UPDATE products SET name = ? WHERE id = 1",
                ("Renamed after purchase",),
            )
        try:
            _, orders = request_json(self.base_url, "/api/orders", token=token)
            self.assertEqual(orders[0]["items"][0]["name"], original_name)
            self.assertEqual(orders[0]["address"], "10 Example Street, Apt 2")
            self.assertEqual(orders[0]["phone"], "+1 555 0100")
            _, profile = request_json(self.base_url, "/api/me", token=token)
            self.assertEqual(profile["address"], "10 Example Street, Apt 2")
            self.assertEqual(profile["phone"], "+1 555 0100")
            self.assertEqual(orders[0]["status"], "new")
            self.assertEqual(created["id"], orders[0]["id"])
        finally:
            with closing(sqlite3.connect(self.database_path)) as connection, connection:
                connection.execute(
                    "UPDATE products SET name = ? WHERE id = 1",
                    (original_name,),
                )

    def test_logout_invalidates_every_session(self):
        email, first_token = self.register()
        status, second_login = request_json(
            self.base_url,
            "/api/login",
            "POST",
            {"email": email, "password": "secure-pass-1"},
        )
        self.assertEqual(status, 200)
        status, _ = request_json(
            self.base_url,
            "/api/logout",
            "POST",
            {},
            first_token,
        )
        self.assertEqual(status, 200)
        self.assertEqual(request_json(self.base_url, "/api/me", token=first_token)[0], 401)
        self.assertEqual(request_json(self.base_url, "/api/me", token=second_login["token"])[0], 401)

    def test_password_change_revokes_all_old_tokens(self):
        email, token = self.register()
        status, _ = request_json(
            self.base_url,
            "/api/me/password",
            "POST",
            {"current_password": "secure-pass-1", "new_password": "new-secure-pass"},
            token,
        )
        self.assertEqual(status, 200)
        self.assertEqual(request_json(self.base_url, "/api/me", token=token)[0], 401)
        self.assertEqual(
            request_json(
                self.base_url,
                "/api/login",
                "POST",
                {"email": email, "password": "secure-pass-1"},
            )[0],
            401,
        )
        self.assertEqual(
            request_json(
                self.base_url,
                "/api/login",
                "POST",
                {"email": email, "password": "new-secure-pass"},
            )[0],
            200,
        )

    def test_only_owner_can_cancel_a_new_order(self):
        _, owner_token = self.register()
        _, other_token = self.register()
        _, order = self.create_order(owner_token)
        path = f"/api/orders/{order['id']}/cancel"
        self.assertEqual(request_json(self.base_url, path, "POST", {}, other_token)[0], 404)
        status, canceled = request_json(self.base_url, path, "POST", {}, owner_token)
        self.assertEqual(status, 200)
        self.assertEqual(canceled["status"], "cancelled")
        self.assertEqual(request_json(self.base_url, path, "POST", {}, owner_token)[0], 409)

    def test_contact_requests_are_validated_and_persisted(self):
        self.assertEqual(
            request_json(
                self.base_url,
                "/api/contact",
                "POST",
                {"name": "Student", "email": "student@example.com", "message": "short"},
            )[0],
            422,
        )
        status, response = request_json(
            self.base_url,
            "/api/contact",
            "POST",
            {
                "name": "Student",
                "email": " STUDENT@EXAMPLE.COM ",
                "message": "Please contact me about a phone.",
            },
        )
        self.assertEqual(status, 201)
        with closing(sqlite3.connect(self.database_path)) as connection, connection:
            saved = connection.execute(
                "SELECT name, email, message FROM contact_requests WHERE id = ?",
                (response["id"],),
            ).fetchone()
        self.assertEqual(saved, ("Student", "student@example.com", "Please contact me about a phone."))

    def test_all_database_brands_are_available(self):
        status, brands = request_json(self.base_url, "/api/products/brands")
        self.assertEqual(status, 200)
        self.assertTrue({"OnePlus", "Vivo", "Oppo"}.issubset(set(brands)))

    def test_profile_requires_authorization(self):
        self.assertEqual(request_json(self.base_url, "/api/me")[0], 401)


if __name__ == "__main__":
    unittest.main()
