import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  isValidContractTransition,
  roundMoney,
  computeContractDocumentHash,
  computeContractSignatureDigest,
  verifyContractSignature,
  generateCounterpartySigningToken,
} from "@/lib/finance/accountingEngine";
import { emitFinanceLegalNotification } from "@/lib/finance/autoPostLedger";
import { checkSegregationAndThreshold } from "@/lib/finance/governance";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import crypto from "crypto";

async function resolveVaultDocumentHash(companyId: string, documentId: string) {
  if (!isValidObjectId(documentId)) return { error: "Invalid documentId", status: 400 as const };
  const doc = await prisma.document.findFirst({
    where: { id: documentId, companyId },
    include: {
      mediaAsset: {
        select: { checksum: true, storageKey: true, size: true, mimeType: true, url: true },
      },
    },
  });
  if (!doc) return { error: "Document not found in this organization", status: 404 as const };
  const fileHash =
    doc.mediaAsset?.checksum ||
    crypto
      .createHash("sha256")
      .update(
        `${doc.id}|${doc.mediaAsset?.storageKey || doc.mediaAsset?.url || ""}|${doc.mediaAsset?.size || 0}|${doc.mediaAsset?.mimeType || ""}`,
        "utf8"
      )
      .digest("hex");
  return {
    document: doc,
    fileHash,
    viewUrl: `/api/admin/documents/${doc.id}/download?mode=view`,
  };
}

const portalPayloadSchema = z.object({}).passthrough();
    export const GET = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;

          const { searchParams } = new URL(req.url);
          const action = searchParams.get("action");
          if (action === "REVISIONS") {
            const contractId = searchParams.get("contractId");
            if (!contractId || !isValidObjectId(contractId)) {
              return formatResponse(false, null, "Valid contractId is required", 400);
            }
            const revisions = await prisma.contractRevision.findMany({
              where: { companyId, contractId },
              orderBy: { version: "desc" },
              take: 100,
            });
            return formatResponse(true, { revisions }, "Contract revisions retrieved", 200);
          }

          const status = searchParams.get("status");
          const search = (searchParams.get("search") || "").trim();
          const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
          const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "25", 10) || 25));
          const skip = (page - 1) * limit;

          const where: any = {
            companyId,
            ...(status && status !== "ALL" && { status }),
            ...(search
              ? {
                  OR: [
                    { title: { contains: search, mode: "insensitive" } },
                    { contractNumber: { contains: search, mode: "insensitive" } },
                    { counterpartyName: { contains: search, mode: "insensitive" } },
                    { category: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {}),
          };

          const now = new Date();
          const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

          const [contracts, total, expiringSoon] = await Promise.all([
            prisma.legalContract.findMany({
              where,
              orderBy: { updatedAt: "desc" },
              skip,
              take: limit,
            }),
            prisma.legalContract.count({ where }),
            prisma.legalContract.findMany({
              where: {
                companyId,
                endDate: { gte: now, lte: in30Days },
                status: { notIn: ["EXPIRED", "TERMINATED", "ARCHIVED"] },
              },
              take: 5,
            }),
          ]);

          const expiringSoonCount = await prisma.legalContract.count({
            where: {
              companyId,
              endDate: { gte: now, lte: in30Days },
              status: { notIn: ["EXPIRED", "TERMINATED", "ARCHIVED"] },
            },
          });

          // Emit idempotent notifications for contracts expiring within 30 days
          for (const c of expiringSoon) {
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

          const linkedDocIds = Array.from(
            new Set(contracts.map((c) => c.documentId).filter((id): id is string => Boolean(id)))
          );
          const linkedDocs = linkedDocIds.length
            ? await prisma.document.findMany({
                where: { id: { in: linkedDocIds }, companyId },
                select: { id: true, name: true },
              })
            : [];
          const docNameMap = new Map(linkedDocs.map((d) => [d.id, d.name]));

          const enrichedContracts = contracts.map((c) => {
            const linkedDocumentName = c.documentId ? docNameMap.get(c.documentId) || null : null;
            const documentDownloadUrl = c.documentId
              ? `/api/admin/documents/${c.documentId}/download?mode=view`
              : c.documentUrl || null;
            if (c.signatureHash) {
              const verification = verifyContractSignature(c);
              return {
                ...c,
                linkedDocumentName,
                documentDownloadUrl,
                signatureVerified: verification.verified,
                signatureVerificationReason: verification.reason || null,
              };
            }
            return {
              ...c,
              linkedDocumentName,
              documentDownloadUrl,
              signatureVerified: false,
              signatureVerificationReason: null,
            };
          });

          return formatResponse(
            true,
            {
              contracts: enrichedContracts,
              expiringSoonCount,
              meta: {
                page,
                limit,
                total,
                totalPages: Math.max(1, Math.ceil(total / limit)),
              },
            },
            "Contracts retrieved",
            200
          );
    } catch (error: any) {
    console.error("Contracts GET error:", error);
    return formatResponse(false, null, "Failed to load contracts", 500);
  }
},
{ requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { documentId: "document", clientId: "client" } }
);

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed_body = await parseJsonBody(req, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;

          // Issue External Counterparty E-Signature Link
          if (body.action === "ISSUE_SIGNING_LINK") {
            const contractId = body.contractId;
            if (!contractId || !isValidObjectId(contractId)) {
              return formatResponse(false, null, "Valid contractId is required", 400);
            }
            const [contract, company] = await Promise.all([
              prisma.legalContract.findFirst({ where: { id: contractId, companyId } }),
              prisma.company.findUnique({ where: { id: companyId }, select: { slug: true, name: true } }),
            ]);
            if (!contract) {
              return formatResponse(false, null, "Contract not found", 404);
            }
            if (!["APPROVED", "SIGNED", "ACTIVE"].includes(contract.status)) {
              return formatResponse(
                false,
                null,
                "Contract must be APPROVED before issuing an external counterparty signing link",
                400
              );
            }

            const { rawToken, tokenHash } = generateCounterpartySigningToken();
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
            const documentHash = contract.documentHash || computeContractDocumentHash(contract);

            await prisma.legalContract.update({
              where: { id: contract.id },
              data: {
                signingTokenHash: tokenHash,
                signingTokenExpiresAt: expiresAt,
                documentHash,
              },
            });

            const signingPath = `/site/${company?.slug || companyId}/contracts/sign/${rawToken}`;

            try {
              await prisma.auditLog.create({
                data: {
                  action: "COUNTERPARTY_SIGNING_LINK_ISSUED",
                  userId: context.user!.id,
                  details: JSON.stringify({
                    companyId,
                    contractId: contract.id,
                    contractNumber: contract.contractNumber,
                    counterpartyEmail: contract.counterpartyEmail,
                    expiresAt: expiresAt.toISOString(),
                  }),
                },
              });
            } catch {}

            return formatResponse(
              true,
              {
                signingPath,
                expiresAt: expiresAt.toISOString(),
                counterpartyEmail: contract.counterpartyEmail,
              },
              "External counterparty signing link generated",
              200
            );
          }

          // Cryptographic E-Signature Verification
          if (body.action === "VERIFY_SIGNATURE") {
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
            const verification = verifyContractSignature(contract);
            return formatResponse(
              true,
              {
                contractId: contract.id,
                contractNumber: contract.contractNumber,
                verified: verification.verified,
                reason: verification.reason || null,
                documentHash: contract.documentHash || null,
                currentDocumentHash: verification.currentDocumentHash,
                signatureHash: contract.signatureHash || null,
                signerName: contract.signerName || null,
                signerEmail: contract.signerEmail || null,
                signedAt: contract.signedAt || null,
              },
              verification.verified ? "Cryptographic signature verified" : verification.reason || "Signature not verified",
              200
            );
          }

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
            documentId,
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

          let resolvedDocUrl = documentUrl || null;
          let resolvedDocFileHash: string | null = null;
          if (documentId) {
            const docRes = await resolveVaultDocumentHash(companyId, String(documentId));
            if ("error" in docRes) {
              return formatResponse(false, null, docRes.error, docRes.status);
            }
            resolvedDocUrl = docRes.viewUrl;
            resolvedDocFileHash = docRes.fileHash;
          }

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
              ...(documentId && { documentId: String(documentId) }),
              ...(resolvedDocFileHash && { documentFileHash: resolvedDocFileHash }),
              documentUrl: resolvedDocUrl,
              paymentTerms: paymentTerms || null,
              obligationsSummary: obligationsSummary || null,
              notes: notes || null,
              version: 1,
              createdById: context.user!.id,
            },
          });

          try {
            await prisma.contractRevision.create({
              data: {
                contractId: contract.id,
                companyId,
                version: 1,
                title: contract.title,
                category: contract.category,
                counterpartyName: contract.counterpartyName,
                value: contract.value,
                currency: contract.currency,
                status: contract.status,
                paymentTerms: contract.paymentTerms,
                obligationsSummary: contract.obligationsSummary,
                documentId: contract.documentId,
                documentFileHash: contract.documentFileHash,
                documentUrl: contract.documentUrl,
                changeSummary: "Initial contract draft created",
                changedById: context.user!.id,
              },
            });
          } catch {}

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
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { documentId: "document", clientId: "client" } }
);

      export const PATCH = withApiHandler(
        async (req: NextRequest, context) => {
          try {
            const companyId = context.companyId!;
            const parsed_body = await parseJsonBody(req, portalPayloadSchema);
            if (!parsed_body.success) return parsed_body.response;
            const body = parsed_body.data as any;

            const { id, status, documentId, documentUrl, notes, endDate, renewalDate, bumpVersion, signerName, signerEmail } = body;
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

            if (status === "APPROVED") {
              const sod = await checkSegregationAndThreshold({
                companyId,
                actorUserId: context.user?.id,
                actorRole: context.user?.role,
                actorPermissions: context.permissions,
                createdById: existing.createdById,
                amount: existing.value,
                kind: "CONTRACT",
              });
              if (!sod.allowed) {
                return formatResponse(false, null, sod.message, sod.status);
              }
            }

            let docPatchFields: Record<string, any> = {};
            const targetDocId = documentId ?? existing.documentId;
            if (documentId) {
              const docRes = await resolveVaultDocumentHash(companyId, String(documentId));
              if ("error" in docRes) {
                return formatResponse(false, null, docRes.error, docRes.status);
              }
              docPatchFields = {
                documentId: String(documentId),
                documentFileHash: docRes.fileHash,
                documentUrl: docRes.viewUrl,
              };
            } else if (status === "SIGNED" && targetDocId) {
              const docRes = await resolveVaultDocumentHash(companyId, String(targetDocId));
              if (!("error" in docRes)) {
                docPatchFields = {
                  documentFileHash: docRes.fileHash,
                  documentUrl: docRes.viewUrl,
                };
              }
            }

            let signatureFields: Record<string, any> = {};
            if (status === "SIGNED") {
              const resolvedSignerName = String(signerName || context.user?.name || "").trim();
              if (!resolvedSignerName) {
                return formatResponse(
                  false,
                  null,
                  "Signer name is required to execute an electronic signature",
                  400
                );
              }
              const resolvedSignerEmail = signerEmail
                ? String(signerEmail).trim()
                : context.user?.email || null;
              const signedAt = new Date();
              const signedIp =
                req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
                req.headers.get("x-real-ip") ||
                null;
              const documentHash = computeContractDocumentHash({
                ...existing,
                ...(documentUrl !== undefined && { documentUrl }),
                ...docPatchFields,
              });
              const signatureHash = computeContractSignatureDigest({
                contractId: existing.id,
                documentHash,
                signerName: resolvedSignerName,
                signerEmail: resolvedSignerEmail,
                signedAtIso: signedAt.toISOString(),
              });

              signatureFields = {
                signedAt,
                signerName: resolvedSignerName,
                signerEmail: resolvedSignerEmail,
                signedById: context.user?.id || null,
                signedIp,
                documentHash,
                signatureHash,
              };
            }

            const shouldCreateRevision = Boolean(
              bumpVersion ||
                documentId ||
                (documentUrl !== undefined && documentUrl !== existing.documentUrl) ||
                (status && status !== existing.status)
            );
            const nextVersion =
              bumpVersion || documentId || (documentUrl !== undefined && documentUrl !== existing.documentUrl)
                ? existing.version + 1
                : existing.version;

            const updated = await prisma.legalContract.update({
              where: { id },
              data: {
                ...(status && { status }),
                ...(status === "APPROVED" && { approvedById: context.user!.id }),
                ...signatureFields,
                ...(documentUrl !== undefined && { documentUrl }),
                ...docPatchFields,
                ...(notes !== undefined && { notes }),
                ...(endDate && { endDate: new Date(endDate) }),
                ...(renewalDate && { renewalDate: new Date(renewalDate) }),
                version: nextVersion,
              },
            });

            if (shouldCreateRevision) {
              try {
                await prisma.contractRevision.create({
                  data: {
                    contractId: updated.id,
                    companyId,
                    version: updated.version,
                    title: updated.title,
                    category: updated.category,
                    counterpartyName: updated.counterpartyName,
                    value: updated.value,
                    currency: updated.currency,
                    status: updated.status,
                    paymentTerms: updated.paymentTerms,
                    obligationsSummary: updated.obligationsSummary,
                    documentId: updated.documentId,
                    documentFileHash: updated.documentFileHash,
                    documentUrl: updated.documentUrl,
                    changeSummary: body.changeSummary || (status ? `Status transitioned to ${status}` : "Contract terms/document updated"),
                    changedById: context.user!.id,
                  },
                });
              } catch {}
            }

            if (status && status !== existing.status) {
              try {
                await prisma.auditLog.create({
                  data: {
                    action: status === "SIGNED" ? "CONTRACT_SIGNED_CRYPTOGRAPHICALLY" : `CONTRACT_STATUS_${status}`,
                    userId: context.user!.id,
                    details: JSON.stringify({
                      companyId,
                      contractNumber: existing.contractNumber,
                      previousStatus: existing.status,
                      newStatus: status,
                      ...(status === "SIGNED" && {
                        signerName: signatureFields.signerName,
                        signerEmail: signatureFields.signerEmail,
                        signedIp: signatureFields.signedIp,
                        documentHash: signatureFields.documentHash,
                        signatureHash: signatureFields.signatureHash,
                      }),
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
    { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { documentId: "document", clientId: "client" } }
);
