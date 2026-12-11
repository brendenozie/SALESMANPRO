/**
 * Class / Stream Grade Broadsheet & Merit List PDF Renderers
 * 1. broadsheet-matrix    — Landscape A4. Every student × every subject score grid,
 *                           ranked, with subject means footer, subject key and grade distribution.
 * 2. broadsheet-merit-list — Portrait A4. Ranked merit list with podium, deviation from
 *                           class mean, remarks and grade distribution chart.
 *
 * Both carry full school branding (logo, name, motto, contacts, primary colour).
 */

import { jsPDF } from "jspdf";
import { ClassBroadsheetDocumentData } from "../types";
import {
  callAutoTable,
  addPageNumbersAndFooters,
  drawSignatureBlock,
  hexToRgb,
} from "../pdfUtils";
import { drawSchoolLetterhead, drawKpiTiles } from "./schoolLetterhead";

type RGB = [number, number, number];

const GOLD: RGB = [197, 160, 89];
const SILVER: RGB = [148, 163, 184];
const BRONZE: RGB = [180, 83, 9];
const SLATE_DARK: RGB = [15, 23, 42];
const SLATE_BODY: RGB = [51, 65, 85];
const SLATE_MUTED: RGB = [100, 116, 139];

interface GradePalette {
  text: RGB;
  bg: RGB;
  border: RGB;
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] * (1 - t) + b[0] * t),
    Math.round(a[1] * (1 - t) + b[1] * t),
    Math.round(a[2] * (1 - t) + b[2] * t),
  ];
}

function gradePalette(grade: string): GradePalette {
  const g = (grade || "").trim().charAt(0).toUpperCase();
  if (g === "A") {
    return { text: [4, 120, 87], bg: [209, 250, 229], border: [110, 231, 183] };
  }
  if (g === "B") {
    return { text: [29, 78, 216], bg: [219, 234, 254], border: [147, 197, 253] };
  }
  if (g === "C") {
    return { text: [180, 83, 9], bg: [254, 243, 199], border: [252, 211, 77] };
  }
  if (g === "D") {
    return { text: [194, 65, 12], bg: [255, 237, 213], border: [253, 186, 116] };
  }
  return { text: [190, 18, 60], bg: [255, 228, 230], border: [253, 164, 175] };
}

function gradeColor(grade: string): RGB {
  return gradePalette(grade).text;
}

function remarkFor(avg: number): string {
  if (avg >= 80) return "Distinction / Excellent";
  if (avg >= 70) return "Merit / Very Good";
  if (avg >= 60) return "Credit / Good";
  if (avg >= 50) return "Pass / Satisfactory";
  if (avg >= 40) return "Fair / Below Average";
  return "Needs Intervention";
}

function fmtScore(v: number | null | undefined): string {
  return typeof v === "number" && !Number.isNaN(v) ? String(Math.round(v * 10) / 10) : "—";
}

function fitSingleLine(doc: jsPDF, text: string, maxWidth: number): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && doc.getTextWidth(`${clipped}…`) > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function subtitleFor(data: ClassBroadsheetDocumentData): string {
  const formattedDate = new Date(data.generatedAt).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  return [
    `Class / Stream: ${data.classroom.name}`,
    data.classroom.academicLevel ? `Level: ${data.classroom.academicLevel}` : "",
    `${data.term.name} (${data.term.year})`,
    `Generated: ${formattedDate}`,
  ]
    .filter(Boolean)
    .join("   •   ");
}

function drawSectionHeading(doc: jsPDF, title: string, x: number, y: number, primary: RGB): number {
  doc.setFillColor(...primary);
  doc.roundedRect(x, y - 3.2, 2.2, 4.2, 0.8, 0.8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_DARK);
  doc.text(title.toUpperCase(), x + 4.5, y);
  return y + 4.5;
}

/**
 * Draws grade distribution as polished horizontal bars with count and share %.
 * Returns Y after block.
 */
function drawGradeDistribution(
  doc: jsPDF,
  data: ClassBroadsheetDocumentData,
  x: number,
  y: number,
  width: number,
  primary: RGB
): number {
  const rows = data.summary.gradeDistribution.filter((g) => g.count > 0);
  const list = rows.length ? rows : data.summary.gradeDistribution.slice(0, 6);
  const totalCount = Math.max(
    1,
    data.summary.totalStudents || list.reduce((acc, item) => acc + item.count, 0)
  );
  const max = Math.max(1, ...list.map((g) => g.count));

  let curY = drawSectionHeading(doc, "Grade Distribution", x, y, primary);

  const gradeColW = 11;
  const statColW = 22;
  const barAreaW = Math.max(18, width - gradeColW - statColW - 4);
  const barH = 3.8;

  list.forEach((g) => {
    const palette = gradePalette(g.grade);
    const pct = Math.round((g.count / totalCount) * 100);
    const fillW = g.count > 0 ? Math.max((g.count / max) * barAreaW, 2.2) : 0;

    // Grade pill
    doc.setFillColor(...palette.bg);
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, curY - 2.8, 7.5, 4.2, 1, 1, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...palette.text);
    doc.text(g.grade, x + 3.75, curY + 0.3, { align: "center" });

    // Bar track
    const barX = x + gradeColW;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(barX, curY - 2.4, barAreaW, barH, 1.2, 1.2, "F");

    if (fillW > 0) {
      doc.setFillColor(...palette.text);
      doc.roundedRect(barX, curY - 2.4, fillW, barH, 1.2, 1.2, "F");
    }

    // Count & percentage
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_DARK);
    doc.text(`${g.count}`, barX + barAreaW + 2.5, curY + 0.3);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.3);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(`(${pct}%)`, barX + barAreaW + 9.5, curY + 0.3);

    curY += 5.4;
  });

  return curY + 3;
}

function drawEmptyState(doc: jsPDF, y: number, message: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, y, pageWidth - 28, 24, 2.5, 2.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(message, pageWidth / 2, y + 13.5, { align: "center" });
}

/**
 * Draws a sleek inline pill badge inside table cells for grades & top ranks.
 */
function drawCellPill(
  doc: jsPDF,
  cell: any,
  text: string,
  bg: RGB,
  border: RGB,
  fg: RGB,
  pillWidth = 10,
  pillHeight = 4.2
) {
  const cx = cell.x + cell.width / 2;
  const cy = cell.y + cell.height / 2;
  const px = cx - pillWidth / 2;
  const py = cy - pillHeight / 2;

  doc.setFillColor(...bg);
  doc.setDrawColor(...border);
  doc.setLineWidth(0.25);
  doc.roundedRect(px, py, pillWidth, pillHeight, 1.2, 1.2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(cell.styles.fontSize || 7);
  doc.setTextColor(...fg);
  doc.text(text, cx, cy + 1.1, { align: "center" });
}

// ============================================================================
// 1. LANDSCAPE SUBJECT MATRIX BROADSHEET
// ============================================================================

export async function renderClassBroadsheetMatrix(
  data: ClassBroadsheetDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm", orientation: "landscape" });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const primary = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primarySoft = mixRgb(primary, [255, 255, 255], 0.92);

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: `Class Academic Broadsheet — ${data.classroom.name} — ${data.term.name} ${data.term.year}`,
    subtitle: subtitleFor(data),
    motto: data.school.motto,
  });

  y = drawKpiTiles(
    doc,
    y,
    [
      { label: "Students Ranked", value: String(data.summary.totalStudents) },
      { label: "Subjects", value: String(data.subjects.length) },
      { label: "Class Mean", value: `${data.summary.classMean}%` },
      { label: "Mean Grade", value: data.summary.meanGrade },
      { label: "Highest Avg", value: `${data.summary.highestAverage}%` },
      { label: "Lowest Avg", value: `${data.summary.lowestAverage}%` },
    ],
    primary
  );

  if (data.students.length === 0) {
    drawEmptyState(doc, y, "No graded students found for this class / stream and term.");
    addPageNumbersAndFooters(doc, data.footerText, data.school.name);
    return doc;
  }

  const subjectCount = data.subjects.length;
  const fontSize = subjectCount > 15 ? 5.8 : subjectCount > 12 ? 6.4 : subjectCount > 9 ? 7.0 : 7.4;
  const cellPad = subjectCount > 13 ? 1.1 : 1.45;
  const nameColWidth = subjectCount > 14 ? 36 : subjectCount > 10 ? 41 : 47;

  const head = [
    [
      "Pos",
      "Adm No.",
      "Student Name",
      ...data.subjects.map((s) => s.code),
      "Total",
      "Avg %",
      "Grade",
      "Abs",
    ],
  ];

  const body = data.students.map((s) => [
    s.rank ? String(s.rank) : "—",
    s.admissionNumber,
    s.name,
    ...data.subjects.map((sub) => fmtScore(s.scores[sub.code])),
    String(s.totalMarks),
    `${s.average}`,
    s.grade,
    String(s.absences),
  ]);

  const foot = [
    [
      { content: "SUBJECT MEAN", colSpan: 3, styles: { halign: "right" as const } },
      ...data.subjects.map((s) => String(s.classMean)),
      "—",
      `${data.summary.classMean}`,
      data.summary.meanGrade,
      "—",
    ],
  ];

  const firstSubjectCol = 3;
  const lastSubjectCol = firstSubjectCol + subjectCount - 1;
  const avgCol = lastSubjectCol + 2;
  const gradeCol = lastSubjectCol + 3;

  callAutoTable(doc, {
    startY: y,
    head,
    body,
    foot: foot as any,
    showFoot: "lastPage",
    theme: "grid",
    margin: { left: 14, right: 14, top: 16, bottom: 18 },
    styles: {
      font: "helvetica",
      fontSize,
      cellPadding: cellPad,
      halign: "center",
      valign: "middle",
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: SLATE_BODY,
      overflow: "ellipsize",
    },
    headStyles: {
      fillColor: primary,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: fontSize + 0.35,
      lineColor: primary,
      lineWidth: 0.2,
    },
    footStyles: {
      fillColor: primarySoft,
      textColor: primary,
      fontStyle: "bold",
      fontSize: fontSize + 0.1,
      lineColor: [203, 213, 225],
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 9.5, fontStyle: "bold" },
      1: { cellWidth: 19 },
      2: { cellWidth: nameColWidth, halign: "left", fontStyle: "bold", textColor: SLATE_DARK },
    },
    didParseCell: (hook: any) => {
      if (hook.section !== "body") return;
      const col = hook.column.index;
      const raw = String(hook.cell.raw ?? "");

      // Subject score styling
      if (col >= firstSubjectCol && col <= lastSubjectCol) {
        const n = Number(raw);
        if (!Number.isNaN(n) && raw !== "—") {
          if (n < 40) {
            hook.cell.styles.textColor = [190, 18, 60];
            hook.cell.styles.fontStyle = "bold";
            hook.cell.styles.fillColor = [255, 241, 242];
          } else if (n >= 80) {
            hook.cell.styles.textColor = [4, 120, 87];
            hook.cell.styles.fontStyle = "bold";
          }
        } else {
          hook.cell.styles.textColor = [148, 163, 184];
        }
      }

      // Average column emphasis
      if (col === avgCol) {
        hook.cell.styles.fontStyle = "bold";
        hook.cell.styles.textColor = SLATE_DARK;
      }

      // Hide raw text for badge-rendered columns (Pos top 3 & Grade)
      if (col === gradeCol && raw && raw !== "—") {
        hook.cell.styles.textColor = [255, 255, 255];
      }
      if (col === 0) {
        const rank = Number(raw);
        if (rank >= 1 && rank <= 3) {
          hook.cell.styles.textColor = [255, 255, 255];
        }
      }
    },
    didDrawCell: (hook: any) => {
      if (hook.section !== "body") return;
      const col = hook.column.index;
      const raw = String(hook.cell.raw ?? "");

      if (col === 0) {
        const rank = Number(raw);
        if (rank === 1) {
          drawCellPill(doc, hook.cell, "#1", [254, 249, 195], GOLD, [146, 64, 14], 7.5, 4);
        } else if (rank === 2) {
          drawCellPill(doc, hook.cell, "#2", [241, 245, 249], SILVER, [51, 65, 85], 7.5, 4);
        } else if (rank === 3) {
          drawCellPill(doc, hook.cell, "#3", [255, 237, 213], BRONZE, [154, 52, 18], 7.5, 4);
        }
      }

      if (col === gradeCol && raw && raw !== "—") {
        const pal = gradePalette(raw);
        drawCellPill(doc, hook.cell, raw, pal.bg, pal.border, pal.text, 8.5, 4);
      }
    },
  });

  y = ((doc as any).lastAutoTable?.finalY || y) + 6;

  // Bottom section: Subject Key | Grade Distribution | Signatures
  const halfSubjects = Math.ceil(subjectCount / 2);
  const blockHeight = Math.max(42, halfSubjects * 4.4 + 12);
  if (y + blockHeight > pageHeight - 19) {
    doc.addPage();
    y = 20;
  }

  const colW = (pageWidth - 28 - 12) / 3;
  const keyX = 14;
  const distX = 14 + colW + 6;
  const sigX = 14 + (colW + 6) * 2;

  // Column 1: Subject Key Card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(keyX, y - 3, colW, blockHeight, 2, 2, "FD");

  let keyY = drawSectionHeading(doc, "Subject Key (Mean / High / Low)", keyX + 3, y + 1.5, primary);
  const subColW = (colW - 8) / 2;

  data.subjects.forEach((s, i) => {
    const isRightHalf = i >= halfSubjects;
    const cx = keyX + 3 + (isRightHalf ? subColW + 2 : 0);
    const cy = keyY + (i % halfSubjects) * 4.1;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.4);
    doc.setTextColor(...primary);
    doc.text(s.code, cx, cy);

    const codeW = doc.getTextWidth(`${s.code} `);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...SLATE_BODY);
    const maxNameW = Math.max(12, subColW - codeW - 15);
    const shortName = fitSingleLine(doc, s.name, maxNameW);
    doc.text(shortName, cx + codeW, cy);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.2);
    doc.setTextColor(...SLATE_DARK);
    doc.text(`${s.classMean}/${s.highest}/${s.lowest}`, cx + subColW, cy, { align: "right" });
  });

  // Column 2: Grade Distribution Card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(distX, y - 3, colW, blockHeight, 2, 2, "FD");
  drawGradeDistribution(doc, data, distX + 3, y + 1.5, colW - 6, primary);

  // Column 3: Signatories
  drawSignatureBlock(doc, sigX, y - 2, colW - 2, "Class Teacher", data.classroom.classTeacher);
  drawSignatureBlock(
    doc,
    sigX,
    y + 20,
    colW - 2,
    "Principal / Head Teacher",
    data.school.principalName
  );

  addPageNumbersAndFooters(doc, data.footerText, data.school.name);
  return doc;
}

// ============================================================================
// 2. PORTRAIT RANKED MERIT LIST WITH PODIUM
// ============================================================================

export async function renderClassMeritList(
  data: ClassBroadsheetDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const primary = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primarySoft = mixRgb(primary, [255, 255, 255], 0.92);

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: `Official Merit List — ${data.classroom.name} — ${data.term.name} ${data.term.year}`,
    subtitle: subtitleFor(data),
    motto: data.school.motto,
  });

  y = drawKpiTiles(
    doc,
    y,
    [
      { label: "Students", value: String(data.summary.totalStudents) },
      { label: "Class Mean", value: `${data.summary.classMean}%` },
      { label: "Mean Grade", value: data.summary.meanGrade },
      { label: "Top Average", value: `${data.summary.highestAverage}%` },
    ],
    primary
  );

  if (data.students.length === 0) {
    drawEmptyState(doc, y, "No graded students found for this class / stream and term.");
    addPageNumbersAndFooters(doc, data.footerText, data.school.name);
    return doc;
  }

  // Tiered Podium — Top 3
  const top = data.students.slice(0, 3);
  if (top.length > 0) {
    y = drawSectionHeading(doc, "Top Performers Podium", 14, y + 1, primary);

    const podiumW = (pageWidth - 28 - 8) / 3;
    const tiers: {
      rankLabel: string;
      badgeText: string;
      cardBg: RGB;
      accent: RGB;
      badgeBg: RGB;
      yOffset: number;
      height: number;
    }[] = [
      {
        rankLabel: "1st Place",
        badgeText: "#1",
        cardBg: [255, 253, 245],
        accent: GOLD,
        badgeBg: [254, 249, 195],
        yOffset: 0,
        height: 22.5,
      },
      {
        rankLabel: "2nd Place",
        badgeText: "#2",
        cardBg: [248, 250, 252],
        accent: SILVER,
        badgeBg: [241, 245, 249],
        yOffset: 2.5,
        height: 20,
      },
      {
        rankLabel: "3rd Place",
        badgeText: "#3",
        cardBg: [255, 251, 247],
        accent: BRONZE,
        badgeBg: [255, 237, 213],
        yOffset: 3.5,
        height: 19,
      },
    ];

    top.forEach((s, i) => {
      const t = tiers[i] || tiers[2];
      const x = 14 + i * (podiumW + 4);
      const cardY = y + t.yOffset;
      const dev = Math.round((s.average - data.summary.classMean) * 10) / 10;
      const gPal = gradePalette(s.grade);

      // Card surface
      doc.setFillColor(...t.cardBg);
      doc.setDrawColor(...t.accent);
      doc.setLineWidth(i === 0 ? 0.6 : 0.35);
      doc.roundedRect(x, cardY, podiumW, t.height, 2, 2, "FD");

      // Top accent strip
      doc.setFillColor(...t.accent);
      doc.roundedRect(x, cardY, podiumW, 2.2, 1.2, 1.2, "F");

      // Rank medallion
      doc.setFillColor(...t.badgeBg);
      doc.setDrawColor(...t.accent);
      doc.setLineWidth(0.3);
      doc.circle(x + 7.5, cardY + t.height / 2 + 0.8, 4.2, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_DARK);
      doc.text(t.badgeText, x + 7.5, cardY + t.height / 2 + 1.9, { align: "center" });

      // Student Name
      const textX = x + 14;
      const maxTextW = podiumW - 16.5;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(...SLATE_DARK);
      doc.text(fitSingleLine(doc, s.name, maxTextW), textX, cardY + 6.8);

      // Admission & Deviation
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.6);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(
        `Adm: ${s.admissionNumber}  •  ${dev >= 0 ? `+${dev}` : dev} vs mean`,
        textX,
        cardY + 11.2
      );

      // Score & Grade Pill
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...primary);
      doc.text(`${s.average}%`, textX, cardY + 16.2);

      doc.setFillColor(...gPal.bg);
      doc.setDrawColor(...gPal.border);
      doc.setLineWidth(0.2);
      doc.roundedRect(x + podiumW - 13.5, cardY + 13.2, 10.5, 4.2, 1, 1, "FD");
      doc.setFontSize(6.8);
      doc.setTextColor(...gPal.text);
      doc.text(s.grade, x + podiumW - 8.25, cardY + 16.2, { align: "center" });
    });

    y += 28.5;
  }

  const body = data.students.map((s) => {
    const dev = Math.round((s.average - data.summary.classMean) * 10) / 10;
    const subjCount = Object.values(s.scores).filter((v) => typeof v === "number").length;
    return [
      s.rank ? String(s.rank) : "—",
      s.admissionNumber,
      s.name,
      String(subjCount),
      String(s.totalMarks),
      `${s.average}%`,
      s.grade,
      `${dev > 0 ? "+" : ""}${dev}`,
      remarkFor(s.average),
    ];
  });

  callAutoTable(doc, {
    startY: y,
    head: [["Pos", "Adm No.", "Student Name", "Subj.", "Total", "Mean", "Grade", "± Mean", "Remark"]],
    body,
    theme: "grid",
    margin: { left: 14, right: 14, top: 16, bottom: 18 },
    styles: {
      font: "helvetica",
      fontSize: 7.6,
      cellPadding: 1.75,
      halign: "center",
      valign: "middle",
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: SLATE_BODY,
    },
    headStyles: {
      fillColor: primary,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.8,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 11, fontStyle: "bold" },
      1: { cellWidth: 21 },
      2: { halign: "left", fontStyle: "bold", textColor: SLATE_DARK },
      3: { cellWidth: 11 },
      4: { cellWidth: 14 },
      5: { cellWidth: 15, fontStyle: "bold", textColor: SLATE_DARK },
      6: { cellWidth: 13 },
      7: { cellWidth: 15, fontStyle: "bold" },
      8: { cellWidth: 33, halign: "left" },
    },
    didParseCell: (hook: any) => {
      if (hook.section !== "body") return;
      const col = hook.column.index;
      const raw = String(hook.cell.raw ?? "");

      if (col === 6 && raw && raw !== "—") {
        hook.cell.styles.textColor = [255, 255, 255];
      }
      if (col === 7) {
        if (raw.startsWith("+")) {
          hook.cell.styles.textColor = [4, 120, 87];
        } else if (raw.startsWith("-")) {
          hook.cell.styles.textColor = [190, 18, 60];
        } else {
          hook.cell.styles.textColor = SLATE_MUTED;
        }
      }
      if (col === 0) {
        const rank = Number(raw);
        if (rank >= 1 && rank <= 3) {
          hook.cell.styles.textColor = [255, 255, 255];
        }
      }
    },
    didDrawCell: (hook: any) => {
      if (hook.section !== "body") return;
      const col = hook.column.index;
      const raw = String(hook.cell.raw ?? "");

      if (col === 0) {
        const rank = Number(raw);
        if (rank === 1) {
          drawCellPill(doc, hook.cell, "#1", [254, 249, 195], GOLD, [146, 64, 14], 8, 4.2);
        } else if (rank === 2) {
          drawCellPill(doc, hook.cell, "#2", [241, 245, 249], SILVER, [51, 65, 85], 8, 4.2);
        } else if (rank === 3) {
          drawCellPill(doc, hook.cell, "#3", [255, 237, 213], BRONZE, [154, 52, 18], 8, 4.2);
        }
      }

      if (col === 6 && raw && raw !== "—") {
        const pal = gradePalette(raw);
        drawCellPill(doc, hook.cell, raw, pal.bg, pal.border, pal.text, 9.5, 4.2);
      }
    },
  });

  y = ((doc as any).lastAutoTable?.finalY || y) + 7;
  const rowsCount = Math.max(4, data.summary.gradeDistribution.filter((g) => g.count > 0).length || 5);
  const summaryBlockH = Math.max(46, rowsCount * 5.6 + 12);

  if (y + summaryBlockH > pageHeight - 19) {
    doc.addPage();
    y = 20;
  }

  const halfW = (pageWidth - 28 - 8) / 2;
  const leftX = 14;
  const rightX = 14 + halfW + 8;

  // Left card: Grade Distribution
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(leftX, y - 3, halfW, summaryBlockH, 2, 2, "FD");
  drawGradeDistribution(doc, data, leftX + 3.5, y + 1.5, halfW - 7, primary);

  // Right card: Endorsements & Signatures
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(rightX, y - 3, halfW, summaryBlockH, 2, 2, "FD");
  drawSectionHeading(doc, "Official Endorsements", rightX + 3.5, y + 1.5, primary);

  drawSignatureBlock(
    doc,
    rightX + 4,
    y + 4,
    halfW - 8,
    "Class Teacher",
    data.classroom.classTeacher
  );
  drawSignatureBlock(
    doc,
    rightX + 4,
    y + 25,
    halfW - 8,
    "Principal / Head Teacher",
    data.school.principalName
  );

  // Subtle summary note inside endorsement card if space allows
  if (summaryBlockH >= 48) {
    doc.setFillColor(...primarySoft);
    doc.roundedRect(rightX + 4, y + summaryBlockH - 9.5, halfW - 8, 5.2, 1.2, 1.2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.3);
    doc.setTextColor(...primary);
    doc.text(
      `Class Mean: ${data.summary.classMean}% (${data.summary.meanGrade})  •  Spread: ${data.summary.lowestAverage}% – ${data.summary.highestAverage}%`,
      rightX + halfW / 2,
      y + summaryBlockH - 6.1,
      { align: "center" }
    );
  }

  addPageNumbersAndFooters(doc, data.footerText, data.school.name);
  return doc;
}