import { Router, type Request, type Response, type NextFunction } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { communityNews, memberships, tenants, users } from '../db/schema.ts';
import { isDemoTenantRecord } from '../middleware/auth.ts';
import { verifyLocalToken } from './localAuth.ts';
import { resolveAndNormalizeImageInput } from './uploadRoutes.ts';

export const newsRouter = Router();

interface NewsAuthRequest extends Request {
  auth?: { userId: string; tenantId: string; role: string };
}

async function requireNewsManager(req: NewsAuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = token ? verifyLocalToken(token) : null;
  if (!payload) {
    res.status(401).json({ error: { message: 'Sesi tidak valid.' } });
    return;
  }
  const tenantId = String(req.headers['x-tenant-id'] || '').trim();
  if (!tenantId) {
    res.status(400).json({ error: { message: 'Tenant RT belum dipilih.' } });
    return;
  }
  const [userRow] = await db.select({ id: users.id }).from(users).where(eq(users.uid, payload.uid)).limit(1);
  if (!userRow) {
    res.status(401).json({ error: { message: 'Pengguna tidak ditemukan.' } });
    return;
  }
  const [member] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.userId, userRow.id), eq(memberships.tenantId, tenantId), eq(memberships.status, 'active')))
    .limit(1);
  if (!member || !['rt_chair', 'treasurer', 'staff', 'super_admin'].includes(member.role)) {
    res.status(403).json({ error: { message: 'Hanya pengurus RT yang dapat mengelola berita.' } });
    return;
  }
  req.auth = { userId: userRow.id, tenantId, role: member.role };
  next();
}

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'berita-warga'}-${suffix}`;
}

// Public: list published news for landing page (prioritizes real RT posts; excludes demo RT once real posts exist)
newsRouter.get('/', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: communityNews.id,
        title: communityNews.title,
        slug: communityNews.slug,
        category: communityNews.category,
        summary: communityNews.summary,
        content: communityNews.content,
        coverImageUrl: communityNews.coverImageUrl,
        galleryImageUrls: communityNews.galleryImageUrls,
        location: communityNews.location,
        eventDate: communityNews.eventDate,
        publishedAt: communityNews.publishedAt,
        authorName: users.fullName,
        tenantName: tenants.name,
        tenantCode: tenants.tenantCode,
      })
      .from(communityNews)
      .leftJoin(users, eq(communityNews.authorUserId, users.id))
      .leftJoin(tenants, eq(communityNews.tenantId, tenants.id))
      .where(eq(communityNews.isPublished, true))
      .orderBy(desc(communityNews.publishedAt))
      .limit(40);

    const realRows = rows.filter(
      (r) => !isDemoTenantRecord({ name: r.tenantName, tenantCode: r.tenantCode }),
    );
    const visibleRows = realRows.length > 0 ? realRows : rows;

    res.json({
      news: visibleRows.slice(0, 30),
      hasRealNews: realRows.length > 0,
    });
  } catch (err) {
    res.status(500).json({ error: { message: 'Gagal memuat daftar berita.' } });
  }
});

// Management: list all news for current RT tenant
newsRouter.get(
  '/manage/list',
  requireNewsManager,
  async (req: NewsAuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(communityNews)
        .where(eq(communityNews.tenantId, req.auth!.tenantId!))
        .orderBy(desc(communityNews.createdAt));
      res.json({ news: rows });
    } catch (err) {
      res.status(500).json({ error: { message: 'Gagal memuat daftar berita RT.' } });
    }
  },
);

// Public: get single published news by slug
newsRouter.get('/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').trim();
    const rows = await db
      .select({
        id: communityNews.id,
        title: communityNews.title,
        slug: communityNews.slug,
        category: communityNews.category,
        summary: communityNews.summary,
        content: communityNews.content,
        coverImageUrl: communityNews.coverImageUrl,
        galleryImageUrls: communityNews.galleryImageUrls,
        location: communityNews.location,
        eventDate: communityNews.eventDate,
        publishedAt: communityNews.publishedAt,
        authorName: users.fullName,
      })
      .from(communityNews)
      .leftJoin(users, eq(communityNews.authorUserId, users.id))
      .where(and(eq(communityNews.slug, slug), eq(communityNews.isPublished, true)))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: { message: 'Berita tidak ditemukan.' } });
      return;
    }
    res.json({ article: rows[0] });
  } catch (err) {
    res.status(500).json({ error: { message: 'Gagal memuat detail berita.' } });
  }
});

// Management: create news
newsRouter.post(
  '/',
  requireNewsManager,
  async (req: NewsAuthRequest, res) => {
    try {
      const { title, category, summary, content, coverImageUrl, galleryImageUrls, location, eventDate, isPublished } = req.body ?? {};
      if (!title || !summary || !content) {
        res.status(400).json({ error: { message: 'Judul, ringkasan, dan isi berita wajib diisi.' } });
        return;
      }
      const normalizedGallery = Array.isArray(galleryImageUrls)
        ? galleryImageUrls
            .map((u) => resolveAndNormalizeImageInput(u, 'news'))
            .filter((u): u is string => Boolean(u))
            .slice(0, 8)
        : [];
      const resolvedCover =
        resolveAndNormalizeImageInput(coverImageUrl, 'news') ?? normalizedGallery[0] ?? null;

      const [created] = await db
        .insert(communityNews)
        .values({
          tenantId: req.auth!.tenantId!,
          authorUserId: req.auth!.userId,
          title: String(title).trim(),
          slug: makeSlug(String(title)),
          category: String(category || 'Kegiatan Warga').trim(),
          summary: String(summary).trim(),
          content: String(content).trim(),
          coverImageUrl: resolvedCover,
          galleryImageUrls: normalizedGallery,
          location: location ? String(location).trim() : null,
          eventDate: eventDate ? String(eventDate).trim() : null,
          isPublished: isPublished !== false,
          publishedAt: new Date(),
        })
        .returning();

      res.status(201).json({ article: created });
    } catch (err) {
      res.status(500).json({ error: { message: 'Gagal menyimpan berita warga.' } });
    }
  },
);

// Management: update news
newsRouter.put(
  '/:id',
  requireNewsManager,
  async (req: NewsAuthRequest, res) => {
    try {
      const id = String(req.params.id);
      const { title, category, summary, content, coverImageUrl, galleryImageUrls, location, eventDate, isPublished } = req.body ?? {};
      const normalizedGallery = Array.isArray(galleryImageUrls)
        ? galleryImageUrls
            .map((u) => resolveAndNormalizeImageInput(u, 'news'))
            .filter((u): u is string => Boolean(u))
            .slice(0, 8)
        : undefined;
      const [updated] = await db
        .update(communityNews)
        .set({
          ...(title !== undefined ? { title: String(title).trim() } : {}),
          ...(category !== undefined ? { category: String(category).trim() } : {}),
          ...(summary !== undefined ? { summary: String(summary).trim() } : {}),
          ...(content !== undefined ? { content: String(content).trim() } : {}),
          ...(coverImageUrl !== undefined
            ? { coverImageUrl: resolveAndNormalizeImageInput(coverImageUrl, 'news') ?? normalizedGallery?.[0] ?? null }
            : {}),
          ...(normalizedGallery !== undefined ? { galleryImageUrls: normalizedGallery } : {}),
          ...(location !== undefined ? { location: location ? String(location).trim() : null } : {}),
          ...(eventDate !== undefined ? { eventDate: eventDate ? String(eventDate).trim() : null } : {}),
          ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
        })
        .where(and(eq(communityNews.id, id), eq(communityNews.tenantId, req.auth!.tenantId!)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: { message: 'Berita tidak ditemukan.' } });
        return;
      }
      res.json({ article: updated });
    } catch (err) {
      res.status(500).json({ error: { message: 'Gagal memperbarui berita.' } });
    }
  },
);

// Management: delete news
newsRouter.delete(
  '/:id',
  requireNewsManager,
  async (req: NewsAuthRequest, res) => {
    try {
      const id = String(req.params.id);
      await db
        .delete(communityNews)
        .where(and(eq(communityNews.id, id), eq(communityNews.tenantId, req.auth!.tenantId!)));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: { message: 'Gagal menghapus berita.' } });
    }
  },
);
