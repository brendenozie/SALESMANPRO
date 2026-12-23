/**
 * app/api/services/policies/route.ts
 *
 * Tenant-scoped API for reading and updating Company.serviceBookingPolicies.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { normalizeBookingPolicies } from "@/lib/services/bookingPolicies";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const company = await (prisma.company.findUnique as any)({
      where: { id: companyId },
      select: { id: true, serviceBookingPolicies: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: "Company not found" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: normalizeBookingPolicies(company.serviceBookingPolicies),
    });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["services.view", "services.manage", "settings.company", "settings.store"],
  }
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const existing = await (prisma.company.findUnique as any)({
      where: { id: companyId },
      select: { serviceBookingPolicies: true },
    });

    if (body.openTime && body.closeTime && String(body.openTime) >= String(body.closeTime)) {
      return NextResponse.json({ success: false, error: "Closing time must be after opening time." }, { status: 400 });
    }
    // minNoticeHours is derived. An old value must not override new minutes.
    const { companyId: _tenant, minNoticeHours: _derived, ...changes } = body;
    const merged = normalizeBookingPolicies({
      ...(existing?.serviceBookingPolicies && typeof existing.serviceBookingPolicies === "object"
        ? existing.serviceBookingPolicies
        : {}),
      ...changes,
    });

    await (prisma.company.update as any)({
      where: { id: companyId },
      data: {
        serviceBookingPolicies: merged,
      },
    });

    return NextResponse.json({
      success: true,
      data: merged,
    });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["settings.company", "settings.store"],
  }
);

