import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { handleDarajaWebhookCallback } from '@/lib/pos/mpesaService';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const parsedBody = await parseJsonBody(req, posBodySchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const callbackSecret = process.env.MPESA_CALLBACK_SECRET;
    if (callbackSecret) {
      const signature = req.headers.get('x-callback-signature') || '';
      const expected = crypto.createHmac('sha256', callbackSecret).update(JSON.stringify(body)).digest('hex');
      const sigBuf = Buffer.from(signature, 'utf8');
      const expBuf = Buffer.from(expected, 'utf8');
      if (!signature || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        console.warn('[POS_MPESA_CALLBACK_REJECTED] Missing or invalid signature');
        return NextResponse.json({ success: false, error: 'Invalid callback signature' }, { status: 401 });
      }
    }

    console.log('[M-Pesa Webhook Callback Received]:', JSON.stringify(body));

    const result = await handleDarajaWebhookCallback(body);

    return NextResponse.json({
      ResultCode: 0,
      ResultDesc: result.success ? 'Accepted' : 'Acknowledged with warning',
    });
  } catch (error: any) {
    console.error('[API pos/mpesa/callback] error:', error);
    // Safaricom expects a 200 HTTP code acknowledging receipt
    return NextResponse.json({
      ResultCode: 0,
      ResultDesc: 'Received',
    });
  }
}
