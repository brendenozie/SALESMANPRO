import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { generateReferenceCode, recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

const beneficiaryActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("REGISTER_BENEFICIARY"),
    fullName: z.string().min(2),
    category: z.enum(["INDIVIDUAL", "HOUSEHOLD", "GROUP", "INSTITUTION"]).default("INDIVIDUAL"),
    contactPhone: z.string().optional().nullable(),
    region: z.string().optional().nullable(),
    consentObtained: z.boolean().refine((v) => v === true, "Beneficiary consent is required under DPA 2019"),
    isMinorOrVulnerable: z.boolean().default(false),
    safeguardingNotes: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_CASE"),
    beneficiaryId: z.string().min(1),
    eligibilityStatus: z.enum(["PENDING", "VERIFIED", "INELIGIBLE"]).optional(),
    caseStatus: z.enum(["OPEN", "IN_PROGRESS", "CLOSED"]).optional(),
  }),
  z.object({
    action: z.literal("RECORD_ASSISTANCE"),
    beneficiaryId: z.string().min(1),
    projectId: z.string().optional().nullable(),
    assistanceType: z.enum(["FOOD", "EDUCATION", "HEALTHCARE", "FINANCIAL", "SHELTER", "TRAINING", "EMERGENCY", "OTHER"]),
    description: z.string().min(2),
    amountOrValue: z.number().nonnegative().default(0),
    followUpDate: z.string().optional().nullable(),
  }),
]);

export const GET = withApiHandler(
  async (_request: Request, { companyId, user, permissions }) => {
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "BENEFICIARY_PII", permissions)) {
      return formatResponse(false, null, "Forbidden: Restricted beneficiary case access", 403);
    }

    const beneficiaries = await prisma.beneficiary.findMany({
      where: { companyId },
      include: { assistances: { orderBy: { deliveredAt: "desc" } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    await recordNonprofitAudit({
      action: "BENEFICIARY_RECORDS_ACCESSED",
      userId: user.id,
      companyId,
      entityType: "Beneficiary",
      metadata: { count: beneficiaries.length },
    });

    return formatResponse(true, { data: beneficiaries }, null, 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { beneficiaryId: "beneficiary", projectId: "project" } }
);

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    const user = context.user;
    if (!companyId || !user?.id) return formatResponse(false, null, "Unauthorized", 401);
    if (!hasNonprofitCapability(user, "BENEFICIARY_PII", context.permissions)) {
      return formatResponse(false, null, "Forbidden: Restricted beneficiary case access", 403);
    }

    const raw = await request.json();
    const parsed = beneficiaryActionSchema.safeParse(raw);
    if (!parsed.success) {
      return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid payload", 400);
    }

    const body = parsed.data;

    if (body.action === "REGISTER_BENEFICIARY") {
      const referenceCode = generateReferenceCode("BEN");
      const beneficiary = await prisma.beneficiary.create({
        data: {
          companyId,
          referenceCode,
          fullName: body.fullName,
          category: body.category,
          contactPhone: body.contactPhone || null,
          region: body.region || null,
          consentObtained: body.consentObtained,
          isMinorOrVulnerable: body.isMinorOrVulnerable,
          safeguardingNotes: body.safeguardingNotes || null,
          assignedCaseWorkerId: user.id,
        },
      });
      await recordNonprofitAudit({
        action: "BENEFICIARY_REGISTERED",
        userId: user.id,
        companyId,
        entityType: "Beneficiary",
        entityId: beneficiary.id,
        metadata: { referenceCode, isMinorOrVulnerable: body.isMinorOrVulnerable },
      });
      return formatResponse(true, { data: beneficiary }, "Beneficiary registered", 201);
    }

    if (body.action === "UPDATE_CASE") {
      const existing = await prisma.beneficiary.findFirst({ where: { id: body.beneficiaryId, companyId } });
      if (!existing) return formatResponse(false, null, "Beneficiary not found", 404);
      const updated = await prisma.beneficiary.update({
        where: { id: existing.id },
        data: {
          ...(body.eligibilityStatus ? { eligibilityStatus: body.eligibilityStatus } : {}),
          ...(body.caseStatus ? { caseStatus: body.caseStatus } : {}),
        },
      });
      await recordNonprofitAudit({
        action: "BENEFICIARY_CASE_UPDATED",
        userId: user.id,
        companyId,
        entityType: "Beneficiary",
        entityId: existing.id,
        metadata: { eligibilityStatus: updated.eligibilityStatus, caseStatus: updated.caseStatus },
      });
      return formatResponse(true, { data: updated }, "Case updated", 200);
    }

    if (body.action === "RECORD_ASSISTANCE") {
      const existing = await prisma.beneficiary.findFirst({ where: { id: body.beneficiaryId, companyId } });
      if (!existing) return formatResponse(false, null, "Beneficiary not found", 404);
      const record = await prisma.assistanceRecord.create({
        data: {
          companyId,
          beneficiaryId: existing.id,
          projectId: body.projectId || null,
          assistanceType: body.assistanceType,
          description: body.description,
          amountOrValue: body.amountOrValue,
          deliveredBy: user.name || user.email || user.id,
          followUpDate: body.followUpDate ? new Date(body.followUpDate) : null,
        },
      });
      await recordNonprofitAudit({
        action: "ASSISTANCE_DELIVERED",
        userId: user.id,
        companyId,
        entityType: "AssistanceRecord",
        entityId: record.id,
        metadata: { beneficiaryId: existing.id, assistanceType: body.assistanceType },
      });
      return formatResponse(true, { data: record }, "Assistance recorded", 201);
    }

    return formatResponse(false, null, "Unsupported action", 400);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { beneficiaryId: "beneficiary", projectId: "project" } }
);
