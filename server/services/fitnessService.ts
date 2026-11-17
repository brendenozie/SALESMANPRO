import prisma from "@/server/db/prismadb";
import {
  EquipmentCondition,
  EquipmentStatus,
  MaintenanceStatus,
  MembershipInterval,
  FitnessMembershipStatus,
  EntitlementTargetType,
  EntitlementSource,
  EntitlementStatus,
  CheckInStatus,
  CheckInMethod,
} from "@prisma/client";

/**
 * Resolves a company by either its ObjectId or its URL slug
 */
export async function resolveCompany(identifier: string) {
  if (!identifier) return null;
  // If 24-char hex string, could be ObjectId
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(identifier);
  if (isObjectId) {
    const comp = await prisma.company.findUnique({
      where: { id: identifier },
      select: { id: true, name: true, slug: true },
    });
    if (comp) return comp;
  }
  return await prisma.company.findUnique({
    where: { slug: identifier },
    select: { id: true, name: true, slug: true },
  });
}

// ==========================================
// 1. EQUIPMENT & MAINTENANCE MANAGEMENT
// ==========================================

export async function listEquipment(companyId: string, filter?: { locationId?: string; status?: EquipmentStatus; category?: string }) {
  const where: any = { companyId };
  if (filter?.locationId) where.locationId = filter.locationId;
  if (filter?.status) where.status = filter.status;
  if (filter?.category) where.category = filter.category;

  return await prisma.equipment.findMany({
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

export async function createEquipment(companyId: string, data: {
  name: string;
  category: string;
  locationId?: string;
  roomOrArea?: string;
  serialNumber?: string;
  purchaseDate?: Date | string;
  purchaseCost?: number;
  condition?: EquipmentCondition;
  status?: EquipmentStatus;
  notes?: string;
  imageUrl?: string;
}) {
  return await prisma.equipment.create({
    data: {
      companyId,
      name: data.name,
      category: data.category,
      locationId: data.locationId || null,
      roomOrArea: data.roomOrArea || null,
      serialNumber: data.serialNumber || null,
      purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
      purchaseCost: data.purchaseCost ?? 0,
      condition: data.condition || EquipmentCondition.GOOD,
      status: data.status || EquipmentStatus.AVAILABLE,
      notes: data.notes || null,
      imageUrl: data.imageUrl || null,
    },
    include: {
      location: { select: { id: true, name: true } },
    },
  });
}

export async function updateEquipment(id: string, companyId: string, data: Partial<{
  name: string;
  category: string;
  locationId: string | null;
  roomOrArea: string | null;
  serialNumber: string | null;
  purchaseDate: Date | string | null;
  purchaseCost: number;
  condition: EquipmentCondition;
  status: EquipmentStatus;
  lastMaintenance: Date | string | null;
  nextMaintenance: Date | string | null;
  notes: string | null;
  imageUrl: string | null;
}>) {
  const existing = await prisma.equipment.findFirst({
    where: { id, companyId },
    select: { id: true },
  });
  if (!existing) {
    throw new Error("Equipment not found for this company");
  }

  const updateData: any = { ...data };
  if (data.purchaseDate !== undefined) updateData.purchaseDate = data.purchaseDate ? new Date(data.purchaseDate) : null;
  if (data.lastMaintenance !== undefined) updateData.lastMaintenance = data.lastMaintenance ? new Date(data.lastMaintenance) : null;
  if (data.nextMaintenance !== undefined) updateData.nextMaintenance = data.nextMaintenance ? new Date(data.nextMaintenance) : null;

  return await prisma.equipment.update({
    where: { id },
    data: updateData,
  });
}

export async function recordMaintenance(companyId: string, data: {
  equipmentId: string;
  title: string;
  description?: string;
  status?: MaintenanceStatus;
  technicianName?: string;
  vendorName?: string;
  cost?: number;
  maintenanceDate?: Date | string;
  nextScheduledDate?: Date | string;
  notes?: string;
}) {
  const maintDate = data.maintenanceDate ? new Date(data.maintenanceDate) : new Date();
  const nextDate = data.nextScheduledDate ? new Date(data.nextScheduledDate) : null;

  const log = await prisma.equipmentMaintenance.create({
    data: {
      companyId,
      equipmentId: data.equipmentId,
      title: data.title,
      description: data.description || null,
      status: data.status || MaintenanceStatus.SCHEDULED,
      technicianName: data.technicianName || null,
      vendorName: data.vendorName || null,
      cost: data.cost ?? 0,
      maintenanceDate: maintDate,
      nextScheduledDate: nextDate,
      notes: data.notes || null,
    },
  });

  // Update equipment's last and next maintenance dates
  await prisma.equipment.update({
    where: { id: data.equipmentId },
    data: {
      lastMaintenance: maintDate,
      nextMaintenance: nextDate,
      status: data.status === MaintenanceStatus.IN_PROGRESS ? EquipmentStatus.MAINTENANCE : undefined,
    },
  });

  return log;
}

// ==========================================
// 2. MEMBERSHIP PLANS & CONSUMER MEMBERSHIPS
// ==========================================

export async function listMembershipPlans(companyId: string, onlyActive = true) {
  return await prisma.membershipPlan.findMany({
    where: {
      companyId,
      ...(onlyActive ? { isActive: true } : {}),
    },
    orderBy: { price: "asc" },
  });
}

export async function createMembershipPlan(companyId: string, data: {
  name: string;
  description?: string;
  price: number;
  interval?: MembershipInterval;
  durationDays?: number;
  hasGymAccess?: boolean;
  hasClassAccess?: boolean;
  hasDigitalAccess?: boolean;
  allowedLocationIds?: string[];
  features?: string[];
}) {
  return await prisma.membershipPlan.create({
    data: {
      companyId,
      name: data.name,
      description: data.description || null,
      price: data.price,
      interval: data.interval || MembershipInterval.MONTHLY,
      durationDays: data.durationDays ?? 30,
      hasGymAccess: data.hasGymAccess ?? true,
      hasClassAccess: data.hasClassAccess ?? true,
      hasDigitalAccess: data.hasDigitalAccess ?? true,
      allowedLocationIds: data.allowedLocationIds || [],
      features: data.features || [],
    },
  });
}

export async function createConsumerMembership(companyId: string, data: {
  consumerId: string;
  planId: string;
  startDate?: Date | string;
  orderId?: string;
  notes?: string;
}) {
    const plan = await prisma.membershipPlan.findFirst({
      where: { id: data.planId, companyId },
    });
    if(!plan) throw new Error("Membership plan not found for this company");

    const consumer = await prisma.consumer.findFirst({
      where: { id: data.consumerId, companyId },
      select: { id: true },
    });
    if(!consumer) throw new Error("Member (consumer) not found for this company");

    const start = data.startDate ? new Date(data.startDate) : new Date();
    const end = new Date(start);
    end.setDate(end.getDate() + (plan.durationDays || 30));

    // Prevent accidental duplicate active membership for the same plan
    const existingActive = await prisma.fitnessMembership.findFirst({
      where: {
        companyId,
        consumerId: data.consumerId,
        planId: data.planId,
        status: FitnessMembershipStatus.ACTIVE,
        endDate: { gte: new Date() },
      },
    });
    if(existingActive) {
      throw new Error("Member already has an active membership on this plan");
    }

  const membership = await prisma.fitnessMembership.create({
      data: {
        companyId,
        consumerId: data.consumerId,
        planId: data.planId,
        startDate: start,
        endDate: end,
        status: FitnessMembershipStatus.ACTIVE,
        orderId: data.orderId || null,
        notes: data.notes || null,
      },
      include: {
        plan: true,
        consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
      },
    });

    // If digital access is granted, create/update digital entitlement
    if(plan.hasDigitalAccess) {
      await prisma.fitnessEntitlement.create({
        data: {
          companyId,
          consumerId: data.consumerId,
          targetType: EntitlementTargetType.GENERAL_DIGITAL,
          targetId: `membership_${membership.id}`,
          source: EntitlementSource.MEMBERSHIP,
          sourceRefId: membership.id,
          validFrom: start,
          validUntil: end,
          status: EntitlementStatus.ACTIVE,
        },
      });
}

// Update consumer status
await prisma.consumer.update({
  where: { id: data.consumerId },
  data: {
    membershipType: plan.name,
    membershipStatus: "ACTIVE",
  },
});

return membership;
}

export async function updateMembershipStatus(
  companyId: string,
  membershipId: string,
  data: {
    status?: FitnessMembershipStatus;
    endDate?: Date | string;
    notes?: string;
  }
) {
  const existing = await prisma.fitnessMembership.findFirst({
    where: { id: membershipId, companyId },
    include: { plan: true },
  });
  if (!existing) throw new Error("Membership not found for this company");

  const updateData: any = {};
  if (data.status) updateData.status = data.status;
  if (data.endDate) updateData.endDate = new Date(data.endDate);
  if (data.notes !== undefined) updateData.notes = data.notes;

  const updated = await prisma.fitnessMembership.update({
    where: { id: membershipId },
    data: updateData,
    include: {
      plan: true,
      consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
    },
  });

  // Reconcile associated digital entitlements and consumer status
  const effectiveStatus = updated.status;
  if (
    effectiveStatus === FitnessMembershipStatus.CANCELLED ||
    effectiveStatus === FitnessMembershipStatus.SUSPENDED ||
    effectiveStatus === FitnessMembershipStatus.EXPIRED
  ) {
    await prisma.fitnessEntitlement.updateMany({
      where: {
        companyId,
        source: EntitlementSource.MEMBERSHIP,
        sourceRefId: membershipId,
        status: EntitlementStatus.ACTIVE,
      },
      data: {
        status:
          effectiveStatus === FitnessMembershipStatus.EXPIRED
            ? EntitlementStatus.EXPIRED
            : EntitlementStatus.REVOKED,
      },
    });
  } else if (effectiveStatus === FitnessMembershipStatus.ACTIVE) {
    await prisma.fitnessEntitlement.updateMany({
      where: {
        companyId,
        source: EntitlementSource.MEMBERSHIP,
        sourceRefId: membershipId,
      },
      data: {
        status: EntitlementStatus.ACTIVE,
        validUntil: updated.endDate,
      },
    });
  }

  // Sync Consumer.membershipStatus based on whether any active membership remains
  const remainingActive = await prisma.fitnessMembership.findFirst({
    where: {
      companyId,
      consumerId: existing.consumerId,
      status: FitnessMembershipStatus.ACTIVE,
      endDate: { gte: new Date() },
    },
    include: { plan: true },
    orderBy: { endDate: "desc" },
  });

  const mappedClientStatus =
    remainingActive || effectiveStatus === FitnessMembershipStatus.ACTIVE
      ? "ACTIVE"
      : effectiveStatus === FitnessMembershipStatus.SUSPENDED
      ? "FROZEN"
      : effectiveStatus === FitnessMembershipStatus.PENDING
      ? "PENDING"
      : "EXPIRED";

  await prisma.consumer.update({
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

export async function performGymCheckIn(companyId: string, data: {
  consumerId: string;
  locationId?: string;
  method?: CheckInMethod;
  notes?: string;
}) {
  const now = new Date();

  // Find most relevant membership (active first, otherwise latest for accurate denial reason)
  const activeMembership = await prisma.fitnessMembership.findFirst({
    where: {
      companyId,
      consumerId: data.consumerId,
      status: FitnessMembershipStatus.ACTIVE,
      endDate: { gte: now },
    },
    include: { plan: true },
  });

  let latestMembership = activeMembership;
  if (!latestMembership) {
    latestMembership = await prisma.fitnessMembership.findFirst({
      where: { companyId, consumerId: data.consumerId },
      include: { plan: true },
      orderBy: { endDate: "desc" },
    });
  }

  let status: CheckInStatus = CheckInStatus.SUCCESS;

    if (!latestMembership) {
      status = CheckInStatus.DENIED_NO_MEMBERSHIP;
    } else if (latestMembership.status === FitnessMembershipStatus.SUSPENDED) {
      status = CheckInStatus.DENIED_SUSPENDED;
    } else if (
      latestMembership.status === FitnessMembershipStatus.EXPIRED ||
      latestMembership.status === FitnessMembershipStatus.CANCELLED ||
      latestMembership.endDate < now
    ) {
      status = CheckInStatus.DENIED_EXPIRED;
    } else if (!latestMembership.plan.hasGymAccess) {
      status = CheckInStatus.DENIED_NO_MEMBERSHIP;
    } else if (
      data.locationId &&
    latestMembership.plan.allowedLocationIds.length > 0 &&
        !latestMembership.plan.allowedLocationIds.includes(data.locationId)
  ) {
      status = CheckInStatus.DENIED_WRONG_LOCATION;
    }

    const checkIn = await prisma.gymCheckIn.create({
      data: {
        companyId,
        consumerId: data.consumerId,
        locationId: data.locationId || null,
        membershipId: latestMembership?.id || null,
        status,
        method: data.method || CheckInMethod.MANUAL_STAFF,
        checkInTime: now,
        notes: data.notes || (status !== CheckInStatus.SUCCESS ? `Denied: ${status}` : "Verified check-in"),
      },
      include: {
        consumer: { select: { id: true, user: { select: { name: true, email: true, phone: true } } } },
        location: { select: { id: true, name: true } },
      },
    });

    return {
      success: status === CheckInStatus.SUCCESS,
      checkIn,
      status,
      message: status === CheckInStatus.SUCCESS ? "Check-in successful" : `Check-in denied: ${status}`,
    };
  }

  // ==========================================
  // 4. SERVER-SIDE ACCESS ENTITLEMENTS VERIFICATION
  // ==========================================

  export async function verifyEntitlement(companyId: string, consumerId: string, target: {
    targetType: "COURSE" | "PROGRAM" | "CLASS" | "TRAINING_PLAN" | "GENERAL_DIGITAL";
    targetId: string;
  }) {
    if (!consumerId) return { hasAccess: false, reason: "UNAUTHENTICATED" };

    const now = new Date();

    // 1. Check direct active entitlement for this specific target
    const directEntitlement = await prisma.fitnessEntitlement.findFirst({
      where: {
        companyId,
        consumerId,
        targetType: target.targetType,
        targetId: target.targetId,
        status: EntitlementStatus.ACTIVE,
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
    const generalEntitlement = await prisma.fitnessEntitlement.findFirst({
      where: {
        companyId,
        consumerId,
        targetType: EntitlementTargetType.GENERAL_DIGITAL,
        status: EntitlementStatus.ACTIVE,
        validFrom: { lte: now },
        OR: [
          { validUntil: null },
          { validUntil: { gte: now } },
        ],
      },
    });

    if (generalEntitlement) {
      return { hasAccess: true, source: EntitlementSource.MEMBERSHIP, entitlementId: generalEntitlement.id };
    }

    // 3. Fallback: check if target course is marked FREE
    if (target.targetType === "COURSE") {
      const course = await prisma.course.findUnique({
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

  export async function getFitnessReportData(companyId: string, period = "last30days") {
    const now = new Date();
    let startDate = new Date();

    if (period === "last7days") {
      startDate.setDate(now.getDate() - 7);
    } else if (period === "lastyear") {
      startDate.setFullYear(now.getFullYear() - 1);
    } else if (period === "alltime") {
      startDate = new Date(0);
    } else {
      // last30days default
      startDate.setDate(now.getDate() - 30);
    }

    const dateRange = { gte: startDate, lte: now };

    const [
      bookingRevenue,
      orderRevenue,
      totalMembers,
      activeMembers,
      newMembers,
      checkInsCount,
      totalBookings,
      topClass,
      topTrainer,
      equipmentRequiringMaint,
    ] = await Promise.all([
      // Booking Revenue
      prisma.booking.aggregate({
        where: { companyId, status: "CONFIRMED", price: { not: null }, startTime: dateRange },
        _sum: { price: true },
      }),
      // POS / Digital Order Revenue
      prisma.customerOrder.aggregate({
        where: { companyId, status: "COMPLETED", createdAt: dateRange },
        _sum: { totalFinalPrice: true },
      }),
      // Total Clients / Consumers
      prisma.consumer.count({ where: { companyId } }),
      // Active Memberships
      prisma.fitnessMembership.count({
        where: { companyId, status: FitnessMembershipStatus.ACTIVE, endDate: { gte: now } },
      }),
      // New Memberships in period
      prisma.fitnessMembership.count({
        where: { companyId, startDate: dateRange },
      }),
      // Gym Check-ins in period
      prisma.gymCheckIn.count({
        where: { companyId, status: CheckInStatus.SUCCESS, checkInTime: dateRange },
      }),
      // Total Bookings
      prisma.booking.count({
        where: { companyId, status: "CONFIRMED", startTime: dateRange },
      }),
      // Top Class
      prisma.booking.groupBy({
        by: ["title"],
        where: { companyId, status: "CONFIRMED", bookingType: "CLASS", startTime: dateRange },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 1,
      }),
      // Top Trainer
      prisma.booking.groupBy({
        by: ["educatorId"],
        where: { companyId, status: "CONFIRMED", bookingType: "PERSONAL_TRAINING", educatorId: { not: null }, startTime: dateRange },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 1,
      }),
      // Equipment needing maintenance
      prisma.equipment.count({
        where: {
          companyId,
          status: { in: [EquipmentStatus.MAINTENANCE, EquipmentStatus.OUT_OF_SERVICE] },
        },
      }),
    ]);

    let topTrainerName = "None Assigned";
    if (topTrainer.length > 0 && topTrainer[0].educatorId) {
      const trainer = await prisma.educator.findUnique({
        where: { id: topTrainer[0].educatorId },
        include: { user: { select: { name: true } } },
      });
      if (trainer?.user?.name) topTrainerName = trainer.user.name;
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

  export async function getFitnessDashboardMetrics(companyId: string) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [
      totalMembers,
      activeMembers,
      newMembersToday,
      bookingRevenueToday,
      orderRevenueToday,
      upcomingClassesList,
      recentCheckIns,
    ] = await Promise.all([
      prisma.consumer.count({ where: { companyId } }),
      prisma.fitnessMembership.count({
        where: { companyId, status: FitnessMembershipStatus.ACTIVE, endDate: { gte: now } },
      }),
      prisma.consumer.count({
        where: { companyId, createdAt: { gte: todayStart, lte: todayEnd } },
      }),
      prisma.booking.aggregate({
        where: { companyId, status: "CONFIRMED", startTime: { gte: todayStart, lte: todayEnd } },
        _sum: { price: true },
      }),
      prisma.customerOrder.aggregate({
        where: { companyId, status: "COMPLETED", createdAt: { gte: todayStart, lte: todayEnd } },
        _sum: { totalFinalPrice: true },
      }),
      prisma.booking.findMany({
        where: { companyId, startTime: { gte: now } },
        include: {
          educator: { include: { user: { select: { name: true } } } },
        },
        orderBy: { startTime: "asc" },
        take: 5,
      }),
      prisma.gymCheckIn.findMany({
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


export async function dispatchExpiringMembershipReminders(companyId: string, daysAhead = 7) {
  const now = new Date();
  const windowEnd = new Date(now);
  windowEnd.setDate(windowEnd.getDate() + daysAhead);

  const expiring = await prisma.fitnessMembership.findMany({
    where: {
      companyId,
      status: FitnessMembershipStatus.ACTIVE,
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
    if (!userId) continue;

    const title = "Membership Expiring Soon";
    const recentExists = await prisma.notification.findFirst({
      where: {
        userId,
        companyId,
        title,
        createdAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) },
      } as any,
      select: { id: true },
    });

    if (!recentExists) {
      const msg = `Hi ${m.consumer?.user?.name || "Member"}, your ${m.plan?.name || "gym"} membership expires on ${new Date(m.endDate).toLocaleDateString()}. Renew now to keep uninterrupted access.`;

      // Dispatch via SalesmanPro unified NotificationService (In-App + Email + Push)
      try {
        const { NotificationService } = await import("@/lib/notifications/notificationService");
        await NotificationService.publishEvent({
          companyId,
          recipientUserIds: [userId],
          title,
          message: msg,
          category: "MEMBERSHIP_EXPIRY",
          channels: ["IN_APP", "EMAIL", "PUSH"],
          idempotencyKey: `fitness_expiry_${m.id}_${new Date(m.endDate).toISOString().slice(0, 10)}`,
        } as any);
      } catch {
        await prisma.notification
          .create({
            data: {
              userId,
              companyId,
              title,
              message: msg,
              type: "MEMBERSHIP_EXPIRY",
              isRead: false,
            } as any,
          })
          .catch(() => {});
      }

      // Optional WhatsApp delivery if phone is present
      if (m.consumer?.user?.phone) {
        try {
          const waAccount = await prisma.whatsAppAccount.findFirst({
            where: { companyId, isActive: true },
          });
          if (waAccount?.phoneNumberId) {
            const { MetaWhatsAppClient } = await import("@/lib/whatsapp/metaClient");
            const { decryptWhatsAppAccessToken } = await import("@/lib/whatsapp/credentials");
            const { normalizePhoneNumber } = await import("@/lib/whatsapp/normalizePhone");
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
                .catch(() => {});
            }
          }
        } catch {}
      }

      sentCount += 1;
    }
  }

  return { checked: expiring.length, sentCount };
}
