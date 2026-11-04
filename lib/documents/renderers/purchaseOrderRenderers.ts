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

/**
 * 1. Standard Procurement Purchase Order
 */
export function renderPurchaseOrderStandard(data: PurchaseOrderDocumentData): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryColor = hexToRgb(data.company.primaryColor || "#334155");
  const currency = data.company.currency || "KES";

  // Header Brand
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...primaryColor);
  doc.text(data.company.name, 14, 20);

  if (data.company.tagline) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(data.company.tagline, 14, 25);
  }

  // Right PO Title & Number
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text("PURCHASE ORDER", pageWidth - 14, 20, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`P.O. Number: ${data.poNumber}`, pageWidth - 14, 26, { align: "right" });
  doc.text(`Order Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 31, { align: "right" });
  if (data.expectedDate) {
    doc.text(`Expected Delivery: ${formatDate(data.expectedDate)}`, pageWidth - 14, 36, { align: "right" });
  }

  drawBadge(doc, data.status, pageWidth - 32, 42, data.status === "RECEIVED" ? "SUCCESS" : "INFO");

  // Divider
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.8);
  doc.line(14, 46, pageWidth - 14, 46);

  // Supplier & Ship-To Information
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

  drawInfoCard(doc, 14, 50, (pageWidth - 32) / 2, 28, "Vendor / Supplier", supplierLines);
  drawInfoCard(
    doc,
    14 + (pageWidth - 32) / 2 + 4,
    50,
    (pageWidth - 32) / 2,
    28,
    "Ship / Deliver To",
    shipToLines
  );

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
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 26, font: "courier", fontSize: 8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 24 },
      3: { halign: "right", cellWidth: 30 },
      4: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 6;
  const totalsX = pageWidth - 80;
  let curY = finalY;

  const printLine = (label: string, val: string, isBold: boolean = false, textColor?: [number, number, number]) => {
    doc.setFont("helvetica", isBold ? "bold" : "normal");
    if (textColor) doc.setTextColor(...textColor);
    else doc.setTextColor(30, 41, 59);
    doc.text(label, totalsX, curY);
    doc.text(val, pageWidth - 14, curY, { align: "right" });
    curY += 5;
  };

  printLine("Subtotal Items:", formatCurrency(data.subtotal, currency));
  if (data.taxAmount > 0) printLine("Tax Amount:", formatCurrency(data.taxAmount, currency));
  if (data.shippingCost > 0) printLine("Shipping / Freight:", formatCurrency(data.shippingCost, currency));

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.5);
  doc.line(totalsX, curY - 1, pageWidth - 14, curY - 1);
  curY += 2;

  printLine("Total Order Cost:", formatCurrency(data.totalAmount, currency), true, primaryColor);

  // Authorized By Sign-off
  const signY = curY + 12;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, signY, 70, signY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Authorized Signatory: ${data.authorizedBy || data.company.name}`, 14, signY + 5);

  if (data.terms || data.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.terms].filter(Boolean).join("  •  ");
    const splitTerms = doc.splitTextToSize(`Terms: ${combined}`, pageWidth - 28);
    doc.text(splitTerms, 14, signY + 14);
  }

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

/**
 * 2. Industrial & Supply Purchase Order
 * Clean white letterhead with warm amber accent, vendor info card,
 * SKU-focused table, and warehouse receiving notes.
 */
export function renderPurchaseOrderIndustrial(data: PurchaseOrderDocumentData): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = data.company.currency || "KES";
  const accentColor: [number, number, number] = [194, 65, 12]; // Orange 700

  // ── White Letterhead with Accent Hairline ──
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(data.company.name, 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`PIN: ${data.company.taxPin || "—"} | Reg: ${data.company.registrationNumber || "—"}`, 14, 23);

  // Right — Document Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...accentColor);
  doc.text("SUPPLY CHAIN REQUISITION ORDER", pageWidth - 14, 14, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(data.poNumber, pageWidth - 14, 20, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date Issued: ${formatDate(data.issueDate)}`, pageWidth - 14, 25, { align: "right" });
  if (data.expectedDate) {
    doc.text(`Expected Delivery: ${formatDate(data.expectedDate)}`, pageWidth - 14, 30, { align: "right" });
  }

  drawBadge(doc, data.status, pageWidth - 32, 34, data.status === "RECEIVED" ? "SUCCESS" : "WARNING");

  // Accent divider
  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.8);
  doc.line(14, 38, pageWidth - 14, 38);

  // ── Vendor & Destination Info ──
  const cardW = (pageWidth - 32) / 2;

  drawInfoCard(doc, 14, 42, cardW, 24, "Approved Vendor", [
    data.supplier.name,
    data.supplier.contactPerson ? `Attn: ${data.supplier.contactPerson}` : "",
    `Phone: ${data.supplier.phone || "—"} | Email: ${data.supplier.email || "—"}`,
  ].filter(Boolean));

  drawInfoCard(doc, 14 + cardW + 4, 42, cardW, 24, "Destination Warehouse", [
    data.deliveryAddress || data.company.address || "Central Stores",
    data.company.contactPhone ? `Contact: ${data.company.contactPhone}` : "",
    "Receiving Hours: Mon–Fri 08:00 - 17:00",
  ].filter(Boolean));

  // ── Itemized Table ──
  const tableRows = data.items.map((it, idx) => [
    (idx + 1).toString(),
    it.sku || "—",
    it.description,
    it.quantityOrdered.toString(),
    formatCurrency(it.unitCost, currency),
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 70,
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
      1: { cellWidth: 26, font: "courier", fontSize: 8 },
      2: { cellWidth: "auto" },
      3: { halign: "center", cellWidth: 16 },
      4: { halign: "right", cellWidth: 28 },
      5: { halign: "right", cellWidth: 30, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.5 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // ── Totals ──
  const finalY = (doc as any).lastAutoTable.finalY + 6;
  const totalsX = pageWidth - 80;
  let curY = finalY;

  const printLine = (label: string, val: string, isBold: boolean = false, textColor?: [number, number, number]) => {
    doc.setFont("helvetica", isBold ? "bold" : "normal");
    if (textColor) doc.setTextColor(...textColor);
    else doc.setTextColor(30, 41, 59);
    doc.text(label, totalsX, curY);
    doc.text(val, pageWidth - 14, curY, { align: "right" });
    curY += 5;
  };

  printLine("Subtotal Items:", formatCurrency(data.subtotal, currency));
  if (data.taxAmount > 0) printLine("Tax Amount:", formatCurrency(data.taxAmount, currency));
  if (data.shippingCost > 0) printLine("Shipping / Freight:", formatCurrency(data.shippingCost, currency));

  doc.setDrawColor(...accentColor);
  doc.setLineWidth(0.5);
  doc.line(totalsX, curY - 1, pageWidth - 14, curY - 1);
  curY += 2;

  printLine("TOTAL ORDER VALUE:", formatCurrency(data.totalAmount, currency), true, accentColor);

  // ── Authorized Sign-off ──
  const signY = curY + 12;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, signY, 70, signY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Authorized By: ${data.authorizedBy || data.company.name}`, 14, signY + 5);

  if (data.terms || data.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.terms].filter(Boolean).join("  •  ");
    const splitTerms = doc.splitTextToSize(`Terms: ${combined}`, pageWidth - 28);
    doc.text(splitTerms, 14, signY + 14);
  }

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}

/**
 * 3. Corporate Acquisition Purchase Order
 * Clean white letterhead with slate-800 accent, supplier & destination cards,
 * structured table, totals summary, terms block, and dual authorization.
 */
export function renderPurchaseOrderExecutive(data: PurchaseOrderDocumentData): jsPDF {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor = hexToRgb(data.company.primaryColor || "#1E293B");
  const currency = data.company.currency || "KES";

  // ── White Letterhead ──
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...primaryColor);
  doc.text(data.company.name, 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const metaLine = [
    data.company.address,
    data.company.contactPhone ? `Tel: ${data.company.contactPhone}` : "",
    data.company.contactEmail || "",
    data.company.taxPin ? `PIN: ${data.company.taxPin}` : "",
  ].filter(Boolean).join("  •  ");
  doc.text(metaLine, 14, 23, { maxWidth: pageWidth - 100 });

  // Right — PO Title & Number
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text("PURCHASE ORDER", pageWidth - 14, 18, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(data.poNumber, pageWidth - 14, 24, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Date: ${formatDate(data.issueDate)}`, pageWidth - 14, 29, { align: "right" });
  if (data.expectedDate) {
    doc.text(`Delivery By: ${formatDate(data.expectedDate)}`, pageWidth - 14, 34, { align: "right" });
  }

  drawBadge(doc, data.status, pageWidth - 32, 38, data.status === "RECEIVED" ? "SUCCESS" : "INFO");

  // ── Primary Divider ──
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.8);
  doc.line(14, 42, pageWidth - 14, 42);

  // ── Supplier & Destination Cards ──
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
  drawInfoCard(doc, 14, 46, cardW, 28, "Approved Vendor / Supplier", supplierLines);
  drawInfoCard(doc, 14 + cardW + 4, 46, cardW, 28, "Deliver To / Ship To", shipToLines);

  // ── Itemized Table ──
  const tableRows = data.items.map((it) => [
    it.sku || "—",
    it.description,
    it.quantityOrdered.toString(),
    formatCurrency(it.unitCost, currency),
    formatCurrency(it.lineTotal, currency),
  ]);

  callAutoTable(doc, {
    startY: 79,
    head: [["Item Reference", "Procurement Description", "Units Ordered", "Unit Rate", "Net Amount"]],
    body: tableRows,
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 26, font: "courier", fontSize: 8 },
      1: { cellWidth: "auto" },
      2: { halign: "center", cellWidth: 24 },
      3: { halign: "right", cellWidth: 30 },
      4: { halign: "right", cellWidth: 32, fontStyle: "bold" },
    },
    styles: { fontSize: 8, cellPadding: 2.8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // ── Totals Summary ──
  const finalY = (doc as any).lastAutoTable.finalY + 6;
  const totalsX = pageWidth - 80;
  let curY = finalY;

  const printLine = (label: string, val: string, isBold: boolean = false, textColor?: [number, number, number]) => {
    doc.setFont("helvetica", isBold ? "bold" : "normal");
    if (textColor) doc.setTextColor(...textColor);
    else doc.setTextColor(30, 41, 59);
    doc.text(label, totalsX, curY);
    doc.text(val, pageWidth - 14, curY, { align: "right" });
    curY += 5;
  };

  printLine("Subtotal Items:", formatCurrency(data.subtotal, currency));
  if (data.taxAmount > 0) printLine("Tax Amount:", formatCurrency(data.taxAmount, currency));
  if (data.shippingCost > 0) printLine("Shipping / Freight:", formatCurrency(data.shippingCost, currency));

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.5);
  doc.line(totalsX, curY - 1, pageWidth - 14, curY - 1);
  curY += 2;

  printLine("TOTAL PROCUREMENT COST:", formatCurrency(data.totalAmount, currency), true, primaryColor);

  // ── Terms & Notes ──
  if (data.terms || data.notes) {
    const termsY = curY + 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const combined = [data.notes, data.terms].filter(Boolean).join("  •  ");
    const splitTerms = doc.splitTextToSize(`Terms & Conditions: ${combined}`, pageWidth - 28);
    doc.text(splitTerms, 14, termsY);
  }

  // ── Dual Authorization Sign-off ──
  const signY = pageHeight - 34;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, signY, 80, signY);
  doc.line(pageWidth - 80, signY, pageWidth - 14, signY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("AUTHORIZED PROCUREMENT OFFICER", 14, signY + 4);
  doc.text(`Name: ${data.authorizedBy || "________________"}`, 14, signY + 9);

  doc.text("SUPPLIER ACCEPTANCE & OFFICIAL STAMP", pageWidth - 14, signY + 4, { align: "right" });
  doc.text("Supplier Date: _____ / _____ / _____", pageWidth - 14, signY + 9, { align: "right" });

  addPageNumbersAndFooters(doc, data.footerText, data.company.name);
  return doc;
}
