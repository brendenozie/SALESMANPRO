"use strict";
/**
 * lib/outreach/smsService.ts
 *
 * Enterprise Multi-Tenant SMS Service for SalesmanPro.
 * Supports character & segment calculation, GSM 7-bit / Unicode detection,
 * tenant credential resolution, phone normalization, and provider dispatch.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeKenyanPhoneNumber = exports.SmsService = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const crypto_1 = require("@/lib/crypto");
class SmsService {
    static GSM_7BIT_REGEX = /^[@£$¥èéùìòÇ\r\nØø\r\nÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-.\/0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
    static DEFAULT_BASE_URL = "https://sms.textsms.co.ke/api/services";
    static COST_PER_SEGMENT_KES = 0.80;
    /**
     * Analyzes message content for segment counts and character limits.
     */
    static analyzeMessage(text) {
        const isUnicode = !this.GSM_7BIT_REGEX.test(text);
        const length = text.length;
        let segmentCount = 1;
        let charactersPerSegment = isUnicode ? 70 : 160;
        if (isUnicode) {
            if (length > 70) {
                segmentCount = Math.ceil(length / 67);
                charactersPerSegment = 67;
            }
        }
        else {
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
    static normalizePhoneNumber(phone) {
        let clean = phone.trim().replace(/[^\d+]/g, "");
        if (clean.startsWith("+"))
            clean = clean.slice(1);
        if (clean.startsWith("0"))
            clean = `254${clean.slice(1)}`;
        if (clean.startsWith("7") && clean.length === 9)
            clean = `254${clean}`;
        if (clean.startsWith("1") && clean.length === 9)
            clean = `254${clean}`; // Kenyan 01xx prefixes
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
    static async resolveCredentials(companyId) {
        if (companyId) {
            const config = await prismadb_1.default.smsConfiguration.findFirst({
                where: { companyId, isActive: true },
                orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
            });
            if (config && config.apiKeyEncrypted && config.apiKeyIv && config.apiKeyTag) {
                try {
                    const decryptedApiKey = (0, crypto_1.decrypt)({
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
                }
                catch (err) {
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
    static async sendSms(params) {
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
            const messageId = data?.responses?.[0]?.["messageid"]?.toString() ||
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
        }
        catch (err) {
            return {
                success: false,
                segmentCount: analysis.segmentCount,
                costEstimate: analysis.estimatedCostKes,
                error: err.message || "Failed to connect to SMS gateway",
            };
        }
    }
}
exports.SmsService = SmsService;
/**
 * Convenience helper for phone normalization with safe fallback.
 */
function normalizeKenyanPhoneNumber(phone) {
    try {
        return SmsService.normalizePhoneNumber(phone);
    }
    catch {
        return phone.trim().replace(/[^\d+]/g, "");
    }
}
exports.normalizeKenyanPhoneNumber = normalizeKenyanPhoneNumber;
