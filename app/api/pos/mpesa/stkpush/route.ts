import { NextRequest, NextResponse } from 'next/server';
import { initiateStkPush } from '@/lib/pos/mpesaService';
import { withApiHandler } from '@/lib/hooks/withApiHandler';

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const parsedBody = await parseJsonBody(req, posBodySchema);
      if (!parsedBody.success) return parsedBody.response;
      const body = parsedBody.data as any;
      const { companyId: requestedCompanyId, phone, amount, accountReference, transactionDesc } = body;
      const companyId = context.companyId || requestedCompanyId;

      if (!companyId || !phone || !amount) {
        return NextResponse.json(
          { success: false, error: 'companyId, phone, and amount are required.' },
          { status: 400 }
        );
      }
      if (context.companyId && requestedCompanyId && requestedCompanyId !== context.companyId) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Cross-tenant STK push denied.' },
          { status: 403 }
        );
      }

      const result = await initiateStkPush({
        companyId,
        phone,
        amount: Number(amount),
        accountReference,
        transactionDesc,
      });

      if (!result.success) {
        return NextResponse.json(result, { status: 400 });
      }

      return NextResponse.json(result, { status: 200 });
    } catch (error: any) {
      console.error('[API pos/mpesa/stkpush] error:', error);
      return NextResponse.json(
        { success: false, error: 'Internal server error' },
        { status: 500 }
      );
    }
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true, requiredPermissions: ["pos.access", "pos.create_sale", "orders.create", "finance.transactions", "services.manage"],
  }
);
