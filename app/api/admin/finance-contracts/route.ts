import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { isValidContractTransition, roundMoney } from "@/lib/finance/accountingEngine";
import { emitFinanceLegalNotification } from "@/lib/finance/autoPostLedger";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
    export const GET = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          const { searchParams } = new URL(req.url);
          const status = searchParams.get("status");

          const contracts = await prisma.legalContract.findMany({
            where: {
              companyId,
              ...(status && status !== "ALL" && { status }),
            },
            orderBy: { updatedAt: "desc" },
            take: 200,
          });

          const now = new Date();
          const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
          const expiringSoon = contracts.filter(
            (c) =>
              c.endDate &&
              new Date(c.endDate) >= now &&
              new Date(c.endDate) <= in30Days &&
              !["EXPIRED", "TERMINATED", "ARCHIVED"].includes(c.status)
          );
          const expiringSoonCount = expiringSoon.length;

          // Emit idempotent notifications for contracts expiring within 30 days
          for (const c of expiringSoon.slice(0, 5)) {
            emitFinanceLegalNotification({
              companyId,
              title: `Contract Expiring Soon: ${c.contractNumber}`,
              message: `"${c.title}" with ${c.counterpartyName} expires on ${new Date(c.endDate!).toLocaleDateString()}.`,
              eventType: "CONTRACT_EXPIRING",
              severity: "WARNING",
              resourceType: "contract",
              resourceId: c.id,
              idempotencyKey: `contract-expiring-${c.id}-${new Date(c.endDate!).toISOString().slice(0, 10)}`,
            }).catch(() => { });
          }

          return formatResponse(
            true,
            { contracts, expiringSoonCount },
            "Contracts retrieved",
            200
          );
    } catch (error: any) {
    console.error("Contracts GET error:", error);
    return formatResponse(false, null, "Failed to load contracts", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;

          // Contract-to-Invoice generation
          if (body.action === "GENERATE_INVOICE") {
            const contractId = body.contractId;
            if (!contractId || !isValidObjectId(contractId)) {
              return formatResponse(false, null, "Valid contractId is required", 400);
            }

            const contract = await prisma.legalContract.findFirst({
              where: { id: contractId, companyId },
            });
            if (!contract) {
              return formatResponse(false, null, "Contract not found", 404);
            }

            const invoiceAmount = roundMoney(Number(body.amount ?? contract.value ?? 0));
            if (invoiceAmount <= 0) {
              return formatResponse(false, null, "Contract value or invoice amount must be greater than zero", 400);
            }

            const invoiceNumber = `INV-CTR-${Date.now().toString().slice(-7)}`;
            const invoice = await prisma.invoice.create({
              data: {
                companyId,
                ...(contract.clientId && { clientId: contract.clientId }),
                invoiceNumber,
                customerName: contract.counterpartyName,
                customerEmail: contract.counterpartyEmail || undefined,
                subtotal: invoiceAmount,
                amount: invoiceAmount,
                amountPaid: 0,
                amountDue: invoiceAmount,
                currency: contract.currency || "KES",
                issueDate: new Date(),
                dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
                status: "PENDING",
                notes: `Generated from Contract ${contract.contractNumber}: ${contract.title}`,
                terms: contract.paymentTerms || "Net 14",
                items: {
                  create: [
                    {
                      description: `${contract.title} (${contract.contractNumber})`,
                      quantity: 1,
                      unitPrice: invoiceAmount,
                      taxRate: 0,
                      discount: 0,
                      totalPrice: invoiceAmount,
                    },
                  ],
                },
              },
              include: { items: true },
            });

            try {
              await prisma.auditLog.create({
                data: {
                  action: "CONTRACT_INVOICE_GENERATED",
                  userId: context.user!.id,
                  details: JSON.stringify({
                    companyId,
                    contractNumber: contract.contractNumber,
                    invoiceNumber: invoice.invoiceNumber,
                    amount: invoice.amount,
                  }),
                },
              });
            } catch (e) { }

            return formatResponse(true, { invoice }, `Invoice ${invoiceNumber} generated from contract`, 201);
          }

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
              createdById: context.user!.id,
            },
          });

          try {
            await prisma.auditLog.create({
              data: {
                action: "CONTRACT_CREATED",
                userId: context.user!.id,
                details: JSON.stringify({
                  companyId,
                  contractNumber: contract.contractNumber,
                  title: contract.title,
                  value: contract.value,
                }),
              },
            });
          } catch (e) { }

          return formatResponse(true, { contract }, "Contract created", 201);
        } catch (error: any) {
          console.error("Contracts POST error:", error);
          return formatResponse(false, null, "Failed to create contract", 500);
        }
},
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);

      export const PATCH = withApiHandler(
        async (req: NextRequest, context) => {
          try {
            const companyId = context.companyId!;
            const parsed_body = await parseJsonBody(req, portalPayloadSchema);
            if (!parsed_body.success) return parsed_body.response;
            const body = parsed_body.data as any;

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
                ...(status === "APPROVED" && { approvedById: context.user!.id }),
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
                    userId: context.user!.id,
                    details: JSON.stringify({
                      companyId,
                      contractNumber: existing.contractNumber,
                      previousStatus: existing.status,
                      newStatus: status,
                    }),
                  },
                });
              } catch (e) { }
            }

            return formatResponse(true, { contract: updated }, "Contract updated", 200);
          } catch (error: any) {
            console.error("Contracts PATCH error:", error);
            return formatResponse(false, null, "Failed to update contract", 500);
          }
},
    { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);
