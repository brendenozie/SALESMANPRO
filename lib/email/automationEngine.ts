/**
 * lib/email/automationEngine.ts
 *
 * 13-Trigger Business Email Automation Engine for SalesmanPro.
 * Evaluates active tenant EmailAutomationRules, applies conditional filters,
 * renders tenant EmailTemplates with business branding, dispatches via EmailService,
 * and records durable EmailAutomationRun logs.
 */

import prisma from "@/server/db/prismadb";
import { EmailService } from "./emailService";
import { renderCustomTemplate } from "./templateEngine";

export const EMAIL_AUTOMATION_TRIGGERS = [
  { id: "NEW_CUSTOMER", label: "New Customer Created", category: "CRM" },
  { id: "NEW_LEAD", label: "New Lead Captured", category: "CRM" },
  { id: "NEW_ORDER", label: "New Order Placed", category: "ERP" },
  { id: "ORDER_STATUS_CHANGED", label: "Order Status Changed", category: "ERP" },
  { id: "PAYMENT_COMPLETED", label: "Payment Completed", category: "ERP" },
  { id: "INVOICE_CREATED", label: "Invoice Created", category: "ERP" },
  { id: "INVOICE_OVERDUE", label: "Invoice Overdue", category: "ERP" },
  { id: "BOOKING_CREATED", label: "Booking Created", category: "BOOKING" },
  { id: "BOOKING_APPROACHING", label: "Booking Approaching", category: "BOOKING" },
  { id: "BOOKING_CANCELLED", label: "Booking Cancelled", category: "BOOKING" },
  { id: "SERVICE_JOB_COMPLETED", label: "Service Job Completed", category: "ERP" },
  { id: "SUPPORT_TICKET_CREATED", label: "Support Ticket Created", category: "SUPPORT" },
  { id: "CUSTOMER_INQUIRY_RECEIVED", label: "Customer Inquiry Received", category: "SUPPORT" },
] as const;

export type EmailAutomationTriggerId = (typeof EMAIL_AUTOMATION_TRIGGERS)[number]["id"];

/**
 * Evaluates simple key-value equality/contains conditions against event variables.
 */
export function evaluateRuleConditions(
  conditions: Record<string, any> | null | undefined,
  variables: Record<string, any>
): boolean {
  if (!conditions || typeof conditions !== "object" || Object.keys(conditions).length === 0) {
    return true;
  }
  for (const [key, expected] of Object.entries(conditions)) {
    if (expected === "" || expected === null || expected === undefined) continue;
    const actual = variables[key];
    if (actual === undefined || actual === null) return false;
    if (String(actual).toLowerCase() !== String(expected).toLowerCase()) {
      return false;
    }
  }
  return true;
}

export async function triggerEmailAutomation(params: {
  companyId: string;
  triggerEvent: EmailAutomationTriggerId;
  recipientEmail?: string | null;
  recipientName?: string | null;
  variables?: Record<string, any>;
  entityId?: string;
}): Promise<{ matchedRules: number; sent: number; skipped: number; failed: number }> {
  const { companyId, triggerEvent, recipientEmail, recipientName, variables = {}, entityId } = params;

  const [rules, company] = await Promise.all([
    prisma.emailAutomationRule.findMany({
      where: { companyId, triggerEvent, isActive: true },
      include: { template: true },
    }),
    prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, contactEmail: true, contactPhone: true, logoUrl: true },
    }),
  ]);

  if (rules.length === 0) {
    return { matchedRules: 0, sent: 0, skipped: 0, failed: 0 };
  }

  const mergedVars: Record<string, any> = {
    businessName: company?.name || "SalesmanPro Store",
    businessEmail: company?.contactEmail || "",
    businessPhone: company?.contactPhone || "",
    businessLogo: company?.logoUrl || "",
    customerName: recipientName || "Valued Customer",
    ...variables,
  };

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const rule of rules) {
    const condMatch = evaluateRuleConditions(rule.conditionsJson as any, mergedVars);
    const targetEmail =
      rule.recipientRule === "CUSTOM"
        ? rule.customRecipient
        : rule.recipientRule === "STORE_ADMIN"
        ? company?.contactEmail
        : recipientEmail;

    if (!condMatch || !targetEmail || !targetEmail.includes("@")) {
      skipped++;
      await prisma.emailAutomationRun.create({
        data: {
          companyId,
          ruleId: rule.id,
          triggerEvent,
          recipient: targetEmail || "none",
          status: "SKIPPED",
          error: !condMatch ? "Conditions did not match" : "No valid recipient email resolved",
          metadata: { entityId },
        },
      });
      continue;
    }

    try {
      const rendered = rule.template
        ? renderCustomTemplate({
            subjectTemplate: rule.template.subjectTemplate,
            htmlTemplate: rule.template.htmlTemplate,
            variables: mergedVars,
          })
        : {
            subject: `${rule.name} — ${mergedVars.businessName}`,
            html: `<p>Hello ${mergedVars.customerName},</p><p>This is an automated update regarding <strong>${triggerEvent.replace(/_/g, " ")}</strong>.</p>`,
            text: `Hello ${mergedVars.customerName}, automated update regarding ${triggerEvent}.`,
          };

      const idempotencyKey = entityId
        ? `auto_${rule.id}_${entityId}_${targetEmail.toLowerCase()}`
        : undefined;

      const sendRes = await EmailService.sendEmail({
        tenantType: "STORE",
        companyId,
        identityId: rule.identityId || undefined,
        category: "TRANSACTIONAL",
        template: "CUSTOM_NEWSLETTER",
        recipient: targetEmail,
        data: {
          subject: rendered.subject,
          htmlContent: rendered.html,
          recipientName: mergedVars.customerName,
        },
        async: true,
        idempotencyKey,
      });

      const status = sendRes.success ? "SENT" : "FAILED";
      if (sendRes.success) sent++;
      else failed++;

      await Promise.all([
        prisma.emailAutomationRun.create({
          data: {
            companyId,
            ruleId: rule.id,
            triggerEvent,
            recipient: targetEmail,
            status,
            error: sendRes.error || null,
            metadata: { entityId, messageId: sendRes.messageId },
          },
        }),
        prisma.emailAutomationRule.update({
          where: { id: rule.id },
          data: {
            runCount: { increment: 1 },
            lastTriggeredAt: new Date(),
            lastError: sendRes.success ? null : sendRes.error || "Dispatch failed",
          },
        }),
      ]);
    } catch (err: any) {
      failed++;
      await prisma.emailAutomationRun.create({
        data: {
          companyId,
          ruleId: rule.id,
          triggerEvent,
          recipient: targetEmail,
          status: "FAILED",
          error: err?.message || "Automation execution error",
          metadata: { entityId },
        },
      });
    }
  }

  return { matchedRules: rules.length, sent, skipped, failed };
}
