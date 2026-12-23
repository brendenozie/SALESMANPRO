/**
 * Physical Access Event Processing & Ingestion Pipeline
 * Processes normalized raw events, performs policy evaluations, deduplicates punches,
 * persists immutable audit logs, and projects into attendance registers.
 */

import prisma from "@/server/db/prismadb";
import { NormalizedAccessEvent, AccessDecision } from "./types";
import { evaluateAccessPolicy } from "./accessPolicyService";
import { hardwareAdapterRegistry } from "./hardwareAdapter";
import { isUnset } from "@/lib/isUnset";

export interface EventIngestionResult {
  totalReceived: number;
  processed: number;
  duplicatesIgnored: number;
  events: Array<{
    id?: string;
    subjectName?: string;
    decision: AccessDecision;
    pointName?: string;
    rejectionReason?: string;
  }>;
}

export async function processAccessEvents(
  rawEvents: NormalizedAccessEvent[],
  fallbackCompanyId?: string,
): Promise<EventIngestionResult> {
  const result: EventIngestionResult = {
    totalReceived: rawEvents.length,
    processed: 0,
    duplicatesIgnored: 0,
    events: [],
  };

  for (const raw of rawEvents) {
    // 1. Resolve Device
    const device = await prisma.accessDevice.findUnique({
      where: { serialNumber: raw.serialNumber },
      include: {
        assignments: {
          include: { accessPoint: true },
        },
      },
    });

    const companyId = device?.companyId || fallbackCompanyId || raw.companyId;
    if (!companyId) {
      result.events.push({
        decision: "DENIED_UNREGISTERED",
        rejectionReason: `Unknown device serial number ${raw.serialNumber} with no tenant binding`,
      });
      continue;
    }

    // Update device heartbeat and status
    if (device) {
      await prisma.accessDevice.update({
        where: { id: device.id },
        data: {
          lastHeartbeatAt: new Date(),
          isOnline: true,
        },
      }).catch(() => null);
    }

    const assignment = device?.assignments?.[0];
    const accessPoint = assignment?.accessPoint;
    const direction = raw.direction === "UNKNOWN" ? (assignment?.direction || "ENTRY") : raw.direction;

    // 2. Resolve Subject by hardwareTokenId or cardUid
    let subject = null;
    if (raw.hardwareTokenId) {
      const cred = await prisma.accessCredential.findFirst({
        where: {
          companyId,
          hardwareTokenId: raw.hardwareTokenId,
          AND: isUnset("revokedAt"),
        },
        include: { subject: true },
      });
      subject = cred?.subject || null;
    } else if (raw.cardUid) {
      const cred = await prisma.accessCredential.findFirst({
        where: {
          companyId,
          cardUid: raw.cardUid,
          AND: isUnset("revokedAt"),
        },
        include: { subject: true },
      });
      subject = cred?.subject || null;
    }

    // 3. Deduplication: Check if an identical punch arrived within the last 5 seconds
    if (subject && device) {
      const fiveSecondsAgo = new Date(raw.timestamp.getTime() - 5000);
      const duplicate = await prisma.accessEvent.findFirst({
        where: {
          companyId,
          subjectId: subject.id,
          accessDeviceId: device.id,
          timestamp: { gte: fiveSecondsAgo, lte: new Date(raw.timestamp.getTime() + 5000) },
        },
      });

      if (duplicate) {
        result.duplicatesIgnored++;
        continue;
      }
    }

    // 4. Policy Evaluation
    let decision: AccessDecision = raw.decision || "GRANTED";
    let rejectionReason = raw.rejectionReason;

    if (!subject) {
      decision = "DENIED_UNREGISTERED";
      rejectionReason = `No registered identity matches credential identifier ${raw.rawIdentifier || raw.hardwareTokenId || raw.cardUid}`;
    } else if (accessPoint) {
      const evaluation = await evaluateAccessPolicy({
        companyId,
        subjectId: subject.id,
        accessPointId: accessPoint.id,
        direction,
        evaluationTime: raw.timestamp,
      });
      decision = evaluation.decision;
      rejectionReason = evaluation.reason;
    }

    // 5. Persist Immutable AccessEvent
    const accessEvent = await prisma.accessEvent.create({
      data: {
        companyId,
        accessPointId: accessPoint?.id || null,
        accessDeviceId: device?.id || null,
        subjectId: subject?.id || null,
        timestamp: raw.timestamp,
        direction,
        authMethod: raw.authMethod,
        rawIdentifier: raw.rawIdentifier || raw.hardwareTokenId || raw.cardUid || null,
        decision,
        rejectionReason: rejectionReason || null,
        isOfflineEvent: Boolean(raw.isOfflineEvent),
        localSequence: raw.localSequence || null,
      },
    });

    // 6. Trigger Relay Unlock if decision is GRANTED
    if (decision === "GRANTED" && device) {
      const adapter = hardwareAdapterRegistry.getAdapter(device.protocol as any);
      if (adapter) {
        adapter.triggerRelayUnlock(device, assignment?.relayChannel || 1, 5000).catch(() => null);
      }
    }

    // 7. Project into Attendance Register
    if (decision === "GRANTED" && subject) {
      await projectAttendanceFromEvent(companyId, subject, raw.timestamp, direction).catch(
        (err) => console.error("[AttendanceProjection] Error:", err),
      );
    }

    result.processed++;
    result.events.push({
      id: accessEvent.id,
      subjectName: subject?.displayName || "Unknown",
      decision,
      pointName: accessPoint?.name || "Unassigned Point",
      rejectionReason,
    });
  }

  return result;
}

/**
 * Projects a verified physical access event into daily Staff/Student attendance
 */
async function projectAttendanceFromEvent(
  companyId: string,
  subject: any,
  punchTime: Date,
  direction: string,
) {
  // Normalize date to midnight for daily unique records
  const startOfDay = new Date(punchTime);
  startOfDay.setHours(0, 0, 0, 0);

  // If subject is linked to a User / Staff Profile -> update StaffAttendanceRecord
  if (subject.userId) {
    const isEntry = direction === "ENTRY";
    const fieldToUpdate = isEntry ? "checkInTime" : "checkOutTime";

    await prisma.staffAttendanceRecord.upsert({
      where: {
        userId_date: {
          userId: subject.userId,
          date: startOfDay,
        },
      },
      update: {
        [fieldToUpdate]: punchTime,
        method: "BIOMETRIC",
        status: "PRESENT",
      },
      create: {
        userId: subject.userId,
        companyId,
        date: startOfDay,
        [fieldToUpdate]: punchTime,
        method: "BIOMETRIC",
        status: "PRESENT",
      },
    });
  }
}

