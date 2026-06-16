import crypto from 'crypto';
import { config } from '../config';
import { Carrier, CarrierLabel, ShopifyOrder } from '../types/shopify';

// Smart no-code rule: orders above the configured threshold (default 500 SAR)
// go to Aramex, anything at/below goes to SMSA (Saudi Post / "سبل").
export function selectCarrier(order: ShopifyOrder): Carrier {
  const total = parseFloat(order.total_price || '0');
  return total > config.shipping.codHighValueThreshold ? 'aramex' : 'smsa';
}

const CARRIER_LABELS_AR: Record<Carrier, string> = {
  aramex: 'أرامكس',
  smsa: 'سبل - البريد السعودي',
};

const CARRIER_TRACKING_BASE: Record<Carrier, string> = {
  aramex: 'https://www.aramex.com/sa/en/track/results?ShipmentNumber=',
  smsa: 'https://track.smsaexpress.com/?tracknumbers=',
};

const CARRIER_PREFIX: Record<Carrier, string> = {
  aramex: 'ARX',
  smsa: 'SMSA',
};

function generateTrackingNumber(carrier: Carrier, shopifyOrderId: number | string): string {
  const random = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${CARRIER_PREFIX[carrier]}-${shopifyOrderId}-${random}`;
}

// Generates a tracking number + (virtual) shipping label for the selected carrier.
export function generateCarrierLabel(order: ShopifyOrder, carrier: Carrier): CarrierLabel {
  const trackingNumber = generateTrackingNumber(carrier, order.id);
  const trackingUrl = `${CARRIER_TRACKING_BASE[carrier]}${trackingNumber}`;
  const labelUrl = `https://labels.shopify-ksa-shipping.local/${carrier}/${trackingNumber}.pdf`;

  return {
    carrier,
    carrierLabelAr: CARRIER_LABELS_AR[carrier],
    trackingNumber,
    trackingUrl,
    labelUrl,
  };
}

export function carrierLabelAr(carrier: Carrier): string {
  return CARRIER_LABELS_AR[carrier];
}
