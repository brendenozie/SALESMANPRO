import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const DEFAULT_COA = [
  { code: "1000", name: "Cash & Bank Accounts", type: "ASSET", category: "Current Assets" },
  { code: "1100", name: "Accounts Receivable", type: "ASSET", category: "Current Assets" },
  { code: "1200", name: "Client Trust / Retainer Held", type: "LIABILITY", category: "Trust Liabilities" },
  { code: "2000", name: "Accounts Payable", type: "LIABILITY", category: "Current Liabilities" },
  { code: "2100", name: "VAT / Tax Payable", type: "LIABILITY", category: "Tax Liabilities" },
  { code: "3000", name: "Owner's Equity / Retained Earnings", type: "EQUITY", category: "Equity" },
  { code: "4000", name: "Legal & Advisory Fee Revenue", type: "REVENUE", category: "Operating Revenue" },
  { code: "4100", name: "Sales & Service Revenue", type: "REVENUE", category: "Operating Revenue" },
  { code: "5000", name: "Operating Expenses", type: "EXPENSE", category: "Operating Expenses" },
  { code: "5100", name: "Rent & Facilities", type: "EXPENSE", category: "Operating Expenses" },
  { code: "5200", name: "Payroll & Professional Fees", type: "EXPENSE", category: "Operating Expenses" },
];

const createAccountSchema = z.object({
  code: z.string().trim().min(1, "Account code is required"),
  name: z.string().trim().min(1, "Account name is required"),
  type: z.enum(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]),
  category: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  openingBalance: z.union([z.number(), z.string()]).optional(),
});

const patchAccountSchema = z.object({
  id: objectIdSchema,
  name: z.string().trim().min(1).optional(),
  category: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const { searchParams } = new URL(req.url);
      const seedDefaults = searchParams.get("seedDefaults") === "true";

      let accounts = await prisma.chartOfAccount.findMany({
        where: { companyId },
        orderBy: { code: "asc" },
        take: 500,
      });

      if (accounts.length === 0 && seedDefaults) {
        await prisma.chartOfAccount.createMany({
          data: DEFAULT_COA.map((acc) => ({
            companyId,
            code: acc.code,
            name: acc.name,
            type: acc.type,
            category: acc.category,
            openingBalance: 0,
            isActive: true,
          })),
        });
        accounts = await prisma.chartOfAccount.findMany({
          where: { companyId },
          orderBy: { code: "asc" },
          take: 500,
        });
      }

      return formatResponse(true, { accounts }, "Chart of Accounts retrieved", 200);
    } catch (error) {
      console.error("COA GET error:", error);
      return formatResponse(false, null, "Failed to load Chart of Accounts", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, createAccountSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { code, name, type, category, description, openingBalance } = parsed.data;

      const account = await prisma.chartOfAccount.create({
        data: {
          companyId,
          code,
          name,
          type,
          category: category ?? null,
          description: description ?? null,
          openingBalance: Number(openingBalance || 0),
          isActive: true,
        },
      });

      try {
        await prisma.auditLog.create({
          data: {
            action: "COA_ACCOUNT_CREATED",
            userId: context.user?.id,
            details: JSON.stringify({ companyId, code: account.code, name: account.name, type: account.type }),
          },
        });
      } catch {}

      return formatResponse(true, { account }, "Account created", 201);
    } catch (error) {
      console.error("COA POST error:", error);
      return formatResponse(false, null, "Failed to create account", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, patchAccountSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { id, name, category, description, isActive } = parsed.data;

      const existing = await prisma.chartOfAccount.findFirst({ where: { id, companyId } });
      if (!existing) {
        return formatResponse(false, null, "Account not found in this organization", 404);
      }

      const updated = await prisma.chartOfAccount.update({
        where: { id },
        data: {
          ...(name !== undefined && { name }),
          ...(category !== undefined && { category }),
          ...(description !== undefined && { description }),
          ...(typeof isActive === "boolean" && { isActive }),
        },
      });

      return formatResponse(true, { account: updated }, "Account updated", 200);
    } catch (error) {
      console.error("COA PATCH error:", error);
      return formatResponse(false, null, "Failed to update account", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);
