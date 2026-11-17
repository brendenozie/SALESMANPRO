import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";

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

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { searchParams } = new URL(req.url);
    const seedDefaults = searchParams.get("seedDefaults") === "true";

    let accounts = await prisma.chartOfAccount.findMany({
      where: { companyId },
      orderBy: { code: "asc" },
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
      });
    }

    return formatResponse(true, { accounts }, "Chart of Accounts retrieved", 200);
  } catch (error: any) {
    console.error("COA GET error:", error);
    return formatResponse(false, null, error?.message || "Failed to load Chart of Accounts", 500);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { code, name, type, category, description, openingBalance } = body;
    if (!code || !name || !type) {
      return formatResponse(false, null, "Account code, name, and type are required", 400);
    }

    const validTypes = ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"];
    if (!validTypes.includes(String(type).toUpperCase())) {
      return formatResponse(false, null, `Invalid account type. Must be one of: ${validTypes.join(", ")}`, 400);
    }

    const account = await prisma.chartOfAccount.create({
      data: {
        companyId,
        code: String(code).trim(),
        name: String(name).trim(),
        type: String(type).toUpperCase(),
        category: category ? String(category).trim() : null,
        description: description ? String(description).trim() : null,
        openingBalance: Number(openingBalance || 0),
        isActive: true,
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: "COA_ACCOUNT_CREATED",
          userId: auth.userId,
          details: JSON.stringify({ companyId, code: account.code, name: account.name, type: account.type }),
        },
      });
    } catch (e) {}

    return formatResponse(true, { account }, "Account created", 201);
  } catch (error: any) {
    console.error("COA POST error:", error);
    return formatResponse(false, null, error?.message || "Failed to create account", 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { id, name, category, description, isActive } = body;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Valid account id is required", 400);
    }

    const existing = await prisma.chartOfAccount.findFirst({ where: { id, companyId } });
    if (!existing) {
      return formatResponse(false, null, "Account not found in this organization", 404);
    }

    const updated = await prisma.chartOfAccount.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: String(name).trim() }),
        ...(category !== undefined && { category }),
        ...(description !== undefined && { description }),
        ...(typeof isActive === "boolean" && { isActive }),
      },
    });

    return formatResponse(true, { account: updated }, "Account updated", 200);
  } catch (error: any) {
    return formatResponse(false, null, error?.message || "Failed to update account", 500);
  }
}
