/**
 * Unified Receipt PDF Renderers (5 Distinct Premium Designs)
 * 1. Official A4 Payment Receipt (receipt-standard)
 * 2. Contemporary Minimal Receipt (receipt-minimal)
 * 3. Executive Luxury Settlement Receipt (receipt-executive)
 * 4. Dual Payment Voucher Slip (receipt-voucher)
 * 5. Thermal POS Receipt 58mm / 80mm with Scannable QR Code (receipt-thermal)
 */

import { jsPDF } from "jspdf";
import { ReceiptDocumentData } from "../types";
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

// ============================================================================
// 1. OFFICIAL A4 PAYMENT RECEIPT
// ============================================================================

export async function renderReceiptStandard(data: ReceiptDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#059669");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.93);
  const currency = data.company.currency || "KES";

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/receipt/${data.receiptNumber}?company=${encodeURIComponent(data.company.name)}`
    ),
  ]);

  // Top Accent Bar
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

  // Right Title & Meta
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text("PAYMENT RECEIPT", pageWidth - 14, 19.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9.2);
  doc.setTextColor(...primaryColor);
  doc.text(data.receiptNumber, pageWidth - 14, 25.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Payment Date: ${formatDate(data.paymentDate)}`, pageWidth - 14, 30.5, {
    align: "right",
  });
  doc.text(`Payment Method: ${data.paymentMethod}`, pageWidth - 14, 35.5, { align: "right" });
  doc.text(
    fitSingleLine(doc, `Transaction Ref: ${data.transactionReference}`, 95),
    pageWidth - 14,
    40.5,
    { align: "right" }
  );

  // Divider
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 45.5, pageWidth - 14, 45.5);

  // Issuer vs Payer Cards
  const companyLocation = [data.company.address, data.company.city, data.company.country]
    .filter(Boolean)
    .join(", ");
  const issuerLines = [
    companyLocation || "Head Office",
    `Tel: ${data.company.contactPhone || "—"}`,
    `Email: ${data.company.contactEmail || "—"}`,
    data.company.taxPin ? `Tax PIN: ${data.company.taxPin}` : "",
  ].filter(Boolean);

  const payerLines = [
    data.customer?.name || "Valued Customer / Client",
    data.customer?.phone ? `Phone: ${data.customer.phone}` : "",
    data.customer?.email ? `Email: ${data.customer.email}` : "",
    data.invoiceReference ? `Invoice Reference: ${data.invoiceReference}` : "",
    data.orderReference ? `Order Reference: ${data.orderReference}` : "",
  ].filter(Boolean);

  const cardWidth = (pageWidth - 32) / 2;
  drawInfoCard(doc, 14, 49.5, cardWidth, 27.5, "Payment Received By", issuerLines, primaryColor);
  drawInfoCard(
    doc,
    14 + cardWidth + 4,
    49.5,
    cardWidth,
    27.5,
    "Received From (Customer)",
    payerLines,
    [203, 213, 225]
  );

  // Payment Breakdown Table
  const tableRows = data.items?.length
    ? data.items.map((it) => [
        it.description,
        it.quantity.toString(),
        formatCurrency(it.unitPrice, currency),
        formatCurrency(it.lineTotal, currency),
      ])
    : [
        [
          `Payment settlement against ${data.invoiceReference || data.orderReference || "Authorized Transaction"} (${data.paymentMethod})`,
          "1",
          formatCurrency(data.amountPaid, currency),
          formatCurrency(data.amountPaid, currency),
        ],
      ];

  callAutoTable(doc, {
    startY: 81,
    head: [["Settlement Description / Line Item", "Qty", "Unit Rate", "Total Cleared"]],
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
      1: { halign: "center", cellWidth: 18 },
      2: { halign: "right", cellWidth: 32 },
      3: { halign: "right", cellWidth: 38, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 135) + 6;

  // Prominent Paid Banner (Right Column)
  const totalsX = pageWidth - 82;
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.45);
  doc.roundedRect(totalsX - 3, finalY, 71, 28, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...primaryColor);
  doc.text("TOTAL AMOUNT PAID", totalsX + 2, finalY + 6.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrency(data.amountPaid, currency), totalsX + 2, finalY + 15.5);

  if (data.outstandingBalance && data.outstandingBalance > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(225, 29, 72);
    doc.text(
      `Remaining Balance: ${formatCurrency(data.outstandingBalance, currency)}`,
      totalsX + 2,
      finalY + 23
    );
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...primaryColor);
    doc.text("STATUS: FULLY SETTLED", totalsX + 2, finalY + 23);
  }

  // Left Section: Scannable QR Verification & Authenticity Notes
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY, 19.5, "Scan to Verify Receipt");
  }

  const notesX = qrDataUrl ? 39 : 14;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text("TRANSACTION AUTHENTICITY", notesX, finalY + 4);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const verifyText = `Official receipt registered under ${data.company.name}. Retain this document for accounting and tax reference.`;
  const splitText = doc.splitTextToSize(verifyText, totalsX - notesX - 7);
  doc.text(splitText, notesX, finalY + 9);

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 2. CONTEMPORARY MINIMAL RECEIPT (Template 2)
// ============================================================================

export async function renderReceiptMinimal(data: ReceiptDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const accentColor: RGB = hexToRgb(data.company.primaryColor || "#059669");
  const accentSoft: RGB = mixRgb(accentColor, [255, 255, 255], 0.92);

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/receipt/${data.receiptNumber}`),
  ]);

  // Clean Header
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
  doc.text("PAYMENT RECEIPT", pageWidth - 14, 18.5, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...accentColor);
  doc.text(data.receiptNumber, pageWidth - 14, 24, { align: "right" });

  // Hairline Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 31, pageWidth - 14, 31);

  // Settlement Info Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 35, pageWidth - 28, 14.5, 1.5, 1.5, "FD");

  const drawStripField = (label: string, val: string, x: number, maxW = 48) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(label, x, 40.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(fitSingleLine(doc, val, maxW), x, 46);
  };

  drawStripField("PAYMENT DATE", formatDate(data.paymentDate), 20, 44);
  drawStripField("PAYMENT METHOD", data.paymentMethod, 68, 46);
  drawStripField("TRANSACTION REF", data.transactionReference, 118, 62);

  // Payer / Customer Card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, 52.5, pageWidth - 28, 17.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(...accentColor);
  doc.text("RECEIVED FROM (CUSTOMER)", 20, 57.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.customer?.name || "Direct Cash Client", 20, 63);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const custContact = [
    data.customer?.email,
    data.customer?.phone,
    data.invoiceReference ? `Invoice Ref: ${data.invoiceReference}` : "",
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, custContact, pageWidth - 40), 20, 67.5);

  // Table
  const tableRows = data.items?.length
    ? data.items.map((it) => [
        it.description,
        it.quantity.toString(),
        formatCurrency(it.unitPrice, currency),
        formatCurrency(it.lineTotal, currency),
      ])
    : [
        [
          `Settlement against ${data.invoiceReference || "Transaction"} (${data.paymentMethod})`,
          "1",
          formatCurrency(data.amountPaid, currency),
          formatCurrency(data.amountPaid, currency),
        ],
      ];

  callAutoTable(doc, {
    startY: 74,
    head: [["Settlement Description", "Qty", "Unit Rate", "Total Cleared"]],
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
      3: { halign: "right", cellWidth: 36, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 3, lineColor: [226, 232, 240], lineWidth: 0.2 },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 135) + 7;

  // Amount Cleared Box
  doc.setFillColor(...accentSoft);
  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.4);
  doc.roundedRect(pageWidth - 84, finalY, 70, 20.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(...accentColor);
  doc.text("AMOUNT CLEARED IN FULL", pageWidth - 80, finalY + 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrency(data.amountPaid, currency), pageWidth - 80, finalY + 14.5);

  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY, 18, "Scan to Verify Receipt");
  }

  drawSignatureBlock(
    doc,
    14,
    finalY + 28,
    68,
    "Authorized Cashier / Officer",
    data.cashierName || data.company.name
  );

  addPageNumbersAndFooters(doc, data.notes, data.company.name);
  return doc;
}

// ============================================================================
// 3. EXECUTIVE LUXURY SETTLEMENT RECEIPT (Template 3)
// ============================================================================

export async function renderReceiptExecutive(data: ReceiptDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const goldColor: RGB = [180, 83, 9];
  const emeraldColor: RGB = [4, 120, 87];

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/receipt/${data.receiptNumber}?luxury=true`
    ),
  ]);

  // Executive Top Gold Line
  doc.setFillColor(...goldColor);
  doc.rect(0, 0, pageWidth, 3.5, "F");

  // Header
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
    doc.text(`Tax PIN: ${data.company.taxPin}`, logoEndX + 2, 28);
  }

  // Right Title Area
  doc.setFont("times", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(15, 23, 42);
  doc.text("OFFICIAL RECEIPT", pageWidth - 14, 18, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(...goldColor);
  doc.text(`NO: ${data.receiptNumber}`, pageWidth - 14, 24, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date: ${formatDate(data.paymentDate)}`, pageWidth - 14, 29, { align: "right" });
  doc.text(`Method: ${data.paymentMethod}`, pageWidth - 14, 34, { align: "right" });

  // Double Hairline Divider
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.55);
  doc.line(14, 41.5, pageWidth - 14, 41.5);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(14, 43, pageWidth - 14, 43);

  // Settlement Dossier
  const payerLines = [
    data.customer?.name || "Corporate Client",
    data.customer?.phone ? `Tel: ${data.customer.phone}` : "",
    data.customer?.email ? `Email: ${data.customer.email}` : "",
    data.invoiceReference ? `Invoice Ref: ${data.invoiceReference}` : "",
  ].filter(Boolean);

  const issuerLines = [
    data.company.name,
    data.company.address || "Main Headquarters",
    `Transaction Ref: ${data.transactionReference}`,
    data.company.taxPin ? `Tax PIN: ${data.company.taxPin}` : "",
  ].filter(Boolean);

  const cardW = (pageWidth - 32) / 2;
  drawInfoCard(doc, 14, 47.5, cardW, 25, "Issuing Organization", issuerLines, emeraldColor);
  drawInfoCard(
    doc,
    14 + cardW + 4,
    47.5,
    cardW,
    25,
    "Settlement Remitted By",
    payerLines,
    goldColor
  );

  // Table
  const tableRows = data.items?.length
    ? data.items.map((it) => [
        it.description,
        it.quantity.toString(),
        formatCurrency(it.unitPrice, currency),
        formatCurrency(it.lineTotal, currency),
      ])
    : [
        [
          `Full settlement against commercial statement ${data.invoiceReference || ""}`,
          "1",
          formatCurrency(data.amountPaid, currency),
          formatCurrency(data.amountPaid, currency),
        ],
      ];

  callAutoTable(doc, {
    startY: 77,
    head: [["Itemized Commercial Settlement Description", "Qty", "Unit Rate", "Total Remitted"]],
    body: tableRows,
    theme: "striped",
    headStyles: {
      fillColor: emeraldColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "center", cellWidth: 16 },
      2: { halign: "right", cellWidth: 32 },
      3: { halign: "right", cellWidth: 38, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 3 },
    alternateRowStyles: { fillColor: [250, 250, 249] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 135) + 7;

  // Dual Authorization & Settled Box
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, finalY + 16, 75, finalY + 16);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text("ACCOUNTS DISPATCH OFFICER", 14, finalY + 21);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(data.cashierName || "Finance Department", 14, finalY + 25.5);

  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.4);
  doc.roundedRect(pageWidth - 78, finalY + 4, 64, 22, 1.5, 1.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...goldColor);
  doc.text("TOTAL SETTLED IN FULL", pageWidth - 74, finalY + 10.5);
  doc.setFont("times", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...emeraldColor);
  doc.text(formatCurrency(data.amountPaid, currency), pageWidth - 74, finalY + 19.5);

  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, pageWidth / 2 - 10, finalY + 4, 20, "Fiscal Authenticity");
  }

  addPageNumbersAndFooters(doc, data.notes, data.company.name);
  return doc;
}

// ============================================================================
// 4. PAYMENT VOUCHER / SLIP (Template 4)
// ============================================================================

export async function renderReceiptVoucher(data: ReceiptDocumentData): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#4F46E5");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.92);

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(`https://salesmanpro.store/verify/voucher/${data.receiptNumber}`),
  ]);

  const renderHalf = (startY: number, title: string, isCustomerCopy: boolean) => {
    const { logoEndX } = drawBrandedHeader(doc, data.company, logoImg, 14, startY + 4, 30, 12);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    doc.setTextColor(...primaryColor);
    doc.text(fitSingleLine(doc, data.company.name, 95), logoEndX + 2, startY + 8);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(fitSingleLine(doc, data.company.address || "Main Office", 95), logoEndX + 2, startY + 12.5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, pageWidth - 14, startY + 8, { align: "right" });

    doc.setFont("courier", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Voucher #: ${data.receiptNumber}`, pageWidth - 14, startY + 13, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.text(`Date: ${formatDate(data.paymentDate)}`, pageWidth - 14, startY + 17.5, {
      align: "right",
    });
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...primaryColor);
    doc.text(
      isCustomerCopy ? "[ CUSTOMER COPY ]" : "[ ACCOUNTS / OFFICE COPY ]",
      pageWidth - 14,
      startY + 22,
      { align: "right" }
    );

    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(0.45);
    doc.line(14, startY + 25, pageWidth - 14, startY + 25);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text("RECEIVED FROM:", 14, startY + 31);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(fitSingleLine(doc, data.customer?.name || "Customer Account", 95), 44, startY + 31);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text("SETTLEMENT FOR:", 14, startY + 37);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(30, 41, 59);
    doc.text(
      fitSingleLine(
        doc,
        data.invoiceReference
          ? `Invoice ${data.invoiceReference}`
          : data.orderReference || "Goods & Services",
        95
      ),
      44,
      startY + 37
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text("PAYMENT CHANNEL:", 14, startY + 43);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(30, 41, 59);
    doc.text(
      fitSingleLine(doc, `${data.paymentMethod} (Ref: ${data.transactionReference})`, 98),
      44,
      startY + 43
    );

    // Amount Box (Right)
    doc.setFillColor(...primarySoft);
    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(0.35);
    doc.roundedRect(pageWidth - 66, startY + 28, 52, 18.5, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...primaryColor);
    doc.text("AMOUNT CLEARED", pageWidth - 62, startY + 33.8);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.8);
    doc.setTextColor(15, 23, 42);
    doc.text(formatCurrency(data.amountPaid, currency), pageWidth - 62, startY + 42.2);

    if (qrDataUrl) {
      drawQrCode(doc, qrDataUrl, 14, startY + 47.5, 14.5);
    }

    // Signatures
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    const sigY = startY + 59.5;
    doc.line(34, sigY, 86, sigY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text("Received / Authorized By", 34, sigY + 3.8);

    doc.line(102, sigY, 154, sigY);
    doc.text("Client / Payer Signature", 102, sigY + 3.8);
  };

  renderHalf(8, "PAYMENT VOUCHER", true);

  // Perforation Cut Line
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(14, 140, pageWidth - 14, 140);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(
    "✂   CUT OR DETACH HERE FOR INTERNAL OFFICE RECORDS   ✂",
    pageWidth / 2,
    139,
    { align: "center" }
  );
  doc.setLineDashPattern([], 0);

  renderHalf(150, "OFFICE VOUCHER COPY", false);

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 5. THERMAL POS RECEIPT 58mm / 80mm WITH HIGH-RES SCANNABLE QR CODE
// ============================================================================

export async function renderReceiptThermal(data: ReceiptDocumentData): Promise<jsPDF> {
  const is58mm = data.paperWidth === "58mm";
  const rollWidth = is58mm ? 58 : 80;
  const currency = data.company.currency || "KES";
  const leftX = 4;
  const rightX = rollWidth - 4;
  const centerX = rollWidth / 2;
  const contentWidth = rollWidth - 8;

  const [logoImg, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.company.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.store/verify/pos/${data.receiptNumber}?t=${encodeURIComponent(data.transactionReference)}`
    ),
  ]);

  const items = data.items?.length
    ? data.items
    : [
        {
          description: "POS Counter Sale",
          quantity: 1,
          unitPrice: data.amountPaid,
          lineTotal: data.amountPaid,
        },
      ];

  // Dynamic height calculation so long item lines never clip
  const probeDoc = new jsPDF({ unit: "mm", format: [rollWidth, 200] });
  probeDoc.setFont("courier", "normal");
  probeDoc.setFontSize(is58mm ? 6.5 : 7.5);
  let itemLinesHeight = 0;
  items.forEach((it) => {
    const wrapped = probeDoc.splitTextToSize(it.description, contentWidth - 16);
    itemLinesHeight += wrapped.length * 3.4 + (it.quantity > 1 ? 3.2 : 0);
  });
  const estimatedHeight = Math.max(165, 118 + itemLinesHeight + 36);

  const doc = new jsPDF({
    unit: "mm",
    format: [rollWidth, estimatedHeight],
  });

  let y = 7;

  if (logoImg) {
    try {
      const logoW = is58mm ? 22 : 28;
      const logoH = is58mm ? 10 : 12;
      doc.addImage(
        logoImg.dataUrl,
        logoImg.format,
        centerX - logoW / 2,
        y,
        logoW,
        logoH,
        undefined,
        "FAST"
      );
      y += logoH + 2.5;
    } catch {
      // Fallback to text header
    }
  }

  doc.setFont("courier", "bold");
  doc.setFontSize(is58mm ? 9.5 : 11.5);
  doc.setTextColor(0, 0, 0);
  const splitName = doc.splitTextToSize(data.company.name.toUpperCase(), contentWidth);
  doc.text(splitName, centerX, y, { align: "center" });
  y += splitName.length * 4.2 + 0.5;

  doc.setFont("courier", "normal");
  doc.setFontSize(is58mm ? 6.8 : 7.8);

  const fullAddr = [data.company.address, data.company.city].filter(Boolean).join(", ");
  if (fullAddr) {
    const splitAddr = doc.splitTextToSize(fullAddr, contentWidth);
    doc.text(splitAddr, centerX, y, { align: "center" });
    y += splitAddr.length * 3.5;
  }
  if (data.company.contactPhone) {
    doc.text(`TEL: ${data.company.contactPhone}`, centerX, y, { align: "center" });
    y += 3.5;
  }
  if (data.company.taxPin) {
    doc.text(`TAX PIN: ${data.company.taxPin}`, centerX, y, { align: "center" });
    y += 3.5;
  }

  const dashLine = "-".repeat(is58mm ? 26 : 38);
  doc.text(dashLine, centerX, y, { align: "center" });
  y += 4;

  doc.setFont("courier", "bold");
  doc.setFontSize(is58mm ? 8 : 9);
  doc.text("SALES RECEIPT", centerX, y, { align: "center" });
  y += 4;

  doc.setFont("courier", "normal");
  doc.setFontSize(is58mm ? 6.5 : 7.5);
  doc.text(`RCPT NO: ${data.receiptNumber}`, leftX, y);
  y += 3.5;

  const dateStr = data.paymentDate
    ? formatDate(data.paymentDate)
    : new Date().toLocaleDateString("en-GB");
  doc.text(`DATE   : ${dateStr}`, leftX, y);
  y += 3.5;

  doc.text(`CHANNEL: ${data.paymentMethod.toUpperCase()}`, leftX, y);
  y += 3.5;

  doc.text(`TXN REF: ${data.transactionReference}`, leftX, y);
  y += 3.5;

  if (data.cashierName) {
    doc.text(`CASHIER: ${data.cashierName}`, leftX, y);
    y += 3.5;
  }

  doc.text(dashLine, centerX, y, { align: "center" });
  y += 4;

  doc.setFont("courier", "bold");
  doc.text("ITEM", leftX, y);
  doc.text("TOTAL", rightX, y, { align: "right" });
  y += 3.6;

  doc.setFont("courier", "normal");
  items.forEach((it) => {
    const lineTotalStr = formatCurrency(it.lineTotal, currency);
    const totalW = doc.getTextWidth(lineTotalStr) + 2;
    const wrappedDesc = doc.splitTextToSize(it.description, contentWidth - totalW);

    doc.text(wrappedDesc, leftX, y);
    doc.text(lineTotalStr, rightX, y, { align: "right" });
    y += wrappedDesc.length * 3.4;

    if (it.quantity > 1) {
      doc.setFontSize(is58mm ? 6 : 6.5);
      doc.text(`  ${it.quantity} x ${formatCurrency(it.unitPrice, currency)}`, leftX, y);
      doc.setFontSize(is58mm ? 6.5 : 7.5);
      y += 3.2;
    }
  });

  doc.text(dashLine, centerX, y, { align: "center" });
  y += 4;

  if (data.subtotal && data.subtotal !== data.amountPaid) {
    doc.text("SUBTOTAL:", leftX, y);
    doc.text(formatCurrency(data.subtotal, currency), rightX, y, { align: "right" });
    y += 3.5;
  }
  if (data.taxAmount && data.taxAmount > 0) {
    doc.text("TAX (VAT):", leftX, y);
    doc.text(formatCurrency(data.taxAmount, currency), rightX, y, { align: "right" });
    y += 3.5;
  }
  if (data.discountAmount && data.discountAmount > 0) {
    doc.text("DISCOUNT:", leftX, y);
    doc.text(`-${formatCurrency(data.discountAmount, currency)}`, rightX, y, { align: "right" });
    y += 3.5;
  }

  doc.setFont("courier", "bold");
  doc.setFontSize(is58mm ? 8.5 : 10);
  doc.text("TOTAL PAID:", leftX, y);
  doc.text(formatCurrency(data.amountPaid, currency), rightX, y, { align: "right" });
  y += 4.8;

  if (data.outstandingBalance && data.outstandingBalance > 0) {
    doc.setFontSize(is58mm ? 7 : 8);
    doc.text("BALANCE DUE:", leftX, y);
    doc.text(formatCurrency(data.outstandingBalance, currency), rightX, y, { align: "right" });
    y += 4;
  }

  doc.setFont("courier", "normal");
  doc.setFontSize(is58mm ? 6.5 : 7.5);
  doc.text(dashLine, centerX, y, { align: "center" });
  y += 4;

  if (qrDataUrl) {
    try {
      const qrSize = is58mm ? 22 : 26;
      doc.addImage(
        qrDataUrl,
        "PNG",
        centerX - qrSize / 2,
        y,
        qrSize,
        qrSize,
        undefined,
        "FAST"
      );
      y += qrSize + 2;

      doc.setFontSize(6);
      doc.text("Scan for digital receipt", centerX, y, { align: "center" });
      y += 3.5;
    } catch (err) {
      console.warn("Thermal QR rendering error:", err);
    }
  }

  doc.setFont("courier", "bold");
  doc.setFontSize(is58mm ? 6.5 : 7.5);
  doc.text("THANK YOU FOR YOUR PATRONAGE!", centerX, y, { align: "center" });
  y += 3.6;

  doc.setFont("courier", "normal");
  doc.setFontSize(is58mm ? 6 : 6.5);
  const policy =
    data.returnPolicy || "Goods once sold are not returnable without this valid receipt.";
  const splitPol = doc.splitTextToSize(policy, contentWidth);
  doc.text(splitPol, centerX, y, { align: "center" });
  y += splitPol.length * 3.1 + 2;

  doc.setFontSize(5.5);
  doc.text("Powered by SalesmanPro", centerX, y, { align: "center" });

  return doc;
}