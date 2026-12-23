import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { getPlatformPaystackCredentials } from "@/lib/payments/resolver";
import { getCorsHeaders } from "@/lib/cors";

// ---------------------------
// GLOBAL CORS HEADERS
// ---------------------------
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

function withCors(json: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

// ---------------------------
// OPTIONS (PRE-FLIGHT)
// ---------------------------
export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

const subscribeSchema = z.object({
  planId: objectIdSchema,
  amount: z.coerce.number().positive("Amount must be positive").optional(),
  currency: z.string().trim().default("KES"),
  billingPeriod: z.string().trim().optional(),
  monthsPaidFor: z.coerce.number().int().min(1).max(120).optional(),
  yearsPaidFor: z.coerce.number().int().min(0).max(10).optional(),
});

    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const parsed = await parseJsonBody(req, subscribeSchema);
          if (!parsed.success) {
      return parsed.response;
    }

          const { planId, amount, currency, billingPeriod, monthsPaidFor, yearsPaidFor } = parsed.data;

      const company = await prisma.company.findUnique({
                where: { id: companyId },
                include: { user: true },
              });

            if (!company) return withCors({ error: "Company not found" }, 404);

            const plan = await prisma.plan.findUnique({ where: { id: planId } });
            if (!plan) return withCors({ error: "Plan not found" }, 404);

            const paystackCreds = getPlatformPaystackCredentials();
            const PAYSTACK_SECRET = paystackCreds.secretKey;

            if (!PAYSTACK_SECRET) {
              return withCors({ error: "Missing Paystack secret key on server" }, 500);
            }

            const email = company.user?.email || context.user?.email;
            if (!email) return withCors({ error: "Email missing" }, 400);

            const authoritativeAmount = amount || Number((plan as any).price || 0) * 100;
            if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
              return withCors({ error: "Invalid subscription amount" }, 400);
            }

            // 1. Create customer
            await fetch("https://api.paystack.co/customer", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${PAYSTACK_SECRET}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ email }),
            });

            // 2. Initialize Transaction
            const paymentRes = await fetch("https://api.paystack.co/transaction/initialize", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${PAYSTACK_SECRET}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                email,
                amount: authoritativeAmount,
                currency,
                metadata: { companyId, planId, billingPeriod, monthsPaidFor, yearsPaidFor },
              }),
            });

      const data = await paymentRes.json();

        if (!paymentRes.ok) {
          return withCors({ error: "Payment initialization failed" }, 400);
        }

        return withCors({ data });
      } catch (error) {
        console.error("[PAYMENTS_SUBSCRIBE_ERROR]", error);
        return withCors({ error: "Server Error" }, 500);
      }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company", "settings.store"] }
);
