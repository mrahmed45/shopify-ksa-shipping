# Shopify KSA Shipping — Micro-SaaS MVP

تطبيق Micro-SaaS متكامل لتجار Shopify في السعودية. يجمع بين أتمتة الشحن،
ومدقق العنوان الوطني السعودي، وإشعارات التتبع عبر واتساب، ومحرك تسوية مبالغ
الدفع عند الاستلام (COD).

A complete Micro-SaaS MVP for Shopify merchants in Saudi Arabia: shipping
automation, Saudi National Address validation, WhatsApp tracking
notifications, and COD (Cash on Delivery) reconciliation.

## Tech Stack

- **Backend:** Node.js + TypeScript + Express
- **Database:** PostgreSQL / Supabase (`pg`)
- **Integrations:** Shopify Admin API, Shopify Webhooks, WhatsApp Cloud API (virtual)

## Features

### 1. Shipping automation, webhooks & smart no-code rules
- Endpoint `POST /webhooks/orders/create` receives the Shopify `orders/create` webhook (HMAC verified).
- Orders whose shipping `country_code` is not `SA` are ignored.
- Smart rule: `total_price > 500 SAR` → **Aramex (أرامكس)**, otherwise → **SMSA / Saudi Post (سبل - البريد السعودي)**.
- Generates a tracking number + (virtual) shipping label URL, and marks the order **Fulfilled** in Shopify with the tracking info attached.

### 2. Saudi National Address Validator
- Before handing off to the carrier, validates `city`, `address1` (street) and `zip` (5-digit postal code).
- If the ZIP is missing/invalid or the city is unclear, the Shopify order note is updated with:
  `تنبيه: العنوان بحاجة للتدقيق لتقليل احتمالية الارتجاع (RTO)` and the order is flagged for review.

### 3. Smart WhatsApp Tracking
- On successful fulfillment, sends an interactive WhatsApp message containing the customer name, order number, selected carrier (Aramex / SMSA) and the tracking link.
- Set `WHATSAPP_SIMULATE=true` to log messages instead of actually sending them.

### 4. COD Reconciliation engine
- `orders` table: `id, shopify_order_id, customer_phone, total_amount, cod_collected_amount, status`.
- Endpoint `POST /api/reconcile-cod` accepts a daily carrier settlement **CSV** (multipart field `file`).
- CSV columns: `shopify_order_id, amount_collected, carrier_status`.
- Matches each row to an order, updates `cod_collected_amount`, and sets the status to
  **Fully Reconciled** (amount matches) or **Discrepancy Detected** (shortfall).

## Project Structure

```
.
├── package.json
├── tsconfig.json
├── Dockerfile                   # Multi-stage production image
├── docker-compose.yml           # App + PostgreSQL (one command)
├── .env.example
├── src
│   ├── index.ts                 # Main Express server
│   ├── config.ts                # Env configuration
│   ├── db
│   │   ├── schema.sql           # Database tables
│   │   ├── pool.ts              # pg connection pool
│   │   ├── migrate.ts           # Applies schema.sql (waits for DB)
│   │   └── seed.ts              # Seeds dummy pending orders
│   ├── routes
│   │   ├── shopify.ts           # Webhook, address check, shipping rules, WhatsApp
│   │   └── reconcile.ts         # COD CSV reconciliation
│   ├── services
│   │   ├── addressValidator.ts
│   │   ├── carrier.ts
│   │   ├── shopifyClient.ts
│   │   ├── whatsapp.ts
│   │   └── ordersRepo.ts
│   └── types
│       └── shopify.ts
└── tests
    ├── run-demo.sh              # End-to-end demo (webhook + COD reconcile)
    └── fixtures
        ├── test-aramex-reconcile.csv
        ├── test-smsa-reconcile.csv
        └── sample-order-webhook.json
```

## Quick Start with Docker (recommended)

Spins up the Node.js app **and** PostgreSQL together, applies the schema
automatically, and runs in simulate mode (no Shopify/WhatsApp credentials
needed for a local demo).

```bash
# Build the image and start app + database
docker compose up -d --build

# App is now live at http://localhost:3000  (GET /health)

# Seed dummy pending orders for the demo
docker compose exec app node dist/db/seed.js

# Run the full end-to-end demo (webhook + COD reconciliation)
./tests/run-demo.sh

# Tail logs / tear everything down
docker compose logs -f app
docker compose down -v
```

## Local Development (without Docker)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# edit .env with your DATABASE_URL, Shopify and WhatsApp credentials
# (leave Shopify/WhatsApp blank to run in simulate mode)

# 3. Create database tables
npm run migrate:dev      # uses ts-node
# or after build:  npm run build && npm run migrate

# 4. Seed dummy pending orders (optional, for the demo)
npm run seed:dev

# 5. Run in development
npm run dev

# 6. Production build
npm run build && npm start
```

## Demo & Test Scripts

After the app is running (Docker or local) and the DB is seeded:

```bash
npm run demo            # or: ./tests/run-demo.sh
```

The script hits `/health`, posts a sample `orders/create` webhook, then uploads
both carrier CSVs to `/api/reconcile-cod` and prints the reconciliation results.
If `SHOPIFY_WEBHOOK_SECRET` is set in your environment, the webhook request is
HMAC-signed automatically.

### Manual cURL — COD reconciliation

```bash
# Aramex daily settlement (high-value orders)
curl -X POST http://localhost:3000/api/reconcile-cod \
  -F "file=@tests/fixtures/test-aramex-reconcile.csv"

# SMSA / Saudi Post daily settlement
curl -X POST http://localhost:3000/api/reconcile-cod \
  -F "file=@tests/fixtures/test-smsa-reconcile.csv"
```

Expected outcome against the seeded orders: orders whose collected amount equals
the order total become `fully_reconciled`, shortfalls become
`discrepancy_detected`, and unknown order ids are reported as `not_found`.

## API Reference

### `GET /health`
Health check.

### `POST /webhooks/orders/create`
Shopify `orders/create` webhook. Verifies HMAC (`X-Shopify-Hmac-Sha256`),
filters non-SA orders, validates the address, selects the carrier, fulfills the
order and notifies the customer over WhatsApp.

### `POST /api/reconcile-cod`
`multipart/form-data` with a `file` field containing the carrier CSV.

```bash
curl -X POST http://localhost:3000/api/reconcile-cod \
  -F "file=@daily_settlement.csv"
```

Example CSV:

```csv
shopify_order_id,amount_collected,carrier_status
1001,650.00,delivered
1002,300.00,delivered
1003,120.00,partial
```

## Notes
- WhatsApp and Shopify calls run in **simulate** mode automatically when their
  credentials are not configured, so you can test the full pipeline locally
  with only a PostgreSQL database.
