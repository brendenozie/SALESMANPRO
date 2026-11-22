import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { ZKTecoAdmsAdapter } from "@/lib/access/adapters/zktecoAdmsAdapter";
import { processAccessEvents } from "@/lib/access/accessEventService";
import { enforceApiRouteAccess } from "@/lib/route-access/enforcement";

const zktecoAdapter = new ZKTecoAdmsAdapter();

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const sn = (searchParams.get("SN") || searchParams.get("sn") || "").trim();

  if (!sn) {
    return new NextResponse("MISSING_DEVICE_SN\n", {
      status: 400,
      headers: { "Content-Type": "text/plain" },
    });
  }

  // Verify registered biometric access device by serialNumber
  const device = await prisma.accessDevice.findUnique({
    where: { serialNumber: sn },
  });

  if (!device) {
    return new NextResponse("UNAUTHORIZED_DEVICE\n", {
      status: 401,
      headers: { "Content-Type": "text/plain" },
    });
  }

  const accessDenial = await enforceApiRouteAccess(req, {
    pathname: "/api/access/adms",
    method: "GET",
    user: {
      id: `device:${device.id}`,
      role: "STAFF",
      companyId: device.companyId,
      isActive: true,
      emailVerified: true,
    },
    authoritativeCompanyId: device.companyId,
  });
  if (accessDenial) {
    return accessDenial;
  }

  await prisma.accessDevice.update({
    where: { id: device.id },
    data: { lastHeartbeatAt: new Date(), isOnline: true },
  }).catch(() => null);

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
  const sn = (searchParams.get("SN") || searchParams.get("sn") || "").trim();
  const table = searchParams.get("table") || "ATTLOG";

  if (!sn) {
    return new NextResponse("MISSING_DEVICE_SN\n", {
      status: 400,
      headers: { "Content-Type": "text/plain" },
    });
  }

  try {
    const device = await prisma.accessDevice.findUnique({
      where: { serialNumber: sn },
      select: { id: true, companyId: true },
    });

    if (!device) {
      return new NextResponse("UNAUTHORIZED_DEVICE\n", {
        status: 401,
        headers: { "Content-Type": "text/plain" },
      });
    }

    const accessDenial = await enforceApiRouteAccess(req, {
      pathname: "/api/access/adms",
      method: "POST",
      user: {
        id: `device:${device.id}`,
        role: "STAFF",
        companyId: device.companyId,
        isActive: true,
        emailVerified: true,
      },
      authoritativeCompanyId: device.companyId,
    });
    if (accessDenial) {
      return accessDenial;
    }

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

