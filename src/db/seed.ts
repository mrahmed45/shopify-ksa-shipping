import { pool, query } from './pool';
import { upsertOrder } from '../services/ordersRepo';

interface SeedOrder {
  shopifyOrderId: string;
  orderName: string;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  shippingCity: string;
  shippingAddress1: string;
  shippingZip: string;
}

const SEED_ORDERS: SeedOrder[] = [
  {
    shopifyOrderId: '1001',
    orderName: '#1001',
    customerName: 'Ahmed Ali',
    customerPhone: '0501234567',
    totalAmount: 650.0,
    shippingCity: 'Riyadh',
    shippingAddress1: 'King Fahd Rd',
    shippingZip: '12211',
  },
  {
    shopifyOrderId: '1002',
    orderName: '#1002',
    customerName: 'Sara Mohammed',
    customerPhone: '0559876543',
    totalAmount: 300.0,
    shippingCity: 'Jeddah',
    shippingAddress1: 'Olaya St',
    shippingZip: '23442',
  },
  {
    shopifyOrderId: '1003',
    orderName: '#1003',
    customerName: 'Khalid Otaibi',
    customerPhone: '0533334444',
    totalAmount: 480.0,
    shippingCity: 'Dammam',
    shippingAddress1: 'Prince Mohammed St',
    shippingZip: '32253',
  },
  {
    shopifyOrderId: '1004',
    orderName: '#1004',
    customerName: 'Omar Khan',
    customerPhone: '0561112222',
    totalAmount: 120.0,
    shippingCity: 'Mecca',
    shippingAddress1: 'Ibrahim Al Khalil Rd',
    shippingZip: '24231',
  },
  {
    shopifyOrderId: '1005',
    orderName: '#1005',
    customerName: 'Noura Saud',
    customerPhone: '0567778888',
    totalAmount: 750.0,
    shippingCity: 'Medina',
    shippingAddress1: 'Quba Rd',
    shippingZip: '42311',
  },
];

async function seed(): Promise<void> {
  // eslint-disable-next-line no-console
  console.log('[seed] Inserting dummy pending orders...');
  for (const order of SEED_ORDERS) {
    await upsertOrder({
      ...order,
      currency: 'SAR',
    });
    // Reset to a clean "pending" state (received, nothing collected) for demos.
    await query(
      `UPDATE orders
          SET status = 'received', cod_collected_amount = 0
        WHERE shopify_order_id = $1`,
      [order.shopifyOrderId],
    );
    // eslint-disable-next-line no-console
    console.log(`[seed]  + ${order.orderName} (${order.totalAmount} SAR, ${order.shippingCity})`);
  }
  // eslint-disable-next-line no-console
  console.log(`[seed] Done. ${SEED_ORDERS.length} pending orders ready.`);
  await pool.end();
}

seed().catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error('[seed] Failed:', err);
  process.exit(1);
});
