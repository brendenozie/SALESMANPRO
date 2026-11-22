"use client";

export type RouteStatus = "ACTIVE" | "DEVELOPMENT" | "TESTING" | "RESTRICTED" | "DISABLED";

export interface RouteItem {
  routeId: string;
  pathPattern: string;
  httpMethod: string;
  name: string;
  description?: string | null;
  routeType: string;
  routeClass: string;
  module: string;
  vertical: string;
  sourceFile: string;
  isDynamic: boolean;
  middlewareProtected: boolean;
  serverProtected: boolean;
  existingAuthMechanisms: string[];
  existingFeatureFlags: string[];
  discoveryState: string;
  isOrphaned: boolean;
  isManaged: boolean;
  isProtectedCritical: boolean;
  status: RouteStatus;
  accessScope: string;
  requiredRoles: string[];
  requiredPermissions: string[];
  requiresTenant: boolean;
  requiredPlanTier?: string | null;
  requiredSubscriptionGate?: string | null;
  allowedEnvironments: string[];
  linkedFeatureFlagKey?: string | null;
  dependencies: string[];
  rolloutPercentage?: number | null;
  developmentVersion?: string | null;
  featureOwner?: string | null;
  testStatus: string;
  approvalStatus: string;
  testingNotes?: string | null;
  expiresAt?: string | null;
  riskLevel: string;
  recommendedPolicy: string;
  lastModifiedByEmail?: string | null;
  lastModifiedAt?: string | null;
  whitelistCount?: number;
}

export interface FeatureFlagItem {
  flagKey: string;
  name: string;
  description?: string | null;
  module: string;
  vertical: string;
  status: RouteStatus;
  accessScope: string;
  allowedRoles: string[];
  requiredPermissions: string[];
  allowedEnvironments: string[];
  requiredPlanTier?: string | null;
  requiredSubscriptionGate?: string | null;
  dependencies: string[];
  linkedRouteIds: string[];
  rolloutPercentage?: number | null;
  developmentVersion?: string | null;
  featureOwner?: string | null;
  testStatus: string;
  approvalStatus: string;
  testingNotes?: string | null;
  expiresAt?: string | null;
  isProtectedCritical: boolean;
  lastModifiedByEmail?: string | null;
  updatedAt?: string | null;
}

export interface WhitelistItem {
  id: string;
  targetType: "ROUTE" | "FEATURE_FLAG" | "MODULE";
  targetKey: string;
  companyId: string;
  companySlug?: string | null;
  companyName?: string | null;
  isSuperAdminOwnedStore: boolean;
  allowedUserIds: string[];
  allowedRoles: string[];
  allowedEnvironments: string[];
  isActive: boolean;
  startsAt?: string | null;
  expiresAt?: string | null;
  testingReason?: string | null;
  featureVersion?: string | null;
  grantedByEmail?: string | null;
  grantedAt?: string | null;
  isCurrentlyAuthorized?: boolean;
  isExpired?: boolean;
}

export interface StoreOption {
  id: string;
  name: string;
  slug: string;
  domain?: string | null;
  category: string;
  ownerRole: string;
  ownerEmail?: string | null;
  isSuperAdminOwned: boolean;
  planName: string;
  subscriptionStatus: string;
  activeWhitelistsCount: number;
  staffUsers: Array<{
    userId: string;
    name: string;
    email: string;
    role: string;
    jobTitle?: string | null;
  }>;
}

export function statusBadgeClasses(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20";
    case "DEVELOPMENT":
      return "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20";
    case "TESTING":
      return "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-500/20";
    case "RESTRICTED":
      return "bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-500/20";
    case "DISABLED":
      return "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/20";
    default:
      return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700";
  }
}

export function riskBadgeClasses(risk: string): string {
  switch (risk) {
    case "CRITICAL":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30";
    case "HIGH":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30";
    case "MEDIUM":
      return "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20";
    default:
      return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700";
  }
}
