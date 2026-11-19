/**
 * app/api/services/policies/route.ts
 *
 * Tenant-scoped API for reading and updating Company.serviceBookingPolicies.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export interface ServiceBookingPolicies {
  confirmationMode: "AUTO" | "MANUAL";
  minNoticeMinutes: number;
  minNoticeHours: number;
  slotIntervalMinutes: number;
  defaultBufferMinutes: number;
  openTime: string;
  closeTime: string;
  allowCustomerReschedule: boolean;
  allowCustomerCancel: boolean;
}

const DEFAULT_POLICIES: ServiceBookingPolicies = {
  confirmationMode: "AUTO",
  minNoticeMinutes: 60,
  minNoticeHours: 1,
  slotIntervalMinutes: 30,
  defaultBufferMinutes: 0,
  openTime: "09:00",
  closeTime: "18:00",
  allowCustomerReschedule: true,
  allowCustomerCancel: true,
};

function normalizePolicies(raw: any): ServiceBookingPolicies {
  const src = raw && typeof raw === "object" ? raw : {};
  const minNoticeMinutes =
    typeof src.minNoticeMinutes === "number" && !Number.isNaN(src.minNoticeMinutes)
      ? Math.max(0, Math.round(src.minNoticeMinutes))
      : typeof src.minNoticeHours === "number" && !Number.isNaN(src.minNoticeHours)
      ? Math.max(0, Math.round(src.minNoticeHours * 60))
      : DEFAULT_POLICIES.minNoticeMinutes;

  return {
    confirmationMode: src.confirmationMode === "MANUAL" ? "MANUAL" : "AUTO",
    minNoticeMinutes,
    minNoticeHours: Math.round((minNoticeMinutes / 60) * 100) / 100,
    slotIntervalMinutes:
      typeof src.slotIntervalMinutes === "number" && src.slotIntervalMinutes >= 5
        ? Math.min(240, Math.round(src.slotIntervalMinutes))
        : DEFAULT_POLICIES.slotIntervalMinutes,
    defaultBufferMinutes:
      typeof src.defaultBufferMinutes === "number" && src.defaultBufferMinutes >= 0
        ? Math.min(180, Math.round(src.defaultBufferMinutes))
        : DEFAULT_POLICIES.defaultBufferMinutes,
    openTime:
      typeof src.openTime === "string" && /^\d{2}:\d{2}$/.test(src.openTime)
        ? src.openTime
        : DEFAULT_POLICIES.openTime,
    closeTime:
      typeof src.closeTime === "string" && /^\d{2}:\d{2}$/.test(src.closeTime)
        ? src.closeTime
        : DEFAULT_POLICIES.closeTime,
    allowCustomerReschedule:
      typeof src.allowCustomerReschedule === "boolean"
        ? src.allowCustomerReschedule
        : DEFAULT_POLICIES.allowCustomerReschedule,
    allowCustomerCancel:
      typeof src.allowCustomerCancel === "boolean"
        ? src.allowCustomerCancel
        : DEFAULT_POLICIES.allowCustomerCancel,
  };
}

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
      data: normalizePolicies(company.serviceBookingPolicies),
    });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["ADMIN", "SUPER_ADMIN", "STAFF", "MANAGER"],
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

    const merged = normalizePolicies({
      ...(existing?.serviceBookingPolicies && typeof existing.serviceBookingPolicies === "object"
        ? existing.serviceBookingPolicies
        : {}),
      ...body,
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
    allowedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER"],
  }
);

