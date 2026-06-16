import fs from 'fs';
import path from 'path';
import { pool } from './pool';

async function migrate(): Promise<void> {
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
