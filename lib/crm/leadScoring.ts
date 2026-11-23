/**
 * lib/crm/leadScoring.ts
 *
 * Transparent, explainable 0-100 Lead Scoring Engine for SalesmanPro CRM.
 * Never relies solely on email opens (which are unreliable due to privacy proxies).
 * Prioritizes verified contactability, business fit, replies, clicks, demo requests,
 * registrations, and onboarding intent.
 */

import { getScoreTier, normalizeLeadStage, ScoreTier } from "./constants";

export interface ScoreFactor {
  key: string;
  label: string;
  points: number;
  maxPoints: number;
  reason: string;
}

export interface LeadScoreResult {
  score: number;
  tier: ScoreTier;
  factors: ScoreFactor[];
  emailValid: boolean;
  emailValidationNote?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "yopmail.com",
  "10minutemail.com",
]);

export function validateEmailAddress(email?: string | null): {
  valid: boolean;
  note?: string;
} {
  if (!email || !email.trim()) {
    return { valid: false, note: "Missing email address" };
  }
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    return { valid: false, note: "Malformed email address" };
  }
  const domain = normalized.split("@")[1];
  if (!domain || !domain.includes(".")) {
    return { valid: false, note: "Invalid email domain" };
  }
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { valid: false, note: "Disposable email domain" };
  }
  return { valid: true };
}

export interface LeadScoringInput {
  name?: string | null;
  businessName?: string | null;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  businessType?: string | null;
  city?: string | null;
  location?: string | null;
  website?: string | null;
  source?: string | null;
  stage?: string | null;
  consentStatus?: string | null;
  doNotContact?: boolean | null;
  convertedAt?: Date | string | null;
  onboardingStatus?: string | null;
  // Activity & engagement signals
  clickCount?: number;
  replyCount?: number;
  demoRequested?: boolean;
  completedTasksCount?: number;
  inboundMessagesCount?: number;
}

export function calculateExplainableLeadScore(input: LeadScoringInput): LeadScoreResult {
  const factors: ScoreFactor[] = [];
  const emailCheck = validateEmailAddress(input.email);

  // If unsubscribed or DNC, cap score to 0 transparently
  if (input.doNotContact || input.consentStatus === "UNSUBSCRIBED" || input.stage === "do_not_contact") {
    factors.push({
      key: "suppressed",
      label: "Communication Suppressed",
      points: 0,
      maxPoints: 100,
      reason: "Lead is marked Do Not Contact or Unsubscribed.",
    });
    return {
      score: 0,
      tier: "LOW",
      factors,
      emailValid: emailCheck.valid,
      emailValidationNote: emailCheck.note,
    };
  }

  // 1. Valid Contactability (max 20 pts)
  let contactPts = 0;
  const contactReasons: string[] = [];
  if (emailCheck.valid) {
    contactPts += 12;
    contactReasons.push("valid email");
  }
  const digits = (input.phone || "").replace(/\D/g, "");
  if (digits.length >= 9) {
    contactPts += 8;
    contactReasons.push("valid phone");
  }
  factors.push({
    key: "contactability",
    label: "Verified Contact Details",
    points: contactPts,
    maxPoints: 20,
    reason: contactReasons.length > 0 ? `Has ${contactReasons.join(" & ")}` : "Missing valid email and phone",
  });

  // 2. Profile Completeness & Business Relevance (max 20 pts)
  let profilePts = 0;
  const profileParts: string[] = [];
  if ((input.businessName || input.name || "").trim().length >= 2) {
    profilePts += 5;
    profileParts.push("name");
  }
  if ((input.businessType || "").trim().length >= 2) {
    profilePts += 8;
    profileParts.push(`category (${input.businessType})`);
  }
  if ((input.city || input.location || "").trim().length >= 2) {
    profilePts += 4;
    profileParts.push("location");
  }
  if ((input.website || "").trim().length >= 4) {
    profilePts += 3;
    profileParts.push("website");
  }
  factors.push({
    key: "profile_completeness",
    label: "Business Profile Completeness",
    points: profilePts,
    maxPoints: 20,
    reason: profileParts.length > 0 ? `Populated: ${profileParts.join(", ")}` : "Minimal business details",
  });

  // 3. Lead Source Quality (max 10 pts)
  const src = (input.source || "MANUAL").toUpperCase();
  let sourcePts = 4;
  let sourceReason = `Source: ${src}`;
  if (["LANDING_PAGE", "WEBSITE_FORM", "REFERRAL", "DEMO_FORM"].includes(src)) {
    sourcePts = 10;
    sourceReason = `High-intent inbound source (${src})`;
  } else if (["WHATSAPP", "DIRECT_INQUIRY"].includes(src)) {
    sourcePts = 8;
    sourceReason = `Direct inquiry source (${src})`;
  } else if (["CSV_IMPORT", "BULK_IMPORT", "DISCOVERY"].includes(src)) {
    sourcePts = 4;
    sourceReason = `Imported prospect list (${src})`;
  }
  factors.push({
    key: "source_quality",
    label: "Lead Source Quality",
    points: sourcePts,
    maxPoints: 10,
    reason: sourceReason,
  });

  // 4. Verified Engagement Signals (Clicks, Replies, Inbound Messages — NOT opens!) (max 25 pts)
  const clicks = input.clickCount || 0;
  const replies = (input.replyCount || 0) + (input.inboundMessagesCount || 0);
  let engagementPts = 0;
  const engReasons: string[] = [];
  if (clicks > 0) {
    const pts = Math.min(10, clicks * 5);
    engagementPts += pts;
    engReasons.push(`${clicks} link click${clicks > 1 ? "s" : ""}`);
  }
  if (replies > 0) {
    const pts = Math.min(15, replies * 10);
    engagementPts += pts;
    engReasons.push(`${replies} repl${replies > 1 ? "ies" : "y"}`);
  }
  factors.push({
    key: "verified_engagement",
    label: "Verified Engagement (Clicks & Replies)",
    points: engagementPts,
    maxPoints: 25,
    reason: engReasons.length > 0 ? engReasons.join(", ") : "No verified clicks or replies yet",
  });

  // 5. Pipeline & High-Intent Signals (Demo, Registration, Onboarding, Conversion) (max 25 pts)
  const stage = normalizeLeadStage(input.stage);
  let intentPts = 0;
  let intentReason = `Current stage: ${stage}`;

  if (input.convertedAt || stage === "converted" || stage === "active_customer") {
    intentPts = 25;
    intentReason = "Converted / active customer";
  } else if (stage === "onboarding" || input.onboardingStatus === "IN_PROGRESS") {
    intentPts = 22;
    intentReason = "Active onboarding in progress";
  } else if (stage === "trial_registration") {
    intentPts = 20;
    intentReason = "Registered for trial / account";
  } else if (stage === "demo_requested" || input.demoRequested) {
    intentPts = 18;
    intentReason = "Requested product demonstration";
  } else if (stage === "interested") {
    intentPts = 14;
    intentReason = "Expressed active interest";
  } else if (stage === "qualified") {
    intentPts = 10;
    intentReason = "Qualified business fit";
  } else if (stage === "engaged") {
    intentPts = 6;
    intentReason = "Engaged prospect";
  } else if (stage === "contacted") {
    intentPts = 3;
    intentReason = "Initial outreach sent";
  }

  factors.push({
    key: "intent_stage",
    label: "Pipeline & Buying Intent",
    points: intentPts,
    maxPoints: 25,
    reason: intentReason,
  });

  const totalScore = Math.max(0, Math.min(100, factors.reduce((acc, f) => acc + f.points, 0)));

  return {
    score: totalScore,
    tier: getScoreTier(totalScore),
    factors,
    emailValid: emailCheck.valid,
    emailValidationNote: emailCheck.note,
  };
}
