/**
 * app/api/admin/[slug]/blog-categories/route.ts
 * Tenant-scoped CRUD API for Dedicated Blog Categories (with descriptions, images & visibility).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { slugifyTitle, invalidateBlogCaches } from "@/lib/blog/contentService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(100),
  slug: z.string().trim().max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  image: z.string().trim().max(2048).optional().nullable(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isVisible: z.boolean().optional(),
});

const updateCategorySchema = z.object({
  id: z.string().min(1, "Category ID is required"),
  name: z.string().trim().min(1).max(100).optional(),
  slug: z.string().trim().max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  image: z.string().trim().max(2048).optional().nullable(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isVisible: z.boolean().optional(),
});

export const GET = withApiHandler(
  async (_request, context) => {
    try {
      const user = context.user as any;
      const { slug } = await context.params;
      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      const [categories, blogs] = await Promise.all([
        prisma.blogCategory.findMany({
          where: { companyId: authRes.companyId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        }),
        prisma.blog.findMany({
          where: { companyId: authRes.companyId, isDeleted: false },
          select: { categories: true, category: true },
          take: 500,
        }),
      ]);

      const counts = new Map<string, number>();
      for (const b of blogs) {
        const names = new Set<string>([...(b.categories || []), ...(b.category ? [b.category] : [])]);
        for (const n of names) {
          counts.set(n.toLowerCase(), (counts.get(n.toLowerCase()) || 0) + 1);
        }
      }

      const enriched = categories.map((c) => ({
        ...c,
        articleCount: counts.get(c.name.toLowerCase()) || 0,
      }));

      return NextResponse.json({ success: true, categories: enriched });
    } catch (error) {
      console.error("[BLOG_CATEGORIES_GET_ERROR]", error);
      return NextResponse.json({ error: "Failed to load blog categories" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const { slug } = await context.params;
      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      if (!hasEditorialPermission(user?.role, "CREATE_CONTENT")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const parsed = await parseJsonBody(request, createCategorySchema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data;

      let cleanSlug = slugifyTitle(body.slug || body.name);
      const existing = await prisma.blogCategory.findFirst({
        where: { companyId: authRes.companyId, slug: cleanSlug },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json(
          { error: `A blog category with slug "${cleanSlug}" already exists.` },
          { status: 409 }
        );
      }

      const created = await prisma.blogCategory.create({
        data: {
          companyId: authRes.companyId,
          name: body.name,
          slug: cleanSlug,
          description: body.description || null,
          image: body.image || null,
          sortOrder: body.sortOrder ?? 0,
          isVisible: body.isVisible ?? true,
        },
      });

      await invalidateBlogCaches(authRes.companyId, slug);
      return NextResponse.json({ success: true, category: created }, { status: 201 });
    } catch (error) {
      console.error("[BLOG_CATEGORIES_POST_ERROR]", error);
      return NextResponse.json({ error: "Failed to create blog category" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const PATCH = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const { slug } = await context.params;
      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      if (!hasEditorialPermission(user?.role, "CREATE_CONTENT")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const parsed = await parseJsonBody(request, updateCategorySchema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data;

      if (!isValidObjectId(body.id)) {
        return NextResponse.json({ error: "Invalid category ID" }, { status: 400 });
      }

      const existing = await prisma.blogCategory.findFirst({
        where: { id: body.id, companyId: authRes.companyId },
      });
      if (!existing) {
        return NextResponse.json({ error: "Category not found" }, { status: 404 });
      }

      const nextSlug = body.slug
        ? slugifyTitle(body.slug)
        : body.name && body.name !== existing.name
          ? slugifyTitle(body.name)
          : existing.slug;

      if (nextSlug !== existing.slug) {
        const conflict = await prisma.blogCategory.findFirst({
          where: { companyId: authRes.companyId, slug: nextSlug, id: { not: existing.id } },
          select: { id: true },
        });
        if (conflict) {
          return NextResponse.json(
            { error: `Another category already uses slug "${nextSlug}".` },
            { status: 409 }
          );
        }
      }

      const updated = await prisma.blogCategory.update({
        where: { id: existing.id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          slug: nextSlug,
          ...(body.description !== undefined ? { description: body.description || null } : {}),
          ...(body.image !== undefined ? { image: body.image || null } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.isVisible !== undefined ? { isVisible: body.isVisible } : {}),
        },
      });

      await invalidateBlogCaches(authRes.companyId, slug);
      return NextResponse.json({ success: true, category: updated });
    } catch (error) {
      console.error("[BLOG_CATEGORIES_PATCH_ERROR]", error);
      return NextResponse.json({ error: "Failed to update blog category" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const DELETE = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const { slug } = await context.params;
      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      if (!hasEditorialPermission(user?.role, "EDIT_ANY")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const { searchParams } = new URL(request.url);
      const id = searchParams.get("id");
      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid category id is required" }, { status: 400 });
      }

      const existing = await prisma.blogCategory.findFirst({
        where: { id, companyId: authRes.companyId },
      });
      if (!existing) {
        return NextResponse.json({ error: "Category not found" }, { status: 404 });
      }

      await prisma.blogCategory.delete({ where: { id: existing.id } });
      await invalidateBlogCaches(authRes.companyId, slug);
      return NextResponse.json({ success: true, deleted: true });
    } catch (error) {
      console.error("[BLOG_CATEGORIES_DELETE_ERROR]", error);
      return NextResponse.json({ error: "Failed to delete blog category" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
