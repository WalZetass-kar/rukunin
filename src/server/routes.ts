import crypto from 'crypto';
import express from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  announcements,
  auditLogs,
  cashAccounts,
  expenses,
  feeTypes,
  households,
  invitations,
  invoices,
  joinRequests,
  ledgerEntries,
  memberships,
  paymentAllocations,
  payments,
  residents,
  tenants,
  users,
} from '../db/schema.ts';
import {
  isDemoTenantRecord,
  isDemoUserAccount,
  requireAuth,
  requireTenantRole,
  type AuthRequest,
  type AppRole,
} from '../middleware/auth.ts';
import {
  DomainError,
  approveAndPostExpense,
  createExpense,
  fromSen,
  generateInvoicesForPeriod,
  getCashBalances,
  getTenantSummaryAndReports,
  recordManualIncome,
  recordPayment,
  rejectExpense,
  rejectPayment,
  reversePayment,
  sanitizeImageDataUrl,
  syncOverdueInvoices,
  toSen,
  verifyPayment,
  voidExpense,
  writeAuditLog,
} from './finance.ts';
import { createDemoWorkspaceForUser } from './seedDemo.ts';
import { hashPassword, signLocalToken, verifyPassword } from './localAuth.ts';
import { siagaRouter } from './siagaRoutes.ts';
import { broadcastToSiagaTenant } from './siagaWs.ts';
import { newsRouter } from './newsRoutes.ts';
import { generateDynamicQris, normalizeStaticQris } from '../lib/qris.ts';
import { platformRouter } from './platformRoutes.ts';
import { platformAndroidAppRouter, publicAndroidAppRouter } from './androidAppRoutes.ts';
import { letterRouter, publicLetterVerifyRouter } from './letterRoutes.ts';
import { residentReportRouter } from './reportRoutes.ts';
import { guestRouter } from './guestRoutes.ts';
import { pollRouter } from './pollRoutes.ts';
import { inventoryRouter } from './inventoryRoutes.ts';
import { backupRouter, notificationRouter, profileSignatureRouter } from './backupAndPushRoutes.ts';
import { rondaRouter } from './rondaRoutes.ts';
import { resolveAndNormalizeImageInput, uploadRouter } from './uploadRoutes.ts';
import { initWaBotIfSessionExists, notifyAdminNewTenant } from './waBot.ts';
import {
  checkRateLimit,
  clearMediaAuthCookie,
  getClientIp,
  resolvePublicBaseUrl,
  setMediaAuthCookie,
} from './security.ts';

export const apiRouter = express.Router();
apiRouter.use('/siaga', siagaRouter);
apiRouter.use('/news', newsRouter);
apiRouter.use('/platform/android-app', platformAndroidAppRouter);
apiRouter.use('/platform', platformRouter);
apiRouter.use('/public', publicAndroidAppRouter);
apiRouter.use('/public', publicLetterVerifyRouter);
apiRouter.use('/letters', letterRouter);
apiRouter.use('/reports-ticket', residentReportRouter);
apiRouter.use('/guests', guestRouter);
apiRouter.use('/polls', pollRouter);
apiRouter.use('/inventory', inventoryRouter);
apiRouter.use('/backup', backupRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/profile', profileSignatureRouter);
apiRouter.use('/ronda', rondaRouter);
apiRouter.use('/uploads', uploadRouter);
initWaBotIfSessionExists();

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim()).digest('hex');
}

function handleError(res: express.Response, error: unknown, fallbackMessage: string) {
  if (error instanceof DomainError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: fallbackMessage } });
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const sanitized = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

function normalizeCoordinates(
  rawLat: unknown,
  rawLng: unknown,
): { provided: boolean; latitude: string | null; longitude: string | null } {
  const hasLat = rawLat !== undefined && rawLat !== null && String(rawLat).trim() !== '';
  const hasLng = rawLng !== undefined && rawLng !== null && String(rawLng).trim() !== '';
  if (!hasLat && !hasLng) {
    const explicitlyCleared = rawLat === null && rawLng === null;
    return { provided: explicitlyCleared, latitude: null, longitude: null };
  }
  if (!hasLat || !hasLng) {
    throw new DomainError(400, 'INVALID_COORDINATES', 'Koordinat lintang dan bujur rumah harus diisi berpasangan.');
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new DomainError(400, 'INVALID_COORDINATES', 'Titik koordinat lokasi rumah tidak valid.');
  }
  return {
    provided: true,
    latitude: lat.toFixed(7),
    longitude: lng.toFixed(7),
  };
}

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'rukunin-api', timestamp: new Date().toISOString() });
});

// Local PostgreSQL Authentication (Register, Login, Local Dev Demo)
apiRouter.post('/auth/register', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`auth:register:${ip}`, 10, 60 * 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan pendaftaran. Coba lagi nanti.');
    }

    const { email, password, fullName, phone } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new DomainError(400, 'INVALID_EMAIL', 'Format alamat email tidak valid.');
    }
    if (!cleanName || cleanName.length < 2) {
      throw new DomainError(400, 'INVALID_NAME', 'Nama lengkap minimal 2 karakter.');
    }
    if (rawPassword.length < 8) {
      throw new DomainError(400, 'WEAK_PASSWORD', 'Kata sandi minimal 8 karakter.');
    }

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (existing.length > 0) {
      throw new DomainError(409, 'EMAIL_EXISTS', 'Email sudah terdaftar. Silakan masuk dengan kata sandi.');
    }

    const uid = `local:${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        passwordHash: hashPassword(rawPassword),
        fullName: cleanName.slice(0, 150),
        phone: typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 30) : null,
        isActive: true,
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        isActive: users.isActive,
      });

    const token = signLocalToken(created);
    setMediaAuthCookie(res, req, created.id);
    res.status(201).json({ token, user: created });
  } catch (error) {
    handleError(res, error, 'Gagal mendaftarkan akun lokal.');
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    const ip = getClientIp(req);
    if (!checkRateLimit(`auth:login:${ip}:${cleanEmail || 'anon'}`, 15, 15 * 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan masuk. Tunggu beberapa menit sebelum mencoba lagi.');
    }

    if (!cleanEmail || !rawPassword) {
      throw new DomainError(400, 'MISSING_CREDENTIALS', 'Email dan kata sandi wajib diisi.');
    }

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (!userRow || !userRow.passwordHash || !verifyPassword(rawPassword, userRow.passwordHash)) {
      throw new DomainError(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi salah.');
    }

    if (!userRow.isActive) {
      throw new DomainError(403, 'ACCOUNT_DISABLED', 'Akun dinonaktifkan oleh pengurus.');
    }

    const token = signLocalToken(userRow);
    setMediaAuthCookie(res, req, userRow.id);
    res.json({
      token,
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        phone: userRow.phone,
      },
    });
  } catch (error) {
    handleError(res, error, 'Gagal masuk dengan akun lokal.');
  }
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Public login directory: list active non-demo RT tenants (privacy-safe: name, district, city only)
apiRouter.get('/public/login-directory/tenants', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`public:dir:tenants:${ip}`, 60, 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak permintaan. Coba lagi sebentar.');
    }

    const rows = await db
      .select({
        id: tenants.id,
        name: tenants.name,
        tenantCode: tenants.tenantCode,
        district: tenants.district,
        city: tenants.city,
      })
      .from(tenants)
      .where(eq(tenants.status, 'active'));

    const publicTenants = rows
      .filter((t) => !isDemoTenantRecord(t))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      .map((t) => ({
        id: t.id,
        name: t.name,
        district: t.district,
        city: t.city,
      }));

    res.json({ tenants: publicTenants });
  } catch (error) {
    handleError(res, error, 'Gagal memuat daftar lingkungan RT.');
  }
});

// Public login directory: search active members in a chosen RT (privacy-safe: ONLY userId, fullName, houseCode — no email/phone/NIK)
apiRouter.get('/public/login-directory/tenants/:tenantId/members', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`public:dir:members:${ip}`, 90, 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak pencarian. Tunggu sebentar.');
    }

    const tenantId = String(req.params.tenantId || '').trim();
    if (!UUID_RE.test(tenantId)) {
      throw new DomainError(400, 'INVALID_TENANT_ID', 'ID lingkungan RT tidak valid.');
    }

    const [tenantRow] = await db
      .select({
        id: tenants.id,
        name: tenants.name,
        tenantCode: tenants.tenantCode,
        status: tenants.status,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    if (!tenantRow || tenantRow.status !== 'active' || isDemoTenantRecord(tenantRow)) {
      throw new DomainError(404, 'TENANT_NOT_FOUND', 'Lingkungan RT tidak ditemukan atau belum aktif.');
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const memberRows = await db
      .select({
        userId: users.id,
        fullName: users.fullName,
        isPlatformAdmin: users.isPlatformAdmin,
      })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.status, 'active'),
          eq(users.isActive, true),
        ),
      );

    const residentHouseRows = await db
      .select({
        userId: residents.userId,
        houseCode: households.houseCode,
      })
      .from(residents)
      .innerJoin(households, eq(residents.householdId, households.id))
      .where(and(eq(residents.tenantId, tenantId), eq(residents.status, 'active')));

    const houseByUser = new Map<string, string>();
    for (const r of residentHouseRows) {
      if (r.userId && r.houseCode && !houseByUser.has(r.userId)) {
        houseByUser.set(r.userId, r.houseCode);
      }
    }

    const filtered = memberRows
      .filter((m) => !m.isPlatformAdmin)
      .map((m) => ({
        userId: m.userId,
        fullName: m.fullName,
        houseCode: houseByUser.get(m.userId) ?? null,
      }))
      .filter((m) => {
        if (!q) return true;
        return (
          m.fullName.toLowerCase().includes(q) ||
          (m.houseCode ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));

    res.json({
      total: filtered.length,
      members: filtered.slice(0, 30),
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat daftar warga RT.');
  }
});

// Login by choosing RT + resident name + personal password
apiRouter.post('/auth/login-by-member', async (req, res) => {
  try {
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    const ip = getClientIp(req);
    if (!checkRateLimit(`auth:member:${ip}:${userId || 'anon'}`, 15, 15 * 60_000)) {
      throw new DomainError(
        429,
        'RATE_LIMITED',
        'Terlalu banyak percobaan masuk. Tunggu beberapa menit sebelum mencoba lagi.',
      );
    }

    if (!UUID_RE.test(tenantId) || !UUID_RE.test(userId) || !rawPassword) {
      throw new DomainError(400, 'MISSING_CREDENTIALS', 'Pilih lingkungan RT, nama warga, dan isi kata sandi.');
    }

    const [row] = await db
      .select({
        user: users,
        tenantStatus: tenants.status,
        membershipStatus: memberships.status,
      })
      .from(memberships)
      .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
      .innerJoin(users, eq(memberships.userId, users.id))
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, userId)))
      .limit(1);

    if (
      !row ||
      row.tenantStatus !== 'active' ||
      row.membershipStatus !== 'active' ||
      !row.user.passwordHash ||
      !verifyPassword(rawPassword, row.user.passwordHash)
    ) {
      throw new DomainError(401, 'INVALID_CREDENTIALS', 'Kata sandi salah atau akun tidak terdaftar di RT tersebut.');
    }

    if (!row.user.isActive) {
      throw new DomainError(403, 'ACCOUNT_DISABLED', 'Akun dinonaktifkan oleh pengurus.');
    }

    const token = signLocalToken(row.user);
    setMediaAuthCookie(res, req, row.user.id);
    res.json({
      token,
      user: {
        id: row.user.id,
        uid: row.user.uid,
        email: row.user.email,
        fullName: row.user.fullName,
        phone: row.user.phone,
      },
    });
  } catch (error) {
    handleError(res, error, 'Gagal masuk sebagai warga RT.');
  }
});

// Change own password (for residents/officers replacing default password123 or updating personal password)
apiRouter.post('/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    if (isDemoUserAccount(dbUser)) {
      throw new DomainError(403, 'DEMO_READ_ONLY', 'Akun demo bersifat hanya-baca dan tidak dapat mengubah kata sandi.');
    }

    const ip = getClientIp(req);
    if (!checkRateLimit(`auth:chpwd:${dbUser.id}:${ip}`, 10, 15 * 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan ubah kata sandi. Tunggu sebentar.');
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      throw new DomainError(400, 'MISSING_PASSWORD', 'Kata sandi lama dan kata sandi baru wajib diisi.');
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new DomainError(400, 'WEAK_PASSWORD', 'Kata sandi baru harus antara 6 hingga 128 karakter.');
    }
    if (currentPassword === newPassword) {
      throw new DomainError(400, 'SAME_PASSWORD', 'Kata sandi baru harus berbeda dari kata sandi lama.');
    }

    const [userRow] = await db.select().from(users).where(eq(users.id, dbUser.id)).limit(1);
    if (!userRow || !userRow.passwordHash || !verifyPassword(currentPassword, userRow.passwordHash)) {
      throw new DomainError(401, 'INVALID_CURRENT_PASSWORD', 'Kata sandi saat ini tidak sesuai.');
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword) })
      .where(eq(users.id, dbUser.id));

    res.json({ ok: true, message: 'Kata sandi berhasil diperbarui.' });
  } catch (error) {
    handleError(res, error, 'Gagal memperbarui kata sandi.');
  }
});

apiRouter.post('/auth/logout', (req, res) => {
  clearMediaAuthCookie(res, req);
  res.json({ ok: true });
});

apiRouter.post('/auth/demo-login', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`auth:demo:${ip}`, 30, 15 * 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak permintaan mode demo.');
    }
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCAL_DEMO_AUTH !== 'true') {
      throw new DomainError(403, 'DEMO_DISABLED', 'Login demo lokal dinonaktifkan pada mode produksi.');
    }

    if (req.body?.role === 'super_admin') {
      throw new DomainError(
        403,
        'DEMO_SUPERADMIN_DISABLED',
        'Akses Super Admin hanya melalui login email & kata sandi khusus.',
      );
    }

    const requestedRole =
      req.body?.role === 'resident'
        ? 'resident'
        : req.body?.role === 'treasurer'
          ? 'treasurer'
          : 'rt_chair';

    const chairEmail = 'demo@rukunin.local';
    let [chairUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, chairEmail))
      .limit(1);

    if (!chairUser) {
      const [inserted] = await db
        .insert(users)
        .values({
          uid: 'local:demo-rt-chair',
          email: chairEmail,
          passwordHash: hashPassword('rukunin-demo-123'),
          fullName: 'Bapak Hendra (Ketua RT Demo)',
          phone: '081234567890',
          isActive: true,
        })
        .returning();
      chairUser = inserted;
    }

    let chairMemberships = await db
      .select({ id: memberships.id, tenantId: memberships.tenantId })
      .from(memberships)
      .where(and(eq(memberships.userId, chairUser.id), eq(memberships.status, 'active')))
      .limit(1);

    if (chairMemberships.length === 0) {
      await createDemoWorkspaceForUser(chairUser);
      chairMemberships = await db
        .select({ id: memberships.id, tenantId: memberships.tenantId })
        .from(memberships)
        .where(and(eq(memberships.userId, chairUser.id), eq(memberships.status, 'active')))
        .limit(1);
    }

    if (requestedRole === 'treasurer') {
      const demoTenantId = chairMemberships[0].tenantId;
      const treasurerEmail = 'bendahara-demo@rukunin.local';
      let [treasurerUser] = await db
        .select()
        .from(users)
        .where(eq(users.email, treasurerEmail))
        .limit(1);

      if (!treasurerUser) {
        const [inserted] = await db
          .insert(users)
          .values({
            uid: 'local:demo-treasurer',
            email: treasurerEmail,
            passwordHash: hashPassword('rukunin-demo-123'),
            fullName: 'Ibu Rina (Bendahara Demo)',
            phone: '081288100201',
            isActive: true,
          })
          .returning();
        treasurerUser = inserted;
      }

      const [existingMembership] = await db
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.tenantId, demoTenantId), eq(memberships.userId, treasurerUser.id)))
        .limit(1);

      if (!existingMembership) {
        await db.insert(memberships).values({
          tenantId: demoTenantId,
          userId: treasurerUser.id,
          role: 'treasurer',
          status: 'active',
        });
      }

      const token = signLocalToken(treasurerUser);
      setMediaAuthCookie(res, req, treasurerUser.id);
      res.json({
        token,
        user: {
          id: treasurerUser.id,
          uid: treasurerUser.uid,
          email: treasurerUser.email,
          fullName: treasurerUser.fullName,
          phone: treasurerUser.phone,
        },
      });
      return;
    }

    if (requestedRole === 'resident') {
      const demoTenantId = chairMemberships[0].tenantId;
      const residentEmail = 'warga-demo@rukunin.local';
      let [residentUser] = await db
        .select()
        .from(users)
        .where(eq(users.email, residentEmail))
        .limit(1);

      if (!residentUser) {
        const [inserted] = await db
          .insert(users)
          .values({
            uid: 'local:demo-resident',
            email: residentEmail,
            passwordHash: hashPassword('rukunin-demo-123'),
            fullName: 'Agus Setiawan (Warga Demo)',
            phone: '081288100202',
            isActive: true,
          })
          .returning();
        residentUser = inserted;
      }

      const [existingMembership] = await db
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.tenantId, demoTenantId), eq(memberships.userId, residentUser.id)))
        .limit(1);

      if (!existingMembership) {
        await db.insert(memberships).values({
          tenantId: demoTenantId,
          userId: residentUser.id,
          role: 'resident',
          status: 'active',
        });
      }

      const [linked] = await db
        .select({ id: residents.id })
        .from(residents)
        .where(and(eq(residents.tenantId, demoTenantId), eq(residents.userId, residentUser.id)))
        .limit(1);

      if (!linked) {
        // Link to Blok B-02 (or any unlinked occupied household) so resident demo has unpaid invoices ready to test
        const candidateHouseholds = await db
          .select({ id: households.id, houseCode: households.houseCode })
          .from(households)
          .where(eq(households.tenantId, demoTenantId));
        const targetHouse =
          candidateHouseholds.find((h) => h.houseCode === 'Blok B-02') ??
          candidateHouseholds[candidateHouseholds.length - 1];

        if (targetHouse) {
          const [existingResInHouse] = await db
            .select({ id: residents.id })
            .from(residents)
            .where(
              and(
                eq(residents.tenantId, demoTenantId),
                eq(residents.householdId, targetHouse.id),
                eq(residents.isPrimaryPayer, true),
              ),
            )
            .limit(1);

          if (existingResInHouse) {
            await db
              .update(residents)
              .set({ userId: residentUser.id })
              .where(eq(residents.id, existingResInHouse.id));
          } else {
            await db.insert(residents).values({
              tenantId: demoTenantId,
              householdId: targetHouse.id,
              userId: residentUser.id,
              fullName: residentUser.fullName,
              phone: residentUser.phone,
              relationship: 'Kepala Keluarga',
              isPrimaryPayer: true,
              status: 'active',
            });
          }
        }
      }

      const token = signLocalToken(residentUser);
      setMediaAuthCookie(res, req, residentUser.id);
      res.json({
        token,
        user: {
          id: residentUser.id,
          uid: residentUser.uid,
          email: residentUser.email,
          fullName: residentUser.fullName,
          phone: residentUser.phone,
        },
      });
      return;
    }

    const token = signLocalToken(chairUser);
    setMediaAuthCookie(res, req, chairUser.id);
    res.json({
      token,
      user: {
        id: chairUser.id,
        uid: chairUser.uid,
        email: chairUser.email,
        fullName: chairUser.fullName,
        phone: chairUser.phone,
      },
    });
  } catch (error) {
    handleError(res, error, 'Gagal memulai sesi demo lokal.');
  }
});

// Authenticated user profile + memberships + active tenant
apiRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const userMemberships = await db
      .select({
        membershipId: memberships.id,
        tenantId: memberships.tenantId,
        role: memberships.role,
        status: memberships.status,
        joinedAt: memberships.joinedAt,
        tenantName: tenants.name,
        tenantCode: tenants.tenantCode,
        tenantStatus: tenants.status,
        reviewNote: tenants.reviewNote,
        address: tenants.address,
        district: tenants.district,
        city: tenants.city,
        allowPartialPayments: tenants.allowPartialPayments,
        expenseApprovalThreshold: tenants.expenseApprovalThreshold,
        qrisImageUrl: tenants.qrisImageUrl,
        qrisLabel: tenants.qrisLabel,
        qrisPayload: tenants.qrisPayload,
        bankAccountInfo: tenants.bankAccountInfo,
        logoUrl: tenants.logoUrl,
      })
      .from(memberships)
      .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
      .where(eq(memberships.userId, dbUser.id))
      .orderBy(desc(memberships.joinedAt));

    const requestedTenantId =
      typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'].trim() : '';

    const activeList = userMemberships.filter((m) => m.status === 'active' && m.tenantStatus === 'active');
    const pendingTenants = userMemberships
      .filter((m) => m.tenantStatus === 'pending_review' || m.tenantStatus === 'rejected')
      .map((m) => ({
        tenantId: m.tenantId,
        tenantName: m.tenantName,
        tenantCode: m.tenantCode,
        status: m.tenantStatus,
        reviewNote: m.reviewNote,
      }));
    const activeMembership =
      (requestedTenantId ? activeList.find((m) => m.tenantId === requestedTenantId) : null) ??
      activeList[0] ??
      null;

    let linkedResident = null;
    if (activeMembership) {
      const [resRow] = await db
        .select({
          id: residents.id,
          householdId: residents.householdId,
          fullName: residents.fullName,
          phone: residents.phone,
          relationship: residents.relationship,
          isPrimaryPayer: residents.isPrimaryPayer,
          houseCode: households.houseCode,
          addressDetail: households.addressDetail,
          latitude: households.latitude,
          longitude: households.longitude,
        })
        .from(residents)
        .innerJoin(households, eq(residents.householdId, households.id))
        .where(and(eq(residents.tenantId, activeMembership.tenantId), eq(residents.userId, dbUser.id)));
      linkedResident = resRow ?? null;
    }

    const pendingJoinRequests = await db
      .select({
        id: joinRequests.id,
        tenantName: tenants.name,
        requestedHouseCode: joinRequests.requestedHouseCode,
        status: joinRequests.status,
        createdAt: joinRequests.createdAt,
      })
      .from(joinRequests)
      .innerJoin(tenants, eq(joinRequests.tenantId, tenants.id))
      .where(and(eq(joinRequests.userId, dbUser.id), eq(joinRequests.status, 'pending')));

    setMediaAuthCookie(res, req, dbUser.id);
    const isDemoReadOnly =
      isDemoUserAccount(dbUser) ||
      (!dbUser.isPlatformAdmin && isDemoTenantRecord(activeMembership));
    res.json({
      user: dbUser,
      isDemoReadOnly,
      memberships: activeList,
      activeMembership,
      linkedResident,
      pendingJoinRequests,
      pendingTenants,
    });
  } catch (error) {
    handleError(res, error, 'Gagal memuat profil pengguna.');
  }
});

// Create new RT/RW tenant (Onboarding pengurus)
apiRouter.post('/tenants', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const { name, address, district, city, creatorPhone, setupDefaults } = req.body ?? {};
    if (!name || typeof name !== 'string' || name.trim().length < 3) {
      throw new DomainError(400, 'INVALID_NAME', 'Nama lingkungan RT/RW minimal 3 karakter.');
    }

    if (!dbUser.isPlatformAdmin) {
      const existingOwned = await db
        .select({ tenantId: memberships.tenantId, status: tenants.status })
        .from(memberships)
        .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
        .where(and(eq(memberships.userId, dbUser.id), eq(memberships.role, 'rt_chair')));
      const activeOrPendingCount = existingOwned.filter((t) => t.status !== 'rejected').length;
      if (activeOrPendingCount >= 2) {
        throw new DomainError(
          400,
          'TENANT_QUOTA_EXCEEDED',
          'Setiap akun maksimal dapat mendaftarkan 2 lingkungan RT.',
        );
      }
    }

    const codeSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const tenantCode = `RT-${codeSuffix}`;
    const autoApprove = dbUser.isPlatformAdmin;
    const reviewToken = autoApprove ? null : crypto.randomBytes(24).toString('hex');
    const reviewTokenHash = reviewToken ? hashToken(reviewToken) : null;
    const reviewTokenExpiresAt = reviewToken ? new Date(Date.now() + 72 * 60 * 60 * 1000) : null;

    const created = await db.transaction(async (tx) => {
      if (creatorPhone && typeof creatorPhone === 'string') {
        await tx
          .update(users)
          .set({ phone: creatorPhone.trim() })
          .where(eq(users.id, dbUser.id));
      }

      const [tenant] = await tx
        .insert(tenants)
        .values({
          name: name.trim(),
          tenantCode,
          address: typeof address === 'string' ? address.trim() : null,
          district: typeof district === 'string' ? district.trim() : null,
          city: typeof city === 'string' ? city.trim() : null,
          status: autoApprove ? 'active' : 'pending_review',
          reviewTokenHash,
          reviewTokenExpiresAt,
          reviewedAt: autoApprove ? new Date() : null,
        })
        .returning();

      const [membership] = await tx
        .insert(memberships)
        .values({
          tenantId: tenant.id,
          userId: dbUser.id,
          role: 'rt_chair',
          status: 'active',
        })
        .returning();

      if (setupDefaults !== false) {
        const [kasSampah, kasRonda, kasSosial] = await tx
          .insert(cashAccounts)
          .values([
            { tenantId: tenant.id, name: 'Kas Kebersihan & Sampah', accountType: 'waste', openingBalance: '0.00' },
            { tenantId: tenant.id, name: 'Kas Keamanan & Ronda', accountType: 'security', openingBalance: '0.00' },
            { tenantId: tenant.id, name: 'Kas Sosial & Lingkungan', accountType: 'social', openingBalance: '0.00' },
          ])
          .returning();

        await tx.insert(feeTypes).values([
          {
            tenantId: tenant.id,
            cashAccountId: kasSampah.id,
            name: 'Iuran Kebersihan',
            amount: '30000.00',
            frequency: 'monthly',
            dueDay: 10,
          },
          {
            tenantId: tenant.id,
            cashAccountId: kasRonda.id,
            name: 'Iuran Keamanan & Ronda',
            amount: '50000.00',
            frequency: 'monthly',
            dueDay: 10,
          },
          {
            tenantId: tenant.id,
            cashAccountId: kasSosial.id,
            name: 'Kas Sosial Warga',
            amount: '15000.00',
            frequency: 'monthly',
            dueDay: 10,
          },
        ]);
      }

      await writeAuditLog(tx, {
        tenantId: tenant.id,
        actor: dbUser,
        action: 'tenant.created',
        entityType: 'tenant',
        entityId: tenant.id,
        afterData: { name: tenant.name, tenantCode },
      });

      return { tenant, membership };
    });

    if (created.tenant.status === 'pending_review' && reviewToken) {
      const publicBaseUrl = resolvePublicBaseUrl(req);
      void notifyAdminNewTenant({
        tenantName: created.tenant.name,
        tenantCode: created.tenant.tenantCode,
        address: created.tenant.address,
        district: created.tenant.district,
        city: created.tenant.city,
        creatorName: dbUser.fullName,
        creatorEmail: dbUser.email,
        creatorPhone: typeof creatorPhone === 'string' ? creatorPhone.trim() : dbUser.phone,
        reviewToken,
        publicBaseUrl,
      }).catch((err) => console.error('WA notify failed:', err));
    }

    res.status(201).json(created);
  } catch (error) {
    handleError(res, error, 'Gagal membuat lingkungan RT/RW.');
  }
});

// Create isolated Demo Workspace for evaluation
apiRouter.post('/tenants/demo', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCAL_DEMO_AUTH !== 'true') {
      throw new DomainError(403, 'DEMO_DISABLED', 'Pembuatan workspace demo dinonaktifkan pada mode produksi.');
    }
    if (!checkRateLimit(`tenants:demo:${req.dbUser!.id}`, 5, 60 * 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Batas pembuatan workspace demo tercapai. Coba lagi nanti.');
    }
    const result = await createDemoWorkspaceForUser(req.dbUser!);
    res.status(201).json(result);
  } catch (error) {
    handleError(res, error, 'Gagal membuat workspace demo.');
  }
});

// Update Tenant Profile (rt_chair only)
apiRouter.patch('/tenant', requireAuth, requireTenantRole(['rt_chair']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const { name, address, district, city, allowPartialPayments, expenseApprovalThreshold, logoUrl } = req.body ?? {};
    const updates: Partial<typeof tenants.$inferInsert> = {};
    if (typeof name === 'string' && name.trim().length >= 3) updates.name = name.trim();
    if (typeof address === 'string') updates.address = address.trim();
    if (typeof district === 'string') updates.district = district.trim();
    if (typeof city === 'string') updates.city = city.trim();
    if (typeof allowPartialPayments === 'boolean') updates.allowPartialPayments = allowPartialPayments;
    if (expenseApprovalThreshold !== undefined) {
      const sen = toSen(expenseApprovalThreshold);
      if (sen < 0) throw new DomainError(400, 'INVALID_THRESHOLD', 'Batas approval tidak boleh negatif.');
      updates.expenseApprovalThreshold = fromSen(sen);
    }
    if (logoUrl === null || logoUrl === '') {
      updates.logoUrl = null;
    } else if (typeof logoUrl === 'string') {
      const safeLogo = resolveAndNormalizeImageInput(logoUrl, 'rt-logos', 1_500_000);
      if (!safeLogo) {
        throw new DomainError(400, 'INVALID_LOGO_IMAGE', 'Format logo RT harus PNG/JPG/WebP atau tautan gambar valid.');
      }
      updates.logoUrl = safeLogo;
    }

    const [updated] = await db
      .update(tenants)
      .set(updates)
      .where(eq(tenants.id, ctx.tenantId))
      .returning();

    await writeAuditLog(db, {
      tenantId: ctx.tenantId,
      actor: req.dbUser!,
      action: 'tenant.settings_updated',
      entityType: 'tenant',
      entityId: ctx.tenantId,
      afterData: updates,
    });

    res.json({ tenant: updated });
  } catch (error) {
    handleError(res, error, 'Gagal memperbarui profil RT.');
  }
});

// Get & Update Payment / QRIS Settings (rt_chair & treasurer)
apiRouter.get(
  '/tenant/payment-settings',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [row] = await db
        .select({
          qrisImageUrl: tenants.qrisImageUrl,
          qrisLabel: tenants.qrisLabel,
          qrisPayload: tenants.qrisPayload,
          bankAccountInfo: tenants.bankAccountInfo,
        })
        .from(tenants)
        .where(eq(tenants.id, ctx.tenantId))
        .limit(1);

      res.json({
        paymentSettings: row ?? { qrisImageUrl: null, qrisLabel: null, qrisPayload: null, bankAccountInfo: null },
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat pengaturan QRIS & pembayaran RT.');
    }
  },
);

apiRouter.patch(
  '/tenant/payment-settings',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { qrisImageUrl, qrisLabel, qrisPayload, bankAccountInfo } = req.body ?? {};

      let nextQrisImageUrl: string | null | undefined = undefined;
      if (qrisImageUrl === null || qrisImageUrl === '') {
        nextQrisImageUrl = null;
      } else if (typeof qrisImageUrl === 'string') {
        const safe = resolveAndNormalizeImageInput(qrisImageUrl, 'qris', 1_500_000);
        if (!safe) {
          throw new DomainError(
            400,
            'INVALID_QRIS_IMAGE',
            'Format gambar QRIS harus PNG/JPG/WebP atau tautan gambar valid.',
          );
        }
        nextQrisImageUrl = safe;
      }

      let nextQrisPayload: string | null | undefined = undefined;
      let detectedMerchantName: string | null = null;
      if (qrisPayload === null || qrisPayload === '') {
        nextQrisPayload = null;
      } else if (typeof qrisPayload === 'string') {
        const normalized = normalizeStaticQris(qrisPayload);
        if (!normalized) {
          throw new DomainError(
            400,
            'INVALID_QRIS_PAYLOAD',
            'Kode string QRIS tidak valid atau checksum CRC-16 tidak sesuai standar EMVCo QRIS Indonesia.',
          );
        }
        nextQrisPayload = normalized.payload;
        detectedMerchantName = normalized.info.merchantName;
      }

      const updates: Partial<typeof tenants.$inferInsert> = {};
      if (nextQrisImageUrl !== undefined) updates.qrisImageUrl = nextQrisImageUrl;
      if (nextQrisPayload !== undefined) updates.qrisPayload = nextQrisPayload;
      if (typeof qrisLabel === 'string') {
        const trimmedLabel = qrisLabel.trim();
        updates.qrisLabel = trimmedLabel
          ? trimmedLabel.slice(0, 120)
          : detectedMerchantName
            ? detectedMerchantName.slice(0, 120)
            : null;
      } else if (qrisLabel === null) {
        updates.qrisLabel = detectedMerchantName ? detectedMerchantName.slice(0, 120) : null;
      }
      if (typeof bankAccountInfo === 'string') {
        updates.bankAccountInfo = bankAccountInfo.trim() ? bankAccountInfo.trim().slice(0, 500) : null;
      } else if (bankAccountInfo === null) {
        updates.bankAccountInfo = null;
      }

      const [updated] = await db
        .update(tenants)
        .set(updates)
        .where(eq(tenants.id, ctx.tenantId))
        .returning({
          qrisImageUrl: tenants.qrisImageUrl,
          qrisLabel: tenants.qrisLabel,
          qrisPayload: tenants.qrisPayload,
          bankAccountInfo: tenants.bankAccountInfo,
        });

      await writeAuditLog(db, {
        tenantId: ctx.tenantId,
        actor: req.dbUser!,
        action: 'tenant.payment_settings_updated',
        entityType: 'tenant',
        entityId: ctx.tenantId,
        afterData: {
          hasQris: Boolean(updated?.qrisImageUrl),
          hasDynamicQris: Boolean(updated?.qrisPayload),
          qrisLabel: updated?.qrisLabel ?? null,
          hasBankInfo: Boolean(updated?.bankAccountInfo),
        },
      });

      res.json({ paymentSettings: updated });
    } catch (error) {
      handleError(res, error, 'Gagal menyimpan pengaturan QRIS & pembayaran RT.');
    }
  },
);

apiRouter.get(
  '/tenant/qris/dynamic',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const rawAmount = Number(req.query.amount);
      const amount = Math.round(rawAmount);
      if (!Number.isFinite(amount) || amount < 1 || amount > 999_999_999) {
        throw new DomainError(400, 'INVALID_AMOUNT', 'Nominal QRIS dinamis harus berupa angka Rupiah positif.');
      }

      const [row] = await db
        .select({
          qrisPayload: tenants.qrisPayload,
          qrisLabel: tenants.qrisLabel,
        })
        .from(tenants)
        .where(eq(tenants.id, ctx.tenantId))
        .limit(1);

      if (!row?.qrisPayload) {
        throw new DomainError(
          404,
          'QRIS_PAYLOAD_NOT_CONFIGURED',
          'Payload QRIS statis RT belum tersedia untuk konversi dinamis.',
        );
      }

      const dynamicPayload = generateDynamicQris(row.qrisPayload, amount);
      if (!dynamicPayload) {
        throw new DomainError(400, 'QRIS_CONVERSION_FAILED', 'Gagal mengonversi QRIS statis ke dinamis.');
      }

      res.json({
        amount,
        qrisLabel: row.qrisLabel,
        dynamicPayload,
      });
    } catch (error) {
      handleError(res, error, 'Gagal membuat QRIS dinamis.');
    }
  },
);

// Validate invitation token/code before joining
apiRouter.post('/invitations/validate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`invite:validate:${req.dbUser!.id}:${ip}`, 20, 15 * 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan validasi kode. Coba beberapa menit lagi.');
    }
    const { code } = req.body ?? {};
    if (!code || typeof code !== 'string') {
      throw new DomainError(400, 'INVALID_CODE', 'Kode atau token undangan wajib diisi.');
    }

    const clean = code.trim();
    const tokenHash = hashToken(clean);

    const rows = await db
      .select({
        id: invitations.id,
        tenantId: invitations.tenantId,
        householdId: invitations.householdId,
        inviteCode: invitations.inviteCode,
        purpose: invitations.purpose,
        assignedRole: invitations.assignedRole,
        maxUses: invitations.maxUses,
        usedCount: invitations.usedCount,
        expiresAt: invitations.expiresAt,
        revokedAt: invitations.revokedAt,
        tenantName: tenants.name,
        district: tenants.district,
        city: tenants.city,
      })
      .from(invitations)
      .innerJoin(tenants, eq(invitations.tenantId, tenants.id))
      .where(eq(invitations.tokenHash, tokenHash));

    const matchByCode =
      rows.length > 0
        ? rows
        : await db
            .select({
              id: invitations.id,
              tenantId: invitations.tenantId,
              householdId: invitations.householdId,
              inviteCode: invitations.inviteCode,
              purpose: invitations.purpose,
              assignedRole: invitations.assignedRole,
              maxUses: invitations.maxUses,
              usedCount: invitations.usedCount,
              expiresAt: invitations.expiresAt,
              revokedAt: invitations.revokedAt,
              tenantName: tenants.name,
              district: tenants.district,
              city: tenants.city,
            })
            .from(invitations)
            .innerJoin(tenants, eq(invitations.tenantId, tenants.id))
            .where(eq(invitations.inviteCode, clean.toUpperCase()));

    const inv = matchByCode[0];
    if (!inv) {
      throw new DomainError(404, 'INVITATION_NOT_FOUND', 'Kode undangan tidak ditemukan.');
    }
    if (inv.revokedAt) {
      throw new DomainError(400, 'INVITATION_REVOKED', 'Undangan ini telah dicabut oleh pengurus.');
    }
    if (new Date(inv.expiresAt) < new Date()) {
      throw new DomainError(400, 'INVITATION_EXPIRED', 'Masa berlaku undangan sudah habis.');
    }
    if (inv.usedCount >= inv.maxUses) {
      throw new DomainError(400, 'INVITATION_EXHAUSTED', 'Batas penggunaan undangan telah tercapai.');
    }

    res.json({
      invitation: {
        id: inv.id,
        inviteCode: inv.inviteCode,
        purpose: inv.purpose,
        assignedRole: inv.assignedRole,
        tenantName: inv.tenantName,
        district: inv.district,
        city: inv.city,
      },
    });
  } catch (error) {
    handleError(res, error, 'Gagal memvalidasi undangan.');
  }
});

// Submit join request using validated invitation
apiRouter.post('/join-requests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`join:submit:${req.dbUser!.id}:${ip}`, 15, 15 * 60_000)) {
      throw new DomainError(429, 'RATE_LIMITED', 'Terlalu banyak pengiriman permintaan gabung. Tunggu sebentar.');
    }
    const dbUser = req.dbUser!;
    const { code, fullName, phone, requestedHouseCode, requestedAddressDetail, note, latitude, longitude } = req.body ?? {};
    if (!code || typeof code !== 'string') {
      throw new DomainError(400, 'INVALID_CODE', 'Kode undangan wajib diisi.');
    }
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      throw new DomainError(400, 'INVALID_NAME', 'Nama lengkap wajib diisi.');
    }
    const coords = normalizeCoordinates(latitude, longitude);

    const clean = code.trim();
    const tokenHash = hashToken(clean);

    let [inv] = await db.select().from(invitations).where(eq(invitations.tokenHash, tokenHash));
    if (!inv) {
      [inv] = await db.select().from(invitations).where(eq(invitations.inviteCode, clean.toUpperCase()));
    }
    if (!inv || inv.revokedAt || new Date(inv.expiresAt) < new Date() || inv.usedCount >= inv.maxUses) {
      throw new DomainError(400, 'INVITATION_INVALID', 'Undangan tidak valid atau sudah kedaluwarsa.');
    }

    const existingMembership = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.tenantId, inv.tenantId), eq(memberships.userId, dbUser.id), eq(memberships.status, 'active')));
    if (existingMembership.length > 0) {
      throw new DomainError(400, 'ALREADY_MEMBER', 'Anda sudah terdaftar aktif di lingkungan RT ini.');
    }

    const [created] = await db
      .insert(joinRequests)
      .values({
        tenantId: inv.tenantId,
        invitationId: inv.id,
        userId: dbUser.id,
        householdId: inv.householdId,
        requestedHouseCode: typeof requestedHouseCode === 'string' ? requestedHouseCode.trim() : null,
        requestedAddressDetail:
          typeof requestedAddressDetail === 'string' && requestedAddressDetail.trim()
            ? requestedAddressDetail.trim().slice(0, 300)
            : null,
        latitude: coords.latitude,
        longitude: coords.longitude,
        fullName: fullName.trim(),
        phone: typeof phone === 'string' ? phone.trim() : null,
        note: typeof note === 'string' ? note.trim() : null,
        status: 'pending',
      })
      .returning();

    res.status(201).json({ joinRequest: created });
  } catch (error) {
    handleError(res, error, 'Gagal mengirim permintaan bergabung.');
  }
});

// Memberships & Invitations management (Pengurus)
apiRouter.get('/memberships', requireAuth, requireTenantRole(['rt_chair', 'treasurer']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const list = await db
      .select({
        id: memberships.id,
        userId: memberships.userId,
        role: memberships.role,
        status: memberships.status,
        joinedAt: memberships.joinedAt,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
      })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .where(eq(memberships.tenantId, ctx.tenantId))
      .orderBy(memberships.joinedAt);

    res.json({ memberships: list });
  } catch (error) {
    handleError(res, error, 'Gagal memuat daftar pengurus dan anggota.');
  }
});

apiRouter.patch('/memberships/:id/role', requireAuth, requireTenantRole(['rt_chair']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const { role } = req.body ?? {};
    const validRoles: AppRole[] = ['rt_chair', 'treasurer', 'staff', 'resident'];
    if (!validRoles.includes(role)) {
      throw new DomainError(400, 'INVALID_ROLE', 'Role tidak valid.');
    }

    const [target] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.id, req.params.id), eq(memberships.tenantId, ctx.tenantId)));

    if (!target) {
      throw new DomainError(404, 'MEMBERSHIP_NOT_FOUND', 'Keanggotaan tidak ditemukan.');
    }

    const [updated] = await db
      .update(memberships)
      .set({ role })
      .where(and(eq(memberships.id, target.id), eq(memberships.tenantId, ctx.tenantId)))
      .returning();

    await writeAuditLog(db, {
      tenantId: ctx.tenantId,
      actor: req.dbUser!,
      action: 'membership.role_updated',
      entityType: 'membership',
      entityId: target.id,
      beforeData: { role: target.role },
      afterData: { role },
    });

    res.json({ membership: updated });
  } catch (error) {
    handleError(res, error, 'Gagal mengubah peran anggota.');
  }
});

apiRouter.get('/invitations', requireAuth, requireTenantRole(['rt_chair', 'treasurer']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const list = await db
      .select({
        id: invitations.id,
        inviteCode: invitations.inviteCode,
        householdId: invitations.householdId,
        purpose: invitations.purpose,
        assignedRole: invitations.assignedRole,
        maxUses: invitations.maxUses,
        usedCount: invitations.usedCount,
        expiresAt: invitations.expiresAt,
        revokedAt: invitations.revokedAt,
        createdAt: invitations.createdAt,
      })
      .from(invitations)
      .where(eq(invitations.tenantId, ctx.tenantId))
      .orderBy(desc(invitations.createdAt));
    res.json({ invitations: list });
  } catch (error) {
    handleError(res, error, 'Gagal memuat daftar undangan.');
  }
});

apiRouter.post('/invitations', requireAuth, requireTenantRole(['rt_chair', 'treasurer']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const { householdId, purpose, assignedRole, maxUses, expiresInDays } = req.body ?? {};
    const validPurpose = purpose === 'staff_join' ? 'staff_join' : 'resident_join';
    const allowedAssignedRole =
      validPurpose === 'staff_join' && ['treasurer', 'staff'].includes(assignedRole)
        ? assignedRole
        : 'resident';

    if (householdId) {
      const [h] = await db
        .select()
        .from(households)
        .where(and(eq(households.id, householdId), eq(households.tenantId, ctx.tenantId)));
      if (!h) throw new DomainError(404, 'HOUSEHOLD_NOT_FOUND', 'Rumah tangga tidak ditemukan.');
    }

    const rawToken = crypto.randomBytes(20).toString('hex');
    const inviteCode = `RKN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const days = Math.min(90, Math.max(1, Number(expiresInDays) || 14));
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const [created] = await db
      .insert(invitations)
      .values({
        tenantId: ctx.tenantId,
        householdId: householdId || null,
        tokenHash: hashToken(rawToken),
        inviteCode,
        purpose: validPurpose,
        assignedRole: allowedAssignedRole,
        maxUses: Math.min(100, Math.max(1, Number(maxUses) || 100)),
        expiresAt,
        createdBy: req.dbUser!.id,
      })
      .returning();

    await writeAuditLog(db, {
      tenantId: ctx.tenantId,
      actor: req.dbUser!,
      action: 'invitation.created',
      entityType: 'invitation',
      entityId: created.id,
      afterData: { inviteCode, purpose: validPurpose, assignedRole: allowedAssignedRole },
    });

    res.status(201).json({
      invitation: {
        ...created,
        rawToken,
      },
    });
  } catch (error) {
    handleError(res, error, 'Gagal membuat undangan warga.');
  }
});

apiRouter.post('/invitations/:id/revoke', requireAuth, requireTenantRole(['rt_chair']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const [updated] = await db
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(and(eq(invitations.id, req.params.id), eq(invitations.tenantId, ctx.tenantId)))
      .returning();

    if (!updated) throw new DomainError(404, 'INVITATION_NOT_FOUND', 'Undangan tidak ditemukan.');
    res.json({ invitation: updated });
  } catch (error) {
    handleError(res, error, 'Gagal mencabut undangan.');
  }
});

// Join Requests approval flow
apiRouter.get('/join-requests', requireAuth, requireTenantRole(['rt_chair', 'treasurer']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const list = await db
      .select()
      .from(joinRequests)
      .where(eq(joinRequests.tenantId, ctx.tenantId))
      .orderBy(desc(joinRequests.createdAt));
    res.json({ joinRequests: list });
  } catch (error) {
    handleError(res, error, 'Gagal memuat permintaan bergabung.');
  }
});

apiRouter.post('/join-requests/:id/approve', requireAuth, requireTenantRole(['rt_chair']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const { householdId, role, createHouseholdFromRequest } = req.body ?? {};

    const result = await db.transaction(async (tx) => {
      const [jr] = await tx
        .select()
        .from(joinRequests)
        .where(and(eq(joinRequests.id, req.params.id), eq(joinRequests.tenantId, ctx.tenantId)));

      if (!jr) throw new DomainError(404, 'JOIN_REQUEST_NOT_FOUND', 'Permintaan tidak ditemukan.');
      if (jr.status !== 'pending') throw new DomainError(400, 'ALREADY_PROCESSED', 'Permintaan sudah diproses.');

      const [inv] = await tx.select().from(invitations).where(eq(invitations.id, jr.invitationId));
      const finalRole = ['rt_chair', 'treasurer', 'staff', 'resident'].includes(role)
        ? role
        : inv?.assignedRole ?? 'resident';

      let targetHouseholdId = householdId || jr.householdId || null;
      if (createHouseholdFromRequest && jr.requestedHouseCode?.trim()) {
        const cleanCode = jr.requestedHouseCode.trim();
        const [existingByCode] = await tx
          .select()
          .from(households)
          .where(and(eq(households.tenantId, ctx.tenantId), eq(households.houseCode, cleanCode)))
          .limit(1);
        if (existingByCode) {
          targetHouseholdId = existingByCode.id;
        } else {
          const [createdHh] = await tx
            .insert(households)
            .values({
              tenantId: ctx.tenantId,
              houseCode: cleanCode,
              addressDetail: jr.requestedAddressDetail ?? null,
              occupancyStatus: 'occupied',
              latitude: jr.latitude ?? null,
              longitude: jr.longitude ?? null,
              locationUpdatedAt: jr.latitude && jr.longitude ? new Date() : null,
            })
            .returning();
          targetHouseholdId = createdHh.id;
        }
      }

      if (targetHouseholdId) {
        const [hh] = await tx
          .select()
          .from(households)
          .where(and(eq(households.id, targetHouseholdId), eq(households.tenantId, ctx.tenantId)));
        if (!hh) throw new DomainError(404, 'HOUSEHOLD_NOT_FOUND', 'Rumah tangga tidak valid.');

        const hhUpdates: Partial<typeof households.$inferInsert> = {};
        if (jr.latitude && jr.longitude && (!hh.latitude || !hh.longitude)) {
          hhUpdates.latitude = jr.latitude;
          hhUpdates.longitude = jr.longitude;
          hhUpdates.locationUpdatedAt = new Date();
        }
        if (jr.requestedAddressDetail && !hh.addressDetail) {
          hhUpdates.addressDetail = jr.requestedAddressDetail;
        }
        if (Object.keys(hhUpdates).length > 0) {
          await tx.update(households).set(hhUpdates).where(eq(households.id, hh.id));
        }

        await tx.insert(residents).values({
          tenantId: ctx.tenantId,
          householdId: hh.id,
          userId: jr.userId,
          fullName: jr.fullName,
          phone: jr.phone,
          relationship: 'Anggota / Penanggung Jawab',
          isPrimaryPayer: true,
          status: 'active',
        });
      }

      await tx
        .insert(memberships)
        .values({
          tenantId: ctx.tenantId,
          userId: jr.userId,
          role: finalRole,
          status: 'active',
        })
        .onConflictDoUpdate({
          target: [memberships.tenantId, memberships.userId],
          set: { role: finalRole, status: 'active' },
        });

      if (inv) {
        await tx
          .update(invitations)
          .set({ usedCount: inv.usedCount + 1 })
          .where(eq(invitations.id, inv.id));
      }

      const [updated] = await tx
        .update(joinRequests)
        .set({
          status: 'approved',
          householdId: targetHouseholdId,
          reviewedBy: req.dbUser!.id,
          reviewedAt: new Date(),
        })
        .where(eq(joinRequests.id, jr.id))
        .returning();

      await writeAuditLog(tx, {
        tenantId: ctx.tenantId,
        actor: req.dbUser!,
        action: 'join_request.approved',
        entityType: 'join_request',
        entityId: jr.id,
        afterData: { fullName: jr.fullName, role: finalRole, householdId: targetHouseholdId },
      });

      return updated;
    });

    res.json({ joinRequest: result });
  } catch (error) {
    handleError(res, error, 'Gagal menyetujui permintaan warga.');
  }
});

apiRouter.post('/join-requests/:id/reject', requireAuth, requireTenantRole(['rt_chair']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const { reason } = req.body ?? {};
    const [updated] = await db
      .update(joinRequests)
      .set({
        status: 'rejected',
        reviewedBy: req.dbUser!.id,
        reviewedAt: new Date(),
        rejectionReason: typeof reason === 'string' ? reason.trim() : 'Ditolak oleh pengurus',
      })
      .where(and(eq(joinRequests.id, req.params.id), eq(joinRequests.tenantId, ctx.tenantId)))
      .returning();

    if (!updated) throw new DomainError(404, 'JOIN_REQUEST_NOT_FOUND', 'Permintaan tidak ditemukan.');
    res.json({ joinRequest: updated });
  } catch (error) {
    handleError(res, error, 'Gagal menolak permintaan warga.');
  }
});

// Households & Residents (Pengurus / Petugas)
apiRouter.get(
  '/households',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      await syncOverdueInvoices(ctx.tenantId);
      const hhList = await db
        .select()
        .from(households)
        .where(eq(households.tenantId, ctx.tenantId))
        .orderBy(households.houseCode);

      const resList = await db
        .select()
        .from(residents)
        .where(eq(residents.tenantId, ctx.tenantId))
        .orderBy(residents.createdAt);

      const invList = await db
        .select()
        .from(invoices)
        .where(eq(invoices.tenantId, ctx.tenantId));

      const resByHouse = new Map<string, typeof resList>();
      for (const r of resList) {
        const arr = resByHouse.get(r.householdId) ?? [];
        arr.push(r);
        resByHouse.set(r.householdId, arr);
      }

      const arrearsByHouse = new Map<string, number>();
      for (const inv of invList) {
        if (inv.status === 'cancelled' || inv.status === 'paid') continue;
        const rem = Math.max(0, toSen(inv.amount) - toSen(inv.paidAmount));
        arrearsByHouse.set(inv.householdId, (arrearsByHouse.get(inv.householdId) ?? 0) + rem);
      }

      const enriched = hhList.map((h) => ({
        ...h,
        residents: resByHouse.get(h.id) ?? [],
        outstandingAmount: fromSen(arrearsByHouse.get(h.id) ?? 0),
      }));

      res.json({ households: enriched });
    } catch (error) {
      handleError(res, error, 'Gagal memuat data rumah tangga.');
    }
  },
);

function normalize16DigitId(raw: unknown, label: string): string | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw).replace(/[\s-]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d{16}$/.test(cleaned)) {
    throw new DomainError(400, 'INVALID_IDENTITY_NUMBER', `${label} harus terdiri dari 16 digit angka.`);
  }
  return cleaned;
}

function normalizeBirthDate(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new DomainError(400, 'INVALID_BIRTH_DATE', 'Format tanggal lahir tidak valid (gunakan YYYY-MM-DD).');
  }
  return trimmed;
}

const RESIDENCY_STATUS_SET = new Set(['tetap', 'kontrak', 'kos', 'sementara']);

apiRouter.post(
  '/households',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const {
        houseCode,
        addressDetail,
        occupancyStatus,
        latitude,
        longitude,
        primaryResidentName,
        primaryResidentPhone,
        primaryResidentNik,
        primaryResidentNoKk,
        primaryResidentBirthPlace,
        primaryResidentBirthDate,
        primaryResidentGender,
        primaryResidentOccupation,
        primaryResidentResidencyStatus,
      } = req.body ?? {};
      if (!houseCode || typeof houseCode !== 'string' || houseCode.trim().length < 1) {
        throw new DomainError(400, 'INVALID_HOUSE_CODE', 'Nomor rumah/blok wajib diisi.');
      }
      const coords = normalizeCoordinates(latitude, longitude);
      const cleanNik = normalize16DigitId(primaryResidentNik, 'NIK');
      const cleanNoKk = normalize16DigitId(primaryResidentNoKk, 'Nomor KK');
      const cleanBirthDate = normalizeBirthDate(primaryResidentBirthDate);
      const cleanResidencyStatus =
        typeof primaryResidentResidencyStatus === 'string' && RESIDENCY_STATUS_SET.has(primaryResidentResidencyStatus)
          ? primaryResidentResidencyStatus
          : 'tetap';

      const created = await db.transaction(async (tx) => {
        const [hh] = await tx
          .insert(households)
          .values({
            tenantId: ctx.tenantId,
            houseCode: houseCode.trim(),
            addressDetail: typeof addressDetail === 'string' ? addressDetail.trim() : null,
            latitude: coords.latitude,
            longitude: coords.longitude,
            locationUpdatedAt: coords.latitude && coords.longitude ? new Date() : null,
            occupancyStatus: ['occupied', 'vacant', 'inactive'].includes(occupancyStatus)
              ? occupancyStatus
              : 'occupied',
          })
          .returning();

        let primaryResident = null;
        if (typeof primaryResidentName === 'string' && primaryResidentName.trim().length > 0) {
          const [r] = await tx
            .insert(residents)
            .values({
              tenantId: ctx.tenantId,
              householdId: hh.id,
              fullName: primaryResidentName.trim(),
              nik: cleanNik,
              noKk: cleanNoKk,
              birthPlace:
                typeof primaryResidentBirthPlace === 'string' && primaryResidentBirthPlace.trim()
                  ? primaryResidentBirthPlace.trim()
                  : null,
              birthDate: cleanBirthDate,
              gender:
                primaryResidentGender === 'Laki-laki' || primaryResidentGender === 'Perempuan'
                  ? primaryResidentGender
                  : null,
              occupation:
                typeof primaryResidentOccupation === 'string' && primaryResidentOccupation.trim()
                  ? primaryResidentOccupation.trim()
                  : null,
              residencyStatus: cleanResidencyStatus,
              phone: typeof primaryResidentPhone === 'string' && primaryResidentPhone.trim() ? primaryResidentPhone.trim() : null,
              relationship: 'Kepala Keluarga',
              isPrimaryPayer: true,
              status: 'active',
            })
            .returning();
          primaryResident = r;
        }

        await writeAuditLog(tx, {
          tenantId: ctx.tenantId,
          actor: req.dbUser!,
          action: 'household.created',
          entityType: 'household',
          entityId: hh.id,
          afterData: { houseCode: hh.houseCode, primaryResidentName: primaryResident?.fullName ?? null },
        });

        return { household: hh, primaryResident };
      });

      res.status(201).json(created);
    } catch (error) {
      handleError(res, error, 'Gagal menambahkan rumah tangga (pastikan nomor rumah belum terdaftar).');
    }
  },
);

apiRouter.patch(
  '/households/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { houseCode, addressDetail, occupancyStatus, latitude, longitude } = req.body ?? {};
      const coords = normalizeCoordinates(latitude, longitude);
      const updates: Partial<typeof households.$inferInsert> = {};
      if (typeof houseCode === 'string' && houseCode.trim()) updates.houseCode = houseCode.trim();
      if (typeof addressDetail === 'string') updates.addressDetail = addressDetail.trim();
      if (['occupied', 'vacant', 'inactive'].includes(occupancyStatus)) updates.occupancyStatus = occupancyStatus;
      if (coords.provided) {
        updates.latitude = coords.latitude;
        updates.longitude = coords.longitude;
        updates.locationUpdatedAt = coords.latitude && coords.longitude ? new Date() : null;
      }

      const [updated] = await db
        .update(households)
        .set(updates)
        .where(and(eq(households.id, req.params.id), eq(households.tenantId, ctx.tenantId)))
        .returning();

      if (!updated) throw new DomainError(404, 'HOUSEHOLD_NOT_FOUND', 'Rumah tidak ditemukan.');
      res.json({ household: updated });
    } catch (error) {
      handleError(res, error, 'Gagal mengubah data rumah.');
    }
  },
);

apiRouter.delete(
  '/households/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [deleted] = await db
        .delete(households)
        .where(and(eq(households.id, req.params.id), eq(households.tenantId, ctx.tenantId)))
        .returning();
      if (!deleted) throw new DomainError(404, 'HOUSEHOLD_NOT_FOUND', 'Rumah tidak ditemukan.');
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus rumah (pastikan tidak ada tagihan aktif).');
    }
  },
);

apiRouter.post(
  '/residents',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const {
        householdId,
        fullName,
        nik,
        noKk,
        birthPlace,
        birthDate,
        gender,
        occupation,
        residencyStatus,
        phone,
        relationship,
        isPrimaryPayer,
        linkCurrentUser,
      } = req.body ?? {};
      if (!householdId || !fullName || typeof fullName !== 'string') {
        throw new DomainError(400, 'INVALID_RESIDENT', 'Rumah dan nama warga wajib diisi.');
      }

      const [hh] = await db
        .select()
        .from(households)
        .where(and(eq(households.id, householdId), eq(households.tenantId, ctx.tenantId)));
      if (!hh) throw new DomainError(404, 'HOUSEHOLD_NOT_FOUND', 'Rumah tangga tidak ditemukan.');

      const cleanNik = normalize16DigitId(nik, 'NIK');
      const cleanNoKk = normalize16DigitId(noKk, 'Nomor KK');
      const cleanBirthDate = normalizeBirthDate(birthDate);

      const [created] = await db
        .insert(residents)
        .values({
          tenantId: ctx.tenantId,
          householdId: hh.id,
          userId: linkCurrentUser ? req.dbUser!.id : null,
          fullName: fullName.trim(),
          nik: cleanNik,
          noKk: cleanNoKk,
          birthPlace: typeof birthPlace === 'string' && birthPlace.trim() ? birthPlace.trim() : null,
          birthDate: cleanBirthDate,
          gender: gender === 'Laki-laki' || gender === 'Perempuan' ? gender : null,
          occupation: typeof occupation === 'string' && occupation.trim() ? occupation.trim() : null,
          residencyStatus:
            typeof residencyStatus === 'string' && RESIDENCY_STATUS_SET.has(residencyStatus) ? residencyStatus : 'tetap',
          phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
          relationship: typeof relationship === 'string' && relationship.trim() ? relationship.trim() : 'Anggota Keluarga',
          isPrimaryPayer: Boolean(isPrimaryPayer),
          status: 'active',
        })
        .returning();

      res.status(201).json({ resident: created });
    } catch (error) {
      handleError(res, error, 'Gagal menambahkan data warga.');
    }
  },
);

apiRouter.patch(
  '/residents/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const {
        fullName,
        nik,
        noKk,
        birthPlace,
        birthDate,
        gender,
        occupation,
        residencyStatus,
        phone,
        relationship,
        status,
        isPrimaryPayer,
      } = req.body ?? {};
      const updates: Partial<typeof residents.$inferInsert> = {};
      if (typeof fullName === 'string' && fullName.trim()) updates.fullName = fullName.trim();
      if (nik !== undefined) updates.nik = normalize16DigitId(nik, 'NIK');
      if (noKk !== undefined) updates.noKk = normalize16DigitId(noKk, 'Nomor KK');
      if (birthPlace !== undefined) updates.birthPlace = typeof birthPlace === 'string' && birthPlace.trim() ? birthPlace.trim() : null;
      if (birthDate !== undefined) updates.birthDate = normalizeBirthDate(birthDate);
      if (gender !== undefined) updates.gender = gender === 'Laki-laki' || gender === 'Perempuan' ? gender : null;
      if (occupation !== undefined) updates.occupation = typeof occupation === 'string' && occupation.trim() ? occupation.trim() : null;
      if (typeof residencyStatus === 'string' && RESIDENCY_STATUS_SET.has(residencyStatus)) {
        updates.residencyStatus = residencyStatus;
      }
      if (phone !== undefined) updates.phone = typeof phone === 'string' && phone.trim() ? phone.trim() : null;
      if (typeof relationship === 'string') updates.relationship = relationship.trim();
      if (['active', 'moved', 'inactive'].includes(status)) updates.status = status;
      if (typeof isPrimaryPayer === 'boolean') updates.isPrimaryPayer = isPrimaryPayer;

      const [updated] = await db
        .update(residents)
        .set(updates)
        .where(and(eq(residents.id, req.params.id), eq(residents.tenantId, ctx.tenantId)))
        .returning();

      if (!updated) throw new DomainError(404, 'RESIDENT_NOT_FOUND', 'Warga tidak ditemukan.');
      res.json({ resident: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui data warga.');
    }
  },
);

apiRouter.delete(
  '/residents/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [deleted] = await db
        .delete(residents)
        .where(and(eq(residents.id, req.params.id), eq(residents.tenantId, ctx.tenantId)))
        .returning();
      if (!deleted) throw new DomainError(404, 'RESIDENT_NOT_FOUND', 'Warga tidak ditemukan.');
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus data warga.');
    }
  },
);

// Cash Accounts & Fee Types
apiRouter.get(
  '/cash-accounts',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const balances = await getCashBalances(req.tenantContext!.tenantId);
      res.json({ cashAccounts: balances });
    } catch (error) {
      handleError(res, error, 'Gagal memuat akun kas.');
    }
  },
);

apiRouter.post(
  '/cash-accounts',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { name, accountType, openingBalance } = req.body ?? {};
      if (!name || typeof name !== 'string' || name.trim().length < 2) {
        throw new DomainError(400, 'INVALID_NAME', 'Nama akun kas wajib diisi.');
      }
      const openSen = toSen(openingBalance ?? 0);
      if (openSen < 0) throw new DomainError(400, 'INVALID_BALANCE', 'Saldo awal tidak boleh negatif.');

      const [created] = await db
        .insert(cashAccounts)
        .values({
          tenantId: ctx.tenantId,
          name: name.trim(),
          accountType: ['waste', 'security', 'general', 'social'].includes(accountType) ? accountType : 'general',
          openingBalance: fromSen(openSen),
        })
        .returning();

      await writeAuditLog(db, {
        tenantId: ctx.tenantId,
        actor: req.dbUser!,
        action: 'cash_account.created',
        entityType: 'cash_account',
        entityId: created.id,
        afterData: { name: created.name, openingBalance: created.openingBalance },
      });

      res.status(201).json({ cashAccount: created });
    } catch (error) {
      handleError(res, error, 'Gagal membuat akun kas.');
    }
  },
);

apiRouter.patch(
  '/cash-accounts/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { name, accountType } = req.body ?? {};
      const updates: Partial<typeof cashAccounts.$inferInsert> = {};
      if (typeof name === 'string' && name.trim().length >= 2) updates.name = name.trim();
      if (['waste', 'security', 'general', 'social'].includes(accountType)) updates.accountType = accountType;
      if (Object.keys(updates).length === 0) {
        throw new DomainError(400, 'INVALID_INPUT', 'Tidak ada perubahan akun kas yang dikirim.');
      }

      const [updated] = await db
        .update(cashAccounts)
        .set(updates)
        .where(and(eq(cashAccounts.id, req.params.id), eq(cashAccounts.tenantId, ctx.tenantId)))
        .returning();

      if (!updated) throw new DomainError(404, 'ACCOUNT_NOT_FOUND', 'Akun kas tidak ditemukan.');
      res.json({ cashAccount: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui akun kas.');
    }
  },
);

apiRouter.delete(
  '/cash-accounts/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [acc] = await db
        .select()
        .from(cashAccounts)
        .where(and(eq(cashAccounts.id, req.params.id), eq(cashAccounts.tenantId, ctx.tenantId)))
        .limit(1);
      if (!acc) throw new DomainError(404, 'ACCOUNT_NOT_FOUND', 'Akun kas tidak ditemukan.');

      const [[usedFee], [usedExpense], [usedLedger]] = await Promise.all([
        db.select({ id: feeTypes.id }).from(feeTypes).where(and(eq(feeTypes.tenantId, ctx.tenantId), eq(feeTypes.cashAccountId, acc.id))).limit(1),
        db.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.tenantId, ctx.tenantId), eq(expenses.cashAccountId, acc.id))).limit(1),
        db.select({ id: ledgerEntries.id }).from(ledgerEntries).where(and(eq(ledgerEntries.tenantId, ctx.tenantId), eq(ledgerEntries.cashAccountId, acc.id))).limit(1),
      ]);

      if (usedFee || usedExpense || usedLedger) {
        throw new DomainError(
          400,
          'ACCOUNT_IN_USE',
          'Akun kas ini tidak dapat dihapus karena sudah terhubung dengan jenis iuran, pengeluaran, atau mutasi buku kas.',
        );
      }

      await db.delete(cashAccounts).where(and(eq(cashAccounts.id, acc.id), eq(cashAccounts.tenantId, ctx.tenantId)));

      await writeAuditLog(db, {
        tenantId: ctx.tenantId,
        actor: req.dbUser!,
        action: 'cash_account.deleted',
        entityType: 'cash_account',
        entityId: acc.id,
        beforeData: { name: acc.name, accountType: acc.accountType, openingBalance: acc.openingBalance },
      });

      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus akun kas.');
    }
  },
);

apiRouter.get(
  '/fee-types',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const list = await db
        .select({
          id: feeTypes.id,
          name: feeTypes.name,
          amount: feeTypes.amount,
          frequency: feeTypes.frequency,
          dueDay: feeTypes.dueDay,
          isActive: feeTypes.isActive,
          cashAccountId: feeTypes.cashAccountId,
          cashAccountName: cashAccounts.name,
        })
        .from(feeTypes)
        .innerJoin(cashAccounts, eq(feeTypes.cashAccountId, cashAccounts.id))
        .where(eq(feeTypes.tenantId, ctx.tenantId))
        .orderBy(feeTypes.createdAt);

      res.json({ feeTypes: list });
    } catch (error) {
      handleError(res, error, 'Gagal memuat jenis iuran.');
    }
  },
);

apiRouter.post(
  '/fee-types',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { cashAccountId, name, amount, frequency, dueDay } = req.body ?? {};
      if (!cashAccountId || !name || typeof name !== 'string') {
        throw new DomainError(400, 'INVALID_INPUT', 'Akun kas dan nama iuran wajib diisi.');
      }
      const amtSen = toSen(amount);
      if (amtSen <= 0) throw new DomainError(400, 'INVALID_AMOUNT', 'Nominal iuran harus > Rp 0.');

      const [acc] = await db
        .select()
        .from(cashAccounts)
        .where(and(eq(cashAccounts.id, cashAccountId), eq(cashAccounts.tenantId, ctx.tenantId)));
      if (!acc) throw new DomainError(404, 'CASH_ACCOUNT_NOT_FOUND', 'Akun kas tidak valid.');

      const [created] = await db
        .insert(feeTypes)
        .values({
          tenantId: ctx.tenantId,
          cashAccountId: acc.id,
          name: name.trim(),
          amount: fromSen(amtSen),
          frequency: ['monthly', 'weekly', 'yearly', 'one_time'].includes(frequency) ? frequency : 'monthly',
          dueDay: Math.min(28, Math.max(1, Number(dueDay) || 10)),
        })
        .returning();

      await writeAuditLog(db, {
        tenantId: ctx.tenantId,
        actor: req.dbUser!,
        action: 'fee_type.created',
        entityType: 'fee_type',
        entityId: created.id,
        afterData: { name: created.name, amount: created.amount, cashAccount: acc.name },
      });

      res.status(201).json({ feeType: created });
    } catch (error) {
      handleError(res, error, 'Gagal membuat jenis iuran.');
    }
  },
);

apiRouter.patch(
  '/fee-types/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { name, amount, dueDay, isActive } = req.body ?? {};
      const updates: Partial<typeof feeTypes.$inferInsert> = {};
      if (typeof name === 'string' && name.trim()) updates.name = name.trim();
      if (amount !== undefined) {
        const sen = toSen(amount);
        if (sen <= 0) throw new DomainError(400, 'INVALID_AMOUNT', 'Nominal harus positif.');
        updates.amount = fromSen(sen);
      }
      if (dueDay !== undefined) updates.dueDay = Math.min(28, Math.max(1, Number(dueDay) || 10));
      if (typeof isActive === 'boolean') updates.isActive = isActive;

      const [updated] = await db
        .update(feeTypes)
        .set(updates)
        .where(and(eq(feeTypes.id, req.params.id), eq(feeTypes.tenantId, ctx.tenantId)))
        .returning();

      if (!updated) throw new DomainError(404, 'FEE_TYPE_NOT_FOUND', 'Jenis iuran tidak ditemukan.');
      res.json({ feeType: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui jenis iuran.');
    }
  },
);

// Invoices
apiRouter.get(
  '/invoices',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      await syncOverdueInvoices(ctx.tenantId);
      const list = await db
        .select({
          id: invoices.id,
          householdId: invoices.householdId,
          houseCode: households.houseCode,
          feeTypeId: invoices.feeTypeId,
          feeNameSnapshot: invoices.feeNameSnapshot,
          periodLabel: invoices.periodLabel,
          periodStart: invoices.periodStart,
          periodEnd: invoices.periodEnd,
          dueDate: invoices.dueDate,
          amount: invoices.amount,
          paidAmount: invoices.paidAmount,
          status: invoices.status,
          cancelReason: invoices.cancelReason,
          createdAt: invoices.createdAt,
        })
        .from(invoices)
        .innerJoin(households, eq(invoices.householdId, households.id))
        .where(eq(invoices.tenantId, ctx.tenantId))
        .orderBy(desc(invoices.periodStart), households.houseCode);

      const residentRows = await db
        .select({
          householdId: residents.householdId,
          fullName: residents.fullName,
          phone: residents.phone,
          isPrimaryPayer: residents.isPrimaryPayer,
        })
        .from(residents)
        .where(eq(residents.tenantId, ctx.tenantId));

      const contactMap = new Map<string, { fullName: string; phone: string | null }>();
      for (const r of residentRows) {
        const existing = contactMap.get(r.householdId);
        if (!existing || (r.isPrimaryPayer && r.phone) || (!existing.phone && r.phone)) {
          contactMap.set(r.householdId, { fullName: r.fullName, phone: r.phone });
        }
      }

      const enriched = list.map((inv) => {
        const contact = contactMap.get(inv.householdId);
        return {
          ...inv,
          primaryResidentName: contact?.fullName ?? null,
          primaryPhone: contact?.phone ?? null,
        };
      });

      res.json({ invoices: enriched });
    } catch (error) {
      handleError(res, error, 'Gagal memuat daftar tagihan.');
    }
  },
);

apiRouter.patch(
  '/invoices/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { amount, dueDate, feeNameSnapshot, periodLabel } = req.body ?? {};
      const [inv] = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, req.params.id), eq(invoices.tenantId, ctx.tenantId)));
      if (!inv) throw new DomainError(404, 'INVOICE_NOT_FOUND', 'Tagihan tidak ditemukan.');
      if (toSen(inv.paidAmount) > 0) {
        throw new DomainError(400, 'HAS_PAYMENTS', 'Tagihan yang sudah dibayar sebagian/lunas tidak dapat diubah nominalnya.');
      }

      const updates: Partial<typeof invoices.$inferInsert> = {};
      if (amount !== undefined && toSen(amount) > 0) updates.amount = fromSen(toSen(amount));
      if (typeof dueDate === 'string' && dueDate.trim()) updates.dueDate = dueDate.trim();
      if (typeof feeNameSnapshot === 'string' && feeNameSnapshot.trim()) updates.feeNameSnapshot = feeNameSnapshot.trim();
      if (typeof periodLabel === 'string' && periodLabel.trim()) updates.periodLabel = periodLabel.trim();

      const [updated] = await db
        .update(invoices)
        .set(updates)
        .where(and(eq(invoices.id, inv.id), eq(invoices.tenantId, ctx.tenantId)))
        .returning();
      res.json({ invoice: updated });
    } catch (error) {
      handleError(res, error, 'Gagal mengubah data tagihan.');
    }
  },
);

apiRouter.delete(
  '/invoices/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [inv] = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, req.params.id), eq(invoices.tenantId, ctx.tenantId)));
      if (!inv) throw new DomainError(404, 'INVOICE_NOT_FOUND', 'Tagihan tidak ditemukan.');
      if (toSen(inv.paidAmount) > 0) {
        throw new DomainError(400, 'HAS_PAYMENTS', 'Tagihan yang sudah memiliki pembayaran tidak dapat dihapus.');
      }
      await db.delete(invoices).where(and(eq(invoices.id, inv.id), eq(invoices.tenantId, ctx.tenantId)));
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus tagihan.');
    }
  },
);

apiRouter.post(
  '/invoices/generate',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { feeTypeId, periodLabel, periodStart, periodEnd, dueDate } = req.body ?? {};
      if (!feeTypeId || !periodLabel || !periodStart || !periodEnd || !dueDate) {
        throw new DomainError(400, 'MISSING_FIELDS', 'Jenis iuran, periode, dan tanggal jatuh tempo wajib diisi.');
      }

      const result = await generateInvoicesForPeriod(ctx.tenantId, req.dbUser!, {
        feeTypeId,
        periodLabel: String(periodLabel).trim(),
        periodStart: String(periodStart).trim(),
        periodEnd: String(periodEnd).trim(),
        dueDate: String(dueDate).trim(),
      });

      res.status(201).json(result);
    } catch (error) {
      handleError(res, error, 'Gagal menerbitkan tagihan periode.');
    }
  },
);

apiRouter.post(
  '/invoices/:id/cancel',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { reason } = req.body ?? {};
      if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
        throw new DomainError(400, 'REASON_REQUIRED', 'Alasan pembatalan tagihan wajib diisi.');
      }

      const [inv] = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, req.params.id), eq(invoices.tenantId, ctx.tenantId)));
      if (!inv) throw new DomainError(404, 'INVOICE_NOT_FOUND', 'Tagihan tidak ditemukan.');
      if (toSen(inv.paidAmount) > 0) {
        throw new DomainError(400, 'HAS_PAYMENTS', 'Tagihan yang sudah memiliki pembayaran tidak dapat dibatalkan langsung.');
      }

      const [updated] = await db
        .update(invoices)
        .set({ status: 'cancelled', cancelReason: reason.trim() })
        .where(and(eq(invoices.id, inv.id), eq(invoices.tenantId, ctx.tenantId)))
        .returning();

      await writeAuditLog(db, {
        tenantId: ctx.tenantId,
        actor: req.dbUser!,
        action: 'invoice.cancelled',
        entityType: 'invoice',
        entityId: inv.id,
        beforeData: { status: inv.status },
        afterData: { status: 'cancelled' },
        reason: reason.trim(),
      });

      res.json({ invoice: updated });
    } catch (error) {
      handleError(res, error, 'Gagal membatalkan tagihan.');
    }
  },
);

async function attachAllocationsToPayments<T extends { id: string }>(list: T[]) {
  const pmtIds = list.map((p) => p.id);
  const allocRows =
    pmtIds.length > 0
      ? await db
          .select({
            paymentId: paymentAllocations.paymentId,
            invoiceId: paymentAllocations.invoiceId,
            amount: paymentAllocations.amount,
            feeName: invoices.feeNameSnapshot,
            periodLabel: invoices.periodLabel,
          })
          .from(paymentAllocations)
          .innerJoin(invoices, eq(paymentAllocations.invoiceId, invoices.id))
          .where(inArray(paymentAllocations.paymentId, pmtIds))
      : [];

  const allocMap = new Map<string, typeof allocRows>();
  for (const a of allocRows) {
    const arr = allocMap.get(a.paymentId) ?? [];
    arr.push(a);
    allocMap.set(a.paymentId, arr);
  }

  return list.map((p) => ({
    ...p,
    allocations: allocMap.get(p.id) ?? [],
  }));
}

// Payments
apiRouter.get(
  '/payments',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const list = await db
        .select({
          id: payments.id,
          householdId: payments.householdId,
          houseCode: households.houseCode,
          amount: payments.amount,
          channel: payments.channel,
          referenceNumber: payments.referenceNumber,
          proofLabel: payments.proofLabel,
          proofDataUrl: payments.proofDataUrl,
          status: payments.status,
          paidAt: payments.paidAt,
          rejectionReason: payments.rejectionReason,
          reversalReason: payments.reversalReason,
          note: payments.note,
        })
        .from(payments)
        .innerJoin(households, eq(payments.householdId, households.id))
        .where(eq(payments.tenantId, ctx.tenantId))
        .orderBy(desc(payments.paidAt));

      res.json({
        payments: await attachAllocationsToPayments(list),
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat daftar pembayaran.');
    }
  },
);

apiRouter.post(
  '/payments',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const idempotencyKey =
        typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim() : null;
      const result = await recordPayment(ctx.tenantId, req.dbUser!, ctx.role, {
        ...(req.body ?? {}),
        idempotencyKey,
      });
      res.status(result.deduplicated ? 200 : 201).json(result);
    } catch (error) {
      handleError(res, error, 'Gagal mencatat pembayaran.');
    }
  },
);

apiRouter.post(
  '/payments/:id/verify',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const updated = await verifyPayment(req.tenantContext!.tenantId, req.dbUser!, req.params.id);
      res.json({ payment: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memverifikasi pembayaran.');
    }
  },
);

apiRouter.post(
  '/payments/:id/reject',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const updated = await rejectPayment(
        req.tenantContext!.tenantId,
        req.dbUser!,
        req.params.id,
        req.body?.reason ?? '',
      );
      res.json({ payment: updated });
    } catch (error) {
      handleError(res, error, 'Gagal menolak pembayaran.');
    }
  },
);

apiRouter.post(
  '/payments/:id/reverse',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const updated = await reversePayment(
        req.tenantContext!.tenantId,
        req.dbUser!,
        req.params.id,
        req.body?.reason ?? '',
      );
      res.json({ payment: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memproses koreksi/reversal pembayaran.');
    }
  },
);

// Expenses
apiRouter.get(
  '/expenses',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const list = await db
        .select({
          id: expenses.id,
          cashAccountId: expenses.cashAccountId,
          cashAccountName: cashAccounts.name,
          fundingSourceLabel: expenses.fundingSourceLabel,
          category: expenses.category,
          description: expenses.description,
          amount: expenses.amount,
          expenseDate: expenses.expenseDate,
          proofLabel: expenses.proofLabel,
          status: expenses.status,
          rejectionReason: expenses.rejectionReason,
          voidReason: expenses.voidReason,
          createdAt: expenses.createdAt,
        })
        .from(expenses)
        .leftJoin(cashAccounts, eq(expenses.cashAccountId, cashAccounts.id))
        .where(eq(expenses.tenantId, ctx.tenantId))
        .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt));

      res.json({ expenses: list });
    } catch (error) {
      handleError(res, error, 'Gagal memuat daftar pengeluaran.');
    }
  },
);

apiRouter.patch(
  '/expenses/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [exp] = await db
        .select()
        .from(expenses)
        .where(and(eq(expenses.id, req.params.id), eq(expenses.tenantId, ctx.tenantId)));
      if (!exp) throw new DomainError(404, 'EXPENSE_NOT_FOUND', 'Pengeluaran tidak ditemukan.');
      if (exp.status === 'posted' && exp.cashAccountId) {
        throw new DomainError(400, 'ALREADY_POSTED', 'Pengeluaran buku kas yang sudah terposting tidak dapat diubah. Gunakan Void untuk membatalkan.');
      }

      const { category, description, amount, expenseDate, proofLabel, fundingSourceLabel } = req.body ?? {};
      const updates: Partial<typeof expenses.$inferInsert> = {};
      if (typeof category === 'string' && category.trim()) updates.category = category.trim();
      if (typeof description === 'string' && description.trim()) updates.description = description.trim();
      if (amount !== undefined && toSen(amount) > 0) updates.amount = fromSen(toSen(amount));
      if (typeof expenseDate === 'string' && expenseDate.trim()) updates.expenseDate = expenseDate.trim();
      if (proofLabel !== undefined) updates.proofLabel = typeof proofLabel === 'string' && proofLabel.trim() ? proofLabel.trim() : null;
      if (!exp.cashAccountId && typeof fundingSourceLabel === 'string' && fundingSourceLabel.trim()) {
        updates.fundingSourceLabel = fundingSourceLabel.trim();
      }

      const [updated] = await db
        .update(expenses)
        .set(updates)
        .where(and(eq(expenses.id, exp.id), eq(expenses.tenantId, ctx.tenantId)))
        .returning();
      res.json({ expense: updated });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui pengeluaran.');
    }
  },
);

apiRouter.delete(
  '/expenses/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [exp] = await db
        .select()
        .from(expenses)
        .where(and(eq(expenses.id, req.params.id), eq(expenses.tenantId, ctx.tenantId)));
      if (!exp) throw new DomainError(404, 'EXPENSE_NOT_FOUND', 'Pengeluaran tidak ditemukan.');
      if (exp.status === 'posted' && exp.cashAccountId) {
        throw new DomainError(400, 'ALREADY_POSTED', 'Pengeluaran buku kas yang sudah terposting harus di-void terlebih dahulu.');
      }
      await db.delete(expenses).where(and(eq(expenses.id, exp.id), eq(expenses.tenantId, ctx.tenantId)));
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus catatan pengeluaran.');
    }
  },
);

apiRouter.post(
  '/expenses',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const created = await createExpense(ctx.tenantId, req.dbUser!, ctx.role, req.body ?? {});
      res.status(201).json({ expense: created });
    } catch (error) {
      handleError(res, error, 'Gagal mencatat pengeluaran.');
    }
  },
);

apiRouter.post(
  '/expenses/:id/approve',
  requireAuth,
  requireTenantRole(['rt_chair']),
  async (req: AuthRequest, res) => {
    try {
      const updated = await approveAndPostExpense(req.tenantContext!.tenantId, req.dbUser!, req.params.id);
      res.json({ expense: updated });
    } catch (error) {
      handleError(res, error, 'Gagal menyetujui dan memposting pengeluaran.');
    }
  },
);

apiRouter.post(
  '/expenses/:id/reject',
  requireAuth,
  requireTenantRole(['rt_chair']),
  async (req: AuthRequest, res) => {
    try {
      const updated = await rejectExpense(
        req.tenantContext!.tenantId,
        req.dbUser!,
        req.params.id,
        req.body?.reason ?? '',
      );
      res.json({ expense: updated });
    } catch (error) {
      handleError(res, error, 'Gagal menolak pengeluaran.');
    }
  },
);

apiRouter.post(
  '/expenses/:id/void',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const updated = await voidExpense(
        req.tenantContext!.tenantId,
        req.dbUser!,
        req.params.id,
        req.body?.reason ?? '',
      );
      res.json({ expense: updated });
    } catch (error) {
      handleError(res, error, 'Gagal membatalkan (void) pengeluaran.');
    }
  },
);

// Ledger & Manual Income
apiRouter.get(
  '/ledger/entries',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const rows = await db
        .select({
          id: ledgerEntries.id,
          cashAccountId: ledgerEntries.cashAccountId,
          cashAccountName: cashAccounts.name,
          entryType: ledgerEntries.entryType,
          amount: ledgerEntries.amount,
          direction: ledgerEntries.direction,
          sourceType: ledgerEntries.sourceType,
          description: ledgerEntries.description,
          postedAt: ledgerEntries.postedAt,
          reversalOf: ledgerEntries.reversalOf,
        })
        .from(ledgerEntries)
        .innerJoin(cashAccounts, eq(ledgerEntries.cashAccountId, cashAccounts.id))
        .where(eq(ledgerEntries.tenantId, ctx.tenantId))
        .orderBy(desc(ledgerEntries.postedAt))
        .limit(200);

      res.json({ entries: rows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat buku besar transaksi.');
    }
  },
);

apiRouter.get(
  '/ledger/balances',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const balances = await getCashBalances(req.tenantContext!.tenantId);
      res.json({ balances });
    } catch (error) {
      handleError(res, error, 'Gagal menghitung saldo akun kas.');
    }
  },
);

apiRouter.post(
  '/ledger/manual-income',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const entry = await recordManualIncome(req.tenantContext!.tenantId, req.dbUser!, req.body ?? {});
      res.status(201).json({ entry });
    } catch (error) {
      handleError(res, error, 'Gagal mencatat pemasukan lain.');
    }
  },
);

// Reports & CSV Export
apiRouter.get(
  '/reports/summary',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const summary = await getTenantSummaryAndReports(req.tenantContext!.tenantId);
      res.json(summary);
    } catch (error) {
      handleError(res, error, 'Gagal menyusun laporan keuangan.');
    }
  },
);

apiRouter.get(
  '/reports/export',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const rows = await db
        .select({
          postedAt: ledgerEntries.postedAt,
          cashAccount: cashAccounts.name,
          entryType: ledgerEntries.entryType,
          direction: ledgerEntries.direction,
          amount: ledgerEntries.amount,
          description: ledgerEntries.description,
        })
        .from(ledgerEntries)
        .innerJoin(cashAccounts, eq(ledgerEntries.cashAccountId, cashAccounts.id))
        .where(eq(ledgerEntries.tenantId, ctx.tenantId))
        .orderBy(desc(ledgerEntries.postedAt));

      const header = ['Tanggal', 'Akun Kas', 'Jenis', 'Arah', 'Nominal (IDR)', 'Keterangan'];
      const lines = [header.map(escapeCsvCell).join(',')];

      for (const r of rows) {
        lines.push(
          [
            new Date(r.postedAt).toISOString(),
            r.cashAccount,
            r.entryType,
            r.direction === 1 ? 'Masuk' : 'Keluar',
            r.amount,
            r.description,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="laporan-kas-${ctx.tenantCode}.csv"`);
      res.send('\uFEFF' + lines.join('\n'));
    } catch (error) {
      handleError(res, error, 'Gagal mengekspor laporan CSV.');
    }
  },
);

// Announcements
apiRouter.get(
  '/announcements',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const rows = await db
        .select()
        .from(announcements)
        .where(eq(announcements.tenantId, ctx.tenantId))
        .orderBy(desc(announcements.publishedAt));
      res.json({ announcements: rows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat pengumuman.');
    }
  },
);

apiRouter.post(
  '/announcements',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { title, body, category, visibility } = req.body ?? {};
      if (!title || typeof title !== 'string' || !body || typeof body !== 'string') {
        throw new DomainError(400, 'INVALID_ANNOUNCEMENT', 'Judul dan isi pengumuman wajib diisi.');
      }

      const [created] = await db
        .insert(announcements)
        .values({
          tenantId: ctx.tenantId,
          title: title.trim(),
          body: body.trim(),
          category: typeof category === 'string' && category.trim() ? category.trim() : 'Umum',
          visibility: visibility === 'public' ? 'public' : 'residents',
          createdBy: req.dbUser!.id,
        })
        .returning();

      broadcastToSiagaTenant(ctx.tenantId, 'announcement.created', {
        id: created.id,
        title: created.title,
        category: created.category,
        body: created.body,
      });

      res.status(201).json({ announcement: created });
    } catch (error) {
      handleError(res, error, 'Gagal menerbitkan pengumuman.');
    }
  },
);

apiRouter.patch(
  '/announcements/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { title, body, category, visibility } = req.body ?? {};
      const updates: Partial<typeof announcements.$inferInsert> = {};
      if (typeof title === 'string' && title.trim()) updates.title = title.trim();
      if (typeof body === 'string' && body.trim()) updates.body = body.trim();
      if (typeof category === 'string' && category.trim()) updates.category = category.trim();
      if (visibility === 'public' || visibility === 'residents') updates.visibility = visibility;

      const [updated] = await db
        .update(announcements)
        .set(updates)
        .where(and(eq(announcements.id, req.params.id), eq(announcements.tenantId, ctx.tenantId)))
        .returning();
      if (!updated) throw new DomainError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Pengumuman tidak ditemukan.');
      res.json({ announcement: updated });
    } catch (error) {
      handleError(res, error, 'Gagal mengubah pengumuman.');
    }
  },
);

apiRouter.delete(
  '/announcements/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const [deleted] = await db
        .delete(announcements)
        .where(and(eq(announcements.id, req.params.id), eq(announcements.tenantId, ctx.tenantId)))
        .returning();
      if (!deleted) throw new DomainError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Pengumuman tidak ditemukan.');
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Gagal menghapus pengumuman.');
    }
  },
);

// Audit Logs (Pengurus)
apiRouter.get(
  '/audit-logs',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const rows = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.tenantId, ctx.tenantId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);
      res.json({ auditLogs: rows });
    } catch (error) {
      handleError(res, error, 'Gagal memuat log audit.');
    }
  },
);

// Resident-scoped Portal (Strict Privacy: only own household + public aggregate finance)
apiRouter.get(
  '/resident/portal',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const dbUser = req.dbUser!;
      await syncOverdueInvoices(ctx.tenantId);

      const [residentRow] = await db
        .select({
          id: residents.id,
          householdId: residents.householdId,
          fullName: residents.fullName,
          phone: residents.phone,
          relationship: residents.relationship,
          houseCode: households.houseCode,
          addressDetail: households.addressDetail,
          latitude: households.latitude,
          longitude: households.longitude,
          locationUpdatedAt: households.locationUpdatedAt,
        })
        .from(residents)
        .innerJoin(households, eq(residents.householdId, households.id))
        .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.userId, dbUser.id)));

      const myInvoices = residentRow
        ? await db
            .select()
            .from(invoices)
            .where(and(eq(invoices.tenantId, ctx.tenantId), eq(invoices.householdId, residentRow.householdId)))
            .orderBy(desc(invoices.periodStart))
        : [];

      const myPaymentsRaw = residentRow
        ? await db
            .select()
            .from(payments)
            .where(and(eq(payments.tenantId, ctx.tenantId), eq(payments.householdId, residentRow.householdId)))
            .orderBy(desc(payments.paidAt))
        : [];
      const myPayments = await attachAllocationsToPayments(myPaymentsRaw);

      const householdMembers = residentRow
        ? await db
            .select({
              id: residents.id,
              fullName: residents.fullName,
              relationship: residents.relationship,
              isPrimaryPayer: residents.isPrimaryPayer,
              status: residents.status,
            })
            .from(residents)
            .where(
              and(
                eq(residents.tenantId, ctx.tenantId),
                eq(residents.householdId, residentRow.householdId),
                eq(residents.status, 'active'),
              ),
            )
            .orderBy(desc(residents.isPrimaryPayer), residents.createdAt)
        : [];

      const [tenantPayRow] = await db
        .select({
          qrisImageUrl: tenants.qrisImageUrl,
          qrisLabel: tenants.qrisLabel,
          qrisPayload: tenants.qrisPayload,
          bankAccountInfo: tenants.bankAccountInfo,
          allowPartialPayments: tenants.allowPartialPayments,
        })
        .from(tenants)
        .where(eq(tenants.id, ctx.tenantId))
        .limit(1);

      const activeFeeTypes = await db
        .select({
          id: feeTypes.id,
          name: feeTypes.name,
          amount: feeTypes.amount,
          frequency: feeTypes.frequency,
          dueDay: feeTypes.dueDay,
        })
        .from(feeTypes)
        .where(and(eq(feeTypes.tenantId, ctx.tenantId), eq(feeTypes.isActive, true)))
        .orderBy(feeTypes.createdAt);

      const publicSummary = await getTenantSummaryAndReports(ctx.tenantId);
      const noticeRows = await db
        .select()
        .from(announcements)
        .where(eq(announcements.tenantId, ctx.tenantId))
        .orderBy(desc(announcements.publishedAt))
        .limit(20);

      res.json({
        resident: residentRow ?? null,
        householdMembers,
        invoices: myInvoices,
        payments: myPayments,
        announcements: noticeRows,
        feeTypes: activeFeeTypes,
        allowPartialPayments: Boolean(tenantPayRow?.allowPartialPayments),
        paymentSettings: tenantPayRow
          ? {
              qrisImageUrl: tenantPayRow.qrisImageUrl,
              qrisLabel: tenantPayRow.qrisLabel,
              qrisPayload: tenantPayRow.qrisPayload,
              bankAccountInfo: tenantPayRow.bankAccountInfo,
            }
          : {
              qrisImageUrl: null,
              qrisLabel: null,
              qrisPayload: null,
              bankAccountInfo: null,
            },
        aggregateFinance: {
          totalBalance: publicSummary.totalBalance,
          totalIncome: publicSummary.totalIncome,
          totalExpense: publicSummary.totalExpense,
          cashAccounts: publicSummary.cashAccounts.map((c) => ({
            id: c.id,
            name: c.name,
            accountType: c.accountType,
            currentBalance: c.currentBalance,
          })),
        },
      });
    } catch (error) {
      handleError(res, error, 'Gagal memuat portal warga.');
    }
  },
);

apiRouter.patch(
  '/resident/profile',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const dbUser = req.dbUser!;
      const { fullName, phone } = req.body ?? {};
      const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
      const cleanPhone = typeof phone === 'string' ? phone.trim() : '';

      if (cleanName.length < 2) {
        throw new DomainError(400, 'INVALID_NAME', 'Nama lengkap minimal 2 karakter.');
      }

      const [updatedUser] = await db
        .update(users)
        .set({
          fullName: cleanName.slice(0, 150),
          phone: cleanPhone ? cleanPhone.slice(0, 30) : null,
        })
        .where(eq(users.id, dbUser.id))
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
        });

      await db
        .update(residents)
        .set({
          fullName: cleanName.slice(0, 150),
          phone: cleanPhone ? cleanPhone.slice(0, 30) : null,
        })
        .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.userId, dbUser.id)));

      await writeAuditLog(db, {
        tenantId: ctx.tenantId,
        actor: dbUser,
        action: 'resident.profile_updated',
        entityType: 'user',
        entityId: dbUser.id,
        afterData: { fullName: updatedUser.fullName, phone: updatedUser.phone },
      });

      res.json({ user: updatedUser });
    } catch (error) {
      handleError(res, error, 'Gagal memperbarui profil warga.');
    }
  },
);

apiRouter.patch(
  '/resident/house-location',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const dbUser = req.dbUser!;
      const { latitude, longitude } = req.body ?? {};
      const coords = normalizeCoordinates(latitude, longitude);
      if (!coords.provided) {
        throw new DomainError(400, 'INVALID_COORDINATES', 'Kirim koordinat lokasi rumah atau null untuk menghapus pin.');
      }

      const [residentRow] = await db
        .select({
          id: residents.id,
          householdId: residents.householdId,
        })
        .from(residents)
        .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.userId, dbUser.id)))
        .limit(1);

      if (!residentRow) {
        throw new DomainError(
          400,
          'RESIDENCE_NOT_LINKED',
          'Akun Anda belum tertaut ke rumah tangga mana pun. Hubungi pengurus RT terlebih dahulu.',
        );
      }

      const [updatedHouse] = await db
        .update(households)
        .set({
          latitude: coords.latitude,
          longitude: coords.longitude,
          locationUpdatedAt: coords.latitude && coords.longitude ? new Date() : null,
        })
        .where(and(eq(households.id, residentRow.householdId), eq(households.tenantId, ctx.tenantId)))
        .returning({
          id: households.id,
          houseCode: households.houseCode,
          latitude: households.latitude,
          longitude: households.longitude,
          locationUpdatedAt: households.locationUpdatedAt,
        });

      await writeAuditLog(db, {
        tenantId: ctx.tenantId,
        actor: dbUser,
        action: 'household.location_updated_by_resident',
        entityType: 'household',
        entityId: residentRow.householdId,
        afterData: {
          houseCode: updatedHouse?.houseCode ?? null,
          latitude: updatedHouse?.latitude ?? null,
          longitude: updatedHouse?.longitude ?? null,
        },
      });

      res.json({ household: updatedHouse });
    } catch (error) {
      handleError(res, error, 'Gagal menyimpan titik lokasi rumah.');
    }
  },
);

apiRouter.post(
  '/resident/payments',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const dbUser = req.dbUser!;

      const [residentRow] = await db
        .select({
          id: residents.id,
          householdId: residents.householdId,
        })
        .from(residents)
        .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.userId, dbUser.id)))
        .limit(1);

      if (!residentRow) {
        throw new DomainError(
          400,
          'RESIDENCE_NOT_LINKED',
          'Akun Anda belum tertaut ke rumah tangga mana pun. Hubungi pengurus RT untuk menautkan akun.',
        );
      }

      const { amount, channel, referenceNumber, proofLabel, proofDataUrl, note, allocations } = req.body ?? {};
      const allowedChannels = new Set(['bank_transfer', 'qris_manual', 'cash', 'other']);
      const safeChannel = typeof channel === 'string' && allowedChannels.has(channel) ? channel : 'bank_transfer';

      const cleanProofLabel = typeof proofLabel === 'string' ? proofLabel.trim() : '';
      const cleanRef = typeof referenceNumber === 'string' ? referenceNumber.trim() : '';
      const safeProofUrl = resolveAndNormalizeImageInput(proofDataUrl, 'payments', 1_500_000);

      if ((safeChannel === 'qris_manual' || safeChannel === 'bank_transfer') && !safeProofUrl && !cleanProofLabel && !cleanRef) {
        throw new DomainError(
          400,
          'PROOF_REQUIRED',
          'Mohon unggah foto bukti pembayaran atau isi keterangan/nomor referensi transfer.',
        );
      }

      const idempotencyKey =
        typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim() : null;

      // Resident submissions always start as pending verification (role forced to 'resident', autoVerify: false)
      const result = await recordPayment(ctx.tenantId, dbUser, 'resident', {
        householdId: residentRow.householdId,
        amount,
        channel: safeChannel,
        referenceNumber: cleanRef || null,
        proofLabel:
          cleanProofLabel ||
          (safeProofUrl
            ? safeChannel === 'qris_manual'
              ? 'Foto Bukti Bayar QRIS'
              : 'Foto Bukti Transfer'
            : null),
        proofDataUrl: safeProofUrl,
        note: typeof note === 'string' ? note.trim() : null,
        autoVerify: false,
        idempotencyKey,
        allocations: Array.isArray(allocations) ? allocations : [],
      });

      res.status(result.deduplicated ? 200 : 201).json(result);
    } catch (error) {
      handleError(res, error, 'Gagal mengirim konfirmasi pembayaran.');
    }
  },
);
