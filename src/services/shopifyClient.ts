import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';
import { config } from '../config';
import { CarrierLabel } from '../types/shopify';

function adminClient(): AxiosInstance {
  return axios.create({
    baseURL: `https://${config.shopify.storeDomain}/admin/api/${config.shopify.apiVersion}`,
    headers: {
      'X-Shopify-Access-Token': config.shopify.accessToken,
      'Content-Type': 'application/json',
    },
    timeout: 15000,
  });
}

function isConfigured(): boolean {
  return Boolean(config.shopify.storeDomain && config.shopify.accessToken);
}

// Verifies the HMAC-SHA256 signature Shopify attaches to every webhook.
export function verifyWebhookHmac(rawBody: Buffer, hmacHeader: string | undefined): boolean {
  if (!config.shopify.webhookSecret) {
    // No secret configured: skip verification (useful for local testing).
    return true;
  }
  if (!hmacHeader) {
    return false;
  }
  const digest = crypto
    .createHmac('sha256', config.shopify.webhookSecret)
    .update(rawBody)
    .digest('base64');

  const a = Buffer.from(digest);
  const b = Buffer.from(hmacHeader);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

// Appends an address-review note to a Shopify order.
export async function appendOrderNote(shopifyOrderId: number | string, note: string): Promise<void> {
  if (!isConfigured()) {
    // eslint-disable-next-line no-console
    console.log(`[shopify:simulate] Would update order ${shopifyOrderId} note -> "${note}"`);
    return;
  }
  const client = adminClient();
  const { data } = await client.get(`/orders/${shopifyOrderId}.json`, {
    params: { fields: 'id,note' },
  });
  const existingNote: string = data?.order?.note ?? '';
  const merged = existingNote ? `${existingNote}\n${note}` : note;
  await client.put(`/orders/${shopifyOrderId}.json`, {
    order: { id: shopifyOrderId, note: merged },
  });
}

interface FulfillmentResult {
  fulfillmentId: string | number | null;
  simulated: boolean;
}

// Marks an order as Fulfilled and attaches tracking info from the carrier label.
export async function fulfillOrder(
  shopifyOrderId: number | string,
  label: CarrierLabel,
): Promise<FulfillmentResult> {
  if (!isConfigured()) {
    // eslint-disable-next-line no-console
    console.log(
      `[shopify:simulate] Would fulfill order ${shopifyOrderId} via ${label.carrier} ` +
        `tracking=${label.trackingNumber}`,
    );
    return { fulfillmentId: null, simulated: true };
  }

  const client = adminClient();

  // Fetch the fulfillment orders (required by the modern Fulfillment API).
  const { data: foData } = await client.get(`/orders/${shopifyOrderId}/fulfillment_orders.json`);
  const fulfillmentOrders: Array<{ id: number; line_items: Array<{ id: number }> }> =
    foData?.fulfillment_orders ?? [];

  const lineItemsByFulfillmentOrder = fulfillmentOrders.map((fo) => ({
    fulfillment_order_id: fo.id,
  }));

  const trackingCompany = label.carrier === 'aramex' ? 'Aramex' : 'SMSA';

  const { data } = await client.post('/fulfillments.json', {
    fulfillment: {
      line_items_by_fulfillment_order: lineItemsByFulfillmentOrder,
      tracking_info: {
        number: label.trackingNumber,
        url: label.trackingUrl,
        company: trackingCompany,
      },
      notify_customer: false,
    },
  });

  return { fulfillmentId: data?.fulfillment?.id ?? null, simulated: false };
}
