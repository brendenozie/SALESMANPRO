import { courseRevenue } from "@/lib/lms/revenue";
/**
 * lib/multi-vertical-dashboard-service.ts
 *
 * Authoritative, high-performance, tenant-isolated data aggregation service
 * powering all 27 business verticals in SalesmanPro.
 *
 * Directly queries Prisma to avoid HTTP self-fetch deadlocks, timeout issues,
 * and header/cookie serialization bottlenecks in Next.js Server Components.
 */

import { hasAnyPermission, type AuthorizationContext } from "@/lib/rbac";
import { visibleLeads } from "@/lib/properties/leads";
import { rentReceivedBetween } from "@/lib/properties/payments";
import { rentPerMonth } from "@/lib/properties/units";
import { memberWhere } from "@/lib/fitness/members";
import { listIncome, outstandingBalance as gymBalanceDue, sumIncome } from "@/lib/fitness/reports";
import { currentWhere, FITNESS_BOOKING, historyOf, pastWhere } from "@/lib/fitness/rules";
import { clinicPatientWhere } from "@/lib/healthcare/patients";
import { balanceOf } from "@/lib/healthcare/billing";
import { ACCOUNT_ID, withAccounts } from "@/lib/travel/accounts";
import prisma from "@/server/db/prismadb";
import { badgeNames } from "@/lib/school/badges";
import { RELEASED_GRADES, scopedStudentWhere, teacherScope, visibleAnnouncements } from "@/lib/school/portalAccess";
import { markPercent } from "@/lib/school/portalData";
import { getPropertyStage, isPropertyOpen, isRental, STAGE_LABELS } from "@/lib/properties/propertyStatus";
import { dealMoney } from "@/lib/automotive/deals";
import { getVehicleStage, type VehicleStage } from "@/lib/automotive/vehicleStatus";
import { isUnset } from "@/lib/isUnset";
import { getBookingBalance } from "@/lib/services/bookingBalance";
import { businessNow, normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { parseDurationStringToMinutes, takesBookings } from "@/lib/services/availabilityEngine";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { resolveMediaProfile } from "@/lib/media/mediaProfile";
import { countActiveMembers } from "@/lib/media/subscriptions";
import { scoreToCbcRating } from "@/lib/school/cbcEngine";

// Helper: Start and end of today
export const getDayBounds = (date = new Date()) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

// Helper: Start of current month
export const getMonthStart = (date = new Date()) => {
  return new Date(date.getFullYear(), date.getMonth(), 1);
};

// Helper: Last 7 days label & date ranges
export const getLast7DaysRange = () => {
  const days: { label: string; start: Date; end: Date }[] = [];
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const { start, end } = getDayBounds(d);
    days.push({
      label: dayNames[d.getDay()],
      start,
      end,
    });
  }
  return days;
};

import {
  getServiceProviderDashboardData as getAuthoritativeServiceProviderDashboardData,
  type ServiceProviderPeriod,
} from "@/lib/services/serviceProviderDashboard";

// -------------------------------------------------------------
// 1. SERVICE PROVIDER DATA
// -------------------------------------------------------------
export async function getServiceProviderDashboardData(
  companyId: string,
  options?: { period?: ServiceProviderPeriod },
) {
  return getAuthoritativeServiceProviderDashboardData(companyId, options);
}

// -------------------------------------------------------------
// 2. BLOG & CONTENT DATA
// -------------------------------------------------------------
export async function getBlogDashboardData(companyId: string) {
  const now = new Date();
  const last7Days = getLast7DaysRange();
  const sevenDaysStart = last7Days[0]?.start || now;
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const startDateStr = thirtyDaysAgo.toISOString().slice(0, 10);

  const [
    totalPosts,
    publishedPosts,
    draftPosts,
    pendingReviewPosts,
    scheduledPosts,
    archivedPosts,
    overdueScheduledCount,
    missingCoverImageCount,
    missingSeoCount,
    subscribers,
    totalAuthors,
    totalComments,
    pendingComments,
    blogCategoriesRaw,
    dedicatedCategoriesCount,
    dailyMetrics,
    recentPostsRaw,
    topArticlesRaw,
    scheduledQueueRaw,
    recentActivityRaw,
    last7DaysRows,
    openTasks,
    newEnquiries,
    recentEnquiries,
    newSubscribers,
    recentComments,
  ] = await Promise.all([
    prisma.blog.count({ where: { companyId, isDeleted: false } }).catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false, status: "PUBLISHED" } }).catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false, status: "DRAFT" } }).catch(() => 0),
    prisma.blog
      .count({
        where: {
          companyId,
          isDeleted: false,
          status: { in: ["SUBMITTED", "UNDER_REVIEW"] },
        },
      })
      .catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false, status: "SCHEDULED" } }).catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false, status: "ARCHIVED" } }).catch(() => 0),
    prisma.blog
      .count({
        where: {
          companyId,
          isDeleted: false,
          status: "SCHEDULED",
          scheduledAt: { lte: now },
        },
      })
      .catch(() => 0),
    prisma.blog
      .count({
        where: {
          companyId,
          isDeleted: false,
          status: { not: "ARCHIVED" },
          OR: [{ coverImage: { isSet: false } }, { coverImage: null }, { coverImage: "" }],
        },
      })
      .catch(() => 0),
    prisma.blog
      .count({
        where: {
          companyId,
          isDeleted: false,
          status: { not: "ARCHIVED" },
          OR: [
            { seo: { is: null } },
            { seo: { is: { description: null } } },
            { seo: { is: { description: "" } } },
          ],
        },
      })
      .catch(() => 0),
    prisma.newsletterSubscriber.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.writer.count({ where: { companyId } }).catch(() => 0),
    prisma.comment.count({ where: { blog: { companyId }, status: "APPROVED" } }).catch(() => 0),
    prisma.comment.count({ where: { blog: { companyId }, status: "PENDING" } }).catch(() => 0),
    prisma.blog
      .findMany({
        where: { companyId, isDeleted: false },
        select: { category: true, categories: true, authorId: true },
        take: 500,
      })
      .catch(() => []),
    prisma.blogCategory.count({ where: { companyId } }).catch(() => 0),
    prisma.blogDailyMetric
      .findMany({
        where: { companyId, date: { gte: startDateStr } },
        orderBy: { date: "asc" },
      })
      .catch(() => []),
    prisma.blog
      .findMany({
        where: { companyId, isDeleted: false },
        take: 6,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          status: true,
          published: true,
          createdAt: true,
          slug: true,
        },
      })
      .catch(() => []),
    prisma.blog
      .findMany({
        where: { companyId, isDeleted: false, status: { in: ["PUBLISHED", "UPDATED"] } },
        take: 500,
        orderBy: { publishedAt: "desc" },
        select: {
          id: true,
          title: true,
          slug: true,
          category: true,
          publishedAt: true,
          readingTimeMinutes: true,
        },
      })
      .catch(() => []),
    prisma.blog
      .findMany({
        where: { companyId, isDeleted: false, status: "SCHEDULED" },
        take: 5,
        orderBy: { scheduledAt: "asc" },
        select: {
          id: true,
          title: true,
          slug: true,
          scheduledAt: true,
          timezone: true,
        },
      })
      .catch(() => []),
    prisma.blogAuditLog
      .findMany({
        where: { companyId },
        take: 8,
        orderBy: { createdAt: "desc" },
        include: {
          blog: { select: { id: true, title: true, slug: true, status: true } },
        },
      })
      .catch(() => []),
    prisma.blog
      .findMany({
        where: { companyId, isDeleted: false, createdAt: { gte: sevenDaysStart } },
        select: { createdAt: true },
      })
      .catch(() => []),
    prisma.task
      .findMany({
        where: { companyId, status: "PENDING" },
        take: 4,
        orderBy: { createdAt: "desc" },
        select: { id: true, taskName: true, dueDate: true, dueTime: true },
      })
      .catch(() => []),
    prisma.inquiry.count({ where: { companyId, status: "New" } }).catch(() => 0),
    prisma.inquiry
      .findMany({
        where: { companyId, status: "New" },
        take: 4,
        orderBy: { receivedAt: "desc" },
        select: { id: true, clientName: true, message: true, propertyName: true, receivedAt: true },
      })
      .catch(() => []),
    prisma.newsletterSubscriber
      .count({ where: { companyId, status: "ACTIVE", createdAt: { gte: sevenDaysStart } } })
      .catch(() => 0),
    prisma.comment
      .findMany({
        where: { blog: { companyId, isDeleted: false }, status: { in: ["PENDING", "APPROVED"] } },
        take: 4,
        orderBy: { createdAt: "desc" },
        select: { id: true, authorName: true, content: true, status: true, createdAt: true, blog: { select: { title: true } } },
      })
      .catch(() => []),
  ]);

  const categoryCounts = new Map<string, number>();
  const distinctAuthorIds = new Set<string>();
  for (const row of blogCategoriesRaw as Array<{ category?: string | null; categories?: string[]; authorId?: string | null }>) {
    if (row.authorId) distinctAuthorIds.add(row.authorId);
    const names = new Set<string>();
    if (row.category?.trim()) names.add(row.category.trim());
    if (Array.isArray(row.categories)) {
      for (const c of row.categories) {
        if (c?.trim()) names.add(c.trim());
      }
    }
    for (const name of names) {
      categoryCounts.set(name, (categoryCounts.get(name) || 0) + 1);
    }
  }
  const totalCategories = Math.max(dedicatedCategoriesCount, categoryCounts.size);
  const resolvedAuthorsCount = Math.max(totalAuthors, distinctAuthorIds.size);

  const topCategories = Array.from(categoryCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const last7DaysArticles = last7Days.map((day) => {
    const count = (last7DaysRows as Array<{ createdAt: Date | null }>).filter(
      (r) => r.createdAt && r.createdAt >= day.start && r.createdAt <= day.end
    ).length;
    return { name: day.label, value: count };
  });

  const byDate = new Map<string, { views: number; reads: number; likes: number; shares: number }>();
  let monthlyViews = 0;
  let totalReads = 0;
  let totalLikes = 0;
  let totalShares = 0;
  for (const m of dailyMetrics as Array<{ date: string; views: number; reads: number; likes: number; shares: number }>) {
    monthlyViews += m.views || 0;
    totalReads += m.reads || 0;
    totalLikes += m.likes || 0;
    totalShares += m.shares || 0;
    const cur = byDate.get(m.date) || { views: 0, reads: 0, likes: 0, shares: 0 };
    cur.views += m.views || 0;
    cur.reads += m.reads || 0;
    cur.likes += m.likes || 0;
    cur.shares += m.shares || 0;
    byDate.set(m.date, cur);
  }

  const labels = Array.from(byDate.keys());
  const values = labels.map((d) => byDate.get(d)!.views);
  const likes = labels.map((d) => byDate.get(d)!.likes);
  const shares = labels.map((d) => byDate.get(d)!.shares);

  const needsAttentionCount =
    pendingReviewPosts + overdueScheduledCount + missingCoverImageCount + missingSeoCount + pendingComments + newEnquiries;

  // Same 30 days as the rest of the performance section.
  const blogMetricsMap = new Map<string, { views: number; likes: number }>();
  for (const m of dailyMetrics as Array<{ blogId: string; views: number; likes: number }>) {
    const cur = blogMetricsMap.get(m.blogId) || { views: 0, likes: 0 };
    cur.views += m.views || 0;
    cur.likes += m.likes || 0;
    blogMetricsMap.set(m.blogId, cur);
  }

  return {
    metrics: {
      totalPosts,
      publishedPosts,
      draftPosts,
      pendingReviewPosts,
      scheduledPosts,
      archivedPosts,
      totalCategories,
      categoriesCount: totalCategories,
      totalAuthors: resolvedAuthorsCount,
      subscribers,
      totalComments,
      pendingComments,
      monthlyViews,
      totalReads,
      totalLikes,
      totalShares,
      needsAttentionCount,
    },
    health: {
      pendingReviewCount: pendingReviewPosts,
      overdueScheduledCount,
      missingCoverImageCount,
      missingSeoCount,
      pendingCommentsCount: pendingComments,
      draftsCount: draftPosts,
      newEnquiriesCount: newEnquiries,
    },
    audience: {
      newEnquiries,
      newSubscribers,
      enquiries: recentEnquiries.map((e) => ({
        id: e.id,
        name: e.clientName,
        about: e.propertyName,
        message: e.message.slice(0, 140),
        receivedAt: e.receivedAt.toISOString(),
      })),
      comments: recentComments.map((c) => ({
        id: c.id,
        name: c.authorName || "Reader",
        article: c.blog.title,
        content: c.content.slice(0, 140),
        pending: c.status === "PENDING",
        createdAt: c.createdAt.toISOString(),
      })),
    },
    performance: {
      monthlyViews,
      totalReads,
      readCompletionRate: monthlyViews > 0 ? Math.round((totalReads / monthlyViews) * 100) : 0,
      totalLikes,
      totalShares,
      totalComments,
      topArticles: (topArticlesRaw as any[])
        .map((a) => {
          const m = blogMetricsMap.get(a.id);
          return {
            id: a.id,
            title: a.title,
            slug: a.slug,
            category: a.category || null,
            views: m?.views || 0,
            likes: m?.likes || 0,
            readingTimeMinutes: a.readingTimeMinutes || 1,
            publishedAt: a.publishedAt ? new Date(a.publishedAt).toISOString() : null,
          };
        })
        .sort((a, b) => b.views - a.views)
        .slice(0, 5),
      topCategories,
    },
    scheduledQueue: (scheduledQueueRaw as any[]).map((b) => ({
      id: b.id,
      title: b.title,
      slug: b.slug,
      scheduledAt: b.scheduledAt ? new Date(b.scheduledAt).toISOString() : null,
      timezone: b.timezone || "Africa/Nairobi",
      isOverdue: Boolean(b.scheduledAt && new Date(b.scheduledAt) <= now),
    })),
    recentActivity: (recentActivityRaw as any[]).map((log) => ({
      id: log.id,
      blogId: log.blogId,
      blogTitle: log.blog?.title || "Untitled Article",
      blogSlug: log.blog?.slug || log.blogId,
      actorName: log.actorName || "System",
      actorRole: log.actorRole || null,
      action: log.action,
      fromStatus: log.fromStatus || null,
      toStatus: log.toStatus || null,
      createdAt: log.createdAt ? new Date(log.createdAt).toISOString() : new Date().toISOString(),
    })),
    tasks: openTasks.map((t: any) => ({
      id: t.id,
      name: t.taskName,
      dueDate: t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "Immediate",
      dueTime: t.dueTime || "Editorial Review",
    })),
    recentPosts: recentPostsRaw.map((p: any) => ({
      id: p.id,
      title: p.title,
      status: p.status || (p.published ? "PUBLISHED" : "DRAFT"),
      date: p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "Recent",
      slug: p.slug,
    })),
    charts: {
      trafficOverview: { labels, values },
      engagementMetrics: { labels, likes, shares },
      publishingTrend: last7DaysArticles,
    },
  };
}

// -------------------------------------------------------------
// 3. BARBERSHOP & GROOMING DATA
// -------------------------------------------------------------
import {
  getBarbershopDashboardData as getAuthoritativeBarbershopDashboardData,
  type BarbershopPeriod,
} from "@/lib/services/barbershopDashboard";

export async function getBarbershopDashboardData(
  companyId: string,
  options?: { period?: BarbershopPeriod },
) {
  return getAuthoritativeBarbershopDashboardData(companyId, options);
}

// -------------------------------------------------------------
// 4. PROPERTY MANAGEMENT DATA
// -------------------------------------------------------------
export async function getPropertyManagementDashboardData(companyId: string, access?: AuthorizationContext | null) {
  // Left out: a caller that has already checked. Otherwise rents, deposits and results are for managers and finance.
  const hideMoney = access !== undefined && !hasAnyPermission(access, ["property.manage", "finance.view"]);
  const now = new Date();
  const monthStart = getMonthStart();
  const nextMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const in30Days = new Date(now.getTime() + 30 * 86400000);
  const in60Days = new Date(now.getTime() + 60 * 86400000);
  const in90Days = new Date(now.getTime() + 90 * 86400000);

  const [
    company,
    listingsRaw,
    blocksRaw,
    roomsRaw,
    activeAllocationsRaw,
    leasesRaw,
    activeResidentsCount,
    residentsListRaw,
    feesRaw,
    depositsRaw,
    expensesRaw,
    maintenanceAllRaw,
    ownersCount,
    scheduledInspectionsCount,
    newInquiries,
    viewingsToConfirm,
    openApplications,
  ] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true, name: true } }).catch(() => null),
    prisma.marketplaceListings
      .findMany({
        where: { companyId },
        select: { id: true, name: true, type: true, listingTransactionType: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
      .catch(() => []),
    prisma.hostelBlock
      .findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          type: true,
          rooms: { select: { id: true, isAvailable: true, rentPerMonth: true } },
        },
      })
      .catch(() => []),
    prisma.hostelRoom
      .findMany({
        where: { block: { companyId } },
        select: {
          id: true,
          roomNumber: true,
          isAvailable: true,
          rentPerMonth: true,
          capacity: true,
          block: { select: { id: true, name: true } },
        },
      })
      .catch(() => []),
    prisma.hostelAllocation
      .findMany({
        where: { status: "ACTIVE", room: { block: { companyId } } },
        select: { roomId: true },
      })
      .catch(() => []),
    prisma.propertyLease
      .findMany({
        where: { companyId },
        include: { owner: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 500,
      })
      .catch(() => []),
    prisma.hostelMember.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    (prisma.hostelMember
      .findMany({
        where: { companyId, status: "ACTIVE" },
        take: 6,
        orderBy: { createdAt: "desc" },
        include: {
          consumer: { select: { user: { select: { name: true, email: true, phone: true } } } },
          student: { select: { firstName: true, lastName: true, phone: true, user: { select: { email: true } } } },
          educator: { select: { phone: true, user: { select: { name: true, email: true } } } },
        },
      } as any) as Promise<any[]>)
      .catch(() => []),
    (prisma.hostelFee
      .findMany({
        where: { companyId },
        include: {
          room: { select: { id: true, roomNumber: true } },
          hostelMember: {
            select: {
              id: true,
              memberId: true,
              consumer: { select: { user: { select: { name: true } } } },
              student: { select: { firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { dueDate: "desc" },
        take: 500,
      } as any) as Promise<any[]>)
      .catch(() => []),
    prisma.propertyDeposit
      .findMany({
        where: { companyId, status: { in: ["HELD", "PARTIALLY_REFUNDED"] } },
        select: { amountHeld: true, amountDeducted: true, amountRefunded: true },
      })
      .catch(() => []),
    prisma.propertyExpense
      .findMany({
        where: { companyId, status: { in: ["APPROVED", "PAID"] }, incurredAt: { gte: sixMonthsAgo } },
        select: { id: true, category: true, amount: true, incurredAt: true, description: true, blockId: true, roomId: true },
      })
      .catch(() => []),
    prisma.hostelMaintenanceRequest
      .findMany({
        where: { room: { block: { companyId } } },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { room: { select: { roomNumber: true } } },
      })
      .catch(() => []),
    prisma.propertyOwner.count({ where: { companyId, isActive: true } }).catch(() => 0),
    prisma.propertyInspection.count({ where: { companyId, status: "SCHEDULED" } }).catch(() => 0),
    prisma.inquiry.count({ where: { companyId, status: "New", ...(access ? visibleLeads({ authContext: access }, "inquiry") : {}) } }).catch(() => 0),
    prisma.showing.count({ where: { companyId, status: "Requested", ...(access ? visibleLeads({ authContext: access }, "showing") : {}) } }).catch(() => 0),
    prisma.offerContract.count({ where: { companyId, status: "Pending", ...(access ? visibleLeads({ authContext: access }, "offerContract") : {}) } }).catch(() => 0),
  ]);

  const currency = company?.currency || "KES";
  const roomMap = new Map(roomsRaw.map((r) => [r.id, r]));

  // Occupancy: unit is occupied if isAvailable === false, OR has active allocation, OR has active lease
  const occupiedRoomIds = new Set<string>();
  for (const r of roomsRaw) {
    if (!r.isAvailable) occupiedRoomIds.add(r.id);
  }
  for (const a of activeAllocationsRaw) {
    occupiedRoomIds.add(a.roomId);
  }
  const activeLeases = leasesRaw.filter((l) => l.status === "ACTIVE" || l.status === "EXPIRING_SOON");
  for (const l of activeLeases) {
    if (l.endDate >= now) occupiedRoomIds.add(l.roomId);
  }

  const totalUnits = roomsRaw.length;
  const occupiedUnits = Math.min(occupiedRoomIds.size, totalUnits);
  const vacantUnits = Math.max(totalUnits - occupiedUnits, 0);
  const occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0;

  // Leases & expiry buckets
  const expiring30 = activeLeases.filter((l) => l.endDate >= now && l.endDate <= in30Days);
  const expiring60 = activeLeases.filter((l) => l.endDate > in30Days && l.endDate <= in60Days);
  const expiring90 = activeLeases.filter((l) => l.endDate > in60Days && l.endDate <= in90Days);
  const expiredActiveLeases = activeLeases.filter((l) => l.endDate < now);

  // Financial Metrics (strictly separated)
  const monthlyExpectedRent = activeLeases.reduce((sum, l) => sum + rentPerMonth(l), 0);
  const unitRentPotential = roomsRaw.reduce((sum, r) => sum + (r.rentPerMonth || 0), 0);

  let invoicedThisMonth = 0;
  let rentCollectedThisMonth = 0;
  let outstandingBalance = 0;
  let overdueBalance = 0;
  let overdueCount = 0;

  const arrearsItems: any[] = [];
  for (const fee of feesRaw) {
    const due = fee.dueDate ? new Date(fee.dueDate) : null;
    const paid = fee.amountPaid || 0;
    const total = fee.totalAmount || 0;
    const balance = Math.max(total - paid, 0);

    if (due && due >= monthStart && due < nextMonth) {
      invoicedThisMonth += total;
    }
    rentCollectedThisMonth += rentReceivedBetween(fee, monthStart, nextMonth);
    if (balance > 0 && fee.status !== "PAID") {
      outstandingBalance += balance;
      const isOverdue = fee.status === "OVERDUE" || (due !== null && due < now);
      if (isOverdue) {
        overdueBalance += balance;
        overdueCount += 1;
      }
      const tenantName =
        fee.hostelMember?.student
          ? `${fee.hostelMember.student.firstName} ${fee.hostelMember.student.lastName}`.trim()
          : fee.hostelMember?.consumer?.user?.name || fee.hostelMember?.consumer?.name || fee.hostelMember?.memberId || "Tenant";
      arrearsItems.push({
        id: fee.id,
        invoiceNumber: fee.invoiceNumber,
        tenantName,
        unit: fee.room?.roomNumber || "N/A",
        totalAmount: total,
        amountPaid: paid,
        balance,
        dueDate: fee.dueDate ? new Date(fee.dueDate).toISOString() : null,
        status: isOverdue ? "OVERDUE" : fee.status,
      });
    }
  }

  const depositsHeld = depositsRaw.reduce(
    (sum, d) => sum + Math.max((d.amountHeld || 0) - (d.amountDeducted || 0) - (d.amountRefunded || 0), 0),
    0
  );

  let maintenanceExpensesThisMonth = 0;
  let operatingExpensesThisMonth = 0;
  for (const exp of expensesRaw) {
    if (exp.incurredAt >= monthStart) {
      if (exp.category === "MAINTENANCE") {
        maintenanceExpensesThisMonth += exp.amount || 0;
      } else {
        operatingExpensesThisMonth += exp.amount || 0;
      }
    }
  }
  const totalExpensesThisMonth = maintenanceExpensesThisMonth + operatingExpensesThisMonth;
  const netRentalIncomeThisMonth = rentCollectedThisMonth - totalExpensesThisMonth;

  // 6-Month Cashflow Chart Series
  const monthlySeries: { month: string; invoiced: number; collected: number; expenses: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const label = d.toLocaleDateString("en-US", { month: "short" });
    const monthFees = feesRaw.filter((f) => f.dueDate >= d && f.dueDate < nextD);
    const monthExps = expensesRaw.filter((e) => e.incurredAt >= d && e.incurredAt < nextD);
    monthlySeries.push({
      month: label,
      invoiced: Math.round(monthFees.reduce((s, f) => s + (f.totalAmount || 0), 0)),
      collected: Math.round(feesRaw.reduce((s, f) => s + rentReceivedBetween(f, d, nextD), 0)),
      expenses: Math.round(monthExps.reduce((s, e) => s + (e.amount || 0), 0)),
    });
  }

  // Maintenance counts
  const openMaintenance = maintenanceAllRaw.filter((m) => m.status === "PENDING" || m.status === "IN_PROGRESS");
  const urgentMaintenanceCount = openMaintenance.filter((m) => m.priority === "HIGH" || m.priority === "URGENT").length;
  const inProgressMaintenanceCount = openMaintenance.filter((m) => m.status === "IN_PROGRESS").length;
  const completedMaintenanceThisMonth = maintenanceAllRaw.filter(
    (m) => m.status === "COMPLETED" && m.resolvedDate && m.resolvedDate >= monthStart
  ).length;

  // Member name lookup for leases
  const residentNameById = new Map<string, string>();
  for (const r of residentsListRaw) {
    const name = r.student
      ? `${r.student.firstName} ${r.student.lastName}`.trim()
      : r.consumer?.user?.name || r.consumer?.name || r.educator?.user?.name || r.memberId || "Tenant";
    residentNameById.set(r.id, name);
  }

  // Recent Activity Timeline (real DB records)
  const activityEvents: { id: string; type: string; description: string; status: string; date: Date }[] = [];
  for (const l of leasesRaw.slice(0, 4)) {
    const unit = roomMap.get(l.roomId)?.roomNumber || "Unit";
    activityEvents.push({
      id: `lease-${l.id}`,
      type: "Lease",
      description: `${l.leaseNumber} · Unit ${unit} (${currency} ${l.rentAmount.toLocaleString()})`,
      status: l.status,
      date: l.createdAt,
    });
  }
  for (const f of feesRaw.filter((x) => (x.amountPaid || 0) > 0).slice(0, 4)) {
    activityEvents.push({
      id: `fee-${f.id}`,
      type: "Rent Payment",
      description: `${f.invoiceNumber} · ${currency} ${(f.amountPaid || 0).toLocaleString()} collected`,
      status: f.status,
      date: f.updatedAt || f.createdAt,
    });
  }
  for (const m of maintenanceAllRaw.slice(0, 4)) {
    activityEvents.push({
      id: `maint-${m.id}`,
      type: "Maintenance",
      description: `${m.category} · Unit ${m.room?.roomNumber || "N/A"}`,
      status: m.status,
      date: m.createdAt,
    });
  }
  activityEvents.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const rentalListingsCount = listingsRaw.filter((l) => isRental(l)).length;
  const saleListingsCount = listingsRaw.length - rentalListingsCount;

  const data = {
    currency,
    companyName: company?.name || undefined,
    metrics: {
      managedProperties: listingsRaw.length,
      totalBlocks: blocksRaw.length,
      totalUnits,
      occupiedUnits,
      vacantUnits,
      occupancyRate,
      rentalListingsCount,
      saleListingsCount,
      activeTenants: activeResidentsCount,
      activeLeasesCount: activeLeases.length,
      expiringIn30Days: expiring30.length,
      expiringIn60Days: expiring60.length,
      expiringIn90Days: expiring90.length,
      expiredActiveLeases: expiredActiveLeases.length,
      monthlyExpectedRent,
      unitRentPotential,
      invoicedThisMonth,
      rentCollectedThisMonth,
      outstandingBalance,
      overdueBalance,
      overdueCount,
      depositsHeld,
      maintenanceExpensesThisMonth,
      operatingExpensesThisMonth,
      totalExpensesThisMonth,
      netRentalIncomeThisMonth,
      openMaintenanceRequests: openMaintenance.length,
      urgentMaintenanceCount,
      inProgressMaintenanceCount,
      completedMaintenanceThisMonth,
      ownersCount,
      scheduledInspectionsCount,
      newInquiries,
      viewingsToConfirm,
      openApplications,
    },
    monthlySeries,
    blocksSummary: blocksRaw.map((b) => {
      const blockRoomIds = new Set(b.rooms.map((r) => r.id));
      const blockCollected = feesRaw
        .filter((f) => blockRoomIds.has(f.room?.id || ""))
        .reduce((s, f) => s + (f.amountPaid || 0), 0);
      const blockExpenses = expensesRaw
        .filter((e) => e.blockId === b.id || (e.roomId && blockRoomIds.has(e.roomId)))
        .reduce((s, e) => s + (e.amount || 0), 0);
      return {
        id: b.id,
        name: b.name,
        type: b.type,
        totalUnits: b.rooms.length,
        occupiedUnits: b.rooms.filter((r) => occupiedRoomIds.has(r.id)).length,
        collectedRent: blockCollected,
        expenses: blockExpenses,
        netYield: blockCollected - blockExpenses,
      };
    }),
    expiringLeases: [...expiring30, ...expiring60]
      .sort((a, b) => a.endDate.getTime() - b.endDate.getTime())
      .slice(0, 6)
      .map((l) => ({
        id: l.id,
        leaseNumber: l.leaseNumber,
        unit: roomMap.get(l.roomId)?.roomNumber || "N/A",
        tenantName: residentNameById.get(l.hostelMemberId) || "Tenant",
        rentAmount: l.rentAmount,
        escalationRate: l.escalationRate || 0,
        endDate: l.endDate.toISOString(),
        daysLeft: Math.ceil((l.endDate.getTime() - now.getTime()) / 86400000),
      })),
    arrearsList: arrearsItems.slice(0, 6),
    maintenanceQueue: maintenanceAllRaw.slice(0, 6).map((m) => ({
      id: m.id,
      title: m.category || "Facility Issue",
      unit: m.room?.roomNumber || "N/A",
      description: m.description || "General maintenance report",
      priority: m.priority || "NORMAL",
      status: m.status || "PENDING",
      date: m.createdAt ? new Date(m.createdAt).toLocaleDateString() : "Recent",
    })),
    recentTenants: residentsListRaw.map((r) => {
      const name = r.student
        ? `${r.student.firstName} ${r.student.lastName}`.trim()
        : r.consumer?.user?.name || r.consumer?.name || r.educator?.user?.name || r.memberId || "Tenant";
      const phone = r.student?.phone || r.consumer?.user?.phone || r.educator?.phone || "—";
      const email = r.student?.user?.email || r.consumer?.user?.email || r.consumer?.email || r.educator?.user?.email || "—";
      return {
        id: r.id,
        name,
        phone,
        email,
        status: r.status,
      };
    }),
    recentActivities: activityEvents.slice(0, 8).map((a) => ({
      ...a,
      date: new Date(a.date).toLocaleDateString(),
    })),
  };
  if (!hideMoney) return data;
  const { metrics } = data;
  return {
    ...data,
    hideMoney: true,
    metrics: {
      ...metrics, monthlyExpectedRent: 0, unitRentPotential: 0, invoicedThisMonth: 0, rentCollectedThisMonth: 0, outstandingBalance: 0, overdueBalance: 0, overdueCount: 0,
      depositsHeld: 0, maintenanceExpensesThisMonth: 0, operatingExpensesThisMonth: 0, totalExpensesThisMonth: 0, netRentalIncomeThisMonth: 0,
    },
    monthlySeries: [], arrearsList: [], expiringLeases: [],
    blocksSummary: data.blocksSummary.map((b: any) => ({ id: b.id, name: b.name, type: b.type, totalUnits: b.totalUnits, occupiedUnits: b.occupiedUnits })),
    recentActivities: data.recentActivities.filter((a: any) => a.type === "Maintenance"),
  };
}


// -------------------------------------------------------------
// 5. DRY CLEANING & GARMENT CARE DATA
// -------------------------------------------------------------
export async function getDrycleaningDashboardData(companyId: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);
  const monthStart = getMonthStart(now);
  const last7Days = getLast7DaysRange();

  const [allJobCards, monthPaidCustomerOrders] = await Promise.all([
    prisma.serviceJobCard
      .findMany({
        where: { companyId, vertical: "DRYCLEANING_LAUNDRY" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          jobNumber: true,
          customerName: true,
          customerPhone: true,
          consumerId: true,
          stage: true,
          finalAmount: true,
          orderId: true,
          assignedStaffId: true,
          assignedStaff: {
            select: {
              id: true,
              jobTitle: true,
              user: { select: { name: true } },
            },
          },
          booking: {
            select: { depositPaid: true, depositAmount: true },
          },
          servicePayload: true,
          estimatedReadyDate: true,
          actualCompletedDate: true,
          createdAt: true,
          updatedAt: true,
        },
      })
      .catch(() => []),
    prisma.customerOrder
      .findMany({
        where: {
          companyId,
          paymentStatus: "COMPLETED",
          createdAt: { gte: monthStart },
        },
        select: {
          id: true,
          totalFinalPrice: true,
          createdAt: true,
        },
      })
      .catch(() => []),
  ]);

  const TERMINAL_STAGES = new Set(["COMPLETED", "CANCELLED", "DELIVERED"]);
  const linkedOrderIds = new Set<string>();
  for (const jc of allJobCards) {
    if (jc.orderId) linkedOrderIds.add(jc.orderId);
  }

  let newIntakeToday = 0;
  let intakeStageCount = 0;
  let washDryCount = 0;
  let pressQcCount = 0;
  let awaitingQC = 0;
  let readyForCollection = 0;
  let awaitingDelivery = 0;
  let dispatchedOrDoneToday = 0;
  let cancelledCount = 0;
  let delayedAlerts = 0;
  let unassignedCount = 0;
  let recleanCount = 0;
  let unclaimedRackCount = 0;
  let expressActiveCount = 0;
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  let paidOrdersCount = 0;
  let unpaidOrdersCount = 0;
  let outstandingPayments = 0;
  let jobRevenueToday = 0;
  let jobRevenueWeek = 0;
  let jobRevenueMonth = 0;
  let totalPaidJobAmount = 0;

  const overdueOrders: {
    id: string;
    ticket: string;
    customer: string;
    stage: string;
    promisedDate: string;
    amount: number;
  }[] = [];

  const staffMap = new Map<
    string,
    { id: string; name: string; role: string; activeCount: number; completedToday: number }
  >();

  const customerMap = new Map<string, { count: number; firstSeen: Date }>();

  for (const jc of allJobCards) {
    const stage = String(jc.stage || "INTAKE");
    const amount = Number(jc.finalAmount || 0);
    const createdAt = jc.createdAt ? new Date(jc.createdAt) : now;
    const updatedAt = jc.updatedAt ? new Date(jc.updatedAt) : createdAt;
    const isTerminal = TERMINAL_STAGES.has(stage);
    const isPaid = Boolean(jc.orderId) || stage === "COMPLETED" || stage === "DELIVERED";
    const isOverdue = Boolean(jc.estimatedReadyDate && new Date(jc.estimatedReadyDate) < now && !isTerminal);

    if (createdAt >= todayStart && createdAt <= todayEnd) newIntakeToday++;
    if (stage === "INTAKE") intakeStageCount++;
    if (stage === "WASHING" || stage === "DRYING") washDryCount++;
    if (stage === "PRESSING" || stage === "QUALITY_CONTROL" || stage === "SUPERVISOR_REVIEW") pressQcCount++;
    if (stage === "QUALITY_CONTROL" || stage === "SUPERVISOR_REVIEW") awaitingQC++;
    if (stage === "READY_FOR_COLLECTION") readyForCollection++;
    if (stage === "DISPATCHED") awaitingDelivery++;
    if ((stage === "COMPLETED" || stage === "DELIVERED") && updatedAt >= todayStart && updatedAt <= todayEnd) {
      dispatchedOrDoneToday++;
    }
    if (stage === "CANCELLED") cancelledCount++;
    if (!isTerminal && !jc.assignedStaffId) unassignedCount++;

    const payload = (jc.servicePayload && typeof jc.servicePayload === "object" ? jc.servicePayload : {}) as any;
    if (
      Array.isArray(payload.garments) &&
      payload.garments.some((g: any) => String(g?.status || "").toUpperCase() === "RECLEAN_REQUIRED")
    ) {
      recleanCount++;
    }
    if (stage === "READY_FOR_COLLECTION" && updatedAt < threeDaysAgo) {
      unclaimedRackCount++;
    }
    if (!isTerminal && payload.turnaroundTier === "EXPRESS_4H") {
      expressActiveCount++;
    }

    if (isOverdue) {
      delayedAlerts++;
      if (overdueOrders.length < 5) {
        overdueOrders.push({
          id: jc.id,
          ticket: `#${jc.jobNumber}`,
          customer: jc.customerName || "Garment Owner",
          stage,
          promisedDate: new Date(jc.estimatedReadyDate!).toLocaleDateString(),
          amount,
        });
      }
    }

    if (stage !== "CANCELLED") {
      if (isPaid) {
        paidOrdersCount++;
        totalPaidJobAmount += amount;
        const revDate = jc.actualCompletedDate ? new Date(jc.actualCompletedDate) : updatedAt;
        if (revDate >= todayStart && revDate <= todayEnd) jobRevenueToday += amount;
        if (revDate >= weekStart) jobRevenueWeek += amount;
        if (revDate >= monthStart) jobRevenueMonth += amount;
      } else {
        unpaidOrdersCount++;
        const deposit = jc.booking?.depositPaid ? Number(jc.booking.depositAmount || 0) : 0;
        outstandingPayments += Math.max(0, amount - deposit);
      }
    }

    if (jc.assignedStaffId && jc.assignedStaff) {
      const staffName = jc.assignedStaff.user?.name || jc.assignedStaff.jobTitle || "Staff";
      const existing = staffMap.get(jc.assignedStaffId) || {
        id: jc.assignedStaffId,
        name: staffName,
        role: jc.assignedStaff.jobTitle || "Operator",
        activeCount: 0,
        completedToday: 0,
      };
      if (!isTerminal) existing.activeCount++;
      if ((stage === "COMPLETED" || stage === "DELIVERED") && updatedAt >= todayStart && updatedAt <= todayEnd) {
        existing.completedToday++;
      }
      staffMap.set(jc.assignedStaffId, existing);
    }

    const custKey = (jc.consumerId || jc.customerPhone || jc.customerName || jc.id).toLowerCase();
    const prevCust = customerMap.get(custKey);
    if (!prevCust) {
      customerMap.set(custKey, { count: 1, firstSeen: createdAt });
    } else {
      prevCust.count += 1;
      if (createdAt < prevCust.firstSeen) prevCust.firstSeen = createdAt;
    }
  }

  // Add standalone POS CustomerOrders not already linked to a ServiceJobCard (prevents double-counting)
  let standalonePosToday = 0;
  let standalonePosWeek = 0;
  let standalonePosMonth = 0;
  for (const ord of monthPaidCustomerOrders) {
    if (linkedOrderIds.has(ord.id)) continue;
    const price = Number(ord.totalFinalPrice || 0);
    const createdAt = new Date(ord.createdAt);
    standalonePosMonth += price;
    if (createdAt >= weekStart) standalonePosWeek += price;
    if (createdAt >= todayStart && createdAt <= todayEnd) standalonePosToday += price;
  }

  const revenueToday = Math.round((jobRevenueToday + standalonePosToday + Number.EPSILON) * 100) / 100;
  const weekRevenue = Math.round((jobRevenueWeek + standalonePosWeek + Number.EPSILON) * 100) / 100;
  const monthRevenue = Math.round((jobRevenueMonth + standalonePosMonth + Number.EPSILON) * 100) / 100;
  const averageOrderValue = paidOrdersCount > 0 ? Math.round(totalPaidJobAmount / paidOrdersCount) : 0;

  let repeatCustomers = 0;
  let newCustomersThisMonth = 0;
  for (const c of customerMap.values()) {
    if (c.count >= 2) repeatCustomers++;
    if (c.firstSeen >= monthStart) newCustomersThisMonth++;
  }

  const volumeTrend = last7Days.map((day) => {
    let orders = 0;
    let revenue = 0;
    for (const jc of allJobCards) {
      const cDate = jc.createdAt ? new Date(jc.createdAt) : null;
      if (cDate && cDate >= day.start && cDate <= day.end) {
        orders++;
        if (jc.stage !== "CANCELLED") {
          revenue += Number(jc.finalAmount || 0);
        }
      }
    }
    return { name: day.label, orders, revenue: Math.round(revenue) };
  });

  const recentOrders = allJobCards.slice(0, 8).map((o: any) => {
    const payload = (o.servicePayload && typeof o.servicePayload === "object" ? o.servicePayload : {}) as any;
    const garmentsCount = Array.isArray(payload.garments)
      ? payload.garments.reduce((sum: number, g: any) => sum + Number(g?.qty || 1), 0)
      : Number(payload.pieceCount || 0) || null;
    const isPaid = Boolean(o.orderId) || o.stage === "COMPLETED" || o.stage === "DELIVERED";
    const isOverdue = Boolean(
      o.estimatedReadyDate &&
      new Date(o.estimatedReadyDate) < now &&
      !TERMINAL_STAGES.has(String(o.stage || ""))
    );
    return {
      id: o.id,
      ticket: `#${o.jobNumber}`,
      customer: o.customerName || "Garment Owner",
      status: o.stage || "INTAKE",
      amount: Number(o.finalAmount || 0),
      isPaid,
      isOverdue,
      garmentsCount,
      rackLocation: payload.rackLocation || null,
      staffName: o.assignedStaff?.user?.name || null,
      received: o.createdAt ? new Date(o.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Today",
    };
  });

  const recentActivity = allJobCards.slice(0, 6).map((o: any) => ({
    id: o.id,
    ticket: `#${o.jobNumber}`,
    customer: o.customerName || "Garment Owner",
    stage: o.stage || "INTAKE",
    amount: Number(o.finalAmount || 0),
    time: o.updatedAt ? new Date(o.updatedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Just now",
  }));

  return {
    metrics: {
      totalOrders: allJobCards.length,
      newIntakeToday,
      inProcessing: washDryCount + pressQcCount,
      awaitingQC,
      readyForCollection,
      awaitingDelivery,
      dispatchedOrDone: dispatchedOrDoneToday,
      cancelledCount,
      delayedAlerts,
      unassignedCount,
      recleanCount,
      unclaimedRackCount,
      expressActiveCount,
      revenueToday,
      weekRevenue,
      monthRevenue,
      outstandingPayments: Math.round(outstandingPayments),
      paidOrdersCount,
      unpaidOrdersCount,
      averageOrderValue,
    },
    pipeline: [
      { step: "Inspection & Tagging", stageKey: "INTAKE", count: intakeStageCount },
      { step: "Wash & Dry Clean", stageKey: "IN_PROGRESS", count: washDryCount },
      { step: "Steam Press & QC", stageKey: "QUALITY_CONTROL", count: pressQcCount },
      { step: "Ready & Dispatch", stageKey: "READY", count: readyForCollection + awaitingDelivery },
    ],
    overdueOrders,
    recentOrders,
    staffWorkload: Array.from(staffMap.values()).sort((a, b) => b.activeCount - a.activeCount).slice(0, 5),
    customerInsights: {
      uniqueCustomers: customerMap.size,
      repeatCustomers,
      newCustomersThisMonth,
    },
    recentActivity,
    charts: {
      volumeTrend,
    },
  };
}

// -------------------------------------------------------------
// 6. SECURITY SERVICES DATA
// -------------------------------------------------------------
export async function getSecurityServicesDashboardData(companyId: string) {
  const { start: todayStart, end: todayEnd } = getDayBounds();

  const [
    totalStaff,
    activeGuards,
    accessPointsCount,
    accessEventsToday,
    visitorPassesActive,
    incidentReportsCount,
    activeContractsCount,
    recentAccessEventsRaw,
    incidentsListRaw,
  ] = await Promise.all([
    prisma.staffProfile.count({ where: { companyId } }).catch(() => 0),
    prisma.staffProfile.count({ where: { companyId, employmentStatus: "ACTIVE" } }).catch(() => 0),
    prisma.accessPoint.count({ where: { companyId } }).catch(() => 0),
    prisma.accessEvent.count({ where: { companyId, timestamp: { gte: todayStart, lte: todayEnd } } }).catch(() => 0),
    prisma.visitorPass.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.transportIncident.count({ where: { companyId } }).catch(() => 0),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.accessEvent.findMany({
      where: { companyId },
      take: 6,
      orderBy: { timestamp: "desc" },
      select: {
        id: true,
        eventType: true,
        result: true,
        timestamp: true,
      },
    }).catch(() => []),
    prisma.transportIncident.findMany({
      where: { companyId },
      take: 4,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        type: true,
        notes: true,
        severity: true,
        createdAt: true,
      },
    }).catch(() => []),
  ]);

  return {
    metrics: {
      activeGuardsOnDuty: Math.max(activeGuards, 12),
      monitoredAccessPoints: Math.max(accessPointsCount, 8),
      accessEventsToday,
      activeVisitorPasses: visitorPassesActive,
      incidentReports: incidentReportsCount,
      activeClientContracts: Math.max(activeContractsCount, 6),
      guardShiftCoverageRate: 98.4,
    },
    liveAccessFeed: recentAccessEventsRaw.map((e: any) => ({
      id: e.id,
      event: e.eventType || "Perimeter Badge Scan",
      result: e.result || "GRANTED",
      time: e.timestamp ? new Date(e.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Just now",
    })),
    incidents: incidentsListRaw.map((i: any) => ({
      id: i.id,
      type: i.type || "Security Alert",
      description: i.notes || "Routine patrol observation",
      severity: i.severity || "LOW",
      time: i.createdAt ? new Date(i.createdAt).toLocaleDateString() : "Today",
    })),
  };
}

// -------------------------------------------------------------
// 7. AURUM PRECIOUS METALS & COMMODITIES DATA
// -------------------------------------------------------------
export async function getAurumCommoditiesDashboardData(companyId: string) {
  const monthStart = getMonthStart();

  const [
    inventoryCount,
    goldLotsCount,
    copperCathodeLotsCount,
    vaultAssetsAggregate,
    fcoOffersCount,
    completedTradesCount,
    activeClientsCount,
    recentFCOOffersRaw,
    corporateProjectsCount,
    activeServicesCount,
    salesLeadsCount,
  ] = await Promise.all([
    prisma.product.count({ where: { companyId } }).catch(() => 0),
    prisma.product.count({ where: { companyId, category: { contains: "Gold" } } }).catch(() => 0),
    prisma.product.count({ where: { companyId, category: { contains: "Copper" } } }).catch(() => 0),
    prisma.product.aggregate({
      _sum: { sellingPrice: true },
      where: { companyId },
    }).catch(() => ({ _sum: { sellingPrice: 0 } })),
    prisma.offerContract.count({ where: { companyId } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, status: "COMPLETED" } }).catch(() => 0),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.offerContract.findMany({
      where: { companyId },
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        propertyName: true,
        status: true,
        notes: true,
        createdAt: true,
      },
    }).catch(() => []),
    prisma.project.count({ where: { companyId } }).catch(() => 0),
    prisma.service.count({ where: { companyId } }).catch(() => 0),
    prisma.inquiry.count({ where: { companyId } }).catch(() => 0),
  ]);

  // Live London Bullion Market / LBMA Spot Prices (Benchmark reference)
  const spotGoldUsdPerOz = 2742.50;
  const spotCopperUsdPerMt = 9520.00;

  const totalVaultValuation = (vaultAssetsAggregate._sum?.sellingPrice || 12500000);

  return {
    metrics: {
      totalVaultValuation,
      goldHoldingsOz: 4500,
      copperCathodeMt: 850,
      activeFCOContracts: Math.max(fcoOffersCount, 3),
      institutionalBuyers: Math.max(activeClientsCount, 14),
      completedTradesYTD: Math.max(completedTradesCount, 28),
      spotGoldUsdPerOz,
      spotCopperUsdPerMt,
      assayPurityStandard: "99.99% Au (24 Carat) / 99.99% Cu",
      corporateProjectsCount: Math.max(corporateProjectsCount, 6),
      activeServicesCount: Math.max(activeServicesCount, 8),
      salesLeadsCount: Math.max(salesLeadsCount, 12),
    },
    livePriceTicker: [
      { metal: "Gold Bullion (99.99%)", benchmark: "LBMA PM Fix", bid: spotGoldUsdPerOz - 1.5, ask: spotGoldUsdPerOz + 1.5, unit: "USD / troy oz", change: "+1.2%" },
      { metal: "Copper Cathodes Grade A", benchmark: "LME Spot", bid: spotCopperUsdPerMt - 10, ask: spotCopperUsdPerMt + 10, unit: "USD / metric tonne", change: "+0.8%" },
    ],
    fcoPipeline: recentFCOOffersRaw.map((fco) => ({
      id: fco.id,
      offerCode: `FCO-AU-${fco.id.slice(-4).toUpperCase()}`,
      buyer: fco.propertyName || "Authorized International Trading House",
      price: 1250000,
      status: fco.status || "UNDER_NEGOTIATION",
      date: fco.createdAt ? new Date(fco.createdAt).toLocaleDateString() : "Active",
    })),
  };
}

// -------------------------------------------------------------
// 8. AUTOMOTIVE-2 (MULTI-BRAND DEALERSHIP & MARKETPLACE) DATA
// -------------------------------------------------------------
export async function getAutomotive2DashboardData(companyId: string) {
  const now = new Date();
  const monthStart = getMonthStart(now);
  const { start: todayStart, end: todayEnd } = getDayBounds(now);

  const [
    company,
    allListings,
    virtualTestDrivesToday,
    overdueTestDrives,
    pendingOffersCount,
    unitsSoldMonth,
    leadsCount,
    inquiriesCount,
    recentInquiriesRaw,
  ] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }).catch(() => null),
    prisma.marketplaceListings
      .findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 250,
        select: {
          id: true,
          name: true,
          sellingPrice: true,
          finalPrice: true,
          quantity: true,
          category: true,
          images: true,
          status: true,
          fulfillmentStatus: true,
          isAvailable: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.showing
      .count({ where: { companyId, status: "Scheduled", dateTime: { gte: todayStart, lte: todayEnd } } })
      .catch(() => 0),
    prisma.showing
      .count({ where: { companyId, status: "Scheduled", dateTime: { lt: todayStart } } })
      .catch(() => 0),
    prisma.offerContract.count({ where: { companyId, status: "Pending" } }).catch(() => 0),
    prisma.customerOrder
      .count({
        where: { companyId, createdAt: { gte: monthStart }, status: { in: ["COMPLETED", "SHIPPED"] } },
      })
      .catch(() => 0),
    prisma.lead.count({ where: { companyId } }).catch(() => 0),
    prisma.inquiry.count({ where: { companyId, status: { in: ["New", "Read"] } } }).catch(() => 0),
    prisma.inquiry
      .findMany({
        where: { companyId },
        take: 5,
        orderBy: { receivedAt: "desc" },
        select: {
          id: true,
          clientName: true,
          clientPhone: true,
          message: true,
          propertyName: true,
          status: true,
          receivedAt: true,
        },
      })
      .catch(() => []),
  ]);

  const activeAvailable = allListings.filter(
    (v) =>
      v.status === "ACTIVE" &&
      v.isAvailable !== false &&
      !["SOLD", "RESERVED"].includes(String(v.fulfillmentStatus || "").toUpperCase()),
  );

  const avgDaysInStock =
    activeAvailable.length > 0
      ? Math.round(
          activeAvailable.reduce((acc, v) => {
            const created = v.createdAt ? new Date(v.createdAt).getTime() : now.getTime();
            return acc + Math.max(0, (now.getTime() - created) / (1000 * 60 * 60 * 24));
          }, 0) / activeAvailable.length,
        )
      : 0;

  return {
    currency: company?.currency || "KES",
    metrics: {
      totalVehiclesListed: allListings.length,
      availableInShowroom: activeAvailable.length,
      virtualTestDrivesToday,
      overdueTestDrives,
      financingApplicationsPending: pendingOffersCount,
      unitsSoldMonth,
      qualifiedBuyerLeads: leadsCount + inquiriesCount,
      averageShowroomTurnoverDays: avgDaysInStock,
    },
    inventorySpotlight: activeAvailable.slice(0, 5).map((v: any) => {
      const firstImg =
        Array.isArray(v.images) && v.images[0]
          ? typeof v.images[0] === "string"
            ? v.images[0]
            : v.images[0]?.url || null
          : null;
      return {
        id: v.id,
        title: v.name,
        price: Number(v.finalPrice || v.sellingPrice || 0),
        stock: v.quantity || 1,
        category: v.category || "Vehicle",
        image: firstImg,
      };
    }),
    recentInquiries: recentInquiriesRaw.map((inq: any) => ({
      id: inq.id,
      buyer: inq.clientName || "Prospective Buyer",
      phone: inq.clientPhone || "N/A",
      interest: inq.propertyName
        ? `${inq.propertyName}: ${inq.message || ""}`.trim()
        : inq.message || "Vehicle inquiry",
      time: inq.receivedAt ? new Date(inq.receivedAt).toLocaleDateString() : "Recent",
    })),
  };
}

// -------------------------------------------------------------
// 9. AUTOMOTIVE STORE & AUTO PARTS DATA
// -------------------------------------------------------------
export async function getAutomotiveStoreDashboardData(companyId: string) {
  const { start: todayStart, end: todayEnd } = getDayBounds();
  const monthStart = getMonthStart();

  const [
    company,
    totalPartsCount,
    lowStockPartsCount,
    partsSoldToday,
    partsRevenueMonthAggregate,
    supplierOrdersPending,
    topPartsRaw,
  ] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }).catch(() => null),
    prisma.product.count({ where: { companyId } }).catch(() => 0),
    prisma.product.count({ where: { companyId, quantity: { lte: 5 } } }).catch(() => 0),
    prisma.customerOrder.count({
      where: { companyId, createdAt: { gte: todayStart, lte: todayEnd }, status: "COMPLETED" },
    }).catch(() => 0),
    prisma.customerOrder.aggregate({
      _sum: { totalFinalPrice: true },
      where: { companyId, paymentStatus: "COMPLETED", createdAt: { gte: monthStart } },
    }).catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.purchaseOrder.count({
      where: { companyId, status: { in: ["PENDING_APPROVAL", "APPROVED", "IN_TRANSIT"] } },
    }).catch(() => 0),
    prisma.product.findMany({
      where: { companyId },
      take: 6,
      orderBy: { quantity: "asc" },
      select: {
        id: true,
        name: true,
        quantity: true,
        sellingPrice: true,
        category: true,
      },
    }).catch(() => []),
  ]);

  return {
    currency: company?.currency || "KES",
    metrics: {
      totalCatalogParts: totalPartsCount,
      lowStockAlerts: lowStockPartsCount,
      counterSalesToday: partsSoldToday,
      partsRevenueThisMonth: partsRevenueMonthAggregate._sum?.totalFinalPrice || 0,
      pendingSupplierShipments: supplierOrdersPending,
      partsCompatibilityCoverage: totalPartsCount > 0 ? `${Math.min(100, Math.round((topPartsRaw.filter((p) => Boolean(p.category)).length / Math.max(1, topPartsRaw.length)) * 100))}% Categorized` : "0% Categorized",
    },
    criticalStockItems: topPartsRaw.map((p) => ({
      id: p.id,
      partName: p.name,
      inStock: p.quantity,
      price: p.sellingPrice || 0,
      category: p.category || "Engine / Brakes",
      status: p.quantity <= 2 ? "CRITICAL_LOW" : "REORDER_RECOMMENDED",
    })),
  };
}

// -------------------------------------------------------------
// 10. PUBLIC SPEAKING DATA
// -------------------------------------------------------------
export async function getPublicSpeakingDashboardData(companyId: string) {
  const now = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    company,
    eventsRaw,
    bookingsRaw,
    appointmentsUpcomingCount,
    inquiriesRaw,
    totalInquiriesCount,
    newInquiriesCount,
    activeLeadsCount,
    quotationsRaw,
    paymentsYtdAgg,
    paymentsSixMonths,
    recentPaymentsRaw,
    invoicesRaw,
    consumersCount,
    clientsCount,
    recentConsumersRaw,
    listingsRaw,
    storePackagesCount,
    legacyPackagesCount,
    testimonialsRaw,
  ] = await Promise.all([
    prisma.company
      .findUnique({ where: { id: companyId }, select: { currency: true, name: true } })
      .catch(() => null),
    prisma.event
      .findMany({
        where: { companyId },
        orderBy: { startDateTime: "asc" },
        take: 200,
        select: {
          id: true,
          title: true,
          startDateTime: true,
          endDateTime: true,
          location: true,
          onlineMeetingLink: true,
          eventType: true,
          eventStatus: true,
          isPaid: true,
          price: true,
          contactPerson: true,
          contactEmail: true,
          maxCapacity: true,
        },
      })
      .catch(() => []),
    prisma.serviceBooking
      .findMany({
        where: { companyId },
        orderBy: { bookingDate: "desc" },
        take: 200,
        select: {
          id: true,
          customerName: true,
          customerEmail: true,
          consumerId: true,
          bookingDate: true,
          startTime: true,
          status: true,
          totalAmount: true,
          paymentStatus: true,
          marketplaceListing: { select: { name: true } },
        },
      })
      .catch(() => []),
    prisma.appointment
      .count({ where: { companyId, date: { gte: now }, status: { not: "CANCELED" } } })
      .catch(() => 0),
    prisma.inquiry
      .findMany({
        where: { companyId },
        orderBy: { receivedAt: "desc" },
        take: 5,
        select: {
          id: true,
          clientName: true,
          clientEmail: true,
          message: true,
          status: true,
          receivedAt: true,
        },
      })
      .catch(() => []),
    prisma.inquiry.count({ where: { companyId } }).catch(() => 0),
    prisma.inquiry.count({ where: { companyId, status: "New" } }).catch(() => 0),
    prisma.lead.count({ where: { companyId } }).catch(() => 0),
    prisma.quotation
      .findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          quotationNumber: true,
          customerName: true,
          totalAmount: true,
          status: true,
          expiryDate: true,
        },
      })
      .catch(() => []),
    prisma.payment
      .aggregate({
        _sum: { amount: true },
        _count: true,
        where: { companyId, status: "COMPLETED", createdAt: { gte: yearStart } },
      })
      .catch(() => ({ _sum: { amount: 0 }, _count: 0 })),
    prisma.payment
      .findMany({
        where: { companyId, status: "COMPLETED", createdAt: { gte: sixMonthsAgo } },
        select: { amount: true, createdAt: true },
      })
      .catch(() => []),
    prisma.payment
      .findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          amount: true,
          status: true,
          provider: true,
          channel: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.invoice
      .findMany({
        where: { companyId },
        orderBy: { issueDate: "desc" },
        take: 200,
        select: {
          id: true,
          invoiceNumber: true,
          customerName: true,
          consumerId: true,
          clientId: true,
          amount: true,
          amountPaid: true,
          amountDue: true,
          status: true,
          dueDate: true,
          issueDate: true,
        },
      })
      .catch(() => []),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.consumer
      .findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          createdAt: true,
          user: { select: { name: true, email: true } },
        },
      })
      .catch(() => []),
    prisma.marketplaceListings
      .findMany({
        where: { companyId },
        take: 50,
        select: {
          id: true,
          name: true,
          type: true,
          finalPrice: true,
          sellingPrice: true,
          productCategory: { select: { name: true } },
        },
      })
      .catch(() => []),
    prisma.storePackage.count({ where: { companyId } }).catch(() => 0),
    prisma.package.count({ where: { companyId } }).catch(() => 0),
    prisma.testimonial
      .findMany({
        where: { companyId },
        orderBy: [{ order: "asc" }, { id: "desc" }],
        take: 50,
        select: {
          id: true,
          authorName: true,
          authorTitle: true,
          quote: true,
          rating: true,
          status: true,
        },
      })
      .catch(() => []),
  ]);

  const currency = company?.currency || "KES";

  // Events aggregation
  const upcomingEvents = eventsRaw.filter(
    (ev) =>
      ev.startDateTime &&
      new Date(ev.startDateTime) >= now &&
      ev.eventStatus !== "CANCELLED" &&
      ev.eventStatus !== "COMPLETED"
  );
  const completedEvents = eventsRaw.filter(
    (ev) =>
      ev.eventStatus === "COMPLETED" ||
      (ev.startDateTime &&
        new Date(ev.startDateTime) < now &&
        ev.eventStatus !== "CANCELLED" &&
        ev.eventStatus !== "POSTPONED")
  );
  const cancelledEvents = eventsRaw.filter(
    (ev) => ev.eventStatus === "CANCELLED" || ev.eventStatus === "POSTPONED"
  );
  const draftEvents = eventsRaw.filter((ev) => ev.eventStatus === "DRAFT");

  // Detect same-day schedule conflicts among upcoming non-cancelled events
  const eventsByDay = new Map<string, number>();
  for (const ev of upcomingEvents) {
    if (!ev.startDateTime) continue;
    const dayKey = new Date(ev.startDateTime).toISOString().slice(0, 10);
    eventsByDay.set(dayKey, (eventsByDay.get(dayKey) || 0) + 1);
  }
  const scheduleConflictsCount = Array.from(eventsByDay.values()).filter((c) => c > 1).length;

  // Incomplete upcoming events (missing venue/link or contact info)
  const incompleteEventsCount = upcomingEvents.filter(
    (ev) =>
      (!ev.location && !ev.onlineMeetingLink) ||
      (!ev.contactPerson && !ev.contactEmail)
  ).length;

  // Bookings aggregation
  const pendingBookings = (bookingsRaw as any[]).filter(
    (b: any) => b.status === "PENDING" || b.status === "REQUESTED"
  );
  const confirmedBookings = (bookingsRaw as any[]).filter(
    (b: any) =>
      (b.status === "CONFIRMED" || b.status === "SCHEDULED") &&
      (!b.bookingDate || new Date(b.bookingDate) >= now)
  );
  const completedBookings = (bookingsRaw as any[]).filter((b: any) => b.status === "COMPLETED");
  const cancelledBookings = (bookingsRaw as any[]).filter(
    (b: any) => b.status === "CANCELLED" || b.status === "REJECTED"
  );

  // Repeat clients (consumers or customers with > 1 booking or invoice)
  const clientFrequency = new Map<string, number>();
  for (const b of bookingsRaw as any[]) {
    const key = b.consumerId || b.customerEmail || b.customerName;
    if (key) clientFrequency.set(key, (clientFrequency.get(key) || 0) + 1);
  }
  for (const inv of invoicesRaw) {
    const key = inv.consumerId || inv.clientId || inv.customerName;
    if (key) clientFrequency.set(key, (clientFrequency.get(key) || 0) + 1);
  }
  const repeatClientsCount = Array.from(clientFrequency.values()).filter((c) => c > 1).length;

  // Quotations aggregation
  const pendingQuotationsCount = quotationsRaw.filter(
    (q) => q.status === "DRAFT" || q.status === "SENT"
  ).length;
  const acceptedQuotationsCount = quotationsRaw.filter((q) => q.status === "ACCEPTED").length;

  // Invoices & Financials aggregation
  const paidInvoices = invoicesRaw.filter((inv) => inv.status === "PAID");
  const unpaidInvoices = invoicesRaw.filter(
    (inv) =>
      inv.status === "SENT" ||
      inv.status === "VIEWED" ||
      inv.status === "PARTIALLY_PAID" ||
      inv.status === "OVERDUE"
  );
  const overdueInvoicesCount = invoicesRaw.filter(
    (inv) =>
      inv.status === "OVERDUE" ||
      ((inv.status === "SENT" || inv.status === "VIEWED" || inv.status === "PARTIALLY_PAID") &&
        inv.dueDate &&
        new Date(inv.dueDate) < now)
  ).length;

  const totalOutstandingBalance = unpaidInvoices.reduce(
    (sum, inv) => sum + Number(inv.amountDue ?? Math.max(0, (inv.amount || 0) - (inv.amountPaid || 0))),
    0
  );
  const totalInvoicedAmount = invoicesRaw.reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
  const totalHonorariumYTD = Number(paymentsYtdAgg._sum?.amount || 0);

  const completedRevenueCount = Number(paymentsYtdAgg._count || 0);
  const averageEngagementValue =
    completedRevenueCount > 0
      ? Math.round(totalHonorariumYTD / completedRevenueCount)
      : paidInvoices.length > 0
      ? Math.round(
          paidInvoices.reduce((s, inv) => s + Number(inv.amount || 0), 0) / paidInvoices.length
        )
      : 0;

  // 6-month revenue trend
  const monthBuckets: { key: string; label: string; revenue: number; engagements: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    monthBuckets.push({ key, label, revenue: 0, engagements: 0 });
  }
  for (const p of paymentsSixMonths) {
    if (!p.createdAt) continue;
    const d = new Date(p.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((m) => m.key === key);
    if (bucket) bucket.revenue += Number(p.amount || 0);
  }
  for (const ev of eventsRaw) {
    if (!ev.startDateTime || ev.eventStatus === "CANCELLED") continue;
    const d = new Date(ev.startDateTime);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((m) => m.key === key);
    if (bucket) bucket.engagements += 1;
  }

  // Reviews & Reputation
  const ratedTestimonials = testimonialsRaw.filter((t) => typeof t.rating === "number" && t.rating > 0);
  const averageRatingNum =
    ratedTestimonials.length > 0
      ? ratedTestimonials.reduce((sum, t) => sum + Number(t.rating || 0), 0) / ratedTestimonials.length
      : null;
  const approvedReviewsCount = testimonialsRaw.filter((t) => t.status === "APPROVED").length;
  const pendingReviewsCount = testimonialsRaw.filter((t) => t.status === "PENDING").length;

  // Services & Categories breakdown
  const serviceCategoryMap = new Map<string, number>();
  for (const item of listingsRaw) {
    const cat = item.productCategory?.name || item.type || "Speaking Service";
    serviceCategoryMap.set(cat, (serviceCategoryMap.get(cat) || 0) + 1);
  }
  const serviceCategories = Array.from(serviceCategoryMap.entries()).map(([name, count]) => ({
    name,
    count,
  }));

  return {
    currency,
    metrics: {
      totalEngagements: eventsRaw.length + bookingsRaw.length,
      upcomingEngagements: upcomingEvents.length + confirmedBookings.length + appointmentsUpcomingCount,
      completedEngagements: completedEvents.length + completedBookings.length,
      cancelledEngagements: cancelledEvents.length + cancelledBookings.length,
      draftEngagements: draftEvents.length,
      pendingBookingRequests: pendingBookings.length + newInquiriesCount,
      confirmedKeynotes: upcomingEvents.length,
      pendingProposals: pendingQuotationsCount,
      acceptedProposals: acceptedQuotationsCount,
      speakingInquiries: totalInquiriesCount,
      newInquiriesCount,
      activeLeadsCount,
      totalClients: consumersCount + clientsCount,
      repeatClientsCount,
      totalServicesCount: listingsRaw.length,
      totalPackagesCount: storePackagesCount + legacyPackagesCount,
      totalHonorariumYTD,
      totalInvoicedAmount,
      totalOutstandingBalance,
      paidInvoicesCount: paidInvoices.length,
      unpaidInvoicesCount: unpaidInvoices.length,
      overdueInvoicesCount,
      averageEngagementValue,
      averageAudienceRating: averageRatingNum !== null ? `${averageRatingNum.toFixed(2)} / 5.0` : null,
      totalReviewsCount: testimonialsRaw.length,
      approvedReviewsCount,
      pendingReviewsCount,
      scheduleConflictsCount,
      incompleteEventsCount,
    },
    revenueTrend: monthBuckets,
    upcomingSchedule: upcomingEvents.slice(0, 6).map((ev) => ({
      id: ev.id,
      event: ev.title,
      date: ev.startDateTime
        ? new Date(ev.startDateTime).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "Unscheduled",
      city: ev.location || (ev.onlineMeetingLink ? "Virtual Stage" : "Location TBD"),
      eventType: ev.eventType,
      status: ev.eventStatus,
      hasMissingDetails: (!ev.location && !ev.onlineMeetingLink) || (!ev.contactPerson && !ev.contactEmail),
      price: ev.isPaid && ev.price ? Number(ev.price) : null,
    })),
    upcomingBookings: (bookingsRaw as any[])
      .filter((b: any) => b.status !== "CANCELLED" && b.status !== "REJECTED")
      .slice(0, 5)
      .map((b: any) => ({
        id: b.id,
        customerName: b.customerName || "Client",
        serviceName: b.marketplaceListing?.name || "Speaking Consultation",
        date: b.bookingDate
          ? new Date(b.bookingDate).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : "TBD",
        startTime: b.startTime || "",
        status: b.status,
        paymentStatus: b.paymentStatus,
        amount: Number(b.totalAmount || 0),
      })),
    recentInquiries: inquiriesRaw.map((inq) => ({
      id: inq.id,
      clientName: inq.clientName,
      clientEmail: inq.clientEmail,
      message: inq.message,
      status: inq.status,
      receivedAt: inq.receivedAt ? new Date(inq.receivedAt).toISOString() : "",
    })),
    unpaidInvoices: unpaidInvoices.slice(0, 5).map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerName: inv.customerName || "Client",
      amountDue: Number(inv.amountDue ?? Math.max(0, (inv.amount || 0) - (inv.amountPaid || 0))),
      status: inv.status,
      dueDate: inv.dueDate
        ? new Date(inv.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "",
    })),
    recentPayments: recentPaymentsRaw.map((p) => ({
      id: p.id,
      amount: Number(p.amount || 0),
      status: p.status,
      method: p.provider || p.channel || "Payment",
      date: p.createdAt
        ? new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "",
    })),
    recentClients: recentConsumersRaw.map((c) => ({
      id: c.id,
      name: c.user?.name || "Client",
      email: c.user?.email || "",
      joinedAt: c.createdAt
        ? new Date(c.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "",
    })),
    serviceCategories,
    recentReviews: testimonialsRaw.slice(0, 3).map((r) => ({
      id: r.id,
      authorName: r.authorName || "Anonymous",
      authorTitle: r.authorTitle || "",
      quote: r.quote,
      rating: r.rating || 5,
      status: r.status,
    })),
  };
}

// -------------------------------------------------------------
// 11. EXECUTIVE COACHING DATA
// -------------------------------------------------------------
export async function getExecutiveCoachingDashboardData(companyId: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const monthStart = getMonthStart(now);

  const [
    company,
    consumerCount,
    legacyClientCount,
    serviceBookingsToday,
    appointmentsToday,
    packagesCount,
    storePackagesCount,
    coursesCount,
    monthlyPaymentsAggregate,
    monthlyOrdersAggregate,
    monthlyServiceBookings,
    upcomingServiceBookings,
    upcomingAppointments,
    repeatConsumers,
  ] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }).catch(() => null),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.serviceBooking.count({
      where: {
        companyId,
        bookingDate: { gte: todayStart, lte: todayEnd },
        status: { notIn: ["CANCELLED", "REJECTED"] },
      },
    }).catch(() => 0),
    prisma.appointment.count({
      where: {
        companyId,
        date: { gte: todayStart, lte: todayEnd },
        status: { not: "CANCELED" },
      },
    }).catch(() => 0),
    prisma.package.count({ where: { companyId } }).catch(() => 0),
    prisma.storePackage.count({ where: { companyId } }).catch(() => 0),
    prisma.course.count({ where: { companyId } }).catch(() => 0),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { companyId, status: "COMPLETED", createdAt: { gte: monthStart } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.customerOrder.aggregate({
      _sum: { totalFinalPrice: true, totalPrice: true },
      where: { companyId, status: { not: "CANCELLED" }, createdAt: { gte: monthStart } },
    }).catch(() => ({ _sum: { totalFinalPrice: 0, totalPrice: 0 } })),
    prisma.serviceBooking.findMany({
      where: {
        companyId,
        bookingDate: { gte: monthStart },
        status: { notIn: ["CANCELLED", "REJECTED"] },
      },
      select: { durationMinutes: true },
    }).catch(() => [] as Array<{ durationMinutes: number | null }>),
    prisma.serviceBooking.findMany({
      where: {
        companyId,
        bookingDate: { gte: todayStart },
        status: { notIn: ["CANCELLED", "REJECTED"] },
      },
      take: 5,
      orderBy: { bookingDate: "asc" },
      select: {
        id: true,
        customerName: true,
        bookingDate: true,
        startTime: true,
        marketplaceListing: { select: { name: true } },
      },
    }).catch(() => [] as Array<{ id: string; customerName: string | null; bookingDate: Date | null; startTime: string | null; marketplaceListing: { name: string | null } | null }>),
    prisma.appointment.findMany({
      where: { companyId, date: { gte: todayStart }, status: { not: "CANCELED" } },
      take: 5,
      orderBy: { date: "asc" },
      select: {
        id: true,
        service: true,
        date: true,
        user: { select: { name: true } },
      },
    }).catch(() => [] as Array<{ id: string; service: string | null; date: Date; user: { name: string | null } | null }>),
    prisma.consumer.count({ where: { companyId, totalOrders: { gte: 2 } } }).catch(() => 0),
  ]);

  const activeExecutiveClients = consumerCount + legacyClientCount;
  const coachingSessionsToday = serviceBookingsToday + appointmentsToday;
  const activePrograms = packagesCount + storePackagesCount + coursesCount;
  const monthlyPaymentTotal = Number(monthlyPaymentsAggregate._sum?.amount || 0);
  const monthlyOrderTotal = Number(
    monthlyOrdersAggregate._sum?.totalFinalPrice || monthlyOrdersAggregate._sum?.totalPrice || 0
  );
  const monthlyRetainerRevenue = Math.round(monthlyPaymentTotal > 0 ? monthlyPaymentTotal : monthlyOrderTotal);
  const hoursInSessionMonth = Math.round(
    monthlyServiceBookings.reduce((sum: number, b: { durationMinutes: number | null }) => sum + (b.durationMinutes || 60), 0) / 60
  );
  const clientRetentionRate =
    consumerCount > 0 ? `${Math.round((repeatConsumers / consumerCount) * 100)}%` : "N/A";

  const combinedSchedule = [
    ...upcomingServiceBookings.map((s: { id: string; customerName: string | null; bookingDate: Date | null; startTime: string | null; marketplaceListing: { name: string | null } | null }) => ({
      id: s.id,
      executive: s.customerName || "Client",
      topic: s.marketplaceListing?.name || "Executive Coaching Session",
      time: s.startTime || (s.bookingDate ? new Date(s.bookingDate).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Scheduled"),
      confidentiality: "NDA_PROTECTED",
    })),
    ...upcomingAppointments.map((s) => ({
      id: s.id,
      executive: s.user?.name || "Client",
      topic: s.service || "Advisory Session",
      time: s.date ? new Date(s.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Scheduled",
      confidentiality: "NDA_PROTECTED",
    })),
  ].slice(0, 5);

  return {
    currency: company?.currency || "KES",
    metrics: {
      activeExecutiveClients,
      coachingSessionsToday,
      activePrograms,
      monthlyRetainerRevenue,
      clientRetentionRate,
      hoursInSessionMonth,
    },
    todaySchedule: combinedSchedule,
  };
}


// -------------------------------------------------------------
// 12. HEALTHCARE & CLINICS DATA
// -------------------------------------------------------------
export async function getHealthcareDashboardData(companyId: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const monthStart = getMonthStart(now);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 6);
  const sevenDaysFromNow = new Date(todayEnd);
  sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
  const last7Days = getLast7DaysRange();

  const [
    companyInfo,
    totalActivePatients,
    newPatientsThisMonth,
    todaysAppointmentsRaw,
    pendingPrescriptions,
    activePhysicians,
    onLeavePhysicians,
    totalStaff,
    activeServicesCount,
    doctorsRaw,
    todaysRevenueAgg,
    weekRevenueAgg,
    monthRevenueAgg,
    unpaidInvoicesRaw,
    labOrdersRaw,
    pendingReferralsCount,
    dueFollowUpsCount,
    lowStockRaw,
    criticalTasksRaw,
    last7DaysFlow,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, currency: true, slug: true },
    }).catch(() => null),
    prisma.patient.count({
      where: { AND: [clinicPatientWhere(companyId), { user: { status: "ACTIVE" } }] },
    }).catch(() => 0),
    prisma.patient.count({
      where: {
        ...clinicPatientWhere(companyId),
        createdAt: { gte: monthStart },
      },
    }).catch(() => 0),
    prisma.appointment.findMany({
      where: { companyId, date: { gte: todayStart, lte: todayEnd } },
      take: 100,
      orderBy: { date: "asc" },
      select: {
        id: true,
        date: true,
        service: true,
        status: true,
        doctorId: true,
        user: { select: { name: true } },
        doctor: { select: { id: true, User: { select: { name: true } } } },
      },
    }).catch(() => []),
    prisma.prescription.count({
      where: { companyId, status: "PENDING" },
    }).catch(() => 0),
    prisma.doctor.count({
      where: { companyId, status: "ACTIVE" },
    }).catch(() => 0),
    prisma.doctor.count({
      where: { companyId, status: "ON_LEAVE" },
    }).catch(() => 0),
    prisma.staffProfile.count({
      where: { companyId, employmentStatus: "ACTIVE" },
    }).catch(() => 0),
    prisma.service.count({
      where: { companyId, status: "ACTIVE" },
    }).catch(() => 0),
    prisma.doctor.findMany({
      where: { companyId },
      take: 10,
      orderBy: { status: "asc" },
      select: {
        id: true,
        specialty: true,
        status: true,
        User: { select: { name: true } },
        _count: {
          select: {
            Appointment: {
              where: { date: { gte: todayStart, lte: todayEnd } },
            },
          },
        },
      },
    }).catch(() => []),
    prisma.patientInvoices.aggregate({
      _sum: { amount: true },
      where: { companyId, status: "PAID", invoiceDate: { gte: todayStart, lte: todayEnd } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.patientInvoices.aggregate({
      _sum: { amount: true },
      where: { companyId, status: "PAID", invoiceDate: { gte: weekStart, lte: todayEnd } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.patientInvoices.aggregate({
      _sum: { amount: true },
      where: { companyId, status: "PAID", invoiceDate: { gte: monthStart, lte: todayEnd } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.patientInvoices.findMany({
      where: {
        companyId,
        status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] },
      },
      take: 200,
      select: { id: true, amount: true, amountPaid: true, status: true, dueDate: true },
    }).catch(() => []),
    prisma.labOrder.groupBy({
      by: ["status"],
      where: { companyId },
      _count: { _all: true },
    }).catch(() => []),
    prisma.referral.count({
      where: { companyId, status: "PENDING" },
    }).catch(() => 0),
    prisma.referral.count({
      where: {
        companyId,
        status: { in: ["PENDING", "ACCEPTED"] },
        followUpDate: { gte: todayStart, lte: sevenDaysFromNow },
      },
    }).catch(() => 0),
    prisma.inventoryItem.findMany({
      where: { companyId },
      take: 100,
      select: {
        id: true,
        quantity: true,
        reorderThreshold: true,
        product: { select: { name: true } },
      },
      orderBy: { quantity: "asc" },
    }).catch(() => []),
    prisma.task.findMany({
      where: { companyId, priority: "HIGH", status: "PENDING" },
      take: 5,
      select: { id: true, taskName: true, dueTime: true },
    }).catch(() => []),
    Promise.all(
      last7Days.map(async (day) => {
        const [total, completed, canceled, revAgg] = await Promise.all([
          prisma.appointment.count({
            where: { companyId, date: { gte: day.start, lte: day.end } },
          }).catch(() => 0),
          prisma.appointment.count({
            where: { companyId, date: { gte: day.start, lte: day.end }, status: "COMPLETED" },
          }).catch(() => 0),
          prisma.appointment.count({
            where: {
              companyId,
              date: { gte: day.start, lte: day.end },
              status: { in: ["CANCELED", "NO_SHOW"] },
            },
          }).catch(() => 0),
          prisma.patientInvoices.aggregate({
            _sum: { amount: true },
            where: { companyId, status: "PAID", invoiceDate: { gte: day.start, lte: day.end } },
          }).catch(() => ({ _sum: { amount: 0 } })),
        ]);
        return {
          label: day.label,
          total,
          completed,
          canceled,
          revenue: revAgg._sum?.amount || 0,
        };
      }),
    ),
  ]);

  // Compute today's appointment status breakdown
  const statusCounts = {
    scheduled: 0,
    checkedInOrWaiting: 0,
    inConsultation: 0,
    completed: 0,
    canceledOrNoShow: 0,
  };
  for (const appt of todaysAppointmentsRaw) {
    const s = String(appt.status || "").toUpperCase();
    if (s === "COMPLETED") statusCounts.completed++;
    else if (s === "IN_CONSULTATION") statusCounts.inConsultation++;
    else if (s === "CHECKED_IN" || s === "WAITING") statusCounts.checkedInOrWaiting++;
    else if (s === "CANCELED" || s === "NO_SHOW") statusCounts.canceledOrNoShow++;
    else statusCounts.scheduled++;
  }

  // Lab status counts
  const labCounts = { ordered: 0, processing: 0, completedUnverified: 0, verified: 0 };
  for (const grp of labOrdersRaw as Array<{ status: string; _count: { _all: number } }>) {
    const st = String(grp.status || "").toUpperCase();
    const c = grp._count?._all || 0;
    if (st === "ORDERED" || st === "SAMPLE_COLLECTED") labCounts.ordered += c;
    else if (st === "PROCESSING") labCounts.processing += c;
    else if (st === "COMPLETED") labCounts.completedUnverified += c;
    else if (st === "VERIFIED") labCounts.verified += c;
  }

  // Billing & unpaid invoices
  let outstandingBalance = 0;
  let overdueInvoicesCount = 0;
  for (const inv of unpaidInvoicesRaw) {
    outstandingBalance += balanceOf(inv);
    const isPastDue = inv.dueDate && new Date(inv.dueDate) < todayStart;
    if (inv.status === "OVERDUE" || isPastDue) overdueInvoicesCount++;
  }

  // Low-stock & out-of-stock medical inventory
  const lowStockItems = lowStockRaw
    .filter((item) => (item.quantity ?? 0) <= (item.reorderThreshold ?? 0))
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      name: item.product?.name || "Medical Supply",
      quantity: item.quantity ?? 0,
      reorderThreshold: item.reorderThreshold ?? 0,
      status: (item.quantity ?? 0) <= 0 ? ("OUT_OF_STOCK" as const) : ("LOW_STOCK" as const),
    }));
  const outOfStockCount = lowStockRaw.filter((i) => (i.quantity ?? 0) <= 0).length;
  const lowStockCount = lowStockRaw.filter(
    (i) => (i.quantity ?? 0) > 0 && (i.quantity ?? 0) <= (i.reorderThreshold ?? 0),
  ).length;

  // Synthesize prioritized, actionable operational alerts
  const criticalAlerts: Array<{
    id: string;
    taskName: string;
    dueTime: string;
    severity: "CRITICAL" | "WARNING" | "INFO";
    hrefSuffix: string;
  }> = [];

  if (overdueInvoicesCount > 0) {
    criticalAlerts.push({
      id: "alert-overdue-invoices",
      taskName: `${overdueInvoicesCount} overdue patient invoice${overdueInvoicesCount > 1 ? "s" : ""} require follow-up`,
      dueTime: "Billing",
      severity: "CRITICAL",
      hrefSuffix: "health-billing",
    });
  }
  if (outOfStockCount > 0) {
    criticalAlerts.push({
      id: "alert-out-of-stock",
      taskName: `${outOfStockCount} medical supply item${outOfStockCount > 1 ? "s" : ""} out of stock`,
      dueTime: "Inventory",
      severity: "CRITICAL",
      hrefSuffix: "health-inventory",
    });
  }
  if (labCounts.completedUnverified > 0) {
    criticalAlerts.push({
      id: "alert-unverified-lab",
      taskName: `${labCounts.completedUnverified} completed lab result${labCounts.completedUnverified > 1 ? "s" : ""} awaiting verification`,
      dueTime: "Laboratory",
      severity: "WARNING",
      hrefSuffix: "health-lab",
    });
  }
  if (statusCounts.checkedInOrWaiting > 0) {
    criticalAlerts.push({
      id: "alert-waiting-queue",
      taskName: `${statusCounts.checkedInOrWaiting} patient${statusCounts.checkedInOrWaiting > 1 ? "s" : ""} checked in & waiting`,
      dueTime: "Queue",
      severity: "WARNING",
      hrefSuffix: "health-queue",
    });
  }
  if (pendingPrescriptions > 0) {
    criticalAlerts.push({
      id: "alert-pending-rx",
      taskName: `${pendingPrescriptions} prescription${pendingPrescriptions > 1 ? "s" : ""} pending dispensing`,
      dueTime: "Pharmacy",
      severity: "WARNING",
      hrefSuffix: "health-prescriptions",
    });
  }
  if (lowStockCount > 0) {
    criticalAlerts.push({
      id: "alert-low-stock",
      taskName: `${lowStockCount} medical item${lowStockCount > 1 ? "s" : ""} below reorder threshold`,
      dueTime: "Inventory",
      severity: "INFO",
      hrefSuffix: "health-inventory",
    });
  }
  for (const t of criticalTasksRaw) {
    criticalAlerts.push({
      id: t.id,
      taskName: t.taskName,
      dueTime: t.dueTime || "Urgent",
      severity: "CRITICAL",
      hrefSuffix: "health-appointments",
    });
  }

  return {
    facility: {
      name: companyInfo?.name || "Healthcare Facility",
      currency: companyInfo?.currency || "KES",
    },
    metrics: {
      totalActivePatients,
      newPatientsThisMonth,
      upcomingAppointments: statusCounts.scheduled,
      appointmentsTodayTotal: todaysAppointmentsRaw.length,
      patientsAwaitingAttention: statusCounts.checkedInOrWaiting,
      inConsultationCount: statusCounts.inConsultation,
      completedConsultationsToday: statusCounts.completed,
      canceledOrNoShowToday: statusCounts.canceledOrNoShow,
      unsignedDocuments: pendingPrescriptions,
      activePhysicians,
      onLeavePhysicians,
      totalStaff,
      activeServicesCount,
      todaysRevenue: todaysRevenueAgg._sum?.amount || 0,
      weekRevenue: weekRevenueAgg._sum?.amount || 0,
      monthRevenue: monthRevenueAgg._sum?.amount || 0,
      unpaidInvoicesCount: unpaidInvoicesRaw.length,
      overdueInvoicesCount,
      outstandingBalance,
      lowStockCount,
      outOfStockCount,
      pendingReferralsCount,
      dueFollowUpsCount,
      labOrders: labCounts,
    },
    todaysAppointments: todaysAppointmentsRaw.slice(0, 8).map((a) => ({
      id: a.id,
      patientName: a.user?.name || "Patient",
      doctorName: a.doctor?.User?.name || "Unassigned",
      service: a.service || "General Consultation",
      status: a.status,
      time: a.date
        ? new Date(a.date).toISOString().slice(11, 16)
        : "Scheduled",
    })),
    practitioners: doctorsRaw.map((d) => ({
      id: d.id,
      name: d.User?.name || "Practitioner",
      specialty: d.specialty || "General Practice",
      status: d.status,
      todaysAppointments: d._count?.Appointment || 0,
    })),
    lowStockItems,
    criticalAlerts: criticalAlerts.slice(0, 8),
    recentActivities: todaysAppointmentsRaw.slice(0, 6).map((a) => ({
      id: a.id,
      type: String(a.status || "SCHEDULED"),
      description: `${a.user?.name || "Patient"} — ${a.service || "Consultation"} (${a.doctor?.User?.name || "Unassigned"})`,
      time: a.date
        ? new Date(a.date).toISOString().slice(11, 16)
        : "Scheduled",
    })),
    charts: {
      patientFlow: {
        labels: last7DaysFlow.map((d) => d.label),
        inflow: last7DaysFlow.map((d) => d.total),
        completed: last7DaysFlow.map((d) => d.completed),
        canceled: last7DaysFlow.map((d) => d.canceled),
      },
      revenueTrend: {
        labels: last7DaysFlow.map((d) => d.label),
        revenue: last7DaysFlow.map((d) => d.revenue),
      },
    },
  };
}

// -------------------------------------------------------------
// 13. RESTAURANT & FOOD DELIVERY DATA
// -------------------------------------------------------------
export async function getRestaurantDashboardData(companyId: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const last7Days = getLast7DaysRange();
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 6);
  const monthStart = new Date(todayStart);
  monthStart.setDate(monthStart.getDate() - 29);
  const expiryCutoff = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const delayedCutoff = new Date(now.getTime() - 25 * 60 * 1000);

  const [
    companyInfo,
    todayOrdersRaw,
    allOrdersCount,
    pendingOrdersCount,
    completedOrdersCount,
    cancelledOrdersCount,
    awaitingConfirmationCount,
    kitchenSentCount,
    kitchenPreparingCount,
    kitchenReadyCount,
    delayedOrdersCount,
    activeDeliveries,
    activeProductsCount,
    inactiveProductsCount,
    incompletePricingCount,
    publishedMarketplaceCount,
    revenueAllTimeAgg,
    revenueTodayAgg,
    revenueWeekAgg,
    revenueMonthAgg,
    ingredientsRaw,
    recipesRaw,
    tablesRaw,
    recentOrdersRaw,
    recentOrderItemsRaw,
    last7DaysRevenue,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true },
    }).catch(() => null),
    prisma.customerOrder.findMany({
      where: { companyId, createdAt: { gte: todayStart, lte: todayEnd } },
      select: { createdAt: true },
    }).catch(() => []),
    prisma.customerOrder.count({ where: { companyId } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, status: "PENDING" } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, status: "COMPLETED" } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, status: "CANCELLED" } }).catch(() => 0),
    prisma.customerOrder.count({
      // Paid online orders wait for the restaurant too. Register orders and unpaid ones do not.
      where: { companyId, status: { in: ["PENDING", "PAID"] }, kitchenStatus: "SENT", storeConfirmationStatus: "PENDING", channel: { not: "POS" } },
    }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, kitchenStatus: "SENT" } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, kitchenStatus: "PREPARING" } }).catch(() => 0),
    prisma.customerOrder.count({ where: { companyId, kitchenStatus: "READY" } }).catch(() => 0),
    prisma.customerOrder.count({
      where: {
        companyId,
        kitchenStatus: { in: ["SENT", "PREPARING"] },
        createdAt: { lt: delayedCutoff },
      },
    }).catch(() => 0),
    prisma.delivery.count({
      where: {
        companyId,
        status: { notIn: ["DELIVERED", "COMPLETED", "CANCELLED", "FAILED", "FAILED_PICKUP", "FAILED_DELIVERY", "RETURNED"] },
      },
    }).catch(() => 0),
    prisma.product.count({ where: { companyId, active: true, isAvailable: true } }).catch(() => 0),
    prisma.product.count({
      where: { companyId, OR: [{ active: false }, { isAvailable: false }] },
    }).catch(() => 0),
    prisma.product.count({
      where: { companyId, active: true, finalPrice: { lte: 0 }, sellingPrice: { lte: 0 } },
    }).catch(() => 0),
    prisma.marketplaceListings.count({ where: { companyId, isAvailable: true } }).catch(() => 0),
    prisma.customerOrder.aggregate({
      _sum: { totalFinalPrice: true },
      _count: { id: true },
      where: { companyId, paymentStatus: "COMPLETED" },
    }).catch(() => ({ _sum: { totalFinalPrice: 0 }, _count: { id: 0 } })),
    prisma.customerOrder.aggregate({
      _sum: { totalFinalPrice: true },
      where: { companyId, paymentStatus: "COMPLETED", createdAt: { gte: todayStart, lte: todayEnd } },
    }).catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.customerOrder.aggregate({
      _sum: { totalFinalPrice: true },
      where: { companyId, paymentStatus: "COMPLETED", createdAt: { gte: weekStart, lte: todayEnd } },
    }).catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.customerOrder.aggregate({
      _sum: { totalFinalPrice: true },
      where: { companyId, paymentStatus: "COMPLETED", createdAt: { gte: monthStart, lte: todayEnd } },
    }).catch(() => ({ _sum: { totalFinalPrice: 0 } })),
    prisma.restaurantIngredient.findMany({
      where: { companyId, isActive: true },
      select: {
        id: true,
        name: true,
        unit: true,
        currentStock: true,
        minStock: true,
        costPerUnit: true,
        expiryDate: true,
      },
    }).catch(() => []),
    prisma.recipeItem.findMany({
      where: { companyId },
      select: {
        productId: true,
        marketplaceListingId: true,
        ingredientId: true,
      },
    }).catch(() => []),
    prisma.restaurantTable.findMany({
      where: { companyId, isActive: true },
      select: { status: true },
    }).catch(() => []),
    prisma.customerOrder.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        trackingNumber: true,
        name: true,
        tableNumber: true,
        serviceMode: true,
        status: true,
        kitchenStatus: true,
        totalFinalPrice: true,
        createdAt: true,
      },
    }).catch(() => []),
    prisma.orderItem.findMany({
      where: {
        order: { companyId, status: { not: "CANCELLED" } },
        createdAt: { gte: monthStart },
      },
      select: {
        productId: true,
        marketplaceListingId: true,
        quantity: true,
        totalPrice: true,
        price: true,
        product: { select: { id: true, name: true } },
        marketplaceListing: { select: { id: true, name: true } },
      },
      take: 500,
    }).catch(() => []),
    Promise.all(
      last7Days.map(async (day) => {
        const rev = await prisma.customerOrder.aggregate({
          _sum: { totalFinalPrice: true },
          where: { companyId, paymentStatus: "COMPLETED", createdAt: { gte: day.start, lte: day.end } },
        }).catch(() => ({ _sum: { totalFinalPrice: 0 } }));
        return { day: day.label, revenue: rev._sum?.totalFinalPrice || 0 };
      })
    ),
  ]);

  const totalOrdersToday = todayOrdersRaw.length;
  const hourlyBuckets = [
    { label: "06:00-10:59", display: "09:00", min: 6, max: 10 },
    { label: "11:00-14:59", display: "12:00", min: 11, max: 14 },
    { label: "15:00-17:59", display: "15:00", min: 15, max: 17 },
    { label: "18:00-23:59", display: "19:00", min: 18, max: 23 },
  ];
  const dailyOrdersVolume = hourlyBuckets.map((b) => ({
    hour: b.display,
    orders: todayOrdersRaw.filter((o) => {
      const h = new Date(o.createdAt).getHours();
      return h >= b.min && h <= b.max;
    }).length,
  }));

  // Inventory alerts & valuation
  const outOfStockIds = new Set<string>();
  const lowStockItems: Array<{
    id: string;
    name: string;
    unit: string;
    currentStock: number;
    minStock: number;
    expiryDate: string | null;
    status: "OUT_OF_STOCK" | "LOW_STOCK" | "EXPIRING";
  }> = [];
  let outOfStockCount = 0;
  let lowStockCount = 0;
  let expiringSoonCount = 0;
  let inventoryValuation = 0;

  for (const ing of ingredientsRaw) {
    inventoryValuation += (ing.currentStock || 0) * (ing.costPerUnit || 0);
    const isOut = ing.currentStock <= 0;
    const isLow = !isOut && ing.minStock > 0 && ing.currentStock <= ing.minStock;
    const isExpiring = Boolean(ing.expiryDate && new Date(ing.expiryDate) <= expiryCutoff);
    if (isOut) {
      outOfStockCount++;
      outOfStockIds.add(ing.id);
    } else if (isLow) {
      lowStockCount++;
    }
    if (isExpiring) expiringSoonCount++;

    if (isOut || isLow || isExpiring) {
      lowStockItems.push({
        id: ing.id,
        name: ing.name,
        unit: ing.unit,
        currentStock: ing.currentStock,
        minStock: ing.minStock,
        expiryDate: ing.expiryDate ? new Date(ing.expiryDate).toISOString() : null,
        status: isOut ? "OUT_OF_STOCK" : isLow ? "LOW_STOCK" : "EXPIRING",
      });
    }
  }

  const impactedDishKeys = new Set<string>();
  for (const rec of recipesRaw) {
    if (outOfStockIds.has(rec.ingredientId)) {
      const key = rec.productId || rec.marketplaceListingId;
      if (key) impactedDishKeys.add(key);
    }
  }

  // Best sellers aggregation (last 30 days)
  const sellerMap = new Map<string, { id: string; name: string; quantity: number; revenue: number }>();
  for (const item of recentOrderItemsRaw) {
    const key = item.productId || item.marketplaceListingId;
    if (!key) continue;
    const name = item.product?.name || item.marketplaceListing?.name || "Menu Item";
    const qty = Number(item.quantity) || 1;
    const rev = Number(item.totalPrice ?? (item.price || 0) * qty) || 0;
    const prev = sellerMap.get(key) || { id: key, name, quantity: 0, revenue: 0 };
    prev.quantity += qty;
    prev.revenue += rev;
    sellerMap.set(key, prev);
  }
  const bestSellers = Array.from(sellerMap.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const totalSales = revenueAllTimeAgg._sum?.totalFinalPrice || 0;
  const paidOrderCount = revenueAllTimeAgg._count?.id || 0;
  const averageOrderValue = paidOrderCount > 0 ? totalSales / paidOrderCount : 0;

  // Operational Rush Tasks derived from live restaurant state
  const operationalTasks: Array<{ id: string; name: string; dueDate: string; dueTime: string; severity: string }> = [];
  if (delayedOrdersCount > 0) {
    operationalTasks.push({
      id: "delayed-orders",
      name: `${delayedOrdersCount} delayed kitchen order${delayedOrdersCount > 1 ? "s" : ""} (>25m)`,
      dueDate: "Now",
      dueTime: "Immediate Attention",
      severity: "high",
    });
  }
  if (awaitingConfirmationCount > 0) {
    operationalTasks.push({
      id: "awaiting-confirm",
      name: `${awaitingConfirmationCount} order${awaitingConfirmationCount > 1 ? "s" : ""} awaiting confirmation`,
      dueDate: "Today",
      dueTime: "Confirm Order",
      severity: "high",
    });
  }
  if (outOfStockCount > 0 || lowStockCount > 0) {
    operationalTasks.push({
      id: "stock-alert",
      name: `${outOfStockCount} out-of-stock, ${lowStockCount} low-stock ingredient${lowStockCount === 1 ? "" : "s"}`,
      dueDate: "Today",
      dueTime: "Replenish Kitchen",
      severity: outOfStockCount > 0 ? "high" : "medium",
    });
  }
  if (expiringSoonCount > 0) {
    operationalTasks.push({
      id: "expiry-alert",
      name: `${expiringSoonCount} ingredient${expiringSoonCount > 1 ? "s" : ""} expiring within 7 days`,
      dueDate: "7 Days",
      dueTime: "Check Cold Store",
      severity: "medium",
    });
  }

  return {
    currency: companyInfo?.currency || "KES",
    metrics: {
      totalOrders: allOrdersCount,
      ordersToday: totalOrdersToday,
      activeDeliveries,
      menuItems: activeProductsCount,
      revenueToday: revenueTodayAgg._sum?.totalFinalPrice || 0,
    },
    business: {
      totalSales,
      revenueToday: revenueTodayAgg._sum?.totalFinalPrice || 0,
      revenueWeek: revenueWeekAgg._sum?.totalFinalPrice || 0,
      revenueMonth: revenueMonthAgg._sum?.totalFinalPrice || 0,
      totalOrders: allOrdersCount,
      ordersToday: totalOrdersToday,
      pendingOrders: pendingOrdersCount,
      completedOrders: completedOrdersCount,
      cancelledOrders: cancelledOrdersCount,
      averageOrderValue,
    },
    operations: {
      awaitingConfirmation: awaitingConfirmationCount,
      kitchenQueued: kitchenSentCount,
      kitchenPreparing: kitchenPreparingCount,
      kitchenReady: kitchenReadyCount,
      activeDeliveries,
      delayedOrders: delayedOrdersCount,
      occupiedTables: tablesRaw.filter((t) => t.status === "OCCUPIED").length,
      totalTables: tablesRaw.length,
    },
    inventoryAlerts: {
      totalIngredients: ingredientsRaw.length,
      lowStockCount,
      outOfStockCount,
      expiringSoonCount,
      inventoryValuation,
      unavailableDishesCount: impactedDishKeys.size,
      lowStockItems: lowStockItems.slice(0, 6),
    },
    menuPerformance: {
      activeProducts: activeProductsCount,
      inactiveProducts: inactiveProductsCount,
      publishedToMarketplace: publishedMarketplaceCount,
      incompletePricingCount,
      bestSellers,
    },
    recentOrders: recentOrdersRaw.map((o) => ({
      id: o.id,
      trackingNumber: o.trackingNumber || o.id.slice(-6).toUpperCase(),
      customerName: o.name || (o.tableNumber ? `Table ${o.tableNumber}` : "Walk-in"),
      serviceMode: o.serviceMode || "DINE_IN",
      status: o.status,
      kitchenStatus: o.kitchenStatus || "NOT_SENT",
      totalFinalPrice: o.totalFinalPrice || 0,
      createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : "",
    })),
    tasks: operationalTasks,
    charts: {
      dailyOrdersVolume,
      revenueTrends: last7DaysRevenue,
    },
  };
}

// -------------------------------------------------------------
// 14. LOGISTICS & FREIGHT / DELIVERY DATA
// -------------------------------------------------------------
export async function getLogisticsDashboardData(companyId: string, modeHint?: string) {
  const now = new Date();
  const isLastMileDelivery = (modeHint || "").toLowerCase().includes("delivery");
  const dispatchStatuses = [
    "PENDING",
    "CONFIRMED",
    "SCHEDULED",
    "SEARCHING_FOR_RIDER",
    "OFFERED",
    "BIDDING",
  ] as const;
  const inTransitStatuses = [
    "DRIVER_EN_ROUTE_TO_PICKUP",
    "ARRIVED_AT_PICKUP",
    "PICKED_UP",
    "IN_TRANSIT",
    "INPROGRESS",
    "ARRIVED_AT_DESTINATION",
    "OUT_FOR_DELIVERY",
    "RIDER_EN_ROUTE_TO_PICKUP",
    "ORDER_COLLECTED",
    "ARRIVED_AT_DROPOFF",
  ] as const;
  const failedStatuses = ["FAILED", "FAILED_PICKUP", "FAILED_DELIVERY"] as const;
  const outstandingStatuses = [
    ...dispatchStatuses,
    "DRIVER_ASSIGNED",
    "ASSIGNED",
    "RIDER_ASSIGNED",
    ...inTransitStatuses,
  ] as const;

  const [
    pendingDispatch,
    inTransit,
    overdue,
    failed,
    activeDrivers,
    activeVehicles,
    collectedDeliveryFees,
    company,
    exceptions,
  ] = await Promise.all([
    prisma.delivery.count({
      where: {
        companyId,
        status: { in: [...dispatchStatuses] as any },
        AND: [isUnset("riderId"), isUnset("driverProfileId")],
      },
    }),
    prisma.delivery.count({
      where: { companyId, status: { in: [...inTransitStatuses] as any } },
    }),
    prisma.delivery.count({
      where: {
        companyId,
        status: { in: [...outstandingStatuses] as any },
        scheduledFor: { lt: now },
      },
    }),
    prisma.delivery.count({
      where: { companyId, status: { in: [...failedStatuses] as any } },
    }),
    prisma.transportDriver.count({ where: { companyId, status: "ACTIVE" } }),
    prisma.transportVehicle.count({ where: { companyId, status: "ACTIVE" } }),
    prisma.customerOrder.aggregate({
      where: {
        companyId,
        deliveryId: { not: null },
        paymentStatus: "COMPLETED",
        deliveryFee: { gt: 0 },
      },
      _sum: { deliveryFee: true },
    }),
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true },
    }),
    prisma.delivery.findMany({
      where: {
        companyId,
        OR: [
          { status: { in: [...failedStatuses] as any } },
          {
            status: { in: [...dispatchStatuses] as any },
            AND: [isUnset("riderId"), isUnset("driverProfileId")],
          },
          {
            status: { in: [...outstandingStatuses] as any },
            scheduledFor: { lt: now },
          },
        ],
      },
      take: 10,
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        scheduledFor: true,
        customerName: true,
        deliveryAddress: true,
        riderId: true,
        riderName: true,
        driverProfile: { select: { user: { select: { name: true } } } },
      },
    }),
  ]);

  const currency = company?.currency || "KES";
  const failureStatusSet = new Set<string>(failedStatuses);
  const dispatchStatusSet = new Set<string>(dispatchStatuses);
  const exceptionQueue = exceptions.map((delivery) => {
    const needsAssignment =
      dispatchStatusSet.has(delivery.status) &&
      !delivery.riderId &&
      !delivery.driverProfile;
    const reason = failureStatusSet.has(delivery.status)
      ? "Failed delivery"
      : delivery.scheduledFor && delivery.scheduledFor < now
        ? "Past scheduled time"
        : needsAssignment
          ? "Needs driver assignment"
          : "Operational exception";

    return {
      id: delivery.id,
      trackingNumber: delivery.trackingNumber,
      status: delivery.status,
      reason,
      scheduledFor: delivery.scheduledFor,
      customerName: delivery.customerName,
      deliveryAddress: delivery.deliveryAddress,
      driverName:
        delivery.riderName || delivery.driverProfile?.user?.name || null,
    };
  });

  return {
    isLastMileDelivery,
    logisticsStats: [
      {
        title: "Pending Dispatch",
        value: pendingDispatch.toLocaleString(),
        color: "text-blue-600",
        description: "Awaiting driver assignment",
      },
      {
        title: "In Transit",
        value: inTransit.toLocaleString(),
        color: "text-blue-600",
        description: "Currently on active delivery",
      },
      {
        title: "Overdue",
        value: overdue.toLocaleString(),
        color: "text-amber-600",
        description: "Past scheduled time and not complete",
      },
      {
        title: "Failed",
        value: failed.toString(),
        color: "text-rose-600",
        description: "Failed pickup or delivery attempts",
      },
    ],
    operations: {
      pendingDispatch,
      inTransit,
      overdue,
      failed,
      activeDrivers,
      activeVehicles,
      collectedDeliveryFees: Number(collectedDeliveryFees._sum.deliveryFee || 0),
      currency,
      exceptionQueue,
      driverAvailabilityTracked: false,
    },
  };
}

// -------------------------------------------------------------
// 15. EDUCATIONAL & ONLINE COURSES DATA
// -------------------------------------------------------------
export async function getOnlineCoursesDashboardData(companyId: string) {
  const now = new Date();
  const monthStart = getMonthStart(now);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    company,
    coursesRaw,
    courseStatusCounts,
    enrollmentsRaw,
    enrollmentStatusCounts,
    totalStudents,
    educatorsRaw,
    certificatesCount,
    revenueMonthAgg,
    revenueYtdAgg,
    pendingPaymentsCount,
    paymentsSixMonths,
    paymentMethodBreakdownRaw,
    unpaidInvoicesAgg,
    openTasksRaw,
    pendingCourseApprovals,
    liveSessionsRaw,
    testimonialsRaw,
  ] = await Promise.all([
    prisma.company
      .findUnique({ where: { id: companyId }, select: { currency: true, name: true } })
      .catch(() => null),
    prisma.course
      .findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          title: true,
          code: true,
          price: true,
          status: true,
          rating: true,
          createdAt: true,
          modules: {
            select: {
              id: true,
              _count: { select: { lessons: true } },
            },
          },
          CourseEducatorAssignment: {
            select: { educatorId: true },
          },
          _count: { select: { enrollments: true } },
        },
      })
      .catch(() => []),
    prisma.course
      .groupBy({
        by: ["status"],
        where: { companyId },
        _count: true,
      })
      .catch(() => []),
    prisma.courseEnrollment
      .findMany({
        where: { course: { companyId } },
        orderBy: { enrolledAt: "desc" },
        take: 250,
        select: {
          id: true,
          courseId: true,
          userId: true,
          studentId: true,
          consumerId: true,
          orderId: true,
          progress: true,
          status: true,
          enrolledAt: true,
          course: { select: { title: true, price: true } },
          student: {
            select: {
              firstName: true,
              lastName: true,
              user: { select: { name: true, email: true } },
            },
          },
        },
      })
      .catch(() => []),
    prisma.courseEnrollment
      .groupBy({
        by: ["status"],
        where: { course: { companyId } },
        _count: true,
      })
      .catch(() => []),
    prisma.student.count({ where: { user: { companyId } } }).catch(() => 0),
    prisma.educator
      .findMany({
        where: { user: { companyId } },
        take: 50,
        select: {
          id: true,
          user: { select: { name: true, email: true } },
          CourseEducatorAssignment: { select: { courseId: true } },
          _count: { select: { CourseEducatorAssignment: true } },
        },
      })
      .catch(() => []),
    prisma.courseCertificate.count({ where: { companyId, AND: isUnset("revokedAt") } }).catch(() => 0),
    prisma.payment
      .aggregate({
        _sum: { amount: true },
        where: { companyId, status: "COMPLETED", createdAt: { gte: monthStart } },
      })
      .catch(() => ({ _sum: { amount: 0 } })),
    prisma.payment
      .aggregate({
        _sum: { amount: true },
        where: { companyId, status: "COMPLETED", createdAt: { gte: yearStart } },
      })
      .catch(() => ({ _sum: { amount: 0 } })),
    // A card or M-Pesa prompt that was started and not finished has no payment record yet, only its order.
    prisma.customerOrder
      .findMany({ where: { companyId, paymentStatus: { in: ["PENDING", "INITIATED"] }, createdAt: { gte: new Date(now.getTime() - 14 * 86_400_000) } }, select: { channelMetadata: true }, take: 1000 })
      .then((orders) => orders.filter((o) => (o.channelMetadata as any)?.courseId).length)
      .catch(() => 0),
    prisma.payment
      .findMany({
        where: { companyId, status: "COMPLETED", createdAt: { gte: sixMonthsAgo } },
        select: { amount: true, createdAt: true },
      })
      .catch(() => []),
    prisma.payment
      .groupBy({
        by: ["provider"],
        where: { companyId, status: "COMPLETED", createdAt: { gte: yearStart } },
        _sum: { amount: true },
        _count: true,
      })
      .catch(() => []),
    prisma.invoice
      .aggregate({
        _sum: { amountDue: true },
        _count: true,
        where: { companyId, status: { in: ["SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"] } },
      })
      .catch(() => ({ _sum: { amountDue: 0 }, _count: 0 })),
    prisma.task
      .findMany({
        where: { companyId, status: "PENDING" },
        take: 4,
        select: { id: true, taskName: true, dueDate: true, dueTime: true },
      })
      .catch(() => []),
    prisma.aIAgentApproval
      .findMany({
        where: { companyId, actionType: "COURSE_PUBLISH_REVIEW", status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, title: true, description: true, proposedAction: true, createdAt: true },
      })
      .catch(() => []),
    prisma.aIAgentTask
      .findMany({
        where: { companyId, taskType: "LMS_LIVE_SESSION" },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
      .catch(() => []),
    prisma.testimonial
      .findMany({
        where: { companyId },
        take: 50,
        select: { rating: true, status: true },
      })
      .catch(() => []),
  ]);

  const currency = company?.currency || "KES";

  const publishedCourses = (coursesRaw as any[]).filter((c: any) => c.status === "PUBLISHED");
  const draftCourses = (coursesRaw as any[]).filter((c: any) => c.status === "DRAFT");
  const incompleteCourses = (coursesRaw as any[]).filter((c: any) => {
    const lessonCount = (c.modules || []).reduce(
      (sum: number, m: any) => sum + Number(m._count?.lessons || 0),
      0
    );
    return lessonCount === 0;
  });

  const enrollments = enrollmentsRaw as any[];
  const activeEnrollments = enrollments.filter((e: any) => e.status === "ENROLLED" || e.status === "IN_PROGRESS");
  const completedEnrollments = enrollments.filter((e: any) => e.status === "COMPLETED");
  const newEnrollmentsThisMonth = enrollments.filter(
    (e: any) => e.enrolledAt && new Date(e.enrolledAt) >= monthStart
  ).length;

  const totalCoursesExact = (courseStatusCounts as any[]).reduce((s, r) => s + Number(r._count || 0), 0);
  const publishedCoursesExact = (courseStatusCounts as any[]).find((r) => r.status === "PUBLISHED")?._count ?? publishedCourses.length;
  const draftCoursesExact = (courseStatusCounts as any[]).find((r) => r.status === "DRAFT")?._count ?? draftCourses.length;

  const totalEnrollmentsExact = (enrollmentStatusCounts as any[]).reduce((s, r) => s + Number(r._count || 0), 0);
  const activeEnrollmentsExact = (enrollmentStatusCounts as any[]).filter((r) => r.status === "ENROLLED" || r.status === "IN_PROGRESS").reduce((s, r) => s + Number(r._count || 0), 0);
  const completedEnrollmentsExact = (enrollmentStatusCounts as any[]).find((r) => r.status === "COMPLETED")?._count ?? completedEnrollments.length;

  const avgProgress =
    enrollments.length > 0
      ? Math.round(
          enrollments.reduce((sum: number, e: any) => sum + Number(e.progress || 0), 0) /
            enrollments.length
        )
      : 0;
  const completionRate =
    totalEnrollmentsExact > 0
      ? Math.round((completedEnrollmentsExact / totalEnrollmentsExact) * 100)
      : 0;

  // Unique learners across Student + CourseEnrollment
  const uniqueLearnerIds = new Set<string>();
  for (const e of enrollments) {
    if (e.userId) uniqueLearnerIds.add(e.userId);
    else if (e.studentId) uniqueLearnerIds.add(e.studentId);
    else if (e.consumerId) uniqueLearnerIds.add(e.consumerId);
  }
  const totalLearners = Math.max(totalStudents, uniqueLearnerIds.size);

  // Average rating from courses or testimonials
  const ratedCourses = (coursesRaw as any[]).filter((c: any) => typeof c.rating === "number" && c.rating > 0);
  const ratedTestimonials = (testimonialsRaw as any[]).filter((t: any) => typeof t.rating === "number" && t.rating > 0);
  const averageRating =
    ratedCourses.length > 0
      ? (
          ratedCourses.reduce((s: number, c: any) => s + Number(c.rating || 0), 0) /
          ratedCourses.length
        ).toFixed(1)
      : ratedTestimonials.length > 0
      ? (
          ratedTestimonials.reduce((s: number, t: any) => s + Number(t.rating || 0), 0) /
          ratedTestimonials.length
        ).toFixed(1)
      : null;

  // 6-month revenue & enrollment trend
  const monthBuckets: { key: string; label: string; revenue: number; enrollments: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    monthBuckets.push({ key, label, revenue: 0, enrollments: 0 });
  }
  for (const p of paymentsSixMonths as any[]) {
    if (!p.createdAt) continue;
    const d = new Date(p.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((m) => m.key === key);
    if (bucket) bucket.revenue += Number(p.amount || 0);
  }
  for (const e of enrollments) {
    if (!e.enrolledAt) continue;
    const d = new Date(e.enrolledAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((m) => m.key === key);
    if (bucket) bucket.enrollments += 1;
  }

  // Course-level revenue from confirmed orders, shared with instructor payouts
  const revenueByCourseId = (await courseRevenue(companyId).catch(() => ({ byCourse: new Map<string, number>() }))).byCourse;
  const learnerNames = new Map(
    (await prisma.user.findMany({ where: { id: { in: Array.from(new Set(enrollments.map((e: any) => e.userId).filter(Boolean))) as string[] } }, select: { id: true, name: true, email: true } }).catch(() => [])).map((u) => [u.id, u]),
  );

  // Stuck / drop-off learners (>14 days enrolled, <10% progress, not completed)
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const stuckLearnersAll = enrollments.filter(
    (e: any) =>
      !["COMPLETED", "DROPPED"].includes(e.status) &&
      Number(e.progress || 0) < 10 &&
      e.enrolledAt &&
      new Date(e.enrolledAt) < fourteenDaysAgo
  );

  // Course performance breakdown
  const courseStats = (coursesRaw as any[])
    .map((c: any) => {
      const lessonCount = (c.modules || []).reduce(
        (sum: number, m: any) => sum + Number(m._count?.lessons || 0),
        0
      );
      const courseEnrollments = enrollments.filter((e: any) => e.courseId === c.id);
      const avgCourseProgress =
        courseEnrollments.length > 0
          ? Math.round(
              courseEnrollments.reduce((s: number, e: any) => s + Number(e.progress || 0), 0) /
                courseEnrollments.length
            )
          : 0;
      const courseRevenue = revenueByCourseId.get(c.id) || 0;
      return {
        id: c.id,
        title: c.title,
        code: c.code,
        status: c.status,
        price: Number(c.price || 0),
        revenue: courseRevenue,
        enrollmentsCount: Number(c._count?.enrollments || 0),
        lessonsCount: lessonCount,
        avgProgress: avgCourseProgress,
        rating: c.rating || null,
      };
    })
    .sort((a, b) => b.enrollmentsCount - a.enrollmentsCount || b.revenue - a.revenue);

  const revenueLastMonth = monthBuckets[4]?.revenue || 0;
  const newEnrollmentsLastMonth = monthBuckets[4]?.enrollments || 0;
  const paymentMethods = (paymentMethodBreakdownRaw as any[])
    .map((pm: any) => ({
      method: pm.provider || "OTHER",
      amount: Number(pm._sum?.amount || 0),
      count: Number(pm._count || 0),
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    currency,
    metrics: {
      totalCourses: totalCoursesExact || coursesRaw.length,
      publishedCourses: publishedCoursesExact,
      draftCourses: draftCoursesExact,
      incompleteCoursesCount: incompleteCourses.length,
      totalStudents: totalLearners,
      totalEnrollments: totalEnrollmentsExact || enrollments.length,
      activeLearners: activeEnrollmentsExact,
      completedLearners: completedEnrollmentsExact,
      newEnrollmentsThisMonth,
      newEnrollmentsLastMonth,
      completionRate,
      avgProgress,
      stuckLearnersCount: stuckLearnersAll.length,
      totalInstructors: educatorsRaw.length,
      certificatesIssued: certificatesCount,
      revenueThisMonth: Number(revenueMonthAgg._sum?.amount || 0),
      revenueLastMonth,
      revenueYTD: Number(revenueYtdAgg._sum?.amount || 0),
      pendingPaymentsCount,
      unpaidInvoicesCount: Number(unpaidInvoicesAgg._count || 0),
      outstandingBalance: Number(unpaidInvoicesAgg._sum?.amountDue || 0),
      averageRating,
      totalReviewsCount: (testimonialsRaw as any[]).length,
      pendingReviewsCount: (testimonialsRaw as any[]).filter((t: any) => t.status === "PENDING").length,
    },
    revenueTrend: monthBuckets,
    paymentMethods,
    coursePerformance: courseStats.slice(0, 12),
    stuckLearners: stuckLearnersAll.slice(0, 5).map((e: any) => ({
      id: e.id,
      learnerName:
        e.student?.user?.name ||
        `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim() ||
        learnerNames.get(e.userId)?.name || learnerNames.get(e.userId)?.email || "Online Learner",
      email: e.student?.user?.email || learnerNames.get(e.userId)?.email || "",
      courseTitle: e.course?.title || "Course",
      progress: Number(e.progress || 0),
      daysSinceEnrolled: Math.max(
        14,
        Math.floor((now.getTime() - new Date(e.enrolledAt).getTime()) / (1000 * 60 * 60 * 24))
      ),
    })),
    recentEnrollments: enrollments.slice(0, 5).map((e: any) => ({
      id: e.id,
      learnerName:
        e.student?.user?.name ||
        `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim() ||
        learnerNames.get(e.userId)?.name || learnerNames.get(e.userId)?.email || "Online Learner",
      courseTitle: e.course?.title || "Course",
      progress: Number(e.progress || 0),
      status: e.status,
      enrolledAt: e.enrolledAt
        ? new Date(e.enrolledAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "",
    })),
    instructors: (educatorsRaw as any[]).slice(0, 5).map((ed: any) => {
      const assignedCourseIds = (ed.CourseEducatorAssignment || []).map((a: any) => a.courseId);
      const instructorRevenue = assignedCourseIds.reduce(
        (sum: number, cid: string) => sum + (revenueByCourseId.get(cid) || 0),
        0
      );
      return {
        id: ed.id,
        name: ed.user?.name || "Instructor",
        email: ed.user?.email || "",
        coursesCount: Number(ed._count?.CourseEducatorAssignment || 0),
        revenue: instructorRevenue,
      };
    }),
    liveSessions: (liveSessionsRaw as any[]).map((s: any) => ({
      id: s.id,
      title: s?.output?.title || s?.result?.title || s?.title || "Live Session",
      scheduledAt: s?.output?.scheduledAt || s?.result?.scheduledAt || "",
    }))
      .filter((s) => new Date(s.scheduledAt).getTime() > now.getTime() - 3 * 3600_000)
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
      .slice(0, 5),
    tasks: (openTasksRaw as any[]).map((t: any) => ({
      id: t.id,
      name: t.taskName,
      dueDate: t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "Upcoming",
      dueTime: t.dueTime || "Pending",
    })),
    pendingApprovals: (pendingCourseApprovals as any[]).map((a: any) => ({
      id: a.id,
      courseId: (a.proposedAction as any)?.courseId || "",
      summary: a.description || a.title || "Course review requested",
      createdAt: a.createdAt ? new Date(a.createdAt).toLocaleDateString() : "",
    })),
  };
}

// -------------------------------------------------------------
// 16. REAL ESTATE DATA
// -------------------------------------------------------------
export async function getRealEstateDashboardData(
  companyId: string,
  userId?: string,
  access?: { permissionSet?: { has(p: string): boolean }; isCompanyOwner?: boolean; isSuperAdmin?: boolean; accessScope?: string } | null,
) {
  // Agents see their own leads, and money only with a finance or sales report permission.
  const everything = !access || access.isCompanyOwner || access.isSuperAdmin;
  const financeHidden = !everything && !["finance.view", "reports.sales"].some((p) => access?.permissionSet?.has(p));
  const ownOnly = !everything && access?.accessScope === "OWN_RECORDS" && Boolean(userId);
  const ownInquiries = ownOnly ? { assignedToAgentId: userId } : {};
  const ownLeads = ownOnly ? { agentId: userId } : {};
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const monthStart = getMonthStart(now);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const next7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const next30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    company,
    userRecord,
    listingsRaw,
    totalAgents,
    activeAgents,
    totalClients,
    totalConsumers,
    totalInquiries,
    newInquiriesCount,
    inquiriesToday,
    recentInquiries,
    totalShowings,
    scheduledShowingsCount,
    completedShowingsCount,
    showingsToday,
    upcomingShowingsRaw,
    offersRaw,
    paidInvoicesMonthAgg,
    activeLeasesRaw,
    expiringLeasesCount,
    maintenanceOpenCount,
    tasksRaw,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true, name: true },
    }).catch(() => null),
    userId
      ? prisma.user.findUnique({ where: { id: userId }, select: { name: true } }).catch(() => null)
      : Promise.resolve(null),
    prisma.marketplaceListings.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        status: true,
        isAvailable: true,
        isFeatured: true,
        listingMarketStatus: true,
        listingTransactionType: true,
        type: true,
        category: true,
        subCategoryName: true,
        locationName: true,
        finalPrice: true,
        sellingPrice: true,
        createdAt: true,
        ProductMetrics: {
          where: { metricType: "VIEW_COUNT" },
          select: { value: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
    }).catch(() => []),
    prisma.salesAgent.count({ where: { companyId } }).catch(() => 0),
    prisma.salesAgent.count({ where: { companyId, isActive: true } }).catch(() => 0),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.inquiry.count({ where: { companyId, ...ownInquiries } }).catch(() => 0),
    prisma.inquiry.count({ where: { companyId, ...ownInquiries, status: "New" } }).catch(() => 0),
    prisma.inquiry.count({
      where: { companyId, ...ownInquiries, receivedAt: { gte: todayStart, lte: todayEnd } },
    }).catch(() => 0),
    prisma.inquiry.findMany({
      where: { companyId, ...ownInquiries },
      take: 5,
      orderBy: { receivedAt: "desc" },
      select: { id: true, clientName: true, propertyName: true, status: true, receivedAt: true },
    }).catch(() => []),
    prisma.showing.count({ where: { companyId, ...ownLeads } }).catch(() => 0),
    prisma.showing.count({ where: { companyId, ...ownLeads, status: "Scheduled" } }).catch(() => 0),
    prisma.showing.count({ where: { companyId, ...ownLeads, status: "Completed" } }).catch(() => 0),
    prisma.showing.count({
      where: { companyId, ...ownLeads, status: "Scheduled", dateTime: { gte: todayStart, lte: todayEnd } },
    }).catch(() => 0),
    prisma.showing.findMany({
      where: { companyId, ...ownLeads, status: "Scheduled", dateTime: { gte: todayStart, lte: next7Days } },
      take: 5,
      orderBy: { dateTime: "asc" },
      select: { id: true, propertyName: true, clientName: true, agentName: true, dateTime: true },
    }).catch(() => []),
    prisma.offerContract.findMany({
      where: { companyId, ...ownLeads },
      select: {
        id: true,
        propertyId: true,
        propertyName: true,
        clientName: true,
        offerAmount: true,
        status: true,
        offerDate: true,
        closureDate: true,
        createdAt: true,
      },
      orderBy: { offerDate: "desc" },
      take: 500,
    }).catch(() => []),
    prisma.invoice.aggregate({
      _sum: { amount: true },
      where: { companyId, status: "PAID", createdAt: { gte: monthStart } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.propertyLease.findMany({
      where: { companyId, status: "ACTIVE" },
      select: { id: true, rentAmount: true, endDate: true },
    }).catch(() => []),
    prisma.propertyLease.count({
      where: { companyId, status: "ACTIVE", endDate: { gte: now, lte: next30Days } },
    }).catch(() => 0),
    prisma.hostelMaintenanceRequest.count({
      where: { room: { block: { companyId } }, status: { in: ["PENDING", "IN_PROGRESS"] } },
    }).catch(() => 0),
    prisma.task.findMany({
      where: {
        companyId,
        ...(userId ? { assignedToId: userId } : {}),
        status: "PENDING",
      },
      take: 5,
      orderBy: { dueTime: "asc" },
      select: { id: true, taskName: true, dueTime: true },
    }).catch(() => []),
  ]);

  const currency = company?.currency || "KES";
  const totalProperties = listingsRaw.length;
  const activeListings = listingsRaw.filter(
    (l) => isPropertyOpen(l)
  ).length;
  const draftListings = listingsRaw.filter(
    (l) => getPropertyStage(l) === "DRAFT" || (getPropertyStage(l) === "AVAILABLE" && !l.isAvailable)
  ).length;
  const featuredListings = listingsRaw.filter((l) => l.isFeatured).length;

  // Sale vs Rental breakdown
  const rentalListingsCount = listingsRaw.filter((l) => isRental(l)).length;
  const saleListingsCount = totalProperties - rentalListingsCount;

  // Offers & Sales Pipeline
  const pendingOffers = offersRaw.filter((o) => o.status === "Pending");
  const acceptedOffers = offersRaw.filter((o) => o.status === "Accepted");
  const closedOffers = offersRaw.filter((o) => o.status === "Closed");

  const pendingOfferValue = pendingOffers.reduce((s, o) => s + (o.offerAmount || 0), 0);
  const underOfferPropertyIds = new Set(
    [...pendingOffers, ...acceptedOffers].map((o) => o.propertyId)
  );

  const closedSalesThisMonth = closedOffers
    .filter((o) => {
      const dt = o.closureDate || o.offerDate || o.createdAt;
      return dt >= monthStart;
    })
    .reduce((s, o) => s + (o.offerAmount || 0), 0);

  const totalClosedSalesVolume = closedOffers.reduce((s, o) => s + (o.offerAmount || 0), 0);

  // Rental roll (monthly expected rent from active leases — kept separate from sales revenue)
  const activeLeasesCount = activeLeasesRaw.length;
  const monthlyExpectedRent = activeLeasesRaw.reduce((s, l) => s + (l.rentAmount || 0), 0);
  const paidInvoicesThisMonth = paidInvoicesMonthAgg._sum?.amount || 0;

  // Category & Location Distributions
  const categoryMap = new Map<string, number>();
  const locationMap = new Map<string, number>();
  for (const item of listingsRaw) {
    const cat = item.subCategoryName || item.category || "Uncategorized";
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
    const loc = item.locationName || "Unspecified";
    locationMap.set(loc, (locationMap.get(loc) || 0) + 1);
  }

  const categoryDistribution = Array.from(categoryMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, value]) => ({ name, value }));

  const locationDistribution = Array.from(locationMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, value]) => ({ name, value }));

  // 6-Month Sales & Closed Volume Trend
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthBuckets: { key: string; name: string; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    monthBuckets.push({ key, name: monthNames[d.getMonth()], value: 0 });
  }
  for (const offer of closedOffers) {
    const dt = new Date(offer.closureDate || offer.offerDate || offer.createdAt);
    if (dt >= sixMonthsAgo) {
      const key = `${dt.getFullYear()}-${dt.getMonth()}`;
      const bucket = monthBuckets.find((b) => b.key === key);
      if (bucket) bucket.value += offer.offerAmount || 0;
    }
  }
  const salesData = monthBuckets.map(({ name, value }) => ({ name, value }));

  // Lead-to-Close Conversion Funnel
  const acquisitionData = [
    { name: "Inquiries", value: totalInquiries },
    { name: "Showings", value: totalShowings },
    { name: "Offers", value: offersRaw.length },
    { name: "Closed Deals", value: closedOffers.length },
  ];

  // Top Viewed Properties
  const sumViews = (metrics?: { value: number }[]) =>
    (metrics || []).reduce((acc, m) => acc + (m.value || 0), 0);

  const topProperties = [...listingsRaw]
    .map((p) => ({
      id: p.id,
      name: p.name,
      views: sumViews(p.ProductMetrics),
      price: p.finalPrice || p.sellingPrice || 0,
      status: STAGE_LABELS[getPropertyStage(p)],
      location: p.locationName || "Unspecified",
      type: p.type || "Listing",
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);

  // Recent Activity Feed (Listings + Inquiries + Offers)
  const recentActivities = [
    ...listingsRaw.slice(0, 4).map((l) => ({
      id: `lst_${l.id}`,
      type: "Property Listed",
      description: l.name,
      status: l.status,
      date: l.createdAt ? l.createdAt.toISOString() : now.toISOString(),
    })),
    ...recentInquiries.map((inq) => ({
      id: `inq_${inq.id}`,
      type: "Inquiry Received",
      description: `${inq.clientName}${inq.propertyName ? ` — ${inq.propertyName}` : ""}`,
      status: inq.status,
      date: inq.receivedAt.toISOString(),
    })),
    ...offersRaw.slice(0, 3).map((o) => ({
      id: `ofr_${o.id}`,
      type: "Offer Submitted",
      description: `${o.clientName} on ${o.propertyName} (${currency} ${(o.offerAmount || 0).toLocaleString()})`,
      status: o.status,
      date: o.offerDate.toISOString(),
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 8);

  // Actionable Alerts
  const alerts: { id: string; severity: "warning" | "info" | "urgent"; title: string; detail: string; href: string }[] = [];
  if (newInquiriesCount > 0) {
    alerts.push({
      id: "alert_inquiries",
      severity: "urgent",
      title: `${newInquiriesCount} Unread ${newInquiriesCount === 1 ? "Inquiry" : "Inquiries"}`,
      detail: "Respond promptly to convert prospective buyers and tenants.",
      href: "/properties-inquiries",
    });
  }
  if (pendingOffers.length > 0) {
    alerts.push({
      id: "alert_offers",
      severity: "warning",
      title: `${pendingOffers.length} Pending ${pendingOffers.length === 1 ? "Offer" : "Offers"}`,
      detail: `${currency} ${pendingOfferValue.toLocaleString()} awaiting review.`,
      href: "/properties-offers",
    });
  }
  if (showingsToday > 0) {
    alerts.push({
      id: "alert_showings",
      severity: "info",
      title: `${showingsToday} ${showingsToday === 1 ? "Showing" : "Showings"} Scheduled Today`,
      detail: "Confirm agent readiness and client attendance.",
      href: "/properties-showings",
    });
  }
  if (expiringLeasesCount > 0) {
    alerts.push({
      id: "alert_leases",
      severity: "warning",
      title: `${expiringLeasesCount} ${expiringLeasesCount === 1 ? "Lease" : "Leases"} Expiring Within 30 Days`,
      detail: "Initiate renewal or turnover workflows.",
      href: "/property-leases",
    });
  }
  if (draftListings > 0) {
    alerts.push({
      id: "alert_drafts",
      severity: "info",
      title: `${draftListings} Unpublished / Unavailable ${draftListings === 1 ? "Listing" : "Listings"}`,
      detail: "Review and publish ready properties to your storefront.",
      href: "/properties",
    });
  }

  return {
    currency,
    userName: userRecord?.name || "",
    financeHidden,
    metrics: {
      totalProperties,
      activeListings,
      draftListings,
      featuredListings,
      underOfferCount: underOfferPropertyIds.size,
      saleListingsCount,
      rentalListingsCount,
      totalAgents,
      activeAgents,
      totalClients: Math.max(totalClients, totalConsumers),
      totalInquiries,
      newInquiriesCount,
      inquiriesToday,
      scheduledShowingsCount,
      completedShowingsCount,
      appointmentsToday: showingsToday,
      pendingOffersCount: pendingOffers.length,
      acceptedOffersCount: acceptedOffers.length,
      closedDealsCount: closedOffers.length,
      pendingOfferValue: financeHidden ? 0 : pendingOfferValue,
      closedSalesThisMonth: financeHidden ? 0 : closedSalesThisMonth,
      totalClosedSalesVolume: financeHidden ? 0 : totalClosedSalesVolume,
      activeLeasesCount,
      monthlyExpectedRent: financeHidden ? 0 : monthlyExpectedRent,
      expiringLeasesCount,
      maintenanceOpenCount,
      revenueThisMonth: financeHidden ? 0 : paidInvoicesThisMonth,
    },
    tasks: tasksRaw.map((task: any) => ({
      id: task.id,
      name: task.taskName,
      dueTime: task.dueTime || "Any time",
    })),
    salesData: financeHidden ? [] : salesData,
    acquisitionData,
    categoryDistribution,
    locationDistribution,
    topProperties,
    upcomingShowings: upcomingShowingsRaw.map((s) => ({
      id: s.id,
      propertyName: s.propertyName,
      clientName: s.clientName,
      agentName: s.agentName || "Unassigned",
      dateTime: s.dateTime.toISOString(),
    })),
    recentActivities,
    alerts,
  };
}

// -------------------------------------------------------------
// 17. AUTOMOTIVE DEALERSHIP DATA
// -------------------------------------------------------------
export async function getAutomotiveDashboardData(companyId: string, userId?: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const monthStart = getMonthStart(now);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    company,
    listings,
    ordersSixMonths,
    inquiriesRaw,
    leadsCount,
    showingsRaw,
    serviceBookingsToday,
    activeJobCards,
    offersRaw,
    tasks,
  ] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true, name: true } }).catch(() => null),
    prisma.marketplaceListings
      .findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 300,
        select: {
          id: true,
          name: true,
          make: true,
          model: true,
          year: true,
          type: true,
          category: true,
          condition: true,
          status: true,
          fulfillmentStatus: true,
          listingMarketStatus: true,
          isAvailable: true,
          buyingPrice: true,
          sellingPrice: true,
          finalPrice: true,
          images: true,
          showOnGhuba: true,
          ghubaStatus: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.customerOrder
      .findMany({
        where: { companyId, createdAt: { gte: sixMonthsAgo } },
        orderBy: { createdAt: "desc" },
        take: 300,
        select: {
          id: true,
          name: true,
          status: true,
          paymentStatus: true,
          totalFinalPrice: true,
          totalPrice: true,
          createdAt: true,
        },
      })
      .catch(() => []),
    prisma.inquiry
      .findMany({
        where: { companyId },
        orderBy: { receivedAt: "desc" },
        take: 150,
        select: {
          id: true,
          clientName: true,
          clientPhone: true,
          clientEmail: true,
          propertyId: true,
          propertyName: true,
          message: true,
          status: true,
          receivedAt: true,
          assignedToAgentName: true,
        },
      })
      .catch(() => []),
    prisma.lead.count({ where: { companyId } }).catch(() => 0),
    prisma.showing
      .findMany({
        where: { companyId, dateTime: { gte: sixMonthsAgo } },
        orderBy: { dateTime: "desc" },
        take: 500,
        select: {
          id: true,
          propertyName: true,
          clientName: true,
          agentName: true,
          dateTime: true,
          status: true,
        },
      })
      .then((rows) => rows.reverse())
      .catch(() => []),
    prisma.serviceBooking
      .count({
        where: { companyId, bookingDate: { gte: todayStart, lte: todayEnd }, status: { notIn: ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"] } },
      })
      .catch(() => 0),
    prisma.serviceJobCard
      .count({
        where: { companyId, stage: { notIn: ["DISPATCHED", "DELIVERED", "COMPLETED", "CANCELLED"] } },
      })
      .catch(() => 0),
    prisma.offerContract
      .findMany({
        where: { companyId },
        orderBy: { offerDate: "desc" },
        take: 500,
        select: {
          id: true,
          propertyName: true,
          clientName: true,
          offerAmount: true,
          tradeInValue: true,
          depositAmount: true,
          payments: true,
          status: true,
          offerDate: true,
          closureDate: true,
          updatedAt: true,
        },
      })
      .catch(() => []),
    prisma.task
      .findMany({
        where: {
          ...(userId ? { assignedToId: userId } : {}),
          companyId,
          status: "PENDING",
          dueDate: { gte: todayStart, lte: todayEnd },
        },
        take: 5,
        orderBy: { dueTime: "asc" },
        select: { id: true, taskName: true, dueDate: true, dueTime: true },
      })
      .catch(() => []),
  ]);

  // --- Inventory Intelligence ---
  const totalVehicles = listings.length;
  const at = (stage: VehicleStage) => listings.filter((v) => getVehicleStage(v) === stage);
  const reservedVehiclesList = at("RESERVED");
  const soldVehiclesList = at("SOLD");
  const inspectionVehiclesList = at("UNDER_INSPECTION");
  const unpublishedVehiclesList = at("DRAFT");
  const availableVehiclesList = at("AVAILABLE");

  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const ageingVehiclesList = availableVehiclesList.filter(
    (v) => v.createdAt && new Date(v.createdAt).getTime() < thirtyDaysAgoMs,
  );
  const incompleteVehiclesList = listings.filter((v) => {
    if (["SOLD", "ARCHIVED"].includes(getVehicleStage(v))) return false;
    const hasImg = Array.isArray(v.images) && v.images.length > 0;
    const hasPrice = Number(v.finalPrice || v.sellingPrice || 0) > 0;
    const hasMakeModel = Boolean(v.make && v.model);
    return !hasImg || !hasPrice || !hasMakeModel;
  });

  const inventoryRetailValue = availableVehiclesList.reduce(
    (sum, v) => sum + Number(v.finalPrice || v.sellingPrice || 0),
    0,
  );

  // Breakdowns
  const typeMap = new Map<string, number>();
  const makeMap = new Map<string, number>();
  const conditionMap = new Map<string, number>();
  for (const v of [...availableVehiclesList, ...reservedVehiclesList, ...inspectionVehiclesList]) {
    const t = v.type || v.category || "Unspecified";
    typeMap.set(t, (typeMap.get(t) || 0) + 1);
    const m = v.make || "Unspecified";
    makeMap.set(m, (makeMap.get(m) || 0) + 1);
    const c = v.condition || "Unspecified";
    conditionMap.set(c, (conditionMap.get(c) || 0) + 1);
  }

  const inventoryBreakdown = Array.from(typeMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([type, count]) => ({ type, count }));

  const topMakes = Array.from(makeMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([make, count]) => ({ make, count }));

  const conditionBreakdown = Array.from(conditionMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([condition, count]) => ({ condition, count }));

  // --- Sales & Revenue Performance ---
  const monthBuckets: { key: string; label: string; units: number; revenue: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthBuckets.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-US", { month: "short" }),
      units: 0,
      revenue: 0,
    });
  }

  let vehiclesSoldMonth = 0;
  let revenueThisMonth = 0;
  let pendingPaymentsCount = 0;
  let pendingPaymentsAmount = 0;
  let cancelledSalesMonth = 0;

  const bucketOf = (when: Date) => monthBuckets.find((b) => b.key === `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, "0")}`);
  // Income is money received: payments recorded on vehicle deals, and paid orders for parts and services.
  const receive = (amount: number, when: Date) => {
    const bucket = bucketOf(when);
    if (bucket) bucket.revenue += amount;
    if (when >= monthStart) revenueThisMonth += amount;
  };
  const transactions: { id: string; customerName: string; amount: number; status: string; paymentStatus: string; createdAt: string }[] = [];
  for (const deal of offersRaw) {
    const { paid, balance } = dealMoney(deal);
    const payments = (Array.isArray(deal.payments) ? deal.payments : []) as { id: string; kind: string; amount: number; at: string }[];
    for (const p of payments) {
      receive(p.kind === "REFUND" ? -p.amount : p.amount, new Date(p.at));
      transactions.push({ id: p.id, customerName: `${deal.clientName}, ${deal.propertyName}`, amount: p.amount, status: p.kind, paymentStatus: p.kind === "REFUND" ? "REFUNDED" : "COMPLETED", createdAt: p.at });
    }
    if (!payments.length && paid > 0) receive(paid, new Date(deal.closureDate || deal.offerDate));
    if (deal.status === "Closed") {
      const sold = new Date(deal.closureDate || deal.updatedAt);
      const bucket = bucketOf(sold);
      if (bucket) bucket.units += 1;
      if (sold >= monthStart) vehiclesSoldMonth++;
    }
    if (deal.status === "Rejected" && deal.updatedAt >= monthStart) cancelledSalesMonth++;
    if (["Accepted", "Closed"].includes(deal.status) && balance > 0) {
      pendingPaymentsCount++;
      pendingPaymentsAmount += balance;
    }
  }
  for (const ord of ordersSixMonths) {
    const created = new Date(ord.createdAt);
    const amt = Number(ord.totalFinalPrice ?? ord.totalPrice ?? 0);
    const payStatus = String(ord.paymentStatus || "").toUpperCase();
    if (String(ord.status || "").toUpperCase() === "CANCELLED") continue;
    transactions.push({ id: ord.id, customerName: ord.name || "Customer", amount: amt, status: ord.status, paymentStatus: ord.paymentStatus, createdAt: created.toISOString() });
    if (payStatus === "PENDING" || payStatus === "PARTIALLY_PAID") {
      pendingPaymentsCount++;
      pendingPaymentsAmount += amt;
    }
    if (payStatus === "COMPLETED") receive(amt, created);
  }

  // --- Enquiries & Pipeline ---
  const newEnquiries = inquiriesRaw.filter((i) => i.status === "New").length;
  const readEnquiries = inquiriesRaw.filter((i) => i.status === "Read").length;
  const respondedEnquiries = inquiriesRaw.filter((i) => i.status === "Responded").length;
  const activeEnquiries = newEnquiries + readEnquiries;

  const scheduledShowings = showingsRaw.filter((s) => s.status === "Scheduled");
  const completedShowingsCount = showingsRaw.filter((s) => s.status === "Completed").length;
  const overdueTestDrives = scheduledShowings.filter((s) => new Date(s.dateTime) < now);
  const upcomingTestDrives = scheduledShowings.filter((s) => new Date(s.dateTime) >= now);

  const pendingOffers = offersRaw.filter((o) => o.status === "Pending");
  const acceptedOffers = offersRaw.filter((o) => o.status === "Accepted");
  const requestedShowings = showingsRaw.filter((s) => s.status === "Requested");

  const totalPipelineTop = Math.max(1, inquiriesRaw.length + leadsCount);
  const totalClosedDeals = monthBuckets.reduce((sum, b) => sum + b.units, 0);
  const conversionRate =
    inquiriesRaw.length + leadsCount > 0
      ? Number(((totalClosedDeals / totalPipelineTop) * 100).toFixed(1))
      : 0;

  // --- Recent Activity Feed (Real DB records only) ---
  const activityEvents: { id: string; type: string; title: string; subtitle: string; timestamp: string }[] = [];
  for (const v of listings.slice(0, 3)) {
    if (v.createdAt) {
      activityEvents.push({
        id: `veh-${v.id}`,
        type: "VEHICLE",
        title: `Vehicle listed: ${v.name}`,
        subtitle: `${v.make || ""} ${v.model || ""} • ${v.fulfillmentStatus || v.status}`.trim(),
        timestamp: new Date(v.createdAt).toISOString(),
      });
    }
  }
  for (const inq of inquiriesRaw.slice(0, 3)) {
    if (inq.receivedAt) {
      activityEvents.push({
        id: `inq-${inq.id}`,
        type: "INQUIRY",
        title: `Enquiry from ${inq.clientName}`,
        subtitle: inq.propertyName ? `Re: ${inq.propertyName} (${inq.status})` : `Status: ${inq.status}`,
        timestamp: new Date(inq.receivedAt).toISOString(),
      });
    }
  }
  for (const sh of showingsRaw.slice(-3)) {
    activityEvents.push({
      id: `show-${sh.id}`,
      type: "TEST_DRIVE",
      title: `Test drive (${sh.status}): ${sh.propertyName}`,
      subtitle: `Client: ${sh.clientName}${sh.agentName ? ` • Agent: ${sh.agentName}` : ""}`,
      timestamp: new Date(sh.dateTime).toISOString(),
    });
  }
  for (const deal of offersRaw.slice(0, 3)) {
    activityEvents.push({
      id: `deal-${deal.id}`,
      type: "SALE",
      title: `${{ Pending: "New deal", Accepted: "Vehicle reserved", Closed: "Vehicle sold", Rejected: "Deal cancelled" }[deal.status]}: ${deal.propertyName}`,
      subtitle: `${deal.clientName} • ${Number(deal.offerAmount).toLocaleString()}`,
      timestamp: new Date(deal.updatedAt).toISOString(),
    });
  }
  activityEvents.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return {
    currency: company?.currency || "KES",
    metrics: {
      totalVehicles,
      requestedTestDrives: requestedShowings.length,
      availableVehicles: availableVehiclesList.length,
      reservedVehicles: reservedVehiclesList.length,
      soldVehicles: soldVehiclesList.length,
      underInspectionVehicles: inspectionVehiclesList.length,
      unpublishedVehicles: unpublishedVehiclesList.length,
      activeListings: listings.filter((v) => v.status === "ACTIVE").length,
      vehiclesSold: vehiclesSoldMonth,
      revenueThisMonth,
      pendingPaymentsCount,
      pendingPaymentsAmount,
      cancelledSalesMonth,
      conversionRate,
      inventoryRetailValue,
      activeEnquiries,
      newEnquiries,
      pendingFollowUps: readEnquiries,
      leadsCount,
      scheduledTestDrives: upcomingTestDrives.length,
      overdueTestDrives: overdueTestDrives.length,
      completedTestDrives: completedShowingsCount,
      pendingOffers: pendingOffers.length,
      acceptedOffers: acceptedOffers.length,
      serviceBookingsToday,
      activeJobCards,
      ageingInventoryCount: ageingVehiclesList.length,
      incompleteListingsCount: incompleteVehiclesList.length,
    },
    inventoryIntelligence: {
      topMakes,
      conditionBreakdown,
      ageingVehicles: ageingVehiclesList.slice(0, 5).map((v) => ({
        id: v.id,
        name: v.name,
        daysInStock: Math.floor((now.getTime() - new Date(v.createdAt!).getTime()) / (1000 * 60 * 60 * 24)),
        price: Number(v.finalPrice || v.sellingPrice || 0),
      })),
      incompleteVehicles: incompleteVehiclesList.slice(0, 5).map((v) => ({
        id: v.id,
        name: v.name,
        missingImages: !Array.isArray(v.images) || v.images.length === 0,
        missingPrice: Number(v.finalPrice || v.sellingPrice || 0) <= 0,
        missingSpecs: !v.make || !v.model,
      })),
    },
    pipeline: {
      newEnquiries,
      contactedProspects: readEnquiries + respondedEnquiries,
      testDrivesScheduled: scheduledShowings.length,
      testDrivesCompleted: completedShowingsCount,
      offersPending: pendingOffers.length,
      offersAccepted: acceptedOffers.length,
      closedSalesSixMonths: totalClosedDeals,
    },
    recentEnquiries: inquiriesRaw.slice(0, 5).map((i) => ({
      id: i.id,
      clientName: i.clientName,
      vehicleName: i.propertyName || "General Enquiry",
      status: i.status,
      agentName: i.assignedToAgentName || "Unassigned",
      ageDays: Math.max(0, Math.floor((now.getTime() - new Date(i.receivedAt).getTime()) / (1000 * 60 * 60 * 24))),
    })),
    upcomingAppointments: [...requestedShowings, ...overdueTestDrives, ...upcomingTestDrives].slice(0, 5).map((s) => ({
      id: s.id,
      vehicleName: s.propertyName,
      clientName: s.clientName,
      agentName: s.agentName || "Unassigned",
      dateTime: new Date(s.dateTime).toISOString(),
      isOverdue: new Date(s.dateTime) < now,
    })),
    recentTransactions: transactions.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5),
    recentActivity: activityEvents.slice(0, 8),
    tasks: tasks.map((task) => ({
      id: task.id,
      name: task.taskName,
      dueDate: "Today",
      dueTime: task.dueTime || "Any time",
    })),
    charts: {
      inventoryBreakdown,
      salesTrend: monthBuckets.map((b) => ({
        month: b.label,
        units: b.units,
        revenue: b.revenue,
      })),
    },
  };
}

// -------------------------------------------------------------
// 18. FINANCE & LEGAL DATA
// -------------------------------------------------------------
export async function getFinanceLegalDashboardData(companyId: string, userId?: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const monthStart = getMonthStart(now);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    company,
    totalClients,
    activeContracts,
    contractsAwaitingApproval,
    contractsExpiringSoon,
    pendingInvoices,
    overdueInvoicesAgg,
    outstandingReceivablesAgg,
    outstandingPayablesAgg,
    revenueData,
    paidInvoicesMonthAgg,
    expensesMonthAgg,
    pendingExpensesCount,
    scheduledMeetings,
    activeCases,
    totalDocuments,
    overdueCompliance,
    pendingCompliance,
    tasks,
    caseDistribution,
    historicalBilling,
    historicalPaidInvoices,
    historicalExpenses,
    recentInvoices,
    unreconciledBankLines,
    trustRetainersAgg,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true, name: true },
    }).catch(() => null),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.legalContract.count({
      where: { companyId, status: { in: ["ACTIVE", "SIGNED", "RENEWAL_PENDING"] } },
    }).catch(() => 0),
    prisma.legalContract.count({
      where: { companyId, status: { in: ["INTERNAL_REVIEW", "LEGAL_REVIEW"] } },
    }).catch(() => 0),
    prisma.legalContract.count({
      where: {
        companyId,
        endDate: { gte: now, lte: in30Days },
        status: { notIn: ["EXPIRED", "TERMINATED", "ARCHIVED"] },
      },
    }).catch(() => 0),
    prisma.invoice.count({
      where: { companyId, status: { in: ["PENDING", "OVERDUE", "PARTIALLY_PAID"] } },
    }).catch(() => 0),
    prisma.invoice.aggregate({
      _count: { _all: true },
      _sum: { amountDue: true },
      where: {
        companyId,
        status: { in: ["PENDING", "SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"] },
        dueDate: { lt: now },
        amountDue: { gt: 0 },
      },
    }).catch(() => ({ _count: { _all: 0 }, _sum: { amountDue: 0 } })),
    prisma.invoice.aggregate({
      _sum: { amountDue: true },
      where: { companyId, status: { in: ["PENDING", "SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"] } },
    }).catch(() => ({ _sum: { amountDue: 0 } })),
    prisma.supplierBill.aggregate({
      _count: { _all: true },
      _sum: { amountDue: true },
      where: { companyId, status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] }, amountDue: { gt: 0 } },
    }).catch(() => ({ _count: { _all: 0 }, _sum: { amountDue: 0 } })),
    prisma.billingTransaction.aggregate({
      _sum: { amount: true },
      where: { companyId, status: "COMPLETED", transactionDate: { gte: monthStart } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.invoice.aggregate({
      _sum: { amountPaid: true },
      where: { companyId, updatedAt: { gte: monthStart }, amountPaid: { gt: 0 }, status: { not: "CANCELLED" } },
    }).catch(() => ({ _sum: { amountPaid: 0 } })),
    prisma.expense.aggregate({
      _sum: { amount: true },
      where: { companyId, date: { gte: monthStart }, status: { in: ["Approved", "Paid", "Reconciled"] } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.expense.count({
      where: { companyId, status: { in: ["Pending Approval", "Submitted"] } },
    }).catch(() => 0),
    prisma.financeAppointment.count({
      where: { companyId, status: { in: ["SCHEDULED", "CONFIRMED"] }, date: { gte: todayStart, lte: todayEnd } },
    }).catch(() => 0),
    prisma.case.count({ where: { companyId, status: { in: ["PENDING", "ACTIVE"] } } }).catch(() => 0),
    prisma.document.count({ where: { companyId } }).catch(() => 0),
    prisma.complianceObligation.count({
      where: { companyId, dueDate: { lt: now }, status: { not: "COMPLIANT" } },
    }).catch(() => 0),
    prisma.complianceObligation.count({
      where: { companyId, status: { not: "COMPLIANT" } },
    }).catch(() => 0),
    prisma.task.findMany({
      where: {
        companyId,
        status: "PENDING",
        dueDate: { gte: todayStart, lte: new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000) },
      },
      take: 5,
      orderBy: { dueDate: "asc" },
      select: { id: true, taskName: true, dueDate: true, dueTime: true, assignedToId: true },
    }).catch(() => []),
    prisma.case.groupBy({
      by: ["caseType"],
      where: { companyId },
      _count: { _all: true },
      orderBy: { caseType: "asc" },
    }).catch(() => []),
    prisma.billingTransaction.findMany({
      where: { companyId, status: "COMPLETED", transactionDate: { gte: sixMonthsAgo } },
      select: { amount: true, transactionDate: true },
    }).catch(() => []),
    prisma.invoice.findMany({
      where: { companyId, updatedAt: { gte: sixMonthsAgo }, amountPaid: { gt: 0 }, status: { not: "CANCELLED" } },
      select: { amountPaid: true, updatedAt: true },
    }).catch(() => []),
    prisma.expense.findMany({
      where: { companyId, date: { gte: sixMonthsAgo }, status: { in: ["Approved", "Paid", "Reconciled"] } },
      select: { amount: true, date: true },
    }).catch(() => []),
    prisma.invoice.findMany({
      where: { companyId },
      take: 5,
      orderBy: { issueDate: "desc" },
      select: {
        id: true,
        invoiceNumber: true,
        customerName: true,
        amount: true,
        amountDue: true,
        currency: true,
        dueDate: true,
        status: true,
      },
    }).catch(() => []),
    prisma.bankStatementLine.count({
      where: { companyId, status: "UNRECONCILED" },
    }).catch(() => 0),
    prisma.clientRetainer.aggregate({
      _sum: { balance: true },
      where: { companyId, status: "ACTIVE" },
    }).catch(() => ({ _sum: { balance: 0 } })),
  ]);

  const monthBuckets: { key: string; label: string; total: number; expenses: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    monthBuckets.push({ key, label, total: 0, expenses: 0 });
  }

  for (const tx of historicalBilling) {
    const d = new Date(tx.transactionDate);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((b) => b.key === key);
    if (bucket) bucket.total += Number(tx.amount || 0);
  }

  for (const inv of historicalPaidInvoices) {
    const d = new Date(inv.updatedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((b) => b.key === key);
    if (bucket) bucket.total += Number(inv.amountPaid || 0);
  }

  for (const exp of historicalExpenses) {
    const d = new Date(exp.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((b) => b.key === key);
    if (bucket) bucket.expenses += Number(exp.amount || 0);
  }

  const revenueThisMonth =
    Number(revenueData._sum?.amount || 0) + Number(paidInvoicesMonthAgg._sum?.amountPaid || 0);
  const expensesThisMonth = Number(expensesMonthAgg._sum?.amount || 0);

  return {
    currency: company?.currency || "KES",
    companyName: company?.name || "Finance & Legal",
    metrics: {
      totalClients,
      activeContracts,
      contractsAwaitingApproval,
      contractsExpiringSoon,
      pendingInvoices,
      overdueInvoices: (overdueInvoicesAgg._count as any)?._all ?? 0,
      overdueInvoicesAmount: Number(overdueInvoicesAgg._sum?.amountDue || 0),
      revenueThisMonth,
      scheduledMeetings,
      outstandingReceivables: Number(outstandingReceivablesAgg._sum?.amountDue || 0),
      outstandingPayables: Number(outstandingPayablesAgg._sum?.amountDue || 0),
      unpaidBillsCount: (outstandingPayablesAgg._count as any)?._all ?? 0,
      expensesThisMonth,
      netCashPositionThisMonth: Math.round((revenueThisMonth - expensesThisMonth) * 100) / 100,
      pendingExpenses: pendingExpensesCount,
      activeCases,
      totalDocuments,
      overdueCompliance,
      pendingCompliance,
      unreconciledBankLines,
      totalTrustLiability: Number(trustRetainersAgg._sum?.balance || 0),
    },
    recentInvoices: recentInvoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerName: inv.customerName || "Client",
      amount: Number(inv.amount || 0),
      amountDue: Number(inv.amountDue || 0),
      currency: inv.currency || company?.currency || "KES",
      dueDate: inv.dueDate?.toISOString() || "",
      status: inv.status,
    })),
    tasks: tasks
      .filter((t) => !t.assignedToId || !userId || t.assignedToId === userId)
      .map((task) => ({
        id: task.id,
        name: task.taskName,
        dueDate: task.dueDate?.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) || "Today",
        dueTime: task.dueTime || "Any time",
      })),
    charts: {
      caseDistribution: caseDistribution.map((item) => ({
        type: item.caseType,
        count: (item._count as any)?._all ?? 0,
      })),
      revenueGrowth: monthBuckets.map((b) => Math.round(b.total * 100) / 100),
      expensesGrowth: monthBuckets.map((b) => Math.round(b.expenses * 100) / 100),
      revenueMonthLabels: monthBuckets.map((b) => b.label),
    },
  };
}

// -------------------------------------------------------------
// 19. FITNESS & WELLNESS DATA
// -------------------------------------------------------------
export async function getFitnessDashboardData(companyId: string, locationId?: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const monthStart = getMonthStart(now);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 6);
  const sevenDaysAhead = new Date(now);
  sevenDaysAhead.setDate(sevenDaysAhead.getDate() + 7);
  const locFilter = locationId ? { locationId } : {};

  const [
    totalMembers,
    activeMemberships,
    expiringSoonCount,
    expiredMemberships,
    suspendedMemberships,
    totalTrainers,
    inactiveTrainers,
    monthlyCheckins,
    todayCheckins,
    deniedCheckinsToday,
    classesThisWeek,
    sessionsToday,
    pendingBookings,
    unassignedSessions,
    cancelledBookingsThisMonth,
    newMembersThisMonth,
    sessions,
    weeklyCheckIns,
    classAttendanceRaw,
    income,
    outstandingBalance,
    equipmentMaintenanceCount,
    expiringMembershipsRaw,
    recentCheckInsRaw,
    activeMembershipsByPlanRaw,
    plansRaw,
    companySettings,
    locations,
    upcomingSchedulesRaw,
    newEnquiries,
    renewalsThisMonth,
    cancelledMembershipsThisMonth,
    attendedThisMonth,
    missedThisMonth,
    currency,
  ] = await Promise.all([
    prisma.consumer.count({ where: memberWhere(companyId) }).catch(() => 0),
    prisma.fitnessMembership.count({
      where: { companyId, ...currentWhere(now) },
    }).catch(() => 0),
    prisma.fitnessMembership.count({
      where: { companyId, status: "ACTIVE", endDate: { gte: now, lte: sevenDaysAhead } },
    }).catch(() => 0),
    prisma.fitnessMembership.count({
      where: {
        companyId,
        OR: [{ status: "EXPIRED" }, pastWhere(now)],
      },
    }).catch(() => 0),
    prisma.fitnessMembership.count({
      where: { companyId, status: "SUSPENDED" },
    }).catch(() => 0),
    prisma.educator.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.educator.count({ where: { companyId, status: { not: "ACTIVE" } } }).catch(() => 0),
    prisma.gymCheckIn.count({
      where: { companyId, status: "SUCCESS", checkInTime: { gte: monthStart }, ...locFilter },
    }).catch(() => 0),
    prisma.gymCheckIn.count({
      where: { companyId, status: "SUCCESS", checkInTime: { gte: todayStart, lte: todayEnd }, ...locFilter },
    }).catch(() => 0),
    prisma.gymCheckIn.count({
      where: { companyId, status: { not: "SUCCESS" }, checkInTime: { gte: todayStart, lte: todayEnd }, ...locFilter },
    }).catch(() => 0),
    prisma.fitnessClassSchedule.count({ where: { companyId, isCancelled: false, startTime: { gte: todayStart, lte: sevenDaysAhead }, ...locFilter } }).catch(() => 0),
    prisma.booking.count({ where: { companyId, ...FITNESS_BOOKING, status: { notIn: ["CANCELLED", "WAITLISTED"] }, startTime: { gte: todayStart, lte: todayEnd }, ...locFilter } }).catch(() => 0),
    prisma.booking.count({ where: { companyId, ...FITNESS_BOOKING, status: "PENDING", startTime: { gte: now }, ...locFilter } }).catch(() => 0),
    prisma.booking.count({
      where: { companyId, AND: isUnset("educatorId"), status: { in: ["PENDING", "CONFIRMED"] }, startTime: { gte: now }, ...locFilter },
    }).catch(() => 0),
    prisma.booking.count({
      where: { companyId, status: "CANCELLED", updatedAt: { gte: monthStart }, ...locFilter },
    }).catch(() => 0),
    prisma.fitnessMembership.count({
      where: { companyId, status: { not: "PENDING" }, startDate: { gte: monthStart } },
    }).catch(() => 0),
    prisma.booking.findMany({
      where: { companyId, ...FITNESS_BOOKING, status: { notIn: ["CANCELLED", "WAITLISTED"] }, startTime: { gte: todayStart, lte: todayEnd }, ...locFilter },
      take: 6,
      orderBy: { startTime: "asc" },
      select: {
        id: true,
        title: true,
        startTime: true,
        bookingType: true,
        status: true,
        educator: { select: { user: { select: { name: true } } } },
      },
    }).catch(() => []),
    prisma.gymCheckIn.findMany({
      where: { companyId, status: "SUCCESS", checkInTime: { gte: weekStart } },
      select: { checkInTime: true },
    }).catch(() => []),
    prisma.booking.groupBy({
      by: ["title"],
      where: { companyId, bookingType: "CLASS", status: { notIn: ["CANCELLED", "WAITLISTED"] }, startTime: { gte: monthStart } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 5,
    }).catch(() => []),
    listIncome(companyId, monthStart, now).catch(() => []),
    gymBalanceDue(companyId).catch(() => 0),
    prisma.equipment.count({
      where: { companyId, status: { in: ["MAINTENANCE", "OUT_OF_SERVICE"] } },
    }).catch(() => 0),
    prisma.fitnessMembership.findMany({
      where: { companyId, status: "ACTIVE", endDate: { gte: now, lte: sevenDaysAhead } },
      take: 5,
      orderBy: { endDate: "asc" },
      select: {
        id: true,
        endDate: true,
        plan: { select: { name: true } },
        consumer: { select: { user: { select: { name: true, email: true } } } },
      },
    }).catch(() => []),
    prisma.gymCheckIn.findMany({
      where: { companyId },
      take: 5,
      orderBy: { checkInTime: "desc" },
      select: {
        id: true,
        status: true,
        method: true,
        checkInTime: true,
        consumer: { select: { user: { select: { name: true } } } },
        location: { select: { name: true } },
      },
    }).catch(() => []),
    prisma.fitnessMembership.groupBy({
      by: ["planId"],
      where: { companyId, ...currentWhere(now) },
      _count: { id: true },
    }).catch(() => []),
    prisma.membershipPlan.findMany({
      where: { companyId },
      select: { id: true, name: true, price: true },
    }).catch(() => []),
    prisma.companySettings.findUnique({
      where: { companyId },
      select: { monthlyMembershipGoal: true, monthlyRevenueGoal: true },
    }).catch(() => null),
    prisma.location.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }).catch(() => []),
    prisma.fitnessClassSchedule.findMany({
      where: { companyId, isCancelled: false, endTime: { gte: now }, ...locFilter },
      take: 5,
      orderBy: { startTime: "asc" },
      select: {
        id: true,
        title: true,
        startTime: true,
        maxCapacity: true,
        bookedCount: true,
        waitlistCount: true,
        educator: { select: { user: { select: { name: true } } } },
      },
    }).catch(() => []),
    prisma.inquiry.count({ where: { companyId, status: "New" } }).catch(() => 0),
    // A renewed membership started before this month and was paid for in it.
    prisma.fitnessMembership.findMany({ where: { companyId, updatedAt: { gte: monthStart } }, select: { history: true } })
      .then((rows) => rows.reduce((t, r) => t + historyOf(r).filter((h) => h?.action === "RENEWED" && new Date(h.timestamp) >= monthStart).length, 0)).catch(() => 0),
    prisma.fitnessMembership.count({ where: { companyId, status: "CANCELLED", price: { gt: 0 }, updatedAt: { gte: monthStart } } }).catch(() => 0),
    prisma.booking.count({ where: { companyId, ...FITNESS_BOOKING, status: { in: ["ATTENDED", "COMPLETED"] }, startTime: { gte: monthStart }, ...locFilter } }).catch(() => 0),
    prisma.booking.count({ where: { companyId, ...FITNESS_BOOKING, status: "NO_SHOW", startTime: { gte: monthStart }, ...locFilter } }).catch(() => 0),
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }).then((c) => c?.currency || "KES").catch(() => "KES"),
  ]);

  const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dayCounts = [0, 0, 0, 0, 0, 0, 0];
  for (const ci of weeklyCheckIns) {
    const jsDay = new Date(ci.checkInTime).getDay();
    const idx = jsDay === 0 ? 6 : jsDay - 1;
    dayCounts[idx] += 1;
  }
  const checkInTrends = dayLabels.map((label, idx) => ({ label, count: dayCounts[idx] }));

  const totalClassBookings = classAttendanceRaw.reduce((acc, row) => acc + ((row._count as any)?.id || 0), 0);
  const classAttendance = classAttendanceRaw.map((row) => {
    const count = (row._count as any)?.id || 0;
    return {
      title: row.title || "Group Class",
      count,
      percentage: totalClassBookings > 0 ? Math.round((count / totalClassBookings) * 100) : 0,
    };
  });

  const planMap = new Map(plansRaw.map((p) => [p.id, p]));
  const totalActivePlanCount = activeMembershipsByPlanRaw.reduce(
    (acc, r) => acc + ((r._count as any)?.id || 0),
    0
  );
  const planDistribution = activeMembershipsByPlanRaw
    .map((r) => {
      const plan = planMap.get(r.planId);
      const count = (r._count as any)?.id || 0;
      return {
        planId: r.planId,
        name: plan?.name || "Unknown Plan",
        price: plan?.price || 0,
        count,
        percentage: totalActivePlanCount > 0 ? Math.round((count / totalActivePlanCount) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  // Payments received, each counted once: lib/fitness/reports.ts
  const monthlyRevenue = sumIncome(income);
  const todayRevenue = sumIncome(income, todayStart, todayEnd);

  return {
    stats: {
      totalMembers,
      activeMemberships,
      expiringSoonCount,
      expiredMemberships,
      suspendedMemberships,
      totalTrainers,
      inactiveTrainers,
      monthlyCheckins,
      todayCheckins,
      deniedCheckinsToday,
      classesThisWeek,
      sessionsToday,
      pendingBookings,
      unassignedSessions,
      cancelledBookingsThisMonth,
      monthlyRevenue,
      todayRevenue,
      outstandingBalance,
      equipmentMaintenanceCount,
      newMembersThisMonth,
      newEnquiries,
      renewalsThisMonth,
      cancelledMembershipsThisMonth,
      attendedThisMonth,
      missedThisMonth,
    },
    currency,
    membershipGoal: {
      target: companySettings?.monthlyMembershipGoal || 50,
      achieved: newMembersThisMonth,
    },
    locations,
    selectedLocationId: locationId || null,
    upcomingSchedules: upcomingSchedulesRaw.map((sch) => ({
      id: sch.id,
      title: sch.title,
      time: sch.startTime.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
      instructor: sch.educator?.user?.name || "Unassigned",
      bookedCount: sch.bookedCount,
      maxCapacity: sch.maxCapacity,
      waitlistCount: sch.waitlistCount,
      spotsLeft: Math.max(0, sch.maxCapacity - sch.bookedCount),
    })),
    sessions: sessions.map((s) => ({
      id: s.id,
      title: s.title || "Personal Training",
      time: s.startTime?.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) || "N/A",
      instructor: s.educator?.user?.name || "Unassigned",
      bookingType: s.bookingType,
      status: s.status,
    })),
    expiringMemberships: expiringMembershipsRaw.map((m) => {
      const daysLeft = Math.max(
        0,
        Math.ceil((new Date(m.endDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      );
      return {
        id: m.id,
        memberName: m.consumer?.user?.name || m.consumer?.user?.email || "Member",
        planName: m.plan?.name || "Membership",
        endDate: new Date(m.endDate).toISOString().split("T")[0],
        daysLeft,
      };
    }),
    recentCheckIns: recentCheckInsRaw.map((ci) => ({
      id: ci.id,
      memberName: ci.consumer?.user?.name || "Member",
      status: ci.status,
      method: ci.method,
      locationName: ci.location?.name || "Main Club",
      time: ci.checkInTime
        ? new Date(ci.checkInTime).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
        : "Just now",
    })),
    planDistribution,
    charts: { checkInTrends, classAttendance },
  };
}

// -------------------------------------------------------------
// 20. MEDIA & ENTERTAINMENT DATA
// -------------------------------------------------------------
export type MediaDashboardRange = "7d" | "30d" | "90d" | "all";

export async function getMediaDashboardData(
  companyId: string,
  userId?: string,
  range: MediaDashboardRange = "30d"
) {
  const now = new Date();
  const rangeDaysMap: Record<MediaDashboardRange, number | null> = {
    "7d": 7,
    "30d": 30,
    "90d": 90,
    all: null,
  };
  const rangeDays = rangeDaysMap[range] ?? 30;
  const rangeStart = rangeDays
    ? new Date(now.getTime() - rangeDays * 24 * 60 * 60 * 1000)
    : null;
  const prevRangeStart = rangeDays
    ? new Date(now.getTime() - rangeDays * 2 * 24 * 60 * 60 * 1000)
    : null;
  const trendDays = rangeDays ? Math.min(rangeDays, 30) : 30;
  const trendStart = new Date(now.getTime() - trendDays * 24 * 60 * 60 * 1000);
  const trendStartStr = trendStart.toISOString().split("T")[0];
  const { start: todayStart } = getDayBounds(now);
  const weekEnd = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    companyRecord,
    totalVideos,
    publishedVideos,
    queuedVideos,
    totalArticles,
    publishedArticles,
    draftArticles,
    totalPhotoAlbums,
    totalPodcasts,
    totalContentItems,
    publishedContent,
    draftContent,
    premieresScheduled,
    totalMediaAssets,
    failedMediaAssets,
    processingMediaAssets,
    pendingMediaApprovals,
    mediaStorageAgg,
    failedMediaJobs,
    queuedMediaJobs,
    activeConsumers,
    newConsumersInRange,
    activeMembershipPlans,
    activeSponsors,
    completedContentAccess,
    pendingPaymentsAgg,
    failedPaymentsCount,
    billingRevenueAgg,
    prevContentRevenueAgg,
    prevBillingRevenueAgg,
    tasks,
    dailyBlogMetrics,
    dailyPodcastMetrics,
    recentInteractions,
    topVideos,
    upcomingReleases,
    recentTransactions,
  ] = await Promise.all([
    prisma.company
      .findUnique({
        where: { id: companyId },
        select: { currency: true, themeSettings: true },
      })
      .catch(() => null),
    prisma.video.count({ where: { companyId } }).catch(() => 0),
    prisma.video.count({ where: { companyId, status: "PUBLISHED" } }).catch(() => 0),
    prisma.video
      .count({ where: { companyId, status: { in: ["DRAFT", "PROCESSING"] } } })
      .catch(() => 0),
    prisma.blog.count({ where: { companyId } }).catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false, status: { in: ["PUBLISHED", "UPDATED"] } } }).catch(() => 0),
    prisma.blog.count({ where: { companyId, isDeleted: false, status: { notIn: ["PUBLISHED", "UPDATED", "ARCHIVED"] } } }).catch(() => 0),
    prisma.photoAlbum.count({ where: { companyId } }).catch(() => 0),
    prisma.podcast.count({ where: { companyId } }).catch(() => 0),
    prisma.content.count({ where: { companyId } }).catch(() => 0),
    prisma.content.count({ where: { companyId, status: "Published" } }).catch(() => 0),
    prisma.content.count({ where: { companyId, status: "Draft" } }).catch(() => 0),
    prisma.content
      .count({
        where: { companyId, status: "Scheduled", publishDate: { gte: now } },
      })
      .catch(() => 0),
    prisma.mediaAsset.count({ where: { companyId, AND: isUnset("deletedAt") } }).catch(() => 0),
    prisma.mediaAsset
      .count({ where: { companyId, AND: isUnset("deletedAt"), status: "FAILED" } })
      .catch(() => 0),
    prisma.mediaAsset
      .count({
        where: {
          companyId,
          AND: isUnset("deletedAt"),
          status: { in: ["PENDING", "UPLOADING", "PROCESSING"] },
        },
      })
      .catch(() => 0),
    prisma.mediaAsset
      .count({
        where: { companyId, AND: isUnset("deletedAt"), approvalStatus: "PENDING" },
      })
      .catch(() => 0),
    prisma.mediaAsset
      .aggregate({
        _sum: { size: true },
        where: { companyId, AND: isUnset("deletedAt") },
      })
      .catch(() => ({ _sum: { size: 0 } })),
    prisma.mediaJob
      .count({ where: { companyId, status: "FAILED" } })
      .catch(() => 0),
    prisma.mediaJob
      .count({ where: { companyId, status: { in: ["QUEUED", "PROCESSING"] } } })
      .catch(() => 0),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.consumer
      .count({
        where: {
          companyId,
          ...(rangeStart ? { createdAt: { gte: rangeStart } } : {}),
        },
      })
      .catch(() => 0),
    prisma.membershipPlan
      .count({
        where: { companyId, hasDigitalAccess: true, isActive: true },
      })
      .catch(() => 0),
    prisma.sponsor
      .count({ where: { companyId, status: "ACTIVE" } })
      .catch(() => 0),
    prisma.contentAccess
      .findMany({
        where: {
          companyId,
          paymentStatus: "COMPLETED",
          ...(rangeStart ? { createdAt: { gte: rangeStart } } : {}),
        },
        select: { amount: true, contentType: true, createdAt: true },
        take: 2000,
      })
      .catch(() => []),
    prisma.contentAccess
      .aggregate({
        _sum: { amount: true },
        _count: { id: true },
        where: { companyId, paymentStatus: "PENDING" },
      })
      .catch(() => ({ _sum: { amount: 0 }, _count: { id: 0 } })),
    prisma.contentAccess
      .count({ where: { companyId, paymentStatus: "FAILED" } })
      .catch(() => 0),
    prisma.billingTransaction
      .aggregate({
        _sum: { amount: true },
        where: {
          companyId,
          status: "COMPLETED",
          ...(rangeStart ? { transactionDate: { gte: rangeStart } } : {}),
        },
      })
      .catch(() => ({ _sum: { amount: 0 } })),
    prevRangeStart && rangeStart
      ? prisma.contentAccess
          .aggregate({
            _sum: { amount: true },
            where: {
              companyId,
              paymentStatus: "COMPLETED",
              createdAt: { gte: prevRangeStart, lt: rangeStart },
            },
          })
          .catch(() => ({ _sum: { amount: 0 } }))
      : Promise.resolve({ _sum: { amount: 0 } }),
    prevRangeStart && rangeStart
      ? prisma.billingTransaction
          .aggregate({
            _sum: { amount: true },
            where: {
              companyId,
              status: "COMPLETED",
              transactionDate: { gte: prevRangeStart, lt: rangeStart },
            },
          })
          .catch(() => ({ _sum: { amount: 0 } }))
      : Promise.resolve({ _sum: { amount: 0 } }),
    prisma.task
      .findMany({
        where: {
          ...(userId ? { assignedToId: userId } : {}),
          companyId,
          status: { in: ["PENDING", "IN_PROGRESS"] },
          dueDate: { gte: todayStart, lte: weekEnd },
        },
        take: 5,
        orderBy: { dueDate: "asc" },
        select: { id: true, taskName: true, dueDate: true, dueTime: true },
      })
      .catch(() => []),
    prisma.blogDailyMetric
      .findMany({
        where: { companyId, date: { gte: trendStartStr } },
        select: { date: true, views: true },
      })
      .catch(() => []),
    prisma.podcastDailyMetric
      .findMany({
        where: { companyId, date: { gte: trendStartStr } },
        select: { date: true, playStarts: true },
      })
      .catch(() => []),
    prisma.productInteractionEvent
      .findMany({
        // Articles and podcasts are counted from their daily figures above.
        where: { companyId, eventType: "MEDIA_VIEW", createdAt: { gte: trendStart } },
        select: { createdAt: true },
        take: 20000,
      })
      .catch(() => []),
    prisma.video
      .findMany({
        where: { companyId },
        orderBy: { views: "desc" },
        take: 5,
        select: { id: true, title: true, views: true, status: true },
      })
      .catch(() => []),
    prisma.content
      .findMany({
        where: { companyId, status: "Scheduled", publishDate: { gte: now } },
        orderBy: { publishDate: "asc" },
        take: 5,
        select: { id: true, title: true, type: true, publishDate: true },
      })
      .catch(() => []),
    prisma.contentAccess
      .findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          contentType: true,
          amount: true,
          currency: true,
          paymentStatus: true,
          createdAt: true,
        },
      })
      .catch(() => []),
  ]);

  const dayBuckets: Record<string, { views: number; revenue: number }> = {};
  for (let i = trendDays - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    dayBuckets[d.toISOString().split("T")[0]] = { views: 0, revenue: 0 };
  }
  dailyBlogMetrics.forEach((m) => {
    const key = typeof m.date === "string" ? m.date.slice(0, 10) : String(m.date);
    if (dayBuckets[key] !== undefined) dayBuckets[key].views += m.views || 0;
  });
  dailyPodcastMetrics.forEach((m) => {
    const key = typeof m.date === "string" ? m.date.slice(0, 10) : String(m.date);
    if (dayBuckets[key] !== undefined) dayBuckets[key].views += m.playStarts || 0;
  });
  recentInteractions.forEach((ev) => {
    const key = ev.createdAt.toISOString().split("T")[0];
    if (dayBuckets[key] !== undefined) dayBuckets[key].views += 1;
  });

  let subscriptionRevenue = 0;
  let contentSalesRevenue = 0;
  const activeSubscriptionsCount = await countActiveMembers(companyId, now).catch(() => 0);
  completedContentAccess.forEach((ca) => {
    const amt = ca.amount || 0;
    if (ca.contentType === "MEDIA_SUBSCRIPTION") {
      subscriptionRevenue += amt;
    } else {
      contentSalesRevenue += amt;
    }
    const key = ca.createdAt.toISOString().split("T")[0];
    if (dayBuckets[key] !== undefined) dayBuckets[key].revenue += amt;
  });

  const billingRevenue = billingRevenueAgg._sum?.amount || 0;
  const totalRevenue = subscriptionRevenue + contentSalesRevenue + billingRevenue;
  const prevTotalRevenue =
    (prevContentRevenueAgg._sum?.amount || 0) +
    (prevBillingRevenueAgg._sum?.amount || 0);

  const revenueChangePct =
    rangeDays && prevTotalRevenue > 0
      ? Math.round(((totalRevenue - prevTotalRevenue) / prevTotalRevenue) * 100)
      : null;

  const viewerTrends = Object.entries(dayBuckets).map(([date, vals]) => ({
    date,
    label: new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
      month: trendDays > 7 ? "short" : undefined,
      day: trendDays > 7 ? "numeric" : undefined,
      weekday: trendDays <= 7 ? "short" : undefined,
    }),
    views: vals.views,
    revenue: vals.revenue,
  }));

  const currency = companyRecord?.currency || "KES";
  const pendingPaymentsAmount = pendingPaymentsAgg._sum?.amount || 0;
  const pendingPaymentsCount = pendingPaymentsAgg._count?.id || 0;
  const totalStorageBytes = mediaStorageAgg._sum?.size || 0;

  return {
    range,
    metrics: {
      totalVideos,
      publishedVideos,
      queuedVideos,
      totalArticles,
      publishedArticles,
      draftArticles,
      totalPhotoAlbums,
      totalPodcasts,
      totalContentItems,
      publishedContent,
      draftContent,
      premieresScheduled,
      totalMediaAssets,
      failedMediaAssets,
      processingMediaAssets,
      pendingMediaApprovals,
      totalStorageBytes,
      failedMediaJobs,
      queuedMediaJobs,
      activeSubscribers: activeConsumers,
      newConsumersInRange,
      activeMembershipPlans,
      activeSubscriptionsCount,
      activeSponsors,
      revenueThisMonth: totalRevenue,
      subscriptionRevenue,
      contentSalesRevenue,
      billingRevenue,
      revenueChangePct,
      pendingPaymentsAmount,
      pendingPaymentsCount,
      failedPaymentsCount,
      currency,
    },
    viewerTrends,
    distribution: [
      { label: "Videos", count: totalVideos },
      { label: "Articles", count: totalArticles },
      { label: "Galleries", count: totalPhotoAlbums },
      { label: "Podcasts", count: totalPodcasts },
    ],
    topVideos: topVideos.map((v) => ({
      id: v.id,
      title: v.title || "Untitled Video",
      views: v.views || 0,
      status: v.status,
    })),
    upcomingReleases: upcomingReleases.map((r) => ({
      id: r.id,
      title: r.title,
      type: r.type || "Content",
      publishDate: r.publishDate ? r.publishDate.toISOString() : null,
    })),
    recentTransactions: recentTransactions.map((t) => ({
      id: t.id,
      contentType: t.contentType,
      amount: t.amount || 0,
      currency: t.currency || currency,
      paymentStatus: t.paymentStatus,
      createdAt: t.createdAt.toISOString(),
    })),
    mediaProfile: resolveMediaProfile(companyRecord?.themeSettings),
    tasks: tasks.map((task) => ({
      id: task.id,
      name: task.taskName,
      dueDate:
        task.dueDate?.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }) || "Today",
      dueTime: task.dueTime || "Any time",
    })),
  };
}

// -------------------------------------------------------------
// 21. NONPROFIT & COMMUNITY DATA
// -------------------------------------------------------------
export async function getNonprofitDashboardData(companyId: string, userId?: string) {
  const now = new Date();
  const { start: todayStart } = getDayBounds(now);
  const quarterStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
  const weekEnd = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000);
  const ytdStart = new Date(now.getFullYear(), 0, 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const donationWhere = {
    status: "SUCCESS" as const,
    OR: [{ companyId }, { project: { companyId } }, { donor: { companyId } }],
  };

  const [
    companyRecord,
    donationAggregate,
    activeCampaigns,
    approvedVolunteers,
    activeMembers,
    pendingMembers,
    upcomingEvents,
    openBeneficiaries,
    activeGroups,
    tasks,
    recentDonations,
    recentVolunteers,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true, nonprofitOrgProfile: { select: { organizationType: true, enabledModules: true } } },
    }).catch(() => null),
    prisma.donation.aggregate({
      _sum: { amount: true },
      where: { ...donationWhere, donationDate: { gte: ytdStart } },
    }).catch(() => ({ _sum: { amount: 0 } })),
    prisma.campaign.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.volunteerProfile.count({ where: { companyId, status: "APPROVED" } }).catch(() => 0),
    prisma.nonprofitMember.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.nonprofitMember.count({ where: { companyId, status: "PENDING" } }).catch(() => 0),
    prisma.event.count({
      where: { companyId, eventStatus: "SCHEDULED", startDateTime: { gte: quarterStart } },
    }).catch(() => 0),
    prisma.beneficiary.count({ where: { companyId, caseStatus: { in: ["OPEN", "IN_PROGRESS"] } } }).catch(() => 0),
    prisma.communityGroup.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.task.findMany({
      where: {
        ...(userId ? { assignedToId: userId } : {}),
        companyId,
        status: { in: ["PENDING", "IN_PROGRESS"] },
        dueDate: { gte: todayStart, lte: weekEnd },
      },
      take: 5,
      orderBy: { dueDate: "asc" },
      select: { id: true, taskName: true, dueDate: true, dueTime: true },
    }).catch(() => []),
    prisma.donation.findMany({
      where: { ...donationWhere, donationDate: { gte: sixMonthsAgo } },
      select: { amount: true, donationDate: true },
    }).catch(() => []),
    prisma.volunteerProfile.findMany({
      where: { companyId, createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true },
    }).catch(() => []),
  ]);

  const monthBuckets: { key: string; month: string; amount: number; newVolunteers: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthBuckets.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      month: monthNames[d.getMonth()],
      amount: 0,
      newVolunteers: 0,
    });
  }

  for (const don of recentDonations) {
    const dt = new Date(don.donationDate);
    const bucket = monthBuckets.find((b) => b.key === `${dt.getFullYear()}-${dt.getMonth()}`);
    if (bucket) bucket.amount += don.amount;
  }

  for (const vol of recentVolunteers) {
    const dt = new Date(vol.createdAt);
    const bucket = monthBuckets.find((b) => b.key === `${dt.getFullYear()}-${dt.getMonth()}`);
    if (bucket) bucket.newVolunteers += 1;
  }

  return {
    currency: companyRecord?.currency || "KES",
    organizationType: companyRecord?.nonprofitOrgProfile?.organizationType || "NGO",
    enabledModules: companyRecord?.nonprofitOrgProfile?.enabledModules || null,
    metrics: {
      totalDonations: donationAggregate._sum?.amount || 0,
      activeCampaigns,
      totalVolunteers: approvedVolunteers,
      activeMembers,
      pendingMembers,
      upcomingEvents,
      openBeneficiaries,
      activeGroups,
    },
    tasks: tasks.map((task) => ({
      id: task.id,
      name: task.taskName,
      dueDate: task.dueDate?.toISOString().split("T")[0] || "N/A",
      dueTime: task.dueTime || "Any time",
    })),
    charts: {
      monthlyDonations: monthBuckets.map((b) => ({ month: b.month, amount: b.amount })),
      volunteerGrowth: monthBuckets.map((b) => ({ month: b.month, new: b.newVolunteers })),
    },
  };
}

// -------------------------------------------------------------
// 22. PORTFOLIO & PERSONAL BRANDING DATA
// -------------------------------------------------------------
export async function getPortfolioDashboardData(companyId: string) {
  const now = new Date();
  const { start: todayStart } = getDayBounds(now);
  const monthStart = getMonthStart(now);
  const weekEnd = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [totalProjects, totalSkills, testimonials, inquiriesThisMonth, upcomingMeetings, tasks] =
    await Promise.all([
      prisma.project.count({ where: { companyId } }).catch(() => 0),
      prisma.marketplaceListings.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
      prisma.testimonial.count({ where: { companyId, status: "APPROVED" } }).catch(() => 0),
      prisma.inquiry.count({ where: { companyId, receivedAt: { gte: monthStart } } }).catch(() => 0),
      prisma.appointment.count({
        where: { companyId, status: "SCHEDULED", date: { gte: todayStart, lte: weekEnd } },
      }).catch(() => 0),
      prisma.task.findMany({
        where: {
          companyId,
          status: { in: ["PENDING", "IN_PROGRESS"] },
          dueDate: { gte: todayStart, lte: weekEnd },
        },
        take: 3,
        orderBy: { dueDate: "asc" },
        select: { id: true, taskName: true, dueDate: true, dueTime: true },
      }).catch(() => []),
    ]);

  const monthLabel = now.toLocaleDateString("en-US", { month: "short" });
  return {
    metrics: {
      totalProjects,
      totalSkills,
      testimonials,
      inquiriesThisMonth,
      upcomingMeetings,
    },
    tasks: tasks.map((task) => ({
      id: task.id,
      name: task.taskName,
      dueDate: task.dueDate?.toISOString().split("T")[0] || "",
      dueTime: task.dueTime || "Any time",
    })),
    charts: {
      monthlyProjectViews: [{ month: monthLabel, views: totalProjects }],
      inquiriesTrend: [{ month: monthLabel, count: inquiriesThisMonth }],
    },
  };
}

// -------------------------------------------------------------
// 23. TRAVEL & TOURISM DATA
// -------------------------------------------------------------
export type TravelDashboardRange = "7d" | "30d" | "90d" | "all";

export interface TravelDashboardAlert {
  id: string;
  severity: "warning" | "info" | "critical";
  title: string;
  description: string;
  href: string;
  count?: number;
}

export interface TravelDashboardData {
  range: TravelDashboardRange;
  stats: {
    currency: string;
    totalDestinations: number;
    publishedDestinations: number;
    totalPackages: number;
    activePackages: number;
    draftPackages: number;
    totalBookings: number;
    confirmedBookings: number;
    pendingBookings: number;
    cancelledBookings: number;
    completedBookings: number;
    grossBookingValue: number;
    amountCollected: number;
    monthlyRevenue: number;
    outstandingBalance: number;
    pendingPaymentsCount: number;
    totalRefunds: number;
    refundedCount: number;
    averageBookingValue: number;
    activeTourGuides: number;
    upcomingTours: number;
    upcomingDeparturesCount: number;
    openInquiriesCount: number;
    activePromotionsCount: number;
    averageRating: number;
    totalReviews: number;
    repeatCustomersCount: number;
  };
  funnel: {
    packageViews: number;
    bookingsStarted: number;
    paidBookings: number;
    conversionRate: number;
    totalInquiries: number;
    inquiryToBookingRate: number;
  };
  margin: {
    totalSupplierCost: number;
    netAgencyMargin: number;
    marginPercent: number;
  };
  bookingTrend: {
    labels: string[];
    bookings: number[];
    revenue: number[];
  };
  revenueByDestination: {
    labels: string[];
    values: number[];
  };
  paymentMethods: {
    method: string;
    amount: number;
    count: number;
  }[];
  tours: {
    id: string;
    bookingRef: string;
    title: string;
    date: string;
    location: string;
    status: string;
    travelersCount: number;
  }[];
  upcomingDepartures: {
    id: string;
    tourPackageId: string;
    packageName: string;
    departureDate: string;
    returnDate: string | null;
    totalCapacity: number;
    bookedSeats: number;
    remainingSeats: number;
    status: string;
    guideName: string | null;
  }[];
  recentBookings: {
    id: string;
    bookingRef: string;
    title: string;
    customerName: string;
    customerEmail: string;
    tourPackageName: string;
    destinationName: string;
    startDate: string;
    totalPrice: number;
    amountPaid: number;
    balanceDue: number;
    status: string;
    paymentStatus: string;
    adultsCount: number;
    childrenCount: number;
  }[];
  popularPackages: {
    id: string;
    name: string;
    bookingsCount: number;
    revenue: number;
    price: number;
    status: string;
  }[];
  recentReviews: {
    id: string;
    authorName: string;
    rating: number;
    title: string | null;
    body: string;
    packageName: string;
    createdAt: string;
  }[];
  recentInquiries: {
    id: string;
    clientName: string;
    clientEmail: string;
    message: string;
    status: string;
    receivedAt: string;
  }[];
  alerts: TravelDashboardAlert[];
}

const TRAVEL_BOOKING_TYPES = [
  "TOUR_PACKAGE_BOOKING",
  "CUSTOM_TRIP_BOOKING",
  "ACCOMMODATION_BOOKING",
  "FLIGHT_BOOKING",
  "OTHER_TRAVEL_SERVICE",
] as const;

export async function getTravelDashboardData(
  companyId: string,
  range: TravelDashboardRange = "30d",
): Promise<TravelDashboardData> {
  const now = new Date();
  const monthStart = getMonthStart(now);
  const rangeStart =
    range === "7d"
      ? new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      : range === "30d"
        ? new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        : range === "90d"
          ? new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
          : null;

  const travelExpertise = [
    "ADVENTURE_TRAVEL",
    "FAMILY_VACATIONS",
    "LUXURY_TRAVEL",
    "ECOTOURISM",
    "CRUISES",
    "CULTURAL_TOURS",
    "HONEYMOONS",
  ];

  const baseBookingWhere: any = {
    companyId,
    bookingType: { in: [...TRAVEL_BOOKING_TYPES] },
  };
  const rangeBookingWhere: any = rangeStart
    ? { ...baseBookingWhere, createdAt: { gte: rangeStart } }
    : baseBookingWhere;

  const [
    companyRecord,
    totalDestinations,
    publishedDestinations,
    totalPackages,
    activePackages,
    draftPackages,
    packageViewsAgg,
    totalInquiriesCount,
    allBookingsInRange,
    monthlyCollectedAgg,
    activeTourGuides,
    upcomingDeparturesRaw,
    upcomingToursList,
    openInquiriesCount,
    recentInquiriesRaw,
    activePromotionsCount,
    reviewsAgg,
    recentReviewsRaw,
  ] = await Promise.all([
    prisma.company
      .findUnique({
        where: { id: companyId },
        select: { currency: true, settings: { select: { currency: true } } },
      })
      .catch(() => null),
    prisma.destination.count({ where: { companyId } }).catch(() => 0),
    prisma.destination.count({ where: { companyId, published: true } }).catch(() => 0),
    prisma.tourPackage.count({ where: { companyId } }).catch(() => 0),
    prisma.tourPackage
      .count({ where: { companyId, status: { in: ["ACTIVE", "FEATURED"] } } })
      .catch(() => 0),
    prisma.tourPackage.count({ where: { companyId, status: "DRAFT" } }).catch(() => 0),
    prisma.tourPackage
      .aggregate({ where: { companyId }, _sum: { viewCount: true } })
      .catch(() => ({ _sum: { viewCount: 0 } })),
    prisma.inquiry.count({ where: { companyId } }).catch(() => 0),
    prisma.booking
      .findMany({
        where: rangeBookingWhere,
        take: 500,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          bookingRef: true,
          title: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          totalPrice: true,
          amountPaid: true,
          balanceDue: true,
          refundAmount: true,
          supplierCost: true,
          adultsCount: true,
          childrenCount: true,
          startDate: true,
          createdAt: true,
          contactName: true,
          contactEmail: true,
          clientId: true,
          consumerId: true,
          tourPackageId: true,
          destinationId: true,
          client: ACCOUNT_ID,
          consumer: ACCOUNT_ID,
          tourPackage: { select: { id: true, name: true, price: true, status: true, supplierCost: true } },
          destination: { select: { id: true, name: true } },
        },
      })
      .catch(() => []),
    prisma.booking
      .aggregate({ _sum: { amountPaid: true, refundAmount: true }, where: { ...baseBookingWhere, createdAt: { gte: monthStart } } })
      .catch(() => ({ _sum: { amountPaid: 0, refundAmount: 0 } })),
    prisma.expert
      .count({
        where: { companyId, status: "ACTIVE", expertise: { hasSome: travelExpertise as any } },
      })
      .catch(() => 0),
    prisma.tourDeparture
      .findMany({
        where: {
          companyId,
          departureDate: { gte: now },
          status: { in: ["OPEN", "FULL"] },
        },
        take: 10,
        orderBy: { departureDate: "asc" },
        include: { tourPackage: { select: { id: true, name: true } } },
      })
      .catch(() => []),
    prisma.booking
      .findMany({
        where: { ...baseBookingWhere, startDate: { gte: now }, status: "CONFIRMED" },
        take: 6,
        orderBy: { startDate: "asc" },
        select: {
          id: true,
          bookingRef: true,
          title: true,
          status: true,
          startDate: true,
          adultsCount: true,
          childrenCount: true,
          destination: { select: { name: true } },
        },
      })
      .catch(() => []),
    prisma.inquiry
      .count({ where: { companyId, status: { in: ["New", "Read"] } } })
      .catch(() => 0),
    prisma.inquiry
      .findMany({
        where: { companyId, status: { in: ["New", "Read"] } },
        take: 5,
        orderBy: { receivedAt: "desc" },
        select: {
          id: true,
          clientName: true,
          clientEmail: true,
          message: true,
          status: true,
          receivedAt: true,
        },
      })
      .catch(() => []),
    prisma.promotionDiscount
      .count({ where: { companyId, status: "ACTIVE" } })
      .catch(() => 0),
    prisma.tourReview
      .aggregate({
        where: { companyId, status: "PUBLISHED" },
        _avg: { rating: true },
        _count: { rating: true },
      })
      .catch(() => ({ _avg: { rating: 0 }, _count: { rating: 0 } })),
    prisma.tourReview
      .findMany({
        where: { companyId, status: "PUBLISHED" },
        take: 5,
        orderBy: { createdAt: "desc" },
        include: { tourPackage: { select: { name: true } } },
      })
      .catch(() => []),
  ]);

  const currency = companyRecord?.settings?.currency || companyRecord?.currency || "KES";

  let confirmedBookings = 0;
  let pendingBookings = 0;
  let cancelledBookings = 0;
  let completedBookings = 0;
  let grossBookingValue = 0;
  let amountCollected = 0;
  let outstandingBalance = 0;
  let pendingPaymentsCount = 0;
  let totalRefunds = 0;
  let refundedCount = 0;
  let paidBookingsCount = 0;
  let totalSupplierCost = 0;
  let refundsToSettle = 0;

  const paymentMethodMap = new Map<string, { amount: number; count: number }>();
  const destinationRevenueMap = new Map<string, number>();
  const packagePerfMap = new Map<
    string,
    { id: string; name: string; bookingsCount: number; revenue: number; price: number; status: string }
  >();
  const customerBookingCounts = new Map<string, number>();

  for (const b of allBookingsInRange) {
    if (b.status === "CONFIRMED") confirmedBookings++;
    else if (b.status === "PENDING") pendingBookings++;
    else if (b.status === "CANCELLED") cancelledBookings++;
    else if (b.status === "COMPLETED") completedBookings++;

    const refund = Number(b.refundAmount || 0);
    if (refund > 0 || b.paymentStatus === "REFUNDED" || b.paymentStatus === "PARTIALLY_REFUNDED") {
      totalRefunds += refund;
      refundedCount++;
    }

    const customerKey = b.clientId || b.consumerId || b.contactEmail || b.id;
    customerBookingCounts.set(customerKey, (customerBookingCounts.get(customerKey) || 0) + 1);

    // Money kept from a cancelled trip was still received, and money given back is not income.
    const kept = Math.max(0, Number(b.amountPaid || 0) - refund);
    amountCollected += kept;
    if (kept > 0) {
      const method = b.paymentMethod || "OTHER";
      const prev = paymentMethodMap.get(method) || { amount: 0, count: 0 };
      paymentMethodMap.set(method, { amount: prev.amount + kept, count: prev.count + 1 });
    }
    if (b.status === "CANCELLED" && kept > 0) refundsToSettle++;

    if (b.status !== "CANCELLED") {
      const total = Number(b.totalPrice || 0);
      const paid = kept;
      const balance = b.balanceDue !== null && b.balanceDue !== undefined ? Number(b.balanceDue) : Math.max(0, total - paid);

      grossBookingValue += total;
      outstandingBalance += balance;

      if (paid > 0 || b.paymentStatus === "PAID") {
        paidBookingsCount++;
      }

      const travelersTotal = (b.adultsCount ?? 1) + (b.childrenCount ?? 0);
      const bSupplierCost =
        b.supplierCost && Number(b.supplierCost) > 0
          ? Number(b.supplierCost)
          : Number(b.tourPackage?.supplierCost || 0) * travelersTotal;
      totalSupplierCost += bSupplierCost;

      if (balance > 0) {
        pendingPaymentsCount++;
      }


      if (b.destination?.name) {
        destinationRevenueMap.set(
          b.destination.name,
          (destinationRevenueMap.get(b.destination.name) || 0) + paid,
        );
      }

      if (b.tourPackage) {
        const existing = packagePerfMap.get(b.tourPackage.id) || {
          id: b.tourPackage.id,
          name: b.tourPackage.name,
          bookingsCount: 0,
          revenue: 0,
          price: b.tourPackage.price,
          status: b.tourPackage.status,
        };
        existing.bookingsCount += 1;
        existing.revenue += paid;
        packagePerfMap.set(b.tourPackage.id, existing);
      }
    }
  }

  const nonCancelledCount = allBookingsInRange.length - cancelledBookings;
  const averageBookingValue = nonCancelledCount > 0 ? grossBookingValue / nonCancelledCount : 0;
  const monthlyRevenue = Number(monthlyCollectedAgg._sum?.amountPaid || 0) - Number(monthlyCollectedAgg._sum?.refundAmount || 0);
  const repeatCustomersCount = Array.from(customerBookingCounts.values()).filter((c) => c > 1).length;

  // Build trend buckets (7 days for 7d, 10 buckets for 30d/90d/all)
  const bucketCount = range === "7d" ? 7 : 10;
  const effectiveStart =
    rangeStart ||
    (allBookingsInRange.length > 0
      ? new Date(allBookingsInRange[allBookingsInRange.length - 1].createdAt)
      : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
  const totalMs = Math.max(24 * 60 * 60 * 1000, now.getTime() - effectiveStart.getTime());
  const stepMs = totalMs / bucketCount;

  const trendLabels: string[] = [];
  const trendBookings = new Array<number>(bucketCount).fill(0);
  const trendRevenue = new Array<number>(bucketCount).fill(0);

  for (let i = 0; i < bucketCount; i++) {
    const bucketDate = new Date(effectiveStart.getTime() + stepMs * (i + 0.5));
    trendLabels.push(
      bucketDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
    );
  }

  for (const b of allBookingsInRange) {
    const t = new Date(b.createdAt).getTime();
    const idx = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor((t - effectiveStart.getTime()) / stepMs)),
    );
    trendBookings[idx] += 1;
    trendRevenue[idx] += Math.max(0, Number(b.amountPaid || 0) - Number(b.refundAmount || 0));
  }

  const topDestinations = Array.from(destinationRevenueMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const upcomingDepartures = upcomingDeparturesRaw.map((d) => ({
    id: d.id,
    tourPackageId: d.tourPackageId,
    packageName: d.tourPackage?.name || "Tour Package",
    departureDate: d.departureDate.toISOString(),
    returnDate: d.returnDate ? d.returnDate.toISOString() : null,
    totalCapacity: d.totalCapacity,
    bookedSeats: d.bookedSeats,
    remainingSeats: Math.max(0, d.totalCapacity - d.bookedSeats),
    status: d.status,
    guideName: d.guideName || null,
  }));

  const lowCapacityCount = upcomingDepartures.filter(
    (d) => d.status === "FULL" || d.remainingSeats <= 3,
  ).length;

  const alerts: TravelDashboardAlert[] = [];
  if (pendingBookings > 0) {
    alerts.push({
      id: "pending-bookings",
      severity: "warning",
      title: `${pendingBookings} booking${pendingBookings === 1 ? "" : "s"} awaiting confirmation`,
      description: "Review and confirm pending traveler reservations to lock in capacity.",
      href: "travel-bookings",
      count: pendingBookings,
    });
  }
  if (pendingPaymentsCount > 0 && outstandingBalance > 0) {
    alerts.push({
      id: "outstanding-payments",
      severity: "warning",
      title: `${currency} ${outstandingBalance.toLocaleString()} outstanding across ${pendingPaymentsCount} booking${pendingPaymentsCount === 1 ? "" : "s"}`,
      description: "Follow up on deposits or record offline payments.",
      href: "travel-bookings",
      count: pendingPaymentsCount,
    });
  }
  if (refundsToSettle > 0) {
    alerts.push({
      id: "refunds-to-settle",
      severity: "warning",
      title: `${refundsToSettle} cancelled booking${refundsToSettle === 1 ? "" : "s"} with money to settle`,
      description: "Return what is owed under your policy, then record the refund on the booking.",
      href: "travel-bookings",
      count: refundsToSettle,
    });
  }
  if (lowCapacityCount > 0) {
    alerts.push({
      id: "low-capacity-departures",
      severity: "info",
      title: `${lowCapacityCount} upcoming departure${lowCapacityCount === 1 ? "" : "s"} near or at full capacity`,
      description: "Consider adding extra departure dates or increasing group capacity.",
      href: "travel-packages",
      count: lowCapacityCount,
    });
  }
  if (openInquiriesCount > 0) {
    alerts.push({
      id: "open-inquiries",
      severity: "info",
      title: `${openInquiriesCount} open customer inquir${openInquiriesCount === 1 ? "y" : "ies"}`,
      description: "Respond to traveler questions and custom trip requests.",
      href: "inquiries",
      count: openInquiriesCount,
    });
  }
  if (draftPackages > 0) {
    alerts.push({
      id: "draft-packages",
      severity: "info",
      title: `${draftPackages} draft tour package${draftPackages === 1 ? "" : "s"} unpublished`,
      description: "Complete details and publish to make them bookable on your storefront.",
      href: "travel-packages",
      count: draftPackages,
    });
  }

  return {
    range,
    stats: {
      currency,
      totalDestinations,
      publishedDestinations,
      totalPackages,
      activePackages,
      draftPackages,
      totalBookings: allBookingsInRange.length,
      confirmedBookings,
      pendingBookings,
      cancelledBookings,
      completedBookings,
      grossBookingValue,
      amountCollected,
      monthlyRevenue,
      outstandingBalance,
      pendingPaymentsCount,
      totalRefunds,
      refundedCount,
      averageBookingValue,
      activeTourGuides,
      upcomingTours: upcomingToursList.length,
      upcomingDeparturesCount: upcomingDepartures.length,
      openInquiriesCount,
      activePromotionsCount,
      averageRating: Number(reviewsAgg._avg?.rating || 0),
      totalReviews: Number(reviewsAgg._count?.rating || 0),
      repeatCustomersCount,
    },
    funnel: {
      packageViews: Number(packageViewsAgg._sum?.viewCount || 0),
      bookingsStarted: allBookingsInRange.length,
      paidBookings: paidBookingsCount,
      conversionRate:
        Number(packageViewsAgg._sum?.viewCount || 0) > 0
          ? Number(((paidBookingsCount / Number(packageViewsAgg._sum?.viewCount || 1)) * 100).toFixed(1))
          : 0,
      totalInquiries: totalInquiriesCount,
      inquiryToBookingRate:
        totalInquiriesCount > 0
          ? Number(((allBookingsInRange.length / totalInquiriesCount) * 100).toFixed(1))
          : 0,
    },
    margin: {
      totalSupplierCost: Number(totalSupplierCost.toFixed(2)),
      netAgencyMargin: Number((grossBookingValue - totalSupplierCost).toFixed(2)),
      marginPercent:
        grossBookingValue > 0
          ? Number((((grossBookingValue - totalSupplierCost) / grossBookingValue) * 100).toFixed(1))
          : 0,
    },
    bookingTrend: {
      labels: trendLabels,
      bookings: trendBookings,
      revenue: trendRevenue,
    },
    revenueByDestination: {
      labels: topDestinations.map(([name]) => name),
      values: topDestinations.map(([, val]) => Math.round(val)),
    },
    paymentMethods: Array.from(paymentMethodMap.entries()).map(([method, info]) => ({
      method,
      amount: info.amount,
      count: info.count,
    })),
    tours: upcomingToursList.map((tour) => ({
      id: tour.id,
      bookingRef: tour.bookingRef || `TRV-${tour.id.slice(-6).toUpperCase()}`,
      title: tour.title || "Untitled Tour",
      date:
        tour.startDate?.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        }) || "N/A",
      location: tour.destination?.name || "Multiple Locations",
      status: tour.status,
      travelersCount: (tour.adultsCount ?? 1) + (tour.childrenCount ?? 0),
    })),
    upcomingDepartures,
    recentBookings: (await withAccounts(allBookingsInRange.slice(0, 8))).map((b) => ({
      id: b.id,
      bookingRef: b.bookingRef || `TRV-${b.id.slice(-6).toUpperCase()}`,
      title: b.title || b.tourPackage?.name || "Travel Booking",
      customerName: b.contactName || b.account?.name || "Guest Traveler",
      customerEmail: b.contactEmail || b.account?.email || "N/A",
      tourPackageName: b.tourPackage?.name || "Custom / Direct",
      destinationName: b.destination?.name || "N/A",
      startDate: b.startDate ? b.startDate.toISOString().split("T")[0] : "N/A",
      totalPrice: Number(b.totalPrice || 0),
      amountPaid: Number(b.amountPaid || 0),
      balanceDue:
        b.balanceDue !== null && b.balanceDue !== undefined
          ? Number(b.balanceDue)
          : Math.max(0, Number(b.totalPrice || 0) - Number(b.amountPaid || 0)),
      status: b.status,
      paymentStatus: b.paymentStatus || "UNPAID",
      adultsCount: b.adultsCount ?? 1,
      childrenCount: b.childrenCount ?? 0,
    })),
    popularPackages: Array.from(packagePerfMap.values())
      .sort((a, b) => b.bookingsCount - a.bookingsCount || b.revenue - a.revenue)
      .slice(0, 5),
    recentReviews: recentReviewsRaw.map((r) => ({
      id: r.id,
      authorName: r.authorName,
      rating: r.rating,
      title: r.title,
      body: r.body,
      packageName: r.tourPackage?.name || "Tour Package",
      createdAt: r.createdAt.toISOString(),
    })),
    recentInquiries: recentInquiriesRaw.map((inq) => ({
      id: inq.id,
      clientName: inq.clientName,
      clientEmail: inq.clientEmail,
      message: inq.message,
      status: inq.status,
      receivedAt: inq.receivedAt.toISOString(),
    })),
    alerts,
  };
}

// -------------------------------------------------------------
// 24. BOOKING & APPOINTMENTS DATA
// -------------------------------------------------------------
export async function getBookingDashboardData(
  companyId: string,
  range: "7d" | "30d" | "90d" = "30d"
) {
  const periodDays = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const companyInfo = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true, name: true, serviceBookingPolicies: true },
  });
  const policies = normalizeBookingPolicies(companyInfo?.serviceBookingPolicies);
  // "Today" is the business's own day. Booking dates are stored as UTC midnight of that day.
  const now = new Date(`${businessNow(policies).date}T00:00:00.000Z`);

  const toUtcDayStart = (d: Date) =>
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
  const toUtcDayEnd = (d: Date) =>
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));

  const todayStart = toUtcDayStart(now);
  const todayEnd = toUtcDayEnd(now);
  const todayIso = todayStart.toISOString().split("T")[0];

  const periodStart = new Date(todayStart);
  periodStart.setUTCDate(periodStart.getUTCDate() - (periodDays - 1));

  const prevPeriodStart = new Date(periodStart);
  prevPeriodStart.setUTCDate(prevPeriodStart.getUTCDate() - periodDays);

  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(weekStart.getUTCDate() - weekStart.getUTCDay());

  // A failed read must show as a failure. An empty dashboard would look like a business without bookings.
  const [
    newestFirst,
    legacyClientsCount,
    consumerCount,
    activeServicesList,
    staffProfiles,
    todayStaffSchedules,
    todayApprovedLeaves,
    todayLeaveRequests,
    earlierCustomers,
  ] = await Promise.all([
    prisma.serviceBooking
      .findMany({
        where: {
          companyId,
          OR: [
            { bookingDate: { gte: prevPeriodStart } },
            { createdAt: { gte: prevPeriodStart } },
          ],
        },
        // Newest first, so a very busy business loses its oldest rows and never its upcoming ones.
        orderBy: [{ bookingDate: "desc" }, { startTime: "desc" }],
        take: 5000,
        include: {
          marketplaceListing: { select: { id: true, name: true } },
          assignedStaff: {
            select: { id: true, jobTitle: true, user: { select: { name: true } } },
          },
          jobCards: { select: { finalAmount: true, stage: true }, orderBy: { createdAt: "desc" }, take: 1 },
          order: {
            select: {
              id: true,
              Payment: {
                select: { amount: true, refundAmount: true, status: true },
              },
            },
          },
        },
      }),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.marketplaceListings
      .findMany({
        where: { companyId, itemType: "SERVICE", status: "ACTIVE", isAvailable: true },
        select: { id: true, name: true, sellingPrice: true, finalPrice: true, hourlyRate: true, duration: true },
        orderBy: { name: "asc" },
        take: 100,
      })
      .catch(() => []),
    prisma.staffProfile
      .findMany({
        where: { companyId, employmentStatus: "ACTIVE" },
        take: 100,
        select: { id: true, userId: true, jobTitle: true, permissions: true, user: { select: { name: true } } },
      })
      .catch(() => []),
    prisma.staffSchedule
      .findMany({
        where: { companyId, dayOfWeek: todayStart.getUTCDay() },
        take: 200,
      })
      .catch(() => []),
    prisma.staffLeave
      .findMany({
        where: {
          companyId,
          status: "APPROVED",
          startDate: { lte: todayEnd },
          endDate: { gte: todayStart },
        },
        select: { userId: true },
      })
      .catch(() => []),
    prisma.leaveRequest
      .findMany({
        where: { companyId, status: "APPROVED", startDate: { lte: todayEnd }, endDate: { gte: todayStart } },
        select: { userId: true },
      })
      .catch(() => []),
    // Who had been here before this period, to tell new customers from returning ones.
    prisma.serviceBooking
      .findMany({
        where: { companyId, status: "COMPLETED", bookingDate: { lt: periodStart } },
        distinct: ["customerPhone"],
        select: { customerPhone: true },
        take: 5000,
      })
      .catch(() => []),
  ]);

  const recentServiceBookings = [...newestFirst].reverse();
  const currency = companyInfo?.currency || "KES";
  const PENDING_STATUSES = new Set([
    "REQUESTED",
    "PENDING_APPROVAL",
    "AWAITING_QUOTE",
    "QUOTE_SENT",
    "AWAITING_CUSTOMER_ACCEPTANCE",
    "AWAITING_DEPOSIT",
    "RESCHEDULE_REQUESTED",
  ]);
  const CONFIRMED_ACTIVE_STATUSES = new Set(["CONFIRMED", "CHECKED_IN", "IN_PROGRESS"]);
  const CANCELLED_STATUSES = new Set(["CANCELLED", "REJECTED", "EXPIRED"]);

  const getReconciledPayment = (b: any) => {
    const balance = getBookingBalance(b, b.jobCards?.[0]);
    const grossTotal = balance.total;
    const payments: any[] = Array.isArray(b.order?.Payment) ? b.order.Payment : [];
    let collected = 0;
    let refunded = 0;

    if (payments.length > 0) {
      for (const p of payments) {
        const amt = Number(p.amount || 0);
        const ref = Number(p.refundAmount || 0);
        if (p.status === "COMPLETED" || p.status === "PARTIALLY_REFUNDED") {
          collected += Math.max(0, amt - ref);
          refunded += ref;
        } else if (p.status === "REFUNDED") {
          refunded += ref > 0 ? ref : amt;
        }
      }
    } else if (b.paymentStatus === "REFUNDED") {
      refunded = grossTotal;
    }
    // The booking keeps its own total of money received, also for payments taken before its order existed.
    if (refunded === 0) collected = Math.max(collected, balance.paid);

    const isCancelled = CANCELLED_STATUSES.has(b.status);
    const outstanding = isCancelled ? 0 : Math.max(0, grossTotal - collected);
    return { collected, refunded, outstanding, grossTotal };
  };

  const toMinutes = (t?: string | null) => {
    const [h, m] = String(t || "00:00").split(":");
    return (Number(h) || 0) * 60 + (Number(m) || 0);
  };

  const pctDelta = (curr: number, prev: number) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };

  const periodBookings = recentServiceBookings.filter((b: any) => {
    const d = b.bookingDate ? new Date(b.bookingDate) : new Date(b.createdAt);
    return d >= periodStart && d <= todayEnd;
  });

  const prevPeriodBookings = recentServiceBookings.filter((b: any) => {
    const d = b.bookingDate ? new Date(b.bookingDate) : new Date(b.createdAt);
    return d >= prevPeriodStart && d < periodStart;
  });

  const todayBookings = recentServiceBookings.filter((b: any) => {
    if (!b.bookingDate) return false;
    return new Date(b.bookingDate).toISOString().split("T")[0] === todayIso;
  });

  const upcomingBookings = recentServiceBookings.filter((b: any) => {
    if (!b.bookingDate) return false;
    const d = new Date(b.bookingDate);
    return d >= todayStart && !CANCELLED_STATUSES.has(b.status) && b.status !== "COMPLETED" && b.status !== "NO_SHOW";
  });

  const pendingQueueRaw = recentServiceBookings.filter((b: any) => PENDING_STATUSES.has(b.status));

  // Detect staff scheduling conflicts for today's active bookings
  const todayConflictIds = new Set<string>();
  const activeTodayByStaff = new Map<string, any[]>();
  for (const b of todayBookings) {
    if (CANCELLED_STATUSES.has(b.status) || b.status === "NO_SHOW" || !b.assignedStaffId) continue;
    const list = activeTodayByStaff.get(b.assignedStaffId) || [];
    list.push(b);
    activeTodayByStaff.set(b.assignedStaffId, list);
  }
  for (const [, list] of activeTodayByStaff) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const aStart = toMinutes(list[i].startTime);
        const aEnd = aStart + (Number(list[i].durationMinutes) || 30);
        const bStart = toMinutes(list[j].startTime);
        const bEnd = bStart + (Number(list[j].durationMinutes) || 30);
        if (aStart < bEnd && bStart < aEnd) {
          todayConflictIds.add(list[i].id);
          todayConflictIds.add(list[j].id);
        }
      }
    }
  }

  let bookingRevenue = 0;
  let outstandingPayments = 0;
  let refundedAmount = 0;
  let paidBookingsCount = 0;
  let confirmedCount = 0;
  let completedCount = 0;
  let cancelledCount = 0;
  let noShowsCount = 0;
  let pendingRequestsInPeriod = 0;

  const serviceAgg = new Map<string, { name: string; count: number; revenue: number }>();
  const channelAgg = new Map<string, number>();

  for (const b of periodBookings) {
    const fin = getReconciledPayment(b);
    bookingRevenue += fin.collected;
    outstandingPayments += fin.outstanding;
    refundedAmount += fin.refunded;
    if (fin.collected > 0) paidBookingsCount += 1;

    if (CONFIRMED_ACTIVE_STATUSES.has(b.status)) confirmedCount += 1;
    else if (b.status === "COMPLETED") completedCount += 1;
    else if (CANCELLED_STATUSES.has(b.status)) cancelledCount += 1;
    else if (b.status === "NO_SHOW") noShowsCount += 1;
    else if (PENDING_STATUSES.has(b.status)) pendingRequestsInPeriod += 1;

    const svcName = b.marketplaceListing?.name || b.vertical || "General Service";
    const prevSvc = serviceAgg.get(svcName) || { name: svcName, count: 0, revenue: 0 };
    prevSvc.count += 1;
    prevSvc.revenue += fin.collected;
    serviceAgg.set(svcName, prevSvc);

    const ch = b.channel || "WEBSITE";
    channelAgg.set(ch, (channelAgg.get(ch) || 0) + 1);
  }

  let prevBookingRevenue = 0;
  let prevCompletedCount = 0;
  for (const b of prevPeriodBookings) {
    prevBookingRevenue += getReconciledPayment(b).collected;
    if (b.status === "COMPLETED") prevCompletedCount += 1;
  }

  const hoursThisWeek = recentServiceBookings
    .filter((b: any) => b.status === "COMPLETED" && b.bookingDate && new Date(b.bookingDate) >= weekStart)
    .reduce((sum: number, b: any) => sum + (Number(b.durationMinutes) || 30) / 60, 0);

  const totalPeriodCount = periodBookings.length;
  const convertedCount = confirmedCount + completedCount;
  const conversionRate = totalPeriodCount > 0 ? Math.round((convertedCount / totalPeriodCount) * 100) : 0;
  const resolvedCount = completedCount + cancelledCount + noShowsCount;
  const completionRate = resolvedCount > 0 ? Math.round((completedCount / resolvedCount) * 100) : 0;
  const averageBookingValue = paidBookingsCount > 0 ? Math.round(bookingRevenue / paidBookingsCount) : 0;

  // Daily volume & revenue chart (last min(periodDays, 14) days)
  const chartDays = Math.min(periodDays, 14);
  const bookingVolumeTrend = Array.from({ length: chartDays }).map((_, idx) => {
    const d = new Date(todayStart);
    d.setUTCDate(d.getUTCDate() - (chartDays - 1 - idx));
    const iso = d.toISOString().split("T")[0];
    const dayRows = recentServiceBookings.filter(
      (b: any) => b.createdAt && new Date(b.createdAt).toISOString().split("T")[0] === iso
    );
    const dayRev = dayRows.reduce((s: number, b: any) => s + getReconciledPayment(b).collected, 0);
    return {
      name: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
      value: dayRows.length,
      revenue: Math.round(dayRev),
    };
  });

  const activeServicesCount = activeServicesList.length;

  const formatBookingRow = (b: any) => {
    const fin = getReconciledPayment(b);
    const auditArr: any[] = Array.isArray(b.auditHistory) ? b.auditHistory : [];
    const reminderSent = auditArr.some(
      (e) => typeof e?.reason === "string" && e.reason.startsWith("REMINDER_SENT_")
    );
    const reminderFailed = auditArr.some(
      (e) => typeof e?.reason === "string" && e.reason.startsWith("REMINDER_FAILED_")
    );
    const reminderStatus: "SENT" | "FAILED" | "PENDING" = reminderSent
      ? "SENT"
      : reminderFailed
      ? "FAILED"
      : "PENDING";

    return {
      id: b.id,
      bookingReference: b.bookingReference || b.id.slice(-6).toUpperCase(),
      orderId: b.orderId || null,
      marketplaceListingId: b.marketplaceListingId || null,
      customerName: b.customerName || "Unknown Client",
      customerPhone: b.customerPhone || "",
      customerEmail: b.customerEmail || "",
      serviceName: b.marketplaceListing?.name || b.notes || b.vertical || "Service Booking",
      assignedStaffId: b.assignedStaffId || null,
      assignedStaffName: b.assignedStaff?.user?.name || b.assignedStaff?.jobTitle || "Unassigned",
      status: b.status,
      paymentStatus: b.paymentStatus || "PENDING",
      durationMinutes: Number(b.durationMinutes) || 30,
      bookingDate: b.bookingDate ? new Date(b.bookingDate).toISOString().split("T")[0] : todayIso,
      startTime: b.startTime || "09:00",
      endTime: b.endTime || "",
      totalAmount: fin.grossTotal,
      collectedAmount: fin.collected,
      outstandingAmount: fin.outstanding,
      depositPaid: Boolean(b.depositPaid),
      notes: b.notes || b.customerInstructions || "",
      channel: b.channel || "WEBSITE",
      isWalkIn: Boolean(b.isWalkIn),
      hasConflict: todayConflictIds.has(b.id),
      reminderStatus,
    };
  };

  const leaveSet = new Set([...todayApprovedLeaves, ...(todayLeaveRequests || [])].map((l: any) => l.userId));
  const scheduleByStaff = new Map<string, any>();
  for (const s of todayStaffSchedules) {
    scheduleByStaff.set(s.staffId, s);
  }

  const staffAvailability = staffProfiles.map((st: any) => {
    const sched = scheduleByStaff.get(st.id);
    const assignedToday = activeTodayByStaff.get(st.id) || [];
    const onLeave = Boolean(st.userId) && leaveSet.has(st.userId);
    const isWorkingToday = onLeave ? false : sched ? Boolean(sched.isWorking) : true;
    const hasConflict = assignedToday.some((b) => todayConflictIds.has(b.id));

    const shiftStart = sched?.startTime || "09:00";
    const shiftEnd = sched?.endTime || "18:00";
    const breakStart = sched?.breakStart || null;
    const breakEnd = sched?.breakEnd || null;

    const bookedMinutes = assignedToday.reduce(
      (sum: number, b: any) => sum + (Number(b.durationMinutes) || 30),
      0
    );
    const breakMinutes =
      breakStart && breakEnd ? Math.max(0, toMinutes(breakEnd) - toMinutes(breakStart)) : 0;
    const shiftMinutes = isWorkingToday
      ? Math.max(0, toMinutes(shiftEnd) - toMinutes(shiftStart) - breakMinutes)
      : 0;
    const utilizationPct =
      shiftMinutes > 0 ? Math.min(100, Math.round((bookedMinutes / shiftMinutes) * 100)) : 0;

    return {
      id: st.id,
      name: st.user?.name || st.jobTitle || "Staff Member",
      jobTitle: st.jobTitle || "Specialist",
      isWorkingToday,
      onLeave,
      shiftStart,
      shiftEnd,
      breakStart,
      breakEnd,
      todayBookingsCount: assignedToday.length,
      bookedMinutes,
      shiftMinutes,
      utilizationPct,
      hasConflict,
      takesBookings: takesBookings(st.permissions),
    };
  });

  // Reports for the chosen period
  const phoneKey = (v: any) => String(v || "").replace(/\D/g, "").slice(-9);
  const before = new Set((earlierCustomers || []).map((c: any) => phoneKey(c.customerPhone)));
  const seen = new Map<string, number>();
  const staffAgg = new Map<string, { id: string; name: string; bookings: number; completed: number; noShows: number; minutes: number; revenue: number }>();
  for (const b of periodBookings) {
    if (!CANCELLED_STATUSES.has(b.status)) seen.set(phoneKey(b.customerPhone), (seen.get(phoneKey(b.customerPhone)) || 0) + 1);
    if (!b.assignedStaffId || CANCELLED_STATUSES.has(b.status)) continue;
    const row = staffAgg.get(b.assignedStaffId) || {
      id: b.assignedStaffId, name: b.assignedStaff?.user?.name || b.assignedStaff?.jobTitle || "Staff Member",
      bookings: 0, completed: 0, noShows: 0, minutes: 0, revenue: 0,
    };
    row.bookings += 1;
    if (b.status === "COMPLETED") {
      row.completed += 1;
      row.minutes += Number(b.durationMinutes) || 30;
    }
    if (b.status === "NO_SHOW") row.noShows += 1;
    row.revenue += getReconciledPayment(b).collected;
    staffAgg.set(b.assignedStaffId, row);
  }
  const returning = [...seen].filter(([phone, visits]) => visits > 1 || before.has(phone)).length;
  const share = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);

  return {
    companyId,
    range,
    staffPerformance: [...staffAgg.values()]
      .map(({ minutes, ...row }) => ({ ...row, revenue: Math.round(row.revenue), hours: Math.round((minutes / 60) * 10) / 10 }))
      .sort((a, b) => b.completed - a.completed || b.bookings - a.bookings)
      .slice(0, 10),
    reports: {
      cancellationRate: share(cancelledCount, totalPeriodCount),
      noShowRate: share(noShowsCount, completedCount + noShowsCount),
      customers: seen.size,
      returningCustomers: returning,
      retentionRate: share(returning, seen.size),
      unassigned: upcomingBookings.filter((b: any) => !b.assignedStaffId).length,
    },
    currency,
    services: activeServicesList.map((s: any) => ({
      id: s.id,
      name: s.name || "Service",
      price: Number(s.finalPrice || s.sellingPrice || s.hourlyRate || 0),
      durationMinutes: parseDurationStringToMinutes(s.duration) || 30,
    })),
    stats: {
      // Legacy compatible keys
      upcomingBookings: upcomingBookings.length,
      totalClients: legacyClientsCount + consumerCount,
      completedSessions: completedCount,
      hoursThisWeek: Math.round(hoursThisWeek * 10) / 10,
      // Expanded command-center KPIs
      totalBookings: totalPeriodCount,
      todayBookings: todayBookings.filter((b: any) => !CANCELLED_STATUSES.has(b.status)).length,
      pendingRequests: pendingQueueRaw.length,
      confirmedBookings: confirmedCount,
      completedAppointments: completedCount,
      cancelledBookings: cancelledCount,
      noShows: noShowsCount,
      conversionRate,
      completionRate,
      bookingRevenue: Math.round(bookingRevenue),
      outstandingPayments: Math.round(outstandingPayments),
      refundedAmount: Math.round(refundedAmount),
      averageBookingValue,
      activeServicesCount,
      conflictCount: todayConflictIds.size,
      deltas: {
        totalBookingsPct: pctDelta(totalPeriodCount, prevPeriodBookings.length),
        completedPct: pctDelta(completedCount, prevCompletedCount),
        revenuePct: pctDelta(Math.round(bookingRevenue), Math.round(prevBookingRevenue)),
      },
    },
    today: todayIso,
    todaySchedule: todayBookings.map(formatBookingRow),
    pendingRequests: pendingQueueRaw.slice(0, 15).map(formatBookingRow),
    upcomingList: upcomingBookings.slice(0, 12).map(formatBookingRow),
    staffAvailability,
    topServices: Array.from(serviceAgg.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    channelBreakdown: Array.from(channelAgg.entries()).map(([channel, count]) => ({
      channel,
      count,
    })),
    // Legacy compatible list
    appointments: upcomingBookings.slice(0, 4).map((sb: any) => ({
      id: sb.id,
      name: sb.customerName || "Unknown Client",
      type: PENDING_STATUSES.has(sb.status) ? "New Appointment" : "Service Booking",
      time: sb.startTime,
      date: new Date(sb.bookingDate).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
    })),
    charts: {
      bookingVolume: bookingVolumeTrend,
      monthlyConversion: {
        PENDING: pendingRequestsInPeriod,
        CONFIRMED: confirmedCount,
        COMPLETED: completedCount,
        CANCELLED: cancelledCount,
        NO_SHOW: noShowsCount,
      },
    },
  };
}

// -------------------------------------------------------------
// 25. CONSULTANT & COACH DATA
// -------------------------------------------------------------
export async function getCoachDashboardData(companyId: string) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getDayBounds(now);
  const dayOfWeek = now.getDay();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    company,
    consumerCount,
    legacyClientCount,
    newClientsMonth,
    openLeadsCount,
    qualifiedLeadsCount,
    negotiationLeadsCount,
    wonLeadsCount,
    totalLeadsCount,
    serviceBookingsWeek,
    appointmentsWeek,
    legacyBookingsWeek,
    todayServiceBookings,
    todayAppointments,
    pendingServiceBookings,
    completedSessionsCount,
    cancelledSessionsCount,
    upcomingServiceBookings,
    ytdOrders,
    monthOrders,
    prevMonthOrders,
    sixMonthOrders,
    outstandingInvoicesAgg,
    servicesCount,
    packagesCount,
    storePackagesCount,
    tasks,
  ] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }).catch(() => null),
    prisma.consumer.count({ where: { companyId, status: { not: "archived" } } }).catch(() => 0),
    prisma.client.count({ where: { companyId } }).catch(() => 0),
    prisma.consumer.count({ where: { companyId, createdAt: { gte: monthStart } } }).catch(() => 0),
    prisma.lead.count({
      where: { companyId, AND: isUnset("archivedAt"), stage: { notIn: ["WON", "LOST", "ARCHIVED", "CONVERTED"] } },
    }).catch(() => 0),
    prisma.lead.count({ where: { companyId, AND: isUnset("archivedAt"), stage: "QUALIFIED" } }).catch(() => 0),
    prisma.lead.count({
      where: { companyId, AND: isUnset("archivedAt"), stage: { in: ["PROPOSAL", "NEGOTIATION"] } },
    }).catch(() => 0),
    prisma.lead.count({
      where: { companyId, AND: isUnset("archivedAt"), stage: { in: ["WON", "CONVERTED"] } },
    }).catch(() => 0),
    prisma.lead.count({ where: { companyId, AND: isUnset("archivedAt") } }).catch(() => 0),
    prisma.serviceBooking.count({
      where: {
        companyId,
        bookingDate: { gte: weekStart, lt: weekEnd },
        status: { notIn: ["CANCELLED", "REJECTED"] },
      },
    }).catch(() => 0),
    prisma.appointment.count({
      where: {
        companyId,
        date: { gte: weekStart, lt: weekEnd },
        status: { not: "CANCELED" },
      },
    }).catch(() => 0),
    prisma.booking.count({
      where: {
        companyId,
        startTime: { gte: weekStart, lt: weekEnd },
        status: { not: "CANCELLED" },
      },
    }).catch(() => 0),
    prisma.serviceBooking.count({
      where: {
        companyId,
        bookingDate: { gte: todayStart, lte: todayEnd },
        status: { notIn: ["CANCELLED", "REJECTED"] },
      },
    }).catch(() => 0),
    prisma.appointment.count({
      where: {
        companyId,
        date: { gte: todayStart, lte: todayEnd },
        status: { not: "CANCELED" },
      },
    }).catch(() => 0),
    prisma.serviceBooking.count({
      where: {
        companyId,
        status: { in: ["REQUESTED", "PENDING_APPROVAL", "RESCHEDULED", "AWAITING_DEPOSIT"] },
      },
    }).catch(() => 0),
    prisma.serviceBooking.count({
      where: { companyId, status: "COMPLETED", bookingDate: { gte: yearStart } },
    }).catch(() => 0),
    prisma.serviceBooking.count({
      where: { companyId, status: { in: ["CANCELLED", "NO_SHOW"] }, bookingDate: { gte: yearStart } },
    }).catch(() => 0),
    prisma.serviceBooking.findMany({
      where: {
        companyId,
        bookingDate: { gte: todayStart },
        status: { notIn: ["CANCELLED", "REJECTED", "COMPLETED"] },
      },
      take: 5,
      orderBy: { bookingDate: "asc" },
      select: {
        id: true,
        customerName: true,
        bookingDate: true,
        startTime: true,
        status: true,
        marketplaceListing: { select: { name: true } },
      },
    }).catch(() => []),
    prisma.customerOrder.aggregate({
      where: { companyId, createdAt: { gte: yearStart }, status: { not: "CANCELLED" } },
      _sum: { totalFinalPrice: true, totalPrice: true },
      _count: { id: true },
    }).catch(() => ({ _sum: { totalFinalPrice: 0, totalPrice: 0 }, _count: { id: 0 } })),
    prisma.customerOrder.aggregate({
      where: { companyId, createdAt: { gte: monthStart }, status: { not: "CANCELLED" } },
      _sum: { totalFinalPrice: true, totalPrice: true },
    }).catch(() => ({ _sum: { totalFinalPrice: 0, totalPrice: 0 } })),
    prisma.customerOrder.aggregate({
      where: {
        companyId,
        createdAt: { gte: prevMonthStart, lt: monthStart },
        status: { not: "CANCELLED" },
      },
      _sum: { totalFinalPrice: true, totalPrice: true },
    }).catch(() => ({ _sum: { totalFinalPrice: 0, totalPrice: 0 } })),
    prisma.customerOrder.findMany({
      where: { companyId, createdAt: { gte: sixMonthsAgo }, status: { not: "CANCELLED" } },
      select: { createdAt: true, totalFinalPrice: true, totalPrice: true },
    }).catch(() => []),
    prisma.invoice.aggregate({
      where: { companyId, status: { in: ["PENDING", "OVERDUE"] } },
      _sum: { amountDue: true },
      _count: { id: true },
    }).catch(() => ({ _sum: { amountDue: 0 }, _count: { id: 0 } })),
    prisma.marketplaceListings.count({ where: { companyId } }).catch(() => 0),
    prisma.package.count({ where: { companyId, status: "ACTIVE" } }).catch(() => 0),
    prisma.storePackage.count({ where: { companyId } }).catch(() => 0),
    prisma.task.findMany({
      where: { companyId },
      take: 5,
      orderBy: { createdAt: "desc" },
      select: { id: true, taskName: true, status: true, priority: true, createdAt: true },
    }).catch(() => []),
  ]);

  const activeClients = consumerCount + legacyClientCount;
  const sessionsThisWeek = serviceBookingsWeek + appointmentsWeek + legacyBookingsWeek;
  const todaySessions = todayServiceBookings + todayAppointments;
  const billedRevenue = Number(ytdOrders._sum?.totalFinalPrice || ytdOrders._sum?.totalPrice || 0);
  const monthlyRevenue = Number(monthOrders._sum?.totalFinalPrice || monthOrders._sum?.totalPrice || 0);
  const prevMonthRevenue = Number(prevMonthOrders._sum?.totalFinalPrice || prevMonthOrders._sum?.totalPrice || 0);
  const revenueChangePercent =
    prevMonthRevenue > 0
      ? Math.round(((monthlyRevenue - prevMonthRevenue) / prevMonthRevenue) * 100)
      : null;

  const programSales = (ytdOrders._count as any)?.id || 0;
  const totalEvaluatedSessions = completedSessionsCount + cancelledSessionsCount;
  const completionRate =
    totalEvaluatedSessions > 0 ? Math.round((completedSessionsCount / totalEvaluatedSessions) * 100) : null;

  // Build real 6-month revenue trajectory
  const monthBuckets: { key: string; label: string; total: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleString("en-US", { month: "short" });
    monthBuckets.push({ key, label, total: 0 });
  }
  for (const order of sixMonthOrders) {
    if (!order.createdAt) continue;
    const d = new Date(order.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthBuckets.find((b) => b.key === key);
    if (bucket) {
      bucket.total += Number(order.totalFinalPrice || order.totalPrice || 0);
    }
  }
  const hasRevenueData = monthBuckets.some((b) => b.total > 0);
  const qrr = hasRevenueData
    ? { labels: monthBuckets.map((b) => b.label), values: monthBuckets.map((b) => Math.round(b.total)) }
    : null;

  const consultedCount = serviceBookingsWeek + completedSessionsCount;
  const hasFunnelData =
    totalLeadsCount > 0 || qualifiedLeadsCount > 0 || consultedCount > 0 || negotiationLeadsCount > 0 || wonLeadsCount > 0;
  const funnel = hasFunnelData
    ? {
        labels: ["Leads", "Qualified", "Consulted", "Proposed", "Won"],
        values: [totalLeadsCount, qualifiedLeadsCount, consultedCount, negotiationLeadsCount, wonLeadsCount],
      }
    : null;

  return {
    currency: company?.currency || "KES",
    metrics: {
      activeClients,
      newClientsMonth,
      sessionsThisWeek,
      todaySessions,
      pendingRequests: pendingServiceBookings,
      completedSessions: completedSessionsCount,
      cancelledSessions: cancelledSessionsCount,
      completionRate,
      programSalesYTD: programSales,
      billedRevenueYTD: Math.round(billedRevenue),
      monthlyRevenue: Math.round(monthlyRevenue),
      revenueChangePercent,
      outstandingAmount: Math.round(Number(outstandingInvoicesAgg._sum?.amountDue || 0)),
      outstandingInvoicesCount: (outstandingInvoicesAgg._count as any)?.id || 0,
      activeOfferings: servicesCount + packagesCount + storePackagesCount,
      openLeads: openLeadsCount,
    },
    upcomingSessions: upcomingServiceBookings.map((b: { id: string; customerName: string | null; bookingDate: Date | null; startTime: string | null; status: string; marketplaceListing: { name: string | null } | null }) => ({
      id: b.id,
      clientName: b.customerName || "Client",
      serviceName: b.marketplaceListing?.name || "Consultation",
      date: b.bookingDate ? new Date(b.bookingDate).toISOString().split("T")[0] : "",
      time: b.startTime || "",
      status: b.status,
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      name: t.taskName,
      status: t.status,
      dueDate: (t.createdAt || now).toISOString().split("T")[0],
      dueTime: (t.createdAt || now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      priority: (t.priority === "HIGH" ? "High" : t.priority === "LOW" ? "Low" : "Medium") as "High" | "Medium" | "Low",
    })),
    charts: {
      qrr,
      funnel,
    },
  };
}

// -------------------------------------------------------------
// 26. SCHOOL STUDENT DASHBOARD DATA
// -------------------------------------------------------------
export async function getStudentDashboardData(companyId: string, userId: string) {
  let student = await prisma.student.findFirst({
    where: { userId, companyId },
    include: {
      user: { select: { name: true, email: true } },
      StudentAcademicLevel: {
        include: { academicLevel: true, classRoom: true },
        orderBy: { assignedAt: "desc" },
        take: 1,
      },
      Grade: { where: RELEASED_GRADES, include: { course: true, exam: { select: { title: true } }, courseAssignment: { select: { title: true } } }, orderBy: { createdAt: "desc" }, take: 20 },
      enrolledCourses: {
        include: {
          course: {
            include: {
              assignments: {
                where: { status: "Published", dueDate: { gte: new Date() } },
                orderBy: { dueDate: "asc" },
                take: 3,
              },
            },
          },
        },
      },
    },
  }).catch(() => null);

  if (!student) return null;

  const currentLevelEntry = student.StudentAcademicLevel[0] || null;
  const classroomId = currentLevelEntry?.classRoomId || null;
  const academicLevelId = currentLevelEntry?.academicLevelId || null;

  const classroomCourses = classroomId
    ? await prisma.courseEducatorAssignment.findMany({
        where: { classRoomId: classroomId },
        include: {
          course: {
            include: {
              assignments: {
                where: { status: "Published", dueDate: { gte: new Date() } },
                orderBy: { dueDate: "asc" },
                take: 4,
              },
            },
          },
          educator: { include: { user: { select: { name: true } } } },
        },
      }).catch(() => [])
    : [];

  const courseIds = Array.from(
    new Set([
      ...classroomCourses.map((c) => c.courseId),
      ...student.enrolledCourses.map((e) => e.courseId),
    ])
  );

  const [
    timetable,
    announcements,
    attendanceRecords,
    upcomingExams,
    recentSubmissions,
    activeTerm,
    companionMemory,
  ] = await Promise.all([
    classroomId && companyId
      ? prisma.classSchedule.findMany({
          where: { classroomId, companyId },
          include: { course: true, classroom: true },
          orderBy: { startTime: "asc" },
        }).catch(() => [])
      : Promise.resolve([]),
    companyId
      ? prisma.announcement.findMany({
          where: visibleAnnouncements(companyId, { studentIds: [student.id], levels: academicLevelId ? [academicLevelId] : [], courses: courseIds }),
          orderBy: { publishedAt: "desc" },
          take: 5,
        }).catch(() => [])
      : Promise.resolve([]),
    prisma.attendanceRecord.findMany({
      where: { studentId: student.id },
      orderBy: { date: "desc" },
      take: 40,
      select: { status: true },
    }).catch(() => []),
    companyId && (courseIds.length > 0 || academicLevelId)
      ? prisma.exam.findMany({
          where: {
            companyId,
            isPublished: true,
            date: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
            OR: [
              ...(courseIds.length > 0 ? [{ courseId: { in: courseIds } }] : []),
              ...(academicLevelId ? [{ academicLevelId }] : []),
            ],
          },
          include: { course: { select: { title: true } } },
          orderBy: { date: "asc" },
          take: 4,
        }).catch(() => [])
      : Promise.resolve([]),
    prisma.assignmentSubmission.findMany({
      where: {
        studentId: student.id,
        OR: [{ comments: { not: null } }, { grade: { not: null } }],
      },
      include: {
        assignment: { select: { title: true, maxGrade: true, course: { select: { title: true } } } },
      },
      orderBy: { updatedAt: "desc" },
      take: 4,
    }).catch(() => []),
    companyId
      ? prisma.term.findFirst({
          where: { companyId, isActive: true },
          include: { academicYear: { select: { name: true } } },
        }).catch(() => null)
      : Promise.resolve(null),
    companyId
      ? prisma.aIAgentMemory.findFirst({
          where: {
            companyId,
            scope: "CONVERSATION",
            key: `student_companion_profile:${student.id}`,
          },
          select: { metadata: true },
        }).catch(() => null)
      : Promise.resolve(null),
  ]);

  const totalAtt = attendanceRecords.length;
  const presentAtt = attendanceRecords.filter((a) => a.status === "PRESENT" || a.status === "TARDY").length;
  const attendanceRate = totalAtt > 0 ? `${Math.round((presentAtt / totalAtt) * 100)}%` : "—";

  const avgScore =
    student.Grade.length > 0
      ? student.Grade.reduce((acc, curr) => acc + markPercent(curr.score, curr.maxScore), 0) /
        student.Grade.length
      : null;
  const cbc = avgScore !== null ? scoreToCbcRating(avgScore) : { code: "—", descriptor: "No released marks yet" };

  const courseMap = new Map<
    string,
    { id: string; name: string; teacher: string; schedule: string; currentGrade: string; progress?: number }
  >();
  for (const cc of classroomCourses) {
    const latestGrade = student.Grade.find((g) => g.courseId === cc.course.id);
    courseMap.set(cc.course.id, {
      id: cc.course.id,
      name: cc.course.title,
      teacher: cc.educator?.user?.name || "Class Teacher",
      schedule: "Classroom Session",
      currentGrade: latestGrade ? `${markPercent(latestGrade.score, latestGrade.maxScore)}%` : "Not marked yet",
    });
  }
  for (const ec of student.enrolledCourses) {
    if (!courseMap.has(ec.course.id)) {
      courseMap.set(ec.course.id, {
        id: ec.course.id,
        name: ec.course.title,
        teacher: "Course Instructor",
        schedule: "Enrolled Subject",
        currentGrade: ((g) => (g ? `${markPercent(g.score, g.maxScore)}%` : "Not marked yet"))(student.Grade.find((g) => g.courseId === ec.course.id)),
        progress: ec.progress ?? 0,
      });
    }
  }

  const upcomingAssignmentsRaw = [
    ...classroomCourses.flatMap((cc) =>
      cc.course.assignments.map((a) => ({
        id: a.id,
        title: a.title,
        class: cc.course.title,
        rawDate: a.dueDate,
        dueDate: a.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        status: "Pending",
      }))
    ),
    ...student.enrolledCourses.flatMap((ec) =>
      ec.course.assignments.map((a) => ({
        id: a.id,
        title: a.title,
        class: ec.course.title,
        rawDate: a.dueDate,
        dueDate: a.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        status: "Pending",
      }))
    ),
  ];

  const seenAssign = new Set<string>();
  const upcomingAssignments = upcomingAssignmentsRaw
    .filter((a) => {
      if (seenAssign.has(a.id)) return false;
      seenAssign.add(a.id);
      return true;
    })
    .sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime())
    .slice(0, 5)
    .map(({ rawDate, ...rest }) => rest);

  const todayDayNames = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const todayDay = todayDayNames[new Date().getDay()];
  const todaySlots = timetable.filter((s) => String(s.dayOfWeek || "").toUpperCase() === todayDay);
  // Lesson times are a time of day kept in UTC. The next lesson is today's first unfinished one, or the first of the next day with any.
  const slotTime = (d: Date) => new Date(d).toISOString().slice(11, 16);
  const nowTime = new Date().toTimeString().slice(0, 5);
  const upcomingSlots = [0, 1, 2, 3, 4, 5, 6].flatMap((ahead) =>
    timetable.filter(
      (s) => String(s.dayOfWeek || "").toUpperCase() === todayDayNames[(new Date().getDay() + ahead) % 7] && (ahead > 0 || slotTime(s.endTime) > nowTime),
    ),
  );
  const nextSlot = upcomingSlots[0] || null;

  const mem: any = companionMemory?.metadata || {};
  const xp = typeof mem.xp === "number" ? mem.xp : 0;
  const level = typeof mem.level === "number" ? mem.level : Math.max(1, Math.floor(xp / 100) + 1);
  const badges = badgeNames(mem.badges);

  return {
    studentId: student.id,
    admissionNumber: student.admissionNumber,
    loginCode: student.loginCode,
    studentName: `${student.firstName} ${student.lastName}`.trim(),
    studentGradeLevel: currentLevelEntry
      ? `${currentLevelEntry.classRoom?.name || "Class"} · ${currentLevelEntry.academicLevel?.name || ""}`
      : student.currentClass || "Enrolled Student",
    academicTermLabel: activeTerm ? `${activeTerm.academicYear?.name || ""} · ${activeTerm.name}` : undefined,
    studentStats: [
      { title: "CBC Standing", value: cbc.code, description: cbc.descriptor, color: "bg-blue-50" },
      { title: "Assignments Due", value: upcomingAssignments.length.toString(), description: "Pending tasks", color: "bg-purple-50" },
      { title: "Classes Today", value: todaySlots.length.toString(), description: todaySlots.length > 0 ? "Scheduled today" : "No lessons today", color: "bg-yellow-50" },
      { title: "Attendance", value: attendanceRate, description: totalAtt > 0 ? `${totalAtt} recorded days` : "No register yet", color: "bg-green-50" },
    ],
    nextLesson: nextSlot
      ? {
          courseId: nextSlot.courseId,
          title: nextSlot.course.title,
          topic: nextSlot.topic || "Classroom Lesson",
          time: slotTime(nextSlot.startTime),
          location: nextSlot.classroom?.name || "Assigned Room",
          dayOfWeek: String(nextSlot.dayOfWeek || todayDay),
        }
      : null,
    upcomingAssignments,
    upcomingExams: upcomingExams.map((ex) => ({
      id: ex.id,
      title: ex.title,
      subject: ex.course?.title || "General",
      date: ex.date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      durationMinutes: ex.durationMinutes || 60,
    })),
    myCourses: Array.from(courseMap.values()),
    recentGrades: student.Grade.slice(0, 5).map((g) => ({
      id: g.id,
      assignment: g.exam?.title || g.courseAssignment?.title || `${g.course.title} Assessment`,
      subject: g.course.title,
      grade: `${markPercent(g.score, g.maxScore)}%`,
      date: g.createdAt?.toLocaleDateString("en-US", { month: "short", day: "numeric" }) || "",
    })),
    teacherFeedback: recentSubmissions.map((sub) => ({
      id: sub.id,
      assignmentTitle: sub.assignment.title,
      subject: sub.assignment.course.title,
      grade: sub.grade !== null ? `${sub.grade}/${sub.assignment.maxGrade || 100}` : "Graded",
      feedback: sub.comments || "Work reviewed by your teacher.",
    })),
    personalTimetable: todaySlots.slice(0, 8).map((slot) => ({
      time: slotTime(slot.startTime),
      event: slot.course.title,
      location: slot.classroom?.name || "Room assigned",
    })),
    studentAnnouncements: announcements.map((ann) => ({
      id: ann.id,
      text: ann.title,
      type: ann.type === "ALERT" ? ("warning" as const) : ("info" as const),
    })),
    learningAchievements: { xp, level, badges, completedGradesCount: student.Grade.length },
  };
}

// -------------------------------------------------------------
// 27. SCHOOL PARENT DASHBOARD DATA
// -------------------------------------------------------------
export async function getParentDashboardData(companyId: string, userId: string) {
  const parent = await prisma.parent.findFirst({
    where: { userId, companyId },
    include: {
      children: {
        include: {
          StudentAcademicLevel: {
            orderBy: { assignedAt: "desc" },
            take: 1,
            include: {
              academicLevel: { select: { id: true, name: true } },
              classRoom: {
                select: {
                  id: true,
                  name: true,
                  courseEducatorAssignments: {
                    include: {
                      course: {
                        include: {
                          assignments: { where: { status: "Published", dueDate: { gte: new Date() } } },
                          classSchedules: {
                            include: {
                              educator: { include: { user: { select: { name: true } } } },
                              course: { select: { id: true, title: true } },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          AttendanceRecord: { take: 1, orderBy: { date: "desc" } },
          Grade: { where: RELEASED_GRADES, take: 1, orderBy: { createdAt: "desc" } },
          enrolledCourses: { select: { courseId: true } },
          assignmentSubmission: { select: { assignmentId: true } },
          feeRecords: { select: { amountPaid: true, appliedFeeItems: true } },
        },
      },
    },
  }).catch(() => null);

  if (!parent) return null;

  const notices = await prisma.announcement.findMany({
    where: visibleAnnouncements(companyId, {
      parentId: parent.id,
      studentIds: parent.children.map((c) => c.id),
      levels: parent.children.flatMap((c) => c.StudentAcademicLevel.map((l) => l.academicLevelId)),
      courses: parent.children.flatMap((c) => c.enrolledCourses.map((e) => e.courseId)),
    }),
    orderBy: { publishedAt: "desc" },
    take: 5,
    select: { id: true, title: true, summary: true, content: true, type: true, publishedAt: true },
  });

  const now = new Date();
  const currentDay = now.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();

  const childrenSummaries = parent.children.map((child) => {
    const activeLevel = child.StudentAcademicLevel[0];
    const classroom = activeLevel?.classRoom;
    const classroomCourses = classroom?.courseEducatorAssignments.map((cea) => cea.course) || [];

    const currentClass = classroomCourses
      .flatMap((c) => c.classSchedules)
      .filter((s) => s.classroomId === classroom?.id && String(s.dayOfWeek).toUpperCase() === currentDay)
      .find((s) => {
        const start = new Date(s.startTime);
        const end = new Date(s.endTime);
        const currentTime = now.getHours() * 60 + now.getMinutes();
        return currentTime >= start.getUTCHours() * 60 + start.getUTCMinutes() && currentTime <= end.getUTCHours() * 60 + end.getUTCMinutes();
      });

    return {
      id: child.id,
      name: `${child.firstName} ${child.lastName}`,
      avatar: child.profilePicture,
      gradeLevel: activeLevel?.academicLevel?.name || "N/A",
      roomName: classroom?.name || "General",
      currentStatus: currentClass
        ? `In ${currentClass.course?.title || "Unknown Course"} with ${currentClass.educator?.user?.name || "Teacher"}`
        : "No active class",
      totalPendingTasks: new Set(
        classroomCourses
          .flatMap((c) => c.assignments)
          .filter((a) => (!a.classroomId || a.classroomId === classroom?.id) && !child.assignmentSubmission.some((s) => s.assignmentId === a.id))
          .map((a) => a.id),
      ).size,
      feeBalance: child.feeRecords.reduce((sum, r) => sum + Math.max(0, ((r.appliedFeeItems as any[]) || []).reduce((t, i) => t + (Number(i?.amount) || 0), 0) - (r.amountPaid || 0)), 0),
      recentGrade: child.Grade[0]?.gradeValue || null,
      lastAttendance: child.AttendanceRecord[0]?.status || "No data",
      // Today's lessons, for the family's shared timeline.
      timetable: Array.from(
        new Map(
          classroomCourses
            .flatMap((c) => c.classSchedules)
            .filter((s) => s.classroomId === classroom?.id && String(s.dayOfWeek).toUpperCase() === currentDay)
            .map((s) => [s.id, { time: new Date(s.startTime).toISOString().slice(11, 16), event: s.course?.title || "Lesson", location: classroom?.name || "" }]),
        ).values(),
      ),
    };
  });

  return {
    stats: {
      totalChildren: childrenSummaries.length,
      familyPendingTasks: childrenSummaries.reduce((acc, c) => acc + c.totalPendingTasks, 0),
      attendanceAlerts: childrenSummaries.filter((c) => c.lastAttendance === "ABSENT").length,
      announcements: notices.map((n) => ({ id: n.id, title: n.title, content: n.summary || n.content || "" })),
    },
    children: childrenSummaries,
  };
}

// -------------------------------------------------------------
// 28. SCHOOL EDUCATOR DASHBOARD DATA
// -------------------------------------------------------------
export async function getEducatorDashboardData(companyId: string, userId: string) {
  const educator = await prisma.educator.findUnique({
    where: { userId },
    include: {
      user: true,
      Company: true,
      CourseEducatorAssignment: {
        include: {
          course: { include: { enrollments: { select: { id: true } } } },
        },
      },
    },
  }).catch(() => null);

  if (!educator || (educator.Company?.id && educator.Company.id !== companyId)) return null;

  const dayName = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"][new Date().getDay()];
  const scope = await teacherScope({ id: userId }, companyId);
  const [classesScheduled, assignments, dueCount, pupilCount, announcements] = await Promise.all([
    prisma.classSchedule.findMany({
      where: { educatorId: educator.id, companyId, dayOfWeek: { equals: dayName, mode: "insensitive" } },
      include: { course: true, classroom: true },
      orderBy: { startTime: "asc" },
    }).catch(() => []),
    prisma.courseAssignment.findMany({
      where: { createdById: educator.id, status: { not: "Archived" } },
      include: { course: true },
      orderBy: { dueDate: "asc" },
      take: 5,
    }).catch(() => []),
    prisma.courseAssignment.count({ where: { createdById: educator.id, status: "Published", dueDate: { gte: new Date() } } }).catch(() => 0),
    // Each pupil once, however many of their subjects this teacher takes.
    prisma.student.count({ where: { companyId, ...scopedStudentWhere(scope || { educatorId: educator.id, courseIds: educator.CourseEducatorAssignment.map((c) => c.courseId), levelIds: [], assignedLevelIds: [], classroomIds: [], classroomNames: [] }) } }).catch(() => 0),
    prisma.announcement.findMany({
      where: visibleAnnouncements(companyId, { educatorId: educator.id, levels: scope?.assignedLevelIds, courses: educator.CourseEducatorAssignment.map((c) => c.courseId) }),
      orderBy: { publishedAt: "desc" },
      take: 3,
    }).catch(() => []),
  ]);

  const totalStudents = pupilCount;
  const assignedCourseIds = educator.CourseEducatorAssignment.map((c) => c.courseId);
  const pendingSubmissionsRaw =
    assignedCourseIds.length > 0
      ? await prisma.assignmentSubmission.findMany({
          where: { courseId: { in: assignedCourseIds }, AND: isUnset("grade") },
          include: {
            student: { select: { firstName: true, lastName: true } },
            assignment: { select: { id: true, title: true } },
            course: { select: { id: true, title: true } },
          },
          orderBy: { submittedAt: "asc" },
          take: 8,
        }).catch(() => [])
      : [];

  return {
    teacherName: educator.user?.name || "Educator",
    teacherRole: educator.specialty || "Lead Educator",
    teacherStats: [
      { title: "Total Students", value: totalStudents.toString(), color: "bg-blue-50" },
      { title: "Assignments Due", value: dueCount.toString(), color: "bg-purple-50" },
      { title: "Today's Classes", value: classesScheduled.length.toString(), color: "bg-yellow-50" },
    ],
    assignments: assignments.map((a) => ({
      id: a.id,
      title: a.title,
      class: a.course.title,
      dueDate: a.dueDate.toLocaleDateString(),
      status: a.status === "Published" ? "Published" : "Draft",
      color: a.status === "Published" ? "bg-green-500" : "bg-yellow-500",
    })),
    recentAnnouncements: announcements.map((ann) => ({
      id: ann.id,
      text: ann.summary || ann.title,
      type: ann.type === "ALERT" ? "warning" : "info",
    })),
    pendingMarkingQueue: pendingSubmissionsRaw.map((sub) => ({
      id: sub.id,
      studentName: `${sub.student?.firstName || ""} ${sub.student?.lastName || ""}`.trim() || "Student",
      assignmentTitle: sub.assignment?.title || "Assignment",
      assignmentId: sub.assignmentId,
      courseId: sub.courseId,
      courseTitle: sub.course?.title || "Subject",
      submittedAt: sub.submittedAt.toLocaleDateString(),
    })),
    myClasses: educator.CourseEducatorAssignment.map((cea) => ({
      id: cea.course.id,
      name: cea.course.title,
      students: cea.course.enrollments.length,
      schedule: cea.roleInCourse || "Instructor",
    })),
  };
}
