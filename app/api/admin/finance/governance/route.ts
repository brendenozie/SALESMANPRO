import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { getFinanceGovernanceConfig } from "@/lib/finance/governance";

const updateGovernanceSchema = z.object({
  enforceSegregationOfDuties: z.boolean().optional(),
  expenseApprovalThreshold: z.number().min(0).optional(),
  contractApprovalThreshold: z.number().min(0).optional(),
  reminderDaysBefore: z.string().trim().min(1).max(50).optional(),
});

export const GET = withApiHandler(
  async (_req, context) => {
    const companyId = context.companyId!;
    const config = await getFinanceGovernanceConfig(companyId);
    return formatResponse(true, config, "Governance configuration retrieved", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["finance.view", "settings.company"],
  }
);

export const PUT = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, updateGovernanceSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    const updated = await prisma.financeGovernanceConfig.upsert({
      where: { companyId },
      create: {
        companyId,
        enforceSegregationOfDuties: data.enforceSegregationOfDuties ?? true,
        expenseApprovalThreshold: data.expenseApprovalThreshold ?? 50000,
        contractApprovalThreshold: data.contractApprovalThreshold ?? 100000,
        reminderDaysBefore: data.reminderDaysBefore ?? "30,14,7,1",
        updatedById: context.user?.id || null,
      },
      update: {
        ...(data.enforceSegregationOfDuties !== undefined && {
          enforceSegregationOfDuties: data.enforceSegregationOfDuties,
        }),
        ...(data.expenseApprovalThreshold !== undefined && {
          expenseApprovalThreshold: data.expenseApprovalThreshold,
        }),
        ...(data.contractApprovalThreshold !== undefined && {
          contractApprovalThreshold: data.contractApprovalThreshold,
        }),
        ...(data.reminderDaysBefore !== undefined && {
          reminderDaysBefore: data.reminderDaysBefore,
        }),
        updatedById: context.user?.id || null,
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: "FINANCE_GOVERNANCE_UPDATED",
          userId: context.user?.id,
          details: JSON.stringify({ companyId, ...data }),
        },
      });
    } catch {}

    return formatResponse(true, updated, "Governance configuration updated", 200);
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["finance.approve", "settings.company"],
  }
);
