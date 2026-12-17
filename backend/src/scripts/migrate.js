import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, '../../supabase/schema.sql');

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL || '';

if (!connectionString || connectionString.includes('[YOUR-PASSWORD]')) {
  console.error('❌ กรุณาใส่รหัสผ่านฐานข้อมูลจริงแทน [YOUR-PASSWORD] ใน backend/.env (DIRECT_URL และ DATABASE_URL) ก่อนรัน migration');
  process.exit(1);
}

const cleanUrl = connectionString.replace(/([?&])pgbouncer=true(&?)/i, (_, p1, p2) => (p2 ? p1 : ''));
const needsSsl = /supabase\.(com|co)/i.test(cleanUrl) || /sslmode=require/i.test(cleanUrl);

const client = new Client({
  connectionString: cleanUrl,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

const IGNORABLE_CODES = new Set(['42710', '42P07']); // duplicate_object, duplicate_table

try {
  await client.connect();
  const { rows } = await client.query('select current_database() as db, current_user as usr, now() as ts');
  console.log(`✅ เชื่อมต่อ Postgres สำเร็จ: db=${rows[0].db}, user=${rows[0].usr}`);

  if (process.argv.includes('--check-only')) {
    process.exit(0);
  }

  const sql = fs.readFileSync(schemaPath, 'utf8');
  const statements = sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s && !s.split('\n').every((line) => !line.trim() || line.trim().startsWith('--')));

  for (const stmt of statements) {
    try {
      await client.query(stmt);
    } catch (err) {
      if (IGNORABLE_CODES.has(err.code) || /already member of publication/i.test(err.message)) {
        continue;
      }
      throw err;
    }
  }

  console.log('✅ รัน schema.sql สำเร็จ (ตาราง borrowers, calls, settings พร้อมใช้งาน)');
} catch (err) {
  console.error('❌ เชื่อมต่อหรือรัน migration ไม่สำเร็จ:', err.message);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
