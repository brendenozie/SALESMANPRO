import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { TillPaymentService } from "@/lib/payments/tillService";
import { getAuthSession } from "@/lib/auth";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { PLATFORM_APPROVAL_ONLY } from "@/lib/subscriptions/approval";

const tillRejectSchema = z
  .object({
    orderId: objectIdSchema.optional(),
    subscriptionId: objectIdSchema.optional(),
    reason: z.string().trim().max(1000).optional(),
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

    if (role !== "ADMIN" && role !== "SUPER_ADMIN" && role !== "GHUBA_ADMIN") {
      return NextResponse.json(
        { success: false, error: "Forbidden: Admin privileges required to reject payments" },
        { status: 403 },
      );
    }

    const parsedBody = await parseJsonBody(req, tillRejectSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { orderId, subscriptionId, reason } = parsedBody.data;

    const isPlatformAdmin = role === "SUPER_ADMIN" || role === "GHUBA_ADMIN";
    if (!isPlatformAdmin && !user.companyId) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Store context required" },
        { status: 403 },
      );
    }

    const result = await TillPaymentService.rejectPayment({
      orderId,
      subscriptionId,
      reviewerUserId: user.id,
      reason: reason || "Payment could not be verified against receiving account statement.",
      expectedCompanyId: isPlatformAdmin ? undefined : user.companyId,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    if (String(err?.message || "").includes("FORBIDDEN_PLATFORM_SUBSCRIPTION")) {
      return NextResponse.json({ success: false, error: PLATFORM_APPROVAL_ONLY }, { status: 403 });
    }
    if (String(err?.message || "").includes("FORBIDDEN_CROSS_TENANT_ORDER")) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Order does not belong to your store" },
        { status: 403 },
      );
    }
    console.error("[TILL_REJECT_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to reject payment" },
      { status: 400 },
    );
  }
}
