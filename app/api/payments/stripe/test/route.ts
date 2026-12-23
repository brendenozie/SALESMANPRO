import { jsonResponse } from "@/lib/apiResponse";
import { fetchWithTimeout } from "@/lib/fetchSafe";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const credentialPayloadSchema = z.object({}).passthrough();
import * as Sentry from "@sentry/nextjs";

export const POST = withApiHandler(
  async (req: Request) => {
    try {
      const parsedBody = await parseJsonBody(req, credentialPayloadSchema);
          if (!parsedBody.success) return parsedBody.response;
          const body = parsedBody.data as any;
      const secret = body.stripeSecretKey ?? (process.env.STRIPE_SECRET || process.env.STRIPE_SECRET_KEY);
      if (!secret) return jsonResponse({ ok: false, error: "Missing Stripe secret key" }, 400);

      // Use Stripe Account endpoint for validation
      const url = "https://api.stripe.com/v1/account";
      const res = await fetchWithTimeout(
        url,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${secret}`,
          },
        },
        8000,
      );

      if (!res.ok) {
        return jsonResponse({ ok: false, status: res.status, data: res.data }, 401);
      }

      return jsonResponse({ ok: true, data: res.data });
    } catch (err: any) {
      Sentry.captureException(err);
      return jsonResponse({ ok: false, error: "Stripe credential test failed" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company", "settings.store"] },
);
