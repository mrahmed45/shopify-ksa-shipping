import { query } from '../db/pool';

export interface OrderRow {
  id: number;
  shopify_order_id: string;
  order_name: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  total_amount: string;
  currency: string;
  cod_collected_amount: string;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  label_url: string | null;
  shipping_city: string | null;
  shipping_address1: string | null;
  shipping_zip: string | null;
  address_flagged: boolean;
  status: string;
}

export interface UpsertOrderInput {
  shopifyOrderId: string;
  orderName: string;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  currency: string;
  shippingCity: string;
  shippingAddress1: string;
  shippingZip: string;
}

export async function upsertOrder(input: UpsertOrderInput): Promise<OrderRow> {
  const result = await query<OrderRow>(
    `INSERT INTO orders
       (shopify_order_id, order_name, customer_name, customer_phone,
        total_amount, currency, shipping_city, shipping_address1, shipping_zip, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'received')
     ON CONFLICT (shopify_order_id) DO UPDATE SET
       order_name = EXCLUDED.order_name,
       customer_name = EXCLUDED.customer_name,
       customer_phone = EXCLUDED.customer_phone,
       total_amount = EXCLUDED.total_amount,
       currency = EXCLUDED.currency,
       shipping_city = EXCLUDED.shipping_city,
       shipping_address1 = EXCLUDED.shipping_address1,
       shipping_zip = EXCLUDED.shipping_zip
     RETURNING *`,
    [
      input.shopifyOrderId,
      input.orderName,
      input.customerName,
      input.customerPhone,
      input.totalAmount,
      input.currency,
      input.shippingCity,
      input.shippingAddress1,
      input.shippingZip,
    ],
  );
  return result.rows[0];
}

export async function flagAddressForReview(shopifyOrderId: string): Promise<void> {
  await query(
    `UPDATE orders
        SET address_flagged = TRUE, status = 'address_review'
      WHERE shopify_order_id = $1`,
    [shopifyOrderId],
  );
}

export interface FulfillmentUpdate {
  carrier: string;
  trackingNumber: string;
  trackingUrl: string;
  labelUrl: string;
}

export async function markFulfilled(
  shopifyOrderId: string,
  update: FulfillmentUpdate,
): Promise<void> {
  await query(
    `UPDATE orders
        SET carrier = $2,
            tracking_number = $3,
            tracking_url = $4,
            label_url = $5,
            status = 'fulfilled'
      WHERE shopify_order_id = $1`,
    [
      shopifyOrderId,
      update.carrier,
      update.trackingNumber,
      update.trackingUrl,
      update.labelUrl,
    ],
  );
}

export async function findByShopifyOrderId(shopifyOrderId: string): Promise<OrderRow | null> {
  const result = await query<OrderRow>(
    `SELECT * FROM orders WHERE shopify_order_id = $1`,
    [shopifyOrderId],
  );
  return result.rows[0] ?? null;
}

export type ReconcileResult = 'fully_reconciled' | 'discrepancy_detected' | 'not_found';

export async function applyCodCollection(
  shopifyOrderId: string,
  amountCollected: number,
): Promise<{ result: ReconcileResult; order: OrderRow | null }> {
  const existing = await findByShopifyOrderId(shopifyOrderId);
  if (!existing) {
    return { result: 'not_found', order: null };
  }

  const totalAmount = parseFloat(existing.total_amount);
  const status: ReconcileResult =
    amountCollected + 1e-9 >= totalAmount ? 'fully_reconciled' : 'discrepancy_detected';

  const updated = await query<OrderRow>(
    `UPDATE orders
        SET cod_collected_amount = $2,
            status = $3
      WHERE shopify_order_id = $1
      RETURNING *`,
    [shopifyOrderId, amountCollected, status],
  );

  return { result: status, order: updated.rows[0] };
}

export async function logReconciliation(
  shopifyOrderId: string,
  amountCollected: number,
  carrierStatus: string,
  result: ReconcileResult,
): Promise<void> {
  await query(
    `INSERT INTO cod_reconciliation_log
       (shopify_order_id, amount_collected, carrier_status, result)
     VALUES ($1, $2, $3, $4)`,
    [shopifyOrderId, amountCollected, carrierStatus, result],
  );
}
