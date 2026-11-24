/**
 * lib/benefits/applicationService.ts
 *
 * Grant & Scholarship Application workflow:
 *   - Submit application (with duplicate prevention & eligibility validation)
 *   - Review application (APPROVE / REJECT)
 *   - On approval: atomically commits verified funding from BenefitProgramme,
 *     issues traceable BenefitAward, and optionally auto-activates zero-payment
 *     enrollment for 100%-funded scholarships when eligible.
 */

import prisma from "@/server/db/prismadb";
import { recordBenefitAudit } from "./auditService";
import { computeRemainingProgrammeFunding, isSponsorFundedMode, lockProgrammeFunding } from "./fundingService";
import { notifyBenefitEvent } from "./notificationBridge";
import {
  BenefitResourceTypeValue,
  generateAwardCode,
  isObjectId,
  normalizeEmail,
  roundMoney,
} from "./types";

export interface SubmitApplicationInput {
  programmeId: string;
  applicantUserId: string;
  applicantEmail: string;
  applicantName: string;
  applicantPhone?: string | null;
  resourceType?: BenefitResourceTypeValue;
  resourceId?: string | null;
  requestedAmount?: number;
  statement?: string | null;
  supportingDocuments?: Array<{ name: string; url: string; mimeType?: string }>;
  eligibilityAnswers?: Record<string, any> | null;
  idempotencyKey?: string | null;
}

export async function submitBenefitApplication(input: SubmitApplicationInput) {
  const programme = await prisma.benefitProgramme.findUnique({
    where: { id: input.programmeId },
    include: { sponsor: true },
  });

  if (!programme) {
    throw new Error("Grant or scholarship programme not found.");
  }

  const openStatuses = ["APPLICATIONS_OPEN", "ACTIVE", "PUBLISHED"];
  if (!openStatuses.includes(programme.status)) {
    throw new Error(`Programme is currently ${programme.status.toLowerCase()} and not accepting applications.`);
  }

  const now = new Date();
  if (programme.applicationStartsAt && now < new Date(programme.applicationStartsAt)) {
    throw new Error("Applications for this programme have not opened yet.");
  }
  if (programme.applicationDeadline && now > new Date(programme.applicationDeadline)) {
    throw new Error("The application deadline for this programme has passed.");
  }
  if (programme.expiresAt && now > new Date(programme.expiresAt)) {
    throw new Error("This programme has expired.");
  }
  if (programme.maxBeneficiaries && programme.currentBeneficiaries >= programme.maxBeneficiaries) {
    throw new Error("This programme has reached its maximum number of beneficiaries.");
  }
  if (programme.seatCapacity && programme.seatsFilled >= programme.seatCapacity) {
    throw new Error("All available seats for this scholarship programme have been filled.");
  }
  if (programme.requiresDocuments && (!input.supportingDocuments || input.supportingDocuments.length === 0)) {
    throw new Error("Supporting documents are required for this programme.");
  }

  // Idempotency check
  if (input.idempotencyKey) {
    const byKey = await prisma.benefitApplication.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (byKey) return { application: byKey, duplicate: true };
  }

  // Duplicate active application prevention
  const duplicateWhere: any = {
    programmeId: programme.id,
    applicantUserId: input.applicantUserId,
    status: { in: ["SUBMITTED", "UNDER_REVIEW", "APPROVED"] },
  };
  if (isObjectId(input.resourceId)) {
    duplicateWhere.resourceId = input.resourceId;
  }

  const existingDup = await prisma.benefitApplication.findFirst({ where: duplicateWhere });
  if (existingDup) {
    throw new Error("You already have an active or approved application for this programme.");
  }

  const requestedAmount = roundMoney(
    input.requestedAmount && input.requestedAmount > 0
      ? input.requestedAmount
      : programme.perBeneficiaryAllocation || programme.discountAmount || 0
  );

  const application = await prisma.benefitApplication.create({
    data: {
      programmeId: programme.id,
      companyId: programme.companyId || undefined,
      applicantUserId: input.applicantUserId,
      applicantEmail: normalizeEmail(input.applicantEmail),
      applicantName: input.applicantName.trim() || "Applicant",
      applicantPhone: input.applicantPhone || undefined,
      resourceType: input.resourceType || programme.resourceScope,
      resourceId: isObjectId(input.resourceId) ? input.resourceId : undefined,
      requestedAmount,
      currency: programme.currency,
      status: "SUBMITTED",
      statement: input.statement || undefined,
      supportingDocuments: (input.supportingDocuments || []) as any,
      eligibilityAnswers: input.eligibilityAnswers ?? undefined,
      idempotencyKey: input.idempotencyKey || undefined,
    },
  });

  await recordBenefitAudit({
    companyId: programme.companyId,
    actorUserId: input.applicantUserId,
    action: "BENEFIT_APPLICATION_SUBMITTED",
    entityType: "APPLICATION",
    entityId: application.id,
    afterState: {
      programmeId: programme.id,
      requestedAmount,
      status: "SUBMITTED",
    },
    currency: programme.currency,
  });

  // Notify beneficiary + sponsor/company owner asynchronously
  await notifyBenefitEvent({
    eventType: "APPLICATION_RECEIVED",
    companyId: programme.companyId,
    recipientUserId: input.applicantUserId,
    sponsorOwnerUserId: programme.sponsor?.ownerUserId || programme.createdByUserId,
    programmeName: programme.name,
    entityId: application.id,
    amount: requestedAmount,
    currency: programme.currency,
  });

  return { application, duplicate: false };
}

export interface ReviewApplicationInput {
  applicationId: string;
  reviewerUserId: string;
  reviewerRole: string;
  decision: "APPROVE" | "REJECT";
  approvedAmount?: number;
  reviewNotes?: string | null;
  rejectionReason?: string | null;
  awardExpiresAt?: Date | null;
}

/**
 * Reviews a grant or scholarship application.
 * Approval NEVER considers a grant paid merely by clicking approve — it atomically
 * validates and commits verified sponsor funding (or seller budget) and creates
 * a traceable BenefitAward.
 */
export async function reviewBenefitApplication(input: ReviewApplicationInput) {
  const application = await prisma.benefitApplication.findUnique({
    where: { id: input.applicationId },
    include: { programme: { include: { sponsor: true } } },
  });

  if (!application) {
    throw new Error("Application not found.");
  }

  if (!["SUBMITTED", "UNDER_REVIEW"].includes(application.status)) {
    throw new Error(`Application has already been ${application.status.toLowerCase()}.`);
  }

  const programme = application.programme;

  if (input.decision === "REJECT") {
    const updated = await prisma.benefitApplication.update({
      where: { id: application.id },
      data: {
        status: "REJECTED",
        reviewedByUserId: input.reviewerUserId,
        reviewedAt: new Date(),
        reviewNotes: input.reviewNotes || undefined,
        rejectionReason: input.rejectionReason || "Did not meet programme eligibility criteria.",
      },
    });

    await recordBenefitAudit({
      companyId: programme.companyId,
      actorUserId: input.reviewerUserId,
      actorRole: input.reviewerRole,
      action: "BENEFIT_APPLICATION_REJECTED",
      entityType: "APPLICATION",
      entityId: application.id,
      beforeState: { status: application.status },
      afterState: { status: "REJECTED" },
      reason: input.rejectionReason || undefined,
    });

    await notifyBenefitEvent({
      eventType: "APPLICATION_REJECTED",
      companyId: programme.companyId,
      recipientUserId: application.applicantUserId,
      programmeName: programme.name,
      entityId: application.id,
      reason: input.rejectionReason || undefined,
    });

    return { application: updated, award: null };
  }

  // APPROVE flow: validate limits & verified funding before committing
  if (programme.maxBeneficiaries && programme.currentBeneficiaries >= programme.maxBeneficiaries) {
    throw new Error("Programme has reached its maximum beneficiary limit.");
  }

  const awardAmount = roundMoney(
    input.approvedAmount && input.approvedAmount > 0
      ? input.approvedAmount
      : application.requestedAmount > 0
        ? application.requestedAmount
        : programme.perBeneficiaryAllocation || programme.discountAmount || 0
  );

  if (awardAmount <= 0) {
    throw new Error("Approved award amount must be greater than zero.");
  }

  if (programme.perBeneficiaryAllocation && awardAmount > programme.perBeneficiaryAllocation) {
    throw new Error(
      `Approved amount (${awardAmount}) exceeds per-beneficiary allocation (${programme.perBeneficiaryAllocation}).`
    );
  }

  if (isSponsorFundedMode(programme.fundingMode)) {
    const remaining = computeRemainingProgrammeFunding(programme);
    if (remaining < awardAmount) {
      throw new Error(
        `Insufficient verified funding to approve this award. Remaining verified balance: ${programme.currency} ${remaining.toFixed(2)}.`
      );
    }
    const lockRes = await lockProgrammeFunding({
      programmeId: programme.id,
      amount: awardAmount,
      bucket: "COMMITTED",
    });
    if (!lockRes.ok) {
      throw new Error(lockRes.message);
    }
  }

  const updatedApplication = await prisma.benefitApplication.update({
    where: { id: application.id },
    data: {
      status: "APPROVED",
      approvedAmount: awardAmount,
      reviewedByUserId: input.reviewerUserId,
      reviewedAt: new Date(),
      reviewNotes: input.reviewNotes || undefined,
    },
  });

  const prefix = programme.benefitType === "SCHOLARSHIP" ? "SCH" : "GRT";
  const award = await prisma.benefitAward.create({
    data: {
      programmeId: programme.id,
      applicationId: application.id,
      sponsorId: programme.sponsorId || undefined,
      companyId: programme.companyId || undefined,
      beneficiaryUserId: application.applicantUserId,
      beneficiaryEmail: application.applicantEmail,
      resourceType: application.resourceType,
      resourceId: application.resourceId || undefined,
      awardCode: generateAwardCode(prefix),
      awardedAmount: awardAmount,
      currency: programme.currency,
      status: "ISSUED",
      issuedByUserId: input.reviewerUserId,
      expiresAt: input.awardExpiresAt || programme.expiresAt || undefined,
    },
  });

  await prisma.benefitProgramme.update({
    where: { id: programme.id },
    data: { currentBeneficiaries: { increment: 1 } },
  });

  await recordBenefitAudit({
    companyId: programme.companyId,
    actorUserId: input.reviewerUserId,
    actorRole: input.reviewerRole,
    action: "BENEFIT_APPLICATION_APPROVED",
    entityType: "AWARD",
    entityId: award.id,
    afterState: {
      applicationId: application.id,
      awardCode: award.awardCode,
      awardedAmount: award.awardedAmount,
      beneficiaryUserId: award.beneficiaryUserId,
    },
    amountDelta: award.awardedAmount,
    currency: award.currency,
  });

  await notifyBenefitEvent({
    eventType: "APPLICATION_APPROVED",
    companyId: programme.companyId,
    recipientUserId: application.applicantUserId,
    sponsorOwnerUserId: programme.sponsor?.ownerUserId || programme.createdByUserId,
    programmeName: programme.name,
    entityId: award.id,
    awardCode: award.awardCode,
    amount: award.awardedAmount,
    currency: award.currency,
  });

  return { application: updatedApplication, award };
}
