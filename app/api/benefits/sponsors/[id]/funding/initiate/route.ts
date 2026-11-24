/**
 * app/api/benefits/sponsors/[id]/funding/initiate/route.ts
 *
 * Self-serve online sponsor funding deposit initiation (M-Pesa STK Push / Paystack).
 * Creates a PENDING_VERIFICATION BenefitSponsorFunding record with a traceable
 * SPON-* reference and initiates live gateway collection; confirmed webhooks
 * auto-verify and credit the sponsor & programme funding pool.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { recordSponsorFunding } from "@/lib/benefits/fundingService";
import { resolvePaymentConfiguration } from "@/lib/payments/resolver";
import { initiateMpesaPayment } from "@/lib/payments/mpesa";
import { initiatePaystackPayment } from "@/lib/payments/paystack";
import { isObjectId } from "@/lib/benefits/types";

const initiateSchema = z.object({
  programmeId: z.string().optional().nullable(),
  amount: z.number().positive(),
  currency: z.string().optional().default("KES"),
  gateway: z.enum(["MPESA", "PAYSTACK"]),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().optional().nullable(),
  callbackOrigin: z.string().optional().nullable(),
});

function isGlobalAdmin(role?: string | null): boolean {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "GHUBA_ADMIN";
}

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const sponsorId = context?.params?.id;
    if (!isObjectId(sponsorId)) {
      return formatResponse(false, null, "Invalid sponsor ID", 400);
    }

    const sponsor = await prisma.benefitSponsor.findUnique({ where: { id: sponsorId } });
    if (!sponsor) return formatResponse(false, null, "Sponsor not found", 404);

    if (!isGlobalAdmin(context.user.role) && sponsor.ownerUserId !== context.user.id) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    const parsed = await parseJsonBody(request, initiateSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    if (data.gateway === "MPESA" && !data.phone) {
      return formatResponse(false, null, "M-Pesa phone number is required", 400);
    }

    const paymentReference = `SPON-${sponsorId.slice(-6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

    const funding = await recordSponsorFunding({
      sponsorId,
      programmeId: data.programmeId,
      companyId: sponsor.companyId,
      amount: data.amount,
      currency: data.currency,
      fundingSource: data.gateway,
      paymentReference,
      notes: `Self-serve ${data.gateway} deposit initiated`,
      actorUserId: context.user.id,
      actorRole: context.user.role,
    });

    try {
      const resolved = await resolvePaymentConfiguration({
        companyId: sponsor.companyId || undefined,
        gateway: data.gateway.toLowerCase(),
        isMarketplace: true,
      } as any);

      if (data.gateway === "MPESA") {
        const stk = await initiateMpesaPayment({
          phoneNumber: data.phone!,
          amount: data.amount,
          accountReference: paymentReference,
          transactionDesc: `Sponsor Funding ${sponsor.name.slice(0, 12)}`,
          credentials: (resolved as any)?.credentials,
        } as any);

        // Save CheckoutRequestID in metadata so M-Pesa callback can match & auto-verify
        if ((stk as any)?.CheckoutRequestID) {
          await prisma.benefitSponsorFunding.update({
            where: { id: funding.id },
            data: {
              metadata: {
                checkoutRequestId: (stk as any).CheckoutRequestID,
                merchantRequestId: (stk as any).MerchantRequestID,
              } as any,
            },
          });
        }

        return formatResponse(
          true,
          { funding, gateway: "MPESA", paymentReference, stk },
          "M-Pesa STK Push sent. Funding will be credited automatically once payment is confirmed.",
          200
        );
      }

      // Paystack
      const ps = await initiatePaystackPayment({
        email: data.email || sponsor.contactEmail || context.user.email,
        amount: data.amount,
        reference: paymentReference,
        callbackUrl: data.callbackOrigin ? `${data.callbackOrigin}/sponsor?funded=${paymentReference}` : undefined,
        credentials: (resolved as any)?.credentials,
        metadata: { sponsorFundingId: funding.id, sponsorId, paymentReference },
      } as any);

      return formatResponse(
        true,
        {
          funding,
          gateway: "PAYSTACK",
          paymentReference,
          authorizationUrl: (ps as any)?.authorizationUrl || (ps as any)?.data?.authorization_url || null,
        },
        "Paystack checkout initialized. Funding will be credited automatically upon payment.",
        200
      );
    } catch (err: any) {
      return formatResponse(
        false,
        { funding, paymentReference },
        err?.message || `Failed to initiate ${data.gateway} deposit. You can also submit a manual transfer reference.`,
        502
      );
    }
  },
  { requireAuth: true, requireTenant: false }
);
