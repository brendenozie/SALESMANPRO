/**
 * lib/benefits/notificationBridge.ts
 *
 * Idempotent bridge from the Unified Benefits Ecosystem to the existing
 * NotificationService (IN_APP + EMAIL; delivery tracking & preferences handled there).
 * Notification failures never roll back financial or entitlement state.
 */

import { NotificationService } from "@/lib/notifications/notificationService";
import type { NotificationEventType } from "@/lib/notifications/types";
import { isObjectId } from "./types";

export type BenefitNotificationEventType =
  | "APPLICATION_RECEIVED"
  | "APPLICATION_APPROVED"
  | "APPLICATION_REJECTED"
  | "COUPON_ISSUED"
  | "BENEFIT_REDEEMED"
  | "ENROLLMENT_ACTIVATED"
  | "PROGRAMME_APPROACHING_EXHAUSTION"
  | "PROGRAMME_EXPIRED";

const EVENT_TYPE_MAP: Record<BenefitNotificationEventType, NotificationEventType> = {
  APPLICATION_RECEIVED: "BENEFIT_APPLICATION_RECEIVED",
  APPLICATION_APPROVED: "BENEFIT_APPLICATION_APPROVED",
  APPLICATION_REJECTED: "BENEFIT_APPLICATION_REJECTED",
  COUPON_ISSUED: "BENEFIT_COUPON_ISSUED",
  BENEFIT_REDEEMED: "BENEFIT_REDEEMED",
  ENROLLMENT_ACTIVATED: "BENEFIT_ENROLLMENT_ACTIVATED",
  PROGRAMME_APPROACHING_EXHAUSTION: "BENEFIT_PROGRAMME_EXHAUSTING",
  PROGRAMME_EXPIRED: "BENEFIT_PROGRAMME_EXPIRED",
};

export async function notifyBenefitEvent(params: {
  eventType: BenefitNotificationEventType;
  companyId?: string | null;
  recipientUserId?: string | null;
  sponsorOwnerUserId?: string | null;
  programmeName: string;
  entityId: string;
  awardCode?: string;
  amount?: number;
  currency?: string;
  reason?: string;
}): Promise<void> {
  const currency = params.currency || "KES";
  const amountText =
    typeof params.amount === "number" && params.amount > 0
      ? `${currency} ${params.amount.toLocaleString()}`
      : "";

  const beneficiaryCopy: Record<BenefitNotificationEventType, { title: string; message: string }> = {
    APPLICATION_RECEIVED: {
      title: `Application received: ${params.programmeName}`,
      message: `Your application for ${params.programmeName} has been submitted and is awaiting review.`,
    },
    APPLICATION_APPROVED: {
      title: `Award approved: ${params.programmeName}`,
      message: `Your application was approved${amountText ? ` for ${amountText}` : ""}. Award code: ${params.awardCode || "issued"}. Redeem it from My Benefits & Access.`,
    },
    APPLICATION_REJECTED: {
      title: `Application update: ${params.programmeName}`,
      message: `Your application for ${params.programmeName} was not approved.${params.reason ? ` Reason: ${params.reason}` : ""}`,
    },
    COUPON_ISSUED: {
      title: `New coupon: ${params.programmeName}`,
      message: `You have received a coupon${params.awardCode ? ` (${params.awardCode})` : ""} for ${params.programmeName}.`,
    },
    BENEFIT_REDEEMED: {
      title: `Benefit redeemed: ${params.programmeName}`,
      message: `Your benefit${amountText ? ` of ${amountText}` : ""} for ${params.programmeName} was redeemed.`,
    },
    ENROLLMENT_ACTIVATED: {
      title: `Course access activated`,
      message: `Your access to ${params.programmeName} is now active in your learning library.`,
    },
    PROGRAMME_APPROACHING_EXHAUSTION: {
      title: `Programme nearly exhausted: ${params.programmeName}`,
      message: `${params.programmeName} has used most of its verified funding.`,
    },
    PROGRAMME_EXPIRED: {
      title: `Programme expired: ${params.programmeName}`,
      message: `${params.programmeName} has reached its expiry date and is now closed.`,
    },
  };

  try {
    if (isObjectId(params.recipientUserId)) {
      const copy = beneficiaryCopy[params.eventType];
      await NotificationService.publishEvent({
        eventType: EVENT_TYPE_MAP[params.eventType],
        severity: params.eventType === "APPLICATION_REJECTED" ? "WARNING" : "INFO",
        scope: params.companyId ? "STORE" : "PLATFORM",
        companyId: isObjectId(params.companyId) ? params.companyId : null,
        title: copy.title,
        message: copy.message,
        actionUrl: "/ghuba/my-benefits",
        resourceId: params.entityId,
        recipientPolicy: { type: "SPECIFIC_USERS", userIds: [params.recipientUserId] },
        channels:
          params.eventType === "APPLICATION_APPROVED" ||
          params.eventType === "COUPON_ISSUED" ||
          params.eventType === "ENROLLMENT_ACTIVATED"
            ? ["IN_APP", "EMAIL", "WHATSAPP"]
            : ["IN_APP", "EMAIL"],
        idempotencyKey: `benefit:${params.eventType}:${params.entityId}:${params.recipientUserId}`,
        metadata: {
          programmeName: params.programmeName,
          awardCode: params.awardCode,
          amount: params.amount,
          currency,
        },
      });
    }

    const sponsorEvents: BenefitNotificationEventType[] = [
      "APPLICATION_RECEIVED",
      "BENEFIT_REDEEMED",
      "PROGRAMME_APPROACHING_EXHAUSTION",
      "PROGRAMME_EXPIRED",
    ];
    if (
      isObjectId(params.sponsorOwnerUserId) &&
      params.sponsorOwnerUserId !== params.recipientUserId &&
      sponsorEvents.includes(params.eventType)
    ) {
      await NotificationService.publishEvent({
        eventType: EVENT_TYPE_MAP[params.eventType],
        severity: params.eventType === "PROGRAMME_APPROACHING_EXHAUSTION" ? "WARNING" : "INFO",
        scope: params.companyId ? "STORE" : "PLATFORM",
        companyId: isObjectId(params.companyId) ? params.companyId : null,
        title: `Sponsor update: ${params.programmeName}`,
        message:
          params.eventType === "APPLICATION_RECEIVED"
            ? `A new application was submitted for ${params.programmeName}.`
            : params.eventType === "BENEFIT_REDEEMED"
              ? `Sponsored funding${amountText ? ` of ${amountText}` : ""} was utilised under ${params.programmeName}.`
              : beneficiaryCopy[params.eventType].message,
        actionUrl: "/sponsor",
        resourceId: params.entityId,
        recipientPolicy: { type: "SPECIFIC_USERS", userIds: [params.sponsorOwnerUserId] },
        channels: ["IN_APP", "EMAIL"],
        idempotencyKey: `benefit:sponsor:${params.eventType}:${params.entityId}:${params.sponsorOwnerUserId}`,
      });
    }
  } catch (err) {
    console.warn("[BenefitNotificationBridge] Notification dispatch failed:", err);
  }
}
