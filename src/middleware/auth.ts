import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, desc, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { memberships, tenants, users } from '../db/schema.ts';
import { verifyLocalToken } from '../server/localAuth.ts';

export type AppRole = 'rt_chair' | 'treasurer' | 'staff' | 'resident';

export interface DbUserRecord {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  isPlatformAdmin?: boolean;
}

export interface TenantContext {
  tenantId: string;
  tenantName: string;
  tenantCode: string;
  role: AppRole;
  membershipId: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUserRecord;
  tenantContext?: TenantContext;
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const DEMO_ALLOWED_POST_PATHS = [
  '/siaga/devices/register',
  '/invitations/validate',
  '/auth/logout',
];

export function isDemoUserAccount(
  user: Pick<DbUserRecord, 'uid' | 'email'> | undefined | null,
): boolean {
  if (!user) return false;
  const uid = (user.uid || '').toLowerCase();
  const email = (user.email || '').toLowerCase();
  return (
    uid.startsWith('local:demo-') ||
    email === 'demo@rukunin.local' ||
    email === 'warga-demo@rukunin.local' ||
    email === 'bendahara-demo@rukunin.local'
  );
}

export function isDemoTenantRecord(
  tenant: { name?: string | null; tenantCode?: string | null } | undefined | null,
): boolean {
  if (!tenant) return false;
  const code = (tenant.tenantCode || '').toUpperCase();
  const name = (tenant.name || '').trim().toLowerCase();
  return (
    code.startsWith('RT05-') ||
    code.startsWith('DEMO-') ||
    name === 'rt 05 / rw 03 taman harmoni'
  );
}

function isDemoAllowedReadOnlyMutation(req: Request): boolean {
  const fullPath = `${req.baseUrl || ''}${req.path || ''}`.toLowerCase();
  return DEMO_ALLOWED_POST_PATHS.some((allowed) => fullPath.endsWith(allowed));
}

async function upsertAuthenticatedUser(decoded: DecodedIdToken): Promise<DbUserRecord> {
  const email = decoded.email ?? `${decoded.uid}@rukunin.local`;
  const displayName =
    typeof decoded.name === 'string' && decoded.name.trim().length > 0
      ? decoded.name.trim()
      : email.split('@')[0] || 'Pengguna RuangRT';

  const result = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email,
      fullName: displayName,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email },
    })
    .returning();

  return result[0];
}

export async function resolveUserFromToken(token: string): Promise<{
  dbUser: DbUserRecord;
  firebaseUser?: DecodedIdToken;
} | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;

  // Local tokens use prefix "local." — never fall through to Firebase Admin verifyIdToken
  // when a local token is expired or signed with an older AUTH_SECRET.
  if (trimmed.startsWith('local.')) {
    const localPayload = verifyLocalToken(trimmed);
    if (!localPayload) return null;

    const [dbUser] = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        isActive: users.isActive,
        isPlatformAdmin: users.isPlatformAdmin,
      })
      .from(users)
      .where(eq(users.id, localPayload.sub))
      .limit(1);

    if (!dbUser) return null;
    return { dbUser };
  }

  // Firebase ID tokens must be 3-part compact JWTs (header.payload.signature).
  if (trimmed.split('.').length !== 3) {
    return null;
  }

  const decoded = await adminAuth.verifyIdToken(trimmed);
  const dbUser = await upsertAuthenticatedUser(decoded);
  return { dbUser, firebaseUser: decoded };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Sesi login tidak ditemukan. Silakan masuk kembali.' },
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Token autentikasi kosong.' },
    });
    return;
  }

  try {
    const resolved = await resolveUserFromToken(token);
    if (!resolved) {
      res.status(401).json({
        error: { code: 'INVALID_TOKEN', message: 'Sesi lokal tidak valid atau sudah kedaluwarsa.' },
      });
      return;
    }
    if (!resolved.dbUser.isActive) {
      res.status(403).json({
        error: { code: 'ACCOUNT_DISABLED', message: 'Akun dinonaktifkan oleh pengurus.' },
      });
      return;
    }
    req.firebaseUser = resolved.firebaseUser;
    req.dbUser = resolved.dbUser;

    // Strict Read-Only enforcement for demo/dummy accounts across all mutating endpoints
    if (
      MUTATION_METHODS.has(req.method.toUpperCase()) &&
      isDemoUserAccount(resolved.dbUser) &&
      !isDemoAllowedReadOnlyMutation(req)
    ) {
      res.status(403).json({
        error: {
          code: 'DEMO_READ_ONLY',
          message:
            'Mode Demo bersifat hanya-baca (Read-Only). Tidak dapat menambah, mengubah, atau menghapus data dummy. Silakan daftar akun untuk mengelola RT Anda sendiri.',
        },
      });
      return;
    }

    next();
  } catch (error) {
    console.error('Error verifying auth token:', error);
    res.status(401).json({
      error: { code: 'INVALID_TOKEN', message: 'Sesi telah berakhir. Silakan login ulang.' },
    });
  }
};

export const requireTenantRole = (allowedRoles?: AppRole[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.dbUser) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Pengguna belum terautentikasi.' },
      });
      return;
    }

    try {
      const requestedTenantId =
        typeof req.headers['x-tenant-id'] === 'string' && req.headers['x-tenant-id'].trim().length > 0
          ? req.headers['x-tenant-id'].trim()
          : null;

      const userMemberships = await db
        .select({
          membershipId: memberships.id,
          tenantId: memberships.tenantId,
          role: memberships.role,
          status: memberships.status,
          tenantName: tenants.name,
          tenantCode: tenants.tenantCode,
          tenantStatus: tenants.status,
        })
        .from(memberships)
        .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
        .where(and(eq(memberships.userId, req.dbUser.id), eq(memberships.status, 'active')))
        .orderBy(desc(memberships.joinedAt));

      if (userMemberships.length === 0) {
        res.status(403).json({
          error: { code: 'NO_ACTIVE_MEMBERSHIP', message: 'Anda belum tergabung dalam lingkungan RT/RW manapun.' },
        });
        return;
      }

      const selected = requestedTenantId
        ? userMemberships.find((m) => m.tenantId === requestedTenantId)
        : userMemberships[0];

      if (!selected) {
        res.status(403).json({
          error: { code: 'TENANT_ACCESS_DENIED', message: 'Anda tidak memiliki akses ke lingkungan RT/RW ini.' },
        });
        return;
      }

      if (selected.tenantStatus === 'suspended') {
        res.status(403).json({
          error: { code: 'TENANT_SUSPENDED', message: 'Workspace RT/RW ini sedang ditangguhkan.' },
        });
        return;
      }
      if (selected.tenantStatus === 'pending_review') {
        res.status(403).json({
          error: { code: 'TENANT_PENDING_REVIEW', message: 'Lingkungan RT/RW ini masih menunggu persetujuan Super Admin.' },
        });
        return;
      }
      if (selected.tenantStatus === 'rejected') {
        res.status(403).json({
          error: { code: 'TENANT_REJECTED', message: 'Pengajuan lingkungan RT/RW ini ditolak oleh Super Admin.' },
        });
        return;
      }

      const role = selected.role as AppRole;
      if (allowedRoles && !allowedRoles.includes(role)) {
        res.status(403).json({
          error: { code: 'FORBIDDEN', message: 'Peran Anda tidak memiliki izin untuk aksi ini.' },
        });
        return;
      }

      req.tenantContext = {
        tenantId: selected.tenantId,
        tenantName: selected.tenantName,
        tenantCode: selected.tenantCode,
        role,
        membershipId: selected.membershipId,
      };

      // Second layer: protect dummy RT tenant from mutations by any non-SuperAdmin account
      if (
        MUTATION_METHODS.has(req.method.toUpperCase()) &&
        !req.dbUser.isPlatformAdmin &&
        isDemoTenantRecord(selected) &&
        !isDemoAllowedReadOnlyMutation(req)
      ) {
        res.status(403).json({
          error: {
            code: 'DEMO_READ_ONLY',
            message:
              'Data lingkungan Demo bersifat hanya-baca (Read-Only) dan tidak dapat ditambah, diubah, atau dihapus.',
          },
        });
        return;
      }

      next();
    } catch (error) {
      console.error('Tenant context resolution error:', error);
      res.status(500).json({
        error: { code: 'INTERNAL_ERROR', message: 'Gagal memverifikasi akses lingkungan.' },
      });
    }
  };
};

export const requirePlatformAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Pengguna belum terautentikasi.' },
    });
    return;
  }
  if (!req.dbUser.isPlatformAdmin) {
    res.status(403).json({
      error: { code: 'PLATFORM_ADMIN_REQUIRED', message: 'Hanya Super Admin RuangRT yang dapat mengakses fitur ini.' },
    });
    return;
  }
  next();
};
