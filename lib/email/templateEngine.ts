/**
 * lib/email/templateEngine.ts
 *
 * Tenant-Customizable Email Template Studio Engine.
 * Supports dynamic variable extraction, HTML-safe interpolation, validation,
 * and reusable starter templates for Orders, Invoices, Bookings, Support, CRM, and Sales.
 */

import { sanitizeEmailHtml } from "./mailbox/threadingEngine";

export const SUPPORTED_TEMPLATE_VARIABLES = [
  "businessName",
  "customerName",
  "orderNumber",
  "invoiceNumber",
  "bookingDate",
  "amount",
  "businessEmail",
  "businessPhone",
  "businessLogo",
  "ticketNumber",
  "status",
  "actionUrl",
] as const;

export interface StarterEmailTemplate {
  slug: string;
  name: string;
  category: "TRANSACTIONAL" | "CRM" | "SUPPORT" | "SALES" | "BOOKING" | "INVOICE" | "MARKETING";
  subjectTemplate: string;
  htmlTemplate: string;
}

export const STARTER_EMAIL_TEMPLATES: StarterEmailTemplate[] = [
  {
    slug: "invoice-issued",
    name: "Invoice Issued Notice",
    category: "INVOICE",
    subjectTemplate: "Invoice #{{invoiceNumber}} from {{businessName}}",
    htmlTemplate:
      "<p>Hello {{customerName}},</p><p>Your invoice <strong>#{{invoiceNumber}}</strong> for <strong>{{amount}}</strong> is ready.</p><p>Please reach out to {{businessEmail}} if you have any questions.</p><p>Best regards,<br/>{{businessName}}</p>",
  },
  {
    slug: "booking-confirmed",
    name: "Booking Confirmation",
    category: "BOOKING",
    subjectTemplate: "Booking Confirmed for {{bookingDate}} — {{businessName}}",
    htmlTemplate:
      "<p>Hello {{customerName}},</p><p>Your booking with <strong>{{businessName}}</strong> is confirmed for <strong>{{bookingDate}}</strong>.</p><p>Need to reschedule? Call us on {{businessPhone}} or reply to this email.</p>",
  },
  {
    slug: "order-status-update",
    name: "Order Status Update",
    category: "TRANSACTIONAL",
    subjectTemplate: "Order #{{orderNumber}} is now {{status}}",
    htmlTemplate:
      "<p>Hello {{customerName}},</p><p>Your order <strong>#{{orderNumber}}</strong> with {{businessName}} has been updated to: <strong>{{status}}</strong>.</p><p>Thank you for shopping with us!</p>",
  },
  {
    slug: "support-ticket-ack",
    name: "Support Ticket Received",
    category: "SUPPORT",
    subjectTemplate: "[Ticket #{{ticketNumber}}] We received your request — {{businessName}}",
    htmlTemplate:
      "<p>Hi {{customerName}},</p><p>Thanks for contacting {{businessName}} Support. Your ticket <strong>#{{ticketNumber}}</strong> has been logged and our team will respond shortly.</p>",
  },
  {
    slug: "lead-welcome-followup",
    name: "New Lead Follow-Up",
    category: "CRM",
    subjectTemplate: "Great connecting with you — {{businessName}}",
    htmlTemplate:
      "<p>Hi {{customerName}},</p><p>Thank you for your interest in <strong>{{businessName}}</strong>. Reply directly to this email or call {{businessPhone}} to discuss how we can help.</p>",
  },
];

function escapeHtmlValue(val: any): string {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Extracts all {{variableName}} tokens referenced in one or more template strings.
 */
export function extractTemplateVariables(...inputs: Array<string | undefined | null>): string[] {
  const found = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  for (const input of inputs) {
    if (!input) continue;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(input)) !== null) {
      found.add(match[1]);
    }
  }
  return Array.from(found);
}

/**
 * Validates template syntax (balanced braces, non-empty subject/body, no script tags).
 */
export function validateTemplateSyntax(
  subjectTemplate: string,
  htmlTemplate: string
): { valid: boolean; errors: string[]; variables: string[] } {
  const errors: string[] = [];
  if (!subjectTemplate?.trim()) errors.push("Subject template is required");
  if (!htmlTemplate?.trim()) errors.push("HTML template body is required");

  const checkBalanced = (label: string, text: string) => {
    const opens = (text.match(/\{\{/g) || []).length;
    const closes = (text.match(/\}\}/g) || []).length;
    if (opens !== closes) {
      errors.push(`${label} has unbalanced {{ }} variable braces`);
    }
  };
  checkBalanced("Subject", subjectTemplate || "");
  checkBalanced("HTML body", htmlTemplate || "");

  if (/<\s*script\b/i.test(htmlTemplate || "")) {
    errors.push("HTML template must not contain <script> tags");
  }

  return {
    valid: errors.length === 0,
    errors,
    variables: extractTemplateVariables(subjectTemplate, htmlTemplate),
  };
}

/**
 * Safely interpolates {{variables}} into subject and sanitized HTML body.
 */
export function renderCustomTemplate(params: {
  subjectTemplate: string;
  htmlTemplate: string;
  variables: Record<string, any>;
}): { subject: string; html: string; text: string } {
  const { subjectTemplate, htmlTemplate, variables } = params;

  const subject = subjectTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
    const val = variables[key];
    return val !== undefined && val !== null ? String(val) : "";
  });

  const safeTemplate = sanitizeEmailHtml(htmlTemplate);
  const html = safeTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
    const val = variables[key];
    return val !== undefined && val !== null ? escapeHtmlValue(val) : "";
  });

  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return { subject, html, text };
}
