/**
 * Student Report Card PDF Renderers
 * 1. Academic Excellence (Classic Crest) — student-report-classic
 *    - Oxford/Cambridge crest style, navy & gold, framed crest, subject breakdown, class rank, attendance summary, teacher/principal remarks with authorized signature.
 * 2. Modern Holistic / CBC Progress — student-report-modern
 *    - Clean institutional layout, learning areas, proficiency level + competency rubric, biodata strip, facilitator remarks, QR code, principal sign-off.
 * 3. Comprehensive Term Assessment & Honours — student-report-detailed
 *    - Double-border transcript frame, coursework/exam/aggregate/cohort average, grading key legend, scannable QR verification code, guardian acknowledgment cut-slip.
 */

import { jsPDF } from "jspdf";
import { StudentReportDocumentData } from "../types";
import {
  callAutoTable,
  addPageNumbersAndFooters,
  drawInfoCard,
  drawQrCode,
  drawSignatureBlock,
  hexToRgb,
  generateQrCodeDataUrl,
  resolveImageBase64,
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

function drawCrestFallback(
  doc: jsPDF,
  schoolName: string,
  x: number,
  y: number,
  size: number,
  bgColor: RGB,
  borderColor: RGB
) {
  doc.setFillColor(...bgColor);
  doc.setDrawColor(...borderColor);
  doc.setLineWidth(0.6);
  doc.roundedRect(x, y, size, size, 2.2, 2.2, "FD");

  const parts = (schoolName || "SC")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const monogram = (
    (parts[0]?.[0] || "S") + (parts[1]?.[0] || parts[0]?.[1] || "C")
  ).toUpperCase();

  doc.setFont("times", "bold");
  doc.setFontSize(Math.round(size * 0.54));
  doc.setTextColor(255, 255, 255);
  doc.text(monogram, x + size / 2, y + size / 2 + size * 0.18, {
    align: "center",
  });
}

// ============================================================================
// 1. ACADEMIC EXCELLENCE (CLASSIC CREST) SCHOOL REPORT
// ============================================================================

export async function renderStudentReportClassic(
  data: StudentReportDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const primaryColor: RGB = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primarySoft: RGB = mixRgb(primaryColor, [255, 255, 255], 0.94);
  const goldColor: RGB = [197, 160, 89];

  const qrUrl =
    data.verificationUrl ||
    `https://salesmanpro.com/verify/report-card/${data.student.admissionNumber}?term=${encodeURIComponent(data.term.name)}`;

  const [logoData, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.school.logoUrl),
    generateQrCodeDataUrl(qrUrl),
  ]);

  // Top Gold Ribbon
  doc.setFillColor(...goldColor);
  doc.rect(0, 0, pageWidth, 2.2, "F");

  // Crest / Logo
  const crestSize = 22;
  if (logoData) {
    try {
      doc.addImage(
        logoData.dataUrl,
        logoData.format,
        14,
        10,
        crestSize,
        crestSize,
        undefined,
        "FAST"
      );
      doc.setDrawColor(...goldColor);
      doc.setLineWidth(0.45);
      doc.roundedRect(14, 10, crestSize, crestSize, 2, 2, "S");
    } catch {
      drawCrestFallback(
        doc,
        data.school.name,
        14,
        10,
        crestSize,
        primaryColor,
        goldColor
      );
    }
  } else {
    drawCrestFallback(
      doc,
      data.school.name,
      14,
      10,
      crestSize,
      primaryColor,
      goldColor
    );
  }

  // School Header
  const headerTextX = 40;
  const headerMaxW = pageWidth - headerTextX - 14;

  doc.setFont("times", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(...primaryColor);
  doc.text(
    fitSingleLine(doc, data.school.name.toUpperCase(), headerMaxW),
    headerTextX,
    16
  );

  let curHeaderY = 20.8;
  if (data.school.motto) {
    doc.setFont("times", "italic");
    doc.setFontSize(8.4);
    doc.setTextColor(...goldColor);
    doc.text(
      fitSingleLine(doc, `"${data.school.motto}"`, headerMaxW),
      headerTextX,
      curHeaderY
    );
    curHeaderY += 4.3;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  const schoolContact = [
    data.school.address,
    data.school.contactPhone ? `Tel: ${data.school.contactPhone}` : "",
    data.school.contactEmail ? `Email: ${data.school.contactEmail}` : "",
    data.school.registrationNumber
      ? `Reg: ${data.school.registrationNumber}`
      : "",
  ]
    .filter(Boolean)
    .join("  •  ");
  doc.text(
    fitSingleLine(doc, schoolContact, headerMaxW),
    headerTextX,
    curHeaderY
  );

  // Subheader Banner (Navy with Gold Edge)
  const bannerY = Math.max(34, curHeaderY + 3.5);
  doc.setFillColor(...primaryColor);
  doc.roundedRect(14, bannerY, pageWidth - 28, 7.6, 1.2, 1.2, "F");
  doc.setFillColor(...goldColor);
  doc.rect(15, bannerY + 7.6, pageWidth - 30, 0.8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.3);
  doc.setTextColor(255, 255, 255);
  doc.text(
    fitSingleLine(
      doc,
      `OFFICIAL STUDENT ACADEMIC REPORT CARD — ${data.term.name.toUpperCase()} (${data.term.year})`,
      pageWidth - 36
    ),
    pageWidth / 2,
    bannerY + 5.1,
    { align: "center" }
  );

  // Student Profile & Academic Placement Cards
  const cardY = bannerY + 11;
  const studentCol1 = [
    `Student Name: ${data.student.name}`,
    `Admission Number: ${data.student.admissionNumber}`,
    data.student.currentClass ? `Class: ${data.student.currentClass}` : "",
    data.student.dob ? `Date of Birth: ${data.student.dob}` : "",
  ].filter(Boolean);

  const studentCol2 = [
    data.student.stream ? `Stream: ${data.student.stream}` : "",
    data.student.academicLevel
      ? `Academic Level: ${data.student.academicLevel}`
      : "",
    `Class Rank: ${data.summary.classRank
      ? `#${data.summary.classRank} of ${data.summary.totalStudents || "—"}`
      : "—"
    }`,
    `Term Attendance: ${data.summary.attendance.attendanceRate}% (${data.summary.attendance.presentDays}/${data.summary.attendance.totalDays} Days)`,
  ].filter(Boolean);

  const cardW = (pageWidth - 32) / 2;
  drawInfoCard(
    doc,
    14,
    cardY,
    cardW,
    25.5,
    "Student Identification",
    studentCol1,
    primaryColor
  );
  drawInfoCard(
    doc,
    14 + cardW + 4,
    cardY,
    cardW,
    25.5,
    "Academic Placement",
    studentCol2,
    goldColor
  );

  // Academic Results Table
  const tableRows = data.results.map((r) => [
    r.code || "—",
    r.subject,
    r.assignmentsScore !== undefined ? `${r.assignmentsScore}` : "—",
    r.examScore !== undefined ? `${r.examScore}` : "—",
    `${r.totalScore}%`,
    r.grade,
    r.classAverage !== undefined ? `${r.classAverage}%` : "—",
    r.teacherRemarks || r.description || "Satisfactory",
  ]);

  callAutoTable(doc, {
    startY: cardY + 29,
    head: [
      [
        "Code",
        "Subject / Learning Area",
        "CAT",
        "Exam",
        "Total",
        "Grade",
        "Avg",
        "Faculty Assessment",
      ],
    ],
    body: tableRows,
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.8,
      halign: "left",
    },
    columnStyles: {
      0: { cellWidth: 16, font: "courier", fontSize: 7.4 },
      1: { cellWidth: "auto", fontStyle: "bold" },
      2: { halign: "center", cellWidth: 14 },
      3: { halign: "center", cellWidth: 14 },
      4: { halign: "center", cellWidth: 14, fontStyle: "bold" },
      5: { halign: "center", cellWidth: 14, fontStyle: "bold" },
      6: { halign: "center", cellWidth: 14 },
      7: { cellWidth: 54, fontSize: 7.4 },
    },
    styles: { fontSize: 7.5, cellPadding: 2.1 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 145) + 4.5;

  // Academic Summary Card
  doc.setFillColor(...primarySoft);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, finalY, pageWidth - 28, 14.5, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.4);
  doc.setTextColor(15, 23, 42);

  const avgText = `Mean Score: ${data.summary.average}%   |   Mean Grade: ${data.summary.overallGrade}   |   Aggregate: ${data.summary.totalMarks}/${data.summary.maxPossibleMarks}`;
  doc.text(
    fitSingleLine(doc, avgText, pageWidth - 36),
    pageWidth / 2,
    finalY + 5.7,
    { align: "center" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  const attendText = `Days Present: ${data.summary.attendance.presentDays} Days   •   Absences: ${data.summary.attendance.absentDays} Days   •   Attendance Rate: ${data.summary.attendance.attendanceRate}%${data.summary.nextTermBegins
      ? `   •   Next Term Begins: ${data.summary.nextTermBegins}`
      : ""
    }`;
  doc.text(
    fitSingleLine(doc, attendText, pageWidth - 36),
    pageWidth / 2,
    finalY + 11,
    { align: "center" }
  );

  // Narrative Comments Area
  let commentY = finalY + 20;
  const commentMaxW = qrDataUrl ? pageWidth - 52 : pageWidth - 28;

  if (data.summary.classTeacherComment) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...primaryColor);
    doc.text("CLASS TEACHER'S OBSERVATIONS:", 14, commentY);

    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    const splitTeacher = doc.splitTextToSize(
      `"${data.summary.classTeacherComment}"`,
      commentMaxW
    );
    doc.text(splitTeacher, 14, commentY + 4.2);
    commentY += splitTeacher.length * 3.6 + 5.5;
  }

  if (data.summary.principalComment) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...primaryColor);
    doc.text("PRINCIPAL / HEADTEACHER'S ASSESSMENT:", 14, commentY);

    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    const splitPrin = doc.splitTextToSize(
      `"${data.summary.principalComment}"`,
      commentMaxW
    );
    doc.text(splitPrin, 14, commentY + 4.2);
  }

  if (qrDataUrl) {
    const qrY = Math.min(finalY + 17.5, pageHeight - 52);
    drawQrCode(doc, qrDataUrl, pageWidth - 36, qrY, 21);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text("Scan to Verify", pageWidth - 25.5, qrY + 23.5, { align: "center" });
  }

  drawSignatureBlock(
    doc,
    14,
    pageHeight - 24,
    pageWidth - 28,
    data.signatures.classTeacherSignature || "Class Teacher Signature",
    data.signatures.principalSignature || "Principal Signature & Stamp"
  );

  addPageNumbersAndFooters(doc, data.footerText, data.school.name);
  return doc;
}

// ============================================================================
// 2. MODERN HOLISTIC CBC / COMPETENCY PROGRESS REPORT CARD
// ============================================================================

export async function renderStudentReportModern(
  data: StudentReportDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const accentColor: RGB = hexToRgb(data.school.primaryColor || "#0F172A");
  const accentSoft: RGB = mixRgb(accentColor, [255, 255, 255], 0.93);

  const [logoData, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.school.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.com/verify/report-card/${data.student.admissionNumber}`
    ),
  ]);

  // Top Accent Rule
  doc.setFillColor(...accentColor);
  doc.rect(0, 0, pageWidth, 2, "F");

  if (logoData) {
    try {
      doc.addImage(
        logoData.dataUrl,
        logoData.format,
        14,
        10,
        20,
        20,
        undefined,
        "FAST"
      );
    } catch {
      drawCrestFallback(
        doc,
        data.school.name,
        14,
        10,
        20,
        [15, 23, 42],
        accentColor
      );
    }
  } else {
    drawCrestFallback(
      doc,
      data.school.name,
      14,
      10,
      20,
      [15, 23, 42],
      accentColor
    );
  }

  const titleX = 38;
  const titleMaxW = pageWidth - titleX - 14;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitSingleLine(doc, data.school.name.toUpperCase(), titleMaxW),
    titleX,
    16.5
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(
    fitSingleLine(
      doc,
      [
        data.school.address,
        `Tel: ${data.school.contactPhone || "—"}`,
        `Email: ${data.school.contactEmail || "—"}`,
      ]
        .filter(Boolean)
        .join("  •  "),
      titleMaxW
    ),
    titleX,
    21.8
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(...accentColor);
  doc.text(
    fitSingleLine(
      doc,
      "COMPETENCY-BASED ASSESSMENT (CBE) LEARNER PROGRESS REPORT",
      titleMaxW
    ),
    titleX,
    27
  );

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.55);
  doc.line(14, 32, pageWidth - 14, 32);

  // Learner Biodata Card (4-Column Grid)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, 35, pageWidth - 28, 16.5, 1.5, 1.5, "FD");

  const colW = (pageWidth - 28) / 4;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text("LEARNER NAME", 18, 40);
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(fitSingleLine(doc, data.student.name, colW - 6), 18, 46.2);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text("ADMISSION NO", 18 + colW, 40);
  doc.setFont("courier", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitSingleLine(doc, data.student.admissionNumber, colW - 6),
    18 + colW,
    46.2
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text("GRADE / CLASS", 18 + colW * 2, 40);
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitSingleLine(doc, data.student.currentClass || "Primary", colW - 6),
    18 + colW * 2,
    46.2
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text("ACADEMIC SESSION", 18 + colW * 3, 40);
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitSingleLine(
      doc,
      `${data.term.name} (${data.term.year})`,
      colW - 6
    ),
    18 + colW * 3,
    46.2
  );

  // Subject Table
  const tableRows = data.results.map((r, idx) => [
    (idx + 1).toString(),
    r.subject,
    `${r.totalScore}%`,
    r.grade,
    r.description || "Good",
    r.teacherRemarks || "Consistent progress demonstrated.",
  ]);

  callAutoTable(doc, {
    startY: 55,
    head: [
      [
        "#",
        "Learning Area / Subject",
        "Score",
        "Level",
        "Competency Rubric",
        "Facilitator Remarks",
      ],
    ],
    body: tableRows,
    headStyles: {
      fillColor: accentColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.8,
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 46, fontStyle: "bold" },
      2: { cellWidth: 16, halign: "center", fontStyle: "bold" },
      3: { cellWidth: 16, halign: "center", fontStyle: "bold" },
      4: { cellWidth: 32 },
      5: { cellWidth: "auto", fontSize: 7.4 },
    },
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    alternateRowStyles: { fillColor: accentSoft },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 145) + 4.5;

  // Comments & QR Code Box
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text("FACULTY OBSERVATIONS & VALUE ASSESSMENT", 14, finalY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  const narrative = [
    data.summary.classTeacherComment
      ? `Teacher: "${data.summary.classTeacherComment}"`
      : "",
    data.summary.principalComment
      ? `Principal: "${data.summary.principalComment}"`
      : "",
    data.summary.nextTermBegins
      ? `Next Academic Term Begins: ${data.summary.nextTermBegins}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const splitNarrative = doc.splitTextToSize(
    narrative,
    qrDataUrl ? pageWidth - 52 : pageWidth - 28
  );
  doc.text(splitNarrative, 14, finalY + 4.5);

  if (qrDataUrl) {
    const qrY = Math.min(finalY - 1, pageHeight - 52);
    drawQrCode(doc, qrDataUrl, pageWidth - 36, qrY, 21);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text("Scan to Authenticate", pageWidth - 25.5, qrY + 23.5, {
      align: "center",
    });
  }

  drawSignatureBlock(
    doc,
    14,
    pageHeight - 24,
    pageWidth - 28,
    "Class Teacher Endorsement",
    "Head of Institution Stamp & Seal"
  );

  addPageNumbersAndFooters(doc, data.footerText, data.school.name);
  return doc;
}

// ============================================================================
// 3. COMPREHENSIVE TERM ASSESSMENT & HONOURS TRANSCRIPT
// ============================================================================

export async function renderStudentReportDetailed(
  data: StudentReportDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const tealColor: RGB = hexToRgb(data.school.primaryColor || "#0F766E");
  const tealSoft: RGB = mixRgb(tealColor, [255, 255, 255], 0.93);

  // Formal Outer Double Border
  doc.setDrawColor(...tealColor);
  doc.setLineWidth(0.6);
  doc.rect(8, 8, pageWidth - 16, pageHeight - 16);
  doc.setLineWidth(0.22);
  doc.rect(9.6, 9.6, pageWidth - 19.2, pageHeight - 19.2);

  const [logoData, qrDataUrl] = await Promise.all([
    resolveImageBase64(data.school.logoUrl),
    generateQrCodeDataUrl(
      `https://salesmanpro.com/verify/transcript/${data.student.admissionNumber}`
    ),
  ]);

  if (logoData) {
    try {
      doc.addImage(
        logoData.dataUrl,
        logoData.format,
        14,
        12,
        18,
        18,
        undefined,
        "FAST"
      );
    } catch {
      drawCrestFallback(
        doc,
        data.school.name,
        14,
        12,
        18,
        tealColor,
        [203, 213, 225]
      );
    }
  }

  const titleX = logoData ? 36 : 14;
  const titleMaxW = pageWidth - titleX - 14;

  doc.setFont("times", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(...tealColor);
  doc.text(
    fitSingleLine(doc, data.school.name.toUpperCase(), titleMaxW),
    titleX,
    18
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(80, 80, 80);
  doc.text(
    fitSingleLine(
      doc,
      `Official Comprehensive Academic Transcript • Reg: ${data.school.registrationNumber || "Ministry Approved"} • ${data.term.name} (${data.term.year})`,
      titleMaxW
    ),
    titleX,
    23
  );

  // Student Strip
  doc.setFillColor(...tealSoft);
  doc.roundedRect(14, 28, pageWidth - 28, 10.5, 1.2, 1.2, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...tealColor);
  doc.text(
    fitSingleLine(doc, `CANDIDATE: ${data.student.name}`, 65),
    18,
    34.5
  );
  doc.text(
    fitSingleLine(doc, `ADM: ${data.student.admissionNumber}`, 46),
    85,
    34.5
  );
  doc.text(
    fitSingleLine(doc, `CLASS: ${data.student.currentClass || "—"}`, 42),
    133,
    34.5
  );
  doc.text(
    `MEAN: ${data.summary.average}% (${data.summary.overallGrade})`,
    pageWidth - 18,
    34.5,
    { align: "right" }
  );

  // Subject Table
  const tableRows = data.results.map((r) => [
    r.code || "—",
    r.subject,
    r.assignmentsScore !== undefined ? `${r.assignmentsScore}` : "—",
    r.examScore !== undefined ? `${r.examScore}` : "—",
    `${r.totalScore}%`,
    r.grade,
    r.classAverage !== undefined ? `${r.classAverage}%` : "—",
    r.teacherRemarks || r.description || "Good",
  ]);

  callAutoTable(doc, {
    startY: 41.5,
    head: [
      [
        "Code",
        "Subject Curriculum",
        "Coursework",
        "Final Exam",
        "Aggregate",
        "Grade",
        "Cohort Avg",
        "Faculty Remarks",
      ],
    ],
    body: tableRows,
    headStyles: {
      fillColor: tealColor,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.4,
    },
    columnStyles: {
      0: { cellWidth: 16, font: "courier", fontSize: 7 },
      1: { cellWidth: "auto", fontStyle: "bold" },
      2: { halign: "center", cellWidth: 16 },
      3: { halign: "center", cellWidth: 16 },
      4: { halign: "center", cellWidth: 16, fontStyle: "bold" },
      5: { halign: "center", cellWidth: 14, fontStyle: "bold" },
      6: { halign: "center", cellWidth: 16 },
      7: { cellWidth: 50, fontSize: 7 },
    },
    styles: { fontSize: 7.4, cellPadding: 2.1 },
    alternateRowStyles: { fillColor: [248, 250, 250] },
    margin: { left: 14, right: 14 },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 145) + 4;

  // Grading Key Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, finalY, pageWidth - 28, 9, 1.2, 1.2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    fitSingleLine(
      doc,
      "GRADING KEY:  A+ (90-100% Exceptional)  •  A (80-89% Excellent)  •  B+ (75-79% Very Good)  •  B (65-74% Good)  •  C (50-64% Satisfactory)  •  D (40-49% Pass)  •  E/F (<40% Needs Support)",
      pageWidth - 34
    ),
    pageWidth / 2,
    finalY + 5.6,
    { align: "center" }
  );

  // Verification QR Code
  if (qrDataUrl) {
    drawQrCode(doc, qrDataUrl, 14, finalY + 11, 18);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Official electronic institutional assessment record.",
      35,
      finalY + 18
    );
    doc.text(
      "Tamper-evident verification via SalesmanPro Education Network.",
      35,
      finalY + 22.5
    );
  }

  // Parent / Guardian Acknowledgment Perforated Slip at Bottom
  const slipY = pageHeight - 34;
  doc.setDrawColor(180, 180, 180);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(14, slipY - 3, pageWidth - 14, slipY - 3);
  doc.setLineDashPattern([], 0);

  doc.setFont("helvetica", "italic");
  doc.setFontSize(6);
  doc.setTextColor(140, 140, 140);
  doc.text(
    "✂ Tear or detach here — Return signed parent/guardian slip to school administration",
    14,
    slipY - 0.5
  );

  doc.setDrawColor(203, 213, 225);
  doc.line(14, slipY + 16, 65, slipY + 16);
  doc.line(75, slipY + 16, 125, slipY + 16);
  doc.line(135, slipY + 16, pageWidth - 14, slipY + 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text("Class Teacher Sign & Date", 14, slipY + 20);
  doc.text("Principal / Head of Institution", 75, slipY + 20);
  doc.text("Parent / Guardian Acknowledgment", 135, slipY + 20);

  addPageNumbersAndFooters(doc, data.footerText, data.school.name);
  return doc;
}