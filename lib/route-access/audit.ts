/**
 * lib/route-access/audit.ts
 *
 * Immutable, tamper-evident Audit Trail generator & integrity verifier
 * for all Route, Feature Flag, Whitelist, Config, Reconciliation, and Rollback actions.
 */

import crypto from "node:crypto";
import { AuditLogRecord, RouteAccessRepository } from "./types";

export interface BuildAuditInput {
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: AuditLogRecord["targetType"];
  targetId: string;
  targetPath?: string | null;
  previousConfig?: any;
  newConfig?: any;
  targetCompanyId?: string | null;
  targetUserId?: string | null;
  targetRole?: string | null;
  reason?: string | null;
  expiresAt?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  correlationId?: string | null;
  requestPath?: string | null;
  createdAt?: string;
}

export function computeAuditChecksum(payload: {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  previousConfig?: any;
  newConfig?: any;
  targetCompanyId?: string | null;
  reason?: string | null;
  createdAt: string;
}): string {
  const canonical = JSON.stringify({
    actorId: payload.actorId,
    action: payload.action,
    targetType: payload.targetType,
    targetId: payload.targetId,
    previousConfig: payload.previousConfig ?? null,
    newConfig: payload.newConfig ?? null,
    targetCompanyId: payload.targetCompanyId ?? null,
    reason: payload.reason ?? null,
    createdAt: payload.createdAt,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function createChecksummedAuditRecord(input: BuildAuditInput): AuditLogRecord {
  const createdAt = input.createdAt || new Date().toISOString();
  const checksum = computeAuditChecksum({
    actorId: input.actorId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    previousConfig: input.previousConfig,
    newConfig: input.newConfig,
    targetCompanyId: input.targetCompanyId,
    reason: input.reason,
    createdAt,
  });

  return {
    actorId: input.actorId,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    targetPath: input.targetPath ?? null,
    previousConfig: input.previousConfig ?? null,
    newConfig: input.newConfig ?? null,
    targetCompanyId: input.targetCompanyId ?? null,
    targetUserId: input.targetUserId ?? null,
    targetRole: input.targetRole ?? null,
    reason: input.reason ?? null,
    expiresAt: input.expiresAt ?? null,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    correlationId: input.correlationId ?? null,
    requestPath: input.requestPath ?? null,
    checksum,
    createdAt,
  };
}

export function verifyAuditEntryIntegrity(entry: AuditLogRecord): boolean {
  const expected = computeAuditChecksum({
    actorId: entry.actorId,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    previousConfig: entry.previousConfig,
    newConfig: entry.newConfig,
    targetCompanyId: entry.targetCompanyId,
    reason: entry.reason,
    createdAt: entry.createdAt,
  });
  return entry.checksum === expected;
}

export async function recordRouteAccessAudit(
  repo: RouteAccessRepository,
  input: BuildAuditInput
): Promise<AuditLogRecord> {
  const record = createChecksummedAuditRecord(input);
  return repo.appendAuditLog(record);
}
