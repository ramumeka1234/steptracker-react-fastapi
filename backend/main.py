from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from datetime import date, timedelta
import sqlite3, hashlib, secrets, hmac, base64, json, time
from pathlib import Path

DB_PATH = Path(__file__).with_name("users.db")
# Demo signing key. Replace with a strong environment-based secret before deployment.
SECRET_KEY = b"change-this-demo-secret-before-deployment"

app = FastAPI(title="StepTrack API", description="Step tracking app with React, FastAPI and SQLite")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"],
)
bearer = HTTPBearer(auto_error=False)


def connect():
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    return db


def initialize_database():
    with connect() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS step_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                entry_date TEXT NOT NULL,
                steps INTEGER NOT NULL CHECK(steps >= 0),
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(user_id, entry_date),
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        """)


initialize_database()


class RegisterData(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginData(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class StepData(BaseModel):
    entry_date: date
    steps: int = Field(ge=0, le=200000)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 200_000)
    return base64.b64encode(salt + derived).decode()


def verify_password(password: str, stored: str) -> bool:
    raw = base64.b64decode(stored.encode())
    salt, expected = raw[:16], raw[16:]
    actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 200_000)
    return hmac.compare_digest(actual, expected)


def create_token(user_id: int) -> str:
    payload = base64.urlsafe_b64encode(
        json.dumps({"sub": user_id, "exp": int(time.time()) + 60 * 60 * 8}).encode()
    ).decode().rstrip("=")
    signature = hmac.new(SECRET_KEY, payload.encode(), hashlib.sha256).hexdigest()
    return payload + "." + signature


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Please log in")
    try:
        payload, signature = credentials.credentials.split(".", 1)
        expected = hmac.new(SECRET_KEY, payload.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError("Invalid signature")
        decoded = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        data = json.loads(decoded)
        if data["exp"] < int(time.time()):
            raise ValueError("Expired token")
        user_id = int(data["sub"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired login session")
    with connect() as db:
        user = db.execute("SELECT id, name, email FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return dict(user)


@app.get("/")
def root():
    return {"message": "StepTrack API is running"}


@app.post("/api/register", status_code=201)
def register(data: RegisterData):
    with connect() as db:
        if db.execute("SELECT id FROM users WHERE email = ?", (data.email.lower(),)).fetchone():
            raise HTTPException(status_code=409, detail="An account with this email already exists")
        cursor = db.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (data.name.strip(), data.email.lower(), hash_password(data.password)),
        )
    return {"message": "Registration successful", "user_id": cursor.lastrowid}


@app.post("/api/login")
def login(data: LoginData):
    with connect() as db:
        user = db.execute(
            "SELECT id, name, email, password_hash FROM users WHERE email = ?",
            (data.email.lower(),),
        ).fetchone()
    if not user or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return {
        "message": "Login successful",
        "access_token": create_token(user["id"]),
        "token_type": "bearer",
        "user": {"id": user["id"], "name": user["name"], "email": user["email"]},
    }


@app.get("/api/me")
def me(user: dict = Depends(current_user)):
    return user


@app.get("/api/steps")
def get_steps(entry_date: date, user: dict = Depends(current_user)):
    with connect() as db:
        row = db.execute(
            "SELECT steps FROM step_entries WHERE user_id = ? AND entry_date = ?",
            (user["id"], entry_date.isoformat()),
        ).fetchone()
    return {"entry_date": entry_date.isoformat(), "steps": row["steps"] if row else 0}


@app.post("/api/steps")
def save_steps(data: StepData, user: dict = Depends(current_user)):
    with connect() as db:
        db.execute("""
            INSERT INTO step_entries (user_id, entry_date, steps, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(user_id, entry_date)
            DO UPDATE SET steps = excluded.steps, updated_at = CURRENT_TIMESTAMP
        """, (user["id"], data.entry_date.isoformat(), data.steps))
    return {"message": "Step count saved", "entry_date": data.entry_date.isoformat(), "steps": data.steps}


@app.get("/api/steps/history")
def step_history(days: int = 7, user: dict = Depends(current_user)):
    days = max(1, min(days, 30))
    today = date.today()
    start = today - timedelta(days=days - 1)
    with connect() as db:
        rows = db.execute("""
            SELECT entry_date, steps FROM step_entries
            WHERE user_id = ? AND entry_date >= ? AND entry_date <= ?
            ORDER BY entry_date
        """, (user["id"], start.isoformat(), today.isoformat())).fetchall()
    saved = {row["entry_date"]: row["steps"] for row in rows}
    return [
        {"entry_date": (start + timedelta(days=i)).isoformat(),
         "steps": saved.get((start + timedelta(days=i)).isoformat(), 0)}
        for i in range(days)
    ]
