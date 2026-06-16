import fs from 'fs';
import path from 'path';
import { pool } from './pool';

async function waitForDb(maxAttempts = 20, delayMs = 1500): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'unknown';
      // eslint-disable-next-line no-console
      console.log(`[migrate] Waiting for database (attempt ${attempt}/${maxAttempts}): ${message}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('[migrate] Database not reachable after maximum attempts');
}

async function migrate(): Promise<void> {
  await waitForDb();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  // eslint-disable-next-line no-console
  console.log('[migrate] Applying schema from', schemaPath);
  await pool.query(sql);
  // eslint-disable-next-line no-console
  console.log('[migrate] Schema applied successfully.');
  await pool.end();
}

migrate().catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error('[migrate] Failed:', err);
  process.exit(1);
});
