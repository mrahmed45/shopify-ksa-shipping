import express, { Request, Response, NextFunction } from 'express';
import { config } from './config';
import { shopifyRouter } from './routes/shopify';
import { reconcileRouter } from './routes/reconcile';

const app = express();

// Capture the raw body for Shopify HMAC verification while still parsing JSON.
app.use(
  '/webhooks',
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

// Standard JSON parsing for the rest of the API.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: 'shopify-ksa-shipping' });
});

app.use('/webhooks', shopifyRouter);
app.use('/api', reconcileRouter);

// Centralized error handler.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  // eslint-disable-next-line no-console
  console.error('[error]', err.message);
  res.status(500).json({ error: 'Internal server error', detail: err.message });
});

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

function start(): void {
  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`[server] shopify-ksa-shipping listening on port ${config.port}`);
    // eslint-disable-next-line no-console
    console.log(
      `[server] WhatsApp simulate=${config.whatsapp.simulate} | ` +
        `COD threshold=${config.shipping.codHighValueThreshold} SAR`,
    );
  });
}

if (require.main === module) {
  start();
}

export { app, start };
