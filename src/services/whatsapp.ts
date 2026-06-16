import axios from 'axios';
import { config } from '../config';
import { CarrierLabel } from '../types/shopify';

export interface WhatsAppTrackingParams {
  customerName: string;
  customerPhone: string;
  orderName: string;
  label: CarrierLabel;
}

function buildMessageBody(params: WhatsAppTrackingParams): string {
  const { customerName, orderName, label } = params;
  return (
    `مرحباً ${customerName} 👋\n` +
    `تم شحن طلبك رقم ${orderName} عبر ${label.carrierLabelAr}.\n` +
    `رقم التتبع: ${label.trackingNumber}\n` +
    `تابع شحنتك من هنا: ${label.trackingUrl}\n` +
    `شكراً لتسوقك معنا!`
  );
}

// Normalizes a phone number to E.164-ish digits for Saudi numbers.
function normalizePhone(phone: string): string {
  let digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) {
    digits = digits.slice(1);
  }
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0')) {
    // Local Saudi format 05XXXXXXXX -> 9665XXXXXXXX
    digits = `966${digits.slice(1)}`;
  }
  if (!digits.startsWith('966') && digits.length === 9) {
    digits = `966${digits}`;
  }
  return digits;
}

export interface WhatsAppSendResult {
  sent: boolean;
  simulated: boolean;
  to: string;
  body: string;
  messageId?: string;
}

// Sends an interactive tracking message to the customer over the WhatsApp Cloud API.
// When WHATSAPP_SIMULATE=true (or credentials are missing) the message is only logged.
export async function sendTrackingMessage(
  params: WhatsAppTrackingParams,
): Promise<WhatsAppSendResult> {
  const to = normalizePhone(params.customerPhone);
  const body = buildMessageBody(params);

  const credentialsMissing = !config.whatsapp.phoneNumberId || !config.whatsapp.accessToken;

  if (config.whatsapp.simulate || credentialsMissing) {
    // eslint-disable-next-line no-console
    console.log(`[whatsapp:simulate] -> ${to}\n${body}`);
    return { sent: true, simulated: true, to, body };
  }

  const url = `${config.whatsapp.apiUrl}/${config.whatsapp.phoneNumberId}/messages`;
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: true, body },
  };

  const { data } = await axios.post(url, payload, {
    headers: {
      Authorization: `Bearer ${config.whatsapp.accessToken}`,
      'Content-Type': 'application/json',
    },
    timeout: 15000,
  });

  const messageId: string | undefined = data?.messages?.[0]?.id;
  return { sent: true, simulated: false, to, body, messageId };
}
