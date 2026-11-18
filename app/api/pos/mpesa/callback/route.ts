import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { handleDarajaWebhookCallback } from '@/lib/pos/mpesaService';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const callbackSecret = process.env.MPESA_CALLBACK_SECRET;
    if (callbackSecret) {
      const signature = req.headers.get('x-callback-signature') || '';
      const expected = crypto.createHmac('sha256', callbackSecret).update(JSON.stringify(body)).digest('hex');
      if (signature && signature !== expected) {
        console.warn('[POS_MPESA_CALLBACK_WARN] Signature mismatch');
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
