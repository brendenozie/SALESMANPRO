export type FeatureVerificationStatus =
  | "VERIFIED_FUNCTIONAL"
  | "FUNCTIONAL_WITH_LIMITATIONS"
  | "PARTIALLY_IMPLEMENTED"
  | "UI_ONLY"
  | "API_ONLY"
  | "NOT_IMPLEMENTED"
  | "BROKEN"
  | "BLOCKED"
  | "NOT_APPLICABLE";

export type ScoreBand =
  | "EXCELLENT"
  | "GOOD"
  | "NEEDS_IMPROVEMENT"
  | "WEAK"
  | "CRITICAL"
  | "NON_FUNCTIONAL";

export type AuditCategoryKey =
  | "setup_configuration"
  | "storefront_website"
  | "catalog_services"
  | "sales_orders_checkout"
  | "inventory_stock"
  | "customers_crm"
  | "payments_financials"
  | "vertical_functionality"
  | "staff_permissions_security"
  | "integrations_communication"
  | "ai_functionality"
  | "analytics_reporting"
  | "ux_accessibility_performance";

export interface CategoryScoreResult {
  key: AuditCategoryKey;
  code: string; // A..M
  label: string;
  weight: number; // percentage 0..100
  score: number | null; // null if NOT_APPLICABLE
  applicable: boolean;
  verifiedCount: number;
  totalApplicableFeatures: number;
  brokenCount: number;
  summary: string;
}

export interface FeatureAuditResult {
  id: string;
  category: AuditCategoryKey;
  featureName: string;
  description: string;
  status: FeatureVerificationStatus;
  score: number | null; // null if NOT_APPLICABLE
  expectedBehavior: string;
  actualBehavior: string;
  verificationMethod: string[];
  evidence: string;
  route?: string;
  apiEndpoint?: string;
  dbModel?: string;
  severity?: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  reproducibility?: string;
  recommendation?: string;
  lastVerified: string;
}

export interface StoreRecommendation {
  id: string;
  category:
    | "CRITICAL_FIX"
    | "SECURITY"
    | "FUNCTIONAL"
    | "UX"
    | "PERFORMANCE"
    | "DATA_INTEGRITY"
    | "FEATURE_ENHANCEMENT"
    | "BUSINESS_GROWTH";
  title: string;
  description: string;
  impact: "HIGH" | "MEDIUM" | "LOW";
  targetRoute?: string;
}

export interface StoreAuditComputation {
  companyId: string;
  slug: string;
  storeName: string;
  verticalKey: string;
  overallScore: number;
  scoreBand: ScoreBand;
  functionalCompletion: number;
  verificationCoverage: number;
  operationalReadiness: number;
  uxScore: number;
  securityScore: number;
  performanceScore: number;
  dataIntegrityScore: number;
  businessVerticalScore: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  categoryScores: CategoryScoreResult[];
  featureResults: FeatureAuditResult[];
  recommendations: StoreRecommendation[];
  summary: string;
  durationMs: number;
}

export const PRIORITY_AUDIT_SLUGS = [
  "service-provider",
  "blog-content",
  "restaurant-food-delivery",
  "event-ticketing",
  "real-estate",
  "healthcare-clinics",
  "automotive",
  "travel-tourism",
  "fitness-wellness",
  "booking",
  "portfolio-personal-branding",
  "security-services",
  "logistics",
  "property-management",
  "barbershop",
  "drycleaning",
  "automotive-2",
  "aurum-precious-metals-limitedl",
  "company-portfolio-light",
  "executive-coach",
  "public-speaking",
  "flourishhub",
  "flourishhub-2",
  "imevo-limited",
] as const;

export function getScoreBand(score: number): ScoreBand {
  if (score >= 95) return "EXCELLENT";
  if (score >= 85) return "GOOD";
  if (score >= 70) return "NEEDS_IMPROVEMENT";
  if (score >= 50) return "WEAK";
  if (score >= 30) return "CRITICAL";
  return "NON_FUNCTIONAL";
}
