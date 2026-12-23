import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

async function getOwnerStatement(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const ownerId = context.params?.id;
  if (!isValidObjectId(ownerId)) {
    return formatResponse(false, null, "Invalid owner ID", 400);
  }

  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month"); // YYYY-MM
  const now = new Date();
  let periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [y, m] = monthParam.split("-").map(Number);
    periodStart = new Date(y, m - 1, 1);
  }
  const periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 1);
  const periodLabel = periodStart.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const [owner, company] = await Promise.all([
    prisma.propertyOwner.findFirst({
      where: { id: ownerId, companyId },
      include: {
        leases: {
          where: { status: { in: ["ACTIVE", "EXPIRING_SOON", "RENEWED"] } },
          select: { id: true, leaseNumber: true, roomId: true, rentAmount: true, status: true, currency: true },
        },
      },
    }),
    prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, currency: true },
    }),
  ]);

  if (!owner) return formatResponse(false, null, "Property owner not found", 404);

  const roomIds = Array.from(new Set(owner.leases.map((l) => l.roomId)));

  const [rooms, fees, expenses] = await Promise.all([
    roomIds.length
      ? prisma.hostelRoom.findMany({
          where: { id: { in: roomIds } },
          select: { id: true, roomNumber: true, block: { select: { name: true } } },
        })
      : Promise.resolve([]),
    roomIds.length
      ? prisma.hostelFee.findMany({
          where: {
            companyId,
            roomId: { in: roomIds },
            dueDate: { gte: periodStart, lt: periodEnd },
          },
          select: {
            id: true,
            invoiceNumber: true,
            roomId: true,
            totalAmount: true,
            amountPaid: true,
            status: true,
            dueDate: true,
          },
        })
      : Promise.resolve([]),
    prisma.propertyExpense.findMany({
      where: {
        companyId,
        status: { in: ["APPROVED", "PAID"] },
        incurredAt: { gte: periodStart, lt: periodEnd },
        OR: [{ ownerId }, ...(roomIds.length ? [{ roomId: { in: roomIds } }] : [])],
      },
      orderBy: { incurredAt: "desc" },
    }),
  ]);

  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const grossInvoiced = fees.reduce((s, f) => s + (f.totalAmount || 0), 0);
  const grossCollected = fees.reduce((s, f) => s + (f.amountPaid || 0), 0);
  const managementFeePercent = owner.managementFeePercent || 0;
  const managementFeeAmount = Math.round(((grossCollected * managementFeePercent) / 100) * 100) / 100;
  const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const netPayoutDue = Math.round((grossCollected - managementFeeAmount - totalExpenses) * 100) / 100;

  return formatResponse(
    true,
    {
      companyName: company?.name || "Property Management",
      currency: company?.currency || "KES",
      period: `${periodStart.getFullYear()}-${String(periodStart.getMonth() + 1).padStart(2, "0")}`,
      periodLabel,
      generatedAt: now.toISOString(),
      owner: {
        id: owner.id,
        name: owner.name,
        email: owner.email,
        phone: owner.phone,
        ownerType: owner.ownerType,
        payoutMethod: owner.payoutMethod,
        payoutAccount: owner.payoutAccount,
        managementFeePercent,
        taxPin: owner.taxPin,
      },
      summary: {
        activeLeasesCount: owner.leases.length,
        grossInvoiced,
        grossCollected,
        managementFeeAmount,
        totalExpenses,
        netPayoutDue,
      },
      rentLines: fees.map((f) => {
        const rm = roomMap.get(f.roomId);
        return {
          id: f.id,
          invoiceNumber: f.invoiceNumber,
          unit: rm ? `${rm.block?.name || ""} · ${rm.roomNumber}` : f.roomId,
          invoiced: f.totalAmount,
          collected: f.amountPaid,
          status: f.status,
          dueDate: f.dueDate,
        };
      }),
      expenseLines: expenses.map((e) => ({
        id: e.id,
        category: e.category,
        description: e.description,
        amount: e.amount,
        vendorName: e.vendorName,
        incurredAt: e.incurredAt,
      })),
    },
    "Owner statement generated successfully",
    200
  );
}

export const GET = withApiHandler(getOwnerStatement, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.view", "property.manage"],
});
