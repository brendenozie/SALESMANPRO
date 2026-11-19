import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { TillPaymentService } from "@/lib/payments/tillService";
import { getAuthSession } from "@/lib/auth";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const tillSubmitSchema = z
  .object({
    orderId: objectIdSchema.optional(),
    subscriptionId: objectIdSchema.optional(),
    customerPhone: z.string().trim().max(30).optional(),
    mpesaReceiptCode: z.string().trim().min(4, "mpesaReceiptCode is required").max(40),
    amountPaid: z.coerce.number().finite().nonnegative().optional(),
  })
  .refine((d) => Boolean(d.orderId || d.subscriptionId), {
    message: "Missing required fields: mpesaReceiptCode and (orderId or subscriptionId)",
  });

export async function POST(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const session = await getAuthSession();
    const parsedBody = await parseJsonBody(req, tillSubmitSchema);
    if (!parsedBody.success) return parsedBody.response;

    const { orderId, subscriptionId, customerPhone, mpesaReceiptCode, amountPaid } = parsedBody.data;

    const result = await TillPaymentService.submitCustomerPayment({
      orderId,
      subscriptionId,
      customerPhone: customerPhone || session?.user?.phone || "",
      mpesaReceiptCode,
      amountPaid: Number(amountPaid || 0),
      submittedByUserId: session?.user?.id || null,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("[TILL_SUBMIT_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to submit Till payment code" },
      { status: 400 },
    );
  }
}
