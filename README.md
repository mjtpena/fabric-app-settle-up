# Settle Up

Log who paid what and for whom (equal, shares, percentages or exact), convert currencies on the day, and get the smallest set of payments that settles the group.

![Screenshot](apps/settle-up/docs/screenshot.png)


## This repository

```text
apps/settle-up/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## 1. The problem & rules

The December team lunch, the group gift and the offsite taxis were each paid by someone different, some in euros. Everyone owes everyone a few dollars and nobody can say who should pay whom, or how many transfers settle it all.

Settle Up enforces five deterministic accounting rules:
1. **Largest-remainder split:** `base = round(amount × (1 + tipPct) × fxRate, 2)`; shares sum to `base` to the exact cent.
2. **Zero-sum balances:** `balance[m] = Σ paid − Σ owed + Σ paymentsOut − Σ paymentsIn`; `Σ balance = 0`.
3. **Min-cash-flow simplification:** greedy pairing of largest creditor and largest debtor yields at most `n − 1` transfers, with deterministic tie-breaking by member order.
4. **Locked FX per expense:** FX rates are stored per receipt on the day; editing an expense's FX rate re-splits that expense only.
5. **Settled & closed state:** a kitty is settled when every `|balance| < 0.005`; a closed kitty rejects new expenses and payments.

## 2. What it looks like

The home centrepiece is a **haberdashery ribbon counter** (SVG): debtors stand as a column of spools on the left, creditors on the right, each spool's height proportional to its balance, with satin ribbon bands flowing between them. Clicking **Untangle** collapses the 11 pairwise ribbons into the 5 minimal transfers.

- **Lenses (1–5):** Raw debts, Simplified, Balances, By currency, By expense.
- **Tools:** Receipt Spike (add expense & split editor), Settle (record payment with reference & close kitty), Statement (per-person printable ledger), Currency Drawer (per-expense FX rates).
- **Fallbacks:** Pure SVG (works identically with `?nowebgl`), instant swap under `prefers-reduced-motion`, and an accessible List view mirroring every transfer and balance.

## 3. Prerequisites

- Microsoft Fabric Apps workload enabled in your tenant
- A Fabric workspace on a capacity with Edit permission
- Node.js 20+

## 4. Run locally

```bash
npm install
cd apps/settle-up
npm run dev          # demo mode with deterministic seed and persona switcher (port 5287)
npm run dev:fabric   # local dev connected to Fabric
```

## 5. Deploy

```bash
cd apps/settle-up
npx rayfin up --workspace-id <your-workspace-id>
```

## 6. Seed & admin setup

```bash
cd apps/settle-up
npm run seed:fabric -- --admin-email you@org.com
```

The first persona (`Clara Vance`) is the kitty owner/admin in demo mode. In Fabric, assign the owner `sub` to your admin user.

## 7. How it works

| Entity | Purpose | Row-level security |
| --- | --- | --- |
| `Kitty` | Group ledger, base currency, closed flag | Read authenticated; create/update/delete `ownerSub` |
| `Member` | Participant in a kitty | Read authenticated; create/update/delete `ownerSub` |
| `Expense` | Receipt with amount, currency, FX, tip, split mode | Read authenticated; create `createdBySub`; update/delete creator or `ownerSub` |
| `Share` | Computed base-currency share per member | Read authenticated; create/update/delete creator or `ownerSub` |
| `Payment` | Recorded settlement transfer with reference | Read authenticated; create `createdBySub`; update/delete creator or `ownerSub` |

## 8. Known limits

- Membership-based read isolation is not expressible in the current row policy DSL, so all authenticated users can read kitty rows; write operations are scoped by `ownerSub` and `createdBySub`.
- Closed-kitty write blocking and split-sum validation are enforced in `src/domain/`.

## 9. Later

- Multi-kitty switcher and CSV receipt import
- Optional payment confirmation workflow

## 10. Gallery

**Title:** 12 Days of Fabric Apps: Day 6.5 – Settle Up

**Blurb:**
After the December team lunch, group gift, and offsite taxis in two currencies, nobody wants to untangle eleven separate IOUs. Built by Datachain Consulting for AI at Work, Settle Up turns shared expenses into a haberdashery ribbon counter: debtor spools on the left, creditor spools on the right, and satin ribbons showing every debt. One click on Untangle collapses eleven pairwise transfers into five minimal payments, with largest-remainder cent splits, locked per-receipt FX rates, printable statements, and instant settlement tracking.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
