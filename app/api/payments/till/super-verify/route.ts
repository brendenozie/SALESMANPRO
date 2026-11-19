import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { TillPaymentService } from "@/lib/payments/tillService";
import { getAuthSession } from "@/lib/auth";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const tillSuperVerifySchema = z
  .object({
    orderId: objectIdSchema.optional(),
    subscriptionId: objectIdSchema.optional(),
    authoritativeStatementRef: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((d) => Boolean(d.orderId || d.subscriptionId), {
    message: "Either orderId or subscriptionId is required",
  });

export async function POST(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const session = await getAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const user = session.user as any;
    const role = (user.role || "").toUpperCase();

    // Strictly restricted to SUPER_ADMIN
    if (role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Super Administrator privileges strictly required for final payment verification" },
        { status: 403 },
      );
    }

    const parsedBody = await parseJsonBody(req, tillSuperVerifySchema);
    if (!parsedBody.success) return parsedBody.response;
    const { orderId, subscriptionId, authoritativeStatementRef, notes } = parsedBody.data;

    const result = await TillPaymentService.superAdminVerifyPayment({
      orderId,
      subscriptionId,
      superAdminUserId: user.id,
      superAdminName: user.name || user.email || "Super Admin",
      authoritativeStatementRef,
      notes,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("[TILL_SUPER_VERIFY_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to verify Till payment" },
      { status: 400 },
    );
  }
}
