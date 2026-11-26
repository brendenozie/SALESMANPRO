/**
 * tests/crm-lead-management.test.ts
 *
 * Comprehensive verification suite for the SalesmanPro CRM & Lead Management upgrade:
 * - Multi-tenant & PLATFORM vs STORE scope isolation
 * - Explainable lead scoring (non-open-based, DNC=0, email validation)
 * - Verified capability catalog & segment-aware acquisition personalization
 * - Campaign compliance checks
 * - Store vertical-specific conversion destinations
 * - AI Workforce CRM tool registration & Mascot CRM capability registration
 */

import assert from "assert";
import {
  GHUBA_PLATFORM_COMPANY_ID,
  getStoreConversionDestinations,
  normalizeLeadStage,
  resolveAuthorizedCrmScope,
} from "@/lib/crm/constants";
import { calculateExplainableLeadScore, validateEmailAddress } from "@/lib/crm/leadScoring";
import {
  extractSafeFirstName,
  personalizeAcquisitionMessage,
  SALESMANPRO_ACQUISITION_SEQUENCE,
} from "@/lib/crm/acquisitionTemplates";
import {
  BUSINESS_BENEFITS_MATRIX,
  INDUSTRY_OUTREACH_LIBRARY,
} from "@/lib/crm/industryMessagingLibrary";
import {
  getCapabilitiesForVertical,
  VERIFIED_CAPABILITY_CATALOG,
} from "@/lib/crm/capabilityCatalog";
import { LeadAiService } from "@/lib/crm/leadAiService";
import { WorkforceToolRegistry } from "@/lib/ai/workforce/toolRegistry";
import { MASCOT_CAPABILITY_REGISTRY } from "@/lib/ai/mascot/capabilityRegistry";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

console.log("\n=== SalesmanPro CRM & Lead Management Verification Suite ===\n");

test("Tenant & Scope Isolation: Store Admin is strictly blocked from PLATFORM scope", () => {
  const res = resolveAuthorizedCrmScope({
    requestedScope: "PLATFORM",
    userRole: "ADMIN",
    companyId: "store_abc_123",
  });
  assert.strictEqual(res.forbidden, true);
  assert.strictEqual(res.scope, "STORE");
  assert.strictEqual(res.effectiveCompanyId, "store_abc_123");
});

test("Tenant & Scope Isolation: Super Admin accesses PLATFORM scope on Ghuba Company ID", () => {
  const res = resolveAuthorizedCrmScope({
    requestedScope: "PLATFORM",
    userRole: "SUPER_ADMIN",
    companyId: "some_other_id",
  });
  assert.strictEqual(res.forbidden, undefined);
  assert.strictEqual(res.scope, "PLATFORM");
  assert.strictEqual(res.effectiveCompanyId, GHUBA_PLATFORM_COMPANY_ID);
});

test("Tenant & Scope Isolation: Super Admin can switch to Ghuba STORE scope independently", () => {
  const res = resolveAuthorizedCrmScope({
    requestedScope: "STORE",
    userRole: "SUPER_ADMIN",
    companyId: GHUBA_PLATFORM_COMPANY_ID,
  });
  assert.strictEqual(res.forbidden, undefined);
  assert.strictEqual(res.scope, "STORE");
  assert.strictEqual(res.effectiveCompanyId, GHUBA_PLATFORM_COMPANY_ID);
});

test("Legacy stage normalization maps cold/warm/hot/paid cleanly", () => {
  assert.strictEqual(normalizeLeadStage("cold"), "new");
  assert.strictEqual(normalizeLeadStage("warm"), "engaged");
  assert.strictEqual(normalizeLeadStage("hot"), "interested");
  assert.strictEqual(normalizeLeadStage("paid"), "converted");
  assert.strictEqual(normalizeLeadStage("demo_requested"), "demo_requested");
});

test("Email validation flags malformed emails like B408@islam", () => {
  assert.strictEqual(validateEmailAddress("B408@islam").valid, false);
  assert.strictEqual(validateEmailAddress("frankelijah58@gmail.com").valid, true);
  assert.strictEqual(validateEmailAddress("").valid, false);
});

test("Explainable Lead Scoring computes transparent breakdown and zeroes DNC leads", () => {
  const richLead = calculateExplainableLeadScore({
    name: "Jane Wanjiku",
    businessName: "Nairobi Fresh Mart",
    email: "jane@nairobifresh.co.ke",
    phone: "+254712345678",
    businessType: "Retail",
    city: "Nairobi",
    website: "https://nairobifresh.co.ke",
    source: "LANDING_PAGE",
    stage: "demo_requested",
    clickCount: 2,
    replyCount: 1,
  });
  assert.ok(richLead.score >= 80, `Expected HIGH_INTENT >=80, got ${richLead.score}`);
  assert.strictEqual(richLead.tier, "HIGH_INTENT");
  assert.ok(richLead.factors.length >= 4);

  const dncLead = calculateExplainableLeadScore({
    name: "Opted Out",
    email: "optout@example.com",
    doNotContact: true,
  });
  assert.strictEqual(dncLead.score, 0);
  assert.strictEqual(dncLead.tier, "LOW");
});

test("Acquisition Personalization cleans noisy names and adds visible unsubscribe link", () => {
  assert.strictEqual(extractSafeFirstName("Samwel smllantei@gmail.com"), "Samwel");
  assert.strictEqual(extractSafeFirstName("  Larry  king "), "Larry");
  assert.strictEqual(extractSafeFirstName("undefined"), "");
  assert.strictEqual(extractSafeFirstName("null"), "");
  assert.strictEqual(SALESMANPRO_ACQUISITION_SEQUENCE.length, 6);
  assert.strictEqual(INDUSTRY_OUTREACH_LIBRARY.length, 20);
  assert.strictEqual(BUSINESS_BENEFITS_MATRIX.length, 12);

  const step1 = SALESMANPRO_ACQUISITION_SEQUENCE[0];
  const rendered = personalizeAcquisitionMessage(step1, {
    name: "Samwel smllantei@gmail.com",
    email: "smllantei@gmail.com",
    unsubscribeUrl: "https://salesmanpro.store/api/public/crm/unsubscribe?email=smllantei@gmail.com",
  });
  assert.ok(rendered.body.startsWith("Hi Samwel,"));
  assert.ok(rendered.body.includes("/api/public/crm/unsubscribe"));
  assert.ok(!rendered.body.includes("{{"));
});

test("Campaign Compliance Reviewer detects hype phrases and fake research claims", () => {
  const bad = LeadAiService.reviewCampaignCompliance({
    subject: "Revolutionize your business today!",
    body: "I noticed on your website that you can 10x your revenue immediately.",
  });
  assert.strictEqual(bad.passed, false);
  assert.ok(bad.warnings.length >= 2);

  const good = LeadAiService.reviewCampaignCompliance({
    subject: SALESMANPRO_ACQUISITION_SEQUENCE[0].subject,
    body: SALESMANPRO_ACQUISITION_SEQUENCE[0].body,
  });
  assert.strictEqual(good.passed, true);
});

test("Vertical-Aware Store Conversion Destinations adapt per business vertical", () => {
  const school = getStoreConversionDestinations("School Management", "School Management");
  assert.strictEqual(school[0].entityType, "STUDENT_APPLICANT");

  const clinic = getStoreConversionDestinations("Healthcare & Clinics", "Healthcare & Clinics");
  assert.strictEqual(clinic[0].entityType, "PATIENT_INQUIRY");
  assert.ok(clinic[0].privacyNotice);

  const salon = getStoreConversionDestinations("Salon", "Booking & Appointments");
  assert.strictEqual(salon[0].entityType, "BOOKING_CLIENT");

  const realEstate = getStoreConversionDestinations("Real Estate", "Real Estate");
  assert.strictEqual(realEstate[0].entityType, "PROPERTY_INQUIRY");
});

test("Verified Capability Catalog & AI Workforce / Mascot CRM Integrations are registered", () => {
  assert.ok(VERIFIED_CAPABILITY_CATALOG.length >= 12);
  assert.ok(getCapabilitiesForVertical("Restaurant").length >= 3);

  assert.ok(WorkforceToolRegistry.getTool("searchCrmLeads"));
  assert.ok(WorkforceToolRegistry.getTool("getCrmPipelineAnalytics"));
  assert.ok(WorkforceToolRegistry.getTool("getCrmLeadsNeedingAttention"));
  assert.ok(WorkforceToolRegistry.getTool("createCrmLeadTask"));
  assert.ok(WorkforceToolRegistry.getTool("draftCrmLeadOutreach"));

  const mascotIds = new Set(MASCOT_CAPABILITY_REGISTRY.map((c) => c.id));
  assert.ok(mascotIds.has("crm:pipeline_summary"));
  assert.ok(mascotIds.has("crm:search_leads"));
  assert.ok(mascotIds.has("crm:draft_lead_outreach"));
});

console.log(`\nALL ${passed} CRM VERIFICATION TESTS PASSED.\n`);
process.exit(0);
