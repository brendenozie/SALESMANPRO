import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { ZKTecoAdmsAdapter } from "@/lib/access/adapters/zktecoAdmsAdapter";
import { processAccessEvents } from "@/lib/access/accessEventService";

const zktecoAdapter = new ZKTecoAdmsAdapter();

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const sn = searchParams.get("SN") || searchParams.get("sn") || "UNKNOWN";

  // Check if device exists or register it
  const device = await prisma.accessDevice.findUnique({
    where: { serialNumber: sn },
  });

  if (device) {
    await prisma.accessDevice.update({
      where: { id: device.id },
      data: { lastHeartbeatAt: new Date(), isOnline: true },
    }).catch(() => null);
  }

  // ZKTeco ADMS standard options response (East Africa Time: TimeZone=3)
  const responseText = [
    `GET OPTION FROM: ${sn}`,
    "Stamp=9999",
    "OpStamp=0",
    "ErrorDelay=30",
    "Delay=10",
    "TransTimes=00:00;14:00",
    "TransInterval=1",
    "TransFlag=1111111111",
    "TimeZone=3",
    "Realtime=1",
    "Encrypt=0",
    "",
  ].join("\n");

  return new NextResponse(responseText, {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const sn = searchParams.get("SN") || searchParams.get("sn") || "";
  const table = searchParams.get("table") || "ATTLOG";

  try {
    const rawBody = await req.text();

    if (table.toUpperCase() === "ATTLOG" && rawBody.trim()) {
      const normalizedEvents = await zktecoAdapter.parseIncomingPayload(rawBody, {
        "x-device-sn": sn,
      });

      const ingestionResult = await processAccessEvents(normalizedEvents);

      return new NextResponse(`OK: ${ingestionResult.processed}\n`, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }

    return new NextResponse("OK\n", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  } catch (err: any) {
    console.error("[ZKTeco ADMS Ingestion] Error:", err);
    return new NextResponse("ERROR\n", {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}

