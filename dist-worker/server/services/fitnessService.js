"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchExpiringMembershipReminders = exports.getFitnessDashboardMetrics = exports.getFitnessReportData = exports.verifyEntitlement = exports.performGymCheckIn = exports.updateMembershipStatus = exports.createConsumerMembership = exports.createMembershipPlan = exports.listMembershipPlans = exports.recordMaintenance = exports.updateEquipment = exports.createEquipment = exports.listEquipment = exports.resolveCompany = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const client_1 = require("@prisma/client");
/**
 * Resolves a company by either its ObjectId or its URL slug
 */
async function resolveCompany(identifier) {
    if (!identifier)
        return null;
    // If 24-char hex string, could be ObjectId
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(identifier);
    if (isObjectId) {
        const comp = await prismadb_1.default.company.findUnique({
            where: { id: identifier },
            select: { id: true, name: true, slug: true },
        });
        if (comp)
            return comp;
    }
    return await prismadb_1.default.company.findUnique({
        where: { slug: identifier },
        select: { id: true, name: true, slug: true },
    });
}
exports.resolveCompany = resolveCompany;
// ==========================================
// 1. EQUIPMENT & MAINTENANCE MANAGEMENT
// ==========================================
async function listEquipment(companyId, filter) {
    const where = { companyId };
    if (filter?.locationId)
        where.locationId = filter.locationId;
    if (filter?.status)
        where.status = filter.status;
    if (filter?.category)
        where.category = filter.category;
    return await prismadb_1.default.equipment.findMany({
        where,
        include: {
            location: { select: { id: true, name: true } },
            maintenanceLogs: {
                orderBy: { maintenanceDate: "desc" },
                take: 3,
            },
        },
        orderBy: { createdAt: "desc" },
    });
}
exports.listEquipment = listEquipment;
async function createEquipment(companyId, data) {
    return await prismadb_1.default.equipment.create({
        data: {
            companyId,
            name: data.name,
            category: data.category,
            locationId: data.locationId || null,
            roomOrArea: data.roomOrArea || null,
            serialNumber: data.serialNumber || null,
            purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
            purchaseCost: data.purchaseCost ?? 0,
            condition: data.condition || client_1.EquipmentCondition.GOOD,
            status: data.status || client_1.EquipmentStatus.AVAILABLE,
            notes: data.notes || null,
            imageUrl: data.imageUrl || null,
        },
        include: {
            location: { select: { id: true, name: true } },
        },
    });
}
exports.createEquipment = createEquipment;
async function updateEquipment(id, companyId, data) {
    const existing = await prismadb_1.default.equipment.findFirst({
        where: { id, companyId },
        select: { id: true },
    });
    if (!existing) {
        throw new Error("Equipment not found for this company");
    }
    const updateData = { ...data };
    if (data.purchaseDate !== undefined)
        updateData.purchaseDate = data.purchaseDate ? new Date(data.purchaseDate) : null;
    if (data.lastMaintenance !== undefined)
        updateData.lastMaintenance = data.lastMaintenance ? new Date(data.lastMaintenance) : null;
    if (data.nextMaintenance !== undefined)
        updateData.nextMaintenance = data.nextMaintenance ? new Date(data.nextMaintenance) : null;
    return await prismadb_1.default.equipment.update({
        where: { id },
        data: updateData,
    });
}
exports.updateEquipment = updateEquipment;
async function recordMaintenance(companyId, data) {
    const maintDate = data.maintenanceDate ? new Date(data.maintenanceDate) : new Date();
    const nextDate = data.nextScheduledDate ? new Date(data.nextScheduledDate) : null;
    const log = await prismadb_1.default.equipmentMaintenance.create({
        data: {
            companyId,
            equipmentId: data.equipmentId,
            title: data.title,
            description: data.description || null,
            status: data.status || client_1.MaintenanceStatus.SCHEDULED,
            technicianName: data.technicianName || null,
            vendorName: data.vendorName || null,
            cost: data.cost ?? 0,
            maintenanceDate: maintDate,
            nextScheduledDate: nextDate,
            notes: data.notes || null,
        },
    });
    // Update equipment's last and next maintenance dates
    await prismadb_1.default.equipment.update({
        where: { id: data.equipmentId },
        data: {
            lastMaintenance: maintDate,
            nextMaintenance: nextDate,
            status: data.status === client_1.MaintenanceStatus.IN_PROGRESS ? client_1.EquipmentStatus.MAINTENANCE : undefined,
        },
    });
    return log;
}
exports.recordMaintenance = recordMaintenance;
// ==========================================
// 2. MEMBERSHIP PLANS & CONSUMER MEMBERSHIPS
// ==========================================
async function listMembershipPlans(companyId, onlyActive = true) {
    return await prismadb_1.default.membershipPlan.findMany({
        where: {
            companyId,
            ...(onlyActive ? { isActive: true } : {}),
        },
        orderBy: { price: "asc" },
    });
}
exports.listMembershipPlans = listMembershipPlans;
async function createMembershipPlan(companyId, data) {
    return await prismadb_1.default.membershipPlan.create({
        data: {
            companyId,
            name: data.name,
            description: data.description || null,
            price: data.price,
            interval: data.interval || client_1.MembershipInterval.MONTHLY,
            durationDays: data.durationDays ?? 30,
            hasGymAccess: data.hasGymAccess ?? true,
            hasClassAccess: data.hasClassAccess ?? true,
            hasDigitalAccess: data.hasDigitalAccess ?? true,
            allowedLocationIds: data.allowedLocationIds || [],
            features: data.features || [],
        },
    });
}
exports.createMembershipPlan = createMembershipPlan;
async function createConsumerMembership(companyId, data) {
    const plan = await prismadb_1.default.membershipPlan.findFirst({
        where: { id: data.planId, companyId },
    });
    if (!plan)
        throw new Error("Membership plan not found for this company");
    const consumer = await prismadb_1.default.consumer.findFirst({
        where: { id: data.consumerId, companyId },
        select: { id: true },
    });
    if (!consumer)
        throw new Error("Member (consumer) not found for this company");
    const start = data.startDate ? new Date(data.startDate) : new Date();
    const end = new Date(start);
    end.setDate(end.getDate() + (plan.durationDays || 30));
    // Prevent accidental duplicate active membership for the same plan
    const existingActive = await prismadb_1.default.fitnessMembership.findFirst({
        where: {
            companyId,
            consumerId: data.consumerId,
            planId: data.planId,
            status: client_1.FitnessMembershipStatus.ACTIVE,
            endDate: { gte: new Date() },
        },
    });
    if (existingActive) {
        throw new Error("Member already has an active membership on this plan");
    }
    const membership = await prismadb_1.default.fitnessMembership.create({
        data: {
            companyId,
            consumerId: data.consumerId,
            planId: data.planId,
            startDate: start,
            endDate: end,
            status: client_1.FitnessMembershipStatus.ACTIVE,
            orderId: data.orderId || null,
            notes: data.notes || null,
        },
        include: {
            plan: true,
            consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
        },
    });
    // If digital access is granted, create/update digital entitlement
    if (plan.hasDigitalAccess) {
        await prismadb_1.default.fitnessEntitlement.create({
            data: {
                companyId,
                consumerId: data.consumerId,
                targetType: client_1.EntitlementTargetType.GENERAL_DIGITAL,
                targetId: `membership_${membership.id}`,
                source: client_1.EntitlementSource.MEMBERSHIP,
                sourceRefId: membership.id,
                validFrom: start,
                validUntil: end,
                status: client_1.EntitlementStatus.ACTIVE,
            },
        });
    }
    // Update consumer status
    await prismadb_1.default.consumer.update({
        where: { id: data.consumerId },
        data: {
            membershipType: plan.name,
            membershipStatus: "ACTIVE",
        },
    });
    return membership;
}
exports.createConsumerMembership = createConsumerMembership;
async function updateMembershipStatus(companyId, membershipId, data) {
    const existing = await prismadb_1.default.fitnessMembership.findFirst({
        where: { id: membershipId, companyId },
        include: { plan: true },
    });
    if (!existing)
        throw new Error("Membership not found for this company");
    const updateData = {};
    if (data.status)
        updateData.status = data.status;
    if (data.endDate)
        updateData.endDate = new Date(data.endDate);
    if (data.notes !== undefined)
        updateData.notes = data.notes;
    const updated = await prismadb_1.default.fitnessMembership.update({
        where: { id: membershipId },
        data: updateData,
        include: {
            plan: true,
            consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
        },
    });
    // Reconcile associated digital entitlements and consumer status
    const effectiveStatus = updated.status;
    if (effectiveStatus === client_1.FitnessMembershipStatus.CANCELLED ||
        effectiveStatus === client_1.FitnessMembershipStatus.SUSPENDED ||
        effectiveStatus === client_1.FitnessMembershipStatus.EXPIRED) {
        await prismadb_1.default.fitnessEntitlement.updateMany({
            where: {
                companyId,
                source: client_1.EntitlementSource.MEMBERSHIP,
                sourceRefId: membershipId,
                status: client_1.EntitlementStatus.ACTIVE,
            },
            data: {
                status: effectiveStatus === client_1.FitnessMembershipStatus.EXPIRED
                    ? client_1.EntitlementStatus.EXPIRED
                    : client_1.EntitlementStatus.REVOKED,
            },
        });
    }
    else if (effectiveStatus === client_1.FitnessMembershipStatus.ACTIVE) {
        await prismadb_1.default.fitnessEntitlement.updateMany({
            where: {
                companyId,
                source: client_1.EntitlementSource.MEMBERSHIP,
                sourceRefId: membershipId,
            },
            data: {
                status: client_1.EntitlementStatus.ACTIVE,
                validUntil: updated.endDate,
            },
        });
    }
    // Sync Consumer.membershipStatus based on whether any active membership remains
    const remainingActive = await prismadb_1.default.fitnessMembership.findFirst({
        where: {
            companyId,
            consumerId: existing.consumerId,
            status: client_1.FitnessMembershipStatus.ACTIVE,
            endDate: { gte: new Date() },
        },
        include: { plan: true },
        orderBy: { endDate: "desc" },
    });
    const mappedClientStatus = remainingActive || effectiveStatus === client_1.FitnessMembershipStatus.ACTIVE
        ? "ACTIVE"
        : effectiveStatus === client_1.FitnessMembershipStatus.SUSPENDED
            ? "FROZEN"
            : effectiveStatus === client_1.FitnessMembershipStatus.PENDING
                ? "PENDING"
                : "EXPIRED";
    await prismadb_1.default.consumer.update({
        where: { id: existing.consumerId },
        data: {
            membershipStatus: mappedClientStatus,
            membershipType: remainingActive ? remainingActive.plan.name : existing.plan.name,
        },
    });
    return updated;
}
exports.updateMembershipStatus = updateMembershipStatus;
// ==========================================
// 3. AUTHORITATIVE GYM CHECK-IN & ATTENDANCE
// ==========================================
async function performGymCheckIn(companyId, data) {
    const now = new Date();
    // Find most relevant membership (active first, otherwise latest for accurate denial reason)
    const activeMembership = await prismadb_1.default.fitnessMembership.findFirst({
        where: {
            companyId,
            consumerId: data.consumerId,
            status: client_1.FitnessMembershipStatus.ACTIVE,
            endDate: { gte: now },
        },
        include: { plan: true },
    });
    let latestMembership = activeMembership;
    if (!latestMembership) {
        latestMembership = await prismadb_1.default.fitnessMembership.findFirst({
            where: { companyId, consumerId: data.consumerId },
            include: { plan: true },
            orderBy: { endDate: "desc" },
        });
    }
    let status = client_1.CheckInStatus.SUCCESS;
    if (!latestMembership) {
        status = client_1.CheckInStatus.DENIED_NO_MEMBERSHIP;
    }
    else if (latestMembership.status === client_1.FitnessMembershipStatus.SUSPENDED) {
        status = client_1.CheckInStatus.DENIED_SUSPENDED;
    }
    else if (latestMembership.status === client_1.FitnessMembershipStatus.EXPIRED ||
        latestMembership.status === client_1.FitnessMembershipStatus.CANCELLED ||
        latestMembership.endDate < now) {
        status = client_1.CheckInStatus.DENIED_EXPIRED;
    }
    else if (!latestMembership.plan.hasGymAccess) {
        status = client_1.CheckInStatus.DENIED_NO_MEMBERSHIP;
    }
    else if (data.locationId &&
        latestMembership.plan.allowedLocationIds.length > 0 &&
        !latestMembership.plan.allowedLocationIds.includes(data.locationId)) {
        status = client_1.CheckInStatus.DENIED_WRONG_LOCATION;
    }
    const checkIn = await prismadb_1.default.gymCheckIn.create({
        data: {
            companyId,
            consumerId: data.consumerId,
            locationId: data.locationId || null,
            membershipId: latestMembership?.id || null,
            status,
            method: data.method || client_1.CheckInMethod.MANUAL_STAFF,
            checkInTime: now,
            notes: data.notes || (status !== client_1.CheckInStatus.SUCCESS ? `Denied: ${status}` : "Verified check-in"),
        },
        include: {
            consumer: { select: { id: true, user: { select: { name: true, email: true, phone: true } } } },
            location: { select: { id: true, name: true } },
        },
    });
    return {
        success: status === client_1.CheckInStatus.SUCCESS,
        checkIn,
        status,
        message: status === client_1.CheckInStatus.SUCCESS ? "Check-in successful" : `Check-in denied: ${status}`,
    };
}
exports.performGymCheckIn = performGymCheckIn;
// ==========================================
// 4. SERVER-SIDE ACCESS ENTITLEMENTS VERIFICATION
// ==========================================
async function verifyEntitlement(companyId, consumerId, target) {
    if (!consumerId)
        return { hasAccess: false, reason: "UNAUTHENTICATED" };
    const now = new Date();
    // 1. Check direct active entitlement for this specific target
    const directEntitlement = await prismadb_1.default.fitnessEntitlement.findFirst({
        where: {
            companyId,
            consumerId,
            targetType: target.targetType,
            targetId: target.targetId,
            status: client_1.EntitlementStatus.ACTIVE,
            validFrom: { lte: now },
            OR: [
                { validUntil: null },
                { validUntil: { gte: now } },
            ],
        },
    });
    if (directEntitlement) {
        return { hasAccess: true, source: directEntitlement.source, entitlementId: directEntitlement.id };
    }
    // 2. Check general digital entitlement via active membership
    const generalEntitlement = await prismadb_1.default.fitnessEntitlement.findFirst({
        where: {
            companyId,
            consumerId,
            targetType: client_1.EntitlementTargetType.GENERAL_DIGITAL,
            status: client_1.EntitlementStatus.ACTIVE,
            validFrom: { lte: now },
            OR: [
                { validUntil: null },
                { validUntil: { gte: now } },
            ],
        },
    });
    if (generalEntitlement) {
        return { hasAccess: true, source: client_1.EntitlementSource.MEMBERSHIP, entitlementId: generalEntitlement.id };
    }
    // 3. Fallback: check if target course is marked FREE
    if (target.targetType === "COURSE") {
        const course = await prismadb_1.default.course.findUnique({
            where: { id: target.targetId },
            select: { price: true },
        });
        if (course && (course.price === null || course.price === 0)) {
            return { hasAccess: true, source: "FREE_CONTENT" };
        }
    }
    return { hasAccess: false, reason: "NO_ACTIVE_ENTITLEMENT" };
}
exports.verifyEntitlement = verifyEntitlement;
// ==========================================
// 5. FITNESS METRICS & AGGREGATE REPORTS
// ==========================================
async function getFitnessReportData(companyId, period = "last30days") {
    const now = new Date();
    let startDate = new Date();
    if (period === "last7days") {
        startDate.setDate(now.getDate() - 7);
    }
    else if (period === "lastyear") {
        startDate.setFullYear(now.getFullYear() - 1);
    }
    else if (period === "alltime") {
        startDate = new Date(0);
    }
    else {
        // last30days default
        startDate.setDate(now.getDate() - 30);
    }
    const dateRange = { gte: startDate, lte: now };
    const [bookingRevenue, orderRevenue, totalMembers, activeMembers, newMembers, checkInsCount, totalBookings, topClass, topTrainer, equipmentRequiringMaint,] = await Promise.all([
        // Booking Revenue
        prismadb_1.default.booking.aggregate({
            where: { companyId, status: "CONFIRMED", price: { not: null }, startTime: dateRange },
            _sum: { price: true },
        }),
        // POS / Digital Order Revenue
        prismadb_1.default.customerOrder.aggregate({
            where: { companyId, status: "COMPLETED", createdAt: dateRange },
            _sum: { totalFinalPrice: true },
        }),
        // Total Clients / Consumers
        prismadb_1.default.consumer.count({ where: { companyId } }),
        // Active Memberships
        prismadb_1.default.fitnessMembership.count({
            where: { companyId, status: client_1.FitnessMembershipStatus.ACTIVE, endDate: { gte: now } },
        }),
        // New Memberships in period
        prismadb_1.default.fitnessMembership.count({
            where: { companyId, startDate: dateRange },
        }),
        // Gym Check-ins in period
        prismadb_1.default.gymCheckIn.count({
            where: { companyId, status: client_1.CheckInStatus.SUCCESS, checkInTime: dateRange },
        }),
        // Total Bookings
        prismadb_1.default.booking.count({
            where: { companyId, status: "CONFIRMED", startTime: dateRange },
        }),
        // Top Class
        prismadb_1.default.booking.groupBy({
            by: ["title"],
            where: { companyId, status: "CONFIRMED", bookingType: "CLASS", startTime: dateRange },
            _count: { id: true },
            orderBy: { _count: { id: "desc" } },
            take: 1,
        }),
        // Top Trainer
        prismadb_1.default.booking.groupBy({
            by: ["educatorId"],
            where: { companyId, status: "CONFIRMED", bookingType: "PERSONAL_TRAINING", educatorId: { not: null }, startTime: dateRange },
            _count: { id: true },
            orderBy: { _count: { id: "desc" } },
            take: 1,
        }),
        // Equipment needing maintenance
        prismadb_1.default.equipment.count({
            where: {
                companyId,
                status: { in: [client_1.EquipmentStatus.MAINTENANCE, client_1.EquipmentStatus.OUT_OF_SERVICE] },
            },
        }),
    ]);
    let topTrainerName = "None Assigned";
    if (topTrainer.length > 0 && topTrainer[0].educatorId) {
        const trainer = await prismadb_1.default.educator.findUnique({
            where: { id: topTrainer[0].educatorId },
            include: { user: { select: { name: true } } },
        });
        if (trainer?.user?.name)
            topTrainerName = trainer.user.name;
    }
    const combinedRevenue = (bookingRevenue._sum.price || 0) + (orderRevenue._sum.totalFinalPrice || 0);
    const attendanceRate = totalMembers > 0 ? Math.min(100, Math.round((checkInsCount / Math.max(1, totalMembers * 4)) * 100)) : 0;
    return {
        period,
        totalRevenue: combinedRevenue,
        totalMembers,
        activeMembers,
        newMembers,
        attendanceRate,
        classAttendanceRate: attendanceRate,
        checkInsCount,
        totalBookings,
        topPerformingClass: topClass.length > 0 && topClass[0].title ? topClass[0].title : "General Fitness",
        mostBookedTrainer: topTrainerName,
        equipmentRequiringMaint,
    };
}
exports.getFitnessReportData = getFitnessReportData;
async function getFitnessDashboardMetrics(companyId) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const [totalMembers, activeMembers, newMembersToday, bookingRevenueToday, orderRevenueToday, upcomingClassesList, recentCheckIns,] = await Promise.all([
        prismadb_1.default.consumer.count({ where: { companyId } }),
        prismadb_1.default.fitnessMembership.count({
            where: { companyId, status: client_1.FitnessMembershipStatus.ACTIVE, endDate: { gte: now } },
        }),
        prismadb_1.default.consumer.count({
            where: { companyId, createdAt: { gte: todayStart, lte: todayEnd } },
        }),
        prismadb_1.default.booking.aggregate({
            where: { companyId, status: "CONFIRMED", startTime: { gte: todayStart, lte: todayEnd } },
            _sum: { price: true },
        }),
        prismadb_1.default.customerOrder.aggregate({
            where: { companyId, status: "COMPLETED", createdAt: { gte: todayStart, lte: todayEnd } },
            _sum: { totalFinalPrice: true },
        }),
        prismadb_1.default.booking.findMany({
            where: { companyId, startTime: { gte: now } },
            include: {
                educator: { include: { user: { select: { name: true } } } },
            },
            orderBy: { startTime: "asc" },
            take: 5,
        }),
        prismadb_1.default.gymCheckIn.findMany({
            where: { companyId },
            include: {
                consumer: { include: { user: { select: { name: true } } } },
                location: { select: { name: true } },
            },
            orderBy: { checkInTime: "desc" },
            take: 5,
        }),
    ]);
    const revenueToday = (bookingRevenueToday._sum.price || 0) + (orderRevenueToday._sum.totalFinalPrice || 0);
    const upcomingClasses = upcomingClassesList.map((cls) => ({
        name: cls.title || "Group Fitness Session",
        instructor: cls.educator?.user?.name || "Staff Trainer",
        time: cls.startTime ? cls.startTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "TBD",
    }));
    const recentActivities = recentCheckIns.map((ci) => ({
        type: "Check-in",
        description: `${ci.consumer?.user?.name || "Member"} checked in at ${ci.location?.name || "Gym"} (${ci.status})`,
        timestamp: ci.checkInTime ? ci.checkInTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "Just now",
    }));
    return {
        totalMembers,
        activeMembers,
        newMembersToday,
        revenueToday,
        upcomingClasses,
        recentActivities,
    };
}
exports.getFitnessDashboardMetrics = getFitnessDashboardMetrics;
async function dispatchExpiringMembershipReminders(companyId, daysAhead = 7) {
    const now = new Date();
    const windowEnd = new Date(now);
    windowEnd.setDate(windowEnd.getDate() + daysAhead);
    const expiring = await prismadb_1.default.fitnessMembership.findMany({
        where: {
            companyId,
            status: client_1.FitnessMembershipStatus.ACTIVE,
            endDate: { gte: now, lte: windowEnd },
        },
        include: {
            plan: { select: { name: true } },
            consumer: {
                select: {
                    id: true,
                    userId: true,
                    user: { select: { name: true, email: true, phone: true } },
                },
            },
        },
    });
    let sentCount = 0;
    for (const m of expiring) {
        const userId = m.consumer?.userId;
        if (!userId)
            continue;
        const title = "Membership Expiring Soon";
        const recentExists = await prismadb_1.default.notification.findFirst({
            where: {
                userId,
                companyId,
                title,
                createdAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) },
            },
            select: { id: true },
        });
        if (!recentExists) {
            const msg = `Hi ${m.consumer?.user?.name || "Member"}, your ${m.plan?.name || "gym"} membership expires on ${new Date(m.endDate).toLocaleDateString()}. Renew now to keep uninterrupted access.`;
            // Dispatch via SalesmanPro unified NotificationService (In-App + Email + Push)
            try {
                const { NotificationService } = await Promise.resolve().then(() => __importStar(require("@/lib/notifications/notificationService")));
                await NotificationService.publishEvent({
                    companyId,
                    recipientUserIds: [userId],
                    title,
                    message: msg,
                    category: "MEMBERSHIP_EXPIRY",
                    channels: ["IN_APP", "EMAIL", "PUSH"],
                    idempotencyKey: `fitness_expiry_${m.id}_${new Date(m.endDate).toISOString().slice(0, 10)}`,
                });
            }
            catch {
                await prismadb_1.default.notification
                    .create({
                    data: {
                        userId,
                        companyId,
                        title,
                        message: msg,
                        type: "MEMBERSHIP_EXPIRY",
                        isRead: false,
                    },
                })
                    .catch(() => { });
            }
            // Optional WhatsApp delivery if phone is present
            if (m.consumer?.user?.phone) {
                try {
                    const waAccount = await prismadb_1.default.whatsAppAccount.findFirst({
                        where: { companyId, isActive: true },
                    });
                    if (waAccount?.phoneNumberId) {
                        const { MetaWhatsAppClient } = await Promise.resolve().then(() => __importStar(require("@/lib/whatsapp/metaClient")));
                        const { decryptWhatsAppAccessToken } = await Promise.resolve().then(() => __importStar(require("@/lib/whatsapp/credentials")));
                        const { normalizePhoneNumber } = await Promise.resolve().then(() => __importStar(require("@/lib/whatsapp/normalizePhone")));
                        const token = decryptWhatsAppAccessToken(waAccount);
                        if (token) {
                            const client = new MetaWhatsAppClient({
                                accessToken: token,
                                phoneNumberId: waAccount.phoneNumberId,
                            });
                            await client
                                .sendTextMessage({
                                to: normalizePhoneNumber(m.consumer.user.phone),
                                body: msg,
                            })
                                .catch(() => { });
                        }
                    }
                }
                catch { }
            }
            sentCount += 1;
        }
    }
    return { checked: expiring.length, sentCount };
}
exports.dispatchExpiringMembershipReminders = dispatchExpiringMembershipReminders;
