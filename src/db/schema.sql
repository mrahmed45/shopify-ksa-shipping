-- Schema for Shopify KSA Shipping Micro-SaaS
-- Run with: psql "$DATABASE_URL" -f src/db/schema.sql
-- or via the migrate script: npm run migrate

CREATE TABLE IF NOT EXISTS orders (
    id                   BIGSERIAL PRIMARY KEY,
    shopify_order_id     TEXT NOT NULL UNIQUE,
    order_name           TEXT,
    customer_name        TEXT,
    customer_phone       TEXT,
    total_amount         NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency             TEXT NOT NULL DEFAULT 'SAR',
    cod_collected_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    carrier              TEXT,
    tracking_number      TEXT,
    tracking_url         TEXT,
    label_url            TEXT,
    shipping_city        TEXT,
    shipping_address1    TEXT,
    shipping_zip         TEXT,
    address_flagged      BOOLEAN NOT NULL DEFAULT FALSE,
    -- Lifecycle status:
    --   received | address_review | fulfilled
    --   fully_reconciled | discrepancy_detected
    status               TEXT NOT NULL DEFAULT 'received',
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_shopify_order_id ON orders (shopify_order_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);

-- Audit trail of carrier reconciliation rows processed from uploaded CSV files.
CREATE TABLE IF NOT EXISTS cod_reconciliation_log (
    id                BIGSERIAL PRIMARY KEY,
    shopify_order_id  TEXT NOT NULL,
    amount_collected  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    carrier_status    TEXT,
    result            TEXT NOT NULL, -- fully_reconciled | discrepancy_detected | not_found
    processed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cod_log_order ON cod_reconciliation_log (shopify_order_id);

-- Keep updated_at fresh on every update.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
CREATE TRIGGER trg_orders_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();
