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
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCompany = resolveCompany;
exports.listEquipment = listEquipment;
exports.createEquipment = createEquipment;
exports.updateEquipment = updateEquipment;
exports.recordMaintenance = recordMaintenance;
exports.listMembershipPlans = listMembershipPlans;
exports.createMembershipPlan = createMembershipPlan;
exports.createConsumerMembership = createConsumerMembership;
exports.updateMembershipStatus = updateMembershipStatus;
exports.performGymCheckIn = performGymCheckIn;
exports.verifyEntitlement = verifyEntitlement;
exports.getFitnessReportData = getFitnessReportData;
exports.getFitnessDashboardMetrics = getFitnessDashboardMetrics;
exports.dispatchExpiringMembershipReminders = dispatchExpiringMembershipReminders;
exports.expirePastDueMemberships = expirePastDueMemberships;
exports.processAutoRenewMemberships = processAutoRenewMemberships;
exports.listClassSchedules = listClassSchedules;
exports.createClassSchedule = createClassSchedule;
exports.bookClassWithCapacity = bookClassWithCapacity;
exports.cancelBookingAndPromoteWaitlist = cancelBookingAndPromoteWaitlist;
exports.markBookingAttendance = markBookingAttendance;
exports.getTrainerPayoutSummary = getTrainerPayoutSummary;
exports.getAtRiskMembers = getAtRiskMembers;
exports.sendWinBackCampaign = sendWinBackCampaign;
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
            planType: data.planType || "TIME_BASED",
            totalCredits: data.planType === "CREDIT_PACK" ? (data.totalCredits ?? 10) : null,
        },
    });
}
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
            remainingCredits: plan.planType === "CREDIT_PACK" ? (plan.totalCredits ?? 10) : null,
            autoRenew: data.autoRenew ?? false,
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
    // Freeze / Unfreeze automatic endDate extension
    if (data.status === client_1.FitnessMembershipStatus.SUSPENDED && existing.status !== client_1.FitnessMembershipStatus.SUSPENDED) {
        updateData.frozenAt = new Date();
    }
    else if (data.status === client_1.FitnessMembershipStatus.ACTIVE &&
        existing.status === client_1.FitnessMembershipStatus.SUSPENDED) {
        if (existing.frozenAt && !data.endDate) {
            const frozenMs = Math.max(0, Date.now() - new Date(existing.frozenAt).getTime());
            const frozenDays = Math.ceil(frozenMs / (1000 * 60 * 60 * 24));
            if (frozenDays > 0) {
                const baseEnd = existing.endDate > new Date() ? new Date(existing.endDate) : new Date();
                baseEnd.setDate(baseEnd.getDate() + frozenDays);
                updateData.endDate = baseEnd;
            }
        }
        updateData.frozenAt = null;
    }
    else if (data.status === client_1.FitnessMembershipStatus.EXPIRED ||
        data.status === client_1.FitnessMembershipStatus.CANCELLED) {
        updateData.frozenAt = null;
    }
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
    else if (latestMembership.plan.planType === "CREDIT_PACK" &&
        (latestMembership.remainingCredits ?? 0) <= 0) {
        status = client_1.CheckInStatus.DENIED_EXPIRED;
    }
    else if (data.locationId &&
        latestMembership.plan.allowedLocationIds.length > 0 &&
        !latestMembership.plan.allowedLocationIds.includes(data.locationId)) {
        status = client_1.CheckInStatus.DENIED_WRONG_LOCATION;
    }
    // Decrement credit pack balance on successful check-in
    let remainingCreditsAfter = latestMembership?.remainingCredits ?? null;
    if (status === client_1.CheckInStatus.SUCCESS &&
        latestMembership &&
        latestMembership.plan.planType === "CREDIT_PACK" &&
        (latestMembership.remainingCredits ?? 0) > 0) {
        const decremented = await prismadb_1.default.fitnessMembership.update({
            where: { id: latestMembership.id },
            data: { remainingCredits: { decrement: 1 } },
            select: { remainingCredits: true },
        });
        remainingCreditsAfter = decremented.remainingCredits;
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
        remainingCredits: remainingCreditsAfter,
        message: status === client_1.CheckInStatus.SUCCESS ? "Check-in successful" : `Check-in denied: ${status}`,
    };
}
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
// ==========================================
// 6. AUTOMATED EXPIRATION & GRACE RECOVERY
// ==========================================
async function expirePastDueMemberships(companyId) {
    const now = new Date();
    const where = {
        status: client_1.FitnessMembershipStatus.ACTIVE,
        OR: [
            { endDate: { lt: now } },
            { gracePeriodEndsAt: { lt: now } },
        ],
    };
    if (companyId)
        where.companyId = companyId;
    const dueList = await prismadb_1.default.fitnessMembership.findMany({
        where,
        select: { id: true, companyId: true, consumerId: true },
        take: 500,
    });
    let expiredCount = 0;
    for (const m of dueList) {
        await updateMembershipStatus(m.companyId, m.id, {
            status: client_1.FitnessMembershipStatus.EXPIRED,
            notes: "Automatically expired past endDate/gracePeriod",
        });
        expiredCount += 1;
    }
    return { checked: dueList.length, expiredCount };
}
async function processAutoRenewMemberships(companyId) {
    const now = new Date();
    const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const where = {
        status: client_1.FitnessMembershipStatus.ACTIVE,
        autoRenew: true,
        endDate: { gte: now, lte: next24h },
        gracePeriodEndsAt: null,
    };
    if (companyId)
        where.companyId = companyId;
    const dueRenewals = await prismadb_1.default.fitnessMembership.findMany({
        where,
        include: {
            plan: true,
            consumer: {
                select: {
                    id: true,
                    userId: true,
                    user: { select: { name: true, email: true, phone: true } },
                },
            },
        },
        take: 200,
    });
    let billedCount = 0;
    for (const m of dueRenewals) {
        if (!m.plan || m.plan.price <= 0)
            continue;
        const graceEnd = new Date(m.endDate.getTime() + 3 * 24 * 60 * 60 * 1000);
        const order = await prismadb_1.default.customerOrder
            .create({
            data: {
                companyId: m.companyId,
                consumerId: m.consumerId,
                name: m.consumer?.user?.name || "Member",
                email: m.consumer?.user?.email || undefined,
                phone: m.consumer?.user?.phone || undefined,
                totalFinalPrice: m.plan.price,
                paymentStatus: "PENDING",
                status: "PENDING",
                notes: `Auto-renewal invoice for ${m.plan.name} (Membership ${m.id})`,
            },
        })
            .catch(() => null);
        let autoCharged = false;
        if (order && m.consumer?.user?.phone) {
            try {
                const { processOrderPayment } = await Promise.resolve().then(() => __importStar(require("@/lib/orders/processOrderPayment")));
                await processOrderPayment({
                    order,
                    companyId: m.companyId,
                    paymentOption: "mpesa",
                    email: m.consumer.user.email || "",
                    phone: m.consumer.user.phone,
                    mpesaPhone: m.consumer.user.phone,
                });
                const refreshed = await prismadb_1.default.customerOrder.findUnique({
                    where: { id: order.id },
                    select: { paymentStatus: true, status: true },
                });
                if (refreshed?.paymentStatus === "COMPLETED" || refreshed?.status === "PAID") {
                    autoCharged = true;
                }
            }
            catch { }
        }
        if (autoCharged) {
            const nextEnd = new Date(m.endDate);
            nextEnd.setDate(nextEnd.getDate() + (m.plan.durationDays || 30));
            await prismadb_1.default.fitnessMembership.update({
                where: { id: m.id },
                data: {
                    endDate: nextEnd,
                    gracePeriodEndsAt: null,
                    orderId: order?.id || m.orderId,
                },
            });
        }
        else {
            await prismadb_1.default.fitnessMembership.update({
                where: { id: m.id },
                data: {
                    gracePeriodEndsAt: graceEnd,
                    orderId: order?.id || m.orderId,
                },
            });
        }
        if (m.consumer?.userId) {
            const msg = autoCharged
                ? `Your ${m.plan.name} membership has been automatically renewed ($${m.plan.price.toFixed(2)}).`
                : `Your ${m.plan.name} membership is due for renewal ($${m.plan.price.toFixed(2)}). Check your phone for an M-Pesa prompt or complete payment before ${graceEnd.toLocaleDateString()} to avoid suspension.`;
            try {
                const { NotificationService } = await Promise.resolve().then(() => __importStar(require("@/lib/notifications/notificationService")));
                await NotificationService.publishEvent({
                    companyId: m.companyId,
                    recipientUserIds: [m.consumer.userId],
                    title: autoCharged ? "Membership Auto-Renewed" : "Membership Renewal Payment Due",
                    message: msg,
                    category: "MEMBERSHIP_RENEWAL",
                    channels: ["IN_APP", "EMAIL", "PUSH"],
                    idempotencyKey: `fitness_autorenew_${m.id}_${m.endDate.toISOString().slice(0, 10)}`,
                });
            }
            catch { }
        }
        billedCount += 1;
    }
    return { checked: dueRenewals.length, billedCount };
}
// ==========================================
// 7. CLASS CAPACITY, WAITLISTS & ATTENDANCE
// ==========================================
async function listClassSchedules(companyId, options) {
    const where = { companyId, isCancelled: false };
    if (options?.upcomingOnly) {
        where.endTime = { gte: options.from || new Date() };
    }
    const schedules = await prismadb_1.default.fitnessClassSchedule.findMany({
        where,
        include: {
            educator: { include: { user: { select: { name: true } } } },
            location: { select: { id: true, name: true } },
        },
        orderBy: { startTime: "asc" },
        take: 200,
    });
    return schedules.map((s) => ({
        ...s,
        spotsLeft: Math.max(0, s.maxCapacity - s.bookedCount),
        isFull: s.bookedCount >= s.maxCapacity,
    }));
}
async function createClassSchedule(companyId, data) {
    if (data.educatorId) {
        const validEducator = await prismadb_1.default.educator.findFirst({
            where: { id: data.educatorId, companyId },
            select: { id: true },
        });
        if (!validEducator)
            throw new Error("Trainer not found for this company");
    }
    if (data.locationId) {
        const validLoc = await prismadb_1.default.location.findFirst({
            where: { id: data.locationId, companyId },
            select: { id: true },
        });
        if (!validLoc)
            throw new Error("Location not found for this company");
    }
    const start = new Date(data.startTime);
    const end = new Date(data.endTime);
    if (start >= end)
        throw new Error("Start time must be before end time");
    return await prismadb_1.default.fitnessClassSchedule.create({
        data: {
            companyId,
            title: data.title,
            description: data.description || null,
            educatorId: data.educatorId || null,
            locationId: data.locationId || null,
            startTime: start,
            endTime: end,
            maxCapacity: Math.max(1, Number(data.maxCapacity) || 20),
            price: Number(data.price) || 0,
        },
        include: {
            educator: { include: { user: { select: { name: true } } } },
            location: { select: { id: true, name: true } },
        },
    });
}
async function bookClassWithCapacity(companyId, data) {
    const schedule = await prismadb_1.default.fitnessClassSchedule.findFirst({
        where: { id: data.classScheduleId, companyId, isCancelled: false },
    });
    if (!schedule)
        throw new Error("Class schedule not found");
    const consumer = await prismadb_1.default.consumer.findFirst({
        where: { id: data.consumerId, companyId },
        select: { id: true, userId: true },
    });
    if (!consumer)
        throw new Error("Member not found for this company");
    const existing = await prismadb_1.default.booking.findFirst({
        where: {
            companyId,
            classScheduleId: schedule.id,
            consumerId: consumer.id,
            status: { in: ["CONFIRMED", "PENDING", "WAITLISTED", "ATTENDED"] },
        },
    });
    if (existing)
        throw new Error("Member is already booked or waitlisted for this class");
    const isFull = schedule.bookedCount >= schedule.maxCapacity;
    const targetStatus = isFull ? "WAITLISTED" : "CONFIRMED";
    const waitlistPosition = isFull ? schedule.waitlistCount + 1 : null;
    // Check if member has an active CREDIT_PACK membership to decrement on confirmed booking
    let creditMembershipId = null;
    if (!isFull) {
        const creditMembership = await prismadb_1.default.fitnessMembership.findFirst({
            where: {
                companyId,
                consumerId: consumer.id,
                status: client_1.FitnessMembershipStatus.ACTIVE,
                endDate: { gte: new Date() },
                remainingCredits: { gt: 0 },
                plan: { planType: "CREDIT_PACK" },
            },
            orderBy: { endDate: "asc" },
        });
        if (creditMembership)
            creditMembershipId = creditMembership.id;
    }
    const booking = await prismadb_1.default.$transaction(async (tx) => {
        const created = await tx.booking.create({
            data: {
                companyId,
                consumerId: consumer.id,
                educatorId: schedule.educatorId,
                locationId: schedule.locationId,
                classScheduleId: schedule.id,
                title: schedule.title,
                description: schedule.description,
                bookingType: "CLASS",
                startTime: schedule.startTime,
                endTime: schedule.endTime,
                price: schedule.price ?? 0,
                status: targetStatus,
                waitlistPosition,
                notes: data.notes || null,
            },
        });
        await tx.fitnessClassSchedule.update({
            where: { id: schedule.id },
            data: isFull
                ? { waitlistCount: { increment: 1 } }
                : { bookedCount: { increment: 1 } },
        });
        if (creditMembershipId) {
            await tx.fitnessMembership.update({
                where: { id: creditMembershipId },
                data: { remainingCredits: { decrement: 1 } },
            });
        }
        return created;
    });
    return {
        booking,
        waitlisted: isFull,
        waitlistPosition,
    };
}
async function cancelBookingAndPromoteWaitlist(companyId, bookingId) {
    const existing = await prismadb_1.default.booking.findFirst({
        where: { id: bookingId, companyId },
    });
    if (!existing)
        throw new Error("Booking not found");
    if (existing.status === "CANCELLED")
        return { cancelled: existing, promoted: null };
    const wasConfirmed = ["CONFIRMED", "PENDING", "ATTENDED"].includes(existing.status);
    const wasWaitlisted = existing.status === "WAITLISTED";
    const result = await prismadb_1.default.$transaction(async (tx) => {
        const cancelled = await tx.booking.update({
            where: { id: bookingId },
            data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        let promoted = null;
        if (existing.classScheduleId) {
            if (wasConfirmed) {
                const nextWaitlist = await tx.booking.findFirst({
                    where: {
                        companyId,
                        classScheduleId: existing.classScheduleId,
                        status: "WAITLISTED",
                    },
                    orderBy: [{ waitlistPosition: "asc" }, { createdAt: "asc" }],
                });
                if (nextWaitlist) {
                    promoted = await tx.booking.update({
                        where: { id: nextWaitlist.id },
                        data: { status: "CONFIRMED", waitlistPosition: null },
                    });
                    await tx.fitnessClassSchedule.update({
                        where: { id: existing.classScheduleId },
                        data: { waitlistCount: { decrement: 1 } },
                    });
                }
                else {
                    await tx.fitnessClassSchedule.update({
                        where: { id: existing.classScheduleId },
                        data: { bookedCount: { decrement: 1 } },
                    });
                }
            }
            else if (wasWaitlisted) {
                await tx.fitnessClassSchedule.update({
                    where: { id: existing.classScheduleId },
                    data: { waitlistCount: { decrement: 1 } },
                });
            }
        }
        return { cancelled, promoted };
    });
    return result;
}
async function markBookingAttendance(companyId, bookingId, status) {
    const existing = await prismadb_1.default.booking.findFirst({
        where: { id: bookingId, companyId },
        include: { educator: { select: { commissionRate: true, flatSessionFee: true } } },
    });
    if (!existing)
        throw new Error("Booking not found");
    let commission = existing.trainerCommissionAmount ?? 0;
    if ((status === "ATTENDED" || status === "COMPLETED") && existing.educator) {
        const pct = ((existing.price || 0) * (existing.educator.commissionRate || 0)) / 100;
        const flat = existing.educator.flatSessionFee || 0;
        commission = Math.round((pct + flat) * 100) / 100;
    }
    return await prismadb_1.default.booking.update({
        where: { id: bookingId },
        data: {
            status: status,
            checkedInAt: status === "ATTENDED" || status === "COMPLETED" ? new Date() : undefined,
            trainerCommissionAmount: commission,
        },
    });
}
// ==========================================
// 8. TRAINER COMMISSIONS & PAYOUT SUMMARY
// ==========================================
async function getTrainerPayoutSummary(companyId, daysBack = 30) {
    const since = new Date();
    since.setDate(since.getDate() - daysBack);
    const trainers = await prismadb_1.default.educator.findMany({
        where: { companyId },
        include: {
            user: { select: { name: true, email: true } },
            Booking: {
                where: {
                    companyId,
                    status: { in: ["ATTENDED", "COMPLETED"] },
                    startTime: { gte: since },
                },
                select: { id: true, price: true, trainerCommissionAmount: true },
            },
        },
    });
    return trainers.map((t) => {
        const completedSessions = t.Booking.length;
        const grossRevenue = t.Booking.reduce((sum, b) => sum + (b.price || 0), 0);
        const totalCommission = t.Booking.reduce((sum, b) => {
            if (b.trainerCommissionAmount && b.trainerCommissionAmount > 0) {
                return sum + b.trainerCommissionAmount;
            }
            const pct = ((b.price || 0) * (t.commissionRate || 0)) / 100;
            return sum + pct + (t.flatSessionFee || 0);
        }, 0);
        return {
            trainerId: t.id,
            name: t.user?.name || "Trainer",
            email: t.user?.email || "",
            commissionRate: t.commissionRate ?? 0,
            flatSessionFee: t.flatSessionFee ?? 0,
            completedSessions,
            grossRevenue: Math.round(grossRevenue * 100) / 100,
            totalCommission: Math.round(totalCommission * 100) / 100,
        };
    });
}
// ==========================================
// 9. CHURN-RISK ("AT-RISK MEMBERS") ENGINE
// ==========================================
async function getAtRiskMembers(companyId, inactiveDays = 14) {
    const now = new Date();
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - inactiveDays);
    const activeMemberships = await prismadb_1.default.fitnessMembership.findMany({
        where: { companyId, status: client_1.FitnessMembershipStatus.ACTIVE, endDate: { gte: now } },
        include: {
            plan: { select: { name: true } },
            consumer: {
                select: {
                    id: true,
                    userId: true,
                    user: { select: { name: true, email: true, phone: true } },
                    gymCheckIns: {
                        where: { status: client_1.CheckInStatus.SUCCESS },
                        orderBy: { checkInTime: "desc" },
                        take: 1,
                        select: { checkInTime: true },
                    },
                },
            },
        },
        take: 300,
    });
    const atRisk = [];
    const seen = new Set();
    for (const m of activeMemberships) {
        if (!m.consumer || seen.has(m.consumer.id))
            continue;
        seen.add(m.consumer.id);
        const lastCi = m.consumer.gymCheckIns[0]?.checkInTime;
        const referenceDate = lastCi ? new Date(lastCi) : new Date(m.startDate);
        if (referenceDate < cutoff) {
            const daysInactive = Math.max(inactiveDays, Math.floor((now.getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24)));
            atRisk.push({
                consumerId: m.consumer.id,
                userId: m.consumer.userId,
                name: m.consumer.user?.name || "Member",
                email: m.consumer.user?.email || "",
                phone: m.consumer.user?.phone || null,
                planName: m.plan?.name || "Membership",
                lastCheckIn: lastCi ? new Date(lastCi).toISOString().split("T")[0] : null,
                daysInactive,
            });
        }
    }
    return atRisk.sort((a, b) => b.daysInactive - a.daysInactive);
}
async function sendWinBackCampaign(companyId, consumerIds) {
    const consumers = await prismadb_1.default.consumer.findMany({
        where: { companyId, id: { in: consumerIds } },
        include: { user: { select: { id: true, name: true, email: true, phone: true } } },
    });
    let sentCount = 0;
    for (const c of consumers) {
        if (!c.userId)
            continue;
        const msg = `Hi ${c.user?.name || "Member"}, we miss seeing you at the club! Book a class or drop in this week to keep your momentum going.`;
        try {
            const { NotificationService } = await Promise.resolve().then(() => __importStar(require("@/lib/notifications/notificationService")));
            await NotificationService.publishEvent({
                companyId,
                recipientUserIds: [c.userId],
                title: "We Miss You at the Gym!",
                message: msg,
                category: "FITNESS_WIN_BACK",
                channels: ["IN_APP", "EMAIL", "PUSH"],
            });
            sentCount += 1;
        }
        catch {
            await prismadb_1.default.notification
                .create({
                data: {
                    userId: c.userId,
                    companyId,
                    title: "We Miss You at the Gym!",
                    message: msg,
                    type: "FITNESS_WIN_BACK",
                    isRead: false,
                },
            })
                .then(() => {
                sentCount += 1;
            })
                .catch(() => { });
        }
    }
    return { targeted: consumers.length, sentCount };
}
