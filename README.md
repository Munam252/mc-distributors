# M&C Distributors — Management System

A distribution management system (ERP) for a Pakistani pharmaceutical / FMCG distributor. Built solo with Next.js 16, Prisma 6, PostgreSQL 16, and TypeScript. Self-hosted, no foreign cloud — data stays inside Pakistan.

## Stack

- **Frontend:** Next.js 16 (App Router, Turbopack) + React 19 + Tailwind CSS
- **Backend:** Next.js Server Actions + API routes
- **Database:** PostgreSQL 16 (in Docker)
- **ORM:** Prisma 6
- **Auth:** Custom JWT (`jose`) + bcrypt, httpOnly cookies, multi-role users
- **Email:** Resend (SSR PDF delivery to manufacturers)
- **PDF:** Puppeteer (server-side print-to-PDF)

## Features

### Phase 1 — Core MVP
- Multi-role auth (Admin / Salesman / Accountant / Warehouse), with users able to hold multiple roles
- Parties (customers): retail + wholesale, credit limits, regulatory fields (NTN/NIC/license)
- Manufacturers: regulatory + payment terms
- Products + Batches: FIFO consumption, expiry tracking, group/pack metadata
- Sales invoicing: atomic transactions, credit-limit checks, 236H withholding tax
- Sales returns: line-by-line return against original invoice
- Payments / Recovery: cash / online / cheque
- Party ledger with running balance
- Expiry & damage log
- **The four owner-required reports:**
  1. Wholesale vs Retail
  2. Expiry / Damage Stock
  3. Daily Recovery
  4. Daily Sales

### Phase 2 — Salesman + Orders
- Order workflow: Booked → Approved → Dispatched → Delivered
- Multi-salesman consolidated dispatch (3 orders → 1 invoice, per-line attribution preserved)
- Salesman performance leaderboard with monthly targets
- Commission engine (Flat / Tiered / Hybrid models — code shipped, UI hidden until needed)
- SL003 — Sale Summary (warehouse pick list)
- SL009 — Sales & Stock Report (manufacturer-grouped, matches industry SSR template)
- Email SSR to manufacturers (Puppeteer → PDF → Resend)
- Printable invoices matching the client's exact PDF format

## Getting started

### 1. Start the database
```powershell
docker compose up -d
```
This starts Postgres on `:5432` and pgAdmin on `:5050`.

### 2. Set up the app
```powershell
cd app
npm install
cp .env.example .env     # then edit with your secrets (or see below)
npx prisma migrate deploy
npx prisma db seed       # populates ~25 products, 10 parties, 19 invoices, etc.
```

### 3. Required env vars (in `app/.env`)
```
DATABASE_URL="postgresql://mc_app:mc_dev_2026@localhost:5432/mc_dev?schema=public"
SESSION_SECRET="<long-random-string-min-32-chars>"
RESEND_API_KEY=<your-resend-key>
MAIL_FROM="M&C Distributor <noreply@yourdomain.com>"
APP_BASE_URL="http://localhost:3000"
```

### 4. Run the app
```powershell
# Development
npm run dev

# Production (faster — recommended for demo)
npm run build
npm run start
```

Open <http://localhost:3000>.

## Demo logins

| Email | Password | Roles |
|---|---|---|
| `admin@mcdistributors.com` | `admin123` | Admin + Accountant |
| `asad@mcdistributors.com` | `asad123` | Salesman + Accountant (Hazro City) |
| `bilal@mcdistributors.com` | `bilal123` | Salesman (Attock Road) |
| `kamran@mcdistributors.com` | `kamran123` | Salesman (Kamra) |
| `faisal@mcdistributors.com` | `faisal123` | Accountant |
| `imran@mcdistributors.com` | `imran123` | Warehouse |

## Project structure

```
.
├── app/                      # Next.js application
│   ├── src/
│   │   ├── app/(app)/        # Authenticated routes (sidebar shell)
│   │   ├── app/login/        # Auth pages
│   │   ├── components/       # Shared UI
│   │   └── lib/              # auth, prisma, format, reports, email, pdf...
│   ├── prisma/
│   │   ├── schema.prisma     # Full DB schema
│   │   ├── migrations/       # Hand-written migrations
│   │   └── seed.ts           # Realistic Pakistani pharma seed data
│   └── package.json
├── docker-compose.yml        # Postgres + pgAdmin
└── CLAUDE.md                 # Project instructions / business rules
```

## License

Private — proprietary client work.
