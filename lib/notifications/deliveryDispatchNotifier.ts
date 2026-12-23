/**
 * lib/notifications/deliveryDispatchNotifier.ts
 *
 * Automated Multi-Channel Customer Notification on Delivery Dispatch:
 * Sends an SMS and WhatsApp message to the customer when a delivery is dispatched,
 * containing:
 * - Live shipment tracking URL (/track?query=TRK-...)
 * - 4-digit Handover Security PIN
 * - Assigned Courier Rider Name, Vehicle & Phone
 * - Store Name & Delivery ETA
 */

import prisma from "@/server/db/prismadb";
import { sendSms } from "@/lib/sms";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";

export interface DeliveryNotificationPayload {
  deliveryId?: string;
  orderId?: string;
  deliveryRequestId?: string;
  trackingNumber: string;
  handoverOtp?: string | null;
  customerPhone?: string | null;
  customerName?: string | null;
  storeName?: string | null;
  riderName?: string | null;
  riderPhone?: string | null;
  riderVehicle?: string | null;
  dropoffAddress?: string | null;
}

export async function sendCustomerDispatchNotification(payload: DeliveryNotificationPayload) {
  try {
    let {
      deliveryId,
      orderId,
      deliveryRequestId,
      trackingNumber,
      handoverOtp,
      customerPhone,
      customerName,
      storeName,
      riderName,
      riderPhone,
      riderVehicle,
      dropoffAddress,
    } = payload;

    // The message must come from this store's own WhatsApp number, never another store's.
    const owner = deliveryId
      ? await prisma.delivery.findUnique({ where: { id: deliveryId }, select: { companyId: true } })
      : orderId
        ? await prisma.customerOrder.findUnique({ where: { id: orderId }, select: { companyId: true } })
        : deliveryRequestId
          ? await prisma.deliveryRequest.findUnique({ where: { id: deliveryRequestId }, select: { companyId: true } })
          : null;

    // 1. Resolve missing parameters from database if needed
    if (!customerPhone || !handoverOtp || !storeName) {
      if (deliveryId) {
        const delivery = await prisma.delivery.findUnique({
          where: { id: deliveryId },
          include: {
            company: { select: { name: true, contactPhone: true } },
            proofs: { where: { otpCode: { not: null } }, select: { otpCode: true }, take: 1 },
            rider: { select: { name: true, phone: true } },
            vehicle: { select: { registration: true, model: true } },
          },
        });
        if (delivery) {
          customerPhone = customerPhone || delivery.customerContact;
          customerName = customerName || delivery.customerName;
          storeName = storeName || delivery.company?.name || "Merchant Store";
          dropoffAddress = dropoffAddress || delivery.deliveryAddress || null;
          if (!handoverOtp && delivery.proofs?.[0]?.otpCode) {
            handoverOtp = delivery.proofs[0].otpCode;
          }
          if (delivery.rider) {
            riderName = riderName || delivery.rider.name;
            riderPhone = riderPhone || delivery.rider.phone;
          }
          if (delivery.vehicle) {
            riderVehicle = riderVehicle || `${delivery.vehicle.model || ""} (${delivery.vehicle.registration || ""})`.trim();
          }
        }
      }

      if (orderId && (!customerPhone || !handoverOtp || !storeName)) {
        const order = await prisma.customerOrder.findUnique({
          where: { id: orderId },
          include: {
            Company: { select: { name: true } },
            Delivery: {
              include: {
                proofs: { where: { otpCode: { not: null } }, select: { otpCode: true }, take: 1 },
                rider: { select: { name: true, phone: true } },
                vehicle: { select: { registration: true, model: true } },
              },
            },
          },
        });
        if (order) {
          customerPhone = customerPhone || order.phone || order.mpesaPhone;
          customerName = customerName || order.name;
          storeName = storeName || order.Company?.name;
          dropoffAddress = dropoffAddress || (order.shippingAddress as any)?.display_name;
          if (!handoverOtp && order.Delivery?.proofs?.[0]?.otpCode) {
            handoverOtp = order.Delivery.proofs[0].otpCode;
          }
          if (order.Delivery?.rider) {
            riderName = riderName || order.Delivery.rider.name;
            riderPhone = riderPhone || order.Delivery.rider.phone;
          }
          if (order.Delivery?.vehicle) {
            riderVehicle = riderVehicle || `${order.Delivery.vehicle.model || ""} (${order.Delivery.vehicle.registration || ""})`.trim();
          }
        }
      }

      if (deliveryRequestId && (!riderName || !handoverOtp)) {
        const delReq = await prisma.deliveryRequest.findUnique({
          where: { id: deliveryRequestId },
          include: {
            assignment: {
              include: {
                riderProfile: {
                  include: { vehicles: { take: 1 } },
                },
              },
            },
          },
        });
        if (delReq?.assignment?.riderProfile) {
          const r = delReq.assignment.riderProfile;
          riderName = riderName || r.fullName;
          riderPhone = riderPhone || r.phone;
          const v = r.vehicles?.[0];
          if (v) {
            riderVehicle = riderVehicle || `${v.make} ${v.model} (${v.plateNumber})`;
          }
        }
      }
    }

    if (!customerPhone) {
      console.warn(`[DISPATCH_NOTIFIER] No customer phone found for tracking #${trackingNumber}`);
      return { success: false, reason: "No phone number available" };
    }

    // Construct live tracking URL
    const baseUrl =
      process.env.NEXTAUTH_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.APP_URL ||
      "https://salesmanpro.store";
    const trackUrl = `${baseUrl}/track?query=${encodeURIComponent(trackingNumber)}`;

    const greeting = customerName ? `Hello ${customerName.split(" ")[0]}` : "Hello";
    const sName = storeName || "Your store";
    const courierDetails = riderName
      ? `Rider: ${riderName}${riderPhone ? ` (${riderPhone})` : ""}${riderVehicle ? ` • ${riderVehicle}` : ""}`
      : "Rider dispatched";

    // Format Messages
    const smsText = `${greeting}! Your order from ${sName} is on the way!\nTrack live: ${trackUrl}\nYour Handover Security PIN: ${handoverOtp || "N/A"}\n${courierDetails}`.trim();

    const whatsappText = `📦 *Your Order is On the Way!*\n\n${greeting},\nYour package from *${sName}* has been dispatched and is en route to you.\n\n🔐 *Handover Security PIN: ${handoverOtp || "N/A"}*\n_Please share this 4-digit PIN with your courier upon arrival to authenticate handover._\n\n🛵 *Assigned Courier:*\n• *Rider:* ${riderName || "Ghuba Express Rider"}\n${riderPhone ? `• *Contact:* ${riderPhone}\n` : ""}${riderVehicle ? `• *Vehicle:* ${riderVehicle}\n` : ""}📍 *Destination:* ${dropoffAddress || "Your address"}\n\n🛰️ *Track Live GPS Route:*\n${trackUrl}\n\nThank you for shopping with *${sName}*!`;

    const results: { sms?: any; whatsapp?: any } = {};

    // 2. Dispatch via SMS
    try {
      const smsRes = await sendSms({
        mobile: customerPhone,
        message: smsText,
      });
      results.sms = { success: smsRes.ok, data: smsRes.data };
      console.log(`[DISPATCH_NOTIFIER] Sent SMS to ${customerPhone} (Tracking: ${trackingNumber})`);
    } catch (smsErr: any) {
      console.warn(`[DISPATCH_NOTIFIER] SMS delivery skipped/failed: ${smsErr.message}`);
      results.sms = { success: false, error: smsErr.message };
    }

    // 3. Dispatch via Meta WhatsApp Cloud API (if configured)
    try {
      const normalizedWA = normalizePhoneNumber(customerPhone);
      if (normalizedWA && owner?.companyId) {
        const waAccount = await prisma.whatsAppAccount.findFirst({
          where: { isActive: true, companyId: owner.companyId },
          orderBy: { createdAt: "desc" },
        });

        if (waAccount && waAccount.phoneNumberId) {
          const accessToken = decryptWhatsAppAccessToken(waAccount);
          if (accessToken) {
            const client = new MetaWhatsAppClient({
              accessToken,
              phoneNumberId: waAccount.phoneNumberId,
            });

            const waRes = await client.sendTextMessage({
              to: normalizedWA,
              body: whatsappText,
            });

            results.whatsapp = { success: true, messageId: waRes?.messages?.[0]?.id };
            console.log(`[DISPATCH_NOTIFIER] Sent WhatsApp to ${normalizedWA} (Tracking: ${trackingNumber})`);
          }
        }
      }
    } catch (waErr: any) {
      console.warn(`[DISPATCH_NOTIFIER] WhatsApp delivery skipped/failed: ${waErr.message}`);
      results.whatsapp = { success: false, error: waErr.message };
    }

    return {
      success: true,
      trackingNumber,
      handoverOtp,
      results,
    };
  } catch (error: any) {
    console.error("[DISPATCH_NOTIFIER_ERROR]", error);
    return { success: false, error: error.message };
  }
}

