import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { findCompanyCached } from "@/lib/company-fetcher";
import {
  computeContractDocumentHash,
  computeContractSignatureDigest,
  hashSigningToken,
} from "@/lib/finance/accountingEngine";

const signBodySchema = z.object({
  signerName: z.string().trim().min(2, "Full legal name is required"),
  signerEmail: z.string().trim().email("Valid email is required").optional().or(z.literal("")),
  consent: z.literal(true, { errorMap: () => ({ message: "You must accept the electronic signature consent" }) }),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string; token: string }> }
) {
  try {
    const { slug, token } = await context.params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) {
      return formatResponse(false, null, "Organization not found", 404);
    }

    const tokenHash = hashSigningToken(token);
    const contract = await prisma.legalContract.findFirst({
      where: { companyId: company.id, signingTokenHash: tokenHash },
      select: {
        id: true,
        contractNumber: true,
        title: true,
        category: true,
        counterpartyName: true,
        counterpartyEmail: true,
        value: true,
        currency: true,
        status: true,
        startDate: true,
        endDate: true,
        paymentTerms: true,
        obligationsSummary: true,
        version: true,
        signedAt: true,
        signerName: true,
        counterpartySignedAt: true,
        counterpartySignerName: true,
        signingTokenExpiresAt: true,
      },
    });

    if (!contract) {
      return formatResponse(false, null, "Invalid or already-used signing link", 404);
    }

    if (contract.signingTokenExpiresAt && new Date(contract.signingTokenExpiresAt) < new Date()) {
      return formatResponse(false, null, "This signing link has expired", 410);
    }

    return formatResponse(
      true,
      {
        companyName: company.name,
        contract,
      },
      "Contract ready for signature",
      200
    );
  } catch (error) {
    console.error("Counterparty sign GET error:", error);
    return formatResponse(false, null, "Failed to load contract for signing", 500);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string; token: string }> }
) {
  try {
    const { slug, token } = await context.params;
    const company = await findCompanyCached(slug, "lean");
    if (!company) {
      return formatResponse(false, null, "Organization not found", 404);
    }

    const parsed = await parseJsonBody(req, signBodySchema);
    if (!parsed.success) return parsed.response;
    const { signerName, signerEmail } = parsed.data;

    const tokenHash = hashSigningToken(token);
    const contract = await prisma.legalContract.findFirst({
      where: { companyId: company.id, signingTokenHash: tokenHash },
    });

    if (!contract) {
      return formatResponse(false, null, "Invalid or already-used signing link", 404);
    }

    if (contract.signingTokenExpiresAt && new Date(contract.signingTokenExpiresAt) < new Date()) {
      return formatResponse(false, null, "This signing link has expired", 410);
    }

    const signedAt = new Date();
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      null;

    const documentHash = contract.documentHash || computeContractDocumentHash(contract);
    const counterpartySignatureHash = computeContractSignatureDigest({
      contractId: contract.id,
      documentHash,
      signerName,
      signerEmail: signerEmail || contract.counterpartyEmail || null,
      signedAtIso: signedAt.toISOString(),
    });

    const nextStatus =
      contract.approvedById || contract.signedAt ? "SIGNED" : contract.status;

    const updated = await prisma.legalContract.update({
      where: { id: contract.id },
      data: {
        status: nextStatus,
        documentHash,
        counterpartySignedAt: signedAt,
        counterpartySignerName: signerName,
        counterpartySignerEmail: signerEmail || contract.counterpartyEmail || null,
        counterpartySignedIp: ip,
        counterpartySignatureHash,
        signingTokenHash: null, // single-use token invalidated
        signingTokenExpiresAt: null,
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          action: "COUNTERPARTY_CONTRACT_SIGNED",
          details: JSON.stringify({
            companyId: company.id,
            contractId: contract.id,
            contractNumber: contract.contractNumber,
            counterpartySignerName: signerName,
            counterpartySignerEmail: signerEmail || contract.counterpartyEmail || null,
            ip,
            documentHash,
            counterpartySignatureHash,
          }),
        },
      });
    } catch {}

    return formatResponse(
      true,
      {
        contractNumber: updated.contractNumber,
        status: updated.status,
        counterpartySignedAt: updated.counterpartySignedAt,
        documentHash,
        counterpartySignatureHash,
      },
      "Contract signed and attested",
      200
    );
  } catch (error) {
    console.error("Counterparty sign POST error:", error);
    return formatResponse(false, null, "Failed to record counterparty signature", 500);
  }
}
