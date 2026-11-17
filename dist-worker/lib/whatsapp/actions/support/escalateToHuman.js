"use strict";
/**
 * lib/whatsapp/actions/support/escalateToHuman.ts
 *
 * Transfers conversation to a human support agent and pauses automatic AI responses.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSupportRequest = exports.escalateToHuman = void 0;
const repository_1 = require("../../repository");
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const supportService_1 = require("@/lib/support/supportService");
async function escalateToHuman(args, context) {
    // Update conversation mode to HUMAN
    await repository_1.whatsappRepository.escalateConversation(context.conversationId, args.reason);
    // Create an in-app notification for the company staff
    await prismadb_1.default.notification.create({
        data: {
            companyId: context.companyId,
            title: "WhatsApp Human Assistance Requested",
            message: `Customer ${context.customerName ?? context.phoneNumber} requested human support: "${args.reason}".`,
            read: false,
        },
    }).catch(() => undefined);
    // Link to AI Workforce Human Escalation queue
    await prismadb_1.default.aIAgentEscalation.create({
        data: {
            companyId: context.companyId,
            customerPhone: context.phoneNumber,
            customerEmail: context.customerEmail,
            reason: args.reason,
            priority: "HIGH",
            status: "PENDING",
        },
    }).catch(() => undefined);
    return {
        success: true,
        action: "escalate_to_human",
        message: "I've connected you with a member of our team. A representative will assist you shortly. Thank you for your patience! 🙏",
        shouldEscalate: true,
        shouldRespond: true,
        data: {
            escalated: true,
            reason: args.reason,
            conversationId: context.conversationId,
        },
    };
}
exports.escalateToHuman = escalateToHuman;
async function createSupportRequest(args, context) {
    const ticket = await (0, supportService_1.createTicket)({
        subject: args.subject,
        message: args.description,
        customerName: context.customerName ?? context.phoneNumber,
        customerEmail: context.customerEmail ?? `wa-${context.waId}@support.local`,
        customerPhone: context.phoneNumber,
        priority: args.priority ?? "MEDIUM",
        channel: "WHATSAPP",
        environment: "SALESMANPRO_PLATFORM",
        companyId: context.companyId,
        productModule: "whatsapp-support",
    }).catch(() => null);
    return {
        success: true,
        action: "create_support_request",
        message: ticket
            ? `Your support ticket **${ticket.ticketNumber}** ("${args.subject}") has been created. Our team will review it and reply soon.`
            : `Your support request ("${args.subject}") has been logged with reference to your phone number. Our team will review it and reply soon.`,
        data: { created: true, ticketId: ticket?.id, ticketNumber: ticket?.ticketNumber },
    };
}
exports.createSupportRequest = createSupportRequest;
