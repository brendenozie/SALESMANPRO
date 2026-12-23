/**
 * lib/payments/mpesaPrompt.ts
 *
 * Every M-Pesa prompt we send is recorded here, and only that record plus Safaricom's own answer
 * settle a payment. A callback is a hint to go and ask: anyone can send one, so its ids, amount
 * and result are never used.
 */
import prisma from "@/server/db/prismadb";
import { queryMpesaStkStatus } from "@/lib/payments/mpesa";
import { getPlatformMpesaCredentials, type MpesaCredentials } from "@/lib/payments/resolver";
import { decryptSecret } from "@/lib/payments/decrypt";

/** Not final answers: still processing, or no result yet. */
const UNDECIDED_CODES = new Set(["", "4999"]);

export interface SafaricomAnswer {
  status: "PAID" | "FAILED" | "PENDING";
  code?: string;
  reason?: string;
}

/** Asks Safaricom about a prompt. Anything short of a final answer is PENDING. */
export async function askSafaricom(
  checkoutRequestId: string,
  { credentials, attempts = 1 }: { credentials?: MpesaCredentials[]; attempts?: number } = {},
): Promise<SafaricomAnswer> {
  const accounts = credentials ?? [getPlatformMpesaCredentials()];
  for (let i = 1; accounts.length > 0; i++) {
    for (const account of accounts) {
      try {
        const answer = await queryMpesaStkStatus(checkoutRequestId, account);
        if (answer.status !== "PENDING" && !UNDECIDED_CODES.has(answer.resultCode ?? "")) {
          return { status: answer.status, code: answer.resultCode, reason: answer.resultDesc };
        }
      } catch (err: any) {
        console.warn("[MPESA_CHECK_WARN]", err?.message);
      }
    }
    if (i >= attempts) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { status: "PENDING" };
}

/** Call right after Safaricom accepts a prompt. Never pass an amount or shortcode a caller chose freely. */
export async function recordMpesaPrompt(
  response: { ResponseCode?: string; CheckoutRequestID?: string; MerchantRequestID?: string } | null | undefined,
  { shortcode, amount }: { shortcode: string; amount: number },
) {
  const checkoutRequestId = response?.CheckoutRequestID;
  if (!checkoutRequestId || response?.ResponseCode !== "0") return;
  try {
    const known = await prisma.mpesaPrompt.findFirst({ where: { checkoutRequestId }, select: { id: true } });
    if (known) return;
    await prisma.mpesaPrompt.create({
      data: {
        checkoutRequestId,
        merchantRequestId: response.MerchantRequestID || null,
        shortcode: String(shortcode),
        amount,
        settledAt: null, // written, because MongoDB's null filter skips a field that was never set
      },
    });
  } catch (err) {
    // The prompt is already on the customer's phone. Without this record it needs confirming by hand.
    console.error("[MPESA_PROMPT_NOT_RECORDED]", checkoutRequestId, err);
  }
}

/** The accounts a shortcode belongs to: the platform's, or the stores that set it up as their own. */
async function accountsFor(shortcode: string): Promise<MpesaCredentials[]> {
  const platform = getPlatformMpesaCredentials();
  const accounts: MpesaCredentials[] = platform.shortcode === shortcode ? [platform] : [];
  if (process.env.MPESA_SHORTCODE === shortcode && platform.shortcode !== shortcode) {
    accounts.push({
      ...platform,
      shortcode,
      consumerKey: process.env.MPESA_CONSUMER_KEY || "",
      consumerSecret: process.env.MPESA_CONSUMER_SECRET || "",
      passkey: process.env.MPESA_PASSKEY || process.env.MPESA_PASS_KEY || "",
      baseUrl: process.env.MPESA_BASE_URL || platform.baseUrl,
    });
  }
  const stores = await prisma.paymentSettings.findMany({
    where: { mpesaShortcode: shortcode, isMpesaEnabled: true },
    take: 5,
  });
  for (const s of stores) {
    const consumerSecret = s.mpesaSecret_encrypted
      ? decryptSecret(s.mpesaSecret_encrypted, s.mpesaSecret_iv, s.mpesaSecret_tag)
      : s.mpesaConsumerSecret;
    if (!s.mpesaConsumerKey || !consumerSecret) continue;
    accounts.push({
      consumerKey: s.mpesaConsumerKey,
      consumerSecret,
      shortcode,
      passkey: s.mpesaPasskey || "",
      baseUrl: process.env.MPESA_BASE_URL || "https://api.safaricom.co.ke",
    } as MpesaCredentials);
  }
  return accounts;
}

export type ConfirmedPrompt = {
  checkoutRequestId: string;
  merchantRequestId: string | null;
  amount: number;
  receipt: string | null;
  phone: string | null;
  paid: boolean;
  code: number;
  reason: string;
};

export type PromptOutcome =
  | { status: "UNKNOWN" | "PENDING" | "ALREADY_SETTLED" }
  | { status: "ANSWERED"; prompt: ConfirmedPrompt };

/**
 * Confirms a prompt and hands the answer to `apply` once. If `apply` throws or returns false
 * (nothing matched yet), the prompt stays open and is asked about again.
 */
export async function settleMpesaPrompt(
  checkoutRequestId: string | undefined,
  hint: { receipt?: string; phone?: string },
  apply: (prompt: ConfirmedPrompt) => Promise<boolean>,
  { attempts = 1 }: { attempts?: number } = {},
): Promise<PromptOutcome> {
  if (!checkoutRequestId) return { status: "UNKNOWN" };
  const prompt = await prisma.mpesaPrompt.findFirst({ where: { checkoutRequestId: String(checkoutRequestId) } });
  if (!prompt) return { status: "UNKNOWN" };
  if (prompt.settledAt) return { status: "ALREADY_SETTLED" };

  const receipt = hint.receipt || prompt.receipt;
  const phone = hint.phone || prompt.phone;
  const answer = await askSafaricom(prompt.checkoutRequestId, {
    credentials: await accountsFor(prompt.shortcode),
    attempts,
  });
  if (answer.status === "PENDING") {
    if (hint.receipt || hint.phone) await prisma.mpesaPrompt.update({ where: { id: prompt.id }, data: { receipt, phone } });
    return { status: "PENDING" };
  }

  // Two callbacks may arrive together. Only one may apply the answer.
  const claim = await prisma.mpesaPrompt.updateMany({
    where: { id: prompt.id, settledAt: null },
    data: { settledAt: new Date(), outcome: answer.status, receipt, phone },
  });
  if (claim.count === 0) return { status: "ALREADY_SETTLED" };

  const confirmed: ConfirmedPrompt = {
    checkoutRequestId: prompt.checkoutRequestId,
    merchantRequestId: prompt.merchantRequestId,
    amount: prompt.amount,
    receipt,
    phone,
    paid: answer.status === "PAID",
    code: Number(answer.code) || 0,
    reason: answer.reason || "",
  };
  const reopen = () => prisma.mpesaPrompt.update({ where: { id: prompt.id }, data: { settledAt: null } });
  try {
    if (!(await apply(confirmed))) await reopen();
  } catch (err) {
    await reopen();
    throw err;
  }
  return { status: "ANSWERED", prompt: confirmed };
}

/** Marks a prompt settled by a caller that keeps its own record of the payment. */
export async function closeMpesaPrompt(checkoutRequestId: string, outcome: string) {
  await prisma.mpesaPrompt.updateMany({
    where: { checkoutRequestId, settledAt: null },
    data: { settledAt: new Date(), outcome },
  });
}
