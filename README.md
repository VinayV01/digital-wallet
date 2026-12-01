# Digital Wallet & Settlement Simulator

A full-stack, role-based demo of how a digital wallet works end to end:

**Customer pays a merchant → Operations confirms the provider result → double-entry ledger posting → merchant settlement batch → reconciliation.**

There are three portals, one for each role: **Customer**, **Merchant** and **Admin / Operations**.

> ⚠️ This is a **simulation**. No real money moves, and there is no bank or payment gateway integration.

---

## 1. Tech Stack

| Layer          | Technology                                                  |
| -------------- | ----------------------------------------------------------- |
| Frontend       | React 18 (Vite), React Router, Recharts, Lucide icons       |
| Backend        | Python 3.11, Django 5, Django REST Framework                |
| Database       | PostgreSQL                                                  |
| Authentication | JWT (SimpleJWT) with refresh tokens, logout and role checks |
| API            | REST (JSON)                                                 |
| Deployment     | Render (Blueprint `render.yaml`): Postgres + API + static site |

---

## 2. Demo Login Credentials

| Role      | Login ID        | PIN / Password | Lands on              |
| --------- | --------------- | -------------- | --------------------- |
| Customer  | `+231770000001` | `1234`         | `/customer/dashboard` |
| Merchant  | `mer_demo_001`  | `1234`         | `/merchant/dashboard` |
| Admin     | `admin`         | `admin123`     | `/admin/dashboard`    |

There is one sign-in page (`/login`) with a Customer / Merchant / Admin switch. Below the **Sign in** button, a **"Use demo"** link fills in the demo credentials for the selected role.
`/customer/login`, `/merchant/login` and `/admin/login` also work.

The seed also creates extra demo accounts, so lists and filters have more data to show:

- Customer `+231770000002` / `1234`
- Merchants `mer_demo_002` (Fresh Water Kiosk) and `mer_demo_003` (Corner Food Shop) / `1234`

---

## 3. Project Structure

```
Digital_Wallet/
├── backend/                     # Django REST API
│   ├── config/                  # settings, urls, wsgi
│   ├── wallet/
│   │   ├── models.py            # database tables
│   │   ├── services.py          # ⭐ business logic: payments, ledger, settlement, reconciliation
│   │   ├── views/               # auth, customer, merchant, admin endpoints
│   │   ├── permissions.py       # IsCustomer / IsMerchant / IsAdminRole
│   │   ├── serializers.py       # validation + JSON output
│   │   ├── migrations/          # PostgreSQL schema
│   │   ├── management/commands/seed_demo.py   # creates demo users
│   │   └── tests.py             # automated tests (all 17 required scenarios + edge cases)
│   ├── requirements.txt
│   ├── build.sh                 # deploy build script
│   └── .env.example
├── frontend/                    # React app (Vite)
│   ├── src/
│   │   ├── api.js               # REST client (JWT + auto refresh)
│   │   ├── auth.jsx             # login / logout state
│   │   ├── components/          # Layout, tables, dropdowns, badges, dialogs, toasts
│   │   └── pages/{customer,merchant,admin}/
│   └── .env.example
├── render.yaml                  # one-click deployment blueprint
└── README.md
```

---

## 4. Run It Locally (Step by Step)

### Prerequisites

- **Python 3.11+**
- **Node.js 18+** (with npm)
- **PostgreSQL 14+**, running locally

### Step 1: Create the database

Open `psql` (or pgAdmin) and run:

```sql
CREATE DATABASE digital_wallet;
```

### Step 2: Start the backend (Django API)

```bash
cd backend

# create and activate a virtual environment
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt

# configure environment
cp .env.example .env        # Windows: copy .env.example .env
# then open .env and set DATABASE_URL to your Postgres user/password

python manage.py migrate        # create all tables
python manage.py seed_demo      # create demo users, wallets, merchants, categories
python manage.py runserver      # API at http://localhost:8000/api
```

### Step 3: Start the frontend (React)

Open a **second terminal**:

```bash
cd frontend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev                 # app at http://localhost:5173
```

Go to **http://localhost:5173** and sign in with one of the demo accounts. ✅

---

## 5. Environment Configuration

### `backend/.env`

| Variable               | Example                                                     | Purpose                         |
| ---------------------- | ----------------------------------------------------------- | ------------------------------- |
| `DATABASE_URL`         | `postgres://postgres:postgres@localhost:5432/digital_wallet` | PostgreSQL connection           |
| `SECRET_KEY`           | long random string                                          | Django / JWT signing key        |
| `DEBUG`                | `True` locally, `False` in production                       | Debug mode                      |
| `ALLOWED_HOSTS`        | `localhost,127.0.0.1`                                       | Hosts the API answers on        |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173`                                     | Frontend URL(s) that may call the API |
| `ACCESS_TOKEN_MINUTES` | `60`                                                        | Access token lifetime           |
| `REFRESH_TOKEN_HOURS`  | `12`                                                        | Refresh token lifetime (session length) |

### `frontend/.env`

| Variable       | Example                     | Purpose            |
| -------------- | --------------------------- | ------------------ |
| `VITE_API_URL` | `http://localhost:8000/api` | Where the API is   |

---

## 6. Try the Complete Workflow (about 2 minutes)

1. **Customer** (`+231770000001` / `1234`): go to **Make Payment**, choose *Market Stall*, enter `100`, pick **Food**, then confirm.
   → The transaction appears with status **`PROVIDER_PENDING`**. The wallet is **not** debited yet; the amount is shown as "on hold".
2. **Merchant** (`mer_demo_001` / `1234`): the payment shows under **Incoming Payments** as pending. The payable balance is still `0`.
3. **Admin** (`admin` / `admin123`): go to **Transactions**, find the payment and click **Success** (or **Fail**), then confirm.
   - Success → **`LEDGER_POSTED`**: the wallet is debited, the merchant payable goes up, and 2 ledger entries are created.
   - Fail → **`FAILED`**: nothing moves and no ledger posting is made.
   - Clicking again on a processed payment is rejected (*duplicate processing prevented*).
4. The Merchant and Customer screens update **automatically within 5 seconds** (polling).
5. **Admin → Settlements → Run settlement**: all eligible `LEDGER_POSTED` payments are grouped into one batch per merchant, with status **`SETTLEMENT_SIMULATED_ONLY`**. Running it again → *"duplicate settlement prevented"*.
6. **Admin → Ledger Inspector**: total debit equals total credit, so the status is **`BALANCED`**.
7. **Admin → Reconciliation → Run**: the results are **`MATCHED`**, **`BALANCED`** and **`SIMULATED_ONLY`**. Each check and any issues are listed.
8. Log in as a customer or merchant and open `/admin/dashboard`: you get **Access denied** (the API also returns `403`).

To start over with a clean slate (all demo balances restored):

```bash
python manage.py seed_demo --reset
```

---

## 7. Running the Tests

```bash
cd backend
python manage.py test wallet
```

There are 24 automated API tests, and all of them pass on PostgreSQL. They cover all **17 required test scenarios**: logins, invalid login, Food and Water payments, invalid amounts, success and failure simulation, merchant views, payable balance rules, settlement, duplicate settlement, reconciliation, and access denied for customers and merchants.

They also cover these edge cases:

- duplicate callback processing
- idempotent double-submit
- pending holds limiting the available balance
- cross-customer data access
- an expired or invalid token
- reconciliation **detecting** a tampered ledger

---

## 8. Important Implementation Details

### Payment lifecycle

```
PROVIDER_PENDING ──(admin: SUCCESS)──► LEDGER_POSTED ──(settlement)──► settlement_status = SETTLEMENT_SIMULATED_ONLY
        │
        └────────(admin: FAILED)───► FAILED  (no money moves, never settled)
```

Each transaction also has a `settlement_status`, so merchants can see where every payment stands:
`NOT_ELIGIBLE` (pending or failed) → `PENDING_SETTLEMENT` (posted, waiting for a batch) → `SETTLEMENT_SIMULATED_ONLY` (in a batch, shown with its batch reference).

### Double-entry ledger

Every successful payment creates **one journal with two lines**:

| Account                                 | Debit | Credit |
| --------------------------------------- | ----- | ------ |
| Customer Wallet (`WAL-…`)               | 100   |        |
| Merchant Payable (`mer_demo_001`)       |       | 100    |

The ledger is **BALANCED** when total debit equals total credit and every journal balances. Otherwise it is **UNBALANCED**.

### Money is never a float

All amounts use PostgreSQL `NUMERIC(14,2)` (Python `Decimal`). The database has CHECK constraints for:

- wallet balance ≥ 0
- merchant payable ≥ 0
- transaction amount > 0

### Consistency and duplicate protection

All financial operations live in `wallet/services.py`. Each one runs inside a **database transaction** (`transaction.atomic`) with **row locks** (`SELECT … FOR UPDATE`).

| Risk                               | Protection                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------- |
| Customer double-clicks "Pay"       | Each payment form sends an `idempotency_key`. A unique DB constraint returns the original payment instead of creating a new one. |
| Payment processed twice            | The transaction row is locked and its status must be `PROVIDER_PENDING`; otherwise the API returns HTTP `409`. A unique constraint `(transaction, account_type)` on ledger entries is a DB-level backstop. |
| Transaction settled twice          | `SettlementItem.transaction` is **one-to-one**, so the database makes duplicates impossible. A second run returns `409`. |
| Customer overspends with several pending payments | Available balance = wallet balance − pending holds. The balance is checked again when the payment is posted. |

### Settlement

Settlement only picks transactions that are `LEDGER_POSTED` and **not yet in a batch**. It creates one batch per merchant with a unique reference (`STL-YYYYMMDD-XXXXXXXX`), the total amount and the transaction count. The batch and its transactions are marked `SETTLEMENT_SIMULATED_ONLY`.

Settlement is simulated only, so the merchant's payable balance stays as the accrued amount owed. The UI shows how much of it is **pending settlement** and how much is **included in batches**.

### Reconciliation checks

Reconciliation runs these checks:

1. Every `LEDGER_POSTED` transaction has exactly one wallet debit and one merchant credit, each equal to its amount. No ledger lines exist for pending or failed payments.
2. Total wallet debits equal total merchant credits, and both equal the successful payment volume.
3. Total debit equals total credit, and every journal balances.
4. Each merchant's payable balance equals that merchant's posted volume.
5. Each settlement batch's total and count match its items. Items are only posted transactions, and settled plus pending-settlement equals posted volume.

Result statuses are **`MATCHED`**, **`BALANCED`** and **`SIMULATED_ONLY`**. Any failure becomes **`MISMATCH`** or **`UNBALANCED`**, with a list of the exact problems by transaction or batch reference. Every run is saved in the `ReconciliationRun` table.

### User interface

- All three portals share one design language (sidebar, top bar with breadcrumb and **Live** indicator, cards, tables). Each role has its own accent colour: customer purple, merchant teal, admin blue.
- The admin dashboard opens with the **3-step operations workflow** (process payments → settle merchants → reconcile), showing what needs attention.
- Every important action has a **confirmation dialog**. There are also loading states, empty states and success/error toasts.
- **Responsive:** on phones the sidebar becomes a slide-out menu. Tables switch to card layouts based on the space they actually have. Only the content area scrolls, so the header always stays in place.
- Custom dropdowns and selectable merchant / category cards replace the browser's plain form controls.

### Security

- PINs and passwords are hashed with Django's PBKDF2. Plain text is never stored.
- JWT access tokens are short-lived and refresh tokens rotate. Logout blacklists the refresh token. On an expired session, the frontend refreshes once, then sends the user to the login page.
- **The backend enforces roles on every endpoint** (`IsCustomer`, `IsMerchant`, `IsAdminRole`). The frontend route guard is only for convenience.
- Data is scoped per user: customers only get their own transactions (another customer's transaction returns 404), and merchants only get their own payments.
- Merchants see customer mobile numbers **masked** (`+23177****001`).
- API responses never include password hashes or internal user fields.

---

## 9. Database Design (PostgreSQL)

| Table                   | Purpose                                                                       |
| ----------------------- | ----------------------------------------------------------------------------- |
| `wallet_user`           | Login identity + **role** (CUSTOMER / MERCHANT / ADMIN), hashed password      |
| `wallet_customer`       | Customer profile (name, mobile), 1-to-1 with user                             |
| `wallet_wallet`         | Wallet ID, balance `NUMERIC(14,2)`, currency (LRD), 1-to-1 with customer      |
| `wallet_merchant`       | Merchant ID, business name, POS status, payable balance                       |
| `wallet_paymentcategory`| Exactly two: **FOOD**, **WATER**                                              |
| `wallet_transaction`    | Payment: customer, wallet, merchant, category, amount, status, settlement status, timestamps |
| `wallet_ledgerentry`    | Double-entry lines (journal ref, account, debit, credit, description)         |
| `wallet_settlementbatch`| Batch reference, merchant, total, count, status                               |
| `wallet_settlementitem` | Settlement transaction records (**one-to-one** with transaction)              |
| `wallet_reconciliationrun` | Reconciliation history: statuses, totals, checks, issues                   |

All tables use primary keys and foreign keys (`ON DELETE PROTECT` for financial data). The schema is in `backend/wallet/migrations/`.

---

## 10. API Overview

All endpoints are under `/api/`. Protected endpoints need the header `Authorization: Bearer <access token>`.

| Method | Endpoint                                     | Role     | Description                           |
| ------ | -------------------------------------------- | -------- | ------------------------------------- |
| POST   | `/auth/login/`                               | public   | Login → access + refresh token        |
| POST   | `/auth/refresh/`                             | public   | New access token                      |
| POST   | `/auth/logout/`                              | any      | Blacklist refresh token               |
| GET    | `/auth/me/`                                  | any      | Current user                          |
| GET    | `/customer/dashboard/`                       | Customer | Profile, wallet, stats, recent        |
| GET    | `/customer/payment-options/`                 | Customer | Merchants, categories, available balance |
| GET/POST | `/customer/transactions/`                  | Customer | History (filters) / initiate payment  |
| GET    | `/customer/transactions/<id>/`               | Customer | One own transaction                   |
| GET    | `/merchant/dashboard/`                       | Merchant | Stats, payable, categories, recent    |
| GET    | `/merchant/transactions/`                    | Merchant | Incoming payments (filters)           |
| GET    | `/merchant/categories/`                      | Merchant | Food / Water stats                    |
| GET    | `/merchant/settlements/`                     | Merchant | Payable, batches, pending settlement  |
| POST   | `/merchant/pos-status/`                      | Merchant | Set POS ONLINE / OFFLINE              |
| GET    | `/admin/dashboard/`                          | Admin    | KPIs, chart data, summaries           |
| GET    | `/admin/customers/`, `/admin/merchants/`     | Admin    | Monitor users                         |
| GET    | `/admin/transactions/`                       | Admin    | All transactions (search / filter)    |
| POST   | `/admin/transactions/<id>/simulate/`         | Admin    | `{"result": "SUCCESS" \| "FAILED"}`   |
| GET/POST | `/admin/settlements/`                      | Admin    | List + eligible preview / create batch(es) |
| GET    | `/admin/ledger/`                             | Admin    | Ledger entries + BALANCED status      |
| GET/POST | `/admin/reconciliation/`                   | Admin    | History / run reconciliation          |

Transaction list filters: `?status=`, `category=`, `search=`, `merchant_id=`, `settlement_status=`, `date_from=YYYY-MM-DD`, `date_to=`.

---

## 11. Deployment (Render, free tier)

The repo includes a **Render Blueprint** (`render.yaml`). It creates the PostgreSQL database, the Django API and the React static site together.

1. Push this repository to GitHub.
2. On **render.com**, go to **New → Blueprint** and select the repo, then click **Apply**.
3. Wait for the build. `build.sh` runs `migrate` and `seed_demo` automatically.
4. If Render gives your services different URLs from those in `render.yaml`, update these two values and redeploy:
   - API service → `CORS_ALLOWED_ORIGINS` = your frontend URL
   - Static site → `VITE_API_URL` = `https://<your-api>.onrender.com/api`

**Other hosts:** you can also deploy the frontend to Vercel or Netlify (SPA rewrites are already included: `vercel.json` and `public/_redirects`). Deploy the API and Postgres to Railway or Render with:

- build: `pip install -r requirements.txt && python manage.py collectstatic --no-input && python manage.py migrate && python manage.py seed_demo`
- start: `gunicorn config.wsgi:application`

> Render free instances sleep when idle. The first request after a pause can take about 30–50 seconds.

---

## 12. Troubleshooting

| Problem                                   | Fix                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `could not connect to server` (backend)   | PostgreSQL isn't running, or `DATABASE_URL` in `backend/.env` is wrong   |
| Login page says "Cannot reach the server" | Backend isn't running, or `VITE_API_URL` is wrong (restart `npm run dev` after editing `.env`) |
| CORS error in the browser console         | Add your frontend URL to `CORS_ALLOWED_ORIGINS`                          |
| Demo login fails                          | Run `python manage.py seed_demo`                                         |
| Want fresh demo data                      | `python manage.py seed_demo --reset`                                     |

The Django admin site is available at `/django-admin/` (login `admin` / `admin123`) for inspecting raw tables.
