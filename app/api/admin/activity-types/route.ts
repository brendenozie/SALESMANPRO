import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { ensureDefaultActivityTypesAndActivities, DEFAULT_ACTIVITY_TYPES } from "@/lib/school/defaultActivitiesSeed";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (request: NextRequest, context) => {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId") || context.companyId || context.user?.companyId;

    if (!companyId) {
      return formatResponse(false, null, "Company context required", 400);
    }

    let types = await prisma.activityType.findMany({
      where: { companyId },
      orderBy: { sortOrder: "asc" },
      include: {
        _count: { select: { activities: true } },
      },
      take: 100,
    });

    // Auto-seed default activity types and starter activities if none exist
    if (types.length === 0) {
      await ensureDefaultActivityTypesAndActivities(companyId);

      types = await prisma.activityType.findMany({
        where: { companyId },
        orderBy: { sortOrder: "asc" },
        include: {
          _count: { select: { activities: true } },
        },
        take: 100,
      });
    }

    return formatResponse(true, types, "Activity types retrieved", 200);
  },
  { requireAuth: true, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (request: NextRequest, context) => {
    const raw_body = await request.json().catch(() => ({}));
    const parsed_body = portalPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
    const body = parsed_body.data as any;
    if (!body) {
      return formatResponse(false, null, "Invalid JSON payload", 400);
    }

    const companyId = context.companyId || body.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized company context required", 403);
    }

    const { name, slug, description, icon, color, ageMin, ageMax, sortOrder } = body;
    if (!name || !slug) {
      return formatResponse(false, null, "Name and slug are required", 400);
    }

    const existing = await prisma.activityType.findFirst({
      where: { companyId, slug },
    });
    if (existing) {
      return formatResponse(false, null, "Activity type slug already exists for this school", 409);
    }

    const newType = await prisma.activityType.create({
      data: {
        name,
        slug,
        description: description || null,
        icon: icon || null,
        color: color || null,
        ageMin: ageMin ? parseInt(ageMin) : null,
        ageMax: ageMax ? parseInt(ageMax) : null,
        sortOrder: sortOrder ? parseInt(sortOrder) : 0,
        companyId,
      },
    });

    return formatResponse(true, newType, "Activity type created", 201);
  },
  { requireAuth: true, requireTenant: true }
);
