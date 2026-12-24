import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { getStorePaymentTransactions } from "@/lib/payments/reportingService";

export type PaymentStatus = "INITIATED" | "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED";
export type PaymentOption =
  | "cod"
  | "pickupatshop"
  | "mpesa"
  | "card"
  | "paystack"
  | "ghuba"
  | "stripe"
  | "paypal"
  | "cash"
  | "split"
  | "pending";

export interface OrderPayment {
  id: string;
  trackingNumber: string;
  customerName: string;
  companyId: string;
  totalFinalPrice: number;
  paymentOption: PaymentOption;
  paymentStatus: PaymentStatus;
  date: string;
  grossAmount?: number;
  feeAmount?: number;
  netAmount?: number;
  channel?: string;
  provider?: string;
}

    export const GET = withApiHandler(
      async (request: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          const { searchParams } = new URL(request.url);
          const status = searchParams.get("status") || undefined;
          const channel = searchParams.get("channel") || undefined;
          const provider = searchParams.get("provider") || undefined;
          const search = searchParams.get("search") || undefined;
          const period = (searchParams.get("period") as any) || "all";

          const result = await getStorePaymentTransactions({
            companyId,
            status,
            channel,
            provider,
            search,
            period,
            page: 1,
            pageSize: 100,
          });

          const mappedPayments: OrderPayment[] = result.transactions.map((t) => ({
            id: t.id,
            trackingNumber: t.trackingNumber,
            customerName: t.customerName,
            companyId: t.companyId,
            totalFinalPrice: t.grossAmount,
            grossAmount: t.grossAmount,
            feeAmount: t.feeAmount,
            netAmount: t.netAmount,
            channel: t.channel,
            provider: t.provider,
            paymentOption: (t.provider.toLowerCase() as PaymentOption),
            paymentStatus: (t.status.toUpperCase() as PaymentStatus),
            date: t.date,
          }));

              return NextResponse.json({
                success: true,
                data: mappedPayments,
                pagination: result.pagination,
              });
              } catch(error: any) {
                console.error("[CHECKOUT_STORE_PAYMENTS_ERROR]", error);
                return NextResponse.json(
        { success: false, message: "Failed to fetch payments" },
                  { status: 500 }
                );
              }
  },
      { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
    );
