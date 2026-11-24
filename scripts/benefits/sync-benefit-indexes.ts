/**
 * scripts/benefits/sync-benefit-indexes.ts
 *
 * Idempotently creates all Prisma-defined MongoDB indexes on the 9 Benefit*
 * collections without being blocked by unrelated legacy collection constraints.
 *
 * Usage:
 *   npx ts-node -r ./scripts/register-paths.js --project tsconfig.worker.json scripts/benefits/sync-benefit-indexes.ts
 */

import prisma from "../../server/db/prismadb";

const SPECS: Array<[string, any[]]> = [
  [
    "BenefitSponsor",
    [
      { key: { companyId: 1 }, name: "BenefitSponsor_companyId_idx" },
      { key: { ownerUserId: 1 }, name: "BenefitSponsor_ownerUserId_idx" },
      { key: { status: 1 }, name: "BenefitSponsor_status_idx" },
      { key: { contactEmail: 1 }, name: "BenefitSponsor_contactEmail_idx" },
    ],
  ],
  [
    "BenefitSponsorFunding",
    [
      { key: { sponsorId: 1 }, name: "BenefitSponsorFunding_sponsorId_idx" },
      { key: { programmeId: 1 }, name: "BenefitSponsorFunding_programmeId_idx" },
      { key: { companyId: 1 }, name: "BenefitSponsorFunding_companyId_idx" },
      { key: { verificationStatus: 1 }, name: "BenefitSponsorFunding_verificationStatus_idx" },
      { key: { paymentReference: 1 }, name: "BenefitSponsorFunding_paymentReference_idx" },
    ],
  ],
  [
    "BenefitProgramme",
    [
      { key: { slug: 1 }, name: "BenefitProgramme_slug_key", unique: true },
      { key: { companyId: 1, status: 1 }, name: "BenefitProgramme_companyId_status_idx" },
      { key: { sponsorId: 1, status: 1 }, name: "BenefitProgramme_sponsorId_status_idx" },
      { key: { benefitType: 1, status: 1 }, name: "BenefitProgramme_benefitType_status_idx" },
      { key: { resourceScope: 1, status: 1 }, name: "BenefitProgramme_resourceScope_status_idx" },
      { key: { isPublicDirectory: 1, status: 1 }, name: "BenefitProgramme_isPublicDirectory_status_idx" },
      { key: { featuredOnGhuba: 1, status: 1 }, name: "BenefitProgramme_featuredOnGhuba_status_idx" },
      { key: { expiresAt: 1 }, name: "BenefitProgramme_expiresAt_idx" },
    ],
  ],
  [
    "BenefitCoupon",
    [
      { key: { companyScopeKey: 1, code: 1 }, name: "BenefitCoupon_companyScopeKey_code_key", unique: true },
      { key: { companyId: 1, status: 1 }, name: "BenefitCoupon_companyId_status_idx" },
      { key: { programmeId: 1 }, name: "BenefitCoupon_programmeId_idx" },
      { key: { code: 1 }, name: "BenefitCoupon_code_idx" },
      { key: { expiresAt: 1 }, name: "BenefitCoupon_expiresAt_idx" },
    ],
  ],
  [
    "BenefitApplication",
    [
      { key: { idempotencyKey: 1 }, name: "BenefitApplication_idempotencyKey_key", unique: true, sparse: true },
      { key: { programmeId: 1, status: 1 }, name: "BenefitApplication_programmeId_status_idx" },
      { key: { applicantUserId: 1, status: 1 }, name: "BenefitApplication_applicantUserId_status_idx" },
      { key: { programmeId: 1, applicantUserId: 1, resourceId: 1 }, name: "BenefitApplication_programmeId_applicantUserId_resourceId_idx" },
      { key: { companyId: 1, status: 1 }, name: "BenefitApplication_companyId_status_idx" },
    ],
  ],
  [
    "BenefitAward",
    [
      { key: { awardCode: 1 }, name: "BenefitAward_awardCode_key", unique: true },
      { key: { beneficiaryUserId: 1, status: 1 }, name: "BenefitAward_beneficiaryUserId_status_idx" },
      { key: { beneficiaryEmail: 1, status: 1 }, name: "BenefitAward_beneficiaryEmail_status_idx" },
      { key: { programmeId: 1, status: 1 }, name: "BenefitAward_programmeId_status_idx" },
      { key: { companyId: 1, status: 1 }, name: "BenefitAward_companyId_status_idx" },
      { key: { expiresAt: 1 }, name: "BenefitAward_expiresAt_idx" },
    ],
  ],
  [
    "BenefitReservation",
    [
      { key: { idempotencyKey: 1 }, name: "BenefitReservation_idempotencyKey_key", unique: true },
      { key: { orderId: 1 }, name: "BenefitReservation_orderId_idx" },
      { key: { userId: 1, status: 1 }, name: "BenefitReservation_userId_status_idx" },
      { key: { couponId: 1, userId: 1, status: 1 }, name: "BenefitReservation_couponId_userId_status_idx" },
      { key: { couponId: 1, beneficiaryEmail: 1, status: 1 }, name: "BenefitReservation_couponId_beneficiaryEmail_status_idx" },
      { key: { status: 1, expiresAt: 1 }, name: "BenefitReservation_status_expiresAt_idx" },
      { key: { companyId: 1, status: 1 }, name: "BenefitReservation_companyId_status_idx" },
    ],
  ],
  [
    "BenefitEntitlement",
    [
      { key: { idempotencyKey: 1 }, name: "BenefitEntitlement_idempotencyKey_key", unique: true },
      { key: { userId: 1, status: 1 }, name: "BenefitEntitlement_userId_status_idx" },
      { key: { beneficiaryEmail: 1, status: 1 }, name: "BenefitEntitlement_beneficiaryEmail_status_idx" },
      { key: { companyId: 1, resourceType: 1, resourceId: 1 }, name: "BenefitEntitlement_companyId_resourceType_resourceId_idx" },
      { key: { orderId: 1 }, name: "BenefitEntitlement_orderId_idx" },
      { key: { enrollmentId: 1 }, name: "BenefitEntitlement_enrollmentId_idx" },
      { key: { programmeId: 1 }, name: "BenefitEntitlement_programmeId_idx" },
    ],
  ],
  [
    "BenefitAuditLog",
    [
      { key: { companyId: 1, createdAt: 1 }, name: "BenefitAuditLog_companyId_createdAt_idx" },
      { key: { entityType: 1, entityId: 1 }, name: "BenefitAuditLog_entityType_entityId_idx" },
      { key: { actorUserId: 1, createdAt: 1 }, name: "BenefitAuditLog_actorUserId_createdAt_idx" },
      { key: { action: 1, createdAt: 1 }, name: "BenefitAuditLog_action_createdAt_idx" },
    ],
  ],
];

async function main() {
  for (const [collection, indexes] of SPECS) {
    const res: any = await prisma.$runCommandRaw({
      createIndexes: collection,
      indexes,
    });
    console.log(
      `✅ ${collection}: ok=${res.ok} (${res.numIndexesBefore ?? "?"} -> ${res.numIndexesAfter ?? "?"} indexes)`
    );
  }
}

main()
  .catch((err) => {
    console.error("❌ Index sync failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
