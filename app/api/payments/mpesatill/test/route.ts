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
      const { mpesaConsumerKey, mpesaConsumerSecret, sandbox } = parsedBody.data as any;
      const key = mpesaConsumerKey ?? process.env.MPESA_CONSUMER_KEY;
      const secret = mpesaConsumerSecret ?? process.env.MPESA_CONSUMER_SECRET;
      const useSandbox = sandbox ?? process.env.MPESA_USE_SANDBOX === "true";

      if (!key || !secret) return jsonResponse({ ok: false, error: "Daraja consumer key/secret missing" }, 400);

      const base = useSandbox ? "https://sandbox.safaricom.co.ke" : "https://api.safaricom.co.ke";
      const url = `${base}/oauth/v1/generate?grant_type=client_credentials`;

      const res = await fetchWithTimeout(
        url,
        {
          method: "GET",
          headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
        },
        8000,
      );

      if (!res.ok) return jsonResponse({ ok: false, status: res.status, data: res.data }, 401);

      return jsonResponse({ ok: true, token: res.data });
    } catch (err: any) {
      Sentry.captureException(err);
      return jsonResponse({ ok: false, error: "M-Pesa Till credential test failed" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company", "settings.store"] },
);
