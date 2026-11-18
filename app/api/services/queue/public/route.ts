import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const companyIdParam = searchParams.get("companyId");
    const slugParam = searchParams.get("slug");

    if (!companyIdParam && !slugParam) {
      return NextResponse.json(
        { success: false, error: "companyId or slug is required" },
        { status: 400 }
      );
    }

    const isObjectId = companyIdParam ? /^[0-9a-fA-F]{24}$/.test(companyIdParam) : false;
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId && companyIdParam ? [{ id: companyIdParam }] : []),
          ...(slugParam ? [{ slug: slugParam }] : []),
          ...(companyIdParam && !isObjectId ? [{ slug: companyIdParam }] : []),
        ],
      },
      select: { id: true, name: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });
    }

    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    // Strictly PII-safe projection: no customerName, customerPhone, or internal IDs
    const tickets = await (prisma as any).serviceQueueTicket.findMany({
      take: 500,
      where: {
        companyId: company.id,
        createdAt: { gte: startOfDay },
        status: { in: ["WAITING", "CALLED", "SERVING"] },
      },
      orderBy: { createdAt: "asc" },
      select: {
        ticketNumber: true,
        serviceName: true,
        status: true,
        estimatedWaitMinutes: true,
        calledAt: true,
      },
    });

    const nowServing = tickets.filter((t: any) => t.status === "CALLED" || t.status === "SERVING");
    const waiting = tickets.filter((t: any) => t.status === "WAITING");

    return NextResponse.json({
      success: true,
      storeName: company.name,
      companyId: company.id,
      nowServing,
      waiting,
      summary: {
        waitingCount: waiting.length,
        servingCount: nowServing.length,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load public queue" },
      { status: 500 }
    );
  }
}

