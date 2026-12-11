/**
 * Unified Invoice PDF Renderers (5 Distinct Premium Designs)
 * 1. Modern Corporate (invoice-corporate / invoice-classic)
 * 2. Contemporary Minimal (invoice-minimal / invoice-modern)
 * 3. Premium Business / Luxury Executive (invoice-executive)
 * 4. Retail & POS Compact Invoice (invoice-pos)
 * 5. Branded Creative (invoice-creative)
 */

import { jsPDF } from "jspdf";
import { InvoiceDocumentData } from "../types";
import {
  callAutoTable,
  formatCurrency,
  formatDate,
  addPageNumbersAndFooters,
  drawBadge,
  drawInfoCard,
  drawSignatureBlock,
  drawBrandedHeader,
  drawQrCode,
  resolveImageBase64,
  generateQrCodeDataUrl,
  hexToRgb,
} from "../pdfUtils";

type RGB = [number, number, number];

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] * (1 - t) + b[0] * t),
    Math.round(a[1] * (1 - t) + b[1] * t),
    Math.round(a[2] * (1 - t) + b[2] * t),
  ];
}

function fitSingleLine(doc: jsPDF, text: string, maxWidth: number): string {
  if (!text || doc.getTextWidth(text) <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && doc.getTextWidth(`${clipped}…`) > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function resolveStatusVariant(status: string): "SUCCESS" | "DANGER" | "WARNING" {
  if (status === "PAID") return "SUCCESS";
  if (status === "OVERDUE") return "DANGER";
  return "WARNING";
}

// ============================================================================
// 1. MODERN CORPORATE INVOICE (Template 1)
// ============================================================================

export async function renderInvoiceCorporate(data: InvoiceDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#1E3A8A");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.92);
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/invoice/${data.invoiceNumber}?company=${encodeURIComponent(data.company.name)}`
    ),
  ]);

  // Top Accent Bar
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 3, "F");

  // Header Brand Area
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 13, 38, 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15.5);
  doc.setTextColor(...primaryColor);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 19.5);

  if (data.company.tagline) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text(fitSingleLine(doc, data.company.tagline, 105), logoEndX + 2, 24.5);
  }

  // Right Header: INVOICE Title & Metadata
  doc.setFont("helvetica", "bold");
  doc.setFontSize(21);
  doc.setTextColor(15, 23, 42);
  doc.text(data.documentTitle || "INVOICE", pageWidth - 14, 19.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(data.invoiceNumber, pageWidth - 14, 25, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`Issue Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 30, { align: "right" });
  doc.text(`Due Date: ${formatDate(data.dueDate)}`, pageWidth - 14, 35, { align: "right" });

  drawBadge(doc, data.status, pageWidth - 32, 41, resolveStatusVariant(data.status));

  // Primary Brand Divider
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 46.5, pageWidth - 14, 46.5);

  // Address Dossiers (Billed From vs Billed To)
  const companyLocation = [data.company.address, data.company.city, data.company.country]
    .filter(Boolean)
    .join(", ");
  const companyLines = [
    companyLocation || "Head Office",
    `Tel: ${data.company.contactPhone || "—"}`,
    `Email: ${data.company.contactEmail || "—"}`,
    data.company.taxPin ? `Tax PIN: ${data.company.taxPin}` : "",
  ].filter(Boolean);

  const customerLocation = [data.customer.billingAddress, data.customer.shippingAddress]
    .filter(Boolean)
    .join(" | ");
  const customerLines = [
    data.customer.name,
    customerLocation || "Direct Account",
    data.customer.phone ? `Phone: ${data.customer.phone}` : "",
    data.customer.email ? `Email: ${data.customer.email}` : "",
    data.customer.taxId ? `Customer Tax PIN: ${data.customer.taxId}` : "",
  ].filter(Boolean);

  const cardWidth = (pageWidth - 32) / 2;
  drawInfoCard(doc, 14, 50.5, cardWidth, 27.5, "Billed From (Merchant)", companyLines, primaryColor);
  drawInfoCard(
    doc,
    14 + cardWidth + 4,
    50.5,
    cardWidth,
    27.5,
    "Billed To (Client / Customer)",
    customerLines,
    [203, 213, 225]
  );

  // Itemized Table
  const tableRows = data.items.map((it) => [
    it.sku || "—",
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    it.discount ? `${it.discount}%` : "—",
    it.taxRate ? `${it.taxRate}%` : "0%",
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 82.5,
    head: [["Item / SKU", "Description", "Qty", "Unit Price", "Discount", "Tax", "Amount"]],
    body: tableRows,
    theme: "striped",
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
      halign: "left",
    },
    columnStyles: {
      0: { cellWidth: 24, font: "courier", fontSize: 7.8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 14 },
      3: { halign: "right", cellWidth: 26 },
      4: { halign: "center", cellWidth: 16 },
      5: { halign: "center", cellWidth: 14 },
      6: { halign: "right", cellWidth: 28, fontStyle: "bold" },
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.8,
      overflow: "linebreak",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 6;

  // Financial Breakdown Card (Right Column)
  const totalsX = pageWidth - 82;
  const totalsW = 68;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(totalsX - 3, finalY - 2, totalsW + 3, 38, 1.5, 1.5, "FD");

  let curY = finalY + 3.5;
  const printLine = (label: string, val: string, isBold = false, textColor?: RGB) => {
    doc.setFont("helvetica", isBold ? "bold" : "normal");
    doc.setFontSize(isBold ? 9 : 8.2);
    if (textColor) doc.setTextColor(...textColor);
    else doc.setTextColor(30, 41, 59);
    doc.text(label, totalsX, curY);
    doc.text(val, pageWidth - 15.5, curY, { align: "right" });
    curY += 5.2;
  };

  printLine("Subtotal:", formatCurrency(data.subtotal, currency));
  if (data.discountTotal > 0) {
    printLine(
      "Discount Total:",
      `-${formatCurrency(data.discountTotal, currency)}`,
      false,
      [225, 29, 72]
    );
  }
  printLine("Value Added Tax:", formatCurrency(data.taxTotal, currency));

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(totalsX, curY - 1.5, pageWidth - 15.5, curY - 1.5);
  curY += 1.2;

  printLine("Grand Total:", formatCurrency(data.grandTotal, currency), true, primaryColor);
  printLine("Amount Paid:", formatCurrency(data.amountPaid, currency), false, [5, 150, 105]);

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.55);
  doc.line(totalsX, curY - 1.5, pageWidth - 15.5, curY - 1.5);
  curY += 1.5;

  const dueColor: RGB = data.amountDue > 0 ? [225, 29, 72] : [5, 150, 105];
  printLine("Balance Due:", formatCurrency(data.amountDue, currency), true, dueColor);

  // Left Section: Payment Instructions, QR Code & Terms
  let leftY = finalY;
  const leftWidth = totalsX - 24;

  if (data.paymentInstructions || data.company.paymentInstructions) {
    doc.setFillColor(...primarySoft);
    doc.roundedRect(14, leftY - 2, leftWidth, 14, 1.5, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...primaryColor);
    doc.text("PAYMENT INSTRUCTIONS & BANKING", 17, leftY + 2.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    const splitInstr = doc.splitTextToSize(
      data.paymentInstructions || data.company.paymentInstructions || "",
      leftWidth - 6
    );
    doc.text(splitInstr.slice(0, 2), 17, leftY + 7);
    leftY += 16;
  }

  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, leftY, 19, "Scan to Verify Invoice");
  }

  if (data.terms) {
    const termsX = qrDataUrl ? 40 : 14;
    const termsW = totalsX - termsX - 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text("TERMS & CONDITIONS", termsX, leftY + 2.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    const splitTerms = doc.splitTextToSize(data.terms, termsW);
    doc.text(splitTerms.slice(0, 4), termsX, leftY + 6.5);
  }

  drawSignatureBlock(
    doc,
    totalsX - 2,
    Math.max(curY + 6, leftY + 22),
    67,
    "Authorized Signatory",
    data.company.name,
    "Finance & Billing Dept"
  );

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 2. CONTEMPORARY MINIMAL INVOICE (Template 2)
// ============================================================================

export async function renderInvoiceMinimal(data: InvoiceDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const accentColor: RGB = hexToRgb(
    data.company.accentColor || data.company.primaryColor || "#2563EB"
  );
  const accentSoft: RGB = mixRgb(accentColor, [255, 255, 255], 0.92);

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/invoice/${data.invoiceNumber}`),
  ]);

  // Clean Minimal Header
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 12, 36, 15);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 18.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  const contactText = [
    data.company.address,
    data.company.contactPhone,
    data.company.contactEmail,
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, contactText, 110), logoEndX + 2, 24);

  // Right Invoice Title & Number
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.documentTitle || "TAX INVOICE", pageWidth - 14, 18.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...accentColor);
  doc.text(data.invoiceNumber, pageWidth - 14, 24, { align: "right" });

  // Hairline Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 31, pageWidth - 14, 31);

  // Metadata Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 35, pageWidth - 28, 14, 1.5, 1.5, "FD");

  const drawMetaCell = (label: string, val: string, x: number) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(label, x, 40.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(val, x, 45.8);
  };

  drawMetaCell("ISSUE DATE", formatDate(data.issueDate), 20);
  drawMetaCell("DUE DATE", formatDate(data.dueDate), 66);
  drawMetaCell("CURRENCY", currency, 112);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text("STATUS", 152, 40.5);
  drawBadge(doc, data.status, 152, 46.5, resolveStatusVariant(data.status));

  // Client Strip
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 52.5, pageWidth - 28, 17.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(...accentColor);
  doc.text("BILLED TO", 20, 57.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customer.name, 20, 63);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const custContact = [
    data.customer.email,
    data.customer.phone,
    data.customer.taxId ? `Tax PIN: ${data.customer.taxId}` : "",
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, custContact, pageWidth - 40), 20, 67.5);

  // Minimal Line Items Table
  const tableRows = data.items.map((it) => [
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    it.discount ? `${it.discount}%` : "—",
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 74,
    head: [["Item Description", "Qty", "Unit Price", "Discount", "Total Amount"]],
    body: tableRows,
    theme: "plain",
    headStyles: {
      fillColor: accentSoft,
      textColor: [15, 23, 42],
      fontStyle: "bold",
      fontSize: 8.3,
      halign: "left",
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "center", cellWidth: 18 },
      2: { halign: "right", cellWidth: 32 },
      3: { halign: "center", cellWidth: 20 },
      4: { halign: "right", cellWidth: 36, fontStyle: "bold" },
    },
    styles: {
      fontSize: 8,
      cellPadding: 3,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 8;

  // Totals Block (Right)
  const totalsX = pageWidth - 78;
  let curY = finalY;
  const printRow = (lbl: string, val: string, bold = false, color?: RGB) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 9 : 8.3);
    if (color) doc.setTextColor(...color);
    else doc.setTextColor(15, 23, 42);
    doc.text(lbl, totalsX, curY);
    doc.text(val, pageWidth - 14, curY, { align: "right" });
    curY += 5.2;
  };

  printRow("Subtotal", formatCurrency(data.subtotal, currency));
  if (data.discountTotal > 0) {
    printRow("Discount", `-${formatCurrency(data.discountTotal, currency)}`, false, [225, 29, 72]);
  }
  printRow("VAT / Sales Tax", formatCurrency(data.taxTotal, currency));

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(totalsX, curY - 1.5, pageWidth - 14, curY - 1.5);
  curY += 1.2;

  printRow("Grand Total", formatCurrency(data.grandTotal, currency), true, [15, 23, 42]);
  printRow("Paid to Date", formatCurrency(data.amountPaid, currency), false, [5, 150, 105]);

  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.6);
  doc.line(totalsX, curY - 1.5, pageWidth - 14, curY - 1.5);
  curY += 1.5;

  printRow(
    "Balance Due",
    formatCurrency(data.amountDue, currency),
    true,
    data.amountDue > 0 ? [225, 29, 72] : [5, 150, 105]
  );

  // Left Payment Instructions & QR
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY, 18, "Scan to Pay / Verify");
  }

  if (data.paymentInstructions || data.company.paymentInstructions) {
    const instrX = qrDataUrl ? 38 : 14;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text("PAYMENT METHOD & INSTRUCTIONS", instrX, finalY + 3);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    const split = doc.splitTextToSize(
      data.paymentInstructions || data.company.paymentInstructions || "",
      totalsX - instrX - 5
    );
    doc.text(split, instrX, finalY + 7.5);
  }

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 3. PREMIUM BUSINESS / LUXURY EXECUTIVE INVOICE (Template 3)
// ============================================================================

export async function renderInvoiceExecutive(data: InvoiceDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const emeraldColor: RGB = [4, 120, 87];
  const goldColor: RGB = [180, 83, 9];

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/invoice/${data.invoiceNumber}?luxury=true`),
  ]);

  // Top Gold Accent Ribbon
  doc.setFillColor(...goldColor);
  doc.rect(0, 0, pageWidth, 3.5, "F");

  // Executive Header
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 10, 40, 16);

  doc.setFont("times", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(...emeraldColor);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitSingleLine(
      doc,
      [data.company.address, data.company.city, data.company.contactPhone ? `Tel: ${data.company.contactPhone}` : ""]
        .filter(Boolean)
        .join(" | "),
      110
    ),
    logoEndX + 2,
    23.5
  );

  if (data.company.taxPin) {
    doc.text(`Statutory Tax ID: ${data.company.taxPin}`, logoEndX + 2, 28);
  }

  // Right Title Area
  doc.setFont("times", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.documentTitle || "COMMERCIAL TAX INVOICE", pageWidth - 14, 18, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(...goldColor);
  doc.text(`REF: ${data.invoiceNumber}`, pageWidth - 14, 24, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date of Issue: ${formatDate(data.issueDate)}`, pageWidth - 14, 29, { align: "right" });
  doc.text(`Payment Due: ${formatDate(data.dueDate)}`, pageWidth - 14, 34, { align: "right" });

  drawBadge(doc, data.status, pageWidth - 32, 40, resolveStatusVariant(data.status));

  // Double Hairline Separator
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.55);
  doc.line(14, 44.5, pageWidth - 14, 44.5);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(14, 46, pageWidth - 14, 46);

  // Client Dossier Box
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(231, 229, 228);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 49.5, pageWidth - 28, 23.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(...goldColor);
  doc.text("PRINCIPAL CLIENT & RECIPIENT", 20, 55);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customer.name, 20, 61.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const clientLines = [
    data.customer.billingAddress,
    data.customer.email ? `Email: ${data.customer.email}` : "",
    data.customer.phone ? `Phone: ${data.customer.phone}` : "",
    data.customer.taxId ? `Tax PIN: ${data.customer.taxId}` : "",
  ]
    .filter(Boolean)
    .join("   •   ");
  doc.text(fitSingleLine(doc, clientLines, pageWidth - 40), 20, 67.5);

  // Itemized Table
  const tableRows = data.items.map((it) => [
    it.sku || "—",
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    it.taxRate ? `${it.taxRate}%` : "0%",
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 77,
    head: [["Item Ref", "Description of Goods & Services", "Qty", "Unit Price", "VAT", "Total"]],
    body: tableRows,
    theme: "grid",
    headStyles: {
      fillColor: emeraldColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: 26, font: "courier", fontSize: 7.8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 14 },
      3: { halign: "right", cellWidth: 30 },
      4: { halign: "center", cellWidth: 16 },
      5: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: {
      fontSize: 8,
      cellPadding: 3,
      lineColor: [231, 229, 228],
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 8;

  // Right Totals Frame
  const totalsX = pageWidth - 80;
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.45);
  doc.roundedRect(totalsX - 4, finalY, 70, 35.5, 1.5, 1.5, "FD");

  let curY = finalY + 5.8;
  const printSum = (lbl: string, val: string, bold = false, col: RGB = emeraldColor) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setTextColor(bold ? col[0] : 100, bold ? col[1] : 116, bold ? col[2] : 139);
    doc.setFontSize(bold ? 9 : 8);
    doc.text(lbl, totalsX, curY);
    doc.text(val, pageWidth - 18, curY, { align: "right" });
    curY += 5.8;
  };

  printSum("Subtotal:", formatCurrency(data.subtotal, currency));
  printSum("Statutory VAT:", formatCurrency(data.taxTotal, currency));
  printSum("TOTAL DUE:", formatCurrency(data.grandTotal, currency), true, emeraldColor);
  printSum("Amount Cleared:", formatCurrency(data.amountPaid, currency), false, [5, 150, 105]);
  printSum("Net Balance Due:", formatCurrency(data.amountDue, currency), true, goldColor);

  // Left Verification and Sign-off
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY, 19, "Fiscal Authenticity Seal");
  }

  drawSignatureBlock(
    doc,
    44,
    finalY + 2,
    56,
    "Certified By Officer",
    data.company.name,
    "Executive Officer"
  );

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 4. RETAIL & POS COMPACT INVOICE (Template 4)
// ============================================================================

export async function renderInvoicePos(data: InvoiceDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#0284C7");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.92);
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/pos/${data.invoiceNumber}`),
  ]);

  // POS Store Header
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 12, 34, 15);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15.5);
  doc.setTextColor(...primaryColor);
  doc.text(fitSingleLine(doc, data.company.name, 100), logoEndX + 2, 18.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    fitSingleLine(
      doc,
      `POS & Retail Counter Sale${data.company.address ? `  |  ${data.company.address}` : ""}`,
      105
    ),
    logoEndX + 2,
    24
  );

  // Right Transaction Reference
  doc.setFont("courier", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(
    data.documentTitle ? `${data.documentTitle}: ${data.invoiceNumber}` : `TXN: ${data.invoiceNumber}`,
    pageWidth - 14,
    18.5,
    { align: "right" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 24, { align: "right" });
  doc.text(`Customer: ${data.customer.name}`, pageWidth - 14, 29, { align: "right" });

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.6);
  doc.line(14, 34, pageWidth - 14, 34);

  // POS Items Table
  const tableRows = data.items.map((it) => [
    it.sku || "—",
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 38,
    head: [["Code", "Item Description", "Qty", "Unit Price", "Total"]],
    body: tableRows,
    theme: "striped",
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 24, font: "courier", fontSize: 7.5 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 16 },
      3: { halign: "right", cellWidth: 28 },
      4: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: { fontSize: 7.6, cellPadding: 2.3 },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 120) + 6;

  // Compact Settlement Summary Box
  const totalsX = pageWidth - 74;
  doc.setFillColor(...primarySoft);
  doc.roundedRect(totalsX - 3, finalY - 2, 63, 21, 1.5, 1.5, "F");

  let curY = finalY + 3.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text("TOTAL DUE:", totalsX, curY);
  doc.text(formatCurrency(data.grandTotal, currency), pageWidth - 15.5, curY, { align: "right" });
  curY += 5.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(5, 150, 105);
  doc.text("Paid Amount:", totalsX, curY);
  doc.text(formatCurrency(data.amountPaid, currency), pageWidth - 15.5, curY, { align: "right" });
  curY += 5.5;

  doc.setFont("helvetica", "bold");
  doc.setTextColor(data.amountDue > 0 ? 225 : 5, data.amountDue > 0 ? 29 : 150, data.amountDue > 0 ? 72 : 105);
  doc.text("Balance:", totalsX, curY);
  doc.text(formatCurrency(data.amountDue, currency), pageWidth - 15.5, curY, { align: "right" });

  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY - 1, 18, "Quick Verification QR");
  }

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 5. BRANDED CREATIVE INVOICE (Template 5)
// ============================================================================

export async function renderInvoiceCreative(data: InvoiceDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#7C3AED");
  const accentColor: RGB = hexToRgb(data.company.accentColor || "#EC4899");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.94);
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/creative/${data.invoiceNumber}`),
  ]);

  // Studio White Letterhead
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 12, 36, 15);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 18.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitSingleLine(doc, data.company.tagline || "Creative Business & Design Studio", 105),
    logoEndX + 2,
    23.5
  );

  const contactText = [
    data.company.address,
    data.company.contactPhone,
    data.company.contactEmail,
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, contactText, 110), logoEndX + 2, 28);

  // Right Header: INVOICE Title & Metadata
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.documentTitle || "INVOICE", pageWidth - 14, 18.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...primaryColor);
  doc.text(data.invoiceNumber, pageWidth - 14, 24.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Issue Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 29.5, { align: "right" });
  doc.text(`Due Date: ${formatDate(data.dueDate)}`, pageWidth - 14, 34, { align: "right" });

  // Dual Accent Hairline
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 38, pageWidth - 14, 38);
  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.35);
  doc.line(14, 39.2, pageWidth - 14, 39.2);

  // Client Dossier Card
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 42.5, pageWidth - 28, 18.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(...primaryColor);
  doc.text("BILLED TO CREATIVE PARTNER / CLIENT", 18, 48);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customer.name, 18, 53.8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const clientMeta = [
    data.customer.email,
    data.customer.phone,
    data.customer.billingAddress,
    data.customer.taxId ? `Tax PIN: ${data.customer.taxId}` : "",
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, clientMeta, pageWidth - 65), 18, 58.2);

  drawBadge(doc, data.status, pageWidth - 32, 51.5, resolveStatusVariant(data.status));

  // Deliverables Table
  const tableRows = data.items.map((it) => [
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    it.discount ? `${it.discount}%` : "—",
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 64.5,
    head: [["Project Deliverable / Creative Service", "Qty", "Rate", "Disc", "Total"]],
    body: tableRows,
    theme: "striped",
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "center", cellWidth: 16 },
      2: { halign: "right", cellWidth: 28 },
      3: { halign: "center", cellWidth: 16 },
      4: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 135) + 6;

  // Financial Breakdown (Right Side)
  const totalsX = pageWidth - 80;
  let curY = finalY;

  const printRow = (lbl: string, val: string, bold = false, color?: RGB) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 9 : 8.2);
    if (color) doc.setTextColor(...color);
    else doc.setTextColor(15, 23, 42);
    doc.text(lbl, totalsX, curY);
    doc.text(val, pageWidth - 14, curY, { align: "right" });
    curY += 5.2;
  };

  printRow("Subtotal Deliverables", formatCurrency(data.subtotal, currency));
  if (data.discountTotal > 0) {
    printRow(
      "Creative Discount",
      `-${formatCurrency(data.discountTotal, currency)}`,
      false,
      [225, 29, 72]
    );
  }
  if (data.taxTotal > 0) {
    printRow("Sales Tax / VAT", formatCurrency(data.taxTotal, currency));
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(totalsX, curY - 1.5, pageWidth - 14, curY - 1.5);
  curY += 1.2;

  printRow("Total Contract Cost", formatCurrency(data.grandTotal, currency), true, primaryColor);
  if (data.amountPaid > 0) {
    printRow("Retainer / Paid to Date", formatCurrency(data.amountPaid, currency), false, [
      5, 150, 105,
    ]);
  }

  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.6);
  doc.line(totalsX, curY - 1.5, pageWidth - 14, curY - 1.5);
  curY += 1.5;

  printRow(
    "Balance Due",
    formatCurrency(data.amountDue, currency),
    true,
    data.amountDue > 0 ? [225, 29, 72] : [5, 150, 105]
  );

  // Left Side QR & Settlement Notes
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY, 18, "Scan to Pay / Verify");
  }

  const notesY = Math.max(curY + 4, finalY + 23);
  if (data.notes || data.paymentInstructions) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.paymentInstructions].filter(Boolean).join("  •  ");
    const splitNotes = doc.splitTextToSize(`Payment Terms: ${combined}`, pageWidth - 28);
    doc.text(splitNotes.slice(0, 3), 14, notesY);
  }

  // Dual Authorization Sign-off
  const signY = pageHeight - 28;
  drawSignatureBlock(
    doc,
    14,
    signY,
    pageWidth - 28,
    "Creative Director / Project Lead",
    "Client Approval & Acceptance"
  );

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// Backward-compatibility aliases
export const renderInvoiceClassic = renderInvoiceCorporate;
export const renderInvoiceModern = renderInvoiceMinimal;