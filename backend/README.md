# Pharmacy Management Backend

A REST API for a small pharmacy chain: several branches, each with its own staff and
stock, sharing one medicine catalog. It covers user roles, branch-level data isolation,
batch-wise inventory with a full stock ledger, and billing that stays correct when
several cashiers sell the same medicine at the same time.

Built with Django + Django REST Framework on PostgreSQL.

## Features

- **Auth & roles**: JWT login/refresh, `/auth/me/`, and three roles (`SUPER_ADMIN`, `BRANCH_ADMIN`, `STAFF`) enforced on every endpoint.
- **Branches**: create, update and deactivate branches; assign users to branches. Non-super-admins only ever see their own branch.
- **Users**: super admins manage everyone. Branch admins manage staff accounts in their own branch.
- **Medicines**: catalog with categories, search and filters. A medicine that has stock or sales history is deactivated instead of deleted.
- **Inventory**: stock is stored per branch, per batch (batch number, expiry, quantity, prices). Stock-in and manual adjustments are supported. Every quantity change writes a `StockMovement` row (IN / OUT / ADJUSTMENT) with before/after quantities, the user, and the sale it belongs to.
- **Billing**: multi-item invoices with stock deducted FEFO (first expiry, first out). Expired and empty batches are skipped, and prices and totals are always computed on the server. The invoice keeps the price at the time of sale.
- **Integrity**: each sale runs in one transaction with the batch rows locked (`SELECT ... FOR UPDATE`). Database constraints back this up. An optional `Idempotency-Key` header makes retries safe.
- **Docs**: Swagger UI and an OpenAPI schema.
- **Tests**: 83 tests run against PostgreSQL, including real multi-threaded oversell tests.

## Tech stack

| | |
|---|---|
| Language | Python 3.9+ |
| Framework | Django 4.2 LTS, Django REST Framework 3.16 |
| Database | PostgreSQL 13+ (developed and tested on 19) |
| Auth | djangorestframework-simplejwt |
| Filtering | django-filter |
| API docs | drf-spectacular |
| Config | python-decouple (`.env` file) |
| Deployment | gunicorn, WhiteNoise (static files), django-cors-headers |

## Project structure

```
backend/
├── config/              # settings, root urls, wsgi
├── apps/
│   ├── accounts/        # custom User model, roles, permissions, auth + user endpoints
│   ├── branches/        # Branch model and endpoints
│   ├── medicines/       # Category, Medicine
│   ├── inventory/       # MedicineBatch, StockMovement, stock services
│   ├── sales/           # Sale, SaleItem, billing service, concurrency tests
│   └── testing.py       # shared test factories
├── manage.py
├── requirements.txt
└── .env.example
```

Each app follows the same layout: `models.py`, `serializers.py`, `views.py` and `urls.py`,
plus `services.py` where there is real business logic (stock changes and billing). Views stay
thin and call into the services. Branch scoping lives in one place,
`apps/accounts/permissions.py`.

## Setup

### Prerequisites

- Python 3.9 or newer
- PostgreSQL 13 or newer, running locally (or reachable over the network)

### 1. Create a virtual environment and install dependencies

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 2. Create the database

```bash
psql -U postgres
```

```sql
CREATE USER pharmacy WITH PASSWORD 'choose-a-password' CREATEDB;
CREATE DATABASE pharmacy_db OWNER pharmacy;
```

`CREATEDB` is needed only so the test runner can create its temporary `test_pharmacy_db`.

### 3. Configure environment variables

```bash
cp .env.example .env
```

Then edit `.env`:

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | yes | Django secret key. See `.env.example` for a one-liner to generate one. |
| `DEBUG` | no | `True` for local development. Defaults to `False`. |
| `ALLOWED_HOSTS` | no | Comma-separated hosts. Defaults to `localhost,127.0.0.1`. |
| `TIME_ZONE` | no | The pharmacy's local zone, e.g. `Asia/Kathmandu`. Used for "today" in expiry checks, date filters and the date in invoice numbers. Defaults to `UTC`. |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | yes | PostgreSQL connection. |
| `DB_SSLMODE` | no | libpq `sslmode`. Defaults to `prefer`; use `require` for hosted databases such as Neon. |
| `DB_POOLED` | no | `True` when `DB_HOST` is a transaction-mode pooler (Neon's `-pooler` host or PgBouncer). Defaults to `False`. |
| `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` | no | Token lifetimes. Default 30 minutes / 1 day. |
| `CORS_ALLOWED_ORIGINS` | deploy | Comma-separated frontend origins allowed to call the API, e.g. `https://pharmacy.example.com`. Not needed when the frontend and API share a domain. |
| `CSRF_TRUSTED_ORIGINS` | deploy | Origins for the Django admin login over HTTPS, e.g. `https://api.pharmacy.example.com`. |
| `SECURE_SSL_REDIRECT` | no | `True` to redirect HTTP to HTTPS in Django. Leave `False` if your platform already does this. |

### 4. Run migrations

```bash
python manage.py migrate
```

### 5. Create the first super admin

```bash
python manage.py createsuperuser
```

Users created this way get the `SUPER_ADMIN` role automatically. Every other user can be
created through the API.

### 6. Start the server

```bash
python manage.py runserver
```

The API is served at `http://127.0.0.1:8000/api/v1/`. The Django admin is at `/admin/`.

## Deployment

The app is a standard WSGI project. On any Linux host or platform (Render, Railway, a VPS):

```bash
pip install -r requirements.txt
python manage.py migrate
python manage.py collectstatic --noinput
gunicorn config.wsgi --bind 0.0.0.0:8000 --workers 3
```

Production settings checklist:

- `DEBUG=False` and a long random `SECRET_KEY`.
- `ALLOWED_HOSTS` set to the API's domain.
- `TIME_ZONE` set to the pharmacy's zone.
- `CORS_ALLOWED_ORIGINS` set to the frontend's URL if it is on a different domain.
- `CSRF_TRUSTED_ORIGINS` set to the API's URL, so the Django admin works over HTTPS.

With `DEBUG=False`, Django trusts `X-Forwarded-Proto` from the platform's proxy and marks
cookies as secure. WhiteNoise serves the admin's static files, so no separate static server is
needed. Run `python manage.py check --deploy` to review the remaining security settings.

### Vercel + Neon

The repository includes `vercel.json`, which runs `config/wsgi.py` as a Python serverless
function. Vercel sets `VERCEL=1`, so the admin's static files are served by WhiteNoise
straight from the installed apps, and no `collectstatic` step is needed.

1. Run `python manage.py migrate` against Neon once from your machine, using the direct host (without `-pooler`).
2. In Vercel, import the GitHub repository and set **Root Directory** to `backend`.
3. Add these environment variables in the Vercel project:

   | Variable | Value |
   |---|---|
   | `SECRET_KEY` | a new long random key |
   | `DEBUG` | `False` |
   | `ALLOWED_HOSTS` | `.vercel.app` (or your domain) |
   | `TIME_ZONE` | e.g. `Asia/Kathmandu` |
   | `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_PORT` | from the Neon connection string |
   | `DB_HOST` | Neon's **`-pooler`** host |
   | `DB_SSLMODE` | `require` |
   | `DB_POOLED` | `True` |
   | `CORS_ALLOWED_ORIGINS` | the frontend's URL, e.g. `https://your-frontend.vercel.app` |
   | `CSRF_TRUSTED_ORIGINS` | the backend's URL, e.g. `https://your-backend.vercel.app` |

Serverless functions open a connection per request, which is why the API goes through Neon's
pooler. Billing's row locks run inside one transaction, so they work through the pooler
unchanged.

## Running tests

```bash
python manage.py test
```

The tests need PostgreSQL, because the concurrency tests depend on real row locking. They use the same
connection settings as the app; Django creates and drops `test_<DB_NAME>` on its own.

To run a single suite:

```bash
python manage.py test apps.sales.test_concurrency
```

## API documentation

- Swagger UI: http://127.0.0.1:8000/api/docs/
- OpenAPI schema (YAML): http://127.0.0.1:8000/api/schema/

In Swagger, call `POST /api/v1/auth/login/`, copy the `access` token, click **Authorize** and paste it in.

## Endpoints

All endpoints are under `/api/v1/` and require a bearer token, except login and refresh.

| Method | Path | Who |
|---|---|---|
| POST | `auth/login/` | anyone |
| POST | `auth/refresh/` | anyone with a refresh token |
| GET | `auth/me/` | any user |
| GET, POST | `branches/` | read: all (own branch only); write: super admin |
| GET, PUT, PATCH | `branches/{id}/` | same as above |
| GET, POST | `users/` | super admin, branch admin |
| GET, PATCH | `users/{id}/` | super admin, branch admin (staff of own branch) |
| GET, POST | `categories/` | read: all; write: admins |
| GET, PUT, PATCH | `categories/{id}/` | same as above |
| GET, POST | `medicines/` | read: all; write: admins |
| GET, PUT, PATCH, DELETE | `medicines/{id}/` | same as above |
| GET | `inventory/` | all (own branch) |
| GET | `inventory/{id}/` | all (own branch) |
| POST | `inventory/stock-in/` | admins |
| POST | `inventory/adjustments/` | admins |
| GET | `inventory/movements/` | all (own branch) |
| GET | `inventory/movements/{id}/` | all (own branch) |
| GET, POST | `sales/` | all (own branch) |
| GET | `sales/{id}/` | all (own branch) |

List endpoints are paginated (`?page=`, 20 per page) and support filters:

- `medicines/`: `?search=`, `?category=`, `?is_active=`
- `inventory/`: `?medicine=`, `?branch=` (super admin), `?expired=true|false`, `?in_stock=true|false`, `?expires_before=YYYY-MM-DD`, `?search=`
- `inventory/movements/`: `?movement_type=`, `?medicine=`, `?batch=`, `?sale=`, `?date_from=`, `?date_to=`
- `sales/`: `?date_from=`, `?date_to=`, `?branch=` (super admin), `?created_by=`, `?search=` (invoice number / customer)

Errors use DRF's standard shape: `{"detail": "..."}` for auth and permission errors, and
`{"field": ["message", ...]}` for validation errors.

## Example flow

```bash
API=http://127.0.0.1:8000/api/v1

# 1. Log in
curl -s -X POST $API/auth/login/ -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "your-password"}'
# -> {"refresh": "...", "access": "..."}

TOKEN=<access token from above>
AUTH="Authorization: Bearer $TOKEN"

# 2. Create a branch (super admin)
curl -s -X POST $API/branches/ -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"name": "Main Street", "code": "MAIN", "address": "12 Main St", "contact_number": "9800000000"}'

# 3. Create a category and a medicine
curl -s -X POST $API/categories/ -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"name": "Analgesic"}'

curl -s -X POST $API/medicines/ -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"name": "Paracetamol 500mg", "generic_name": "Paracetamol", "category": 1,
       "manufacturer": "Acme Pharma", "selling_price": "2.50"}'

# 4. Add stock. Super admins pass "branch"; branch admins always stock their own branch.
curl -s -X POST $API/inventory/stock-in/ -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"branch": 1, "medicine": 1, "batch_number": "PCM-2401", "expiry_date": "2027-06-30",
       "quantity": 100, "purchase_price": "1.80"}'

# 5. Create a sale
curl -s -X POST $API/sales/ -H "$AUTH" -H "Content-Type: application/json" \
  -H "Idempotency-Key: 7d3f1c2a-0b6e-4c55-9a1e-2f1d8c0e4b11" \
  -d '{"branch": 1, "customer_name": "Walk-in", "discount": "1.00",
       "items": [{"medicine": 1, "quantity": 4}]}'
# -> 201 with invoice_number, items (with batch used), subtotal 10.00, total_amount 9.00
```

## How billing stays consistent

`apps/sales/services.py::create_sale` does the following inside a single `transaction.atomic()`:

1. Merges duplicate lines and sorts medicines by id, so every transaction takes locks in the same order and two sales can't deadlock each other.
2. For each medicine, locks all sellable batches at the branch (`expiry_date > today`, `quantity > 0`) with `select_for_update()`, ordered by expiry date.
3. Checks the total available quantity and rejects the whole sale with 400 if any line is short.
4. Allocates quantity FEFO across batches. One requested line can become several invoice items, one per batch used.
5. Computes line totals, subtotal and total with `Decimal`, then creates the `Sale`, its `SaleItem`s and an `OUT` `StockMovement` per batch.

If anything raises, the whole transaction rolls back: no invoice, no deduction and no movement.
A second sale for the same medicine waits at step 2 until the first commits, then sees the
updated quantity.

The database also enforces the rules on its own:

- `MedicineBatch.quantity` is a `PositiveIntegerField`, so PostgreSQL rejects negative stock.
- Each `StockMovement` must satisfy `new_quantity = previous_quantity + quantity`.
- `Sale` must satisfy `total_amount = subtotal - discount` and `0 <= discount <= subtotal`.
- Batch numbers are unique per branch and medicine; invoice numbers are unique.
- Foreign keys to sales, batches and movements use `PROTECT`, so history can't be cascaded away.

**Idempotency.** `POST /sales/` accepts an optional `Idempotency-Key` header of up to 64
characters. There is a unique constraint on `(created_by, idempotency_key)`. When a request repeats a key, the API
returns the original invoice with `200` instead of `201`, and no stock is deducted. If two
requests with the same key arrive at the same moment, the constraint lets only one commit. The
other is rolled back completely and also returns the original invoice. A sale that fails
validation doesn't use up its key, so the client can retry with the same key.

## Assumptions and design decisions

- **Shared catalog, per-branch stock.** Medicines and categories are global, and stock lives on `MedicineBatch`, which belongs to a branch. Branch admins can edit the catalog, which affects all branches. In a larger setup, catalog management would usually be restricted to super admins.
- **Price.** `Medicine.selling_price` is the default price and must be greater than 0. A batch can override it with its own `selling_price`, which also has to be greater than 0. Leave it out to use the medicine's price. Both rules are enforced by the API and by database constraints. The price used is copied onto `SaleItem.unit_price`, so later price changes don't affect old invoices.
- **Expiry.** A batch counts as expired on its expiry date (`expiry_date <= today`, in `TIME_ZONE`). It can't be sold, and new stock must have a future expiry date.
- **Stock-in to an existing batch** adds to it, but the expiry date has to match what is on record.
- **Branch admins** can create and update `STAFF` users in their own branch only. They can't create or promote anyone to `BRANCH_ADMIN` or `SUPER_ADMIN`, and can't edit other admins.
- **Staff** can see all invoices of their branch, not just their own.
- **Nothing important is hard-deleted.** Branches and users are deactivated with `is_active`. Invoices and stock movements are read-only through the API and the Django admin. A medicine is deleted only if it has no stock or sales history; otherwise it is deactivated.
- **Invoice numbers** look like `MAIN-20261203-9F2A1C3B` (branch code, date, random suffix). A per-branch sequential counter would need its own locked counter row and would serialize every sale in the branch, so I went with a random suffix and a unique constraint.
- **Invoices are final.** Returns and cancellations are out of scope. A return can be recorded as a stock adjustment.
- The API accepts JSON only.

## Known limitations

- There is no refund or cancellation flow for invoices.
- No tax handling. `total_amount` is subtotal minus a flat discount.
- Refresh tokens are not blacklisted on logout. They expire after `JWT_REFRESH_DAYS`.
- HSTS is not enabled by default, because it is hard to undo once browsers cache it. Turn it on at the proxy or with `SECURE_HSTS_SECONDS` once HTTPS is confirmed.
