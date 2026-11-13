/**
 * lib/services/verticalProfiles.ts
 *
 * Shared Vertical Profile Registry for SalesmanPro's unified Service Operations Workspace.
 * Configures booking modes, job-card stage subsets, terminology, and structured intake fields
 * per ServiceVerticalCategory without duplicating dashboards or workflows.
 */

export type BookingOperatingMode =
  | "TIME_SLOT"
  | "DROP_OFF_INTAKE"
  | "SITE_DISPATCH"
  | "QUOTE_REQUEST"
  | "QUEUE_WALK_IN";

export interface VerticalProfile {
  vertical: string;
  label: string;
  jobLabelSingular: string;
  jobLabelPlural: string;
  defaultBookingMode: BookingOperatingMode;
  requiresJobCard: boolean;
  supportsWalkInQueue: boolean;
  supportsResources: boolean;
  allowedJobStages: string[];
  intakeFields: { key: string; label: string; placeholder: string }[];
}

const DEFAULT_PROFILE: VerticalProfile = {
  vertical: "GENERAL_SERVICE",
  label: "General Service",
  jobLabelSingular: "Work Order",
  jobLabelPlural: "Work Orders",
  defaultBookingMode: "TIME_SLOT",
  requiresJobCard: true,
  supportsWalkInQueue: false,
  supportsResources: false,
  allowedJobStages: [
    "INTAKE",
    "DIAGNOSING",
    "ESTIMATED",
    "AWAITING_APPROVAL",
    "IN_REPAIR",
    "QUALITY_CONTROL",
    "READY_FOR_COLLECTION",
    "COMPLETED",
    "CANCELLED",
  ],
  intakeFields: [
    { key: "notes", label: "Service Notes", placeholder: "Describe requirements or special instructions" },
  ],
};

export const VERTICAL_PROFILES: Record<string, VerticalProfile> = {
  BARBERSHOP: {
    vertical: "BARBERSHOP",
    label: "Barbershop & Grooming",
    jobLabelSingular: "Session Ticket",
    jobLabelPlural: "Session Tickets",
    defaultBookingMode: "TIME_SLOT",
    requiresJobCard: false,
    supportsWalkInQueue: true,
    supportsResources: true,
    allowedJobStages: ["INTAKE", "QUALITY_CONTROL", "COMPLETED", "CANCELLED"],
    intakeFields: [
      { key: "stylePreference", label: "Style / Cut Preference", placeholder: "e.g. Low fade, beard trim" },
    ],
  },
  SALON_BEAUTY: {
    vertical: "SALON_BEAUTY",
    label: "Salon & Beauty",
    jobLabelSingular: "Treatment Ticket",
    jobLabelPlural: "Treatment Tickets",
    defaultBookingMode: "TIME_SLOT",
    requiresJobCard: false,
    supportsWalkInQueue: true,
    supportsResources: true,
    allowedJobStages: ["INTAKE", "QUALITY_CONTROL", "COMPLETED", "CANCELLED"],
    intakeFields: [
      { key: "formulaNotes", label: "Color / Formula Notes", placeholder: "e.g. Developer vol, sensitivity notes" },
    ],
  },
  SPA_MASSAGE: {
    vertical: "SPA_MASSAGE",
    label: "Spa & Wellness",
    jobLabelSingular: "Session",
    jobLabelPlural: "Sessions",
    defaultBookingMode: "TIME_SLOT",
    requiresJobCard: false,
    supportsWalkInQueue: false,
    supportsResources: true,
    allowedJobStages: ["INTAKE", "COMPLETED", "CANCELLED"],
    intakeFields: [
      { key: "pressurePreference", label: "Pressure / Focus Area", placeholder: "e.g. Medium pressure, lower back" },
    ],
  },
  DRYCLEANING_LAUNDRY: {
    vertical: "DRYCLEANING_LAUNDRY",
    label: "Dry Cleaning & Laundry",
    jobLabelSingular: "Garment Ticket",
    jobLabelPlural: "Garment Tickets",
    defaultBookingMode: "DROP_OFF_INTAKE",
    requiresJobCard: true,
    supportsWalkInQueue: true,
    supportsResources: false,
    allowedJobStages: [
      "INTAKE",
      "WASHING",
      "DRYING",
      "PRESSING",
      "QUALITY_CONTROL",
      "READY_FOR_COLLECTION",
      "DISPATCHED",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
    ],
    intakeFields: [
      { key: "pieceCount", label: "Piece Count", placeholder: "e.g. 5 garments" },
      { key: "fabricAndStains", label: "Fabric & Pre-Existing Stains", placeholder: "e.g. Wool suit, coffee stain on collar" },
      { key: "careInstructions", label: "Care Instructions", placeholder: "e.g. Cold wash, hang dry, starch collar" },
    ],
  },
  AUTOMOTIVE_REPAIR: {
    vertical: "AUTOMOTIVE_REPAIR",
    label: "Automotive & Mechanic",
    jobLabelSingular: "Job Card",
    jobLabelPlural: "Job Cards",
    defaultBookingMode: "DROP_OFF_INTAKE",
    requiresJobCard: true,
    supportsWalkInQueue: false,
    supportsResources: true,
    allowedJobStages: [
      "INTAKE",
      "DIAGNOSING",
      "ESTIMATED",
      "AWAITING_APPROVAL",
      "IN_REPAIR",
      "TESTING",
      "QUALITY_CONTROL",
      "READY_FOR_COLLECTION",
      "COMPLETED",
      "CANCELLED",
    ],
    intakeFields: [
      { key: "vehiclePlate", label: "Registration / Plate", placeholder: "e.g. KDJ 123A" },
      { key: "vehicleModel", label: "Make & Model", placeholder: "e.g. Toyota Prado 2018" },
      { key: "mileage", label: "Odometer / Mileage", placeholder: "e.g. 84,500 km" },
      { key: "reportedIssue", label: "Reported Symptoms", placeholder: "e.g. Brake shudder at 80km/h" },
    ],
  },
  APPLIANCE_ELECTRONICS: {
    vertical: "APPLIANCE_ELECTRONICS",
    label: "Electronics & Appliance Repair",
    jobLabelSingular: "Repair Ticket",
    jobLabelPlural: "Repair Tickets",
    defaultBookingMode: "DROP_OFF_INTAKE",
    requiresJobCard: true,
    supportsWalkInQueue: true,
    supportsResources: false,
    allowedJobStages: [
      "INTAKE",
      "DIAGNOSING",
      "ESTIMATED",
      "AWAITING_APPROVAL",
      "IN_REPAIR",
      "TESTING",
      "QUALITY_CONTROL",
      "READY_FOR_COLLECTION",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
    ],
    intakeFields: [
      { key: "deviceModel", label: "Device / Brand / Model", placeholder: "e.g. MacBook Pro M2 / Samsung Fridge" },
      { key: "serialOrImei", label: "Serial / IMEI", placeholder: "e.g. SN-C02..." },
      { key: "cosmeticCondition", label: "Pre-Intake Condition", placeholder: "e.g. Scratches on lid, powers on" },
    ],
  },
  CLEANING_MAINTENANCE: {
    vertical: "CLEANING_MAINTENANCE",
    label: "Cleaning & Property Maintenance",
    jobLabelSingular: "Work Order",
    jobLabelPlural: "Work Orders",
    defaultBookingMode: "SITE_DISPATCH",
    requiresJobCard: true,
    supportsWalkInQueue: false,
    supportsResources: false,
    allowedJobStages: [
      "INTAKE",
      "DISPATCHED",
      "CLEANING_IN_PROGRESS",
      "SUPERVISOR_REVIEW",
      "QUALITY_CONTROL",
      "COMPLETED",
      "CANCELLED",
    ],
    intakeFields: [
      { key: "siteAddress", label: "Site Address / Estate", placeholder: "e.g. Kilimani Apt 4B" },
      { key: "areaSize", label: "Rooms / SqFt", placeholder: "e.g. 3BR / 1,800 sqft" },
      { key: "accessNotes", label: "Gate / Access Instructions", placeholder: "e.g. Call security on arrival" },
    ],
  },
  PLUMBING_ELECTRICAL: {
    vertical: "PLUMBING_ELECTRICAL",
    label: "Plumbing & Electrical",
    jobLabelSingular: "Work Order",
    jobLabelPlural: "Work Orders",
    defaultBookingMode: "SITE_DISPATCH",
    requiresJobCard: true,
    supportsWalkInQueue: false,
    supportsResources: false,
    allowedJobStages: [
      "INTAKE",
      "DIAGNOSING",
      "ESTIMATED",
      "AWAITING_APPROVAL",
      "DISPATCHED",
      "IN_REPAIR",
      "TESTING",
      "SUPERVISOR_REVIEW",
      "COMPLETED",
      "CANCELLED",
    ],
    intakeFields: [
      { key: "siteAddress", label: "Site Address", placeholder: "e.g. Westlands Office Park" },
      { key: "urgency", label: "Urgency", placeholder: "e.g. Emergency leak / Scheduled install" },
    ],
  },
  CONSULTING_COACHING: {
    vertical: "CONSULTING_COACHING",
    label: "Consulting & Coaching",
    jobLabelSingular: "Engagement",
    jobLabelPlural: "Engagements",
    defaultBookingMode: "QUOTE_REQUEST",
    requiresJobCard: false,
    supportsWalkInQueue: false,
    supportsResources: false,
    allowedJobStages: [
      "INTAKE",
      "ESTIMATED",
      "AWAITING_APPROVAL",
      "SUPERVISOR_REVIEW",
      "COMPLETED",
      "CANCELLED",
    ],
    intakeFields: [
      { key: "scopeSummary", label: "Engagement Scope", placeholder: "e.g. Q4 Tax & Financial Audit" },
      { key: "meetingLink", label: "Meeting Mode / Link", placeholder: "e.g. Google Meet / In-Office" },
    ],
  },
  PHOTOGRAPHY_EVENTS: {
    vertical: "PHOTOGRAPHY_EVENTS",
    label: "Photography & Events",
    jobLabelSingular: "Production Brief",
    jobLabelPlural: "Production Briefs",
    defaultBookingMode: "QUOTE_REQUEST",
    requiresJobCard: true,
    supportsWalkInQueue: false,
    supportsResources: true,
    allowedJobStages: [
      "INTAKE",
      "ESTIMATED",
      "AWAITING_APPROVAL",
      "DISPATCHED",
      "QUALITY_CONTROL",
      "READY_FOR_COLLECTION",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
    ],
    intakeFields: [
      { key: "eventVenue", label: "Event Venue / Location", placeholder: "e.g. Windsor Golf Hotel" },
      { key: "eventDate", label: "Event Date & Call Time", placeholder: "e.g. 2026-12-10 08:00" },
      { key: "deliverables", label: "Deliverables & Editing Notes", placeholder: "e.g. 300 edited photos + 4K highlight reel" },
    ],
  },
  GENERAL_SERVICE: DEFAULT_PROFILE,
};

export function getVerticalProfile(vertical?: string | null): VerticalProfile {
  if (!vertical) return DEFAULT_PROFILE;
  return VERTICAL_PROFILES[vertical.toUpperCase()] || DEFAULT_PROFILE;
}

export function isAllowedJobStage(vertical: string | null | undefined, stage: string): boolean {
  const profile = getVerticalProfile(vertical);
  return profile.allowedJobStages.includes(stage);
}

export function isValidJobStageTransition(
  vertical: string | null | undefined,
  fromStage: string,
  toStage: string
): boolean {
  if (!isAllowedJobStage(vertical, toStage)) return false;
  if (fromStage === toStage) return true;
  // Terminal states cannot transition except reopening to INTAKE if explicitly needed
  if (fromStage === "CANCELLED" || fromStage === "COMPLETED") {
    return false;
  }
  return true;
}
