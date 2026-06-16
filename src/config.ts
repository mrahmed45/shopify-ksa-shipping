import dotenv from 'dotenv';

dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function asBool(value: string): boolean {
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

export const config = {
  port: parseInt(optional('PORT', '3000'), 10),
  nodeEnv: optional('NODE_ENV', 'development'),

  database: {
    url: optional('DATABASE_URL', 'postgres://postgres:postgres@localhost:5432/shopify_ksa'),
    ssl: asBool(optional('DATABASE_SSL', 'false')),
  },

  shopify: {
    storeDomain: optional('SHOPIFY_STORE_DOMAIN', ''),
    accessToken: optional('SHOPIFY_ADMIN_ACCESS_TOKEN', ''),
    apiVersion: optional('SHOPIFY_API_VERSION', '2024-10'),
    webhookSecret: optional('SHOPIFY_WEBHOOK_SECRET', ''),
  },

  whatsapp: {
    apiUrl: optional('WHATSAPP_API_URL', 'https://graph.facebook.com/v21.0'),
    phoneNumberId: optional('WHATSAPP_PHONE_NUMBER_ID', ''),
    accessToken: optional('WHATSAPP_ACCESS_TOKEN', ''),
    simulate: asBool(optional('WHATSAPP_SIMULATE', 'true')),
  },

  shipping: {
    codHighValueThreshold: parseFloat(optional('COD_HIGH_VALUE_THRESHOLD', '500')),
  },
};

export type AppConfig = typeof config;
export { required };
