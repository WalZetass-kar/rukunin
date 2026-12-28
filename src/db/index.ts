import dns from 'dns';
import fs from 'fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

// Ensure Node prefers IPv4 when connecting to managed PostgreSQL hosts (e.g. Supabase pooler)
dns.setDefaultResultOrder('ipv4first');

declare global {
  var _postgresPool: Pool | undefined;
}

function normalizeDatabaseUrl(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  // Handle unencoded '@' inside password (e.g. postgres://user:pass@@host:5432/db) or Supabase '[password]' brackets
  const m = /^(postgres(?:ql)?:\/\/)([^:@/]+):(.+)@([^@/]+(?::\d+)?\/.*)$/i.exec(trimmed);
  if (!m) return trimmed;
  const [, scheme, user, rawPass, rest] = m;
  const unwrapped =
    rawPass.startsWith('[') && rawPass.endsWith(']') ? rawPass.slice(1, -1) : rawPass;
  const safePass = unwrapped.includes('@') ? unwrapped.replace(/@/g, '%40') : unwrapped;
  return `${scheme}${user}:${safePass}@${rest}`;
}

function buildSslConfig(useSsl: boolean) {
  if (!useSsl) return false;

  const caInline = process.env['PG_SSL_CA']?.trim();
  const caFile = process.env['PG_SSL_CA_FILE']?.trim();
  const ca = caInline
    ? caInline.replace(/\\n/g, '\n')
    : caFile && fs.existsSync(caFile)
      ? fs.readFileSync(caFile, 'utf8')
      : undefined;

  if (ca) {
    return { ca, rejectUnauthorized: true };
  }

  // Some managed poolers (e.g., Supabase pooler) terminate with an internal CA not in Node's default bundle.
  // Set SQL_SSL_REJECT_UNAUTHORIZED=true when connecting to a host with a publicly trusted CA or provide PG_SSL_CA.
  const rejectUnauthorized = process.env['SQL_SSL_REJECT_UNAUTHORIZED'] === 'true';
  return { rejectUnauthorized };
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = normalizeDatabaseUrl(process.env['DATABASE_URL']);
    const useSsl =
      process.env['SQL_SSL'] === 'true' ||
      (Boolean(databaseUrl) &&
        process.env['SQL_SSL'] !== 'false' &&
        !/localhost|127\.0\.0\.1/i.test(databaseUrl ?? ''));
    const ssl = buildSslConfig(useSsl);

    global._postgresPool = new Pool(
      databaseUrl
        ? {
            connectionString: databaseUrl,
            ssl,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
        : {
            host: process.env['SQL_HOST'],
            port: Number(process.env['SQL_PORT']) || 5432,
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
            ssl,
            max: 10,
            connectionTimeoutMillis: 15000,
          },
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
export { pool };
