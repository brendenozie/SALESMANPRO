/**
 * Purchase Order PDF Renderers (3 Distinct Designs)
 * 1. Standard Procurement (po-standard)
 * 2. Industrial & Supply (po-industrial)
 * 3. Corporate Acquisition (po-executive)
 */

import { jsPDF } from "jspdf";
import { PurchaseOrderDocumentData } from "../types";
import {
  callAutoTable,
  formatCurrency,
  formatDate,
  addPageNumbersAndFooters,
  drawBadge,
  drawInfoCard,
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

function resolvePoBadge(status: string): "SUCCESS" | "INFO" | "WARNING" {
  if (status === "RECEIVED" || status === "COMPLETED" || status === "APPROVED") {
    return "SUCCESS";
  }
  if (status === "PENDING" || status === "PARTIAL") {
    return "WARNING";
  }
  return "INFO";
}

// ============================================================================
// 1. STANDARD PROCUREMENT PURCHASE ORDER
// ============================================================================

export function renderPurchaseOrderStandard(data: PurchaseOrderDocumentData): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#334155");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.93);
  const currency = data.company.currency || "KES";

  // Top Accent Strip
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 3, "F");

  // Header Brand
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...primaryColor);
  doc.text(fitSingleLine(doc, data.company.name, 105), 14, 19);

  if (data.company.tagline) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(fitSingleLine(doc, data.company.tagline, 105), 14, 24.5);
  }

  // Right PO Title & Number
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text("PURCHASE ORDER", pageWidth - 14, 19, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...primaryColor);
  doc.text(`P.O. #: ${data.poNumber}`, pageWidth - 14, 25, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`Order Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 30, { align: "right" });
  if (data.expectedDate) {
    doc.text(`Expected Delivery: ${formatDate(data.expectedDate)}`, pageWidth - 14, 35, {
      align: "right",
    });
  }

  drawBadge(doc, data.status, pageWidth - 32, 41, resolvePoBadge(data.status));

  // Divider
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 46, pageWidth - 14, 46);

  // Supplier & Ship-To Cards
  const supplierLines = [
    data.supplier.name,
    data.supplier.contactPerson ? `Attn: ${data.supplier.contactPerson}` : "",
    data.supplier.address || "",
    `Phone: ${data.supplier.phone || "—"}`,
    `Email: ${data.supplier.email || "—"}`,
  ].filter(Boolean);

  const shipToLines = [
    data.company.name,
    data.deliveryAddress || data.company.address || "Main Warehouse Receiving Dock",
    `Contact: ${data.company.contactPhone || "—"}`,
    `Email: ${data.company.contactEmail || "—"}`,
  ].filter(Boolean);

  const cardW = (pageWidth - 32) / 2;
  drawInfoCard(doc, 14, 50, cardW, 28, "Vendor / Supplier", supplierLines, primaryColor);
  drawInfoCard(doc, 14 + cardW + 4, 50, cardW, 28, "Ship / Deliver To", shipToLines, [203, 213, 225]);

  // Items Table
  const tableRows = data.items.map((it) => [
    it.sku || "—",
    it.description,
    it.quantityOrdered.toString(),
    formatCurrency(it.unitCost, currency),
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 83,
    head: [["SKU / Part #", "Item Specification & Description", "Qty Ordered", "Unit Rate", "Total Cost"]],
    body: tableRows,
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: 26, font: "courier", fontSize: 7.8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 24 },
      3: { halign: "right", cellWidth: 30 },
      4: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 6;

  // Totals Summary Box
  const totalsX = pageWidth - 82;
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(totalsX - 3, finalY - 2, 71, 28, 1.5, 1.5, "FD");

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

  printLine("Subtotal Items:", formatCurrency(data.subtotal, currency));
  if (data.taxAmount > 0) printLine("Tax Amount:", formatCurrency(data.taxAmount, currency));
  if (data.shippingCost > 0) printLine("Shipping / Freight:", formatCurrency(data.shippingCost, currency));

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.55);
  doc.line(totalsX, curY - 1.5, pageWidth - 15.5, curY - 1.5);
  curY += 1.5;

  printLine("Total Order Cost:", formatCurrency(data.totalAmount, currency), true, primaryColor);

  // Authorized Sign-off & Terms
  const signY = Math.max(curY + 12, finalY + 34);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.45);
  doc.line(14, signY, 78, signY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Authorized By: ${data.authorizedBy || data.company.name}`, 14, signY + 5);

  if (data.terms || data.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.terms].filter(Boolean).join("  •  ");
    const splitTerms = doc.splitTextToSize(`Terms & Notes: ${combined}`, pageWidth - 28);
    doc.text(splitTerms.slice(0, 4), 14, signY + 13);
  }

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 2. INDUSTRIAL & SUPPLY PURCHASE ORDER
// ============================================================================

export function renderPurchaseOrderIndustrial(data: PurchaseOrderDocumentData): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const accentColor: RGB = [194, 65, 12]; // Orange 700
  const accentSoft: RGB = [255, 247, 237];

  // Top Industrial Accent Bar
  doc.setFillColor(...accentColor);
  doc.rect(0, 0, pageWidth, 3, "F");

  // White Letterhead
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, data.company.name, 105), 14, 18);

  doc.setFont("courier", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `PIN: ${data.company.taxPin || "—"}  |  REG: ${data.company.registrationNumber || "—"}`,
    14,
    23.5
  );

  // Right — Document Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...accentColor);
  doc.text("SUPPLY CHAIN REQUISITION ORDER", pageWidth - 14, 14, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(data.poNumber, pageWidth - 14, 20, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date Issued: ${formatDate(data.issueDate)}`, pageWidth - 14, 25, { align: "right" });
  if (data.expectedDate) {
    doc.text(`Expected Delivery: ${formatDate(data.expectedDate)}`, pageWidth - 14, 30, {
      align: "right",
    });
  }

  drawBadge(doc, data.status, pageWidth - 32, 34.5, resolvePoBadge(data.status));

  // Accent Divider
  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.75);
  doc.line(14, 38.5, pageWidth - 14, 38.5);

  // Vendor & Destination Cards
  const cardW = (pageWidth - 32) / 2;

  drawInfoCard(
    doc,
    14,
    42.5,
    cardW,
    24.5,
    "Approved Vendor",
    [
      data.supplier.name,
      data.supplier.contactPerson ? `Attn: ${data.supplier.contactPerson}` : "",
      `Phone: ${data.supplier.phone || "—"} | Email: ${data.supplier.email || "—"}`,
    ].filter(Boolean),
    accentColor
  );

  drawInfoCard(
    doc,
    14 + cardW + 4,
    42.5,
    cardW,
    24.5,
    "Destination Warehouse",
    [
      data.deliveryAddress || data.company.address || "Central Stores",
      data.company.contactPhone ? `Contact: ${data.company.contactPhone}` : "",
      "Receiving Hours: Mon–Fri 08:00 - 17:00",
    ].filter(Boolean),
    [203, 213, 225]
  );

  // Itemized Table
  const tableRows = data.items.map((it, idx) => [
    (idx + 1).toString(),
    it.sku || "—",
    it.description,
    it.quantityOrdered.toString(),
    formatCurrency(it.unitCost, currency),
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 71,
    head: [["#", "SKU / Part No.", "Material Specification", "Units", "Cost Rate", "Net Amount"]],
    body: tableRows,
    headStyles: {
      fillColor: accentColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 26, font: "courier", fontSize: 7.8 },
      2: { cellWidth: "auto" },
      3: { halign: "center", cellWidth: 16 },
      4: { halign: "right", cellWidth: 28 },
      5: { halign: "right", cellWidth: 30, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.5 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // Totals Card
  const finalY = ((doc as any).lastAutoTable?.finalY || 135) + 6;
  const totalsX = pageWidth - 82;
  doc.setFillColor(...accentSoft);
  doc.setDrawColor(253, 186, 116);
  doc.setLineWidth(0.35);
  doc.roundedRect(totalsX - 3, finalY - 2, 71, 27, 1.5, 1.5, "FD");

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

  printLine("Subtotal Items:", formatCurrency(data.subtotal, currency));
  if (data.taxAmount > 0) printLine("Tax Amount:", formatCurrency(data.taxAmount, currency));
  if (data.shippingCost > 0) printLine("Shipping / Freight:", formatCurrency(data.shippingCost, currency));

  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.55);
  doc.line(totalsX, curY - 1.5, pageWidth - 15.5, curY - 1.5);
  curY += 1.5;

  printLine("TOTAL ORDER VALUE:", formatCurrency(data.totalAmount, currency), true, accentColor);

  // Authorized Sign-off & Receiving Notes
  const signY = Math.max(curY + 12, finalY + 33);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.45);
  doc.line(14, signY, 78, signY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Authorized By: ${data.authorizedBy || data.company.name}`, 14, signY + 5);

  if (data.terms || data.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.terms].filter(Boolean).join("  •  ");
    const splitTerms = doc.splitTextToSize(`Receiving & Terms: ${combined}`, pageWidth - 28);
    doc.text(splitTerms.slice(0, 4), 14, signY + 13);
  }

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

// ============================================================================
// 3. CORPORATE ACQUISITION PURCHASE ORDER
// ============================================================================

export function renderPurchaseOrderExecutive(data: PurchaseOrderDocumentData): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor: RGB = hexToRgb(data.company.primaryColor || "#1E293B");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.94);
  const currency = data.company.currency || "KES";

  // Top Bar
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 3, "F");

  // White Letterhead
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...primaryColor);
  doc.text(fitSingleLine(doc, data.company.name, 105), 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  const metaLine = [
    data.company.address,
    data.company.contactPhone ? `Tel: ${data.company.contactPhone}` : "",
    data.company.contactEmail || "",
    data.company.taxPin ? `PIN: ${data.company.taxPin}` : "",
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(fitSingleLine(doc, metaLine, pageWidth - 105), 14, 23.5);

  // Right — PO Title & Number
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text("PURCHASE ORDER", pageWidth - 14, 18, { align: "right" });

  doc.setFont("courier", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(data.poNumber, pageWidth - 14, 24, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.text(`Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 29, { align: "right" });
  if (data.expectedDate) {
    doc.text(`Delivery By: ${formatDate(data.expectedDate)}`, pageWidth - 14, 34, {
      align: "right",
    });
  }

  drawBadge(doc, data.status, pageWidth - 32, 38.5, resolvePoBadge(data.status));

  // Double Divider
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.75);
  doc.line(14, 42.5, pageWidth - 14, 42.5);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(14, 44, pageWidth - 14, 44);

  // Supplier & Destination Cards
  const supplierLines = [
    data.supplier.name,
    data.supplier.contactPerson ? `Attn: ${data.supplier.contactPerson}` : "",
    data.supplier.address || "",
    `Phone: ${data.supplier.phone || "—"}`,
    `Email: ${data.supplier.email || "—"}`,
  ].filter(Boolean);

  const shipToLines = [
    data.company.name,
    data.deliveryAddress || data.company.address || "Central Receiving Warehouse",
    `Contact: ${data.company.contactPhone || "—"}`,
    `Email: ${data.company.contactEmail || "—"}`,
  ].filter(Boolean);

  const cardW = (pageWidth - 32) / 2;
  drawInfoCard(doc, 14, 47, cardW, 28, "Approved Vendor / Supplier", supplierLines, primaryColor);
  drawInfoCard(doc, 14 + cardW + 4, 47, cardW, 28, "Deliver To / Ship To", shipToLines, [203, 213, 225]);

  // Itemized Table
  const tableRows = data.items.map((it) => [
    it.sku || "—",
    it.description,
    it.quantityOrdered.toString(),
    formatCurrency(it.unitCost, currency),
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 79.5,
    head: [["Item Reference", "Procurement Description", "Units Ordered", "Unit Rate", "Net Amount"]],
    body: tableRows,
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.3,
    },
    columnStyles: {
      0: { cellWidth: 26, font: "courier", fontSize: 7.8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 24 },
      3: { halign: "right", cellWidth: 30 },
      4: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // Totals Summary
  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 6;
  const totalsX = pageWidth - 82;
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(totalsX - 3, finalY - 2, 71, 28, 1.5, 1.5, "FD");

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

  printLine("Subtotal Items:", formatCurrency(data.subtotal, currency));
  if (data.taxAmount > 0) printLine("Tax Amount:", formatCurrency(data.taxAmount, currency));
  if (data.shippingCost > 0) printLine("Shipping / Freight:", formatCurrency(data.shippingCost, currency));

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.55);
  doc.line(totalsX, curY - 1.5, pageWidth - 15.5, curY - 1.5);
  curY += 1.5;

  printLine("TOTAL PROCUREMENT COST:", formatCurrency(data.totalAmount, currency), true, primaryColor);

  // Terms & Notes
  if (data.terms || data.notes) {
    const termsY = Math.max(curY + 6, finalY + 31);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.terms].filter(Boolean).join("  •  ");
    const splitTerms = doc.splitTextToSize(`Terms & Conditions: ${combined}`, pageWidth - 28);
    doc.text(splitTerms.slice(0, 3), 14, termsY);
  }

  // Dual Authorization Sign-off
  const signY = pageHeight - 33;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.45);
  doc.line(14, signY, 84, signY);
  doc.line(pageWidth - 84, signY, pageWidth - 14, signY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text("AUTHORIZED PROCUREMENT OFFICER", 14, signY + 4.5);
  doc.text(`Name: ${data.authorizedBy || "________________"}`, 14, signY + 9.5);

  doc.text("SUPPLIER ACCEPTANCE & OFFICIAL STAMP", pageWidth - 14, signY + 4.5, { align: "right" });
  doc.text("Supplier Date: _____ / _____ / _____", pageWidth - 14, signY + 9.5, { align: "right" });

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}