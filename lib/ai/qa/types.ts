/**
 * lib/ai/qa/types.ts
 *
 * Types and interfaces for the SalesmanPro & Ghuba AI Quality Assurance Engine.
 */

export interface QACriterionBreakdown {
  score: number; // 0 to max weight
  maxScore: number;
  comments: string;
  passed: boolean;
}

export interface QAValidationCriteria {
  requestRelevance: QACriterionBreakdown;      // Weight 15
  factualAccuracy: QACriterionBreakdown;       // Weight 15
  creativeOriginality: QACriterionBreakdown;   // Weight 15
  visualPresentation: QACriterionBreakdown;    // Weight 15
  brandConsistency: QACriterionBreakdown;      // Weight 10
  completeness: QACriterionBreakdown;          // Weight 10
  technicalValidity: QACriterionBreakdown;     // Weight 10
  audienceConversion: QACriterionBreakdown;    // Weight 5
  platformCompatibility: QACriterionBreakdown; // Weight 5
}

export type CriticalFailureType =
  | "FALSE_SPECIFICATIONS"
  | "UNAUTHORIZED_BRAND_USAGE"
  | "BROKEN_MEDIA_FILE"
  | "MISSING_ESSENTIAL_DELIVERABLE"
  | "SECURITY_VIOLATION"
  | "INCORRECT_TENANT_DATA"
  | "INVALID_DESTINATION";

export interface QAEvaluationResult {
  evaluationId: string;
  deliverableId: string;
  deliverableType: "MARKETPLACE_LISTING" | "PROMOTIONAL_VIDEO" | "MARKETING_CAMPAIGN" | "PRODUCT_IMAGE" | "GENERAL_CREATIVE" | "BUSINESS_DOCUMENT";
  overallScore: number; // 0 to 100
  accepted: boolean;    // true if overallScore >= 85 AND hasCriticalFailure === false
  hasCriticalFailure: boolean;
  criticalFailures: Array<{
    type: CriticalFailureType;
    reason: string;
    field?: string;
  }>;
  criteria: QAValidationCriteria;
  improvementsRequired: string[];
  correctionAttempts: number;
  evaluatedAt: string;
  evaluatorModel: string;
}

export interface QAInputPayload {
  deliverableId?: string;
  deliverableType: "MARKETPLACE_LISTING" | "PROMOTIONAL_VIDEO" | "MARKETING_CAMPAIGN" | "PRODUCT_IMAGE" | "GENERAL_CREATIVE" | "BUSINESS_DOCUMENT";
  userRequest: string;
  generatedContent: Record<string, any>;
  verifiedFacts?: {
    companyId: string;
    companyName?: string;
    productName?: string;
    price?: number;
    currency?: string;
    stock?: number;
    category?: string;
    specifications?: Record<string, string>;
    brandColors?: string[];
    brandTone?: string;
  };
  destinationPlatform?: string;
  mediaAssets?: Array<{
    url: string;
    type: "IMAGE" | "VIDEO" | "AUDIO";
    duration?: number;
    width?: number;
    height?: number;
    mimeType?: string;
  }>;
}

