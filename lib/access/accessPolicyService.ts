/**
 * Access Policy Evaluation Engine
 * Strictly separates authentication (identity verification) from authorization (physical access entitlement).
 */

import prisma from "@/server/db/prismadb";
import { AccessDecision, WeeklyScheduleMask } from "./types";

export interface PolicyEvaluationRequest {
  companyId: string;
  subjectId: string;
  accessPointId: string;
  direction?: string;
  evaluationTime?: Date;
}

export interface PolicyEvaluationResult {
  decision: AccessDecision;
  isGranted: boolean;
  policyName?: string;
  reason?: string;
}

/**
 * Checks if current time HH:MM falls within any allowed intervals for today
 */
function isTimeWithinSchedule(schedule: WeeklyScheduleMask, date: Date): boolean {
  const days: (keyof WeeklyScheduleMask)[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const dayKey = days[date.getDay()];
  const intervals = schedule[dayKey];

  if (!intervals || intervals.length === 0) {
    return false; // No allowed access on this day
  }

  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const currentHHMM = `${hours}:${minutes}`;

  for (const interval of intervals) {
    if (currentHHMM >= interval.start && currentHHMM <= interval.end) {
      return true;
    }
  }

  return false;
}

export async function evaluateAccessPolicy(
  req: PolicyEvaluationRequest,
): Promise<PolicyEvaluationResult> {
  const now = req.evaluationTime || new Date();

  // 1. Fetch Access Point status
  const accessPoint = await prisma.accessPoint.findUnique({
    where: { id: req.accessPointId },
    select: {
      id: true,
      companyId: true,
      isLockedDown: true,
      antiPassback: true,
    },
  });

  if (!accessPoint || accessPoint.companyId !== req.companyId) {
    return {
      decision: "DENIED_POINT_UNAUTHORIZED",
      isGranted: false,
      reason: "Access point not found or belongs to another organization",
    };
  }

  if (accessPoint.isLockedDown) {
    return {
      decision: "DENIED_EMERGENCY_LOCKDOWN",
      isGranted: false,
      reason: "Access point is in emergency lockdown mode",
    };
  }

  // 2. Fetch Subject status
  const subject = await prisma.accessSubject.findUnique({
    where: { id: req.subjectId },
    select: {
      id: true,
      companyId: true,
      isActive: true,
      suspendedUntil: true,
      validFrom: true,
      validTo: true,
    },
  });

  if (!subject || subject.companyId !== req.companyId) {
    return {
      decision: "DENIED_UNREGISTERED",
      isGranted: false,
      reason: "Subject identity is unregistered in this organization",
    };
  }

  if (!subject.isActive) {
    return {
      decision: "DENIED_SUSPENDED",
      isGranted: false,
      reason: "Subject account is inactive",
    };
  }

  if (subject.suspendedUntil && subject.suspendedUntil > now) {
    return {
      decision: "DENIED_SUSPENDED",
      isGranted: false,
      reason: `Subject suspended until ${subject.suspendedUntil.toISOString()}`,
    };
  }

  if (subject.validTo && subject.validTo < now) {
    return {
      decision: "DENIED_EXPIRED",
      isGranted: false,
      reason: "Subject access validity window has expired",
    };
  }

  // 3. Find matching AccessPolicyGrant for this subject & access point
  const grant = await prisma.accessPolicyGrant.findFirst({
    where: {
      companyId: req.companyId,
      subjectId: req.subjectId,
      accessPointId: req.accessPointId,
      isActive: true,
      validFrom: { lte: now },
      OR: [{ validTo: { isSet: false } }, { validTo: null }, { validTo: { gte: now } }],
    },
    include: {
      policy: true,
    },
  });

  if (!grant || !grant.policy) {
    return {
      decision: "DENIED_POINT_UNAUTHORIZED",
      isGranted: false,
      reason: "No active access policy grant for this point",
    };
  }

  // 4. Validate Weekly Schedule Mask
  const schedule = grant.policy.scheduleJson as unknown as WeeklyScheduleMask;
  if (schedule && typeof schedule === "object") {
    const isWithinTime = isTimeWithinSchedule(schedule, now);
    if (!isWithinTime) {
      return {
        decision: "DENIED_OUTSIDE_SCHEDULE",
        isGranted: false,
        policyName: grant.policy.name,
        reason: "Access attempted outside assigned shift/schedule hours",
      };
    }
  }

  // 5. Anti-Passback Check (if enabled on this access point)
  if (accessPoint.antiPassback && req.direction === "ENTRY") {
    const lastEvent = await prisma.accessEvent.findFirst({
      where: {
        companyId: req.companyId,
        subjectId: req.subjectId,
        accessPointId: req.accessPointId,
        decision: "GRANTED",
      },
      orderBy: { timestamp: "desc" },
      select: { direction: true, timestamp: true },
    });

    if (lastEvent && lastEvent.direction === "ENTRY") {
      // Last recorded event was already an entry
      return {
        decision: "DENIED_DUPLICATE_ANTI_PASSBACK",
        isGranted: false,
        reason: "Anti-passback violation: Identity already checked in without exit",
      };
    }
  }

  // 6. Access Granted!
  return {
    decision: "GRANTED",
    isGranted: true,
    policyName: grant.policy.name,
  };
}

