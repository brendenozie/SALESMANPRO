/**
 * app/api/admin/[slug]/blogs/route.ts
 * Editorial Blog Management API (list, filter, create, run scheduled publications).
 */
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { upsertBlog } from "@/lib/blog/contentService";
import { executeScheduledPublications } from "@/lib/blog/lifecycle";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;

      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      const { searchParams } = new URL(request.url);
      const status = searchParams.get("status");
      const trashed = searchParams.get("trashed") === "true";
      const articleType = searchParams.get("articleType");
      const category = searchParams.get("category");
      const authorId = searchParams.get("authorId");
      const search = searchParams.get("search");
      const health = searchParams.get("health");
      const sort = searchParams.get("sort") || "updated";
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));

      const andClauses: any[] = [];
      if (category) {
        andClauses.push({ OR: [{ category }, { categories: { has: category } }] });
      }
      if (search && search.trim()) {
        const q = search.trim();
        andClauses.push({
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { excerpt: { contains: q, mode: "insensitive" } },
            { authorName: { contains: q, mode: "insensitive" } },
          ],
        });
      }
      if (health === "missing-image") {
        andClauses.push({ status: { not: "ARCHIVED" } });
        andClauses.push({ OR: [{ coverImage: null }, { coverImage: "" }] });
      } else if (health === "missing-seo") {
        andClauses.push({ status: { not: "ARCHIVED" } });
        andClauses.push({
          OR: [
            { seo: { is: null } },
            { seo: { is: { description: null } } },
            { seo: { is: { description: "" } } },
          ],
        });
      } else if (health === "overdue-scheduled") {
        andClauses.push({ status: "SCHEDULED" });
        andClauses.push({ scheduledAt: { lte: new Date() } });
      } else if (health === "pending-review") {
        andClauses.push({ status: { in: ["SUBMITTED", "UNDER_REVIEW", "REVISION_REQUESTED"] } });
      }

      const where: any = {
        companyId: authRes.companyId,
        isDeleted: trashed,
        ...(status && status !== "ALL" && !trashed ? { status } : {}),
        ...(articleType ? { articleType } : {}),
        ...(authorId ? { authorId } : {}),
        ...(andClauses.length ? { AND: andClauses } : {}),
      };

      const orderBy: any =
        sort === "newest"
          ? [{ createdAt: "desc" }]
          : sort === "views"
            ? [{ views: "desc" }, { updatedAt: "desc" }]
            : sort === "likes"
              ? [{ likes: "desc" }, { updatedAt: "desc" }]
              : [{ updatedAt: "desc" }];

      const [blogs, total] = await Promise.all([
        prisma.blog.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy,
          include: {
            seo: true,
            author: { select: { id: true, name: true, image: true } },
            _count: { select: { comments: true, revisions: true, editorialComments: true } },
          },
        }),
        prisma.blog.count({ where }),
      ]);

      return NextResponse.json({
        success: true,
        blogs,
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      });
    } catch (error) {
      console.error("[ADMIN_BLOGS_GET_ERROR]", error);
      return NextResponse.json({ error: "Failed to load articles" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;

      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      const parsed_body = await parseJsonBody(request, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      if (body.action === "execute_scheduled") {
        if (!hasEditorialPermission(user?.role, "PUBLISH_ARTICLE")) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        const result = await executeScheduledPublications(authRes.companyId);
        return NextResponse.json({ success: true, ...result });
      }

      if (!hasEditorialPermission(user?.role, "CREATE_CONTENT")) {
        return NextResponse.json({ error: "Forbidden: cannot create content" }, { status: 403 });
      }

      if (!body.title || !body.content) {
        return NextResponse.json({ error: "title and content are required" }, { status: 400 });
      }

      let status = body.status || "DRAFT";
      if (status === "PUBLISHED" && !hasEditorialPermission(user?.role, "PUBLISH_ARTICLE")) {
        status = "SUBMITTED";
      } else if (status === "SCHEDULED" && !hasEditorialPermission(user?.role, "SCHEDULE_ARTICLE")) {
        status = "SUBMITTED";
      }

      const blog = await upsertBlog({
        ...body,
        companyId: authRes.companyId,
        status,
        authorId: user?.id,
        authorName: user?.name,
        actorId: user?.id,
        actorName: user?.name,
        actorRole: user?.role,
      });

      return NextResponse.json({ success: true, blog }, { status: 201 });
    } catch (error) {
      console.error("[ADMIN_BLOGS_POST_ERROR]", error);
      return NextResponse.json({ error: "Failed to create article" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
