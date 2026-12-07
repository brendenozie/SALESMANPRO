import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { parseJsonBody } from "@/lib/api/parseBody";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

const verifyLicenseSchema = z.object({
  licenseKey: z
    .string()
    .trim()
    .regex(/^sp_live_[a-f0-9]{32}$/, "Invalid license key format"),
  seatsRequested: z.coerce.number().int().min(1).max(10000).optional(),
  incrementUsage: z.boolean().optional().default(true),
});

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      ...getCorsHeaders(),
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}

/**
 * POST /api/public/licenses/verify
 * Fast public SDK endpoint for external SaaS & Web Apps to verify license keys,
 * enforce seat limits, and meter API calls.
 */
export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1")
    .split(",")[0]
    .trim();
  if (!rateLimit(`lic:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json(
      { valid: false, error: "RATE_LIMITED", message: "Too many verification requests" },
      { status: 429, headers: getCorsHeaders() },
    );
  }

  const parsed = await parseJsonBody(request, verifyLicenseSchema);
  if (!parsed.success) return parsed.response;

  const { licenseKey, seatsRequested, incrementUsage } = parsed.data;

  try {
    // Query active/trialing/past-due subscriptions that hold licenses in meta
    const candidates = await prisma.subscriptionCompany.findMany({
      where: {
        meta: { not: null },
      },
      select: {
        id: true,
        status: true,
        renewalDate: true,
        trialEndsAt: true,
        gracePeriodEndsAt: true,
        meta: true,
        plan: { select: { id: true, name: true } },
        company: { select: { id: true, name: true, slug: true } },
      },
      take: 500,
    });

    let matchedSub: (typeof candidates)[number] | null = null;
    let matchedLicenseIdx = -1;
    let matchedLicense: any = null;

    for (const sub of candidates) {
      const meta = (sub.meta as Record<string, any>) || {};
      const licenses = Array.isArray(meta.licenses) ? meta.licenses : [];
      const idx = licenses.findIndex((l: any) => l?.key === licenseKey);
      if (idx !== -1) {
        matchedSub = sub;
        matchedLicenseIdx = idx;
        matchedLicense = licenses[idx];
        break;
      }
    }

    if (!matchedSub || !matchedLicense) {
      return NextResponse.json(
        { valid: false, error: "LICENSE_NOT_FOUND", message: "License key not recognized" },
        { status: 404, headers: getCorsHeaders() },
      );
    }

    const now = new Date();
    const subStatus = String(matchedSub.status || "").toUpperCase();
    const isSubEntitled =
      subStatus === "ACTIVE" ||
      subStatus === "TRIALING" ||
      (subStatus === "PAST_DUE" &&
        matchedSub.gracePeriodEndsAt &&
        matchedSub.gracePeriodEndsAt > now);

    if (!isSubEntitled) {
      return NextResponse.json(
        {
          valid: false,
          error: "SUBSCRIPTION_INACTIVE",
          subscriptionStatus: subStatus,
          message: "Associated subscription is not active",
        },
        { status: 403, headers: getCorsHeaders() },
      );
    }

    if (matchedLicense.status !== "ACTIVE") {
      return NextResponse.json(
        {
          valid: false,
          error: "LICENSE_NOT_ACTIVE",
          licenseStatus: matchedLicense.status,
          message: `License is ${matchedLicense.status}`,
        },
        { status: 403, headers: getCorsHeaders() },
      );
    }

    const seatLimit = Number(matchedLicense.seatLimit ?? 5);
    const currentSeatsUsed = Number(matchedLicense.seatsUsed ?? 1);
    const requested = seatsRequested ?? currentSeatsUsed;

    if (requested > seatLimit) {
      return NextResponse.json(
        {
          valid: false,
          error: "SEAT_LIMIT_EXCEEDED",
          seatLimit,
          seatsUsed: currentSeatsUsed,
          seatsRemaining: Math.max(0, seatLimit - currentSeatsUsed),
          message: `Seat limit exceeded (${requested} requested, ${seatLimit} allowed)`,
        },
        { status: 403, headers: getCorsHeaders() },
      );
    }

    let nextApiCalls = Number(matchedLicense.apiCallsThisMonth ?? 0);
    if (incrementUsage) {
      nextApiCalls += 1;
      const meta = { ...((matchedSub.meta as Record<string, any>) || {}) };
      const licenses = [...(meta.licenses as any[])];
      licenses[matchedLicenseIdx] = {
        ...matchedLicense,
        apiCallsThisMonth: nextApiCalls,
        ...(seatsRequested !== undefined ? { seatsUsed: seatsRequested } : {}),
        lastUsedAt: now.toISOString(),
      };
      await prisma.subscriptionCompany.update({
        where: { id: matchedSub.id },
        data: { meta: { ...meta, licenses } },
      });
    }

    return NextResponse.json(
      {
        valid: true,
        license: {
          id: matchedLicense.id,
          appName: matchedLicense.appName,
          status: matchedLicense.status,
          seatLimit,
          seatsUsed: seatsRequested ?? currentSeatsUsed,
          seatsRemaining: Math.max(0, seatLimit - (seatsRequested ?? currentSeatsUsed)),
          apiCallsThisMonth: nextApiCalls,
        },
        subscription: {
          id: matchedSub.id,
          status: subStatus,
          planName: matchedSub.plan?.name || "Standard",
          renewalDate: matchedSub.renewalDate?.toISOString() || null,
          companyName: matchedSub.company?.name || null,
        },
      },
      { status: 200, headers: getCorsHeaders() },
    );
  } catch (error: any) {
    console.error("[PUBLIC_LICENSE_VERIFY_ERROR]", error);
    return NextResponse.json(
      { valid: false, error: "INTERNAL_ERROR", message: "Verification failed" },
      { status: 500, headers: getCorsHeaders() },
    );
  }
}
