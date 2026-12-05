/**
 * lib/finance/accountingEngine.ts
 *
 * Pure double-entry accounting, trial balance, budget utilization,
 * and contract lifecycle validation helpers for Finance & Legal.
 */

import crypto from "crypto";

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";

export interface JournalLineInput {
  accountId: string;
  description?: string;
  debit: number;
  credit: number;
}

export function roundMoney(val: number): number {
  if (!Number.isFinite(val) || isNaN(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Validates double-entry journal lines:
 * - At least 2 lines
 * - Each line has non-negative debit/credit and not both > 0
 * - Total debits equal total credits (within 0.01 rounding tolerance) and > 0
 */
export function validateJournalLines(lines: JournalLineInput[]): {
  valid: boolean;
  totalDebit: number;
  totalCredit: number;
  error?: string;
} {
  if (!Array.isArray(lines) || lines.length < 2) {
    return {
      valid: false,
      totalDebit: 0,
      totalCredit: 0,
      error: "A double-entry journal must contain at least 2 lines.",
    };
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.accountId) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} is missing an accountId.`,
      };
    }

    const debit = roundMoney(Number(line.debit || 0));
    const credit = roundMoney(Number(line.credit || 0));

    if (debit < 0 || credit < 0) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} cannot have negative debit or credit amounts.`,
      };
    }

    if (debit === 0 && credit === 0) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} must have a non-zero debit or credit.`,
      };
    }

    if (debit > 0 && credit > 0) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} cannot have both debit and credit > 0.`,
      };
    }

    totalDebit = roundMoney(totalDebit + debit);
    totalCredit = roundMoney(totalCredit + credit);
  }

  if (totalDebit <= 0) {
    return {
      valid: false,
      totalDebit,
      totalCredit,
      error: "Journal entry total must be greater than zero.",
    };
  }

  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    return {
      valid: false,
      totalDebit,
      totalCredit,
      error: `Unbalanced journal entry: Debits (${totalDebit}) must equal Credits (${totalCredit}).`,
    };
  }

  return { valid: true, totalDebit, totalCredit };
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  debitTotal: number;
  creditTotal: number;
  netBalance: number;
  debitBalance: number;
  creditBalance: number;
}

/**
 * Computes Trial Balance from Chart of Accounts + posted JournalLines.
 * ASSET & EXPENSE are debit-normal; LIABILITY, EQUITY, REVENUE are credit-normal.
 */
export function computeTrialBalance(
  accounts: { id: string; code: string; name: string; type: string; openingBalance: number }[],
  postedLines: { accountId: string; debit: number; credit: number }[]
): {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
} {
  const agg = new Map<string, { debit: number; credit: number }>();
  for (const line of postedLines) {
    const cur = agg.get(line.accountId) || { debit: 0, credit: 0 };
    cur.debit = roundMoney(cur.debit + Number(line.debit || 0));
    cur.credit = roundMoney(cur.credit + Number(line.credit || 0));
    agg.set(line.accountId, cur);
  }

  let totalDebit = 0;
  let totalCredit = 0;

  const rows: TrialBalanceRow[] = accounts.map((acc) => {
    const type = (acc.type || "ASSET") as AccountType;
    const isDebitNormal = type === "ASSET" || type === "EXPENSE";
    const sums = agg.get(acc.id) || { debit: 0, credit: 0 };
    const opening = roundMoney(Number(acc.openingBalance || 0));

    const debitTotal = roundMoney(sums.debit + (isDebitNormal && opening > 0 ? opening : 0));
    const creditTotal = roundMoney(sums.credit + (!isDebitNormal && opening > 0 ? opening : 0));
    const net = roundMoney(debitTotal - creditTotal);

    const debitBalance = net > 0 ? net : 0;
    const creditBalance = net < 0 ? Math.abs(net) : 0;

    totalDebit = roundMoney(totalDebit + debitBalance);
    totalCredit = roundMoney(totalCredit + creditBalance);

    return {
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      type,
      debitTotal,
      creditTotal,
      netBalance: net,
      debitBalance,
      creditBalance,
    };
  });

  return {
    rows,
    totalDebit,
    totalCredit,
    isBalanced: Math.abs(totalDebit - totalCredit) <= 0.01,
  };
}

export const ALLOWED_CONTRACT_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["INTERNAL_REVIEW", "LEGAL_REVIEW", "ARCHIVED"],
  INTERNAL_REVIEW: ["DRAFT", "LEGAL_REVIEW", "APPROVED", "ARCHIVED"],
  LEGAL_REVIEW: ["INTERNAL_REVIEW", "APPROVED", "DRAFT", "ARCHIVED"],
  APPROVED: ["SIGNED", "ACTIVE", "DRAFT"],
  SIGNED: ["ACTIVE", "TERMINATED", "EXPIRED"],
  ACTIVE: ["RENEWAL_PENDING", "EXPIRED", "TERMINATED", "ARCHIVED"],
  RENEWAL_PENDING: ["ACTIVE", "EXPIRED", "TERMINATED"],
  EXPIRED: ["RENEWAL_PENDING", "ARCHIVED"],
  TERMINATED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function isValidContractTransition(fromStatus: string, toStatus: string): boolean {
  if (fromStatus === toStatus) return true;
  const allowed = ALLOWED_CONTRACT_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export interface ContractHashInput {
  id: string;
  contractNumber: string;
  title: string;
  counterpartyName: string;
  value: number;
  currency: string;
  paymentTerms?: string | null;
  obligationsSummary?: string | null;
  documentId?: string | null;
  documentFileHash?: string | null;
  documentUrl?: string | null;
  version: number;
}

export function computeContractDocumentHash(contract: ContractHashInput): string {
  const canonical = JSON.stringify({
    id: contract.id,
    contractNumber: contract.contractNumber,
    title: contract.title,
    counterpartyName: contract.counterpartyName,
    value: roundMoney(Number(contract.value || 0)),
    currency: contract.currency || "KES",
    paymentTerms: contract.paymentTerms || "",
    obligationsSummary: contract.obligationsSummary || "",
    documentId: contract.documentId || "",
    documentFileHash: contract.documentFileHash || "",
    documentUrl: contract.documentUrl || "",
    version: contract.version || 1,
  });
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

function getESignSecret(): string {
  return process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || "salesmanpro-esign-integrity-key";
}

export function computeContractSignatureDigest(input: {
  contractId: string;
  documentHash: string;
  signerName: string;
  signerEmail?: string | null;
  signedAtIso: string;
}): string {
  const payload = [
    input.contractId,
    input.documentHash,
    input.signerName.trim(),
    (input.signerEmail || "").trim().toLowerCase(),
    input.signedAtIso,
  ].join("|");
  return crypto.createHmac("sha256", getESignSecret()).update(payload, "utf8").digest("hex");
}

export function verifyContractSignature(
  contract: ContractHashInput & {
    signedAt?: Date | string | null;
    signerName?: string | null;
    signerEmail?: string | null;
    documentHash?: string | null;
    signatureHash?: string | null;
  }
): { verified: boolean; reason?: string; currentDocumentHash: string } {
  const currentDocumentHash = computeContractDocumentHash(contract);
  if (!contract.signatureHash || !contract.documentHash || !contract.signedAt || !contract.signerName) {
    return {
      verified: false,
      reason: "Missing cryptographic signature metadata",
      currentDocumentHash,
    };
  }

  if (contract.documentHash !== currentDocumentHash) {
    return {
      verified: false,
      reason: "Contract terms or document changed after signing (hash mismatch)",
      currentDocumentHash,
    };
  }

  const signedAtIso =
    contract.signedAt instanceof Date
      ? contract.signedAt.toISOString()
      : new Date(contract.signedAt).toISOString();

  const expected = computeContractSignatureDigest({
    contractId: contract.id,
    documentHash: contract.documentHash,
    signerName: contract.signerName,
    signerEmail: contract.signerEmail,
    signedAtIso,
  });

  const match =
    expected.length === contract.signatureHash.length &&
    crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(contract.signatureHash, "hex"));

  return match
    ? { verified: true, currentDocumentHash }
    : { verified: false, reason: "Signature digest verification failed", currentDocumentHash };
}

export function generateCounterpartySigningToken(): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
  return { rawToken, tokenHash };
}

export function hashSigningToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}
