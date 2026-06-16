export interface ShopifyAddress {
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  province?: string | null;
  country?: string | null;
  country_code?: string | null;
  zip?: string | null;
  phone?: string | null;
}

export interface ShopifyCustomer {
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface ShopifyLineItem {
  id: number;
  title: string;
  quantity: number;
}

export interface ShopifyOrder {
  id: number;
  name: string;
  total_price: string;
  currency: string;
  phone?: string | null;
  email?: string | null;
  note?: string | null;
  customer?: ShopifyCustomer | null;
  shipping_address?: ShopifyAddress | null;
  billing_address?: ShopifyAddress | null;
  line_items?: ShopifyLineItem[];
}

export type Carrier = 'aramex' | 'smsa';

export interface CarrierLabel {
  carrier: Carrier;
  carrierLabelAr: string;
  trackingNumber: string;
  trackingUrl: string;
  labelUrl: string;
}

export interface AddressValidationResult {
  valid: boolean;
  issues: string[];
}
