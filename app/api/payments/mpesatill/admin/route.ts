import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { TillPaymentService } from "@/lib/payments/tillService";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { PLATFORM_APPROVAL_ONLY } from "@/lib/subscriptions/approval";

const mpesaTillAdminSchema = z
  .object({
    reference: z.string().trim().max(120).optional(),
    orderId: objectIdSchema.optional(),
    subscriptionId: objectIdSchema.optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((d) => Boolean(d.reference || d.orderId || d.subscriptionId), {
    message: "Reference and orderId/subscriptionId are required",
  });

export async function POST(req: Request) {
  try {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

    const session = await getAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const role = ((session.user as any)?.role || "").toUpperCase();
    if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, message: "Forbidden: Admin privileges required" },
        { status: 403 },
      );
    }

    const parsedBody = await parseJsonBody(req, mpesaTillAdminSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { reference, orderId, subscriptionId, notes } = parsedBody.data;

    // If SUPER_ADMIN, perform direct authoritative verification.
    // If ADMIN, perform stage 1 confirmation.
    if (role === "SUPER_ADMIN") {
      const result = await TillPaymentService.superAdminVerifyPayment({
        orderId,
        subscriptionId,
        superAdminUserId: session.user.id,
        superAdminName: session.user.name || session.user.email || "Super Admin",
        authoritativeStatementRef: reference,
        notes,
      });
      return NextResponse.json(result);
    } else {
      const userCompanyId = (session.user as any)?.companyId;
      if (!userCompanyId) {
        return NextResponse.json(
          { success: false, message: "Forbidden: Store context required" },
          { status: 403 },
        );
      }
      const result = await TillPaymentService.adminConfirmPayment({
        orderId,
        subscriptionId,
        adminUserId: session.user.id,
        adminName: session.user.name || session.user.email || "Store Admin",
        notes,
        expectedCompanyId: userCompanyId,
      });
      return NextResponse.json(result);
    }
  } catch (err: any) {
    if (String(err?.message || "").includes("FORBIDDEN_PLATFORM_SUBSCRIPTION")) {
      return NextResponse.json({ success: false, message: PLATFORM_APPROVAL_ONLY }, { status: 403 });
    }
    if (String(err?.message || "").includes("FORBIDDEN_CROSS_TENANT_ORDER")) {
      return NextResponse.json(
        { success: false, message: "Forbidden: Order does not belong to your store" },
        { status: 403 },
      );
    }
    console.error("Till confirm error:", err);
    return NextResponse.json(
      { success: false, message: "Server error" },
      { status: 500 },
    );
  }
}