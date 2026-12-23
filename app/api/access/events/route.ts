import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { processAccessEvents } from "@/lib/access/accessEventService";
import { NormalizedAccessEvent } from "@/lib/access/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const apiKey = req.headers.get("x-device-key")?.trim();
    const deviceSn = req.headers.get("x-device-sn")?.trim();

    if (!rateLimit(`access_events:${apiKey || ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json(
        { success: false, error: "Too many requests" },
        { status: 429 },
      );
    }

    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Missing x-device-key" },
        { status: 401 },
      );
    }

    const device = await prisma.accessDevice.findFirst({
      where: { deviceKeyHash: apiKey },
      select: { id: true, companyId: true },
    });

    if (!device) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid device key" },
        { status: 401 },
      );
    }

    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = requestPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsed_body.data as any;
    if (!body) {
      return NextResponse.json(
        { success: false, error: "Invalid JSON payload" },
        { status: 400 },
      );
    }

    const rawEvents: NormalizedAccessEvent[] = Array.isArray(body)
      ? body
      : body.events || [body];

    if (deviceSn) {
      for (const ev of rawEvents) {
        if (!ev.serialNumber) ev.serialNumber = deviceSn;
      }
    }

    const result = await processAccessEvents(rawEvents, device.companyId);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (err: any) {
    console.error("[AccessEventsApi] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to process access events" },
      { status: 500 },
    );
  }
}

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const { searchParams } = new URL(req.url);
      const companyId = context.companyId;
      const rawLimit = parseInt(searchParams.get("limit") || "50", 10);
      const limit = Math.min(200, Math.max(1, isNaN(rawLimit) ? 50 : rawLimit));
      const subjectId = searchParams.get("subjectId");
      const pointId = searchParams.get("pointId");

      if (!companyId) {
        return NextResponse.json(
          { success: false, error: "Authorized companyId is required" },
          { status: 400 },
        );
      }

      const where: any = { companyId };
      if (subjectId) where.subjectId = subjectId;
      if (pointId) where.accessPointId = pointId;

      const events = await prisma.accessEvent.findMany({
        where,
        orderBy: { timestamp: "desc" },
        take: limit,
        include: {
          subject: { select: { id: true, displayName: true, subjectType: true, photoUrl: true } },
          accessPoint: { select: { id: true, name: true, pointType: true } },
          accessDevice: { select: { id: true, name: true, serialNumber: true } },
        },
      });

      return NextResponse.json({
        success: true,
        data: events,
      });
    } catch (err: any) {
      console.error("[AccessEventsApi GET] Error:", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch access events" },
        { status: 500 },
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.store", "settings.company", "staff.edit"] },
);
