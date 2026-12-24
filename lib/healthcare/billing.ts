/**
 * lib/healthcare/billing.ts
 *
 * Shared rules for patient invoices.
 */
import type { PermissionId } from "@/lib/rbac";

export const BILLING_READ: PermissionId[] = ["healthcare.manage", "pos.create_sale", "finance.view", "finance.transactions"];
export const BILLING_WRITE: PermissionId[] = ["healthcare.manage", "pos.create_sale", "finance.transactions"];
export const PAYMENT_METHODS = ["CASH", "MPESA", "CARD", "BANK_TRANSFER", "INSURANCE", "CHEQUE"];

const money = (n: number) => Math.round(n * 100) / 100;
const day = (d?: Date | string | null) => (d ? new Date(d).toISOString().split("T")[0] : "");

export function invoiceAmount(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? money(n) : null;
}

export function invoiceItems(items: unknown): unknown[] {
  if (Array.isArray(items)) return items;
  if (typeof items === "string") {
    try {
      const parsed = JSON.parse(items);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return items.trim() ? [items] : [];
    }
  }
  return items ? [items] : [];
}

/** Invoices settled before payments were recorded have no amountPaid. */
export const paidOn = (i: { status: string; amount: number; amountPaid?: number | null }) =>
  i.status === "PAID" ? i.amount : money(i.amountPaid || 0);
export const balanceOf = (i: { status: string; amount: number; amountPaid?: number | null }) =>
  ["PAID", "CANCELED", "CANCELLED"].includes(i.status) ? 0 : Math.max(0, money(i.amount - paidOn(i)));

/** Carries both the older field names and those the billing screen reads. */
export function formatInvoice(invoice: any) {
  const items = invoiceItems(invoice.items);
  const issued = day(invoice.invoiceDate);
  return {
    id: invoice.id,
    patientId: invoice.patientId,
    patientName: invoice.patient?.name || "N/A",
    amount: invoice.amount,
    amountPaid: paidOn(invoice),
    balance: balanceOf(invoice),
    payments: invoice.payments || [],
    date: issued || "N/A",
    dueDate: day(invoice.dueDate) || "",
    status: invoice.status,
    items,
    notes: invoice.notes || "",
    createdAt: invoice.createdAt ? new Date(invoice.createdAt).toLocaleDateString() : "N/A",
    userId: invoice.patientId,
    userName: invoice.patient?.name || "N/A",
    userEmail: invoice.patient?.email || "",
    amountDue: invoice.amount,
    issuedDate: issued,
    lineItems: items,
  };
}
