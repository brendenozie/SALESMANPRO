import crypto from "crypto";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const issueLicenseSchema = z.object({
  subscriptionId: objectIdSchema,
  appName: z.string().trim().min(1, "Application name is required"),
  appId: z.string().trim().optional(),
  seatLimit: z.coerce.number().int().min(1).max(10000).default(5),
});

const patchLicenseSchema = z.object({
  subscriptionId: objectIdSchema,
  licenseId: z.string().trim().min(1),
  action: z.enum(["REVOKE", "ACTIVATE", "ROTATE", "UPDATE_USAGE"]),
  seatsUsed: z.coerce.number().int().min(0).optional(),
  seatLimit: z.coerce.number().int().min(1).optional(),
  apiCallsDelta: z.coerce.number().int().min(0).optional(),
});

function generateLicenseKey(): string {
  return `sp_live_${crypto.randomBytes(16).toString("hex")}`;
}

export const GET = withApiHandler(
  async (request, context) => {
    const { searchParams } = new URL(request.url);
    const subscriptionId = searchParams.get("subscriptionId");
    const role = String(context.user?.role || "").toUpperCase();
    const effectiveCompanyId =
      role === "SUPER_ADMIN" ? searchParams.get("companyId") || context.companyId : context.companyId;

    const where: any = {};
    if (subscriptionId) where.id = subscriptionId;
    if (effectiveCompanyId) {
      where.OR = [
        { companyId: effectiveCompanyId },
        { plan: { is: { companyId: effectiveCompanyId } } },
      ];
    }

    const subs = await prisma.subscriptionCompany.findMany({
      where,
      select: {
        id: true,
        status: true,
        meta: true,
        user: { select: { id: true, name: true, email: true } },
        plan: { select: { id: true, name: true } },
      },
      take: 100,
    });

    const licenses = subs.flatMap((s) => {
      const meta = (s.meta as Record<string, any>) || {};
      const list = Array.isArray(meta.licenses) ? meta.licenses : [];
      return list.map((lic: any) => ({
        ...lic,
        subscriptionId: s.id,
        subscriptionStatus: s.status,
        subscriberName: s.user?.name || "Subscriber",
        subscriberEmail: s.user?.email || "N/A",
        planName: s.plan?.name || "Plan",
      }));
    });

    return formatResponse(true, { licenses }, "Licenses fetched", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN", "ADMIN", "STAFF"],
  },
);

export const POST = withApiHandler(
  async (request, context) => {
    const parsed = await parseJsonBody(request, issueLicenseSchema);
    if (!parsed.success) return parsed.response;

    const { subscriptionId, appName, appId, seatLimit } = parsed.data;
    const role = String(context.user?.role || "").toUpperCase();

    const sub = await prisma.subscriptionCompany.findUnique({
      where: { id: subscriptionId },
      include: { plan: { select: { companyId: true } } },
    });

    if (!sub) {
      return formatResponse(false, null, "Subscription not found", 404);
    }

    if (
      role !== "SUPER_ADMIN" &&
      sub.companyId !== context.companyId &&
      sub.plan?.companyId !== context.companyId
    ) {
      return formatResponse(false, null, "Forbidden: Tenant access denied", 403);
    }

    const meta = { ...((sub.meta as Record<string, any>) || {}) };
    const existingLicenses = Array.isArray(meta.licenses) ? [...meta.licenses] : [];
    const newLicense = {
      id: crypto.randomUUID(),
      key: generateLicenseKey(),
      appId: appId || null,
      appName,
      seatLimit,
      seatsUsed: 1,
      apiCallsThisMonth: 0,
      status: "ACTIVE",
      issuedAt: new Date().toISOString(),
      lastUsedAt: null,
    };
    existingLicenses.push(newLicense);

    await prisma.subscriptionCompany.update({
      where: { id: subscriptionId },
      data: { meta: { ...meta, licenses: existingLicenses } },
    });

    return formatResponse(true, newLicense, "License key provisioned", 201);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN", "ADMIN"],
  },
);

export const PATCH = withApiHandler(
  async (request, context) => {
    const parsed = await parseJsonBody(request, patchLicenseSchema);
    if (!parsed.success) return parsed.response;

    const { subscriptionId, licenseId, action, seatsUsed, seatLimit, apiCallsDelta } = parsed.data;
    const role = String(context.user?.role || "").toUpperCase();

    const sub = await prisma.subscriptionCompany.findUnique({
      where: { id: subscriptionId },
      include: { plan: { select: { companyId: true } } },
    });

    if (!sub) {
      return formatResponse(false, null, "Subscription not found", 404);
    }

    if (
      role !== "SUPER_ADMIN" &&
      sub.companyId !== context.companyId &&
      sub.plan?.companyId !== context.companyId
    ) {
      return formatResponse(false, null, "Forbidden: Tenant access denied", 403);
    }

    const meta = { ...((sub.meta as Record<string, any>) || {}) };
    const existingLicenses = Array.isArray(meta.licenses) ? [...meta.licenses] : [];
    const idx = existingLicenses.findIndex((l: any) => l.id === licenseId);

    if (idx === -1) {
      return formatResponse(false, null, "License not found", 404);
    }

    const current = { ...existingLicenses[idx] };
    if (action === "REVOKE") current.status = "REVOKED";
    if (action === "ACTIVATE") current.status = "ACTIVE";
    if (action === "ROTATE") {
      current.key = generateLicenseKey();
      current.rotatedAt = new Date().toISOString();
    }
    if (action === "UPDATE_USAGE") {
      if (seatsUsed !== undefined) current.seatsUsed = seatsUsed;
      if (seatLimit !== undefined) current.seatLimit = seatLimit;
      if (apiCallsDelta !== undefined) {
        current.apiCallsThisMonth = (current.apiCallsThisMonth || 0) + apiCallsDelta;
        current.lastUsedAt = new Date().toISOString();
      }
    }

    existingLicenses[idx] = current;

    await prisma.subscriptionCompany.update({
      where: { id: subscriptionId },
      data: { meta: { ...meta, licenses: existingLicenses } },
    });

    return formatResponse(true, current, "License updated", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN", "ADMIN"],
  },
);
