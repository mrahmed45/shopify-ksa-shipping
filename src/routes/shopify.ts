import { Router, Request, Response } from 'express';
import { ShopifyOrder } from '../types/shopify';
import {
  validateSaudiAddress,
  ADDRESS_REVIEW_NOTE,
} from '../services/addressValidator';
import { selectCarrier, generateCarrierLabel } from '../services/carrier';
import {
  verifyWebhookHmac,
  appendOrderNote,
  fulfillOrder,
} from '../services/shopifyClient';
import { sendTrackingMessage } from '../services/whatsapp';
import {
  upsertOrder,
  flagAddressForReview,
  markFulfilled,
} from '../services/ordersRepo';

export const shopifyRouter = Router();

function resolveCustomerName(order: ShopifyOrder): string {
  const ship = order.shipping_address;
  if (ship?.name) return ship.name;
  const first = order.customer?.first_name ?? ship?.first_name ?? '';
  const last = order.customer?.last_name ?? ship?.last_name ?? '';
  const full = `${first} ${last}`.trim();
  return full || 'عميلنا العزيز';
}

function resolveCustomerPhone(order: ShopifyOrder): string {
  return (
    order.shipping_address?.phone ||
    order.customer?.phone ||
    order.phone ||
    ''
  );
}

// POST /webhooks/orders/create
// Receives the Shopify `orders/create` webhook and runs the full pipeline:
// SA filter -> address validation -> carrier selection -> label generation ->
// Shopify fulfillment -> WhatsApp tracking notification.
shopifyRouter.post('/orders/create', async (req: Request, res: Response) => {
  const rawBody: Buffer = (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from('');
  const hmacHeader = req.get('X-Shopify-Hmac-Sha256');

  if (!verifyWebhookHmac(rawBody, hmacHeader)) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }

  const order = req.body as ShopifyOrder;

  if (!order || typeof order.id === 'undefined') {
    return res.status(400).json({ error: 'Invalid order payload' });
  }

  const shopifyOrderId = String(order.id);
  const shippingAddress = order.shipping_address ?? null;
  const countryCode = (shippingAddress?.country_code ?? '').toUpperCase();

  // Acknowledge non-Saudi orders immediately; they are out of scope.
  if (countryCode !== 'SA') {
    return res.status(200).json({
      ignored: true,
      reason: 'non_saudi_order',
      country_code: countryCode || null,
    });
  }

  // Always respond 200 quickly to Shopify; process the pipeline and report inline.
  try {
    const totalAmount = parseFloat(order.total_price || '0');
    const customerName = resolveCustomerName(order);
    const customerPhone = resolveCustomerPhone(order);

    await upsertOrder({
      shopifyOrderId,
      orderName: order.name ?? `#${order.id}`,
      customerName,
      customerPhone,
      totalAmount,
      currency: order.currency ?? 'SAR',
      shippingCity: shippingAddress?.city ?? '',
      shippingAddress1: shippingAddress?.address1 ?? '',
      shippingZip: shippingAddress?.zip ?? '',
    });

    // Saudi National Address validation before handing off to the carrier.
    const validation = validateSaudiAddress(shippingAddress);
    if (!validation.valid) {
      await appendOrderNote(shopifyOrderId, ADDRESS_REVIEW_NOTE);
      await flagAddressForReview(shopifyOrderId);
      return res.status(200).json({
        processed: true,
        address_review: true,
        issues: validation.issues,
        message: ADDRESS_REVIEW_NOTE,
      });
    }

    // Smart no-code shipping rule + (virtual) label generation.
    const carrier = selectCarrier(order);
    const label = generateCarrierLabel(order, carrier);

    // Update Shopify: mark Fulfilled with tracking info.
    const fulfillment = await fulfillOrder(shopifyOrderId, label);

    // Persist fulfillment data locally.
    await markFulfilled(shopifyOrderId, {
      carrier: label.carrier,
      trackingNumber: label.trackingNumber,
      trackingUrl: label.trackingUrl,
      labelUrl: label.labelUrl,
    });

    // Smart WhatsApp tracking notification.
    const whatsapp = await sendTrackingMessage({
      customerName,
      customerPhone,
      orderName: order.name ?? `#${order.id}`,
      label,
    });

    return res.status(200).json({
      processed: true,
      fulfilled: true,
      carrier: label.carrier,
      carrier_label: label.carrierLabelAr,
      tracking_number: label.trackingNumber,
      tracking_url: label.trackingUrl,
      label_url: label.labelUrl,
      shopify_fulfillment_id: fulfillment.fulfillmentId,
      whatsapp_notified: whatsapp.sent,
      whatsapp_simulated: whatsapp.simulated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    // eslint-disable-next-line no-console
    console.error('[webhook:orders/create] processing failed:', message);
    return res.status(500).json({ error: 'Processing failed', detail: message });
  }
});
