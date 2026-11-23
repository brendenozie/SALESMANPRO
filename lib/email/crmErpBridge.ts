/**
 * lib/email/crmErpBridge.ts
 *
 * Deep CRM & ERP Email Bridge:
 * - Dispatches emails directly from Orders, Invoices, Bookings, Leads, and Customers
 * - Links the resulting EmailThread directly to the ERP/CRM entity ID for unified timeline visibility
 */

import prisma from "@/server/db/prismadb";
import { sendFromUnifiedInbox } from "./mailbox/mailboxSyncService";

export type ErpEmailEntityType = "ORDER" | "INVOICE" | "BOOKING" | "LEAD" | "CUSTOMER";

export async function sendErpDocumentEmail(params: {
  companyId: string;
  userId: string;
  entityType: ErpEmailEntityType;
  entityId: string;
  recipientEmail: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  accountId?: string | null;
  identityId?: string | null;
  signatureId?: string | null;
  attachments?: Array<{ filename: string; mimeType: string; contentBase64: string }>;
}) {
  const result = await sendFromUnifiedInbox({
    companyId: params.companyId,
    userId: params.userId,
    accountId: params.accountId,
    identityId: params.identityId,
    to: [params.recipientEmail],
    subject: params.subject,
    htmlBody: params.htmlBody,
    textBody: params.textBody,
    signatureId: params.signatureId,
    attachments: params.attachments,
    mode: "SEND",
    idempotencyKey: `erp_${params.entityType}_${params.entityId}_${Date.now()}`,
  });

  if (result.threadId) {
    const linkData: Record<string, any> = {};
    if (params.entityType === "ORDER") linkData.linkedOrderId = params.entityId;
    else if (params.entityType === "INVOICE") linkData.linkedInvoiceId = params.entityId;
    else if (params.entityType === "LEAD") linkData.linkedLeadId = params.entityId;
    else if (params.entityType === "CUSTOMER") linkData.linkedContactId = params.entityId;

    if (Object.keys(linkData).length > 0) {
      await prisma.emailThread.update({
        where: { id: result.threadId },
        data: linkData,
      });
    }
  }

  return result;
}
