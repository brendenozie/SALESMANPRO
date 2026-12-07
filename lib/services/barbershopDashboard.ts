/**
 * lib/services/barbershopDashboard.ts
 *
 * Authoritative, tenant-isolated Barbershop & Grooming Command Center aggregation service.
 * Queries real ServiceBooking, StaffProfile, StaffSchedule, StaffLeave, marketplaceListings,
 * Consumer, Product, InventoryItem, CustomerOrder, and Payment records.
 */

import prisma from "@/server/db/prismadb";
import { parseDurationStringToMinutes, timeStringToMinutes } from "./availabilityEngine";
import {
  detectSchedulingConflicts,
  getPeriodStartUTC,
  getUtcDayBounds,
  type SchedulingConflictItem,
  type ServiceProviderPeriod,
} from "./serviceProviderDashboard";

export type BarbershopPeriod = ServiceProviderPeriod;

export interface BarbershopBookingItem {
  id: string;
  bookingReference: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  serviceName: string;
  marketplaceListingId: string | null;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  resourceId: string | null;
  bookingDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  isWalkIn: boolean;
  channel: string;
  notes: string | null;
  tipAmount: number;
  cutNotes: string | null;
  beautyProfile?: {
    hairOrSkinType?: string;
    allergies?: string;
    formulaBrand?: string;
    formulaShade?: string;
    developerVolume?: string;
    processingMinutes?: number;
    beforePhotoUrl?: string;
    afterPhotoUrl?: string;
  } | null;
  formulaHistory?: Array<{
    date: string;
    serviceName: string;
    formulaBrand: string;
    formulaShade: string;
    developerVolume: string;
    processingMinutes: number | null;
    notes: string;
  }>;
  reminderSentAt: string | null;
  noShowCount: number;
  activePackageSessionsRemaining?: number;
  activePackageLabel?: string | null;
}

export interface BarbershopStaffPerformanceItem {
  id: string;
  name: string;
  jobTitle: string;
  isWorkingToday: boolean;
  onLeaveToday: boolean;
  shiftStart: string | null;
  shiftEnd: string | null;
  breakStart: string | null;
  breakEnd: string | null;
  liveStatus: "IN_CHAIR" | "AVAILABLE" | "ON_BREAK" | "OFF_DUTY" | "ON_LEAVE";
  todayBookings: number;
  periodBookings: number;
  completedPeriod: number;
  revenuePeriod: number;
  commissionRate: number;
  commissionEarned: number;
  tipsPeriod: number;
  utilizationPct: number;
}

export interface BarbershopServiceItem {
  id: string;
  name: string;
  category: string | null;
  price: number;
  durationMinutes: number;
  isAvailable: boolean;
  bookingsCount: number;
  revenue: number;
}

export interface BarbershopCustomerVisit {
  id: string;
  date: string;
  serviceName: string;
  barberName: string | null;
  status: string;
  amount: number;
  cutNotes: string | null;
}

export interface BarbershopCustomerItem {
  id: string;
  name: string;
  phone: string;
  email: string;
  bookingsCount: number;
  totalSpent: number;
  lastVisit: string | null;
  noShowCount: number;
  depositRequiredFlag: boolean;
  preferredBarber: string | null;
  cutNotes: string | null;
  daysSinceLastVisit: number | null;
  isOverdueRebook: boolean;
  recentVisits: BarbershopCustomerVisit[];
}

export interface BarbershopInventoryAlertItem {
  id: string;
  productId: string;
  name: string;
  quantity: number;
  reorderThreshold: number;
  sellingPrice: number;
}

export interface BarbershopDashboardData {
  period: BarbershopPeriod;
  currency: string;
  metrics: {
    todayAppointments: number;
    completedToday: number;
    upcomingToday: number;
    pendingBookings: number;
    confirmedToday: number;
    inChairNow: number;
    cancelledToday: number;
    noShowsToday: number;
    walkInsToday: number;
    todayRevenue: number;
    dailyRevenue: number;
    weeklyRevenue: number;
    monthlyRevenue: number;
    periodRevenue: number;
    serviceRevenuePeriod: number;
    productSalesPeriod: number;
    discountsPeriod: number;
    outstandingPaymentsCount: number;
    outstandingPaymentsAmount: number;
    activeBarbers: number;
    availableBarbers: number;
    availableChairs: number;
    totalCustomers: number;
    newCustomersMonth: number;
    returningCustomers: number;
    averageAppointmentValue: number;
    groomingServices: number;
    retailProductsCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    inventoryValuation: number;
    paidAppointmentsCount: number;
    unpaidAppointmentsCount: number;
    refundedCount: number;
    refundedAmount: number;
    cancelledPeriodCount: number;
    noShowPeriodCount: number;
    totalCommissionPeriod: number;
    totalTipsPeriod: number;
    reviewsCount: number;
    averageRating: number;
  };
  todaySchedule: BarbershopBookingItem[];
  upcomingBookings: BarbershopBookingItem[];
  pendingApprovals: BarbershopBookingItem[];
  unpaidCompleted: BarbershopBookingItem[];
  conflicts: SchedulingConflictItem[];
  barbers: BarbershopStaffPerformanceItem[];
  services: BarbershopServiceItem[];
  customers: BarbershopCustomerItem[];
  lowStockProducts: BarbershopInventoryAlertItem[];
  resources: { id: string; name: string; resourceType: string; capacity: number }[];
  recentReviews: {
    id: string;
    rating: number;
    title: string | null;
    body: string;
    authorName: string;
    itemName: string;
    createdAt: string;
  }[];
  queue: {
    id: string;
    ticketNumber: string;
    clientName: string;
    service: string;
    time: string;
    status: string;
  }[];
  charts: {
    weeklyFootfall: { name: string; appointments: number }[];
    dailyTrends: { name: string; appointments: number; revenue: number }[];
    weeklyTrends: { name: string; appointments: number; revenue: number }[];
    monthlyTrends: { name: string; appointments: number; revenue: number }[];
    revenueByService: { name: string; revenue: number; count: number }[];
    revenueByBarber: { name: string; revenue: number; completed: number }[];
    paymentMethods: { method: string; amount: number; count: number }[];
  };
}

const PENDING_STATUSES = new Set([
  "DRAFT",
  "REQUESTED",
  "PENDING_APPROVAL",
  "AWAITING_QUOTE",
  "QUOTE_SENT",
  "AWAITING_CUSTOMER_ACCEPTANCE",
  "AWAITING_DEPOSIT",
  "RESCHEDULE_REQUESTED",
]);

const CANCELLED_STATUSES = new Set(["CANCELLED", "REJECTED", "EXPIRED"]);
const IN_CHAIR_STATUSES = new Set(["CHECKED_IN", "IN_PROGRESS"]);

function mapBooking(b: any, noShowByPhone?: Map<string, number>): BarbershopBookingItem {
  const props =
    b.propertyDetails && typeof b.propertyDetails === "object"
      ? (b.propertyDetails as Record<string, any>)
      : {};
  const comboTitle =
    Array.isArray(b.items) && b.items.length > 0
      ? b.items
          .map((it: any) => `${it.title}${it.quantity > 1 ? ` x${it.quantity}` : ""}`)
          .join(" + ")
      : null;

  return {
    id: b.id,
    bookingReference: b.bookingReference || null,
    customerName: b.customerName || "Walk-In Guest",
    customerPhone: b.customerPhone || "",
    customerEmail: b.customerEmail || null,
    serviceName: comboTitle || b.marketplaceListing?.name || b.notes || "Service Appointment",
    marketplaceListingId: b.marketplaceListingId || null,
    assignedStaffId: b.assignedStaffId || null,
    assignedStaffName: b.assignedStaff?.user?.name || b.assignedStaff?.jobTitle || null,
    resourceId: b.resourceId || null,
    bookingDate: b.bookingDate instanceof Date ? b.bookingDate.toISOString() : String(b.bookingDate),
    startTime: b.startTime || "09:00",
    endTime: b.endTime || "09:30",
    durationMinutes: Number(b.durationMinutes || 30),
    totalAmount: Number(b.totalAmount || b.basePrice || b.marketplaceListing?.finalPrice || b.marketplaceListing?.sellingPrice || 0),
    status: String(b.status || "CONFIRMED"),
    paymentStatus: String(b.paymentStatus || "PENDING"),
    isWalkIn: Boolean(b.isWalkIn),
    channel: String(b.channel || "WEBSITE"),
    notes: b.notes || null,
    tipAmount: Number(props.tipAmount || 0),
    cutNotes: props.cutNotes ? String(props.cutNotes) : null,
    beautyProfile: props.beautyProfile || null,
    formulaHistory: Array.isArray(props.formulaHistory) ? props.formulaHistory : [],
    reminderSentAt: props.reminderSentAt ? String(props.reminderSentAt) : null,
    noShowCount: noShowByPhone?.get(b.customerPhone || b.customerName) || 0,
  };
}

function isRealizedPaidBooking(b: { status: string; paymentStatus: string }): boolean {
  return (
    b.paymentStatus === "COMPLETED" &&
    !CANCELLED_STATUSES.has(b.status) &&
    b.status !== "NO_SHOW"
  );
}

export async function getBarbershopDashboardData(
  companyId: string,
  options?: { period?: BarbershopPeriod },
): Promise<BarbershopDashboardData> {
  const period: BarbershopPeriod = options?.period || "30d";
  const now = new Date();
  const { start: todayStart, end: todayEnd, dayOfWeek: todayDow, isoDate: todayIso } = getUtcDayBounds(now);
  const periodStart = getPeriodStartUTC(period, now);
  const weekStart = getPeriodStartUTC("7d", now);
  const monthStart = getPeriodStartUTC("month", now);
  const sixMonthsStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1, 0, 0, 0, 0));
  const lookbackStart = periodStart < sixMonthsStart ? periodStart : sixMonthsStart;
  const next7DaysEnd = new Date(todayEnd);
  next7DaysEnd.setUTCDate(next7DaysEnd.getUTCDate() + 7);

  const [
    company,
    bookingsRaw,
    staffRaw,
    schedulesRaw,
    leavesTodayRaw,
    servicesRaw,
    consumersRaw,
    totalCustomersCount,
    newCustomersMonthCount,
    retailProductsCount,
    inventoryItemsRaw,
    paidOrdersRaw,
    paymentsRaw,
    queueTicketsTodayCount,
    reviewsRaw,
    resourcesRaw,
    activePackagesRaw,
  ] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, currency: true, serviceBookingPolicies: true },
    }).catch(() => null),
    prisma.serviceBooking.findMany({
      where: {
        companyId,
        bookingDate: { gte: lookbackStart, lte: next7DaysEnd },
      },
      orderBy: [{ bookingDate: "asc" }, { startTime: "asc" }],
      take: 1000,
      include: {
        marketplaceListing: {
          select: { id: true, name: true, finalPrice: true, sellingPrice: true },
        },
        assignedStaff: {
          select: { id: true, jobTitle: true, user: { select: { name: true } } },
        },
        items: {
          select: { title: true, quantity: true, unitPrice: true, durationMinutes: true },
        },
      },
    }).catch(() => []),
    prisma.staffProfile.findMany({
      where: { companyId, employmentStatus: "ACTIVE" },
      select: {
        id: true,
        userId: true,
        jobTitle: true,
        permissions: true,
        user: { select: { name: true } },
      },
    }).catch(() => []),
    prisma.staffSchedule.findMany({
      where: { companyId, dayOfWeek: todayDow },
    }).catch(() => []),
    prisma.staffLeave.findMany({
      where: {
        companyId,
        status: "APPROVED",
        startDate: { lte: todayEnd },
        endDate: { gte: todayStart },
      },
      select: { userId: true },
    }).catch(() => []),
    prisma.marketplaceListings.findMany({
      where: { companyId, itemType: "SERVICE" },
      select: {
        id: true,
        name: true,
        category: true,
        sellingPrice: true,
        finalPrice: true,
        hourlyRate: true,
        duration: true,
        isAvailable: true,
        status: true,
      },
      orderBy: { name: "asc" },
      take: 100,
    }).catch(() => []),
    prisma.consumer.findMany({
      where: { companyId },
      orderBy: { lastActive: "desc" },
      take: 50,
      select: {
        id: true,
        totalOrders: true,
        totalSpent: true,
        lastActive: true,
        user: { select: { name: true, phone: true, email: true } },
      },
    }).catch(() => []),
    prisma.consumer.count({ where: { companyId } }).catch(() => 0),
    prisma.consumer.count({
      where: { companyId, joinDate: { gte: monthStart } },
    }).catch(() => 0),
    prisma.product.count({ where: { companyId } }).catch(() => 0),
    prisma.inventoryItem.findMany({
      where: { companyId },
      include: {
        product: { select: { id: true, name: true, costPrice: true, sellingPrice: true, finalPrice: true } },
      },
      take: 200,
    }).catch(() => []),
    prisma.customerOrder.findMany({
      where: {
        companyId,
        paymentStatus: "COMPLETED",
        status: { not: "CANCELLED" },
        createdAt: { gte: lookbackStart, lte: todayEnd },
      },
      select: {
        id: true,
        totalFinalPrice: true,
        totalPrice: true,
        discountAmount: true,
        paymentMethod: true,
        createdAt: true,
      },
    }).catch(() => []),
    prisma.payment.findMany({
      where: {
        companyId,
        status: "COMPLETED",
        createdAt: { gte: periodStart, lte: todayEnd },
      },
      select: {
        orderId: true,
        provider: true,
        amount: true,
      },
    }).catch(() => []),
    (prisma as any).serviceQueueTicket.count({
      where: {
        companyId,
        createdAt: { gte: todayStart, lte: todayEnd },
        status: { in: ["WAITING", "CALLED", "SERVING", "COMPLETED"] },
      },
    }).catch(() => 0),
    prisma.review.findMany({
      where: {
        OR: [
          { product: { companyId } },
          { marketplaceListings: { companyId } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        rating: true,
        title: true,
        body: true,
        createdAt: true,
        user: { select: { name: true } },
        product: { select: { name: true } },
        marketplaceListings: { select: { name: true } },
      },
    }).catch(() => []),
    (prisma as any).serviceResource.findMany({
      where: { companyId, isActive: true },
      orderBy: { name: "asc" },
      take: 50,
      select: { id: true, name: true, resourceType: true, capacity: true },
    }).catch(() => []),
    prisma.customerPackage.findMany({
      where: { companyId, status: "ACTIVE" },
      include: { entitlements: true },
      take: 200,
    }).catch(() => []),
  ]);

  const currency = company?.currency || "KES";
  const policies =
    company?.serviceBookingPolicies && typeof company.serviceBookingPolicies === "object"
      ? (company.serviceBookingPolicies as Record<string, any>)
      : {};
  const defaultCommissionRate = Number(policies.defaultBarberCommissionRate ?? 50);

  const noShowByPhone = new Map<string, number>();
  for (const rawB of bookingsRaw) {
    if (rawB.status === "NO_SHOW") {
      const k = rawB.customerPhone || rawB.customerName;
      if (k) noShowByPhone.set(k, (noShowByPhone.get(k) || 0) + 1);
    }
  }

  const packageByConsumerOrPhone = new Map<string, { remaining: number; label: string }>();
  for (const pkg of activePackagesRaw as any[]) {
    const activeEnts = Array.isArray(pkg.entitlements)
      ? pkg.entitlements.filter((e: any) => e.status === "ACTIVE" && Number(e.remainingUnits || 0) > 0)
      : [];
    const remaining = activeEnts.reduce((s: number, e: any) => s + Number(e.remainingUnits || 0), 0);
    if (remaining <= 0) continue;
    const label = pkg.packageName || activeEnts[0]?.title || "Package";
    if (pkg.consumerId) {
      const prev = packageByConsumerOrPhone.get(`c:${pkg.consumerId}`);
      packageByConsumerOrPhone.set(`c:${pkg.consumerId}`, {
        remaining: (prev?.remaining || 0) + remaining,
        label: prev?.label || label,
      });
    }
    const digits = String(pkg.customerPhone || "").replace(/\D/g, "");
    const suffix = digits.length >= 9 ? digits.slice(-9) : digits;
    if (suffix) {
      const prev = packageByConsumerOrPhone.get(`p:${suffix}`);
      packageByConsumerOrPhone.set(`p:${suffix}`, {
        remaining: (prev?.remaining || 0) + remaining,
        label: prev?.label || label,
      });
    }
  }

  const allBookings: BarbershopBookingItem[] = bookingsRaw.map((b: any) => {
    const mapped = mapBooking(b, noShowByPhone);
    const digits = String(b.customerPhone || "").replace(/\D/g, "");
    const suffix = digits.length >= 9 ? digits.slice(-9) : digits;
    const pkgMatch =
      (b.consumerId && packageByConsumerOrPhone.get(`c:${b.consumerId}`)) ||
      (suffix && packageByConsumerOrPhone.get(`p:${suffix}`)) ||
      null;
    if (pkgMatch) {
      mapped.activePackageSessionsRemaining = pkgMatch.remaining;
      mapped.activePackageLabel = pkgMatch.label;
    }
    return mapped;
  });

  // Deduplicate CustomerOrders already linked to a ServiceBooking
  const linkedOrderIds = new Set(
    bookingsRaw.map((b: any) => b.orderId).filter(Boolean),
  );
  const standalonePaidOrders = paidOrdersRaw.filter((o: any) => !linkedOrderIds.has(o.id));

  const todayBookings = allBookings.filter((b) => b.bookingDate.slice(0, 10) === todayIso);
  const periodBookings = allBookings.filter((b) => {
    const d = new Date(b.bookingDate);
    return d >= periodStart && d <= todayEnd;
  });
  const upcomingBookings = allBookings
    .filter((b) => {
      const dStr = b.bookingDate.slice(0, 10);
      return (
        dStr >= todayIso &&
        !CANCELLED_STATUSES.has(b.status) &&
        b.status !== "COMPLETED" &&
        b.status !== "NO_SHOW"
      );
    })
    .slice(0, 20);

  const pendingApprovals = allBookings.filter((b) => PENDING_STATUSES.has(b.status));
  const unpaidCompleted = allBookings
    .filter((b) => b.status === "COMPLETED" && b.paymentStatus !== "COMPLETED" && b.paymentStatus !== "REFUNDED")
    .slice(0, 15);

  const conflicts = detectSchedulingConflicts(
    allBookings
      .filter((b) => b.bookingDate.slice(0, 10) >= todayIso)
      .map((b) => ({
        id: b.id,
        bookingReference: b.bookingReference,
        title: b.serviceName,
        clientName: b.customerName,
        clientPhone: b.customerPhone,
        bookingDate: b.bookingDate,
        startTime: b.startTime,
        endTime: b.endTime,
        durationMinutes: b.durationMinutes,
        status: b.status,
        paymentStatus: b.paymentStatus,
        totalAmount: b.totalAmount,
        assignedStaffId: b.assignedStaffId,
        assignedStaffName: b.assignedStaffName,
        marketplaceListingId: b.marketplaceListingId,
        jobCardId: null,
        jobNumber: null,
        jobStage: null,
      })),
  );

  // Today's metrics
  const todayAppointments = todayBookings.length;
  const completedToday = todayBookings.filter((b) => b.status === "COMPLETED").length;
  const upcomingToday = todayBookings.filter(
    (b) => b.status === "CONFIRMED" || PENDING_STATUSES.has(b.status),
  ).length;
  const confirmedToday = todayBookings.filter((b) => b.status === "CONFIRMED").length;
  const inChairNow = todayBookings.filter((b) => IN_CHAIR_STATUSES.has(b.status)).length;
  const cancelledToday = todayBookings.filter((b) => CANCELLED_STATUSES.has(b.status)).length;
  const noShowsToday = todayBookings.filter((b) => b.status === "NO_SHOW").length;
  const walkInsToday = Math.max(
    todayBookings.filter((b) => b.isWalkIn).length,
    Number(queueTicketsTodayCount || 0),
  );

  // Revenue helpers (realized paid only, separating service revenue vs standalone product sales)
  const sumServiceRevenueInRange = (start: Date, end: Date) =>
    allBookings
      .filter((b) => {
        const d = new Date(b.bookingDate);
        return d >= start && d <= end && isRealizedPaidBooking(b);
      })
      .reduce((sum, b) => sum + b.totalAmount, 0);

  const sumProductSalesInRange = (start: Date, end: Date) =>
    standalonePaidOrders
      .filter((o: any) => o.createdAt && o.createdAt >= start && o.createdAt <= end)
      .reduce((sum: number, o: any) => sum + Number(o.totalFinalPrice || o.totalPrice || 0), 0);

  const sumRevenueInRange = (start: Date, end: Date) =>
    Math.round(sumServiceRevenueInRange(start, end) + sumProductSalesInRange(start, end));

  const todayRevenue = sumRevenueInRange(todayStart, todayEnd);
  const weeklyRevenue = sumRevenueInRange(weekStart, todayEnd);
  const monthlyRevenue = sumRevenueInRange(monthStart, todayEnd);
  const periodRevenue = sumRevenueInRange(periodStart, todayEnd);
  const serviceRevenuePeriod = Math.round(sumServiceRevenueInRange(periodStart, todayEnd));
  const productSalesPeriod = Math.round(sumProductSalesInRange(periodStart, todayEnd));
  const discountsPeriod = Math.round(
    paidOrdersRaw
      .filter((o: any) => o.createdAt && o.createdAt >= periodStart && o.createdAt <= todayEnd)
      .reduce((sum: number, o: any) => sum + Number(o.discountAmount || 0), 0),
  );

  const paidPeriodBookings = periodBookings.filter(isRealizedPaidBooking);
  const unpaidPeriodBookings = periodBookings.filter(
    (b) =>
      b.paymentStatus !== "COMPLETED" &&
      b.paymentStatus !== "REFUNDED" &&
      !CANCELLED_STATUSES.has(b.status) &&
      b.status !== "NO_SHOW",
  );
  const refundedPeriodBookings = periodBookings.filter(
    (b) => b.paymentStatus === "REFUNDED" || b.paymentStatus === "PARTIALLY_REFUNDED",
  );

  const outstandingPaymentsCount = unpaidCompleted.length;
  const outstandingPaymentsAmount = Math.round(
    unpaidCompleted.reduce((s, b) => s + b.totalAmount, 0),
  );

  const averageAppointmentValue =
    paidPeriodBookings.length > 0
      ? Math.round(
          paidPeriodBookings.reduce((s, b) => s + b.totalAmount, 0) / paidPeriodBookings.length,
        )
      : 0;

  // Barbers & schedules
  const scheduleByStaff = new Map<string, any>();
  for (const s of schedulesRaw) {
    scheduleByStaff.set(s.staffId, s);
  }
  const onLeaveUserIds = new Set(leavesTodayRaw.map((l: any) => l.userId));
  const nowMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();

  const barbers: BarbershopStaffPerformanceItem[] = staffRaw.map((st: any) => {
    const sched = scheduleByStaff.get(st.id);
    const onLeaveToday = st.userId ? onLeaveUserIds.has(st.userId) : false;
    const isWorkingToday = !onLeaveToday && (sched ? Boolean(sched.isWorking) : true);
    const staffToday = todayBookings.filter((b) => b.assignedStaffId === st.id);
    const staffInChair = staffToday.some((b) => IN_CHAIR_STATUSES.has(b.status));
    const staffPeriod = periodBookings.filter((b) => b.assignedStaffId === st.id);
    const completedPeriod = staffPeriod.filter((b) => b.status === "COMPLETED").length;
    const paidStaffPeriod = staffPeriod.filter(isRealizedPaidBooking);
    const revenuePeriod = Math.round(
      paidStaffPeriod.reduce((s, b) => s + b.totalAmount, 0),
    );
    const tipsPeriod = Math.round(
      paidStaffPeriod.reduce((s, b) => s + (b.tipAmount || 0), 0),
    );
    const staffPerms =
      st.permissions && typeof st.permissions === "object"
        ? (st.permissions as Record<string, any>)
        : {};
    const commissionRate = Number(staffPerms.barberCommissionRate ?? defaultCommissionRate);
    const commissionEarned = Math.round(revenuePeriod * (commissionRate / 100));

    let liveStatus: BarbershopStaffPerformanceItem["liveStatus"] = "AVAILABLE";
    if (onLeaveToday) {
      liveStatus = "ON_LEAVE";
    } else if (!isWorkingToday) {
      liveStatus = "OFF_DUTY";
    } else if (staffInChair) {
      liveStatus = "IN_CHAIR";
    } else if (sched?.breakStart && sched?.breakEnd) {
      const bStart = timeStringToMinutes(sched.breakStart);
      const bEnd = timeStringToMinutes(sched.breakEnd);
      if (nowMinutes >= bStart && nowMinutes < bEnd) {
        liveStatus = "ON_BREAK";
      }
    }

    const shiftStartStr = sched?.startTime || (isWorkingToday ? "09:00" : null);
    const shiftEndStr = sched?.endTime || (isWorkingToday ? "18:00" : null);
    let shiftMinutes = 0;
    if (isWorkingToday && shiftStartStr && shiftEndStr) {
      shiftMinutes = Math.max(0, timeStringToMinutes(shiftEndStr) - timeStringToMinutes(shiftStartStr));
      if (sched?.breakStart && sched?.breakEnd) {
        shiftMinutes = Math.max(
          0,
          shiftMinutes - Math.max(0, timeStringToMinutes(sched.breakEnd) - timeStringToMinutes(sched.breakStart)),
        );
      }
    }
    const bookedTodayMinutes = staffToday
      .filter((b) => !CANCELLED_STATUSES.has(b.status) && b.status !== "NO_SHOW")
      .reduce((sum, b) => sum + (b.durationMinutes || 30), 0);
    const utilizationPct =
      shiftMinutes > 0 ? Math.min(100, Math.round((bookedTodayMinutes / shiftMinutes) * 100)) : 0;

    return {
      id: st.id,
      name: st.user?.name || st.jobTitle || "Service Specialist",
      jobTitle: st.jobTitle || "Specialist",
      isWorkingToday,
      onLeaveToday,
      shiftStart: shiftStartStr,
      shiftEnd: shiftEndStr,
      breakStart: sched?.breakStart || null,
      breakEnd: sched?.breakEnd || null,
      liveStatus,
      todayBookings: staffToday.length,
      periodBookings: staffPeriod.length,
      completedPeriod,
      revenuePeriod,
      commissionRate,
      commissionEarned,
      tipsPeriod,
      utilizationPct,
    };
  });

  const activeBarbers = barbers.length;
  const availableBarbers = barbers.filter((b) => b.liveStatus === "AVAILABLE").length;
  const totalCommissionPeriod = barbers.reduce((s, b) => s + b.commissionEarned, 0);
  const totalTipsPeriod = barbers.reduce((s, b) => s + b.tipsPeriod, 0);

  // Services & pricing
  const serviceMap = new Map<string, { count: number; revenue: number }>();
  for (const b of periodBookings) {
    const key = b.marketplaceListingId || b.serviceName;
    const cur = serviceMap.get(key) || { count: 0, revenue: 0 };
    cur.count += 1;
    if (isRealizedPaidBooking(b)) cur.revenue += b.totalAmount;
    serviceMap.set(key, cur);
  }

  const services: BarbershopServiceItem[] = servicesRaw.map((s: any) => {
    const agg = serviceMap.get(s.id) || { count: 0, revenue: 0 };
    return {
      id: s.id,
      name: s.name || "Service",
      category: s.category || null,
      price: Number(s.finalPrice || s.sellingPrice || s.hourlyRate || 0),
      durationMinutes: parseDurationStringToMinutes(s.duration) || 30,
      isAvailable: Boolean(s.isAvailable && s.status === "ACTIVE"),
      bookingsCount: agg.count,
      revenue: Math.round(agg.revenue),
    };
  });

  // Customer insights & Cut Cards
  const customerBookingStats = new Map<
    string,
    {
      count: number;
      spent: number;
      lastVisit: string | null;
      noShowCount: number;
      barberCounts: Map<string, number>;
      cutNotes: string | null;
      recentVisits: BarbershopCustomerVisit[];
    }
  >();
  for (const b of allBookings) {
    const key = b.customerPhone || b.customerName;
    if (!key) continue;
    const cur = customerBookingStats.get(key) || {
      count: 0,
      spent: 0,
      lastVisit: null,
      noShowCount: 0,
      barberCounts: new Map<string, number>(),
      cutNotes: null,
      recentVisits: [],
    };
    cur.count += 1;
    if (b.status === "NO_SHOW") cur.noShowCount += 1;
    if (isRealizedPaidBooking(b)) cur.spent += b.totalAmount;
    const dStr = b.bookingDate.slice(0, 10);
    if (!cur.lastVisit || dStr > cur.lastVisit) cur.lastVisit = dStr;
    if (b.assignedStaffName) {
      cur.barberCounts.set(
        b.assignedStaffName,
        (cur.barberCounts.get(b.assignedStaffName) || 0) + 1,
      );
    }
    if (b.cutNotes || b.notes) {
      cur.cutNotes = b.cutNotes || b.notes;
    }
    cur.recentVisits.push({
      id: b.id,
      date: dStr,
      serviceName: b.serviceName,
      barberName: b.assignedStaffName,
      status: b.status,
      amount: b.totalAmount,
      cutNotes: b.cutNotes || b.notes,
    });
    customerBookingStats.set(key, cur);
  }

  let returningCustomers = 0;
  for (const stat of Array.from(customerBookingStats.values())) {
    if (stat.count > 1) returningCustomers += 1;
  }

  const customers: BarbershopCustomerItem[] = consumersRaw.slice(0, 12).map((c: any) => {
    const phone = c.user?.phone || "";
    const stat = customerBookingStats.get(phone);
    let preferredBarber: string | null = null;
    if (stat && stat.barberCounts.size > 0) {
      preferredBarber = Array.from(stat.barberCounts.entries()).sort((a, b) => b[1] - a[1])[0][0];
    }
    const recentVisits = stat ? [...stat.recentVisits].reverse().slice(0, 5) : [];
    const noShowCount = stat?.noShowCount || 0;
    const lastVisitStr = stat?.lastVisit || (c.lastActive ? c.lastActive.toISOString().slice(0, 10) : null);
    const daysSinceLastVisit = lastVisitStr
      ? Math.max(0, Math.floor((now.getTime() - new Date(`${lastVisitStr}T00:00:00Z`).getTime()) / 86_400_000))
      : null;
    const hasUpcoming = upcomingBookings.some(
      (ub) => (phone && ub.customerPhone === phone) || ub.customerName === (c.user?.name || ""),
    );
    const isOverdueRebook = Boolean(
      !hasUpcoming && daysSinceLastVisit !== null && daysSinceLastVisit >= 28,
    );
    return {
      id: c.id,
      name: c.user?.name || "Client",
      phone,
      email: c.user?.email || "",
      bookingsCount: Math.max(stat?.count || 0, Number(c.totalOrders || 0)),
      totalSpent: Math.round(Math.max(stat?.spent || 0, Number(c.totalSpent || 0))),
      lastVisit: lastVisitStr,
      noShowCount,
      depositRequiredFlag: noShowCount >= 1,
      preferredBarber,
      cutNotes: stat?.cutNotes || null,
      daysSinceLastVisit,
      isOverdueRebook,
      recentVisits,
    };
  });

  // Low-stock & out-of-stock inventory + valuation
  const outOfStockCount = inventoryItemsRaw.filter((inv: any) => Number(inv.quantity || 0) <= 0).length;
  const inventoryValuation = Math.round(
    inventoryItemsRaw.reduce((sum: number, inv: any) => {
      const qty = Math.max(0, Number(inv.quantity || 0));
      const unitVal = Number(inv.product?.costPrice || inv.product?.finalPrice || inv.product?.sellingPrice || 0);
      return sum + qty * unitVal;
    }, 0),
  );
  const lowStockProducts: BarbershopInventoryAlertItem[] = inventoryItemsRaw
    .filter((inv: any) => {
      const threshold = Number(inv.reorderThreshold ?? 5);
      return Number(inv.quantity || 0) <= threshold;
    })
    .slice(0, 10)
    .map((inv: any) => ({
      id: inv.id,
      productId: inv.productId,
      name: inv.product?.name || "Retail Product",
      quantity: Number(inv.quantity || 0),
      reorderThreshold: Number(inv.reorderThreshold ?? 5),
      sellingPrice: Number(inv.product?.finalPrice || inv.product?.sellingPrice || 0),
    }));

  // Charts: Daily (7d), Weekly (4w), Monthly (6m)
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dailyTrends: { name: string; appointments: number; revenue: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(todayStart);
    d.setUTCDate(d.getUTCDate() - i);
    const { start, end, isoDate } = getUtcDayBounds(d);
    const count = allBookings.filter((b) => b.bookingDate.slice(0, 10) === isoDate).length;
    dailyTrends.push({
      name: dayNames[d.getUTCDay()],
      appointments: count,
      revenue: sumRevenueInRange(start, end),
    });
  }

  const weeklyTrends: { name: string; appointments: number; revenue: number }[] = [];
  for (let w = 3; w >= 0; w--) {
    const wEnd = new Date(todayEnd);
    wEnd.setUTCDate(wEnd.getUTCDate() - w * 7);
    const wStart = new Date(wEnd);
    wStart.setUTCDate(wStart.getUTCDate() - 6);
    wStart.setUTCHours(0, 0, 0, 0);
    const count = allBookings.filter((b) => {
      const bd = new Date(b.bookingDate);
      return bd >= wStart && bd <= wEnd;
    }).length;
    weeklyTrends.push({
      name: w === 0 ? "This Wk" : `Wk -${w}`,
      appointments: count,
      revenue: sumRevenueInRange(wStart, wEnd),
    });
  }

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthlyTrends: { name: string; appointments: number; revenue: number }[] = [];
  for (let m = 5; m >= 0; m--) {
    const mStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1, 0, 0, 0, 0));
    const mEnd = new Date(Date.UTC(mStart.getUTCFullYear(), mStart.getUTCMonth() + 1, 0, 23, 59, 59, 999));
    const count = allBookings.filter((b) => {
      const bd = new Date(b.bookingDate);
      return bd >= mStart && bd <= mEnd;
    }).length;
    monthlyTrends.push({
      name: monthNames[mStart.getUTCMonth()],
      appointments: count,
      revenue: sumRevenueInRange(mStart, mEnd),
    });
  }

  const revByServiceMap = new Map<string, { revenue: number; count: number }>();
  for (const b of paidPeriodBookings) {
    const cur = revByServiceMap.get(b.serviceName) || { revenue: 0, count: 0 };
    cur.revenue += b.totalAmount;
    cur.count += 1;
    revByServiceMap.set(b.serviceName, cur);
  }
  const revenueByService = Array.from(revByServiceMap.entries())
    .map(([name, val]) => ({ name, revenue: Math.round(val.revenue), count: val.count }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  const revenueByBarber = barbers
    .map((b) => ({ name: b.name, revenue: b.revenuePeriod, completed: b.completedPeriod }))
    .sort((a, b) => b.revenue - a.revenue);

  const pmMap = new Map<string, { amount: number; count: number }>();
  const paymentOrderIds = new Set<string>();
  for (const p of paymentsRaw as any[]) {
    if (p.orderId) paymentOrderIds.add(p.orderId);
    const method = String(p.provider || "OTHER").replace(/_/g, " ");
    const cur = pmMap.get(method) || { amount: 0, count: 0 };
    cur.amount += Number(p.amount || 0);
    cur.count += 1;
    pmMap.set(method, cur);
  }
  // Fallback for standalone paid CustomerOrders without an explicit Payment row (e.g. direct POS cash)
  for (const o of paidOrdersRaw as any[]) {
    if (o.createdAt && o.createdAt >= periodStart && o.createdAt <= todayEnd && !paymentOrderIds.has(o.id)) {
      const method = String(o.paymentMethod || "CASH").replace(/_/g, " ");
      const cur = pmMap.get(method) || { amount: 0, count: 0 };
      cur.amount += Number(o.totalFinalPrice || o.totalPrice || 0);
      cur.count += 1;
      pmMap.set(method, cur);
    }
  }
  const paymentMethods = Array.from(pmMap.entries()).map(([method, val]) => ({
    method,
    amount: Math.round(val.amount),
    count: val.count,
  }));

  const reviewsCount = reviewsRaw.length;
  const averageRating =
    reviewsCount > 0
      ? Number((reviewsRaw.reduce((s: number, r: any) => s + Number(r.rating || 0), 0) / reviewsCount).toFixed(1))
      : 0;
  const recentReviews = (reviewsRaw as any[]).slice(0, 6).map((r) => ({
    id: r.id,
    rating: Number(r.rating || 5),
    title: r.title || null,
    body: r.body || "",
    authorName: r.user?.name || "Verified Client",
    itemName: r.marketplaceListings?.name || r.product?.name || "Service / Product",
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt || ""),
  }));

  return {
    period,
    currency,
    metrics: {
      todayAppointments,
      completedToday,
      upcomingToday,
      pendingBookings: pendingApprovals.length,
      confirmedToday,
      inChairNow,
      cancelledToday,
      noShowsToday,
      walkInsToday,
      todayRevenue,
      dailyRevenue: todayRevenue,
      weeklyRevenue,
      monthlyRevenue,
      periodRevenue,
      serviceRevenuePeriod,
      productSalesPeriod,
      discountsPeriod,
      outstandingPaymentsCount,
      outstandingPaymentsAmount,
      activeBarbers,
      availableBarbers,
      availableChairs: Math.max(activeBarbers - inChairNow, 0),
      totalCustomers: totalCustomersCount,
      newCustomersMonth: newCustomersMonthCount,
      returningCustomers,
      averageAppointmentValue,
      groomingServices: services.filter((s) => s.isAvailable).length,
      retailProductsCount,
      lowStockCount: lowStockProducts.length,
      outOfStockCount,
      inventoryValuation,
      paidAppointmentsCount: paidPeriodBookings.length,
      unpaidAppointmentsCount: unpaidPeriodBookings.length,
      refundedCount: refundedPeriodBookings.length,
      refundedAmount: Math.round(refundedPeriodBookings.reduce((s, b) => s + b.totalAmount, 0)),
      cancelledPeriodCount: periodBookings.filter((b) => CANCELLED_STATUSES.has(b.status)).length,
      noShowPeriodCount: periodBookings.filter((b) => b.status === "NO_SHOW").length,
      totalCommissionPeriod,
      totalTipsPeriod,
      reviewsCount,
      averageRating,
    },
    todaySchedule: todayBookings,
    upcomingBookings,
    pendingApprovals,
    unpaidCompleted,
    conflicts,
    barbers,
    services,
    customers,
    lowStockProducts,
    resources: (resourcesRaw as any[]).map((r) => ({
      id: r.id,
      name: r.name,
      resourceType: r.resourceType || "STATION",
      capacity: Number(r.capacity || 1),
    })),
    recentReviews,
    queue: todayBookings.slice(0, 8).map((item: BarbershopBookingItem, idx: number) => ({
      id: item.id,
      ticketNumber: item.bookingReference || `#B-${(idx + 1).toString().padStart(2, "0")}`,
      clientName: item.customerName,
      service: item.serviceName,
      time: item.startTime,
      status: item.status,
    })),
    charts: {
      weeklyFootfall: dailyTrends.map((d) => ({ name: d.name, appointments: d.appointments })),
      dailyTrends,
      weeklyTrends,
      monthlyTrends,
      revenueByService,
      revenueByBarber,
      paymentMethods,
    },
  };
}
