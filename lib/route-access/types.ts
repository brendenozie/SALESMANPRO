/**
 * lib/route-access/types.ts
 *
 * Canonical TypeScript contracts for the SalesmanPro Centralized Route, Path,
 * Feature Flag & Tenant Access Management System.
 */

export type RouteAvailabilityStatus =
  | "ACTIVE"
  | "DEVELOPMENT"
  | "TESTING"
  | "RESTRICTED"
  | "DISABLED";

export type RouteAccessScope =
  | "PUBLIC"
  | "AUTHENTICATED"
  | "AUTHORIZED_ROLES"
  | "SUPER_ADMIN_ONLY"
  | "ADMIN_ONLY"
  | "SELECTED_TENANTS"
  | "SELECTED_STORES"
  | "SELECTED_USERS"
  | "SELECTED_ENVIRONMENTS"
  | "SELECTED_PLANS"
  | "FEATURE_GROUP";

export type RouteClassification =
  | "PUBLIC"
  | "AUTHENTICATED_USER"
  | "STORE_TENANT"
  | "ADMIN"
  | "SUPER_ADMIN"
  | "API"
  | "INTERNAL_SYSTEM"
  | "DEVELOPMENT_TESTING"
  | "MOBILE_DESKTOP"
  | "AUTH_INFRASTRUCTURE";

export type RouteEntryType = "PAGE" | "API" | "SERVER_ACTION" | "INTERNAL";

export type RouteRiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type RouteApprovalStatus =
  | "APPROVED"
  | "PENDING_REVIEW"
  | "IN_TESTING"
  | "DEPRECATED"
  | "REJECTED";

export type RouteTestStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "PASSED"
  | "FAILED"
  | "BLOCKED";

export type WhitelistTargetType = "ROUTE" | "FEATURE_FLAG" | "MODULE";

export type SuperAdminStorePolicy =
  | "EXPLICIT_OPT_IN"
  | "ALLOW_IN_NON_PROD"
  | "ALLOW_ALL_SUPER_ADMIN_STORES";

export type RuntimeEnvironment = "development" | "staging" | "production";

export type DiscoveryState =
  | "SYNCED"
  | "NEW_PENDING_REVIEW"
  | "ORPHANED"
  | "PATTERN_CHANGED"
  | "AUTH_CHANGED"
  | "STALE";

export interface RoutePolicyRecord {
  id?: string;
  routeId: string;
  pathPattern: string;
  httpMethod: string; // ALL, GET, POST, PUT, PATCH, DELETE, ACTION
  name: string;
  description?: string | null;
  routeType: RouteEntryType;
  routeClass: RouteClassification;
  module: string;
  vertical: string;
  sourceFile: string;

  // Discovery metadata
  isDynamic: boolean;
  dynamicSegments: string[];
  middlewareProtected: boolean;
  serverProtected: boolean;
  existingAuthMechanisms: string[];
  existingFeatureFlags: string[];
  authSignatureHash?: string | null;
  discoveryState: DiscoveryState;
  isOrphaned: boolean;
  isManaged: boolean;
  isProtectedCritical: boolean;

  // Global availability & access policy
  status: RouteAvailabilityStatus;
  accessScope: RouteAccessScope;
  requiredRoles: string[];
  requiredPermissions: string[];
  requiresTenant: boolean;
  requiredPlanTier?: string | null;
  requiredSubscriptionGate?: string | null;
  allowedEnvironments: RuntimeEnvironment[];
  featureGroup?: string | null;
  linkedFeatureFlagKey?: string | null;
  dependencies: string[];

  // Development & phased rollout metadata
  rolloutPercentage?: number | null;
  developmentVersion?: string | null;
  featureOwner?: string | null;
  testStatus: RouteTestStatus;
  approvalStatus: RouteApprovalStatus;
  testingNotes?: string | null;
  expiresAt?: string | null; // ISO string

  // Audit & classification metadata
  riskLevel: RouteRiskLevel;
  recommendedPolicy: string;
  tags: string[];
  lastModifiedById?: string | null;
  lastModifiedByEmail?: string | null;
  lastModifiedAt?: string | null;
  lastAuditedAt?: string | null;
}

export interface FeatureFlagRecord {
  id?: string;
  flagKey: string;
  name: string;
  description?: string | null;
  module: string;
  vertical: string;
  status: RouteAvailabilityStatus;
  accessScope: RouteAccessScope;
  allowedRoles: string[];
  requiredPermissions: string[];
  allowedEnvironments: RuntimeEnvironment[];
  requiredPlanTier?: string | null;
  requiredSubscriptionGate?: string | null;
  dependencies: string[];
  linkedRouteIds: string[];
  rolloutPercentage?: number | null;
  developmentVersion?: string | null;
  featureOwner?: string | null;
  testStatus: RouteTestStatus;
  approvalStatus: RouteApprovalStatus;
  testingNotes?: string | null;
  expiresAt?: string | null;
  isProtectedCritical: boolean;
  lastModifiedById?: string | null;
  lastModifiedByEmail?: string | null;
  updatedAt?: string | null;
}

export interface TenantWhitelistRecord {
  id?: string;
  targetType: WhitelistTargetType;
  targetKey: string; // routeId, flagKey, or module key
  companyId: string;
  companySlug?: string | null;
  companyName?: string | null;
  isSuperAdminOwnedStore: boolean;
  allowedUserIds: string[];
  allowedRoles: string[];
  allowedEnvironments: RuntimeEnvironment[];
  isActive: boolean;
  startsAt?: string | null;
  expiresAt?: string | null;
  testingReason?: string | null;
  featureVersion?: string | null;
  approvalStatus: RouteApprovalStatus;
  grantedById?: string | null;
  grantedByEmail?: string | null;
  grantedAt?: string | null;
  revokedById?: string | null;
  revokedAt?: string | null;
  revokeReason?: string | null;
}

export interface RouteAccessConfigRecord {
  key: string;
  policyVersion: number;
  superAdminOwnedStoresPolicy: SuperAdminStorePolicy;
  superAdminStoreIds: string[];
  unmanagedRouteMode: "ALLOW_AND_LOG" | "RESTRICT_NON_PUBLIC";
  failClosedForPrivileged: boolean;
  failOpenForPublic: boolean;
  emergencyFreezeMode: boolean;
  lastReconciledAt?: string | null;
  lastReconciledSummary?: Record<string, any> | null;
  updatedById?: string | null;
  updatedByEmail?: string | null;
  updatedAt?: string | null;
}

export interface AuditLogRecord {
  id?: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: "ROUTE" | "FEATURE_FLAG" | "WHITELIST" | "CONFIG" | "SNAPSHOT" | "RECONCILE";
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
  checksum: string;
  createdAt: string;
}

export interface PolicySnapshotRecord {
  id?: string;
  label: string;
  reason?: string | null;
  createdById: string;
  createdByEmail: string;
  policyVersion: number;
  routesCount: number;
  flagsCount: number;
  whitelistsCount: number;
  routesSnapshot?: any;
  flagsSnapshot?: any;
  whitelistsSnapshot?: any;
  configSnapshot?: any;
  createdAt: string;
}

export type DenialReasonCode =
  | "OK"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "FEATURE_UNAVAILABLE"
  | "ROUTE_DISABLED"
  | "DEVELOPMENT_ACCESS_DENIED"
  | "TENANT_NOT_ELIGIBLE"
  | "TENANT_SPOOFING_DETECTED"
  | "DEPENDENCY_UNAVAILABLE"
  | "SUBSCRIPTION_REQUIRED"
  | "ENVIRONMENT_RESTRICTED"
  | "ACCESS_EXPIRED"
  | "POLICY_UNAVAILABLE";

export interface EvaluationUserContext {
  id?: string | null;
  email?: string | null;
  role?: string | null;
  companyId?: string | null;
  emailVerified?: boolean | null;
  isActive?: boolean | null;
  hasTenantAccess?: boolean | null;
  permissions?: string[];
}

export interface EvaluationContext {
  pathname: string;
  httpMethod?: string;
  routeId?: string;
  requiredFeatureFlag?: string;
  environment?: RuntimeEnvironment;
  user?: EvaluationUserContext | null;
  /** Server-verified company ID resolved from DB / tenantScope / company-fetcher */
  authoritativeCompanyId?: string | null;
  authoritativeCompanySlug?: string | null;
  /** Optional owner userId of the resolved company */
  companyOwnerId?: string | null;
  /** Client-supplied companyId to detect spoofing attempts */
  unverifiedCompanyId?: string | null;
  /** Hostname from trusted proxy headers */
  host?: string | null;
  hostKind?: string | null;
  requestId?: string;
  /** Optional pre-resolved subscription state for deterministic tests or hot paths */
  subscriptionOverride?: {
    planName: string;
    tierWeight: number;
    isActive: boolean;
    limits?: Record<string, any>;
  };
  /** Bypass cache for simulator dry-runs */
  skipCache?: boolean;
  now?: Date;
}

export interface EvaluationStepTrace {
  step: number;
  name: string;
  outcome: "PASS" | "FAIL" | "SKIP";
  detail: string;
}

export interface EvaluationDecision {
  allowed: boolean;
  httpStatus: 200 | 401 | 403 | 503;
  code: DenialReasonCode;
  /** Safe user-facing message that never leaks internal policy rules */
  publicMessage: string;
  /** Internal diagnostic reason for server logs and Super Admin simulator only */
  internalReason: string;
  routeId?: string;
  matchedPattern?: string;
  status?: RouteAvailabilityStatus;
  accessScope?: RouteAccessScope;
  environment: RuntimeEnvironment;
  isCriticalProtected: boolean;
  isUnmanagedFallback: boolean;
  matchedWhitelistId?: string;
  cacheHit: boolean;
  latencyMs: number;
  trace: EvaluationStepTrace[];
}

export interface ReconciliationDiffItem {
  routeId: string;
  pathPattern: string;
  httpMethod: string;
  sourceFile: string;
  reason: string;
  details?: Record<string, any>;
}

export interface ReconciliationReport {
  scannedAt: string;
  codebaseCounts: {
    totalEntries: number;
    pages: number;
    apiHandlers: number;
    serverActions: number;
  };
  registryCounts: {
    totalManagedOrKnown: number;
    dbOverrides: number;
  };
  newRoutes: ReconciliationDiffItem[];
  removedRoutes: ReconciliationDiffItem[];
  unregisteredRoutes: ReconciliationDiffItem[];
  staleConfigs: ReconciliationDiffItem[];
  changedPatterns: ReconciliationDiffItem[];
  changedAuthImpl: ReconciliationDiffItem[];
  apisMissingPolicies: ReconciliationDiffItem[];
}

export interface RouteAccessBundle {
  routes: RoutePolicyRecord[];
  flags: FeatureFlagRecord[];
  whitelists: TenantWhitelistRecord[];
  config: RouteAccessConfigRecord;
  loadedAt: number;
}

export interface RouteAccessRepository {
  getPolicyBundle(): Promise<RouteAccessBundle>;
  upsertRoutePolicy(entry: RoutePolicyRecord): Promise<RoutePolicyRecord>;
  bulkUpsertRoutePolicies(entries: RoutePolicyRecord[]): Promise<number>;
  upsertFeatureFlag(flag: FeatureFlagRecord): Promise<FeatureFlagRecord>;
  deleteFeatureFlag(flagKey: string): Promise<boolean>;
  upsertWhitelist(entry: TenantWhitelistRecord): Promise<TenantWhitelistRecord>;
  findWhitelistById(id: string): Promise<TenantWhitelistRecord | null>;
  listWhitelists(filters?: {
    targetType?: WhitelistTargetType;
    targetKey?: string;
    companyId?: string;
    activeOnly?: boolean;
  }): Promise<TenantWhitelistRecord[]>;
  updateConfig(patch: Partial<RouteAccessConfigRecord>): Promise<RouteAccessConfigRecord>;
  appendAuditLog(entry: AuditLogRecord): Promise<AuditLogRecord>;
  listAuditLogs(opts?: {
    targetId?: string;
    actorId?: string;
    action?: string;
    targetCompanyId?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ logs: AuditLogRecord[]; total: number }>;
  createSnapshot(snapshot: PolicySnapshotRecord): Promise<PolicySnapshotRecord>;
  listSnapshots(limit?: number): Promise<PolicySnapshotRecord[]>;
  getSnapshotById(id: string): Promise<PolicySnapshotRecord | null>;
  restoreSnapshot(snapshotId: string, actor: { id: string; email: string }): Promise<PolicySnapshotRecord>;
}
