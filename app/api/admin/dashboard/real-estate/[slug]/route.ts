import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

export const GET = withApiHandler(
  async (_request, { params, user }) => {
    const rawCompanyIdentifier = params?.slug as string;

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(rawCompanyIdentifier);
    const companyRecord = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isObjectId ? [{ id: rawCompanyIdentifier }] : []),
          { slug: rawCompanyIdentifier },
        ],
      },
      select: { id: true },
    });

    if (!companyRecord) {
      return formatResponse(false, { message: "Company not found" }, "Not found", 404);
    }

    const scope = await resolveAuthorizedCompany(user, companyRecord.id);
    if (!scope.authorized || !scope.companyId) {
      return formatResponse(false, null, scope.error || "Forbidden", scope.status || 403);
    }

    const companyId = scope.companyId;
    const userId = user?.id;

      if (!userId) {
        return formatResponse(false, null, "User not identified in session", 401);
      }

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      const cacheKey = buildTenantCacheKey(companyId, "real-estate-dashboard", {});
      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const [
        totalProperties,
        activeListings,
        pendingSales,
        totalAgents,
        totalClients,
        newInquiriesToday,
        pendingShowings,
        revenueData,
        appointmentsToday,
        tasks,
        recentInquiries,
        recentListings,
        popularListings,
      ] = await prisma.$transaction([
        prisma.marketplaceListings.count({ where: { companyId } }),
        prisma.marketplaceListings.count({
          where: { companyId, status: "ACTIVE", isAvailable: true },
        }),
        prisma.offerContract.count({
          where: { companyId, status: { in: ["Pending", "Accepted"] } },
        }),
        prisma.salesAgent.count({ where: { companyId } }),
        prisma.client.count({ where: { companyId } }),
        prisma.inquiry.count({
          where: { companyId, receivedAt: { gte: todayStart, lte: todayEnd } },
        }),
        prisma.showing.count({
          where: { companyId, status: "Scheduled" },
        }),
        prisma.invoice.aggregate({
          _sum: { amount: true },
          where: { companyId, status: "PAID" },
        }),
        prisma.appointment.count({
          where: { companyId, date: { gte: todayStart, lte: todayEnd } },
        }),
        prisma.task.findMany({
          where: {
            assignedToId: userId,
            companyId,
            status: "PENDING",
            dueDate: { gte: todayStart, lte: todayEnd },
          },
          take: 3,
          orderBy: { dueTime: "asc" },
          select: { id: true, taskName: true, dueTime: true },
        }),
        prisma.inquiry.findMany({
          where: { companyId },
          take: 3,
          orderBy: { receivedAt: "desc" },
          select: { id: true, clientName: true, propertyName: true, receivedAt: true },
        }),
        prisma.marketplaceListings.findMany({
          where: { companyId },
          take: 3,
          orderBy: { createdAt: "desc" },
          select: { id: true, name: true, createdAt: true },
        }),
        prisma.marketplaceListings.findMany({
          where: { companyId },
          take: 5,
          orderBy: { views: "desc" },
          select: { id: true, name: true, views: true },
        }),
      ]);

    const recentActivities = [
        ...recentListings.map((l) => ({
          id: `lst_${l.id}`,
          type: "Property Listed",
          description: l.name,
          date: l.createdAt.toISOString(),
        })),
        ...recentInquiries.map((inq) => ({
          id: `inq_${inq.id}`,
          type: "Inquiry Received",
          description: `${inq.clientName}${inq.propertyName ? ` — ${inq.propertyName}` : ""}`,
          date: inq.receivedAt.toISOString(),
        })),
      ]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 6);

      const responseData = {
        totalProperties,
        activeListings,
        pendingSales,
        totalAgents,
        newInquiriesToday,
        pendingShowings,
        recentActivities,
        popularProperties: popularListings.map((p) => ({
          id: p.id,
          title: p.name,
          views: p.views || 0,
        })),
        metrics: {
          totalProperties,
          totalAgents,
          totalClients,
          revenueThisMonth: revenueData._sum.amount || 0,
          appointmentsToday,
      },
            tasks: tasks.map((task) => ({
              id: task.id,
              name: task.taskName,
              dueDate: "Today",
              dueTime: task.dueTime || "Any time",
            })),
    };

    try {
  await cacheSet(cacheKey, responseData, 60);
} catch (e) { }

return formatResponse(true, responseData, "Dashboard summary fetched", 200);
  },
{ requireAuth: true, requireRateLimit: true }
);
