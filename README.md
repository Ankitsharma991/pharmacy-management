# Pharmacy Management

A multi-branch pharmacy system: branches, staff roles, a shared medicine catalog, batch-wise
stock per branch and billing that stays correct under concurrent sales.

| Folder | What it is | Docs |
|---|---|---|
| [`backend/`](backend/) | Django + DRF REST API on PostgreSQL, with JWT auth, Swagger docs and tests | [backend/README.md](backend/README.md) |
| [`frontend/`](frontend/) | React + TypeScript web app (RxDesk) built on that API | [frontend/README.md](frontend/README.md) |

## Quick start (local)

Requires Python 3.9+, PostgreSQL 13+ and Node 20.19+ (or 22.12+).

```bash
# 1. Backend (terminal 1). Create the database first, see backend/README.md
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env      # fill in SECRET_KEY and DB_* values
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver

# 2. Frontend (terminal 2)
cd frontend
npm install
npm run dev
```

- App: http://localhost:5173 (sign in with the superuser you created)
- API docs (Swagger): http://127.0.0.1:8000/api/docs/
- Backend tests: `cd backend && python manage.py test`

Deployment notes for each part are in its README.
