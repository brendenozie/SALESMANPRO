/**
 * Shared School Letterhead for academic documents (broadsheets, merit lists, timetables,
 * lesson plans, schemes of work, exam papers & circulars).
 * Renders the store/school logo (or vector monogram fallback), school name, motto,
 * contact line and a primary-colour title band. Works in portrait and landscape.
 */

import { jsPDF } from "jspdf";
import { CompanyBranding } from "../types";
import { hexToRgb, resolveImageBase64 } from "../pdfUtils";

type RGB = [number, number, number];

export interface SchoolLetterheadOptions {
  title: string;
  subtitle?: string;
  motto?: string;
  accentColor?: RGB;
}

const GOLD: RGB = [197, 160, 89];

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

function drawMonogram(
  doc: jsPDF,
  name: string,
  x: number,
  y: number,
  size: number,
  color: RGB,
  accent: RGB
) {
  doc.setFillColor(...color);
  doc.setDrawColor(...accent);
  doc.setLineWidth(0.6);
  doc.roundedRect(x, y, size, size, 2.5, 2.5, "FD");

  const words = (name || "School")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials = (
    (words[0]?.[0] || "S") + (words[1]?.[0] || words[0]?.[1] || "")
  ).toUpperCase();

  doc.setFont("times", "bold");
  doc.setFontSize(Math.round(size * 0.56));
  doc.setTextColor(255, 255, 255);
  doc.text(initials, x + size / 2, y + size / 2 + size * 0.18, {
    align: "center",
  });
}

/**
 * Draws the letterhead and returns the Y coordinate where body content can start.
 */
export async function drawSchoolLetterhead(
  doc: jsPDF,
  school: CompanyBranding,
  opts: SchoolLetterheadOptions
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const primary: RGB = hexToRgb(school.primaryColor || "#1E3A8A");
  const accent: RGB = opts.accentColor || GOLD;
  const softTint: RGB = mixRgb(primary, [255, 255, 255], 0.94);

  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const logoSize = 20;
  const startY = 10;

  // Top subtle accent bar
  doc.setFillColor(...accent);
  doc.rect(0, 0, pageWidth, 2, "F");

  // Logo / Crest
  const logo = await resolveImageBase64(school.logoUrl);
  if (logo) {
    try {
      doc.addImage(
        logo.dataUrl,
        logo.format,
        margin,
        startY,
        logoSize,
        logoSize,
        undefined,
        "FAST"
      );
      doc.setDrawColor(...accent);
      doc.setLineWidth(0.4);
      doc.roundedRect(margin, startY, logoSize, logoSize, 2, 2, "S");
    } catch {
      drawMonogram(doc, school.name, margin, startY, logoSize, primary, accent);
    }
  } else {
    drawMonogram(doc, school.name, margin, startY, logoSize, primary, accent);
  }

  const textX = margin + logoSize + 5;
  const textMaxWidth = pageWidth - textX - margin;
  let curTextY = startY + 5.8;

  // School Name
  doc.setFont("times", "bold");
  doc.setFontSize(16.5);
  doc.setTextColor(...primary);
  doc.text(
    fitSingleLine(doc, (school.name || "School").toUpperCase(), textMaxWidth),
    textX,
    curTextY
  );
  curTextY += 4.6;

  // Motto / Tagline
  const motto = opts.motto || school.tagline;
  if (motto) {
    doc.setFont("times", "italic");
    doc.setFontSize(8.3);
    doc.setTextColor(...accent);
    doc.text(
      fitSingleLine(doc, `"${motto}"`, textMaxWidth),
      textX,
      curTextY
    );
    curTextY += 4.2;
  }

  // Contact & Registration Line
  const contact = [
    school.address,
    school.contactPhone ? `Tel: ${school.contactPhone}` : "",
    school.contactEmail ? `Email: ${school.contactEmail}` : "",
    school.website || "",
    school.registrationNumber ? `Reg: ${school.registrationNumber}` : "",
  ]
    .filter(Boolean)
    .join("  •  ");

  if (contact) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(fitSingleLine(doc, contact, textMaxWidth), textX, curTextY);
    curTextY += 3.5;
  }

  // Title Band
  const bandY = Math.max(startY + logoSize + 2.5, curTextY + 1.5);
  const bandH = 8.2;

  doc.setFillColor(...primary);
  doc.roundedRect(margin, bandY, contentWidth, bandH, 1.5, 1.5, "F");

  doc.setFillColor(...accent);
  doc.rect(margin + 1.5, bandY + bandH, contentWidth - 3, 0.8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(255, 255, 255);
  doc.text(
    fitSingleLine(doc, opts.title.toUpperCase(), contentWidth - 8),
    pageWidth / 2,
    bandY + 5.5,
    { align: "center" }
  );

  let y = bandY + bandH + 0.8;

  if (opts.subtitle) {
    doc.setFillColor(...softTint);
    doc.rect(margin, y, contentWidth, 6.2, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      fitSingleLine(doc, opts.subtitle, contentWidth - 8),
      pageWidth / 2,
      y + 4.2,
      { align: "center" }
    );
    y += 7;
  }

  return y + 4;
}

/**
 * Draws a row of compact KPI tiles. Returns Y below the tiles.
 */
export function drawKpiTiles(
  doc: jsPDF,
  y: number,
  tiles: { label: string; value: string }[],
  primary: RGB
): number {
  if (!tiles.length) return y;

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 3;
  const w = (pageWidth - margin * 2 - gap * (tiles.length - 1)) / tiles.length;
  const h = 14.5;

  tiles.forEach((tile, i) => {
    const x = margin + i * (w + gap);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, w, h, 1.8, 1.8, "FD");

    doc.setFillColor(...primary);
    doc.rect(x, y + 2, 1.4, h - 4, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(fitSingleLine(doc, tile.label.toUpperCase(), w - 6), x + 4, y + 5.2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    doc.text(fitSingleLine(doc, tile.value, w - 6), x + 4, y + 11.3);
  });

  return y + h + 5;
}