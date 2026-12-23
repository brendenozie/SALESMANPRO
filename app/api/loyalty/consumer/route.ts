import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { verifyAuth } from "@/lib/verifyAuth";
import { requireStaffOf } from "@/lib/rbac/requireStaffOf";
import { isValidObjectId } from "@/lib/auth/tenantScope";

// GET /api/loyalty/consumer?companyId=...&consumerId=...
// Returns a consumer's loyalty balance, tier, and recent transactions
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  const companyId = req.nextUrl.searchParams.get("companyId");
  const consumerId = req.nextUrl.searchParams.get("consumerId");
  const phone = req.nextUrl.searchParams.get("phone");

  if (!companyId) return NextResponse.json({ error: "companyId required" }, { status: 400 });

  const auth = await verifyAuth(req);
  if (!auth.success || !auth.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const staff = await requireStaffOf(auth.user, companyId, ["customers.view", "marketing.view", "pos.access", "pos.create_sale"]);

  try {
    let consumer;
    if (consumerId && isValidObjectId(consumerId)) {
      consumer = await prisma.consumer.findUnique({ where: { id: consumerId }, include: { user: { select: { name: true, email: true, phone: true } } } });
    } else if (phone) {
      // Look up by user phone
      consumer = await prisma.consumer.findFirst({
        where: { companyId, user: { phone } },
        include: { user: { select: { name: true, email: true, phone: true } } },
      });
    }

    // Customers may see their own balance. Staff see people who deal with their store.
    const isSelf = consumer?.userId === auth.user.id;
    if (!isSelf && !staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status });
    const isOurs =
      consumer &&
      (consumer.companyId === companyId ||
        (await prisma.loyaltyTransaction.count({ where: { companyId, consumerId: consumer.id } })) > 0 ||
        (await prisma.customerOrder.count({ where: { companyId, consumerId: consumer.id } })) > 0);
    if (!consumer || (!isSelf && !isOurs)) return NextResponse.json({ error: "Consumer not found" }, { status: 404 });

    const transactions = await prisma.loyaltyTransaction.findMany({
      where: { companyId, consumerId: consumer.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    const program = await prisma.loyaltyProgram.findUnique({ where: { companyId } });

    return NextResponse.json({
      consumer: {
        id: consumer.id,
        name: consumer.user?.name,
        email: consumer.user?.email,
        phone: consumer.user?.phone,
        loyaltyPoints: consumer.loyaltyPoints ?? 0,
        loyaltyTier: consumer.loyaltyTier ?? "BRONZE",
      },
      transactions,
      program,
    });
  } catch (e: any) {
    return NextResponse.json({ error: "Failed to process loyalty request" }, { status: 500 });
  }
}
