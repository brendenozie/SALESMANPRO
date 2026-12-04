/**
 * lib/services/serviceProviderDashboard.ts
 *
 * Authoritative, tenant-isolated Service Provider Command Centre aggregation service.
 * Powers both SSR (/admin/[slug]) and API (/api/admin/dashboard/serviceprovider/[slug]).
 * Uses real ServiceBooking, ServiceJobCard, StaffProfile, StaffSchedule,
 * marketplaceListings, Consumer, Testimonial, and Task records.
 */

import prisma from "@/server/db/prismadb";
import { timeStringToMinutes } from "./availabilityEngine";

export type ServiceProviderPeriod = "7d" | "30d" | "90d" | "month";

export interface DashboardBookingItem {
  id: string;
  bookingReference: string | null;
  title: string;
  clientName: string;
  clientPhone: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: string;
  paymentStatus: string;
  totalAmount: number;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  marketplaceListingId: string | null;
  jobCardId: string | null;
  jobNumber: string | null;
  jobStage: string | null;
}

export interface DashboardJobCardItem {
  id: string;
  jobNumber: string;
  vertical: string;
  stage: string;
  customerName: string;
  customerPhone: string;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  estimatedReadyDate: string | null;
  finalAmount: number;
  createdAt: string;
}

export interface SchedulingConflictItem {
  staffId: string;
  staffName: string;
  date: string;
  bookingA: { id: string; title: string; startTime: string; endTime: string };
  bookingB: { id: string; title: string; startTime: string; endTime: string };
}

export interface ServicePerformanceItem {
  id: string;
  name: string;
  bookingsCount: number;
  completedCount: number;
  cancelledCount: number;
  cancellationRate: number;
  recognizedRevenue: number;
}

export interface StaffWorkloadItem {
  id: string;
  name: string;
  jobTitle: string;
  bookingsToday: number;
  activeJobs: number;
  isScheduledToday: boolean;
}

export interface ServiceProviderDashboardData {
  period: ServiceProviderPeriod;
  currency: string;
  stats: {
    totalActiveServices: number;
    totalBookings: number;
    newBookings: number; // Today's bookings (preserved for compatibility)
    todayBookings: number;
    upcomingBookingsCount: number;
    pendingApprovals: number;
    confirmedBookings: number;
    inProgressJobs: number;
    completedJobs: number;
    completedBookings: number;
    cancelledBookings: number;
    activeStaff: number;
    activeClients: number;
    feedbackReceived: number;
    averageRating: number | null;
    hoursWorked: number;
  };
  financials: {
    recognizedRevenue: number;
    invoicedTotal: number;
    outstandingBalance: number;
    depositsCollected: number;
    refundedAmount: number;
    pendingTransactionsCount: number;
  };
  alerts: {
    pendingTasks: number;
    pendingApprovals: number;
    overdueCount: number;
    unassignedCount: number;
    conflictsCount: number;
  };
  lists: {
    todaySchedule: DashboardBookingItem[];
    pendingApprovals: DashboardBookingItem[];
    upcomingBookings: DashboardBookingItem[];
    overdueOrMissed: DashboardBookingItem[];
    unassignedBookings: DashboardBookingItem[];
    unassignedJobCards: DashboardJobCardItem[];
    schedulingConflicts: SchedulingConflictItem[];
    activeJobCards: DashboardJobCardItem[];
    recentFeedback: {
      id: string;
      quote: string;
      authorName: string | null;
      rating: number | null;
    }[];
  };
  servicePerformance: {
    topServices: ServicePerformanceItem[];
    lowActivityServices: { id: string; name: string; price: number; bookingsCount: number }[];
  };
  staffOverview: {
    staffMembers: StaffWorkloadItem[];
    availableStaffCount: number;
    busyStaffCount: number;
    unassignedBookingsCount: number;
    unassignedJobsCount: number;
    conflictsCount: number;
  };
  charts: {
    serviceTrends: { name: string; value: number; revenue: number }[];
    clientEngagement: {
      PENDING: number;
      CONFIRMED: number;
      IN_PROGRESS: number;
      COMPLETED: number;
      CANCELLED: number;
    };
    jobStages: {
      INTAKE: number;
      AWAITING_APPROVAL: number;
      IN_PROGRESS: number;
      READY: number;
      COMPLETED: number;
    };
  };
}

const PENDING_BOOKING_STATUSES = new Set([
  "PENDING",
  "REQUESTED",
  "PENDING_APPROVAL",
  "AWAITING_QUOTE",
  "QUOTE_SENT",
  "AWAITING_CUSTOMER_ACCEPTANCE",
  "AWAITING_DEPOSIT",
  "RESCHEDULE_REQUESTED",
]);

const ACTIVE_BOOKING_STATUSES = new Set([
  "PENDING",
  "REQUESTED",
  "PENDING_APPROVAL",
  "CONFIRMED",
  "RESCHEDULE_REQUESTED",
  "CHECKED_IN",
  "IN_PROGRESS",
]);

const CANCELLED_BOOKING_STATUSES = new Set([
  "CANCELLED",
  "REJECTED",
  "NO_SHOW",
  "EXPIRED",
]);

const TERMINAL_JOB_STAGES = new Set(["COMPLETED", "CANCELLED", "DELIVERED"]);
const READY_JOB_STAGES = new Set(["READY", "READY_FOR_PICKUP"]);
const APPROVAL_JOB_STAGES = new Set(["AWAITING_CUSTOMER_APPROVAL", "AWAITING_APPROVAL", "ESTIMATED"]);

export function getUtcDayBounds(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();
  const start = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));
  return { start, end, dayOfWeek: start.getUTCDay(), isoDate: start.toISOString().slice(0, 10) };
}

export function getPeriodStartUTC(period: ServiceProviderPeriod, now = new Date()): Date {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (period === "month") {
    return new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
  }
  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
  const start = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
}

export function detectSchedulingConflicts(
  bookings: DashboardBookingItem[],
): SchedulingConflictItem[] {
  const conflicts: SchedulingConflictItem[] = [];
  const byStaffDate = new Map<string, DashboardBookingItem[]>();

  for (const b of bookings) {
    if (!b.assignedStaffId || !ACTIVE_BOOKING_STATUSES.has(b.status)) continue;
    const dateKey = b.bookingDate.slice(0, 10);
    const key = `${b.assignedStaffId}:${dateKey}`;
    const list = byStaffDate.get(key) || [];
    list.push(b);
    byStaffDate.set(key, list);
  }

  for (const group of Array.from(byStaffDate.values())) {
    if (group.length < 2) continue;
    const sorted = [...group].sort(
      (a, b) => timeStringToMinutes(a.startTime) - timeStringToMinutes(b.startTime),
    );
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      const aStart = timeStringToMinutes(a.startTime);
      const aEnd = Math.max(aStart + (a.durationMinutes || 30), timeStringToMinutes(a.endTime));
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        const bStart = timeStringToMinutes(b.startTime);
        if (bStart < aEnd) {
          conflicts.push({
            staffId: a.assignedStaffId!,
            staffName: a.assignedStaffName || "Assigned Staff",
            date: a.bookingDate.slice(0, 10),
            bookingA: { id: a.id, title: a.title, startTime: a.startTime, endTime: a.endTime },
            bookingB: { id: b.id, title: b.title, startTime: b.startTime, endTime: b.endTime },
          });
        }
      }
    }
  }

  return conflicts;
}

export function computeServiceProviderFinancials(
  bookings: Array<{
    totalAmount?: number | null;
    depositAmount?: number | null;
    depositPaid?: boolean | null;
    paymentStatus?: string | null;
    status?: string | null;
  }>,
  standaloneJobCards: Array<{
    finalAmount?: number | null;
    stage?: string | null;
  }> = [],
) {
  let recognizedRevenue = 0;
  let invoicedTotal = 0;
  let depositsCollected = 0;
  let refundedAmount = 0;
  let pendingTransactionsCount = 0;

  for (const b of bookings) {
    const total = Number(b.totalAmount || 0);
    const deposit = Number(b.depositAmount || 0);
    const payStatus = String(b.paymentStatus || "PENDING").toUpperCase();
    const status = String(b.status || "").toUpperCase();

    if (payStatus === "REFUNDED") {
      refundedAmount += total;
      continue;
    }

    if (CANCELLED_BOOKING_STATUSES.has(status)) {
      if (b.depositPaid && deposit > 0) {
        depositsCollected += deposit;
        recognizedRevenue += deposit;
      }
      continue;
    }

    invoicedTotal += total;

    if (payStatus === "PAID") {
      recognizedRevenue += total;
      if (b.depositPaid && deposit > 0) depositsCollected += deposit;
    } else {
      if (b.depositPaid && deposit > 0) {
        depositsCollected += deposit;
        recognizedRevenue += Math.min(deposit, total);
      }
      if (total > 0) {
        pendingTransactionsCount += 1;
      }
    }
  }

  for (const jc of standaloneJobCards) {
    const stage = String(jc.stage || "").toUpperCase();
    if (stage === "CANCELLED") continue;
    const amt = Number(jc.finalAmount || 0);
    if (amt > 0) {
      invoicedTotal += amt;
    }
  }

  const outstandingBalance = Math.max(0, Math.round((invoicedTotal - recognizedRevenue) * 100) / 100);

  return {
    recognizedRevenue: Math.round(recognizedRevenue * 100) / 100,
    invoicedTotal: Math.round(invoicedTotal * 100) / 100,
    outstandingBalance,
    depositsCollected: Math.round(depositsCollected * 100) / 100,
    refundedAmount: Math.round(refundedAmount * 100) / 100,
    pendingTransactionsCount,
  };
}

function mapBookingRow(b: any): DashboardBookingItem {
  const firstJob = Array.isArray(b.jobCards) && b.jobCards.length > 0 ? b.jobCards[0] : null;
  return {
    id: b.id,
    bookingReference: b.bookingReference || null,
    title: b.marketplaceListing?.name || b.notes || `${b.vertical || "Service"} Booking`,
    clientName: b.customerName || "Walk-in Client",
    clientPhone: b.customerPhone || "",
    bookingDate: b.bookingDate instanceof Date ? b.bookingDate.toISOString() : String(b.bookingDate),
    startTime: b.startTime || "09:00",
    endTime: b.endTime || "09:30",
    durationMinutes: Number(b.durationMinutes || 30),
    status: String(b.status || "CONFIRMED"),
    paymentStatus: String(b.paymentStatus || "PENDING"),
    totalAmount: Number(b.totalAmount || 0),
    assignedStaffId: b.assignedStaffId || null,
    assignedStaffName: b.assignedStaff?.user?.name || b.assignedStaff?.jobTitle || null,
    marketplaceListingId: b.marketplaceListingId || null,
    jobCardId: firstJob?.id || null,
    jobNumber: firstJob?.jobNumber || null,
    jobStage: firstJob?.stage || null,
  };
}

function mapJobCardRow(jc: any): DashboardJobCardItem {
  return {
    id: jc.id,
    jobNumber: jc.jobNumber,
    vertical: String(jc.vertical || "GENERAL_SERVICE"),
    stage: String(jc.stage || "INTAKE"),
    customerName: jc.customerName || "Client",
    customerPhone: jc.customerPhone || "",
    assignedStaffId: jc.assignedStaffId || null,
    assignedStaffName: jc.assignedStaff?.user?.name || jc.assignedStaff?.jobTitle || null,
    estimatedReadyDate: jc.estimatedReadyDate
      ? new Date(jc.estimatedReadyDate).toISOString()
      : null,
    finalAmount: Number(jc.finalAmount || 0),
    createdAt: jc.createdAt ? new Date(jc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function getServiceProviderDashboardData(
  companyId: string,
  options?: { period?: ServiceProviderPeriod },
): Promise<ServiceProviderDashboardData> {
  const period: ServiceProviderPeriod = options?.period || "30d";
  const now = new Date();
  const { start: todayStart, end: todayEnd, dayOfWeek } = getUtcDayBounds(now);
  const periodStart = getPeriodStartUTC(period, now);

  // Build last 7 days UTC bounds for trend chart
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const last7Days = Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (6 - idx)));
    const { start, end } = getUtcDayBounds(d);
    return { label: dayNames[d.getUTCDay()], start, end, iso: start.toISOString().slice(0, 10) };
  });

  const [
    company,
    activeServices,
    periodBookingsRaw,
    operationalBookingsRaw,
    allJobCardsRaw,
    activeStaffRaw,
    todaySchedulesRaw,
    activeClientsCount,
    feedbackCount,
    recentFeedbackRaw,
    ratingAgg,
    pendingTasksCount,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true },
    }).catch(() => null),
    prisma.marketplaceListings.findMany({
      where: { companyId, itemType: "SERVICE", status: "ACTIVE" },
      select: { id: true, name: true, finalPrice: true, sellingPrice: true },
      take: 100,
    }).catch(() => []),
    prisma.serviceBooking.findMany({
      where: { companyId, bookingDate: { gte: periodStart } },
      orderBy: [{ bookingDate: "asc" }, { startTime: "asc" }],
      take: 500,
      include: {
        marketplaceListing: { select: { id: true, name: true } },
        assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
        jobCards: {
          where: { stage: { not: "CANCELLED" } },
          select: { id: true, jobNumber: true, stage: true },
          take: 1,
        },
      },
    }).catch(() => []),
    prisma.serviceBooking.findMany({
      where: {
        companyId,
        OR: [
          { bookingDate: { gte: todayStart } },
          {
            bookingDate: { lt: todayStart },
            status: { in: ["PENDING", "REQUESTED", "PENDING_APPROVAL", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "RESCHEDULE_REQUESTED"] },
          },
        ],
      },
      orderBy: [{ bookingDate: "asc" }, { startTime: "asc" }],
      take: 250,
      include: {
        marketplaceListing: { select: { id: true, name: true } },
        assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
        jobCards: {
          where: { stage: { not: "CANCELLED" } },
          select: { id: true, jobNumber: true, stage: true },
          take: 1,
        },
      },
    }).catch(() => []),
    prisma.serviceJobCard.findMany({
      where: {
        companyId,
        OR: [
          { stage: { notIn: ["COMPLETED", "CANCELLED", "DELIVERED"] } },
          { updatedAt: { gte: periodStart } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 250,
      include: {
        assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
      },
    }).catch(() => []),
    prisma.staffProfile.findMany({
      where: { companyId, employmentStatus: "ACTIVE" },
      select: { id: true, jobTitle: true, user: { select: { name: true } } },
      take: 100,
    }).catch(() => []),
    prisma.staffSchedule.findMany({
      where: { companyId, dayOfWeek, isWorking: true },
      select: { staffId: true },
    }).catch(() => []),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.testimonial.count({ where: { companyId } }).catch(() => 0),
    prisma.testimonial.findMany({
      where: { companyId },
      take: 4,
      orderBy: { id: "desc" },
      select: { id: true, quote: true, authorName: true, rating: true },
    }).catch(() => []),
    prisma.testimonial.aggregate({
      where: { companyId, rating: { not: null } },
      _avg: { rating: true },
    }).catch(() => ({ _avg: { rating: null } })),
    prisma.task.count({
      where: { companyId, status: { in: ["PENDING", "IN_PROGRESS"] } },
    }).catch(() => 0),
  ]);

  const currency = company?.currency || "KES";
  const periodBookings: DashboardBookingItem[] = periodBookingsRaw.map(mapBookingRow);
  const operationalBookings: DashboardBookingItem[] = operationalBookingsRaw.map(mapBookingRow);
  const allJobCards: DashboardJobCardItem[] = allJobCardsRaw.map(mapJobCardRow);

  // Operational booking slices
  const todaySchedule = operationalBookings.filter((b) => {
    const t = new Date(b.bookingDate).getTime();
    return t >= todayStart.getTime() && t <= todayEnd.getTime();
  });

  const pendingApprovalsList = operationalBookings.filter((b) =>
    PENDING_BOOKING_STATUSES.has(b.status),
  );

  const upcomingBookings = operationalBookings
    .filter((b) => {
      const t = new Date(b.bookingDate).getTime();
      return t > todayEnd.getTime() && ACTIVE_BOOKING_STATUSES.has(b.status);
    })
    .slice(0, 8);

  const overdueBookings = operationalBookings.filter((b) => {
    const t = new Date(b.bookingDate).getTime();
    return t < todayStart.getTime() && ACTIVE_BOOKING_STATUSES.has(b.status);
  });

  const unassignedBookings = operationalBookings.filter(
    (b) => !b.assignedStaffId && ACTIVE_BOOKING_STATUSES.has(b.status),
  );

  const schedulingConflicts = detectSchedulingConflicts(operationalBookings);

  // Job card slices
  const activeJobCards = allJobCards.filter((jc) => !TERMINAL_JOB_STAGES.has(jc.stage));
  const unassignedJobCards = activeJobCards.filter((jc) => !jc.assignedStaffId);
  const overdueJobCards = activeJobCards.filter(
    (jc) => jc.estimatedReadyDate && new Date(jc.estimatedReadyDate).getTime() < now.getTime(),
  );
  const completedJobs = allJobCards.filter(
    (jc) => jc.stage === "COMPLETED" || jc.stage === "DELIVERED",
  ).length;

  // Period KPI counts
  const confirmedBookings = periodBookings.filter((b) => b.status === "CONFIRMED").length;
  const completedBookingsList = periodBookings.filter((b) => b.status === "COMPLETED");
  const cancelledBookings = periodBookings.filter((b) => CANCELLED_BOOKING_STATUSES.has(b.status)).length;
  const hoursWorked =
    Math.round(
      completedBookingsList.reduce((sum, b) => sum + (b.durationMinutes || 30) / 60, 0) * 10,
    ) / 10;

  // Financials (only standalone job cards not already tied to a booking)
  const standaloneJobCards = allJobCardsRaw.filter(
    (jc: any) => !jc.bookingId && new Date(jc.createdAt).getTime() >= periodStart.getTime(),
  );
  const financials = computeServiceProviderFinancials(periodBookingsRaw, standaloneJobCards);

  // Charts: 7-day booking & recognized revenue trend
  const serviceTrends = last7Days.map((day) => {
    const dayBookings = periodBookingsRaw.filter((b: any) => {
      const t = new Date(b.bookingDate).getTime();
      return t >= day.start.getTime() && t <= day.end.getTime();
    });
    const dayFin = computeServiceProviderFinancials(dayBookings, []);
    return {
      name: day.label,
      value: dayBookings.length,
      revenue: dayFin.recognizedRevenue,
    };
  });

  // Charts: Client engagement status breakdown in period
  const clientEngagement = {
    PENDING: periodBookings.filter((b) => PENDING_BOOKING_STATUSES.has(b.status)).length,
    CONFIRMED: confirmedBookings,
    IN_PROGRESS: periodBookings.filter((b) => b.status === "CHECKED_IN" || b.status === "IN_PROGRESS").length,
    COMPLETED: completedBookingsList.length,
    CANCELLED: cancelledBookings,
  };

  // Charts: Job Card stage breakdown
  const jobStages = {
    INTAKE: activeJobCards.filter((j) => j.stage === "INTAKE").length,
    AWAITING_APPROVAL: activeJobCards.filter((j) => APPROVAL_JOB_STAGES.has(j.stage)).length,
    IN_PROGRESS: activeJobCards.filter(
      (j) => j.stage !== "INTAKE" && !APPROVAL_JOB_STAGES.has(j.stage) && !READY_JOB_STAGES.has(j.stage),
    ).length,
    READY: activeJobCards.filter((j) => READY_JOB_STAGES.has(j.stage)).length,
    COMPLETED: completedJobs,
  };

  // Service Performance
  const perfMap = new Map<string, ServicePerformanceItem>();
  for (const b of periodBookingsRaw as any[]) {
    const key = b.marketplaceListingId || "custom";
    const name = b.marketplaceListing?.name || b.vertical || "Custom Service";
    const entry = perfMap.get(key) || {
      id: key,
      name,
      bookingsCount: 0,
      completedCount: 0,
      cancelledCount: 0,
      cancellationRate: 0,
      recognizedRevenue: 0,
    };
    entry.bookingsCount += 1;
    if (b.status === "COMPLETED") entry.completedCount += 1;
    if (CANCELLED_BOOKING_STATUSES.has(b.status)) entry.cancelledCount += 1;
    if (b.paymentStatus === "PAID") {
      entry.recognizedRevenue += Number(b.totalAmount || 0);
    } else if (b.depositPaid && Number(b.depositAmount || 0) > 0) {
      entry.recognizedRevenue += Math.min(Number(b.depositAmount || 0), Number(b.totalAmount || 0));
    }
    perfMap.set(key, entry);
  }

  const topServices = Array.from(perfMap.values())
    .map((s) => ({
      ...s,
      cancellationRate: s.bookingsCount > 0 ? Math.round((s.cancelledCount / s.bookingsCount) * 100) : 0,
      recognizedRevenue: Math.round(s.recognizedRevenue * 100) / 100,
    }))
    .sort((a, b) => b.bookingsCount - a.bookingsCount || b.recognizedRevenue - a.recognizedRevenue)
    .slice(0, 6);

  const lowActivityServices = activeServices
    .map((svc: any) => ({
      id: svc.id,
      name: svc.name,
      price: Number(svc.finalPrice ?? svc.sellingPrice ?? 0),
      bookingsCount: perfMap.get(svc.id)?.bookingsCount || 0,
    }))
    .sort((a, b) => a.bookingsCount - b.bookingsCount)
    .slice(0, 4);

  // Staff Overview
  const scheduledTodaySet = new Set(todaySchedulesRaw.map((s: any) => s.staffId));
  const staffMembers: StaffWorkloadItem[] = activeStaffRaw.map((st: any) => {
    const bookingsToday = todaySchedule.filter(
      (b) => b.assignedStaffId === st.id && !CANCELLED_BOOKING_STATUSES.has(b.status),
    ).length;
    const activeJobs = activeJobCards.filter((j) => j.assignedStaffId === st.id).length;
    return {
      id: st.id,
      name: st.user?.name || st.jobTitle || "Staff Member",
      jobTitle: st.jobTitle || "Technician",
      bookingsToday,
      activeJobs,
      isScheduledToday: scheduledTodaySet.has(st.id),
    };
  });

  const busyStaffCount = staffMembers.filter((s) => s.bookingsToday > 0 || s.activeJobs > 0).length;
  const availableStaffCount = staffMembers.filter(
    (s) => (s.isScheduledToday || todaySchedulesRaw.length === 0) && s.bookingsToday === 0 && s.activeJobs === 0,
  ).length;

  const avgRatingRaw = ratingAgg?._avg?.rating;
  const averageRating =
    typeof avgRatingRaw === "number" && !isNaN(avgRatingRaw)
      ? Math.round(avgRatingRaw * 10) / 10
      : null;

  return {
    period,
    currency,
    stats: {
      totalActiveServices: activeServices.length,
      totalBookings: periodBookings.length,
      newBookings: todaySchedule.length,
      todayBookings: todaySchedule.length,
      upcomingBookingsCount: operationalBookings.filter(
        (b) => new Date(b.bookingDate).getTime() >= todayStart.getTime() && ACTIVE_BOOKING_STATUSES.has(b.status),
      ).length,
      pendingApprovals: pendingApprovalsList.length,
      confirmedBookings,
      inProgressJobs: activeJobCards.length,
      completedJobs,
      completedBookings: completedBookingsList.length,
      cancelledBookings,
      activeStaff: staffMembers.length,
      activeClients: activeClientsCount,
      feedbackReceived: feedbackCount,
      averageRating,
      hoursWorked,
    },
    financials,
    alerts: {
      pendingTasks: pendingTasksCount,
      pendingApprovals: pendingApprovalsList.length,
      overdueCount: overdueBookings.length + overdueJobCards.length,
      unassignedCount: unassignedBookings.length + unassignedJobCards.length,
      conflictsCount: schedulingConflicts.length,
    },
    lists: {
      todaySchedule: todaySchedule.slice(0, 12),
      pendingApprovals: pendingApprovalsList.slice(0, 10),
      upcomingBookings,
      overdueOrMissed: overdueBookings.slice(0, 10),
      unassignedBookings: unassignedBookings.slice(0, 10),
      unassignedJobCards: unassignedJobCards.slice(0, 10),
      schedulingConflicts: schedulingConflicts.slice(0, 10),
      activeJobCards: activeJobCards.slice(0, 8),
      recentFeedback: recentFeedbackRaw.map((f: any) => ({
        id: f.id,
        quote: f.quote || "",
        authorName: f.authorName || "Verified Client",
        rating: f.rating ?? null,
      })),
    },
    servicePerformance: {
      topServices,
      lowActivityServices,
    },
    staffOverview: {
      staffMembers,
      availableStaffCount,
      busyStaffCount,
      unassignedBookingsCount: unassignedBookings.length,
      unassignedJobsCount: unassignedJobCards.length,
      conflictsCount: schedulingConflicts.length,
    },
    charts: {
      serviceTrends,
      clientEngagement,
      jobStages,
    },
  };
}
