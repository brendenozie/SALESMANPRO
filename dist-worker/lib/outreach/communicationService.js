"use strict";
/**
 * lib/outreach/communicationService.ts
 *
 * Central Unified Server-Side Communication & Outreach Engine for SalesmanPro.
 * Coordinates Email, WhatsApp, and SMS delivery, tenant verification,
 * consent validation, durable delivery logging, and real-time status tracking.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CommunicationService = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const emailService_1 = require("@/lib/email/emailService");
const outbound_1 = require("@/lib/whatsapp/outbound");
const smsService_1 = require("@/lib/outreach/smsService");
class CommunicationService {
    /**
     * Main entry point for dispatching direct messages across Email, WhatsApp, and SMS.
     */
    static async sendDirectMessage(options) {
        const { companyId, crmScope = "STORE", leadId, recipient, recipientName, channel, contentSubject, contentBody, headline, ctaLabel, ctaUrl, campaignId, stepId, metadata, userId, category = "MARKETING", } = options;
        if (!recipient || !recipient.trim()) {
            throw new Error("Recipient address or phone number is required");
        }
        if (!contentBody || !contentBody.trim()) {
            throw new Error("Message body is required");
        }
        // 1. Consent, Do Not Contact, and Opt-out Verification
        if (leadId) {
            const targetLead = await prismadb_1.default.lead.findUnique({
                where: { id: leadId },
            });
            if (targetLead?.consentStatus === "UNSUBSCRIBED" || targetLead?.doNotContact || targetLead?.stage === "do_not_contact") {
                throw new Error("Recipient is unsubscribed or marked Do Not Contact. Delivery blocked by compliance policy.");
            }
        }
        // 2. Initial durable message log in database (status: SUBMITTED)
        const initialLog = await prismadb_1.default.outreachMessageLog.create({
            data: {
                companyId,
                leadId: leadId || null,
                campaignId: campaignId || null,
                recipient: recipient.trim(),
                recipientName: recipientName?.trim() || null,
                channel,
                direction: "OUTBOUND",
                status: "SUBMITTED",
                provider: "INITIALIZING",
                contentSubject: contentSubject?.trim() || null,
                contentBody: contentBody.trim(),
                metadata: metadata || null,
            },
        });
        let resultStatus = "SUBMITTED";
        let providerName = "UNKNOWN";
        let providerMsgId;
        let errorMessage;
        let costEstimate = 0;
        try {
            switch (channel) {
                // =========================================================================
                // A. EMAIL CHANNEL
                // =========================================================================
                case "EMAIL": {
                    providerName = "EMAIL_ADAPTER";
                    const emailRecipient = recipient.trim().toLowerCase();
                    if (!emailRecipient.includes("@")) {
                        throw new Error(`Invalid email address format: ${recipient}`);
                    }
                    const appBaseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://salesmanpro.store").replace(/\/$/, "");
                    const unsubParams = new URLSearchParams({
                        email: emailRecipient,
                        companyId,
                        ...(leadId ? { leadId } : {}),
                    });
                    const unsubscribeUrl = `${appBaseUrl}/api/public/crm/unsubscribe?${unsubParams.toString()}`;
                    let trackedCtaUrl = ctaUrl;
                    if (ctaUrl && (campaignId || leadId)) {
                        const trackParams = new URLSearchParams({
                            url: ctaUrl,
                            ...(leadId ? { leadId } : {}),
                            ...(campaignId ? { campaignId } : {}),
                            ...(stepId ? { stepId } : {}),
                        });
                        trackedCtaUrl = `${appBaseUrl}/api/public/crm/track/click?${trackParams.toString()}`;
                    }
                    const bodyWithUnsub = contentBody.includes("/api/public/crm/unsubscribe")
                        ? contentBody
                        : `${contentBody}\n\n---\nUnsubscribe from future outreach: ${unsubscribeUrl}`;
                    const emailResult = await emailService_1.EmailService.sendEmail({
                        tenantType: crmScope === "PLATFORM" ? "PLATFORM" : "STORE",
                        companyId: crmScope === "PLATFORM" ? undefined : companyId,
                        category,
                        template: "DIRECT_MESSAGE",
                        recipient: emailRecipient,
                        data: {
                            subject: contentSubject || (crmScope === "PLATFORM" ? "Message from SalesmanPro" : "Message from your store"),
                            headline: headline || contentSubject || "Important Message",
                            bodyText: bodyWithUnsub,
                            recipientName: recipientName || "Valued Customer",
                            ...(ctaLabel ? { ctaLabel } : {}),
                            ...(trackedCtaUrl ? { ctaUrl: trackedCtaUrl } : {}),
                        },
                        headers: {
                            "List-Unsubscribe": `<${unsubscribeUrl}>`,
                            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                        },
                        idempotencyKey: campaignId && leadId ? `crm_${campaignId}_${stepId || "0"}_${leadId}` : undefined,
                        async: true,
                    });
                    if (emailResult.success) {
                        resultStatus = "ACCEPTED";
                        providerName = emailResult.provider;
                        providerMsgId = emailResult.messageId;
                        costEstimate = 0; // Included in standard SMTP / provider tier
                    }
                    else {
                        resultStatus = "FAILED";
                        errorMessage = emailResult.error || "Email provider dispatch failure";
                    }
                    break;
                }
                // =========================================================================
                // B. WHATSAPP CHANNEL
                // =========================================================================
                case "WHATSAPP": {
                    providerName = "META_WHATSAPP";
                    const whatsappResult = await (0, outbound_1.sendOutboundProspectWhatsApp)({
                        to: recipient,
                        businessName: recipientName || "Valued Customer",
                        contactName: recipientName,
                        angle: contentBody,
                        companyId,
                    });
                    if (whatsappResult.success) {
                        resultStatus = "SENT";
                        providerName = whatsappResult.channel || "META_WHATSAPP";
                        providerMsgId = whatsappResult.messageId;
                        costEstimate = 0.05; // ~5 cents provider fee estimate
                    }
                    else {
                        resultStatus = "FAILED";
                        errorMessage = "WhatsApp dispatch failure";
                    }
                    break;
                }
                // =========================================================================
                // C. SMS CHANNEL
                // =========================================================================
                case "SMS": {
                    providerName = "TEXTSMS";
                    const smsResult = await smsService_1.SmsService.sendSms({
                        companyId,
                        mobile: recipient,
                        message: contentBody,
                    });
                    if (smsResult.success) {
                        resultStatus = "SENT";
                        providerMsgId = smsResult.providerMessageId;
                        costEstimate = smsResult.costEstimate;
                    }
                    else {
                        resultStatus = "FAILED";
                        errorMessage = smsResult.error || "SMS provider rejection";
                        costEstimate = smsResult.costEstimate;
                    }
                    break;
                }
                default:
                    throw new Error(`Unsupported outreach channel: ${channel}`);
            }
        }
        catch (err) {
            resultStatus = "FAILED";
            errorMessage = err.message || "Communication dispatch exception";
        }
        // 3. Update durable log with actual provider result
        const updatedLog = await prismadb_1.default.outreachMessageLog.update({
            where: { id: initialLog.id },
            data: {
                status: resultStatus,
                provider: providerName,
                providerMessageId: providerMsgId || null,
                errorMessage: errorMessage || null,
                costEstimate,
                sentAt: resultStatus === "SENT" || resultStatus === "ACCEPTED" ? new Date() : null,
            },
        });
        // 4. Update Lead automation status cleanly
        if (leadId) {
            await prismadb_1.default.lead.update({
                where: { id: leadId },
                data: {
                    automationStatus: resultStatus === "SENT" || resultStatus === "ACCEPTED" ? "sent" : "failed",
                    lastMessageAt: new Date(),
                    lastPingAt: new Date(),
                },
            }).catch((e) => console.warn("[CommunicationService] Failed to update lead status:", e));
            // Append to LeadConversation
            await prismadb_1.default.leadConversation.create({
                data: {
                    leadId,
                    message: contentBody,
                    direction: "out",
                },
            }).catch((e) => console.warn("[CommunicationService] Failed to log conversation:", e));
            // Log structured LeadActivity for timeline
            await prismadb_1.default.leadActivity.create({
                data: {
                    companyId,
                    leadId,
                    crmScope,
                    type: channel === "EMAIL" ? "EMAIL_SENT" : channel === "WHATSAPP" ? "WHATSAPP_SENT" : "SMS_SENT",
                    title: `${channel} ${resultStatus === "FAILED" ? "Failed" : "Sent"}${contentSubject ? `: ${contentSubject}` : ""}`,
                    description: resultStatus === "FAILED" ? errorMessage || "Delivery failed" : contentBody.slice(0, 240),
                    channel,
                    actorUserId: userId || null,
                    metadata: { campaignId, stepId, provider: providerName, status: resultStatus, logId: updatedLog.id },
                },
            }).catch(() => { });
        }
        return {
            success: resultStatus === "SENT" || resultStatus === "ACCEPTED",
            logId: updatedLog.id,
            status: resultStatus,
            provider: providerName,
            providerMessageId: providerMsgId,
            error: errorMessage,
            costEstimate,
        };
    }
    /**
     * Retrieves paginated communication history across all channels.
     */
    static async getHistory(params) {
        const { companyId, channel, status, leadId, search, page = 1, limit = 20 } = params;
        const where = { companyId };
        if (channel && channel !== "ALL") {
            where.channel = channel;
        }
        if (status && status !== "ALL") {
            where.status = status;
        }
        if (leadId) {
            where.leadId = leadId;
        }
        if (search && search.trim()) {
            where.OR = [
                { recipient: { contains: search.trim(), mode: "insensitive" } },
                { recipientName: { contains: search.trim(), mode: "insensitive" } },
                { contentBody: { contains: search.trim(), mode: "insensitive" } },
                { contentSubject: { contains: search.trim(), mode: "insensitive" } },
            ];
        }
        const skip = (page - 1) * limit;
        const [logs, total] = await Promise.all([
            prismadb_1.default.outreachMessageLog.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                include: {
                    lead: {
                        select: { id: true, name: true, phone: true, stage: true },
                    },
                    campaign: {
                        select: { id: true, name: true },
                    },
                },
            }),
            prismadb_1.default.outreachMessageLog.count({ where }),
        ]);
        return {
            logs,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        };
    }
    /**
     * Calculates comprehensive communication analytics & provider costs.
     */
    static async getAnalytics(companyId) {
        const logs = await prismadb_1.default.outreachMessageLog.findMany({
            where: { companyId },
            select: {
                channel: true,
                status: true,
                costEstimate: true,
            },
        });
        const summary = {
            totalMessages: logs.length,
            sentCount: 0,
            deliveredCount: 0,
            readCount: 0,
            repliedCount: 0,
            failedCount: 0,
            deliveryRate: 0,
            replyRate: 0,
            totalCostEstimate: 0,
            aiCreditsConsumed: 0,
            byChannel: {
                email: { sent: 0, delivered: 0, failed: 0 },
                whatsapp: { sent: 0, delivered: 0, read: 0, failed: 0 },
                sms: { sent: 0, delivered: 0, failed: 0 },
            },
        };
        for (const log of logs) {
            summary.totalCostEstimate += log.costEstimate || 0;
            const isDelivered = log.status === "DELIVERED" || log.status === "READ" || log.status === "REPLIED";
            const isSent = log.status === "SENT" || log.status === "ACCEPTED" || isDelivered;
            if (isSent)
                summary.sentCount++;
            if (isDelivered)
                summary.deliveredCount++;
            if (log.status === "READ")
                summary.readCount++;
            if (log.status === "REPLIED")
                summary.repliedCount++;
            if (log.status === "FAILED")
                summary.failedCount++;
            if (log.channel === "EMAIL") {
                if (isSent)
                    summary.byChannel.email.sent++;
                if (isDelivered)
                    summary.byChannel.email.delivered++;
                if (log.status === "FAILED")
                    summary.byChannel.email.failed++;
            }
            else if (log.channel === "WHATSAPP") {
                if (isSent)
                    summary.byChannel.whatsapp.sent++;
                if (isDelivered)
                    summary.byChannel.whatsapp.delivered++;
                if (log.status === "READ")
                    summary.byChannel.whatsapp.read++;
                if (log.status === "FAILED")
                    summary.byChannel.whatsapp.failed++;
            }
            else if (log.channel === "SMS") {
                if (isSent)
                    summary.byChannel.sms.sent++;
                if (isDelivered)
                    summary.byChannel.sms.delivered++;
                if (log.status === "FAILED")
                    summary.byChannel.sms.failed++;
            }
        }
        if (summary.sentCount > 0) {
            summary.deliveryRate = Math.round((summary.deliveredCount / summary.sentCount) * 100);
            summary.replyRate = Math.round((summary.repliedCount / summary.sentCount) * 100);
        }
        // Retrieve AI credits used specifically for outreach
        const aiUsage = await prismadb_1.default.aIUsage.aggregate({
            where: {
                companyId,
                feature: { in: ["outreach_copy", "marketing_email", "campaign_planning"] },
            },
            _sum: {
                creditsCost: true,
            },
        });
        summary.aiCreditsConsumed = aiUsage._sum.creditsCost || 0;
        return summary;
    }
}
exports.CommunicationService = CommunicationService;
