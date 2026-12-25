import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { rentPerMonth } from "@/lib/properties/units";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> | { slug: string } }
) {
  const _ip = (_req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { slug } = await context.params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: isObjectId ? { id: slug } : { slug },
      select: { id: true, name: true, currency: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, message: "Company not found" }, { status: 404 });
    }

    const ownerProfiles = await prisma.propertyOwner.findMany({
      take: 100,
      where: {
        companyId: company.id,
        userId: session.user.id,
      },
      include: {
        leases: {
          include: {
            deposits: true,
          },
          orderBy: { createdAt: "desc" },
        },
        expenses: {
          orderBy: { incurredAt: "desc" },
        },
      },
    });

    if (ownerProfiles.length === 0) {
      return NextResponse.json(
        {
          success: true,
          data: {
            isOwner: false,
            currency: company.currency || "KES",
            portfolios: [],
          },
        },
        { status: 200 }
      );
    }

    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const periodLabel = periodStart.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    const allRoomIds = Array.from(new Set(ownerProfiles.flatMap((o) => o.leases.map((l) => l.roomId))));
    const [rooms, monthFees] = allRoomIds.length
      ? await Promise.all([
          prisma.hostelRoom.findMany({
            where: { id: { in: allRoomIds } },
            select: { id: true, roomNumber: true, block: { select: { name: true } } },
          }),
          prisma.hostelFee.findMany({
            where: {
              companyId: company.id,
              roomId: { in: allRoomIds },
              dueDate: { gte: periodStart, lt: periodEnd },
            },
            select: { id: true, invoiceNumber: true, roomId: true, totalAmount: true, amountPaid: true, status: true, dueDate: true },
          }),
        ])
      : [[], []];
    const roomMap = new Map(rooms.map((r) => [r.id, r]));

    const portfolios = ownerProfiles.map((owner) => {
      const activeLeases = owner.leases.filter((l) => l.status === "ACTIVE" || l.status === "EXPIRING_SOON");
      const monthlyExpectedRent = activeLeases.reduce((sum, l) => sum + rentPerMonth(l), 0);
      const approvedExpensesList = owner.expenses.filter(
        (e) => (e.status === "APPROVED" || e.status === "PAID") && e.incurredAt >= periodStart && e.incurredAt < periodEnd
      );
      const approvedExpenses = owner.expenses
        .filter((e) => e.status === "APPROVED" || e.status === "PAID")
        .reduce((sum, e) => sum + e.amount, 0);
      const managementFee = (monthlyExpectedRent * (owner.managementFeePercent || 0)) / 100;

      const ownerRoomIds = new Set(owner.leases.map((l) => l.roomId));
      const ownerFees = monthFees.filter((f) => ownerRoomIds.has(f.roomId));
      const grossInvoiced = ownerFees.reduce((s, f) => s + (f.totalAmount || 0), 0);
      const grossCollected = ownerFees.reduce((s, f) => s + (f.amountPaid || 0), 0);
      const periodExpenses = approvedExpensesList.reduce((s, e) => s + (e.amount || 0), 0);
      const periodMgmtFee = Math.round(((grossCollected * (owner.managementFeePercent || 0)) / 100) * 100) / 100;
      const netPayoutDue = Math.round((grossCollected - periodMgmtFee - periodExpenses) * 100) / 100;

      return {
        ownerId: owner.id,
        name: owner.name,
        ownerType: owner.ownerType,
        payoutMethod: owner.payoutMethod,
        payoutAccount: owner.payoutAccount,
        managementFeePercent: owner.managementFeePercent,
        activeLeasesCount: activeLeases.length,
        totalLeasesCount: owner.leases.length,
        monthlyExpectedRent,
        approvedExpenses,
        managementFee,
        netProjectedIncome: monthlyExpectedRent - managementFee - periodExpenses,
        leases: owner.leases,
        expenses: owner.expenses,
        statement: {
          companyName: company.name,
          currency: company.currency || "KES",
          periodLabel,
          summary: {
            grossInvoiced,
            grossCollected,
            managementFeeAmount: periodMgmtFee,
            totalExpenses: periodExpenses,
            netPayoutDue,
          },
          rentLines: ownerFees.map((f) => {
            const rm = roomMap.get(f.roomId);
            return {
              id: f.id,
              invoiceNumber: f.invoiceNumber,
              unit: rm ? `${rm.block?.name || ""} · ${rm.roomNumber}` : f.roomId,
              invoiced: f.totalAmount,
              collected: f.amountPaid,
              status: f.status,
            };
          }),
          expenseLines: approvedExpensesList.map((e) => ({
            id: e.id,
            category: e.category,
            description: e.description,
            amount: e.amount,
          })),
        },
      };
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          isOwner: true,
          currency: company.currency || "KES",
          portfolios,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[OWNER_PORTFOLIO_GET]", error);
    return NextResponse.json({ success: false, message: "Failed to load owner portfolio" }, { status: 500 });
  }
}
