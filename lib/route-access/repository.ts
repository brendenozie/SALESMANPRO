/**
 * lib/route-access/repository.ts
 *
 * Hybrid Route & Feature Access Registry Repository:
 * - Static baseline loaded once from data/route-access/route-inventory.json
 * - Authoritative runtime overrides, feature flags, whitelists, config, audit logs,
 *   and emergency snapshots stored in MongoDB via Prisma.
 * - Includes InMemoryRouteAccessRepository for deterministic automated testing.
 */

import fs from "node:fs";
import path from "node:path";
import prisma from "@/server/db/prismadb";
import { createChecksummedAuditRecord } from "./audit";
import { DEFAULT_FEATURE_FLAGS } from "./dependencies";
import {
  AuditLogRecord,
  FeatureFlagRecord,
  PolicySnapshotRecord,
  RouteAccessBundle,
  RouteAccessConfigRecord,
  RouteAccessRepository,
  RoutePolicyRecord,
  RuntimeEnvironment,
  TenantWhitelistRecord,
  WhitelistTargetType,
} from "./types";

export class InfrastructureUnavailableError extends Error {
  constructor(message: string, public causeError?: unknown) {
    super(message);
    this.name = "InfrastructureUnavailableError";
  }
}

export const DEFAULT_CONFIG: RouteAccessConfigRecord = {
  key: "default",
  policyVersion: 1,
  superAdminOwnedStoresPolicy: "EXPLICIT_OPT_IN",
  superAdminStoreIds: [],
  unmanagedRouteMode: "ALLOW_AND_LOG",
  failClosedForPrivileged: true,
  failOpenForPublic: true,
  emergencyFreezeMode: false,
};

let cachedBaselineRoutes: RoutePolicyRecord[] | null = null;

export function loadStaticBaselineInventory(): RoutePolicyRecord[] {
  if (cachedBaselineRoutes) return cachedBaselineRoutes;
  try {
    const inventoryPath = path.join(process.cwd(), "data", "route-access", "route-inventory.json");
    if (fs.existsSync(inventoryPath)) {
      const raw = JSON.parse(fs.readFileSync(inventoryPath, "utf8"));
      if (Array.isArray(raw?.entries)) {
        cachedBaselineRoutes = raw.entries as RoutePolicyRecord[];
        return cachedBaselineRoutes;
      }
    }
  } catch (err) {
    console.warn("[RouteAccess] Failed to load static route-inventory.json baseline:", (err as any)?.message);
  }
  cachedBaselineRoutes = [];
  return cachedBaselineRoutes;
}

export function clearStaticBaselineCache(): void {
  cachedBaselineRoutes = null;
}

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  if (typeof d === "string") return d;
  return d.toISOString();
}

function mapDbRouteToRecord(row: any): RoutePolicyRecord {
  return {
    id: row.id,
    routeId: row.routeId,
    pathPattern: row.pathPattern,
    httpMethod: row.httpMethod,
    name: row.name,
    description: row.description,
    routeType: row.routeType,
    routeClass: row.routeClass,
    module: row.module,
    vertical: row.vertical,
    sourceFile: row.sourceFile,
    isDynamic: Boolean(row.isDynamic),
    dynamicSegments: row.dynamicSegments || [],
    middlewareProtected: Boolean(row.middlewareProtected),
    serverProtected: Boolean(row.serverProtected),
    existingAuthMechanisms: row.existingAuthMechanisms || [],
    existingFeatureFlags: row.existingFeatureFlags || [],
    authSignatureHash: row.authSignatureHash || null,
    discoveryState: (row.discoveryState as any) || "SYNCED",
    isOrphaned: Boolean(row.isOrphaned),
    isManaged: Boolean(row.isManaged),
    isProtectedCritical: Boolean(row.isProtectedCritical),
    status: row.status,
    accessScope: row.accessScope,
    requiredRoles: row.requiredRoles || [],
    requiredPermissions: row.requiredPermissions || [],
    requiresTenant: Boolean(row.requiresTenant),
    requiredPlanTier: row.requiredPlanTier || null,
    requiredSubscriptionGate: row.requiredSubscriptionGate || null,
    allowedEnvironments: (row.allowedEnvironments || ["development", "staging", "production"]) as RuntimeEnvironment[],
    featureGroup: row.featureGroup || null,
    linkedFeatureFlagKey: row.linkedFeatureFlagKey || null,
    dependencies: row.dependencies || [],
    rolloutPercentage: row.rolloutPercentage ?? 100,
    developmentVersion: row.developmentVersion || null,
    featureOwner: row.featureOwner || null,
    testStatus: row.testStatus || "PASSED",
    approvalStatus: row.approvalStatus || "APPROVED",
    testingNotes: row.testingNotes || null,
    expiresAt: toIso(row.expiresAt),
    riskLevel: row.riskLevel || "LOW",
    recommendedPolicy: row.recommendedPolicy || "",
    tags: row.tags || [],
    lastModifiedById: row.lastModifiedById || null,
    lastModifiedByEmail: row.lastModifiedByEmail || null,
    lastModifiedAt: toIso(row.updatedAt),
    lastAuditedAt: toIso(row.lastAuditedAt),
  };
}

function mapDbFlagToRecord(row: any): FeatureFlagRecord {
  return {
    id: row.id,
    flagKey: row.flagKey,
    name: row.name,
    description: row.description || null,
    module: row.module,
    vertical: row.vertical,
    status: row.status,
    accessScope: row.accessScope,
    allowedRoles: row.allowedRoles || [],
    requiredPermissions: row.requiredPermissions || [],
    allowedEnvironments: (row.allowedEnvironments || ["development", "staging", "production"]) as RuntimeEnvironment[],
    requiredPlanTier: row.requiredPlanTier || null,
    requiredSubscriptionGate: row.requiredSubscriptionGate || null,
    dependencies: row.dependencies || [],
    linkedRouteIds: row.linkedRouteIds || [],
    rolloutPercentage: row.rolloutPercentage ?? 100,
    developmentVersion: row.developmentVersion || null,
    featureOwner: row.featureOwner || null,
    testStatus: row.testStatus || "PASSED",
    approvalStatus: row.approvalStatus || "APPROVED",
    testingNotes: row.testingNotes || null,
    expiresAt: toIso(row.expiresAt),
    isProtectedCritical: Boolean(row.isProtectedCritical),
    lastModifiedById: row.lastModifiedById || null,
    lastModifiedByEmail: row.lastModifiedByEmail || null,
    updatedAt: toIso(row.updatedAt),
  };
}

function mapDbWhitelistToRecord(row: any): TenantWhitelistRecord {
  return {
    id: row.id,
    targetType: row.targetType,
    targetKey: row.targetKey,
    companyId: row.companyId,
    companySlug: row.companySlug || null,
    companyName: row.companyName || null,
    isSuperAdminOwnedStore: Boolean(row.isSuperAdminOwnedStore),
    allowedUserIds: row.allowedUserIds || [],
    allowedRoles: row.allowedRoles || [],
    allowedEnvironments: (row.allowedEnvironments || ["development", "staging", "production"]) as RuntimeEnvironment[],
    isActive: Boolean(row.isActive),
    startsAt: toIso(row.startsAt),
    expiresAt: toIso(row.expiresAt),
    testingReason: row.testingReason || null,
    featureVersion: row.featureVersion || null,
    approvalStatus: row.approvalStatus || "APPROVED",
    grantedById: row.grantedById || null,
    grantedByEmail: row.grantedByEmail || null,
    grantedAt: toIso(row.createdAt),
    revokedById: row.revokedById || null,
    revokedAt: toIso(row.revokedAt),
    revokeReason: row.revokeReason || null,
  };
}

function mergeBaselineAndOverrides(
  baseline: RoutePolicyRecord[],
  dbRoutes: RoutePolicyRecord[]
): RoutePolicyRecord[] {
  const map = new Map<string, RoutePolicyRecord>();
  for (const b of baseline) {
    map.set(b.routeId, b);
  }
  for (const override of dbRoutes) {
    const existing = map.get(override.routeId);
    map.set(override.routeId, existing ? { ...existing, ...override } : override);
  }
  return Array.from(map.values());
}

function mergeDefaultFlagsAndDb(
  defaults: FeatureFlagRecord[],
  dbFlags: FeatureFlagRecord[]
): FeatureFlagRecord[] {
  const map = new Map<string, FeatureFlagRecord>();
  for (const d of defaults) {
    map.set(d.flagKey, d);
  }
  for (const f of dbFlags) {
    map.set(f.flagKey, f);
  }
  return Array.from(map.values());
}

export class PrismaRouteAccessRepository implements RouteAccessRepository {
  private dbUnavailableUntil = 0;

  async getPolicyBundle(): Promise<RouteAccessBundle> {
    if (Date.now() < this.dbUnavailableUntil) {
      throw new InfrastructureUnavailableError(
        "Database circuit breaker open while loading Route & Feature Access bundle"
      );
    }

    const baseline = loadStaticBaselineInventory();
    try {
      const [dbRoutes, dbFlags, dbWhitelists, dbConfig] = await Promise.all([
        (prisma as any).routeRegistryEntry.findMany(),
        (prisma as any).featureFlagEntry.findMany(),
        (prisma as any).tenantAccessWhitelist.findMany({
          where: { isActive: true },
        }),
        (prisma as any).routeAccessConfig.findUnique({
          where: { key: "default" },
        }),
      ]);

      this.dbUnavailableUntil = 0;

      const mergedRoutes = mergeBaselineAndOverrides(
        baseline,
        (dbRoutes || []).map(mapDbRouteToRecord)
      );
      const mergedFlags = mergeDefaultFlagsAndDb(
        DEFAULT_FEATURE_FLAGS,
        (dbFlags || []).map(mapDbFlagToRecord)
      );
      const whitelists = (dbWhitelists || []).map(mapDbWhitelistToRecord);

      const config: RouteAccessConfigRecord = dbConfig
        ? {
            key: dbConfig.key,
            policyVersion: dbConfig.policyVersion ?? 1,
            superAdminOwnedStoresPolicy: dbConfig.superAdminOwnedStoresPolicy || "EXPLICIT_OPT_IN",
            superAdminStoreIds: dbConfig.superAdminStoreIds || [],
            unmanagedRouteMode: (dbConfig.unmanagedRouteMode as any) || "ALLOW_AND_LOG",
            failClosedForPrivileged: dbConfig.failClosedForPrivileged ?? true,
            failOpenForPublic: dbConfig.failOpenForPublic ?? true,
            emergencyFreezeMode: Boolean(dbConfig.emergencyFreezeMode),
            lastReconciledAt: toIso(dbConfig.lastReconciledAt),
            lastReconciledSummary: dbConfig.lastReconciledSummary as any,
            updatedById: dbConfig.updatedById || null,
            updatedByEmail: dbConfig.updatedByEmail || null,
            updatedAt: toIso(dbConfig.updatedAt),
          }
        : { ...DEFAULT_CONFIG };

      return {
        routes: mergedRoutes,
        flags: mergedFlags,
        whitelists,
        config,
        loadedAt: Date.now(),
      };
    } catch (err) {
      this.dbUnavailableUntil = Date.now() + 10_000;
      throw new InfrastructureUnavailableError(
        "Database unavailable while loading Route & Feature Access bundle",
        err
      );
    }
  }

  async upsertRoutePolicy(entry: RoutePolicyRecord): Promise<RoutePolicyRecord> {
    const data: any = {
      pathPattern: entry.pathPattern,
      httpMethod: entry.httpMethod || "GET",
      name: entry.name,
      description: entry.description ?? null,
      routeType: entry.routeType,
      routeClass: entry.routeClass,
      module: entry.module,
      vertical: entry.vertical,
      sourceFile: entry.sourceFile,
      isDynamic: Boolean(entry.isDynamic),
      dynamicSegments: entry.dynamicSegments || [],
      middlewareProtected: Boolean(entry.middlewareProtected),
      serverProtected: Boolean(entry.serverProtected),
      existingAuthMechanisms: entry.existingAuthMechanisms || [],
      existingFeatureFlags: entry.existingFeatureFlags || [],
      authSignatureHash: entry.authSignatureHash ?? null,
      discoveryState: entry.discoveryState || "SYNCED",
      isOrphaned: Boolean(entry.isOrphaned),
      isManaged: Boolean(entry.isManaged),
      isProtectedCritical: Boolean(entry.isProtectedCritical),
      status: entry.status,
      accessScope: entry.accessScope,
      requiredRoles: entry.requiredRoles || [],
      requiredPermissions: entry.requiredPermissions || [],
      requiresTenant: Boolean(entry.requiresTenant),
      requiredPlanTier: entry.requiredPlanTier ?? null,
      requiredSubscriptionGate: entry.requiredSubscriptionGate ?? null,
      allowedEnvironments: entry.allowedEnvironments || ["development", "staging", "production"],
      featureGroup: entry.featureGroup ?? null,
      linkedFeatureFlagKey: entry.linkedFeatureFlagKey ?? null,
      dependencies: entry.dependencies || [],
      rolloutPercentage: entry.rolloutPercentage ?? 100,
      developmentVersion: entry.developmentVersion ?? null,
      featureOwner: entry.featureOwner ?? null,
      testStatus: entry.testStatus || "PASSED",
      approvalStatus: entry.approvalStatus || "APPROVED",
      testingNotes: entry.testingNotes ?? null,
      expiresAt: entry.expiresAt ? new Date(entry.expiresAt) : null,
      riskLevel: entry.riskLevel || "LOW",
      recommendedPolicy: entry.recommendedPolicy || "",
      tags: entry.tags || [],
      lastModifiedById: entry.lastModifiedById ?? null,
      lastModifiedByEmail: entry.lastModifiedByEmail ?? null,
      lastAuditedAt: entry.lastAuditedAt ? new Date(entry.lastAuditedAt) : new Date(),
    };

    const row = await (prisma as any).routeRegistryEntry.upsert({
      where: { routeId: entry.routeId },
      create: { routeId: entry.routeId, ...data },
      update: data,
    });
    return mapDbRouteToRecord(row);
  }

  async bulkUpsertRoutePolicies(entries: RoutePolicyRecord[]): Promise<number> {
    let count = 0;
    for (const entry of entries) {
      await this.upsertRoutePolicy(entry);
      count++;
    }
    return count;
  }

  async upsertFeatureFlag(flag: FeatureFlagRecord): Promise<FeatureFlagRecord> {
    const data: any = {
      name: flag.name,
      description: flag.description ?? null,
      module: flag.module,
      vertical: flag.vertical,
      status: flag.status,
      accessScope: flag.accessScope,
      allowedRoles: flag.allowedRoles || [],
      requiredPermissions: flag.requiredPermissions || [],
      allowedEnvironments: flag.allowedEnvironments || ["development", "staging", "production"],
      requiredPlanTier: flag.requiredPlanTier ?? null,
      requiredSubscriptionGate: flag.requiredSubscriptionGate ?? null,
      dependencies: flag.dependencies || [],
      linkedRouteIds: flag.linkedRouteIds || [],
      rolloutPercentage: flag.rolloutPercentage ?? 100,
      developmentVersion: flag.developmentVersion ?? null,
      featureOwner: flag.featureOwner ?? null,
      testStatus: flag.testStatus || "PASSED",
      approvalStatus: flag.approvalStatus || "APPROVED",
      testingNotes: flag.testingNotes ?? null,
      expiresAt: flag.expiresAt ? new Date(flag.expiresAt) : null,
      isProtectedCritical: Boolean(flag.isProtectedCritical),
      lastModifiedById: flag.lastModifiedById ?? null,
      lastModifiedByEmail: flag.lastModifiedByEmail ?? null,
    };

    const row = await (prisma as any).featureFlagEntry.upsert({
      where: { flagKey: flag.flagKey },
      create: { flagKey: flag.flagKey, ...data },
      update: data,
    });
    return mapDbFlagToRecord(row);
  }

  async deleteFeatureFlag(flagKey: string): Promise<boolean> {
    const res = await (prisma as any).featureFlagEntry.deleteMany({
      where: { flagKey },
    });
    return res.count > 0;
  }

  async upsertWhitelist(entry: TenantWhitelistRecord): Promise<TenantWhitelistRecord> {
    const data: any = {
      targetType: entry.targetType,
      targetKey: entry.targetKey,
      companyId: entry.companyId,
      companySlug: entry.companySlug ?? null,
      companyName: entry.companyName ?? null,
      isSuperAdminOwnedStore: Boolean(entry.isSuperAdminOwnedStore),
      allowedUserIds: entry.allowedUserIds || [],
      allowedRoles: entry.allowedRoles || [],
      allowedEnvironments: entry.allowedEnvironments || ["development", "staging", "production"],
      isActive: entry.isActive,
      startsAt: entry.startsAt ? new Date(entry.startsAt) : new Date(),
      expiresAt: entry.expiresAt ? new Date(entry.expiresAt) : null,
      testingReason: entry.testingReason ?? null,
      featureVersion: entry.featureVersion ?? null,
      approvalStatus: entry.approvalStatus || "APPROVED",
      grantedById: entry.grantedById ?? null,
      grantedByEmail: entry.grantedByEmail ?? null,
      revokedById: entry.revokedById ?? null,
      revokedAt: entry.revokedAt ? new Date(entry.revokedAt) : null,
      revokeReason: entry.revokeReason ?? null,
    };

    if (entry.id) {
      const updated = await (prisma as any).tenantAccessWhitelist.update({
        where: { id: entry.id },
        data,
      });
      return mapDbWhitelistToRecord(updated);
    }

    const existing = await (prisma as any).tenantAccessWhitelist.findFirst({
      where: {
        targetType: entry.targetType,
        targetKey: entry.targetKey,
        companyId: entry.companyId,
      },
    });

    if (existing) {
      const updated = await (prisma as any).tenantAccessWhitelist.update({
        where: { id: existing.id },
        data,
      });
      return mapDbWhitelistToRecord(updated);
    }

    const created = await (prisma as any).tenantAccessWhitelist.create({ data });
    return mapDbWhitelistToRecord(created);
  }

  async findWhitelistById(id: string): Promise<TenantWhitelistRecord | null> {
    const row = await (prisma as any).tenantAccessWhitelist.findUnique({ where: { id } });
    return row ? mapDbWhitelistToRecord(row) : null;
  }

  async listWhitelists(filters?: {
    targetType?: WhitelistTargetType;
    targetKey?: string;
    companyId?: string;
    activeOnly?: boolean;
  }): Promise<TenantWhitelistRecord[]> {
    const where: any = {};
    if (filters?.targetType) where.targetType = filters.targetType;
    if (filters?.targetKey) where.targetKey = filters.targetKey;
    if (filters?.companyId) where.companyId = filters.companyId;
    if (filters?.activeOnly) where.isActive = true;

    const rows = await (prisma as any).tenantAccessWhitelist.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 500,
    });
    return rows.map(mapDbWhitelistToRecord);
  }

  async updateConfig(patch: Partial<RouteAccessConfigRecord>): Promise<RouteAccessConfigRecord> {
    const current = await (prisma as any).routeAccessConfig.findUnique({
      where: { key: "default" },
    });
    const nextVersion = patch.policyVersion ?? (current?.policyVersion ?? 1) + 1;

    const data: any = {
      policyVersion: nextVersion,
      superAdminOwnedStoresPolicy:
        patch.superAdminOwnedStoresPolicy ??
        current?.superAdminOwnedStoresPolicy ??
        "EXPLICIT_OPT_IN",
      superAdminStoreIds:
        patch.superAdminStoreIds ?? current?.superAdminStoreIds ?? [],
      unmanagedRouteMode:
        patch.unmanagedRouteMode ?? current?.unmanagedRouteMode ?? "ALLOW_AND_LOG",
      failClosedForPrivileged:
        patch.failClosedForPrivileged ?? current?.failClosedForPrivileged ?? true,
      failOpenForPublic:
        patch.failOpenForPublic ?? current?.failOpenForPublic ?? true,
      emergencyFreezeMode:
        patch.emergencyFreezeMode ?? current?.emergencyFreezeMode ?? false,
      lastReconciledAt: patch.lastReconciledAt
        ? new Date(patch.lastReconciledAt)
        : current?.lastReconciledAt ?? null,
      lastReconciledSummary:
        patch.lastReconciledSummary !== undefined
          ? patch.lastReconciledSummary
          : current?.lastReconciledSummary ?? null,
      updatedById: patch.updatedById ?? current?.updatedById ?? null,
      updatedByEmail: patch.updatedByEmail ?? current?.updatedByEmail ?? null,
    };

    const row = await (prisma as any).routeAccessConfig.upsert({
      where: { key: "default" },
      create: { key: "default", ...data },
      update: data,
    });

    return {
      key: row.key,
      policyVersion: row.policyVersion,
      superAdminOwnedStoresPolicy: row.superAdminOwnedStoresPolicy,
      superAdminStoreIds: row.superAdminStoreIds || [],
      unmanagedRouteMode: row.unmanagedRouteMode,
      failClosedForPrivileged: row.failClosedForPrivileged,
      failOpenForPublic: row.failOpenForPublic,
      emergencyFreezeMode: row.emergencyFreezeMode,
      lastReconciledAt: toIso(row.lastReconciledAt),
      lastReconciledSummary: row.lastReconciledSummary as any,
      updatedById: row.updatedById,
      updatedByEmail: row.updatedByEmail,
      updatedAt: toIso(row.updatedAt),
    };
  }

  async appendAuditLog(entry: AuditLogRecord): Promise<AuditLogRecord> {
    const row = await (prisma as any).routeAccessAuditLog.create({
      data: {
        actorId: entry.actorId,
        actorEmail: entry.actorEmail,
        actorRole: entry.actorRole,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        targetPath: entry.targetPath ?? null,
        previousConfig: entry.previousConfig ?? undefined,
        newConfig: entry.newConfig ?? undefined,
        targetCompanyId: entry.targetCompanyId ?? null,
        targetUserId: entry.targetUserId ?? null,
        targetRole: entry.targetRole ?? null,
        reason: entry.reason ?? null,
        expiresAt: entry.expiresAt ? new Date(entry.expiresAt) : null,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
        correlationId: entry.correlationId ?? null,
        requestPath: entry.requestPath ?? null,
        checksum: entry.checksum,
        createdAt: new Date(entry.createdAt),
      },
    });
    return { ...entry, id: row.id };
  }

  async listAuditLogs(opts?: {
    targetId?: string;
    actorId?: string;
    action?: string;
    targetCompanyId?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ logs: AuditLogRecord[]; total: number }> {
    const where: any = {};
    if (opts?.targetId) where.targetId = opts.targetId;
    if (opts?.actorId) where.actorId = opts.actorId;
    if (opts?.action) where.action = opts.action;
    if (opts?.targetCompanyId) where.targetCompanyId = opts.targetCompanyId;

    const take = Math.min(200, Math.max(1, opts?.limit ?? 50));
    const skip = Math.max(0, opts?.offset ?? 0);

    const [rows, total] = await Promise.all([
      (prisma as any).routeAccessAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      (prisma as any).routeAccessAuditLog.count({ where }),
    ]);

    return {
      total,
      logs: rows.map((r: any) => ({
        id: r.id,
        actorId: r.actorId,
        actorEmail: r.actorEmail,
        actorRole: r.actorRole,
        action: r.action,
        targetType: r.targetType,
        targetId: r.targetId,
        targetPath: r.targetPath,
        previousConfig: r.previousConfig,
        newConfig: r.newConfig,
        targetCompanyId: r.targetCompanyId,
        targetUserId: r.targetUserId,
        targetRole: r.targetRole,
        reason: r.reason,
        expiresAt: toIso(r.expiresAt),
        ipAddress: r.ipAddress,
        userAgent: r.userAgent,
        correlationId: r.correlationId,
        requestPath: r.requestPath,
        checksum: r.checksum,
        createdAt: toIso(r.createdAt) || new Date().toISOString(),
      })),
    };
  }

  async createSnapshot(snapshot: PolicySnapshotRecord): Promise<PolicySnapshotRecord> {
    const row = await (prisma as any).routePolicySnapshot.create({
      data: {
        label: snapshot.label,
        reason: snapshot.reason ?? null,
        createdById: snapshot.createdById,
        createdByEmail: snapshot.createdByEmail,
        policyVersion: snapshot.policyVersion,
        routesCount: snapshot.routesCount,
        flagsCount: snapshot.flagsCount,
        whitelistsCount: snapshot.whitelistsCount,
        routesSnapshot: snapshot.routesSnapshot,
        flagsSnapshot: snapshot.flagsSnapshot,
        whitelistsSnapshot: snapshot.whitelistsSnapshot,
        configSnapshot: snapshot.configSnapshot,
      },
    });
    return { ...snapshot, id: row.id, createdAt: toIso(row.createdAt) || snapshot.createdAt };
  }

  async listSnapshots(limit = 25): Promise<PolicySnapshotRecord[]> {
    const rows = await (prisma as any).routePolicySnapshot.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map((r: any) => ({
      id: r.id,
      label: r.label,
      reason: r.reason,
      createdById: r.createdById,
      createdByEmail: r.createdByEmail,
      policyVersion: r.policyVersion,
      routesCount: r.routesCount,
      flagsCount: r.flagsCount,
      whitelistsCount: r.whitelistsCount,
      createdAt: toIso(r.createdAt) || new Date().toISOString(),
    }));
  }

  async getSnapshotById(id: string): Promise<PolicySnapshotRecord | null> {
    const r = await (prisma as any).routePolicySnapshot.findUnique({ where: { id } });
    if (!r) return null;
    return {
      id: r.id,
      label: r.label,
      reason: r.reason,
      createdById: r.createdById,
      createdByEmail: r.createdByEmail,
      policyVersion: r.policyVersion,
      routesCount: r.routesCount,
      flagsCount: r.flagsCount,
      whitelistsCount: r.whitelistsCount,
      routesSnapshot: r.routesSnapshot,
      flagsSnapshot: r.flagsSnapshot,
      whitelistsSnapshot: r.whitelistsSnapshot,
      configSnapshot: r.configSnapshot,
      createdAt: toIso(r.createdAt) || new Date().toISOString(),
    };
  }

  async restoreSnapshot(
    snapshotId: string,
    actor: { id: string; email: string }
  ): Promise<PolicySnapshotRecord> {
    const snap = await this.getSnapshotById(snapshotId);
    if (!snap) throw new Error("Snapshot not found");

    const routesArr = Array.isArray(snap.routesSnapshot) ? snap.routesSnapshot : [];
    const flagsArr = Array.isArray(snap.flagsSnapshot) ? snap.flagsSnapshot : [];
    const wlArr = Array.isArray(snap.whitelistsSnapshot) ? snap.whitelistsSnapshot : [];

    // Restore managed overrides
    await (prisma as any).routeRegistryEntry.deleteMany({});
    if (routesArr.length > 0) {
      await this.bulkUpsertRoutePolicies(routesArr);
    }

    await (prisma as any).featureFlagEntry.deleteMany({});
    for (const f of flagsArr) {
      await this.upsertFeatureFlag(f);
    }

    await (prisma as any).tenantAccessWhitelist.deleteMany({});
    for (const w of wlArr) {
      await this.upsertWhitelist({ ...w, id: undefined });
    }

    if (snap.configSnapshot) {
      await this.updateConfig({
        ...snap.configSnapshot,
        updatedById: actor.id,
        updatedByEmail: actor.email,
      });
    }

    await this.appendAuditLog(
      createChecksummedAuditRecord({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: "SUPER_ADMIN",
        action: "EMERGENCY_ROLLBACK_RESTORE",
        targetType: "SNAPSHOT",
        targetId: snapshotId,
        newConfig: { label: snap.label, policyVersion: snap.policyVersion },
        reason: `Restored policy snapshot: ${snap.label}`,
      })
    );

    return snap;
  }
}

/**
 * Deterministic in-memory repository for unit/integration tests and isolated simulations.
 */
export class InMemoryRouteAccessRepository implements RouteAccessRepository {
  public routes = new Map<string, RoutePolicyRecord>();
  public flags = new Map<string, FeatureFlagRecord>();
  public whitelists = new Map<string, TenantWhitelistRecord>();
  public config: RouteAccessConfigRecord;
  public audits: AuditLogRecord[] = [];
  public snapshots = new Map<string, PolicySnapshotRecord>();
  public simulateUnavailable = false;
  private idCounter = 1;

  constructor(opts?: {
    routes?: RoutePolicyRecord[];
    flags?: FeatureFlagRecord[];
    whitelists?: TenantWhitelistRecord[];
    config?: Partial<RouteAccessConfigRecord>;
  }) {
    const initialRoutes = opts?.routes ?? [];
    for (const r of initialRoutes) this.routes.set(r.routeId, { ...r });

    const initialFlags = opts?.flags ?? DEFAULT_FEATURE_FLAGS;
    for (const f of initialFlags) this.flags.set(f.flagKey, { ...f });

    const initialWhitelists = opts?.whitelists ?? [];
    for (const w of initialWhitelists) {
      const id = w.id || `wl_${this.idCounter++}`;
      this.whitelists.set(id, { ...w, id });
    }

    this.config = { ...DEFAULT_CONFIG, ...(opts?.config || {}) };
  }

  async getPolicyBundle(): Promise<RouteAccessBundle> {
    if (this.simulateUnavailable) {
      throw new InfrastructureUnavailableError("Simulated MongoDB outage");
    }
    return {
      routes: Array.from(this.routes.values()).map((r) => ({ ...r })),
      flags: Array.from(this.flags.values()).map((f) => ({ ...f })),
      whitelists: Array.from(this.whitelists.values())
        .filter((w) => w.isActive)
        .map((w) => ({ ...w })),
      config: { ...this.config },
      loadedAt: Date.now(),
    };
  }

  async upsertRoutePolicy(entry: RoutePolicyRecord): Promise<RoutePolicyRecord> {
    const stored = { ...entry, lastModifiedAt: new Date().toISOString() };
    this.routes.set(entry.routeId, stored);
    this.config.policyVersion += 1;
    return stored;
  }

  async bulkUpsertRoutePolicies(entries: RoutePolicyRecord[]): Promise<number> {
    for (const e of entries) {
      const stored = { ...e, lastModifiedAt: new Date().toISOString() };
      this.routes.set(e.routeId, stored);
    }
    this.config.policyVersion += 1;
    return entries.length;
  }

  async upsertFeatureFlag(flag: FeatureFlagRecord): Promise<FeatureFlagRecord> {
    const stored = { ...flag, updatedAt: new Date().toISOString() };
    this.flags.set(flag.flagKey, stored);
    this.config.policyVersion += 1;
    return stored;
  }

  async deleteFeatureFlag(flagKey: string): Promise<boolean> {
    const deleted = this.flags.delete(flagKey);
    if (deleted) {
      this.config.policyVersion += 1;
    }
    return deleted;
  }

  async upsertWhitelist(entry: TenantWhitelistRecord): Promise<TenantWhitelistRecord> {
    if (entry.id && this.whitelists.has(entry.id)) {
      const updated = { ...entry };
      this.whitelists.set(entry.id, updated);
      this.config.policyVersion += 1;
      return updated;
    }
    for (const [k, v] of this.whitelists.entries()) {
      if (
        v.targetType === entry.targetType &&
        v.targetKey === entry.targetKey &&
        v.companyId === entry.companyId
      ) {
        const updated = { ...entry, id: k };
        this.whitelists.set(k, updated);
        this.config.policyVersion += 1;
        return updated;
      }
    }
    const id = entry.id || `wl_${this.idCounter++}`;
    const created = { ...entry, id, grantedAt: entry.grantedAt || new Date().toISOString() };
    this.whitelists.set(id, created);
    this.config.policyVersion += 1;
    return created;
  }

  async findWhitelistById(id: string): Promise<TenantWhitelistRecord | null> {
    return this.whitelists.get(id) || null;
  }

  async listWhitelists(filters?: {
    targetType?: WhitelistTargetType;
    targetKey?: string;
    companyId?: string;
    activeOnly?: boolean;
  }): Promise<TenantWhitelistRecord[]> {
    return Array.from(this.whitelists.values()).filter((w) => {
      if (filters?.targetType && w.targetType !== filters.targetType) return false;
      if (filters?.targetKey && w.targetKey !== filters.targetKey) return false;
      if (filters?.companyId && w.companyId !== filters.companyId) return false;
      if (filters?.activeOnly && !w.isActive) return false;
      return true;
    });
  }

  async updateConfig(patch: Partial<RouteAccessConfigRecord>): Promise<RouteAccessConfigRecord> {
    this.config = {
      ...this.config,
      ...patch,
      policyVersion: patch.policyVersion ?? this.config.policyVersion + 1,
      updatedAt: new Date().toISOString(),
    };
    return { ...this.config };
  }

  async appendAuditLog(entry: AuditLogRecord): Promise<AuditLogRecord> {
    const saved = { ...entry, id: entry.id || `aud_${this.idCounter++}` };
    this.audits.unshift(saved);
    return saved;
  }

  async listAuditLogs(opts?: {
    targetId?: string;
    actorId?: string;
    action?: string;
    targetCompanyId?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ logs: AuditLogRecord[]; total: number }> {
    const filtered = this.audits.filter((a) => {
      if (opts?.targetId && a.targetId !== opts.targetId) return false;
      if (opts?.actorId && a.actorId !== opts.actorId) return false;
      if (opts?.action && a.action !== opts.action) return false;
      if (opts?.targetCompanyId && a.targetCompanyId !== opts.targetCompanyId) return false;
      return true;
    });
    const offset = opts?.offset ?? 0;
    const limit = opts?.limit ?? 50;
    return {
      total: filtered.length,
      logs: filtered.slice(offset, offset + limit),
    };
  }

  async createSnapshot(snapshot: PolicySnapshotRecord): Promise<PolicySnapshotRecord> {
    const id = snapshot.id || `snap_${this.idCounter++}`;
    const saved = { ...snapshot, id, createdAt: snapshot.createdAt || new Date().toISOString() };
    this.snapshots.set(id, saved);
    return saved;
  }

  async listSnapshots(limit = 25): Promise<PolicySnapshotRecord[]> {
    return Array.from(this.snapshots.values()).reverse().slice(0, limit);
  }

  async getSnapshotById(id: string): Promise<PolicySnapshotRecord | null> {
    return this.snapshots.get(id) || null;
  }

  async restoreSnapshot(
    snapshotId: string,
    actor: { id: string; email: string }
  ): Promise<PolicySnapshotRecord> {
    const snap = this.snapshots.get(snapshotId);
    if (!snap) throw new Error("Snapshot not found");

    this.routes.clear();
    for (const r of (snap.routesSnapshot || []) as RoutePolicyRecord[]) {
      this.routes.set(r.routeId, { ...r });
    }
    this.flags.clear();
    for (const f of (snap.flagsSnapshot || []) as FeatureFlagRecord[]) {
      this.flags.set(f.flagKey, { ...f });
    }
    this.whitelists.clear();
    for (const w of (snap.whitelistsSnapshot || []) as TenantWhitelistRecord[]) {
      const id = w.id || `wl_${this.idCounter++}`;
      this.whitelists.set(id, { ...w, id });
    }
    if (snap.configSnapshot) {
      this.config = { ...snap.configSnapshot, policyVersion: this.config.policyVersion + 1 };
    }

    await this.appendAuditLog(
      createChecksummedAuditRecord({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: "SUPER_ADMIN",
        action: "EMERGENCY_ROLLBACK_RESTORE",
        targetType: "SNAPSHOT",
        targetId: snapshotId,
        reason: `Restored snapshot: ${snap.label}`,
      })
    );

    return snap;
  }
}

let defaultRepoInstance: RouteAccessRepository | null = null;

export function getRouteAccessRepository(): RouteAccessRepository {
  if (!defaultRepoInstance) {
    defaultRepoInstance = new PrismaRouteAccessRepository();
  }
  return defaultRepoInstance;
}
