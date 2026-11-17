import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { authorizeFinanceTenant } from "@/lib/finance/tenantAuth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { isValidContractTransition, roundMoney } from "@/lib/finance/accountingEngine";

export async function GET(req: Request) {
  try {
    const auth = await authorizeFinanceTenant(req);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    const contracts = await prisma.legalContract.findMany({
      where: {
        companyId,
        ...(status && status !== "ALL" && { status }),
      },
      orderBy: { updatedAt: "desc" },
    });

    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const expiringSoonCount = contracts.filter(
      (c) =>
        c.endDate &&
        new Date(c.endDate) >= now &&
        new Date(c.endDate) <= in30Days &&
        !["EXPIRED", "TERMINATED", "ARCHIVED"].includes(c.status)
    ).length;

    return formatResponse(
      true,
      { contracts, expiringSoonCount },
      "Contracts retrieved",
      200
    );
  } catch (error: any) {
    console.error("Contracts GET error:", error);
    return formatResponse(false, null, error?.message || "Failed to load contracts", 500);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const {
      title,
      category,
      clientId,
      counterpartyName,
      counterpartyEmail,
      value,
      currency,
      startDate,
      endDate,
      renewalDate,
      autoRenew,
      documentUrl,
      paymentTerms,
      obligationsSummary,
      notes,
    } = body;

    if (!title || !counterpartyName) {
      return formatResponse(false, null, "Contract title and counterpartyName are required", 400);
    }

    if (clientId) {
      if (!isValidObjectId(clientId)) {
        return formatResponse(false, null, "Invalid clientId", 400);
      }
      const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
      if (!client) {
        return formatResponse(false, null, "Client not found in this organization", 404);
      }
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { currency: true },
    });

    const contractNumber = body.contractNumber?.trim() || `CTR-${Date.now().toString().slice(-8)}`;

    const contract = await prisma.legalContract.create({
      data: {
        companyId,
        contractNumber,
        title: String(title).trim(),
        category: category ? String(category).trim() : "Service Agreement",
        ...(clientId && { clientId }),
        counterpartyName: String(counterpartyName).trim(),
        counterpartyEmail: counterpartyEmail ? String(counterpartyEmail).trim() : null,
        value: roundMoney(Number(value || 0)),
        currency: currency || company?.currency || "KES",
        status: "DRAFT",
        ...(startDate && { startDate: new Date(startDate) }),
        ...(endDate && { endDate: new Date(endDate) }),
        ...(renewalDate && { renewalDate: new Date(renewalDate) }),
        autoRenew: Boolean(autoRenew),
        documentUrl: documentUrl || null,
        paymentTerms: paymentTerms || null,
        obligationsSummary: obligationsSummary || null,
        notes: notes || null,
        version: 1,
        createdById: auth.userId,
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: "CONTRACT_CREATED",
          userId: auth.userId,
          details: JSON.stringify({
            companyId,
            contractNumber: contract.contractNumber,
            title: contract.title,
            value: contract.value,
          }),
        },
      });
    } catch (e) {}

    return formatResponse(true, { contract }, "Contract created", 201);
  } catch (error: any) {
    console.error("Contracts POST error:", error);
    return formatResponse(false, null, error?.message || "Failed to create contract", 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const auth = await authorizeFinanceTenant(req, body?.companyId || null);
    if (!auth.authorized) return auth.response;
    const companyId = auth.companyId;

    const { id, status, documentUrl, notes, endDate, renewalDate, bumpVersion } = body;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Valid contract id is required", 400);
    }

    const existing = await prisma.legalContract.findFirst({ where: { id, companyId } });
    if (!existing) {
      return formatResponse(false, null, "Contract not found", 404);
    }

    if (status && !isValidContractTransition(existing.status, status)) {
      return formatResponse(
        false,
        null,
        `Invalid contract lifecycle transition from "${existing.status}" to "${status}"`,
        400
      );
    }

    const updated = await prisma.legalContract.update({
      where: { id },
      data: {
        ...(status && { status }),
        ...(status === "APPROVED" && { approvedById: auth.userId }),
        ...(status === "SIGNED" && { signedAt: new Date() }),
        ...(documentUrl !== undefined && { documentUrl }),
        ...(notes !== undefined && { notes }),
        ...(endDate && { endDate: new Date(endDate) }),
        ...(renewalDate && { renewalDate: new Date(renewalDate) }),
        ...(bumpVersion && { version: existing.version + 1 }),
      },
    });

    if (status && status !== existing.status) {
      try {
        await prisma.auditLog.create({
          data: {
            action: `CONTRACT_STATUS_${status}`,
            userId: auth.userId,
            details: JSON.stringify({
              companyId,
              contractNumber: existing.contractNumber,
              previousStatus: existing.status,
              newStatus: status,
            }),
          },
        });
      } catch (e) {}
    }

    return formatResponse(true, { contract: updated }, "Contract updated", 200);
  } catch (error: any) {
    console.error("Contracts PATCH error:", error);
    return formatResponse(false, null, error?.message || "Failed to update contract", 500);
  }
}
