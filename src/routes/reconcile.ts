import { Router, Request, Response } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse';
import { Readable } from 'stream';
import {
  applyCodCollection,
  logReconciliation,
  ReconcileResult,
} from '../services/ordersRepo';

export const reconcileRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

interface CsvRow {
  shopify_order_id?: string;
  amount_collected?: string;
  carrier_status?: string;
}

interface ReconcileLineResult {
  shopify_order_id: string;
  amount_collected: number;
  carrier_status: string;
  result: ReconcileResult;
}

function parseCsv(buffer: Buffer): Promise<CsvRow[]> {
  return new Promise((resolve, reject) => {
    const rows: CsvRow[] = [];
    Readable.from(buffer)
      .pipe(
        parse({
          columns: true,
          trim: true,
          skip_empty_lines: true,
          bom: true,
        }),
      )
      .on('data', (row: CsvRow) => rows.push(row))
      .on('error', (err) => reject(err))
      .on('end', () => resolve(rows));
  });
}

// POST /api/reconcile-cod
// Accepts a daily carrier settlement CSV (multipart field name: "file") with
// columns: shopify_order_id, amount_collected, carrier_status.
// Matches each row to an order, updates cod_collected_amount and the status.
reconcileRouter.post(
  '/reconcile-cod',
  upload.single('file'),
  async (req: Request, res: Response) => {
    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (!file) {
      return res.status(400).json({ error: 'CSV file is required (multipart field "file")' });
    }

    let rows: CsvRow[];
    try {
      rows = await parseCsv(file.buffer);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown parse error';
      return res.status(400).json({ error: 'Failed to parse CSV', detail: message });
    }

    const results: ReconcileLineResult[] = [];
    const summary = {
      total_rows: rows.length,
      fully_reconciled: 0,
      discrepancy_detected: 0,
      not_found: 0,
      invalid_rows: 0,
    };

    for (const row of rows) {
      const shopifyOrderId = (row.shopify_order_id ?? '').trim();
      const carrierStatus = (row.carrier_status ?? '').trim();
      const amountCollected = parseFloat((row.amount_collected ?? '').trim());

      if (!shopifyOrderId || Number.isNaN(amountCollected)) {
        summary.invalid_rows += 1;
        continue;
      }

      const { result } = await applyCodCollection(shopifyOrderId, amountCollected);
      await logReconciliation(shopifyOrderId, amountCollected, carrierStatus, result);

      if (result === 'fully_reconciled') summary.fully_reconciled += 1;
      else if (result === 'discrepancy_detected') summary.discrepancy_detected += 1;
      else summary.not_found += 1;

      results.push({
        shopify_order_id: shopifyOrderId,
        amount_collected: amountCollected,
        carrier_status: carrierStatus,
        result,
      });
    }

    return res.status(200).json({ summary, results });
  },
);
