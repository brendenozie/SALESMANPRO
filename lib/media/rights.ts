export type MediaLicenseType =
  | "OWNED"
  | "EXCLUSIVE"
  | "NON_EXCLUSIVE"
  | "CREATIVE_COMMONS"
  | "SYNDICATED"
  | "USER_SUBMITTED";

export type MediaTakedownStatus = "NONE" | "PENDING_REVIEW" | "TAKEDOWN_ACTIVE";

export interface MediaRightsMetadata {
  rightsHolder?: string;
  licenseType?: MediaLicenseType;
  territory?: string;
  startsAt?: string;
  expiresAt?: string;
  takedownStatus?: MediaTakedownStatus;
  takedownReason?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface RightsEvaluationResult {
  allowed: boolean;
  status: "ACTIVE" | "EXPIRED" | "NOT_YET_VALID" | "TAKEDOWN";
  reason?: string;
  rights: MediaRightsMetadata;
}

export function extractMediaRights(metadata: any): MediaRightsMetadata {
  if (!metadata || typeof metadata !== "object") return {};
  const raw = metadata.rights;
  if (!raw || typeof raw !== "object") return {};
  return {
    rightsHolder: typeof raw.rightsHolder === "string" ? raw.rightsHolder : undefined,
    licenseType: typeof raw.licenseType === "string" ? (raw.licenseType as MediaLicenseType) : undefined,
    territory: typeof raw.territory === "string" ? raw.territory : undefined,
    startsAt: typeof raw.startsAt === "string" ? raw.startsAt : undefined,
    expiresAt: typeof raw.expiresAt === "string" ? raw.expiresAt : undefined,
    takedownStatus: typeof raw.takedownStatus === "string" ? (raw.takedownStatus as MediaTakedownStatus) : "NONE",
    takedownReason: typeof raw.takedownReason === "string" ? raw.takedownReason : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : undefined,
  };
}

export function evaluateMediaRights(metadata: any, now: Date = new Date()): RightsEvaluationResult {
  const rights = extractMediaRights(metadata);

  if (rights.takedownStatus === "TAKEDOWN_ACTIVE") {
    return {
      allowed: false,
      status: "TAKEDOWN",
      reason: rights.takedownReason || "This media has been taken down due to a copyright or licensing restriction.",
      rights,
    };
  }

  if (rights.startsAt) {
    const start = new Date(rights.startsAt);
    if (!Number.isNaN(start.getTime()) && start > now) {
      return {
        allowed: false,
        status: "NOT_YET_VALID",
        reason: "Media distribution license is not yet active.",
        rights,
      };
    }
  }

  if (rights.expiresAt) {
    const expiry = new Date(rights.expiresAt);
    if (!Number.isNaN(expiry.getTime()) && expiry < now) {
      return {
        allowed: false,
        status: "EXPIRED",
        reason: "Media distribution license has expired.",
        rights,
      };
    }
  }

  return {
    allowed: true,
    status: "ACTIVE",
    rights,
  };
}
