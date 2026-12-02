# StepTrack — React + FastAPI + SQLite

A beginner-friendly full-stack step tracking application. Users can register, log in, manually enter daily step totals, view progress toward a 10,000-step goal, and review the last seven days.

## Requirements
- Python 3.10+
- Node.js (LTS)

## 1. Run the backend
Open a terminal in `backend`:

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn main:app --reload
```

Backend: http://127.0.0.1:8000  
Swagger API docs: http://127.0.0.1:8000/docs

The `users.db` SQLite database and its tables are created automatically.

## 2. Run the frontend
Open a second terminal in `frontend`:

```powershell
npm.cmd install
npm.cmd run dev
```

Open the Vite URL, usually http://localhost:5173.

## 3. Try it
1. Register an account.
2. Log in.
3. Enter your total steps for the selected date and save.
4. View the daily goal progress and seven-day history.
5. Visit About and log out.

## How it works
- React builds the pages and dashboard.
- Axios sends HTTP requests to FastAPI.
- FastAPI handles authentication and step-record APIs.
- SQLite stores users and daily step entries.
- Each user's step records are private to that account through authenticated API requests.

## Main API endpoints
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/register` | Create account |
| POST | `/api/login` | Authenticate user |
| GET | `/api/me` | Get current user |
| GET | `/api/steps?entry_date=YYYY-MM-DD` | Get steps for a date |
| POST | `/api/steps` | Save/update steps for a date |
| GET | `/api/steps/history?days=7` | Get recent daily step history |

## Important scope
This version uses **manual step entry**. It does not automatically read steps from a phone, Google Fit, Apple Health, or a smartwatch. Automatic sensor/wearable integration would require additional mobile-app and platform permissions.

This is a learning/demo project. Before production deployment, move the signing secret to a secure environment variable, use HTTPS, add rate limiting, and review authentication/session security.
