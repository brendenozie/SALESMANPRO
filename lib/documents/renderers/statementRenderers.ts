/**
 * Unified Statement of Account PDF Renderers
 * 1. Classic Statement of Account (statement-standard)
 * 2. Contemporary Executive Statement (statement-modern)
 * Follows the Clean White Letterhead Standard (white background, slate-50 cards, slate-200 borders, restrained color).
 */

import { jsPDF } from "jspdf";
import { StatementDocumentData } from "../types";
import {
  callAutoTable,
  formatCurrency,
  formatDate,
  addPageNumbersAndFooters,
  drawInfoCard,
  drawSignatureBlock,
  drawBrandedHeader,
  drawQrCode,
  resolveImageBase64,
  generateQrCodeDataUrl,
  hexToRgb,
} from "../pdfUtils";

/**
 * 1. Classic Statement of Account (statement-standard)
 */
export async function renderStatementStandard(data: StatementDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor = hexToRgb(data.company.primaryColor || "#1E3A8A");
  const accentColor = hexToRgb(data.company.accentColor || "#2563EB");
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/statement/${data.statementNumber}?company=${encodeURIComponent(data.company.name)}`
    ),
  ]);

  // Top white letterhead with brand header
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 14, 38, 15);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...primaryColor);
  doc.text(data.company.name, logoEndX + 2, 19);

  if (data.company.tagline) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(data.company.tagline, logoEndX + 2, 24);
  }

  // Right Header: STATEMENT OF ACCOUNT
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text("STATEMENT OF ACCOUNT", pageWidth - 14, 19, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(data.statementNumber, pageWidth - 14, 25, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Statement Date: ${formatDate(data.statementDate)}`, pageWidth - 14, 30, { align: "right" });
  doc.text(
    `Period: ${formatDate(data.startDate)} — ${formatDate(data.endDate)}`,
    pageWidth - 14,
    34,
    { align: "right" }
  );

  // Hairline rule
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(14, 38, pageWidth - 14, 38);

  // Customer Dossier & Account Info Cards
  const cardWidth = (pageWidth - 32) / 2;
  const cardTopY = 42;

  // Left Card: Customer Details
  const customerLines = [
    `Account Ref: ${data.customer.accountId || "N/A"}`,
    data.customer.email ? `Email: ${data.customer.email}` : "",
    data.customer.phone ? `Phone: ${data.customer.phone}` : "",
    data.customer.billingAddress || "",
    data.customer.taxId ? `Tax PIN: ${data.customer.taxId}` : "",
  ].filter(Boolean);

  drawInfoCard(
    doc,
    14,
    cardTopY,
    cardWidth,
    38,
    "STATEMENT FOR",
    [data.customer.name, ...customerLines]
  );

  // Right Card: Financial Summary Overview
  const summaryLines = [
    `Opening Balance: ${formatCurrency(data.openingBalance, currency)}`,
    `Total Invoiced (+): ${formatCurrency(data.invoicedTotal, currency)}`,
    `Total Payments (-): ${formatCurrency(data.paidTotal, currency)}`,
    `Closing Balance: ${formatCurrency(data.closingBalance, currency)}`,
  ];

  drawInfoCard(
    doc,
    14 + cardWidth + 4,
    cardTopY,
    cardWidth,
    38,
    "ACCOUNT SUMMARY",
    summaryLines
  );

  // KPI Balance Highlights (3-slot bar)
  const barY = 84;
  const colW = (pageWidth - 28) / 3;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, barY, pageWidth - 28, 14, 2, 2, "FD");

  // Slot 1: Total Invoiced
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("TOTAL INVOICED", 20, barY + 5);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrency(data.invoicedTotal, currency), 20, barY + 10.5);

  // Slot 2: Total Payments
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("TOTAL PAID", 14 + colW + 6, barY + 5);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(5, 150, 105); // emerald
  doc.text(formatCurrency(data.paidTotal, currency), 14 + colW + 6, barY + 10.5);

  // Slot 3: Net Amount Due
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("CURRENT AMOUNT DUE", 14 + colW * 2 + 6, barY + 5);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(220, 38, 38); // red if positive
  doc.text(formatCurrency(data.closingBalance, currency), 14 + colW * 2 + 6, barY + 10.5);

  // Transaction Ledger AutoTable
  const tableData = data.transactions.map((tx) => [
    formatDate(tx.date),
    tx.reference,
    tx.description,
    tx.dueDate ? formatDate(tx.dueDate) : "—",
    tx.amount > 0 ? formatCurrency(tx.amount, currency) : "—",
    tx.payment > 0 ? formatCurrency(tx.payment, currency) : "—",
    formatCurrency(tx.balance, currency),
  ]);

  callAutoTable(doc, {
    startY: 102,
    head: [["Date", "Reference", "Description", "Due Date", "Invoiced", "Paid / Credit", "Balance"]],
    body: tableData,
    theme: "plain",
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
      cellPadding: 3,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [30, 41, 59],
      cellPadding: 2.8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 24, fontStyle: "bold" },
      2: { cellWidth: "auto" },
      3: { cellWidth: 20, halign: "center" },
      4: { cellWidth: 26, halign: "right" },
      5: { cellWidth: 26, halign: "right", textColor: [5, 150, 105] },
      6: { cellWidth: 28, halign: "right", fontStyle: "bold" },
    },
    margin: { left: 14, right: 14 },
  });

  let currentY = (doc as any).lastAutoTable?.finalY || 180;
  if (currentY > 220) {
    doc.addPage();
    currentY = 20;
  } else {
    currentY += 8;
  }

  // Aging Analysis Buckets (Current, 1-30, 31-60, 61-90, 90+ Days)
  const agingCardW = pageWidth - 28;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, currentY, agingCardW, 20, 2, 2, "FD");

  // Header of aging bar
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, currentY, agingCardW, 7, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);

  const bucketW = agingCardW / 6;
  const buckets = [
    { label: "CURRENT", val: data.aging.current },
    { label: "1-30 DAYS", val: data.aging.days30 },
    { label: "31-60 DAYS", val: data.aging.days60 },
    { label: "61-90 DAYS", val: data.aging.days90 },
    { label: "91+ DAYS", val: data.aging.days90Plus },
    { label: "TOTAL OVERDUE", val: data.aging.totalDue },
  ];

  buckets.forEach((b, idx) => {
    const bx = 14 + idx * bucketW;
    doc.text(b.label, bx + bucketW / 2, currentY + 4.8, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const isOverdue = idx >= 1 && b.val > 0;
    doc.setTextColor(isOverdue ? 220 : 15, isOverdue ? 38 : 23, isOverdue ? 38 : 42);
    doc.text(formatCurrency(b.val, currency), bx + bucketW / 2, currentY + 14.5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
  });

  currentY += 26;

  // Remittance, QR & Signature section
  if (currentY > 235) {
    doc.addPage();
    currentY = 20;
  }

  // Draw QR code on left
  drawQrCode(doc, qrDataUrl, 14, currentY, 18, "Scan to Verify Statement");

  // Remittance text next to QR
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text("PAYMENT REMITTANCE INSTRUCTIONS", 38, currentY + 4);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const instructions =
    data.paymentInstructions ||
    `Please quote statement reference ${data.statementNumber} or Account ${data.customer.accountId || ""} for all wire and mobile money remittances.`;
  const splitInstr = doc.splitTextToSize(instructions, 80);
  doc.text(splitInstr, 38, currentY + 9);

  // Authorized Sign-off on right
  drawSignatureBlock(
    doc,
    pageWidth - 70,
    currentY,
    56,
    "Authorized Approval",
    data.company.name,
    "Credit Controller / Accounts"
  );

  // Footer & Page Numbers
  const footerNote =
    data.footerText || `Official Statement of Account — Issued by ${data.company.name}`;
  addPageNumbersAndFooters(doc, footerNote);

  return doc;
}

/**
 * 2. Contemporary Executive Statement (statement-modern)
 */
export async function renderStatementModern(data: StatementDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor = hexToRgb(data.company.primaryColor || "#0F172A");
  const accentColor = hexToRgb(data.company.accentColor || "#4F46E5");
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/statement/${data.statementNumber}?company=${encodeURIComponent(data.company.name)}`
    ),
  ]);

  // Clean White Top Header with indigo hairline accent
  doc.setFillColor(...accentColor);
  doc.rect(14, 10, pageWidth - 28, 1.2, "F");

  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 14, 38, 15);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...primaryColor);
  doc.text(data.company.name, logoEndX + 2, 21);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text("CUSTOMER STATEMENT", pageWidth - 14, 21, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Ref: ${data.statementNumber}`, pageWidth - 14, 27, { align: "right" });
  doc.text(`As of: ${formatDate(data.statementDate)}`, pageWidth - 14, 32, { align: "right" });

  // Dual Cards: Client Dossier and Summary
  const cardW = (pageWidth - 32) / 2;
  const clientLines = [
    data.customer.name,
    `Account: ${data.customer.accountId || "Active Client"}`,
    data.customer.email ? `Email: ${data.customer.email}` : "",
    data.customer.phone ? `Phone: ${data.customer.phone}` : "",
    data.customer.billingAddress || "",
  ].filter(Boolean);

  drawInfoCard(doc, 14, 38, cardW, 36, "ACCOUNT RECIPIENT", clientLines);

  const modernSummaryLines = [
    `Total Outstanding: ${formatCurrency(data.closingBalance, currency)}`,
    `Period: ${formatDate(data.startDate)} — ${formatDate(data.endDate)}`,
    `Total Debits: ${formatCurrency(data.invoicedTotal, currency)}`,
    `Total Credits: ${formatCurrency(data.paidTotal, currency)}`,
  ];

  drawInfoCard(doc, 14 + cardW + 4, 38, cardW, 36, "BALANCE OVERVIEW", modernSummaryLines);

  // Table
  const tableData = data.transactions.map((tx) => [
    formatDate(tx.date),
    tx.reference,
    tx.description,
    tx.dueDate ? formatDate(tx.dueDate) : "—",
    tx.amount > 0 ? formatCurrency(tx.amount, currency) : "—",
    tx.payment > 0 ? formatCurrency(tx.payment, currency) : "—",
    formatCurrency(tx.balance, currency),
  ]);

  callAutoTable(doc, {
    startY: 80,
    head: [["Date", "Ref", "Particulars", "Due Date", "Debit (+)", "Credit (-)", "Balance"]],
    body: tableData,
    theme: "plain",
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
      cellPadding: 3,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [30, 41, 59],
      cellPadding: 2.8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 22, fontStyle: "bold" },
      2: { cellWidth: "auto" },
      3: { cellWidth: 20, halign: "center" },
      4: { cellWidth: 26, halign: "right" },
      5: { cellWidth: 26, halign: "right", textColor: [16, 185, 129] },
      6: { cellWidth: 28, halign: "right", fontStyle: "bold" },
    },
    margin: { left: 14, right: 14 },
  });

  let currentY = (doc as any).lastAutoTable?.finalY || 180;
  if (currentY > 220) {
    doc.addPage();
    currentY = 20;
  } else {
    currentY += 8;
  }

  // Aging Summary Box
  const agingCardW = pageWidth - 28;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, currentY, agingCardW, 18, 2, 2, "FD");

  const bucketW = agingCardW / 5;
  const buckets = [
    { label: "CURRENT", val: data.aging.current },
    { label: "1-30 DAYS", val: data.aging.days30 },
    { label: "31-60 DAYS", val: data.aging.days60 },
    { label: "61-90 DAYS", val: data.aging.days90 },
    { label: "90+ DAYS OVERDUE", val: data.aging.days90Plus },
  ];

  buckets.forEach((b, idx) => {
    const bx = 14 + idx * bucketW;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(b.label, bx + bucketW / 2, currentY + 5.5, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    const isOverdue = idx >= 1 && b.val > 0;
    doc.setTextColor(isOverdue ? 220 : 15, isOverdue ? 38 : 23, isOverdue ? 38 : 42);
    doc.text(formatCurrency(b.val, currency), bx + bucketW / 2, currentY + 13, { align: "center" });
  });

  currentY += 24;

  if (currentY > 240) {
    doc.addPage();
    currentY = 20;
  }

  drawQrCode(doc, qrDataUrl, 14, currentY, 18, "Scan to Verify");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text("SETTLEMENT & REMITTANCE", 38, currentY + 4);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const instructions =
    data.paymentInstructions ||
    `All remittances should reference Account ${data.customer.accountId || data.customer.name} and Statement ${data.statementNumber}.`;
  doc.text(doc.splitTextToSize(instructions, 80), 38, currentY + 9);

  drawSignatureBlock(
    doc,
    pageWidth - 70,
    currentY,
    56,
    "Authorized Signatory",
    data.company.name,
    "Finance & Accounts"
  );

  addPageNumbersAndFooters(
    doc,
    data.footerText || `Confidential Customer Statement — ${data.company.name}`
  );

  return doc;
}
