# Pharmacy Management Frontend

React frontend (named RxDesk in the UI) for the pharmacy backend in `../backend`. It covers sign-in, dashboard,
medicines, branch inventory, stock movements, billing, sales history, branches and users. All
data comes from the backend REST API; nothing is mocked.

## Stack

React 19 + TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Axios, Lucide icons.

## Running it

The backend must be running first (see `../backend/README.md`), by default on `http://127.0.0.1:8000`.

```bash
cd frontend
npm install
cp .env.example .env     # optional, defaults work for local development
npm run dev              # http://localhost:5173
```

Other scripts:

```bash
npm run typecheck   # TypeScript only
npm run lint        # oxlint
npm run build       # typecheck + production build into dist/
npm run preview     # serve the production build locally
```

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `/api/v1` | Base URL for API calls. Set it to the full API URL (e.g. `https://api.pharmacy.example.com/api/v1`) when the API is on another domain. Read at build time. |
| `VITE_DEV_PROXY_TARGET` | `http://127.0.0.1:8000` | Where `npm run dev` forwards `/api` requests. |
| `VITE_CURRENCY` | `Rs` | Currency label shown next to amounts. |

### Why there is a proxy in development

`npm run dev` forwards `/api/*` to Django, so the browser only ever talks to `localhost:5173`
and no CORS setup is needed locally.

## Deployment

`npm run build` produces a static site in `dist/`. It can be hosted anywhere that serves
static files (Vercel, Netlify, Cloudflare Pages, nginx). There are two ways to connect it to
the API:

1. **Separate domains** (e.g. `pharmacy.example.com` and `api.pharmacy.example.com`): build
   with `VITE_API_BASE_URL=https://api.pharmacy.example.com/api/v1`, and set
   `CORS_ALLOWED_ORIGINS=https://pharmacy.example.com` on the backend.
2. **Same domain**: put a reverse proxy in front of both and route `/api/` to Django.
   The default `VITE_API_BASE_URL=/api/v1` then works as-is and CORS is not involved.

This is a single-page app, so the host must serve `index.html` for unknown paths. Otherwise
reloading `/sales/12` returns 404. On Netlify add a `_redirects` file with
`/* /index.html 200`. On Vercel use a rewrite of `/(.*)` to `/index.html`. On nginx use
`try_files $uri /index.html;`.

## Structure

```
src/
├── api/          Axios client, token handling, error parsing, one module per resource
├── components/   layout (sidebar, top bar), common UI, form helpers, DataTable
├── context/      auth and toast providers
├── hooks/        useAuth, useToast, lookup-data queries, debounce
├── pages/        one folder per section; page-specific modals and hooks live beside the page
├── routes/       route table and auth/role guards
├── types/        TypeScript types matching the DRF serializers
└── utils/        formatting, stock status rules, role helpers
```

## How it works with the backend

**Authentication.** Login posts to `/auth/login/` and then loads `/auth/me/` to get the role and
branch. The access token is kept in memory only. The refresh token is kept in `localStorage`, so
a page reload restores the session through `/auth/refresh/`. When a request gets a 401, the
client refreshes once and retries; parallel requests share that one refresh. If the refresh
fails, the session is cleared and the user is sent to the login page with a message. Logging
out clears both tokens. The backend has no token blacklist, so a refresh token stays valid on
the server until it expires.

**Roles.** The sidebar and route guards follow the backend permissions:

| | Super Admin | Branch Admin | Staff |
|---|---|---|---|
| Dashboard, medicines, inventory, movements, sales | all branches | own branch | own branch |
| Add/edit medicines and categories | ✓ | ✓ | read only |
| Add stock, adjust stock | ✓ | ✓ | – |
| Create sales | ✓ (picks branch) | ✓ | ✓ |
| Branches | ✓ | – | – |
| Users | ✓ (any role) | staff in own branch | – |

Typing a URL for a page the role can't use shows an access-denied screen. The backend enforces
the same rules on every request either way.

**Billing.** The cart shows available stock per medicine and an estimated price. The estimate
uses the same earliest-expiry-first allocation the backend uses. The server still calculates the
real totals, and the invoice page only shows what the server returned. Each checkout sends an
`Idempotency-Key` header, so a double-click or retry can't bill twice. The cart is cleared only
after the server confirms the invoice.

**Dashboard.** There is no dashboard endpoint, so the cards are calculated from the regular list
endpoints:

- Active medicines: `GET /medicines/?is_active=true`, using `count`.
- Units in stock and low stock: every sellable batch (`/inventory/?expired=false&in_stock=true`, all pages), grouped by medicine.
- Expiring soon: batches expiring within 30 days, using `expires_before`.
- Today's sales: invoices from the last two days, kept only if created on the user's local today. This avoids timezone mismatches with the backend's date filter.
- Total invoices and recent sales: `GET /sales/`.

The low-stock threshold (10 units) and the expiry warning window (30 days) are UI settings in
`src/utils/stock.ts`. The backend has no such settings.

## Known limitations

- **Dashboard totals load every page.** Units in stock, low stock and today's revenue go through all pages of results, because the backend has a fixed page size of 20 and no summary endpoint. That is fine at pharmacy scale; a large dataset would need a backend summary endpoint.
- **No invoice status.** Invoices have no status field because the backend has none (there is no cancel or refund flow).
- **Low stock can't be filtered in Inventory.** The backend has no quantity-threshold filter, so low stock appears on the dashboard instead.
- **Timezone.** Sales-history date filters and the date inside invoice numbers follow the backend's `TIME_ZONE`. Set it to the pharmacy's zone so they match the counter's calendar.
