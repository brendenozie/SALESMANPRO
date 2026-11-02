import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { processAccessEvents } from "@/lib/access/accessEventService";
import { NormalizedAccessEvent } from "@/lib/access/types";

export async function POST(req: NextRequest) {
  try {
    const apiKey = req.headers.get("x-device-key");
    const deviceSn = req.headers.get("x-device-sn");

    let companyId: string | undefined;

    // Authenticate via device key if provided
    if (apiKey) {
      const device = await prisma.accessDevice.findFirst({
        where: { deviceKeyHash: apiKey },
      });
      if (device) {
        companyId = device.companyId;
      }
    }

    const body = await req.json();
    const rawEvents: NormalizedAccessEvent[] = Array.isArray(body)
      ? body
      : body.events || [body];

    // Ensure serialNumber is stamped if passed via headers
    if (deviceSn) {
      for (const ev of rawEvents) {
        if (!ev.serialNumber) ev.serialNumber = deviceSn;
      }
    }

    const result = await processAccessEvents(rawEvents, companyId);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (err: any) {
    console.error("[AccessEventsApi] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process access events" },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 200);
    const subjectId = searchParams.get("subjectId");
    const pointId = searchParams.get("pointId");

    if (!companyId) {
      return NextResponse.json(
        { success: false, error: "companyId parameter is required" },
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
      { success: false, error: err.message || "Failed to fetch access events" },
      { status: 500 },
    );
  }
}

