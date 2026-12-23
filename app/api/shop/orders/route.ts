import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { unifiedOrderSchema } from "@/lib/orders/orderSchemas";
import { createOrder, withoutCardDetails } from "@/lib/orders/centralizedCreateOrder";
import { PricingError } from "@/lib/pricing";
import { OrderRefusedError } from "@/lib/restaurant/orderPolicies";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { PosPaymentError, preparePosMpesaPayment, settlePosMpesaPayment } from "@/lib/pos/posMpesaSettlement";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth, type VerifiedUser } from "@/lib/verifyAuth";
import { extractListingId } from "@/lib/ghuba-slug";
import { getCorsHeaders } from "@/lib/cors";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": [
    "Content-Type",
    "Authorization",
    "cache-control",
    "x-api-key",
    "X-Requested-With",
    "Accept",
    "Idempotency-Key",
  ].join(", "),
  "Access-Control-Max-Age": "86400",
};

/** Only staff of the store may set these. From anyone else they are dropped. */
const STAFF_FIELDS = [
  "posSessionId", "operatorId", "cashierName", "tableId", "tableSessionId", "kitchenStatus", "isHeld", "heldNote", "customerType",
] as const;

function response(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: CORS_HEADERS,
  });
}

/** What to answer for an order that was already placed, or null when its payment should be started again. */
function repeatedPayment(order: any) {
  const status = String(order.paymentStatus || "").toUpperCase();
  const option = String(order.paymentOption || "").toLowerCase();
  if (status === "COMPLETED") return { success: true, status, method: option, message: "This order is already paid." };
  if (["cod", "pickupatshop", "pending"].includes(option)) return { success: true, status: "PENDING", method: option };
  const promptIsLive = option === "mpesa" && status === "INITIATED" && Date.now() - new Date(order.updatedAt).getTime() < 90_000;
  return promptIsLive ? { success: true, status, method: option, checkoutRequestId: order.transactionReference } : null;
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export const POST = withApiHandler(
  async (req, context: any) => {
    const companyId = context.companyId || context.user?.companyId;
    try {
      const incoming = withoutCardDetails(await req.json());

      /**
       * --------------------------------------------------
       * NORMAL SHOP ORDER NORMALIZATION
       * --------------------------------------------------
       */
      const rawChannel = incoming.channel;
      const isMarketplace =
        rawChannel === "GHUBA" ||
        rawChannel === "REELS_QUICK_BUY" ||
        incoming.isMarketplace === true ||
        incoming.paymentData?.isMarketplace === true;

      const normalizedPaymentOption =
        typeof incoming.paymentOption === "string"
          ? incoming.paymentOption.toLowerCase()
          : (incoming.paymentOption ?? "cod");

      const normalizedShippingAddress =
        typeof incoming.shippingAddress === "string"
          ? { address: incoming.shippingAddress, formatted: incoming.shippingAddress }
          : incoming.shippingAddress;

      const normalized = {

        ...incoming,
        orderType: incoming.orderType ?? "PRODUCT",
        source: incoming.source === "REELS_FEED" ? "WEBSITE" : (incoming.source ?? "WEBSITE"),
        paymentOption: normalizedPaymentOption,
        shippingAddress: normalizedShippingAddress,
        channel: rawChannel ?? (isMarketplace ? "GHUBA" : "WEBSITE"),
        metadata: {
          ...(incoming.metadata || {}),
          channel: rawChannel || (isMarketplace ? "GHUBA" : "SHOP"),
          ...(isMarketplace ? { isMarketplace: true, marketplace: "GHUBA" } : {}),
        },
        paymentData: {
          ...(incoming.paymentData || {}),
          ...(isMarketplace ? { isMarketplace: true } : {}),
        },
        items: Array.isArray(incoming.items)
          ? incoming.items.map((item: any) => ({
            marketplaceListingId: extractListingId(item.marketplaceListingId ?? item.listingId),
            quantity: item.quantity ?? 1,
            /**
             * Informational only. Server pricing overrides this.
             */
            price: item.price,
            totalPrice: item.totalPrice ?? item.subtotal ?? item.subTotal,
            selectedOptions: (() => {
              const rawOpts = item.selectedOptions ?? item.variants;
              if (Array.isArray(rawOpts)) {
                return rawOpts.filter((o: any) => o && o.category && o.name);
              }
              if (rawOpts && typeof rawOpts === "object") {
                return Object.entries(rawOpts)
                  .filter(([category, name]) => Boolean(category) && Boolean(name))
                  .map(([category, name]) => ({
                    category: String(category),
                    name: String(name),
                  }));
              }
              if (item.selectedOption && typeof item.selectedOption === "object" && item.selectedOption.name) {
                return [{
                  category: String(item.selectedOption.category || "Option"),
                  name: String(item.selectedOption.name),
                  ...(typeof item.selectedOption.extraPrice === "number" ? { extraPrice: item.selectedOption.extraPrice } : {}),
                }];
              }
              return [];
            })(),
            date: item.date ?? null,
            timeSlot: item.timeSlot ?? null,
            serviceNotes: item.serviceNotes ?? null,
            course: item.course ?? null,
            productId: item.productId,
            appointmentId: item.appointmentId,
            itemType: item.itemType,
            storePackageId: item.storePackageId,
            tierId: item.tierId ?? null,
            selectedAddons: Array.isArray(item.selectedAddons) ? item.selectedAddons : undefined,
          }))
          : [],
      };

      const parsed = unifiedOrderSchema.safeParse(normalized);

      if (!parsed.success) {
        return response(
          {
            success: false,
            error: "Validation failed",
            details: parsed.error.flatten(),
          },
          400,
        );
      }

      const data = parsed.data;
      const optCheck = String(data.paymentOption || "").toLowerCase();
      let staffUser: VerifiedUser | undefined;
      const isCounterSale = optCheck === "cash" || optCheck === "split" || String(data.source || "").toUpperCase() === "POS" || Boolean(incoming.posMpesa);
      const usesStaffFields = data.channel === "POS" || STAFF_FIELDS.some((f) => data[f] !== undefined && data[f] !== null);
      let isStaffOrder = false;
      if (isCounterSale || usesStaffFields) {
        // This route also serves guests, so the wrapper does not load the signed-in user.
        staffUser = context?.user ?? (await verifyAuth(req)).user;
        const callerRole = String(staffUser?.role || "").toUpperCase();
        const isStaffCaller = ["SUPER_ADMIN", "GHUBA_ADMIN", "ADMIN", "STAFF", "STAFF_MEMBER", "EDUCATOR", "SERVICE_PROVIDER"].includes(callerRole);
        const scope = staffUser?.id && isStaffCaller ? await resolveAuthorizedCompany(staffUser, data.companyId) : null;
        isStaffOrder = Boolean(scope?.authorized && scope.companyId && scope.companyId === data.companyId);
        if (isCounterSale && !isStaffOrder) {
          return response({ success: false, error: "Staff authentication required for counter/POS immediate payment." }, 403);
        }
      }
      if (!isStaffOrder) {
        for (const field of STAFF_FIELDS) delete (data as any)[field];
        if (data.channel === "POS") data.channel = "WEBSITE";
        data.actorType = "CUSTOMER";
      }

      const posMpesa =
        incoming.posMpesa && optCheck === "mpesa"
          ? await preparePosMpesaPayment({
              input: incoming.posMpesa,
              user: staffUser,
              companyId: data.companyId,
              saleTotal: Number(incoming.totalFinalPrice ?? incoming.totalPrice ?? 0),
              cashierName: data.cashierName,
            })
          : null;

      /**
       * --------------------------------------------------
       * CREATE ORDER (CENTRALIZED SERVICE)
       * --------------------------------------------------
       */
      const result = await createOrder({
        companyId: data.companyId,
        consumerId: data.consumerId,
        orderType: data.orderType,
        orderSource: data.source as any,
        name: data.name,
        email: data.email,
        phone: data.phone,
        mpesaPhone: data.mpesaPhone,
        paymentOption: data.paymentOption,
        items: data.items,
        shippingAddress: data.shippingAddress,
        shippingMethod: data.shippingMethod,
        promoCode: data.promoCode,
        awardId: (incoming as any).awardId || undefined,
        awardCode: (incoming as any).awardCode || undefined,
        benefitReservationId: (incoming as any).benefitReservationId || undefined,
        userId: context?.user?.id || data.consumerId || undefined,
        notes: data.notes,
        deliveryInstructions: data.deliveryInstructions,
        deliveryTimeSlot: data.deliveryTimeSlot,
        deliveryZone: data.deliveryZone,
        isCustomerCheckout: !isStaffOrder,
        trackingNumber: data.trackingNumber,
        idempotencyKey: data.idempotencyKey,
        posSessionId: data.posSessionId,
        operatorId: data.operatorId,
        cashierName: data.cashierName,
        tableId: data.tableId,
        tableSessionId: data.tableSessionId,
        tableNumber: data.tableNumber,
        guestCount: data.guestCount,
        serviceMode: data.serviceMode,
        kitchenStatus: data.kitchenStatus,
        isHeld: data.isHeld,
        heldNote: data.heldNote,
        isWalkIn: data.isWalkIn,
        customerType: data.customerType,
        channel: (data.channel === "GHUBA" || data.channel === "REELS_QUICK_BUY" ? "WEBSITE" : data.channel) || (data.posSessionId || data.source === "POS" ? "POS" : "WEBSITE"),
        actorType: data.actorType || (data.posSessionId ? "STAFF" : "CUSTOMER"),
        metadata: {
          ...(data.metadata ?? {}),
          channel: data.channel || (data.posSessionId || data.source === "POS" ? "POS" : "SHOP"),
          paymentData: data.paymentData,
        },
      });

      // Track Direct Pay Link orders created
      const linkCode = (data.metadata as any)?.linkCode;
      if (linkCode) {
        import("@/lib/pay-links/service").then(({ trackDirectPayLinkOrderCreated }) => {
          trackDirectPayLinkOrderCreated(linkCode);
        }).catch(() => null);
      }

      /**
       * --------------------------------------------------
       * PAYMENT PROCESSING
       * --------------------------------------------------
       */
      // A double click sends the same order twice. It must not ask the customer's phone to pay twice.
      const repeated = result.alreadyExists ? repeatedPayment(result.order) : null;
      const payment: any = repeated
        ? repeated
        : posMpesa
        ? await settlePosMpesaPayment(result.order, posMpesa)
        : await processOrderPayment({
            order: result.order,
            companyId: data.companyId,
            paymentOption: data.paymentOption,
            email: data.email,
            phone: data.phone,
            mpesaPhone: data.mpesaPhone,
            paymentData: data.paymentData,
          });

      /**
       * --------------------------------------------------
       * AUTHORITATIVE FISCAL INVOICING & RECEIPT ENGINE
       * --------------------------------------------------
       */
      let fiscalResult: any = { mode: "STANDARD" };
      let receiptHtml = "";
      let receiptEscPos: any = null;
      let receiptData: any = null;

      try {
        const { etimsService } = await import("@/lib/etims/service");
        const { receiptRenderer } = await import("@/lib/receipts/receiptRenderer");

        const targetCompanyId = result.order.companyId || data.companyId;

        // Fetch company profile for receipt header
        const companyRecord = targetCompanyId
          ? await prisma.company.findUnique({
            where: { id: targetCompanyId },
            select: { name: true, contactPhone: true, address: true, contactEmail: true },
          })
          : null;

        const manualReceiptMode = (incoming as any).receiptMode || (data as any).receiptMode || (data.paymentData as any)?.receiptMode || null;
        const skipEtims = (incoming as any).skipEtims === true || (data as any).skipEtims === true || (data.paymentData as any)?.skipEtims === true || manualReceiptMode === "STANDARD";

        // Perform authoritative fiscalization check & submission
        fiscalResult = await etimsService.processOrderFiscalization({
          companyId: targetCompanyId,
          order: result.order,
          skipEtims,
          receiptMode: manualReceiptMode,
          customerPin: data.customerPin || (data.paymentData as any)?.customerPin || null,
          customerName: data.name,
          paymentOption: data.paymentOption,
          terminalId: data.terminalId || (data.metadata as any)?.terminalId || "T01",
          cashierId: data.consumerId || null,
          cashierName: data.cashierName || (data.paymentData as any)?.cashierName || "Cashier",
          idempotencyKey: data.idempotencyKey || undefined,
        });

        const now = new Date();
        const rawItems = Array.isArray(result.order.items) ? result.order.items : [];

        receiptData = {
          storeName: companyRecord?.name || "Store",
          storeAddress: companyRecord?.address || undefined,
          storePhone: companyRecord?.contactPhone || undefined,
          storeEmail: companyRecord?.contactEmail || undefined,
          orderId: result.order.id,
          trackingNumber: result.trackingNumber,
          date: now.toISOString().slice(0, 10),
          time: now.toTimeString().slice(0, 8),
          cashierName: data.cashierName || (data.paymentData as any)?.cashierName || "Cashier",
          cashierId: data.consumerId || undefined,
          terminalId: data.terminalId || (data.metadata as any)?.terminalId || "T01",
          customerName: data.name || "Walk-in Customer",
          customerPhone: data.phone || undefined,
          customerEmail: data.email || undefined,
          customerPin: data.customerPin || (data.paymentData as any)?.customerPin || undefined,
          currency: "KES",
          subtotal: result.pricing?.subtotal ?? (result.order.totalPrice || 0),
          totalDiscount: result.pricing?.discount ?? (result.order.totalDiscount || 0),
          totalTax: result.pricing?.tax ?? (result.order.totalTax || 0),
          finalTotal: result.pricing?.total ?? (result.order.totalFinalPrice || 0),
          paymentMethod: data.paymentOption,
          paymentMethodDetails: (data.paymentData as any)?.paymentMethodDetails || data.paymentOption.toUpperCase(),
          transactionReference: posMpesa?.receipt,
          items: rawItems.map((item: any, idx: number) => ({
            id: item.marketplaceListingId || `item-${idx}`,
            name: item.name || item.marketplaceListing?.name || `Item ${idx + 1}`,
            quantity: item.quantity,
            unitPrice: item.price,
            discount: item.discount || 0,
            taxTypeCode: item.taxTypeCode || "A",
            subtotal: item.totalPrice || item.price * item.quantity,
          })),
          isFiscal: fiscalResult.mode === "ETIMS",
          kraPin: fiscalResult.invoice?.kraPin,
          branchId: fiscalResult.invoice?.branchId,
          branchName: fiscalResult.invoice?.branchName,
          deviceId: fiscalResult.invoice?.deviceId,
          invoiceNumber: fiscalResult.invoice?.invoiceNumber,
          controlCode: fiscalResult.invoice?.controlCode || fiscalResult.fiscalResult?.controlCode,
          scuId: fiscalResult.invoice?.scuId || fiscalResult.fiscalResult?.scuId,
          internalData: fiscalResult.invoice?.internalData || fiscalResult.fiscalResult?.internalData,
          qrCodeUrl: fiscalResult.invoice?.qrCodeUrl || fiscalResult.fiscalResult?.qrCodeUrl,
          taxBreakdown: fiscalResult.invoice?.taxBreakdown,
        };

        receiptHtml = receiptRenderer.renderHtml(receiptData, fiscalResult.mode);
        receiptEscPos = receiptRenderer.renderEscPos(receiptData, fiscalResult.mode);
      } catch (fErr) {
        console.error("[FISCAL_INVOICING_ERROR]", fErr);
      }

      return response(
        {
          success: true,
          message: result.alreadyExists
            ? "Existing order returned."
            : "Order created successfully.",
          data: {
            order: result.order,
            pricing: result.pricing,
            trackingNumber: result.trackingNumber,
            payment,
            fiscal: {
              mode: fiscalResult.mode,
              status: fiscalResult.fiscalResult?.status || "NOT_REQUIRED",
              invoiceNumber: fiscalResult.invoice?.invoiceNumber || null,
              controlCode: fiscalResult.invoice?.controlCode || null,
              qrCodeUrl: fiscalResult.invoice?.qrCodeUrl || null,
            },
            receipt: {
              mode: fiscalResult.mode,
              html: receiptHtml,
              escPos: receiptEscPos,
              details: receiptData,
            },
            authorizationUrl: payment?.authorizationUrl ?? null,
            approveLink: (payment as any)?.approveLink ?? payment?.authorizationUrl ?? null,
            checkoutRequestId: (payment as any)?.checkoutRequestId ?? null,
            alreadyExists: result.alreadyExists,
          },
        },
        result.alreadyExists ? 200 : 201,
      );

    } catch (error: any) {
      if (error instanceof PosPaymentError || error instanceof PricingError || error instanceof OrderRefusedError) {
        return response({ success: false, error: error.message }, error.status);
      }
      if (/^Insufficient stock|no longer available/i.test(String(error?.message))) {
        return response({ success: false, error: error.message }, 409);
      }
      console.error("[SHOP_ORDER_ERROR]", error);

      return response(
        {
          success: false,
          error: error?.message ?? "Failed to create order.",
        },
        500,
      );
    }
  },
  {
    requireAuth: false,
    requireRateLimit: true,
  },
);
