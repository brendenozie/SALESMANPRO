import { NextRequest, NextResponse } from 'next/server';
import { getStkTransactionStatus } from '@/lib/pos/mpesaService';
import { withApiHandler } from '@/lib/hooks/withApiHandler';

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const { searchParams } = new URL(req.url);
      const checkoutRequestId = searchParams.get('checkoutRequestId');

      if (!checkoutRequestId) {
        return NextResponse.json(
          { success: false, error: 'checkoutRequestId is required.' },
          { status: 400 }
        );
      }

      const transaction = await getStkTransactionStatus(
        checkoutRequestId,
        context.companyId || undefined
      );

      if (!transaction) {
        return NextResponse.json(
          { success: false, error: 'Transaction not found or expired.' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        transaction,
      });
    } catch (error: any) {
      console.error('[API pos/mpesa/status] error:', error);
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
