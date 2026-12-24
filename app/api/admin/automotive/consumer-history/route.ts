import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

/**
 * GET /api/admin/automotive/consumer-history?userId=...&clientName=...&clientPhone=...
 * Returns a buyer's purchased vehicles, scheduled 90-day service reminders, and past ServiceJobCards.
 */
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "";
    const clientName = (searchParams.get("clientName") || "").trim();
    const clientPhone = (searchParams.get("clientPhone") || "").trim();

    const offerOr: any[] = [];
    if (isValidObjectId(userId)) offerOr.push({ clientId: userId });
    if (clientName) offerOr.push({ clientName: { equals: clientName, mode: "insensitive" } });

    const jobOr: any[] = [];
    if (clientName) jobOr.push({ customerName: { contains: clientName, mode: "insensitive" } });
    if (clientPhone) jobOr.push({ customerPhone: { contains: clientPhone } });

    const taskOr: any[] = [];
    if (clientName) taskOr.push({ taskName: { contains: clientName, mode: "insensitive" } });
    if (clientPhone) taskOr.push({ taskName: { contains: clientPhone } });

    const [offers, orders, jobCards, reminders] = await Promise.all([
      offerOr.length > 0
        ? prisma.offerContract
            .findMany({
              where: { companyId, status: { in: ["Accepted", "Closed"] }, OR: offerOr },
              orderBy: { offerDate: "desc" },
              take: 25,
              select: {
                id: true,
                propertyName: true,
                offerAmount: true,
                status: true,
                logbookStatus: true,
                offerDate: true,
                handoverCompletedAt: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      clientName
        ? prisma.customerOrder
            .findMany({
              where: {
                companyId,
                status: { in: ["COMPLETED", "SHIPPED"] },
                name: { contains: clientName, mode: "insensitive" },
              },
              orderBy: { createdAt: "desc" },
              take: 25,
              select: {
                id: true,
                totalFinalPrice: true,
                totalPrice: true,
                status: true,
                createdAt: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      jobOr.length > 0
        ? prisma.serviceJobCard
            .findMany({
              where: { companyId, OR: jobOr },
              orderBy: { createdAt: "desc" },
              take: 25,
              select: {
                id: true,
                jobNumber: true,
                vertical: true,
                stage: true,
                servicePayload: true,
                estimatedLaborCost: true,
                estimatedPartsCost: true,
                finalAmount: true,
                createdAt: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      taskOr.length > 0
        ? prisma.task
            .findMany({
              where: {
                companyId,
                AND: [{ OR: [{ kind: { startsWith: "SERVICE_REMINDER" } }, { taskName: { contains: "Service Checkup:" } }] }, { OR: taskOr }],
              },
              orderBy: { dueDate: "asc" },
              take: 25,
              select: {
                id: true,
                taskName: true,
                status: true,
                dueDate: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        purchasedVehicles: offers,
        orders,
        jobCards: jobCards.map(({ servicePayload, ...job }: any) => ({
          ...job,
          status: job.stage,
          assetLabel: servicePayload?.assetLabel || servicePayload?.vehicle || null,
          estimatedTotal: job.finalAmount ?? (job.estimatedLaborCost || 0) + (job.estimatedPartsCost || 0),
        })),
        serviceReminders: reminders,
      },
    });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view"] },
);
