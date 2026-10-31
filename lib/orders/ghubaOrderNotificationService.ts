/**
 * lib/orders/ghubaOrderNotificationService.ts
 *
 * Dedicated Authoritative Notification Authority for Ghuba Marketplace Orders.
 * Dispatches multi-channel, deduplicated alerts (In-App, Dashboard, WhatsApp, Email, Push)
 * to original product store owners ONLY after verified payment confirmation or explicit COD submission.
 */

import prisma from "@/server/db/prismadb";
import { PaymentStatus, PaymentMethodType } from "@prisma/client";
import { attributeOrderFinancials, roundCurrency } from "@/lib/payments/attribution";
import { NotificationService } from "@/lib/notifications/notificationService";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { appendOrderAudit } from "./ghubaCoordinationService";

export class GhubaOrderNotificationService {
  /**
   * Dispatches notifications to store owners when an order is verified paid.
   * Triggered by M-Pesa callbacks, Paystack webhooks, Stripe/PayPal webhooks, and Ghuba payments.
   */
  public static async notifyStoresOnVerifiedPayment(orderId: string): Promise<void> {
    await this.dispatchOrderNotifications({
      orderId,
      triggerCondition: "VERIFIED_PAID",
    });
  }

  /**
   * Dispatches notifications to store owners when a deferred/COD order is submitted.
   * Clearly marked as unpaid and requiring store fulfillment confirmation.
   */
  public static async notifyStoresOnDeferredOrder(orderId: string): Promise<void> {
    await this.dispatchOrderNotifications({
      orderId,
      triggerCondition: "DEFERRED_COD",
    });
  }

  private static async dispatchOrderNotifications(params: {
    orderId: string;
    triggerCondition: "VERIFIED_PAID" | "DEFERRED_COD";
  }): Promise<void> {
    const { orderId, triggerCondition } = params;

    const order = await prisma.customerOrder.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: {
            marketplaceListing: {
              include: {
                company: true,
                CommissionRate: true,
              },
            },
            product: {
              include: {
                company: true,
              },
            },
          },
        },
        Company: true,
      },
    });

    if (!order) {
      console.warn(`[GhubaNotification] Order not found: ${orderId}`);
      return;
    }

    // Verify trigger safety condition: Never notify for unpaid online orders
    if (triggerCondition === "VERIFIED_PAID" && order.paymentStatus !== PaymentStatus.COMPLETED) {
      console.warn(`[GhubaNotification] Gating violated: Order ${orderId} paymentStatus is ${order.paymentStatus}, not COMPLETED.`);
      return;
    }

    // Determine financial attribution per participating store
    const financials = attributeOrderFinancials(order as any);

    // Group items by store companyId
    const storeMap: Record<
      string,
      {
        company: any;
        items: typeof order.items;
      }
    > = {};

    for (const item of order.items) {
      const targetCompany =
        item.marketplaceListing?.company ||
        item.product?.company ||
        order.Company;

      if (!targetCompany?.id) continue;

      if (!storeMap[targetCompany.id]) {
        storeMap[targetCompany.id] = {
          company: targetCompany,
          items: [],
        };
      }
      storeMap[targetCompany.id].items.push(item);
    }

    const orderNumber = order.trackingNumber || `GH-${order.id.slice(-6).toUpperCase()}`;
    const shippingAddr = order.shippingAddress as any;
    const deliveryLocation = typeof shippingAddr === "string" 
      ? shippingAddr 
      : (shippingAddr?.address || shippingAddr?.city || shippingAddr?.location || order.notes || "Store Pickup / Direct Address");

    const paymentStatusDisplay =
      triggerCondition === "VERIFIED_PAID"
        ? "Verified Paid"
        : order.paymentOption === "cod"
        ? "Cash on Delivery (Payment on Fulfillment)"
        : "Pending Collection at Shop";

    // Iterate through each distinct store and dispatch tailored notifications
    for (const [storeCompanyId, { company, items }] of Object.entries(storeMap)) {
      const storeAttribution = financials.attributions[storeCompanyId];
      const storeGross = storeAttribution?.grossAmount ?? items.reduce((sum, i) => sum + (i.totalPrice || i.price * i.quantity), 0);
      const storeCommission = storeAttribution?.feeAmount ?? roundCurrency(storeGross * 0.05);
      const expectedSettlement = storeAttribution?.netAmount ?? roundCurrency(storeGross - storeCommission);

      const productSummaryText = items
        .map((i) => `${i.marketplaceListing?.name || (i as any).name || "Item"} (x${i.quantity})`)
        .join(", ");

      const storeSlug = company.slug || storeCompanyId;
      const orderDirectUrl = `https://salesmanpro.store/admin/${storeSlug}/customerorders?orderId=${order.id}&tab=ghuba`;

      // 1. In-App and Push Notification via Unified Notification Authority
      const notificationTitle = `NEW GHUBA MARKETPLACE ORDER (${orderNumber})`;
      const notificationMessage = [
        `You have received a new order through Ghuba!`,
        `Products: ${productSummaryText}`,
        `Customer: ${order.name || "Customer"}`,
        `Order Amount: KES ${storeGross.toLocaleString()}`,
        `Payment Status: ${paymentStatusDisplay}`,
        `Ghuba Commission: KES ${storeCommission.toLocaleString()}`,
        `Expected Settlement: KES ${expectedSettlement.toLocaleString()}`,
        `Action: Confirm availability & accept order now.`,
      ].join("\n");

      await NotificationService.publishEvent({
        title: notificationTitle,
        message: notificationMessage,
        eventType: "GHUBA_STORE_ORDER_RECEIVED",
        severity: triggerCondition === "VERIFIED_PAID" ? "INFO" : "WARNING",
        companyId: storeCompanyId,
        actionUrl: `/admin/${storeSlug}/customerorders?orderId=${order.id}&tab=ghuba`,
        resourceType: "ghuba_order",
        resourceId: order.id,
        recipientPolicy: {
          type: "STORE_ADMINS",
        },
        channels: ["IN_APP", "PUSH_ANDROID", "PUSH_DESKTOP", "EMAIL"],
        idempotencyKey: `ghuba_order_notif_${order.id}_${storeCompanyId}_${triggerCondition}`,
        metadata: {
          orderId: order.id,
          orderNumber,
          storeGross,
          storeCommission,
          expectedSettlement,
          triggerCondition,
        },
      }).catch((err) => {
        console.warn(`[GhubaNotification] In-app publish warning for store ${storeCompanyId}:`, err?.message);
      });

      // 2. WhatsApp Notification to Store Owner (if WhatsApp is configured/authorized)
      try {
        const storePhone = company.contactPhone || company.phone;
        if (storePhone) {
          const normalizedPhone = normalizePhoneNumber(storePhone);
          if (normalizedPhone) {
            // Find active WhatsApp system or store account
            const activeWaAccount = await prisma.whatsAppAccount.findFirst({
              where: {
                isActive: true,
                status: "CONNECTED",
              },
              orderBy: { createdAt: "desc" },
            });

            if (activeWaAccount && activeWaAccount.phoneNumberId) {
              const token = decryptWhatsAppAccessToken(activeWaAccount);
              if (token) {
                const waClient = new MetaWhatsAppClient({
                  accessToken: token,
                  phoneNumberId: activeWaAccount.phoneNumberId,
                });

                const waMessageBody = [
                  `*NEW GHUBA MARKETPLACE ORDER*`,
                  ``,
                  `You have received a new order through Ghuba!`,
                  ``,
                  `*Order Number:* ${orderNumber}`,
                  `*Product:* ${productSummaryText}`,
                  `*Customer:* ${order.name || "Customer"}`,
                  `*Delivery Location:* ${deliveryLocation}`,
                  `*Order Amount:* KES ${storeGross.toLocaleString()}`,
                  `*Payment Status:* ${paymentStatusDisplay}`,
                  `*Ghuba Commission:* KES ${storeCommission.toLocaleString()}`,
                  `*Your Expected Settlement:* KES ${expectedSettlement.toLocaleString()}`,
                  ``,
                  `*Action Required:*`,
                  `1. Confirm Availability`,
                  `2. Accept or Decline Order`,
                  `3. Prepare for collection/dispatch`,
                  ``,
                  `Manage Order: ${orderDirectUrl}`,
                ].join("\n");

                await waClient.sendTextMessage({
                  to: normalizedPhone,
                  body: waMessageBody,
                });
              }
            }
          }
        }
      } catch (waErr: any) {
        console.warn(`[GhubaNotification] WhatsApp alert warning for store ${storeCompanyId}:`, waErr?.message);
      }

      // 3. Append to Order Activity Audit Trail
      await appendOrderAudit(order.id, {
        actor: {
          id: "SYSTEM",
          name: "Ghuba Marketplace Engine",
          role: "SYSTEM",
        },
        action: "STORE_NOTIFIED",
        newState: "AWAITING_STORE_CONFIRMATION",
        description: `Store "${company.name}" successfully notified of new Ghuba order (${orderNumber}). Trigger: ${triggerCondition}. Expected Settlement: KES ${expectedSettlement.toLocaleString()}`,
        metadata: {
          storeCompanyId,
          storeName: company.name,
          triggerCondition,
          gross: storeGross,
          commission: storeCommission,
          expectedSettlement,
        },
      });
    }
  }
}

