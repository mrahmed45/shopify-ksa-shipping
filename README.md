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
├── .env.example
└── src
    ├── index.ts                 # Main Express server
    ├── config.ts                # Env configuration
    ├── db
    │   ├── schema.sql           # Database tables
    │   ├── pool.ts              # pg connection pool
    │   └── migrate.ts           # Applies schema.sql
    ├── routes
    │   ├── shopify.ts           # Webhook, address check, shipping rules, WhatsApp
    │   └── reconcile.ts         # COD CSV reconciliation
    ├── services
    │   ├── addressValidator.ts
    │   ├── carrier.ts
    │   ├── shopifyClient.ts
    │   ├── whatsapp.ts
    │   └── ordersRepo.ts
    └── types
        └── shopify.ts
```

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# edit .env with your DATABASE_URL, Shopify and WhatsApp credentials

# 3. Create database tables
npm run migrate:dev      # uses ts-node
# or after build:  npm run build && npm run migrate

# 4. Run in development
npm run dev

# 5. Production
npm run build && npm start
```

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
