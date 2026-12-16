/**
 * /api/admin/activities
 *
 * GET  — List activities for a company (filterable by type, published status, ageGroup)
 * POST — Create a new activity (teacher/admin only)
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { ensureDefaultActivityTypesAndActivities } from "@/lib/school/defaultActivitiesSeed";
import { validateInteractiveActivitySchema } from "@/lib/learning-engine/activityEngine";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// ── GET ──────────────────────────────────────────────────────────────────────
export const GET = withApiHandler(
  async (request: NextRequest, context) => {
    const { searchParams } = new URL(request.url);
    let companyId = searchParams.get("companyId");
    const companySlug = searchParams.get("companySlug") || searchParams.get("schoolSlug");
    const activityTypeId = searchParams.get("activityTypeId");
    const activityTypeSlug = searchParams.get("type") || searchParams.get("activityType") || searchParams.get("activityTypeSlug") || searchParams.get("slug");
    const publishedOnly = searchParams.get("publishedOnly") === "true";
    const parsedPage = parseInt(searchParams.get("page") ?? "1", 10);
    const parsedLimit = parseInt(searchParams.get("limit") ?? "100", 10);
    const page = Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1);
    const limit = Math.min(Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 100), 500);
    const skip = (page - 1) * limit;

    if (!companyId && companySlug) {
      const company = await findCompanyCached(companySlug);
      if (company) companyId = company.id;
    }

    if (!companyId && context.user?.companyId) {
      companyId = context.user.companyId;
    }

    if (!companyId) {
      return formatResponse(false, null, "companyId or companySlug is required", 400);
    }

    const where: Record<string, unknown> = { companyId };
    if (activityTypeId) where.activityTypeId = activityTypeId;
    if (publishedOnly) where.isPublished = true;
    if (activityTypeSlug && activityTypeSlug !== "ALL") {
      where.activityType = { slug: activityTypeSlug };
    }

    let [activities, total] = await Promise.all([
      prisma.activity.findMany({
        where,
        include: {
          activityType: { select: { id: true, name: true, slug: true, icon: true, color: true } },
          createdBy: { select: { id: true, name: true } },
          mediaAsset: { select: { id: true, url: true, thumbnailUrl: true, type: true } },
          _count: { select: { assignments: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.activity.count({ where }),
    ]);

    // Auto-seed starter activities if none exist yet for this school
    if (total === 0) {
      await ensureDefaultActivityTypesAndActivities(companyId);

      [activities, total] = await Promise.all([
        prisma.activity.findMany({
          where,
          include: {
            activityType: { select: { id: true, name: true, slug: true, icon: true, color: true } },
            createdBy: { select: { id: true, name: true } },
            mediaAsset: { select: { id: true, url: true, thumbnailUrl: true, type: true } },
            _count: { select: { assignments: true } },
          },
          orderBy: { createdAt: "desc" },
          skip,
          take: limit,
        }),
        prisma.activity.count({ where }),
      ]);
    }

    return formatResponse(
      true,
      { activities, total, page, limit, totalPages: Math.ceil(total / limit) },
      "Activities retrieved",
      200
    );
  },
  { requireAuth: true, requireRateLimit: true }
);

// ── POST ─────────────────────────────────────────────────────────────────────
export const POST = withApiHandler(
  async (request: NextRequest, context) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const companyId = context.companyId || context.user?.companyId || body.companyId;
    const {
      activityTypeId,
      title,
      description,
      instructions,
      ageMin,
      ageMax,
      durationMins,
      content,
      mediaAssetId,
      isPublished,
      isAiGenerated,
    } = body;

    if (!companyId || !activityTypeId || !title) {
      return formatResponse(
        false,
        null,
        "companyId, activityTypeId, and title are required",
        400
      );
    }

    // Structured validation gate: if an activity is marked interactive or carries an interactiveDefinition,
    // reject description-only payloads that lack real interactive tasks.
    if (body.requireInteractiveValidation || content?.interactiveDefinition) {
      const targetDef = content?.interactiveDefinition || {
        id: "draft",
        title,
        type: content?.type,
        payload: content?.payload,
      };
      const check = validateInteractiveActivitySchema(targetDef);
      if (!check.valid) {
        return formatResponse(
          false,
          { errors: check.errors },
          `Activity cannot be published as interactive: ${check.errors.join(" ")}`,
          422
        );
      }
    }

    const activity = await prisma.activity.create({
      data: {
        companyId,
        activityTypeId,
        title,
        description: description ?? null,
        instructions: instructions ?? null,
        ageMin: ageMin ? parseInt(ageMin) : null,
        ageMax: ageMax ? parseInt(ageMax) : null,
        durationMins: durationMins ? parseInt(durationMins) : null,
        content: content ?? null,
        mediaAssetId: mediaAssetId ?? null,
        isPublished: isPublished !== undefined ? Boolean(isPublished) : true,
        isAiGenerated: Boolean(isAiGenerated),
        createdById: context.user?.id ?? null,
      },
      include: {
        activityType: true,
      },
    });

    return formatResponse(true, activity, "Activity created successfully", 201);
  },
  { requireAuth: true, requireTenant: true }
);
