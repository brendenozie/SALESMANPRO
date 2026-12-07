import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

const VALID_STATUSES = new Set(["PENDING", "APPROVED", "HIDDEN"]);

function normalizeStatus(input?: string): "PENDING" | "APPROVED" | "HIDDEN" {
  const upper = (input || "PENDING").toUpperCase();
  if (VALID_STATUSES.has(upper)) return upper as any;
  return "PENDING";
}

export const GET = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status");
    const where: any = { companyId };
    if (statusParam && VALID_STATUSES.has(statusParam.toUpperCase())) {
      where.status = statusParam.toUpperCase();
    }

    const testimonials = await prisma.testimonial.findMany({
      where,
      orderBy: [{ order: "asc" }, { id: "desc" }],
      take: 200,
      select: {
        id: true,
        quote: true,
        authorName: true,
        authorTitle: true,
        status: true,
        rating: true,
        avatarUrl: true,
        order: true,
      },
    });

    return formatResponse(true, testimonials, "Reviews fetched", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    const body = await req.json().catch(() => ({}));
    const quote = String(body?.quote || "").trim();
    const authorName = String(body?.authorName || "").trim();
    if (!quote || !authorName) {
      return formatResponse(false, null, "quote and authorName are required", 400);
    }

    const ratingRaw = Number(body?.rating ?? 5);
    const rating = Number.isFinite(ratingRaw) ? Math.min(5, Math.max(1, Math.round(ratingRaw))) : 5;

    const created = await prisma.testimonial.create({
      data: {
        companyId,
        quote,
        authorName,
        authorTitle: body?.authorTitle ? String(body.authorTitle).trim() : null,
        rating,
        status: normalizeStatus(body?.status || "APPROVED"),
      },
      select: {
        id: true,
        quote: true,
        authorName: true,
        authorTitle: true,
        status: true,
        rating: true,
        avatarUrl: true,
        order: true,
      },
    });

    return formatResponse(true, created, "Review created", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    const body = await req.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return formatResponse(false, null, "Valid review id is required", 400);
    }

    const existing = await prisma.testimonial.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Review not found", 404);
    }

    const data: any = {};
    if (body?.status !== undefined) data.status = normalizeStatus(body.status);
    if (body?.quote !== undefined) data.quote = String(body.quote).trim();
    if (body?.authorName !== undefined) data.authorName = String(body.authorName).trim();
    if (body?.authorTitle !== undefined) data.authorTitle = body.authorTitle ? String(body.authorTitle).trim() : null;
    if (body?.rating !== undefined) {
      const r = Number(body.rating);
      if (Number.isFinite(r)) data.rating = Math.min(5, Math.max(1, Math.round(r)));
    }

    const updated = await prisma.testimonial.update({
      where: { id },
      data,
      select: {
        id: true,
        quote: true,
        authorName: true,
        authorTitle: true,
        status: true,
        rating: true,
        avatarUrl: true,
        order: true,
      },
    });

    return formatResponse(true, updated, "Review updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

export const DELETE = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";
    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return formatResponse(false, null, "Valid review id is required", 400);
    }

    const existing = await prisma.testimonial.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Review not found", 404);
    }

    await prisma.testimonial.delete({ where: { id } });
    return formatResponse(true, { id }, "Review deleted", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
