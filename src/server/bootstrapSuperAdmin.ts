import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { hashPassword, verifyPassword } from './localAuth.ts';

/**
 * Ensures the dedicated Super Admin account configured via environment variables
 * exists and has platform admin privileges, while revoking any legacy demo superadmin.
 * Never hardcodes credentials in source control.
 */
export async function ensureSuperAdminFromEnv(): Promise<void> {
  // Always disable legacy demo superadmin account if present
  try {
    await db
      .update(users)
      .set({ isPlatformAdmin: false, isActive: false })
      .where(eq(users.email, 'superadmin@rukunin.local'));
  } catch {
    // Non-fatal if DB not yet initialized
  }

  const email = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SUPERADMIN_PASSWORD || '';
  const fullName = (process.env.SUPERADMIN_NAME || 'Super Admin RuangRT').trim();

  if (!email || password.length < 8) {
    return;
  }

  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!existing) {
    await db.insert(users).values({
      uid: `local:superadmin-${crypto.randomUUID()}`,
      email,
      passwordHash: hashPassword(password),
      fullName,
      phone: null,
      isActive: true,
      isPlatformAdmin: true,
    });
    console.info(`[auth] Dedicated Super Admin provisioned: ${email}`);
    return;
  }

  const needsPasswordSync = !existing.passwordHash || !verifyPassword(password, existing.passwordHash);
  if (!existing.isPlatformAdmin || !existing.isActive || needsPasswordSync) {
    await db
      .update(users)
      .set({
        isPlatformAdmin: true,
        isActive: true,
        fullName,
        ...(needsPasswordSync ? { passwordHash: hashPassword(password) } : {}),
      })
      .where(eq(users.id, existing.id));
    console.info(`[auth] Dedicated Super Admin synced: ${email}`);
  }
}
