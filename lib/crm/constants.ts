/**
 * lib/crm/constants.ts
 *
 * Canonical constants, pipeline stages, lead views, vertical conversion
 * destinations, and multi-tenant scope helpers for SalesmanPro CRM.
 *
 * Architecture Rule:
 * - PLATFORM scope = SalesmanPro Platform Acquisition CRM (Super Admin & Sales Team),
 *   anchored on the Ghuba Company ID (`68aee69e4858810a3b44d848`) so Super Admin
 *   can manage platform prospects from Ghuba Admin or `/super-admin/leads`.
 * - STORE scope = Individual Store CRM (including Ghuba's own store leads vs.
 *   every tenant store's isolated customer/client/booking/applicant leads).
 */

export const GHUBA_PLATFORM_COMPANY_ID =
  process.env.GHUBA_PLATFORM_COMPANY_ID || "68aee69e4858810a3b44d848";

export const GHUBA_PLATFORM_SLUG = "ghuba";

export type CrmScope = "PLATFORM" | "STORE";

export type LeadStageKey =
  | "new"
  | "data_verified"
  | "ready_for_outreach"
  | "contacted"
  | "engaged"
  | "qualified"
  | "interested"
  | "demo_requested"
  | "trial_registration"
  | "onboarding"
  | "converted"
  | "active_customer"
  | "nurture"
  | "lost"
  | "do_not_contact";

export interface PipelineStageDefinition {
  key: LeadStageKey;
  label: string;
  order: number;
  group: "intake" | "outreach" | "qualification" | "conversion" | "closed";
  color: string;
  description: string;
  legacyAliases?: string[];
}

export const PIPELINE_STAGES: PipelineStageDefinition[] = [
  {
    key: "new",
    label: "New",
    order: 1,
    group: "intake",
    color: "slate",
    description: "Newly captured or imported lead awaiting verification.",
    legacyAliases: ["cold"],
  },
  {
    key: "data_verified",
    label: "Data Verified",
    order: 2,
    group: "intake",
    color: "sky",
    description: "Contact details validated and deduplicated.",
  },
  {
    key: "ready_for_outreach",
    label: "Ready for Outreach",
    order: 3,
    group: "outreach",
    color: "blue",
    description: "Segmented and cleared for campaign or direct outreach.",
  },
  {
    key: "contacted",
    label: "Contacted",
    order: 4,
    group: "outreach",
    color: "indigo",
    description: "Initial outreach message delivered.",
  },
  {
    key: "engaged",
    label: "Engaged",
    order: 5,
    group: "outreach",
    color: "violet",
    description: "Clicked links, replied, or interacted with outreach.",
    legacyAliases: ["warm"],
  },
  {
    key: "qualified",
    label: "Qualified",
    order: 6,
    group: "qualification",
    color: "purple",
    description: "Confirmed business fit and clear need.",
  },
  {
    key: "interested",
    label: "Interested",
    order: 7,
    group: "qualification",
    color: "amber",
    description: "Expressed active buying or adoption interest.",
    legacyAliases: ["hot"],
  },
  {
    key: "demo_requested",
    label: "Demo Requested",
    order: 8,
    group: "qualification",
    color: "orange",
    description: "Requested a walkthrough or product demonstration.",
  },
  {
    key: "trial_registration",
    label: "Trial / Registration",
    order: 9,
    group: "conversion",
    color: "cyan",
    description: "Created an account or initiated trial.",
  },
  {
    key: "onboarding",
    label: "Onboarding",
    order: 10,
    group: "conversion",
    color: "teal",
    description: "Setting up business, store, catalog, or payments.",
  },
  {
    key: "converted",
    label: "Converted",
    order: 11,
    group: "conversion",
    color: "emerald",
    description: "Converted into a linked account, store, or customer entity.",
    legacyAliases: ["paid"],
  },
  {
    key: "active_customer",
    label: "Active Customer",
    order: 12,
    group: "conversion",
    color: "green",
    description: "Actively operating or transacting on the platform.",
  },
  {
    key: "nurture",
    label: "Nurture",
    order: 13,
    group: "closed",
    color: "zinc",
    description: "Not ready today; parked for respectful future follow-up.",
  },
  {
    key: "lost",
    label: "Lost",
    order: 14,
    group: "closed",
    color: "rose",
    description: "Declined or disqualified.",
  },
  {
    key: "do_not_contact",
    label: "Do Not Contact",
    order: 15,
    group: "closed",
    color: "red",
    description: "Suppressed from all outbound outreach.",
  },
];

export const LEGACY_STAGE_MAP: Record<string, LeadStageKey> = {
  cold: "new",
  warm: "engaged",
  hot: "interested",
  paid: "converted",
};

export function normalizeLeadStage(stage?: string | null): LeadStageKey {
  if (!stage) return "new";
  const lower = stage.trim().toLowerCase();
  if (LEGACY_STAGE_MAP[lower]) return LEGACY_STAGE_MAP[lower];
  const valid = PIPELINE_STAGES.find((s) => s.key === lower);
  return valid ? valid.key : "new";
}

export function getStageQueryValues(stage: string): string[] {
  const normalized = normalizeLeadStage(stage);
  const def = PIPELINE_STAGES.find((s) => s.key === normalized);
  return def?.legacyAliases ? [normalized, ...def.legacyAliases] : [normalized];
}

export type LeadViewKey =
  | "all"
  | "new"
  | "uncontacted"
  | "contacted"
  | "engaged"
  | "qualified"
  | "interested"
  | "demo_requested"
  | "trial"
  | "follow_up_due"
  | "conversion_pending"
  | "converted"
  | "lost"
  | "unsubscribed"
  | "do_not_contact"
  | "invalid_contact"
  | "archived";

export const LEAD_VIEWS: Array<{ key: LeadViewKey; label: string }> = [
  { key: "all", label: "All Leads" },
  { key: "new", label: "New Leads" },
  { key: "uncontacted", label: "Uncontacted" },
  { key: "contacted", label: "Contacted" },
  { key: "engaged", label: "Engaged" },
  { key: "qualified", label: "Qualified" },
  { key: "interested", label: "Interested" },
  { key: "demo_requested", label: "Demo Requested" },
  { key: "trial", label: "Trial" },
  { key: "follow_up_due", label: "Follow-Up Due" },
  { key: "conversion_pending", label: "Conversion Pending" },
  { key: "converted", label: "Converted" },
  { key: "lost", label: "Lost" },
  { key: "unsubscribed", label: "Unsubscribed" },
  { key: "do_not_contact", label: "Do Not Contact" },
  { key: "invalid_contact", label: "Invalid Contact" },
  { key: "archived", label: "Archived" },
];

export type ScoreTier = "LOW" | "DEVELOPING" | "ENGAGED" | "QUALIFIED" | "HIGH_INTENT";

export function getScoreTier(score: number): ScoreTier {
  if (score >= 80) return "HIGH_INTENT";
  if (score >= 60) return "QUALIFIED";
  if (score >= 40) return "ENGAGED";
  if (score >= 20) return "DEVELOPING";
  return "LOW";
}

export const SCORE_TIER_LABELS: Record<ScoreTier, string> = {
  LOW: "Low Priority",
  DEVELOPING: "Developing",
  ENGAGED: "Engaged",
  QUALIFIED: "Qualified",
  HIGH_INTENT: "High Intent",
};

/**
 * Platform Acquisition Conversion Destinations (Super Admin CRM)
 */
export interface ConversionDestinationOption {
  key: string;
  label: string;
  description: string;
  createsUser: boolean;
  createsCompany: boolean;
  defaultRole: string;
  onboardingFlow: string;
}

export const PLATFORM_CONVERSION_DESTINATIONS: ConversionDestinationOption[] = [
  {
    key: "PLATFORM_STORE_OWNER",
    label: "Store Owner (User + Company + Store)",
    description: "Create or link a SalesmanPro user account, provision their company/store, and launch store onboarding.",
    createsUser: true,
    createsCompany: true,
    defaultRole: "ADMIN",
    onboardingFlow: "STORE_SETUP",
  },
  {
    key: "PLATFORM_USER",
    label: "Registered SalesmanPro User",
    description: "Create or link a registered SalesmanPro user account ready for guided self-onboarding.",
    createsUser: true,
    createsCompany: false,
    defaultRole: "ADMIN",
    onboardingFlow: "ACCOUNT_ACTIVATION",
  },
  {
    key: "PLATFORM_SCHOOL_ADMIN",
    label: "School Administrator (User + School Workspace)",
    description: "Provision a school management workspace with student, parent, and fee modules.",
    createsUser: true,
    createsCompany: true,
    defaultRole: "ADMIN",
    onboardingFlow: "SCHOOL_SETUP",
  },
  {
    key: "PLATFORM_SERVICE_PROVIDER",
    label: "Service Provider Administrator",
    description: "Provision a service business workspace with bookings, staff scheduling, and job cards.",
    createsUser: true,
    createsCompany: true,
    defaultRole: "ADMIN",
    onboardingFlow: "SERVICE_SETUP",
  },
  {
    key: "PLATFORM_ENTERPRISE",
    label: "Enterprise / Multi-Branch Account",
    description: "Provision an enterprise company workspace with dedicated onboarding assistance.",
    createsUser: true,
    createsCompany: true,
    defaultRole: "ADMIN",
    onboardingFlow: "ENTERPRISE_ONBOARDING",
  },
  {
    key: "PLATFORM_EXISTING_USER",
    label: "Link Existing User for Onboarding",
    description: "Associate this lead with an existing SalesmanPro account without creating a duplicate user.",
    createsUser: false,
    createsCompany: false,
    defaultRole: "ADMIN",
    onboardingFlow: "EXISTING_USER_ACTIVATION",
  },
];

/**
 * Vertical-Aware Store Conversion Destinations (Store-Level CRM)
 */
export interface StoreConversionDestination {
  key: string;
  label: string;
  entityType: "CONSUMER" | "BOOKING_CLIENT" | "STUDENT_APPLICANT" | "PATIENT_INQUIRY" | "PROPERTY_INQUIRY" | "PROJECT_CLIENT";
  description: string;
  privacyNotice?: string;
}

export function getStoreConversionDestinations(
  storeCategory?: string | null,
  storeSiteType?: string | null
): StoreConversionDestination[] {
  const combined = `${storeCategory || ""} ${storeSiteType || ""}`.toLowerCase();

  if (combined.includes("school") || combined.includes("education") || combined.includes("course") || combined.includes("training")) {
    return [
      {
        key: "STORE_STUDENT_APPLICANT",
        label: "Parent / Student Applicant",
        entityType: "STUDENT_APPLICANT",
        description: "Convert into a linked student/parent profile and admissions inquiry record.",
      },
      {
        key: "STORE_CUSTOMER",
        label: "Course Enrollee / Customer",
        entityType: "CONSUMER",
        description: "Convert into an active store customer profile for course enrollment and fee payments.",
      },
    ];
  }

  if (combined.includes("clinic") || combined.includes("health") || combined.includes("doctor") || combined.includes("medical")) {
    return [
      {
        key: "STORE_PATIENT_INQUIRY",
        label: "Patient Inquiry (Privacy-Controlled)",
        entityType: "PATIENT_INQUIRY",
        description: "Convert into a clinic patient inquiry profile without storing sensitive clinical notes in marketing fields.",
        privacyNotice: "Clinical details must remain inside the authorized clinic patient module.",
      },
    ];
  }

  if (combined.includes("real estate") || combined.includes("property")) {
    return [
      {
        key: "STORE_PROPERTY_INQUIRY",
        label: "Property Buyer / Tenant Inquiry",
        entityType: "PROPERTY_INQUIRY",
        description: "Convert into a linked property buyer or tenant client profile.",
      },
      {
        key: "STORE_CUSTOMER",
        label: "Property Client Account",
        entityType: "CONSUMER",
        description: "Create a linked client portal profile.",
      },
    ];
  }

  if (
    combined.includes("salon") ||
    combined.includes("barber") ||
    combined.includes("service") ||
    combined.includes("booking") ||
    combined.includes("cleaning") ||
    combined.includes("fitness") ||
    combined.includes("wellness") ||
    combined.includes("automotive")
  ) {
    return [
      {
        key: "STORE_BOOKING_CLIENT",
        label: "Service Client / Booking Ready",
        entityType: "BOOKING_CLIENT",
        description: "Convert into a service client profile ready for appointment booking or job card creation.",
      },
      {
        key: "STORE_CUSTOMER",
        label: "Store Customer",
        entityType: "CONSUMER",
        description: "Convert into a standard store customer profile.",
      },
    ];
  }

  if (combined.includes("consult") || combined.includes("coach") || combined.includes("finance") || combined.includes("legal")) {
    return [
      {
        key: "STORE_PROJECT_CLIENT",
        label: "Client / Engagement",
        entityType: "PROJECT_CLIENT",
        description: "Convert into a consulting client profile for project or session tracking.",
      },
      {
        key: "STORE_CUSTOMER",
        label: "Store Customer",
        entityType: "CONSUMER",
        description: "Convert into a standard customer profile.",
      },
    ];
  }

  if (combined.includes("restaurant") || combined.includes("food")) {
    return [
      {
        key: "STORE_CUSTOMER",
        label: "Restaurant Guest / Customer",
        entityType: "CONSUMER",
        description: "Convert into a restaurant guest profile for orders, reservations, and loyalty.",
      },
    ];
  }

  // Default: Retail / Ecommerce / Wholesale / Logistics / General
  return [
    {
      key: "STORE_CUSTOMER",
      label: "Store Customer",
      entityType: "CONSUMER",
      description: "Convert into a linked store customer profile for orders, invoicing, and POS.",
    },
    {
      key: "STORE_BOOKING_CLIENT",
      label: "Service / Consultation Client",
      entityType: "BOOKING_CLIENT",
      description: "Convert into a client profile for scheduled appointments or service orders.",
    },
  ];
}

export function isSuperAdminRole(role?: string | null): boolean {
  return String(role || "").toUpperCase() === "SUPER_ADMIN";
}

/**
 * Resolves authoritative CRM scope for a request.
 * Only SUPER_ADMIN can ever access PLATFORM scope.
 * Store admins are strictly locked to STORE scope within their own companyId.
 */
export function resolveAuthorizedCrmScope(params: {
  requestedScope?: string | null;
  userRole?: string | null;
  companyId: string;
}): { scope: CrmScope; effectiveCompanyId: string; forbidden?: boolean } {
  const isSuperAdmin = isSuperAdminRole(params.userRole);
  const reqScope = String(params.requestedScope || "").toUpperCase();

  if (reqScope === "PLATFORM") {
    if (!isSuperAdmin) {
      return { scope: "STORE", effectiveCompanyId: params.companyId, forbidden: true };
    }
    return { scope: "PLATFORM", effectiveCompanyId: GHUBA_PLATFORM_COMPANY_ID };
  }

  if (reqScope === "STORE") {
    return { scope: "STORE", effectiveCompanyId: params.companyId };
  }

  // Default: if Super Admin is viewing Ghuba company, default to PLATFORM acquisition CRM
  if (isSuperAdmin && params.companyId === GHUBA_PLATFORM_COMPANY_ID) {
    return { scope: "PLATFORM", effectiveCompanyId: GHUBA_PLATFORM_COMPANY_ID };
  }

  return { scope: "STORE", effectiveCompanyId: params.companyId };
}
