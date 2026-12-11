/**
 * Student & Institutional Certificate PDF Renderers
 * 1. Royal Gold Crest Certificate (certificate-classic)
 * 2. Modern Architectural Honours Certificate (certificate-modern)
 */

import { jsPDF } from "jspdf";
import { CertificateDocumentData } from "../types";
import {
  drawQrCode,
  generateQrCodeDataUrl,
  hexToRgb,
  resolveImageBase64,
} from "../pdfUtils";

type RGB = [number, number, number];

// ============================================================================
// COLOR & GEOMETRY UTILITIES
// ============================================================================

function mixColor(c1: RGB, c2: RGB, weight: number): RGB {
  return [
    Math.round(c1[0] * (1 - weight) + c2[0] * weight),
    Math.round(c1[1] * (1 - weight) + c2[1] * weight),
    Math.round(c1[2] * (1 - weight) + c2[2] * weight),
  ];
}

/**
 * Fits text to a maximum width by stepping down font size cleanly.
 */
function drawFittedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  initialFontSize: number,
  minFontSize: number,
  options?: { align?: "left" | "center" | "right" }
): number {
  let fontSize = initialFontSize;
  doc.setFontSize(fontSize);
  while (doc.getTextWidth(text) > maxWidth && fontSize > minFontSize) {
    fontSize -= 0.5;
    doc.setFontSize(fontSize);
  }
  doc.text(text, x, y, options);
  return fontSize;
}

/**
 * Draws a vector ceremonial corner filigree ornament.
 */
function drawCornerFiligree(
  doc: jsPDF,
  cx: number,
  cy: number,
  dirX: 1 | -1,
  dirY: 1 | -1,
  gold: RGB,
  primary: RGB
) {
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.6);

  // Outer bracket
  doc.line(cx, cy, cx + dirX * 16, cy);
  doc.line(cx, cy, cx, cy + dirY * 16);

  // Inner stepped bracket
  doc.setDrawColor(...primary);
  doc.setLineWidth(0.4);
  doc.line(cx + dirX * 3, cy + dirY * 3, cx + dirX * 12, cy + dirY * 3);
  doc.line(cx + dirX * 3, cy + dirY * 3, cx + dirX * 3, cy + dirY * 12);

  // Decorative diamond & rosette dot
  doc.setFillColor(...gold);
  const dx = cx + dirX * 5.5;
  const dy = cy + dirY * 5.5;
  doc.circle(dx, dy, 1.3, "F");
  doc.circle(cx + dirX * 16, cy, 0.8, "F");
  doc.circle(cx, cy + dirY * 16, 0.8, "F");
}

/**
 * Draws a realistic multi-layered metallic gold embossed seal with ribbons.
 */
function drawGoldEmbossedSeal(
  doc: jsPDF,
  cx: number,
  cy: number,
  radius: number,
  gold: RGB,
  darkGold: RGB,
  lightGold: RGB,
  labelTop = "OFFICIAL",
  labelBottom = "EXCELLENCE"
) {
  // 1. Ribbon Tails
  doc.setFillColor(...darkGold);
  doc.triangle(
    cx - radius * 0.55,
    cy + radius * 0.6,
    cx - radius * 0.85,
    cy + radius * 1.65,
    cx - radius * 0.15,
    cy + radius * 1.35,
    "F"
  );
  doc.triangle(
    cx + radius * 0.55,
    cy + radius * 0.6,
    cx + radius * 0.85,
    cy + radius * 1.65,
    cx + radius * 0.15,
    cy + radius * 1.35,
    "F"
  );

  // 2. Serrated Starburst Outer Edge (24 points)
  const points = 24;
  doc.setFillColor(...gold);
  for (let i = 0; i < points; i++) {
    const angle = (i * 2 * Math.PI) / points;
    const nextAngle = ((i + 0.5) * 2 * Math.PI) / points;
    const prevAngle = ((i - 0.5) * 2 * Math.PI) / points;

    const tipX = cx + Math.cos(angle) * (radius + 1.4);
    const tipY = cy + Math.sin(angle) * (radius + 1.4);
    const p1X = cx + Math.cos(prevAngle) * (radius - 0.8);
    const p1Y = cy + Math.sin(prevAngle) * (radius - 0.8);
    const p2X = cx + Math.cos(nextAngle) * (radius - 0.8);
    const p2Y = cy + Math.sin(nextAngle) * (radius - 0.8);

    doc.triangle(cx, cy, p1X, p1Y, tipX, tipY, "F");
    doc.triangle(cx, cy, tipX, tipY, p2X, p2Y, "F");
  }

  // 3. Concentric Embossed Rings
  doc.setFillColor(...lightGold);
  doc.circle(cx, cy, radius - 0.8, "F");

  doc.setDrawColor(...darkGold);
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, radius - 1.6, "S");

  doc.setLineWidth(0.25);
  doc.circle(cx, cy, radius - 2.6, "S");

  // 4. Center Stamp Typography
  doc.setFont("times", "bold");
  doc.setFontSize(5.5);
  doc.setTextColor(...darkGold);
  doc.text(labelTop, cx, cy - 1.2, { align: "center" });

  doc.setDrawColor(...darkGold);
  doc.line(cx - radius * 0.45, cy, cx + radius * 0.45, cy);

  doc.setFontSize(5);
  doc.text(labelBottom, cx, cy + 2.8, { align: "center" });
}

// ============================================================================
// 1. ROYAL GOLD CREST CERTIFICATE (Classic Luxury)
// ============================================================================

export async function renderCertificateClassic(
  data: CertificateDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "landscape", format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const centerX = pageWidth / 2;

  const primaryColor: RGB = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primaryTint: RGB = mixColor(primaryColor, [255, 255, 255], 0.94);
  const goldColor: RGB = [191, 149, 63];
  const darkGold: RGB = [138, 101, 28];
  const lightGold: RGB = [245, 232, 199];
  const slateDark: RGB = [15, 23, 42];
  const slateMuted: RGB = [71, 85, 105];

  // 1. Warm Ivory Paper Base & Subtle Inner Frame Tint
  doc.setFillColor(253, 251, 245);
  doc.rect(0, 0, pageWidth, pageHeight, "F");

  doc.setFillColor(255, 255, 255);
  doc.rect(14, 14, pageWidth - 28, pageHeight - 28, "F");

  // 2. Triple Ceremonial Frame
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(1.4);
  doc.rect(9, 9, pageWidth - 18, pageHeight - 18);

  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.6);
  doc.rect(11.5, 11.5, pageWidth - 23, pageHeight - 23);

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.25);
  doc.rect(14, 14, pageWidth - 28, pageHeight - 28);

  // Corner Filigrees
  drawCornerFiligree(doc, 16, 16, 1, 1, goldColor, primaryColor);
  drawCornerFiligree(doc, pageWidth - 16, 16, -1, 1, goldColor, primaryColor);
  drawCornerFiligree(doc, 16, pageHeight - 16, 1, -1, goldColor, primaryColor);
  drawCornerFiligree(doc, pageWidth - 16, pageHeight - 16, -1, -1, goldColor, primaryColor);

  // 3. Subtle Geometric Watermark Crest in Center
  doc.setDrawColor(...primaryTint);
  doc.setLineWidth(0.8);
  doc.circle(centerX, pageHeight / 2 + 4, 48, "S");
  doc.setLineWidth(0.3);
  doc.circle(centerX, pageHeight / 2 + 4, 44, "S");

  // 4. Institution Crest / Logo
  let currentY = 20;
  const logoData = await resolveImageBase64(data.school.logoUrl);
  if (logoData) {
    try {
      doc.addImage(logoData.dataUrl, logoData.format, centerX - 10, currentY, 20, 20);
      currentY += 25;
    } catch {
      drawMonogramCrest(doc, centerX, currentY + 9, data.school.name, primaryColor, goldColor);
      currentY += 24;
    }
  } else {
    drawMonogramCrest(doc, centerX, currentY + 9, data.school.name, primaryColor, goldColor);
    currentY += 24;
  }

  // 5. Institution Header & Motto
  doc.setFont("times", "bold");
  doc.setTextColor(...primaryColor);
  drawFittedText(
    doc,
    data.school.name.toUpperCase(),
    centerX,
    currentY,
    pageWidth - 70,
    19,
    13,
    { align: "center" }
  );
  currentY += 5.5;

  if (data.school.motto) {
    doc.setFont("times", "italic");
    doc.setFontSize(9.5);
    doc.setTextColor(...darkGold);
    doc.text(`“${data.school.motto}”`, centerX, currentY, { align: "center" });
    currentY += 7;
  } else {
    currentY += 2;
  }

  // 6. Ceremonial Award Ribbon Banner
  const titleText = (data.awardTitle || "CERTIFICATE OF EXCELLENCE").toUpperCase();
  doc.setFont("times", "bold");
  doc.setFontSize(13.5);
  const titleWidth = Math.min(Math.max(doc.getTextWidth(titleText) + 28, 120), 210);
  const bannerX = centerX - titleWidth / 2;

  // Ribbon side notches
  doc.setFillColor(...darkGold);
  doc.triangle(bannerX - 6, currentY + 2, bannerX, currentY + 2, bannerX, currentY + 11, "F");
  doc.triangle(
    bannerX + titleWidth + 6,
    currentY + 2,
    bannerX + titleWidth,
    currentY + 2,
    bannerX + titleWidth,
    currentY + 11,
    "F"
  );

  // Main Banner Box
  doc.setFillColor(...primaryColor);
  doc.roundedRect(bannerX, currentY, titleWidth, 10.5, 1.5, 1.5, "F");
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.35);
  doc.roundedRect(bannerX + 0.8, currentY + 0.8, titleWidth - 1.6, 8.9, 1, 1, "S");

  doc.setTextColor(255, 255, 255);
  drawFittedText(doc, titleText, centerX, currentY + 7.2, titleWidth - 12, 13.5, 9.5, {
    align: "center",
  });
  currentY += 19;

  // 7. Presentation Prelude
  doc.setFont("times", "italic");
  doc.setFontSize(11.5);
  doc.setTextColor(...slateMuted);
  doc.text("This official distinction is proudly conferred upon", centerX, currentY, {
    align: "center",
  });
  currentY += 12;

  // 8. Recipient Name + Ornamental Flourish Underline
  doc.setFont("times", "bolditalic");
  doc.setTextColor(...slateDark);
  drawFittedText(doc, data.recipient.name, centerX, currentY, pageWidth - 65, 27, 17, {
    align: "center",
  });
  currentY += 3.5;

  // Double Tapered Gold Rule
  doc.setDrawColor(...goldColor);
  doc.setLineWidth(0.75);
  doc.line(centerX - 75, currentY, centerX + 75, currentY);
  doc.setLineWidth(0.25);
  doc.line(centerX - 55, currentY + 1.4, centerX + 55, currentY + 1.4);
  doc.setFillColor(...goldColor);
  doc.circle(centerX, currentY, 1.2, "F");
  currentY += 7;

  // 9. Recipient Metadata Strip
  const metaParts = [
    data.recipient.admissionNumber ? `ADM NO: ${data.recipient.admissionNumber}` : "",
    data.recipient.className ? `CLASS: ${data.recipient.className}` : "",
    data.recipient.academicYear ? `ACADEMIC YEAR: ${data.recipient.academicYear}` : "",
  ].filter(Boolean);

  if (metaParts.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...primaryColor);
    doc.text(metaParts.join("    •    "), centerX, currentY, { align: "center" });
    currentY += 8;
  } else {
    currentY += 2;
  }

  // 10. Achievement Citation Body
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  doc.setTextColor(51, 65, 85);
  const splitCitation = doc.splitTextToSize(data.achievementCitation, pageWidth - 88);
  doc.text(splitCitation, centerX, currentY, {
    align: "center",
    lineHeightFactor: 1.38,
  });

  // 11. Footer Zone: Left Signatory | Center Embossed Seal | Right Signatory | Bottom-Right QR
  const sigY = pageHeight - 33;

  // Optional Signature Images
  const [sigLeftImg, sigRightImg] = await Promise.all([
    resolveImageBase64((data.signatoryLeft as any)?.signatureUrl),
    resolveImageBase64((data.signatoryRight as any)?.signatureUrl),
  ]);

  if (sigLeftImg) {
    try {
      doc.addImage(sigLeftImg.dataUrl, sigLeftImg.format, 52, sigY - 13, 36, 11);
    } catch {
      /* ignore invalid signature */
    }
  }
  if (sigRightImg) {
    try {
      doc.addImage(sigRightImg.dataUrl, sigRightImg.format, pageWidth - 88, sigY - 13, 36, 11);
    } catch {
      /* ignore invalid signature */
    }
  }

  // Signatory Lines & Labels
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.45);
  doc.line(36, sigY, 104, sigY);
  doc.line(pageWidth - 104, sigY, pageWidth - 36, sigY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...slateDark);
  doc.text(data.signatoryLeft?.name || "Class Facilitator", 70, sigY + 4.8, { align: "center" });
  doc.text(
    data.signatoryRight?.name || data.school.principalName || "Principal",
    pageWidth - 70,
    sigY + 4.8,
    { align: "center" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(...slateMuted);
  doc.text(data.signatoryLeft?.title || "Class Teacher", 70, sigY + 9, { align: "center" });
  doc.text(data.signatoryRight?.title || "Head of Institution", pageWidth - 70, sigY + 9, {
    align: "center",
  });

  // Center Gold Embossed Seal
  drawGoldEmbossedSeal(
    doc,
    centerX,
    sigY - 4,
    11.5,
    goldColor,
    darkGold,
    lightGold,
    "VERIFIED",
    "HONOURS"
  );

  // QR Verification Badge (Bottom-Right inside frame)
  const qrUrl =
    data.verificationUrl || `https://salesmanpro.com/verify/certificate/${data.certificateNumber}`;
  const qrDataUrl = await generateQrCodeDataUrl(qrUrl);
  if (qrDataUrl) {
    const qrSize = 15;
    const qrX = pageWidth - 33;
    const qrY = pageHeight - 33;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...goldColor);
    doc.setLineWidth(0.3);
    doc.roundedRect(qrX - 1, qrY - 1, qrSize + 2, qrSize + 2, 1, 1, "FD");
    drawQrCode(doc, qrDataUrl, qrX, qrY, qrSize);
  }

  // Serial & Issue Date Footer Bar
  doc.setFont("courier", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(...slateMuted);
  doc.text(
    `CERTIFICATE NO: ${data.certificateNumber}   •   ISSUED: ${data.issueDate}   •   SCAN QR TO VERIFY`,
    centerX,
    pageHeight - 16.5,
    { align: "center" }
  );

  return doc;
}

function drawMonogramCrest(
  doc: jsPDF,
  cx: number,
  cy: number,
  schoolName: string,
  primary: RGB,
  gold: RGB
) {
  doc.setFillColor(...primary);
  doc.circle(cx, cy, 9.5, "F");
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.6);
  doc.circle(cx, cy, 8.2, "S");

  const initials = schoolName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(initials || "SC", cx, cy + 3.5, { align: "center" });
}

// ============================================================================
// 2. MODERN ARCHITECTURAL HONOURS CERTIFICATE (Swiss-Grid Contemporary)
// ============================================================================

export async function renderCertificateModern(
  data: CertificateDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "landscape", format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm

  const accentColor: RGB = hexToRgb(data.school.primaryColor || "#0F766E");
  const accentDark: RGB = mixColor(accentColor, [15, 23, 42], 0.35);
  const accentSoft: RGB = mixColor(accentColor, [255, 255, 255], 0.92);
  const accentLine: RGB = mixColor(accentColor, [255, 255, 255], 0.72);
  const slateDark: RGB = [15, 23, 42];
  const slateBody: RGB = [51, 65, 85];
  const slateMuted: RGB = [100, 116, 139];

  // 1. Crisp Off-White Canvas
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, pageWidth, pageHeight, "F");

  // Elevated White Content Card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.roundedRect(10, 10, pageWidth - 20, pageHeight - 20, 3, 3, "FD");

  // 2. Architectural Left Spine & Geometric Accent Strips
  doc.setFillColor(...accentColor);
  doc.rect(10, 10, 14, pageHeight - 20, "F");

  doc.setFillColor(...accentDark);
  doc.rect(24, 10, 2.5, pageHeight - 20, "F");

  // Subtle Geometric Corner Motif (Top-Right)
  doc.setFillColor(...accentSoft);
  doc.triangle(pageWidth - 10, 10, pageWidth - 85, 10, pageWidth - 10, 75, "F");
  doc.setDrawColor(...accentLine);
  doc.setLineWidth(0.35);
  doc.line(pageWidth - 95, 10, pageWidth - 10, 84);

  const leftMargin = 38;
  const contentWidth = pageWidth - leftMargin - 24;

  // 3. Top Header: Institution Logo + Name + Category Pill
  let cursorY = 26;
  const logoData = await resolveImageBase64(data.school.logoUrl);

  if (logoData) {
    try {
      doc.addImage(logoData.dataUrl, logoData.format, leftMargin, cursorY - 6, 15, 15);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...slateDark);
      doc.text(data.school.name.toUpperCase(), leftMargin + 19, cursorY + 1);

      if (data.school.motto) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(...slateMuted);
        doc.text(data.school.motto, leftMargin + 19, cursorY + 6);
      }
    } catch {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(...slateDark);
      doc.text(data.school.name.toUpperCase(), leftMargin, cursorY + 2);
    }
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...slateDark);
    doc.text(data.school.name.toUpperCase(), leftMargin, cursorY + 2);

    if (data.school.motto) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...slateMuted);
      doc.text(data.school.motto, leftMargin, cursorY + 7);
    }
  }

  // Category / Session Pill Badge on Top Right
  const badgeText = (data.category || data.recipient.academicYear || "OFFICIAL HONOURS").toUpperCase();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  const badgeW = doc.getTextWidth(badgeText) + 10;
  doc.setFillColor(...accentSoft);
  doc.setDrawColor(...accentLine);
  doc.setLineWidth(0.3);
  doc.roundedRect(pageWidth - 22 - badgeW, cursorY - 4, badgeW, 7.5, 3.75, 3.75, "FD");
  doc.setTextColor(...accentDark);
  doc.text(badgeText, pageWidth - 22 - badgeW / 2, cursorY + 1, { align: "center" });

  cursorY += 22;

  // 4. Bold Editorial Award Title
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...accentColor);
  drawFittedText(
    doc,
    (data.awardTitle || "CERTIFICATE OF HONOURS").toUpperCase(),
    leftMargin,
    cursorY,
    contentWidth,
    24,
    16,
    { align: "left" }
  );

  cursorY += 5;
  // Accent Progress-style Underline Bar
  doc.setFillColor(...accentColor);
  doc.rect(leftMargin, cursorY, 36, 1.4, "F");
  doc.setFillColor(...accentLine);
  doc.rect(leftMargin + 38, cursorY + 0.4, 80, 0.5, "F");

  cursorY += 13;

  // 5. Recipient Eyebrow & Hero Name
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...slateMuted);
  doc.text("PROUDLY PRESENTED TO", leftMargin, cursorY);

  cursorY += 11;
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...slateDark);
  drawFittedText(doc, data.recipient.name, leftMargin, cursorY, contentWidth, 28, 18, {
    align: "left",
  });

  cursorY += 8;

  // 6. Structured Metadata Chips (ID / Class / Year)
  const chips = [
    data.recipient.admissionNumber ? `ID: ${data.recipient.admissionNumber}` : "",
    data.recipient.className ? `CLASS: ${data.recipient.className}` : "",
    data.recipient.academicYear ? `SESSION: ${data.recipient.academicYear}` : "",
  ].filter(Boolean);

  if (chips.length > 0) {
    let chipX = leftMargin;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    chips.forEach((chip) => {
      const w = doc.getTextWidth(chip) + 7;
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(chipX, cursorY - 4.2, w, 6, 1.2, 1.2, "F");
      doc.setTextColor(...accentDark);
      doc.text(chip, chipX + 3.5, cursorY);
      chipX += w + 3.5;
    });
    cursorY += 10;
  } else {
    cursorY += 4;
  }

  // 7. Citation Paragraph (Left-Aligned Editorial Block)
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11.5);
  doc.setTextColor(...slateBody);
  const splitCitation = doc.splitTextToSize(data.achievementCitation, contentWidth - 15);
  doc.text(splitCitation, leftMargin, cursorY, { lineHeightFactor: 1.42 });

  // 8. Footer Grid: Signatories on Left | Verification Card on Right
  const sigY = pageHeight - 32;

  // Divider above footer
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(leftMargin, sigY - 17, pageWidth - 22, sigY - 17);

  // Optional Signature Images
  const [sigLeftImg, sigRightImg] = await Promise.all([
    resolveImageBase64((data.signatoryLeft as any)?.signatureUrl),
    resolveImageBase64((data.signatoryRight as any)?.signatureUrl),
  ]);

  if (sigLeftImg) {
    try {
      doc.addImage(sigLeftImg.dataUrl, sigLeftImg.format, leftMargin, sigY - 13, 34, 10);
    } catch {
      /* ignore */
    }
  }
  if (sigRightImg) {
    try {
      doc.addImage(sigRightImg.dataUrl, sigRightImg.format, leftMargin + 74, sigY - 13, 34, 10);
    } catch {
      /* ignore */
    }
  }

  // Signatory 1
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(leftMargin, sigY, leftMargin + 62, sigY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...slateDark);
  doc.text(data.signatoryLeft?.name || "Class Facilitator", leftMargin, sigY + 4.8);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(...slateMuted);
  doc.text(data.signatoryLeft?.title || "Class Teacher", leftMargin, sigY + 9);

  // Signatory 2
  const sig2X = leftMargin + 74;
  doc.line(sig2X, sigY, sig2X + 62, sigY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...slateDark);
  doc.text(data.signatoryRight?.name || data.school.principalName || "Principal", sig2X, sigY + 4.8);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(...slateMuted);
  doc.text(data.signatoryRight?.title || "Head of Institution", sig2X, sigY + 9);

  // 9. Right-Side Verification Card (QR + Metadata)
  const cardW = 74;
  const cardH = 23;
  const cardX = pageWidth - 22 - cardW;
  const cardY = sigY - 13;

  doc.setFillColor(...accentSoft);
  doc.setDrawColor(...accentLine);
  doc.setLineWidth(0.35);
  doc.roundedRect(cardX, cardY, cardW, cardH, 2, 2, "FD");

  const qrUrl =
    data.verificationUrl || `https://salesmanpro.com/verify/certificate/${data.certificateNumber}`;
  const qrDataUrl = await generateQrCodeDataUrl(qrUrl);
  if (qrDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(cardX + 2.5, cardY + 2.5, 18, 18, 1, 1, "F");
    drawQrCode(doc, qrDataUrl, cardX + 3.2, cardY + 3.2, 16.6);
  }

  const textStartX = cardX + 23.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...accentDark);
  doc.text("VERIFIED CREDENTIAL", textStartX, cardY + 6.5);

  doc.setFont("courier", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(...slateDark);
  doc.text(data.certificateNumber, textStartX, cardY + 11.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(...slateMuted);
  doc.text(`Issued: ${data.issueDate}`, textStartX, cardY + 16.2);
  doc.text("Scan QR to authenticate", textStartX, cardY + 20);

  return doc;
}