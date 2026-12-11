/**
 * Unified Quotation PDF Renderers (5 Distinct Premium Designs)
 * 1. Modern Corporate Estimate (quotation-corporate / quotation-classic)
 * 2. Contemporary Minimal (quotation-minimal / quotation-modern)
 * 3. Executive Luxury Quotation (quotation-executive)
 * 4. B2B Commercial Proposal (quotation-proposal)
 * 5. Branded Creative Proposal (quotation-creative)
 */

import { jsPDF } from "jspdf";
import { QuotationDocumentData } from "../types";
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

function resolveQuoteBadge(status?: string): "SUCCESS" | "DANGER" | "INFO" {
  const s = (status || "").trim().toUpperCase();
  if (s === "ACCEPTED" || s === "APPROVED") return "SUCCESS";
  if (s === "EXPIRED" || s === "REJECTED" || s === "DECLINED") return "DANGER";
  return "INFO";
}

// ============================================================================
// 1. MODERN CORPORATE ESTIMATE (Template 1)
// ============================================================================

export async function renderQuotationCorporate(data: QuotationDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#0284C7");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.93);
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/quote/${data.quotationNumber}?company=${encodeURIComponent(data.company.name)}`
    ),
  ]);

  // Top Brand Accent Strip
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 3, "F");

  // Header Brand Area
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 13.5, 38, 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15.5);
  doc.setTextColor(...primaryColor);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 19.5);

  if (data.company.tagline) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text(fitSingleLine(doc, data.company.tagline, 105), logoEndX + 2, 24.8);
  }

  // Quotation Title & Meta (Right Aligned)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(21);
  doc.setTextColor(15, 23, 42);
  doc.text("QUOTATION", pageWidth - 14, 19.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9.2);
  doc.setTextColor(71, 85, 105);
  doc.text(data.quotationNumber, pageWidth - 14, 25.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`Issue Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 30.5, { align: "right" });
  doc.text(`Valid Until: ${formatDate(data.expiryDate)}`, pageWidth - 14, 35.5, { align: "right" });

  drawBadge(doc, data.status, pageWidth - 32, 41.5, resolveQuoteBadge(data.status));

  // Hairline Divider
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 46.5, pageWidth - 14, 46.5);

  // Address Cards
  const companyLocation = [data.company.address, data.company.city, data.company.country]
    .filter(Boolean)
    .join(", ");
  const companyLines = [
    companyLocation || "Head Office",
    `Tel: ${data.company.contactPhone || "—"}`,
    `Email: ${data.company.contactEmail || "—"}`,
    data.company.website ? `Web: ${data.company.website}` : "",
  ].filter(Boolean);

  const customerLines = [
    data.customer.name,
    data.customer.address || "Client Account",
    data.customer.phone ? `Phone: ${data.customer.phone}` : "",
    data.customer.email ? `Email: ${data.customer.email}` : "",
  ].filter(Boolean);

  const cardWidth = (pageWidth - 32) / 2;
  drawInfoCard(
    doc,
    14,
    50.5,
    cardWidth,
    27.5,
    "Prepared By (Consultant / Vendor)",
    companyLines,
    primaryColor
  );
  drawInfoCard(
    doc,
    14 + cardWidth + 4,
    50.5,
    cardWidth,
    27.5,
    "Quotation Prepared For",
    customerLines,
    [203, 213, 225]
  );

  // Items Table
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
    head: [
      ["Item Ref", "Scope & Description", "Qty", "Unit Price", "Discount", "Tax", "Estimated Amount"],
    ],
    body: tableRows,
    theme: "striped",
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: 25, font: "courier", fontSize: 7.8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 14 },
      3: { halign: "right", cellWidth: 28 },
      4: { halign: "center", cellWidth: 16 },
      5: { halign: "center", cellWidth: 14 },
      6: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.8, overflow: "linebreak" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 6;

  // Financial Breakdown Card (Right Column)
  const totalsX = pageWidth - 82;
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(totalsX - 3, finalY - 2, 71, 25.5, 1.5, 1.5, "FD");

  let curY = finalY + 3.5;
  const printLine = (lbl: string, val: string, bold = false, col?: RGB) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 9.2 : 8.2);
    if (col) doc.setTextColor(...col);
    else doc.setTextColor(30, 41, 59);
    doc.text(lbl, totalsX, curY);
    doc.text(val, pageWidth - 15.5, curY, { align: "right" });
    curY += 5.2;
  };

  printLine("Scope Subtotal:", formatCurrency(data.subtotal, currency));
  if (data.discountTotal > 0) {
    printLine(
      "Total Discount:",
      `-${formatCurrency(data.discountTotal, currency)}`,
      false,
      [225, 29, 72]
    );
  }
  printLine("Estimated Tax / VAT:", formatCurrency(data.taxTotal, currency));

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.55);
  doc.line(totalsX, curY - 1.5, pageWidth - 15.5, curY - 1.5);
  curY += 1.5;

  printLine("ESTIMATED TOTAL:", formatCurrency(data.grandTotal, currency), true, primaryColor);

  // Left Section: QR Code, Validity & Terms
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY - 1, 18.5, "Scan to Verify Quote");
  }

  const notesX = qrDataUrl ? 39 : 14;
  const notesW = totalsX - notesX - 7;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text("TERMS, VALIDITY & DELIVERABLES", notesX, finalY + 2);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const termsText =
    data.terms ||
    `This quotation is valid until ${formatDate(data.expiryDate)}. Prices are subject to final project scope confirmation.`;
  const splitTerms = doc.splitTextToSize(termsText, notesW);
  doc.text(splitTerms.slice(0, 4), notesX, finalY + 7);

  // Client Acceptance Section
  const acceptY = Math.max(curY + 8, finalY + 25);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, acceptY, pageWidth - 28, 26, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...primaryColor);
  doc.text("CLIENT ACCEPTANCE & AUTHORIZATION", 20, acceptY + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "I hereby accept and approve the scope, pricing, and terms outlined in this quotation:",
    20,
    acceptY + 11
  );

  const sigLineW = 58;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);

  doc.line(20, acceptY + 20, 20 + sigLineW, acceptY + 20);
  doc.setFontSize(7);
  doc.text("Authorized Client Signature", 20, acceptY + 24);

  doc.line(20 + sigLineW + 12, acceptY + 20, 20 + sigLineW * 2 + 12, acceptY + 20);
  doc.text("Printed Name & Title", 20 + sigLineW + 12, acceptY + 24);

  doc.line(20 + sigLineW * 2 + 24, acceptY + 20, pageWidth - 20, acceptY + 20);
  doc.text("Date of Acceptance", 20 + sigLineW * 2 + 24, acceptY + 24);

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 2. CONTEMPORARY MINIMAL QUOTATION (Template 2)
// ============================================================================

export async function renderQuotationMinimal(data: QuotationDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const accentColor: RGB = hexToRgb(data.company.accentColor || "#0284C7");
  const accentSoft: RGB = mixRgb(accentColor, [255, 255, 255], 0.92);

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/quote/${data.quotationNumber}`),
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
  doc.text(
    fitSingleLine(
      doc,
      [data.company.address, data.company.contactPhone].filter(Boolean).join("  •  "),
      110
    ),
    logoEndX + 2,
    24
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text("COMMERCIAL ESTIMATE", pageWidth - 14, 18.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...accentColor);
  doc.text(data.quotationNumber, pageWidth - 14, 24, { align: "right" });

  // Hairline Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 31, pageWidth - 14, 31);

  // Proposal & Validity Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 35, pageWidth - 28, 14.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`PROPOSAL FOR: ${fitSingleLine(doc, data.customer.name, 120)}`, 20, 41);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Issued: ${formatDate(data.issueDate)}  •  Valid Until: ${formatDate(data.expiryDate)}`,
    20,
    46.2
  );

  drawBadge(doc, data.status, pageWidth - 32, 42.5, resolveQuoteBadge(data.status));

  // Items Table
  const tableRows = data.items.map((it) => [
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    it.discount ? `${it.discount}%` : "—",
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 54,
    head: [["Deliverable / Scope", "Qty", "Unit Rate", "Disc", "Subtotal"]],
    body: tableRows,
    theme: "plain",
    headStyles: {
      fillColor: accentSoft,
      textColor: [15, 23, 42],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "center", cellWidth: 16 },
      2: { halign: "right", cellWidth: 32 },
      3: { halign: "center", cellWidth: 18 },
      4: { halign: "right", cellWidth: 36, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 3, lineColor: [226, 232, 240], lineWidth: 0.2 },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 135) + 8;
  const totalsX = pageWidth - 82;

  doc.setFillColor(...accentSoft);
  doc.roundedRect(totalsX - 3, finalY - 1, 71, 14, 1.5, 1.5, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text("Estimated Total:", totalsX + 2, finalY + 5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.setTextColor(...accentColor);
  doc.text(formatCurrency(data.grandTotal, currency), pageWidth - 15.5, finalY + 10.5, {
    align: "right",
  });

  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY - 1, 17, "Verification QR");
  }

  // Acceptance Block
  const acceptY = finalY + 21;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(14, acceptY, pageWidth - 14, acceptY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text("CLIENT APPROVAL SIGNATURE:", 14, acceptY + 6.5);

  doc.setDrawColor(148, 163, 184);
  doc.line(70, acceptY + 6.5, 132, acceptY + 6.5);
  doc.text("DATE:", 140, acceptY + 6.5);
  doc.line(152, acceptY + 6.5, pageWidth - 14, acceptY + 6.5);

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 3. EXECUTIVE LUXURY QUOTATION (Template 3)
// ============================================================================

export async function renderQuotationExecutive(data: QuotationDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const goldColor: RGB = [180, 83, 9];
  const charcoalColor: RGB = [15, 23, 42];

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/quote/${data.quotationNumber}?exec=true`),
  ]);

  // Top Gold Ribbon
  doc.setFillColor(...goldColor);
  doc.rect(0, 0, pageWidth, 3.5, "F");

  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 10, 40, 16);

  doc.setFont("times", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(...charcoalColor);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitSingleLine(doc, data.company.tagline || "Executive Commercial Proposal", 105),
    logoEndX + 2,
    23.5
  );

  doc.setFont("times", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(...goldColor);
  doc.text("FORMAL QUOTATION", pageWidth - 14, 18, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(data.quotationNumber, pageWidth - 14, 24, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Issue Date: ${formatDate(data.issueDate)}  |  Expiry: ${formatDate(data.expiryDate)}`,
    pageWidth - 14,
    29,
    { align: "right" }
  );

  // Double Divider
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.55);
  doc.line(14, 37.5, pageWidth - 14, 37.5);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(14, 39, pageWidth - 14, 39);

  // Client Box
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(231, 229, 228);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 42, pageWidth - 28, 20, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(...goldColor);
  doc.text("CLIENT PROPOSAL DOSSIER", 20, 47.8);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customer.name, 20, 53.8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    fitSingleLine(
      doc,
      [data.customer.address, data.customer.phone, data.customer.email].filter(Boolean).join("  •  "),
      pageWidth - 40
    ),
    20,
    58.8
  );

  // Items Table
  const tableRows = data.items.map((it) => [
    it.sku || "—",
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 67.5,
    head: [["Ref", "Engagement Deliverable / Scope", "Qty", "Unit Price", "Total Price"]],
    body: tableRows,
    theme: "grid",
    headStyles: {
      fillColor: charcoalColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: 24, font: "courier", fontSize: 7.8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 16 },
      3: { halign: "right", cellWidth: 32 },
      4: { halign: "right", cellWidth: 36, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 3, lineColor: [231, 229, 228] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 135) + 8;
  const totalsX = pageWidth - 82;

  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.45);
  doc.roundedRect(totalsX - 3, finalY, 71, 21.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text("TOTAL ENGAGEMENT ESTIMATE:", totalsX + 2, finalY + 6);

  doc.setFont("times", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...goldColor);
  doc.text(formatCurrency(data.grandTotal, currency), totalsX + 2, finalY + 14.5);

  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY, 18, "Executive Verification");
  }

  // Formal Acceptance
  const acceptY = finalY + 28;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(14, acceptY, pageWidth - 14, acceptY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text("OFFICIAL CLIENT CONFIRMATION & APPROVAL", 14, acceptY + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "Signature: __________________________    Name: __________________________    Date: ______________",
    14,
    acceptY + 13
  );

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 4. B2B COMMERCIAL PROPOSAL (Template 4)
// ============================================================================

export async function renderQuotationProposal(data: QuotationDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#4F46E5");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.93);
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/proposal/${data.quotationNumber}`),
  ]);

  // Top Bar
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 3, "F");

  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 12, 38, 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 18.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text("Commercial B2B Deliverables Proposal", logoEndX + 2, 23.5);

  const contactText = [
    data.company.address,
    data.company.contactPhone,
    data.company.contactEmail,
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, contactText, 110), logoEndX + 2, 28);

  // Right Header: PROPOSAL Title & Metadata
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text("PROPOSAL", pageWidth - 14, 18.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...primaryColor);
  doc.text(data.quotationNumber, pageWidth - 14, 24.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Proposal Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 29.5, {
    align: "right",
  });
  doc.text(`Valid Until: ${formatDate(data.expiryDate)}`, pageWidth - 14, 34, { align: "right" });

  // Divider
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 38, pageWidth - 14, 38);

  // Client & Project Scope Card
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 42.5, pageWidth - 28, 18.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(...primaryColor);
  doc.text("PREPARED FOR COMMERCIAL CLIENT", 18, 48);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customer.name, 18, 53.8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const clientMeta = [data.customer.email, data.customer.phone, data.customer.address]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, clientMeta, pageWidth - 65), 18, 58.2);

  drawBadge(doc, data.status || "PENDING", pageWidth - 32, 51.5, resolveQuoteBadge(data.status));

  // Milestone Deliverables Table
  const tableRows = data.items.map((it) => [
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    it.discount ? `${it.discount}%` : "—",
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 64.5,
    head: [["Project Deliverable / Milestone Scope", "Units", "Rate", "Disc", "Milestone Total"]],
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

  printRow("Scope Subtotal", formatCurrency(data.subtotal, currency));
  if (data.discountTotal > 0) {
    printRow(
      "Project Discount",
      `-${formatCurrency(data.discountTotal, currency)}`,
      false,
      [225, 29, 72]
    );
  }
  if (data.taxTotal > 0) {
    printRow("Applicable Tax / VAT", formatCurrency(data.taxTotal, currency));
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(totalsX, curY - 1.5, pageWidth - 14, curY - 1.5);
  curY += 1.2;

  printRow("TOTAL CONTRACT VALUE", formatCurrency(data.grandTotal, currency), true, primaryColor);

  // Left Side QR Code
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY - 1, 18, "Proposal Verification");
  }

  // Scope & Terms
  const notesY = Math.max(curY + 4, finalY + 22);
  if (data.notes || data.terms) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.terms].filter(Boolean).join("  •  ");
    const splitNotes = doc.splitTextToSize(`Scope & Terms: ${combined}`, pageWidth - 28);
    doc.text(splitNotes.slice(0, 3), 14, notesY);
  }

  // Client Acceptance & Commencement Sign-Off
  const signY = pageHeight - 33;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(14, signY, pageWidth - 14, signY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...primaryColor);
  doc.text("CLIENT ACCEPTANCE & PROJECT COMMENCEMENT AUTHORIZATION", 14, signY + 4.8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    "By signing below, the client accepts the scope, milestones, and financial terms detailed in this proposal.",
    14,
    signY + 9.2
  );

  drawSignatureBlock(
    doc,
    14,
    signY + 12,
    pageWidth - 28,
    "Authorized Proposer / Company Representative",
    "Client Signatory / Approving Officer"
  );

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 5. BRANDED CREATIVE PROPOSAL (Template 5)
// ============================================================================

export async function renderQuotationCreative(data: QuotationDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#7C3AED");
  const accentColor: RGB = hexToRgb(data.company.accentColor || "#EC4899");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.94);
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/creative-proposal/${data.quotationNumber}`
    ),
  ]);

  // Studio White Letterhead
  const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, 12, 38, 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, data.company.name, 105), logoEndX + 2, 18.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitSingleLine(
      doc,
      data.company.tagline || "Creative Agency & Strategic Design Proposal",
      105
    ),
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

  // Right Header: PROPOSAL Title & Metadata
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text("CREATIVE PROPOSAL", pageWidth - 14, 18.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...primaryColor);
  doc.text(data.quotationNumber, pageWidth - 14, 24.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 29.5, { align: "right" });
  doc.text(`Valid Through: ${formatDate(data.expiryDate)}`, pageWidth - 14, 34, { align: "right" });

  // Dual Accent Lines
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 38, pageWidth - 14, 38);
  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.35);
  doc.line(14, 39.2, pageWidth - 14, 39.2);

  // Client Dossier
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 42.5, pageWidth - 28, 18.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(...primaryColor);
  doc.text("PRESENTED TO CREATIVE PARTNER", 18, 48);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customer.name, 18, 53.8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const clientMeta = [data.customer.email, data.customer.phone, data.customer.address]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, clientMeta, pageWidth - 65), 18, 58.2);

  drawBadge(doc, data.status || "ESTIMATE", pageWidth - 32, 51.5, resolveQuoteBadge(data.status));

  // Items Table
  const tableRows = data.items.map((it) => [
    it.description,
    it.quantity.toString(),
    formatCurrency(it.unitPrice, currency),
    it.discount ? `${it.discount}%` : "—",
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 64.5,
    head: [["Creative Deliverable / Phase Scope", "Qty", "Rate", "Disc", "Phase Total"]],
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

  // Totals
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

  printRow("Production Subtotal", formatCurrency(data.subtotal, currency));
  if (data.discountTotal > 0) {
    printRow(
      "Agency Discount",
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

  printRow("TOTAL ESTIMATED VALUE", formatCurrency(data.grandTotal, currency), true, primaryColor);

  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY - 1, 18, "Scan to View Online");
  }

  // Sign-off
  const signY = pageHeight - 28;
  drawSignatureBlock(
    doc,
    14,
    signY,
    pageWidth - 28,
    "Creative Director / Agency Partner",
    "Client Acceptance & Go-Ahead"
  );

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// Backward-compatibility aliases
export const renderQuotationClassic = renderQuotationCorporate;
export const renderQuotationModern = renderQuotationMinimal;