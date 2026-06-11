# M&C Distributors — Management System

## Project overview

A distribution management system (DMS / Distributor ERP) for a Pakistani pharmaceutical/FMCG distributor. The owner originally listed four core reports they need; this project expands that into a full system with role-based access, salesman tracking, and commission management.

**Business type:** Pakistani pharmaceutical or FMCG distribution business. Single shop, single branch initially. Has both retail (walk-in) and wholesale (credit-based) customers. Uses field salesmen (order bookers) who visit shops on assigned routes.

**Region/locale:** Pakistan. Currency is Pakistani Rupee (Rs). Phone format like 03001234567. Uses terms like "party" (customer), "recovery" (collecting credit payments), "udhaar" (credit), and route names like Hazro City, Attock Road, Kamra, Lawrencepur.

## Tech stack

- **Frontend:** Next.js (App Router) + React + Tailwind CSS
- **Backend:** Next.js API routes
- **Database:** PostgreSQL (self-hosted on Pakistani VPS — data must stay in Pakistan)
- **ORM:** Prisma
- **Auth:** Custom JWT-based or NextAuth with Prisma adapter (must work without third-party auth services)
- **Deployment:** Self-hosted on a single Pakistani VPS (HostBreak or similar). Coolify for deployment UX. Both Next.js app and PostgreSQL run on the same VPS.
- **No foreign cloud services** — no Supabase, no Vercel, no Firebase. Everything inside Pakistan.

## Core modules (build in this order)

### Phase 1 — MVP (weeks 1–4)
1. **Auth & roles:** Login, signup, role-based access. Roles: admin (owner), salesman (order booker), accountant, warehouse manager.
2. **Parties (customers):** CRUD for customers. Fields: name, phone, address, type (retail/wholesale), route, credit limit, opening balance.
3. **Products & inventory:** Products with batches. Each batch has its own expiry date and quantity. Batch-wise stock tracking is critical (this is pharma).
4. **Sales invoicing:** Create invoices, link to party, batch-wise line items, automatic stock reduction, automatic ledger entry.
5. **Recovery / payments:** Record payments against parties (cash / online / cheque). Updates party ledger.
6. **The four core reports** (the owner's original ask):
   - Wholesale vs Retail report (sales, recovery, profit per channel)
   - Expiry/Damage stock report (near-expiry, expired, damaged, returned to company, remaining loss)
   - Daily Recovery report (old, today, by mode, total)
   - Daily Sales report (retail, wholesale, cash, credit, online, counter, returns, net)

### Phase 2 — Salesman module (weeks 5–6)
7. **Salesmen:** Profile, route assignment, daily route plan.
8. **Order booking:** Order workflow: Booked → Approved → Packing → Dispatched → Delivered → (possibly Returned).
9. **Salesman performance:** Leaderboard (visits, orders, sales, recovery, target %), strike rate, route coverage.
10. **Commission engine:** Three toggleable models — flat %, tiered by target, hybrid (% on dispatch + % on recovery + target bonus). Hybrid is recommended/default.

### Phase 3 — Polish & extras (week 7+)
11. **Expiry alerts** and damage tracking with company returns workflow.
12. **Print/PDF for invoices** (must support Urdu eventually, thermal printer support).
13. **Dashboard** with KPI strip and trend charts.

## Role-based access matrix

| Role | Can see |
|---|---|
| **Admin (owner)** | Everything |
| **Salesman (order booker)** | Own dashboard, own orders, parties they visit, own commission breakdown. CANNOT see other salesmen's numbers, recovery reports, or admin functions. |
| **Accountant** | Dashboard, recovery, sales, parties, channel reports. No inventory or salesman management. |
| **Warehouse manager** | Inventory, expiry, incoming orders. No financial reports. |

## Key business rules

1. **Money requires ACID transactions.** When a payment is recorded, the party ledger update, payment record creation, recovery report increment, and any salesman commission release must all happen atomically.
2. **Batch-wise FIFO costing.** When selling, deduct from oldest batch first. Track which batch each invoice line was sold from.
3. **Credit limit checks.** When creating a wholesale invoice, check if (party balance + new invoice) exceeds credit limit. Warn or block based on settings.
4. **Sales returns clawback commission.** If a sale is returned, any commission already paid on it is deducted from the salesman's next payout.
5. **Commission is calculated monthly**, but the "hybrid" model splits payment: half paid on dispatch (immediate), half held until party pays.
6. **Aging on receivables.** Show days outstanding for each pending party. Useful aging buckets: 0–30, 31–60, 61–90, 90+.

## Commission models (configurable per business)

**Model 1 — Flat:** 2% of net sales (sales - returns). Simple.

**Model 2 — Tiered on target:**
- <80% target → 0%
- 80–100% → 1.5% of net sales
- 100–120% → 2.5% of net sales
- >120% → 3.5% of net sales

**Model 3 — Hybrid (recommended default):**
- 1% of net sales paid on dispatch
- 1% of recovery paid when shop actually pays
- Rs 2,000 flat bonus if achievement ≥ 100%

System should allow the admin to choose which model is active and edit the rates/thresholds.

## Database schema notes

Critical tables (this is a guide, not final):
- `users` (id, name, email, password_hash, role, route, active)
- `parties` (id, name, phone, address, type, route, credit_limit, opening_balance, balance)
- `products` (id, name, unit, retail_price, wholesale_price, reorder_level)
- `batches` (id, product_id, batch_no, expiry_date, qty_in_stock, cost_price)
- `invoices` (id, invoice_no, party_id, salesman_id, type, payment_mode, subtotal, discount, total, date, status)
- `invoice_items` (id, invoice_id, product_id, batch_id, qty, rate, amount)
- `payments` (id, party_id, amount, mode, cheque_no, date, recorded_by)
- `ledger_entries` (id, party_id, ref_type, ref_id, debit, credit, balance, date)
- `orders` (id, order_no, party_id, salesman_id, status, total, date) + `order_items`
- `commissions` (id, salesman_id, month, sales_amount, recovery_amount, target, model_used, computed_amount, paid_amount, held_amount, status)
- `expiry_log` (id, batch_id, qty, status[near/expired/damaged/returned/loss], value, date)

All money fields use DECIMAL(12,2). All dates stored as DATE or TIMESTAMP. Use UUIDs for IDs in production.

## Out of scope (do NOT build unless asked)

- WhatsApp invoice sending
- FBR / PRA e-invoice integration
- Native Android mobile app (web-mobile-responsive is enough for now)
- Multi-branch / stock transfers
- Biometric attendance
- Vehicle / GPS tracking
- Urdu language UI (English first, Urdu later if asked)
- Thermal printer integration (use PDF for now)

These are all valid future features but explicitly out of MVP scope.

## Design & UX preferences

- Clean, professional, English UI
- Color theme: deep emerald green (`#0d3b2e` to `#2d7a5f` gradient) for primary, white/stone backgrounds
- Font: Plus Jakarta Sans for body, JetBrains Mono for numbers/codes
- Mobile-responsive (salesmen will use phones in the field eventually)
- KPI cards at top of every report screen
- Tables with clear status badges
- Avoid generic "AI slop" SaaS aesthetics

## Build context

- Single solo developer using Claude Code
- Realistic timeline: 8–12 weeks to production-ready
- Target client price for the build: Rs 2,50,000 – 3,50,000 (one-time)
- Target monthly running cost: Rs 3,600–4,600 (Pakistani VPS hosting everything)
- Recommended client AMC: Rs 18,000–22,000/month bundled (hosting + support + minor changes)

## Coding conventions for this project

- Use TypeScript everywhere
- Prisma for all DB access (no raw SQL except for complex reports)
- Server actions or API routes — pick one pattern and stick to it
- Money always stored as paisa (integer) or DECIMAL — never as floats
- All dates in ISO format internally, format only for display
- Use `Rs ` prefix and `en-PK` locale for number formatting
- Component library: shadcn/ui style (Tailwind + Radix), no external UI libraries
- Forms: React Hook Form + Zod for validation

## Reference: the original client requirements

The owner originally listed exactly these reports. Everything else is value-add we recommended.

```
1. WHOLESALE VS RETAIL REPORT
   Retail Sales, Retail Recovery, Retail Profit
   Wholesale Sales, Wholesale Recovery, Wholesale Profit

2. EXPIRY / DAMAGE STOCK REPORT
   Near Expiry Stock, Expired Stock, Damage Stock
   Returned To Company, Remaining Loss

3. DAILY RECOVERY REPORT
   Old Recovery, Today Recovery
   Cash Recovery, Online Recovery, Cheque Recovery, Total Recovery

4. DAILY SALES REPORT
   Retail Sale, Wholesale Sale
   Cash Sale, Credit Sale, Online Sale, Counter Sale
   Sales Return, Net Sale
```

All four of these reports must exist exactly with these line items. Anything extra (salesmen, commission, party management, inventory) was added by us as recommended-but-not-required.
