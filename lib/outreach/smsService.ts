/**
 * lib/outreach/smsService.ts
 *
 * Enterprise Multi-Tenant SMS Service for SalesmanPro.
 * Supports character & segment calculation, GSM 7-bit / Unicode detection,
 * tenant credential resolution, phone normalization, and provider dispatch.
 */

import prisma from "@/server/db/prismadb";
import { decrypt } from "@/lib/crypto";

export interface SmsSegmentAnalysis {
  characterCount: number;
  isUnicode: boolean;
  segmentCount: number;
  charactersPerSegment: number;
  charactersRemainingInCurrentSegment: number;
  estimatedCostKes: number; // e.g. KES 0.80 per segment
}

export class SmsService {
  private static readonly GSM_7BIT_REGEX = /^[@£$¥èéùìòÇ\r\nØø\r\nÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-.\/0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
  private static readonly DEFAULT_BASE_URL = "https://sms.textsms.co.ke/api/services";
  private static readonly COST_PER_SEGMENT_KES = 0.80;

  /**
   * Analyzes message content for segment counts and character limits.
   */
  static analyzeMessage(text: string): SmsSegmentAnalysis {
    const isUnicode = !this.GSM_7BIT_REGEX.test(text);
    const length = text.length;

    let segmentCount = 1;
    let charactersPerSegment = isUnicode ? 70 : 160;

    if (isUnicode) {
      if (length > 70) {
        segmentCount = Math.ceil(length / 67);
        charactersPerSegment = 67;
      }
    } else {
      if (length > 160) {
        segmentCount = Math.ceil(length / 153);
        charactersPerSegment = 153;
      }
    }

    const currentSegmentCapacity = segmentCount === 1 
      ? (isUnicode ? 70 : 160) 
      : segmentCount * charactersPerSegment;
    const remaining = Math.max(0, currentSegmentCapacity - length);

    return {
      characterCount: length,
      isUnicode,
      segmentCount: Math.max(1, segmentCount),
      charactersPerSegment,
      charactersRemainingInCurrentSegment: remaining,
      estimatedCostKes: Math.max(1, segmentCount) * this.COST_PER_SEGMENT_KES,
    };
  }

  /**
   * Normalizes Kenyan and international phone numbers.
   */
  static normalizePhoneNumber(phone: string): string {
    let clean = phone.trim().replace(/[^\d+]/g, "");

    if (clean.startsWith("+")) clean = clean.slice(1);
    if (clean.startsWith("0")) clean = `254${clean.slice(1)}`;
    if (clean.startsWith("7") && clean.length === 9) clean = `254${clean}`;
    if (clean.startsWith("1") && clean.length === 9) clean = `254${clean}`; // Kenyan 01xx prefixes

    // Kenyan format: 2547XXXXXXXX or 2541XXXXXXXX (12 digits)
    if (/^254[71]\d{8}$/.test(clean)) {
      return clean;
    }

    // General international numbers (E.164 digits without +)
    if (/^\d{10,15}$/.test(clean)) {
      return clean;
    }

    throw new Error(`Invalid phone number format: ${phone}. Expected valid Kenyan or international phone number.`);
  }

  /**
   * Resolves tenant credentials or defaults to platform environment variables.
   */
  static async resolveCredentials(companyId?: string) {
    if (companyId) {
      const config = await prisma.smsConfiguration.findFirst({
        where: { companyId, isActive: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      });

      if (config && config.apiKeyEncrypted && config.apiKeyIv && config.apiKeyTag) {
        try {
          const decryptedApiKey = decrypt({
            value: config.apiKeyEncrypted,
            iv: config.apiKeyIv,
            tag: config.apiKeyTag,
          });

          return {
            apiKey: decryptedApiKey,
            partnerID: config.partnerId || process.env.SMS_PARTNER_ID,
            shortcode: config.senderId,
            baseUrl: process.env.SMS_BASE_URL || this.DEFAULT_BASE_URL,
            provider: config.provider,
            isTenantCustom: true,
          };
        } catch (err) {
          console.warn("[SmsService] Failed to decrypt tenant SMS key, falling back to platform env:", err);
        }
      }
    }

    const apiKey = process.env.SMS_API_KEY;
    const partnerID = process.env.SMS_PARTNER_ID;
    const shortcode = process.env.SMS_SENDER_ID || "TEXTSMS";
    const baseUrl = process.env.SMS_BASE_URL || this.DEFAULT_BASE_URL;

    if (!apiKey || !partnerID) {
      throw new Error("SMS gateway credentials not configured. Please configure in Communication Settings or set SMS_API_KEY and SMS_PARTNER_ID.");
    }

    return {
      apiKey,
      partnerID,
      shortcode,
      baseUrl,
      provider: "TEXTSMS",
      isTenantCustom: false,
    };
  }

  /**
   * Sends a single SMS through the configured gateway.
   */
  static async sendSms(params: {
    companyId?: string;
    mobile: string;
    message: string;
  }): Promise<{
    success: boolean;
    providerMessageId?: string;
    segmentCount: number;
    costEstimate: number;
    providerResponse?: any;
    error?: string;
  }> {
    const { companyId, mobile, message } = params;

    const formattedPhone = this.normalizePhoneNumber(mobile);
    const analysis = this.analyzeMessage(message);
    const creds = await this.resolveCredentials(companyId);

    const endpoint = `${creds.baseUrl.replace(/\/+$/, "")}/sendsms/`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apikey: creds.apiKey,
          partnerID: creds.partnerID,
          message,
          shortcode: creds.shortcode,
          mobile: formattedPhone,
        }),
        cache: "no-store",
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        return {
          success: false,
          segmentCount: analysis.segmentCount,
          costEstimate: analysis.estimatedCostKes,
          error: data?.message || data?.error || `HTTP ${res.status} from SMS gateway`,
          providerResponse: data,
        };
      }

      // TextSMS responds with { responses: [{ "response-code": 200, "messageid": ... }] } or similar
      const messageId =
        data?.responses?.[0]?.["messageid"]?.toString() ||
        data?.messageid?.toString() ||
        data?.messageId?.toString() ||
        `sms_${Date.now()}`;

      return {
        success: true,
        providerMessageId: messageId,
        segmentCount: analysis.segmentCount,
        costEstimate: analysis.estimatedCostKes,
        providerResponse: data,
      };
    } catch (err: any) {
      return {
        success: false,
        segmentCount: analysis.segmentCount,
        costEstimate: analysis.estimatedCostKes,
        error: err.message || "Failed to connect to SMS gateway",
      };
    }
  }
}

/**
 * Convenience helper for phone normalization with safe fallback.
 */
export function normalizeKenyanPhoneNumber(phone: string): string {
  try {
    return SmsService.normalizePhoneNumber(phone);
  } catch {
    return phone.trim().replace(/[^\d+]/g, "");
  }
}


