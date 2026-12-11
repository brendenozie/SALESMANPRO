/**
 * lib/documents/renderers/schoolAcademicRenderers.ts
 *
 * Official Branded A4 PDF Renderers for School Academic & Administrative Documents:
 * 1. LESSON_PLAN — Official Lesson Plan with timing table, objectives, activities & homework
 * 2. SCHEME_OF_WORK — Termly Scheme of Work week-by-week matrix (Landscape A4)
 * 3. EXAM_PAPER — Official Examination Question Paper with candidate box, sections & mark allocations
 * 4. MARKING_SCHEME — Confidential Teacher Marking Scheme & Rubric
 * 5. WORKSHEET — Student Practice Worksheet & Revision Guide
 * 6. OFFICIAL_LETTER — Parent Circulars, Meeting Agendas, Admission Letters & Executive School Reports
 */

import { jsPDF } from "jspdf";
import { AcademicPedagogicalDocumentData } from "../types";
import { hexToRgb } from "../pdfUtils";
import { drawSchoolLetterhead, drawKpiTiles } from "./schoolLetterhead";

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

function ensurePageSpace(doc: jsPDF, currentY: number, neededHeight: number, margin = 14): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 18) {
    doc.addPage();
    return margin + 3;
  }
  return currentY;
}

function drawSectionHeading(doc: jsPDF, title: string, x: number, y: number, primary: RGB): number {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(...primary);
  doc.text(title.toUpperCase(), x, y);

  const textW = Math.min(doc.getTextWidth(title.toUpperCase()), 75);
  doc.setDrawColor(...primary);
  doc.setLineWidth(0.5);
  doc.line(x, y + 1.5, x + textW, y + 1.5);
  return y + 6;
}

function drawFooter(doc: jsPDF, schoolName: string, docNumber: string, footerText?: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(
      fitSingleLine(
        doc,
        footerText || `${schoolName}  •  Document Ref: ${docNumber}`,
        pageWidth - margin * 2 - 28
      ),
      margin,
      pageHeight - 8.5
    );

    doc.setFont("helvetica", "bold");
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, {
      align: "right",
    });
  }
}

// ============================================================================
// 1. OFFICIAL LESSON PLAN RENDERER
// ============================================================================

export async function renderSchoolLessonPlan(
  data: AcademicPedagogicalDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const primary: RGB = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primarySoft: RGB = mixRgb(primary, [255, 255, 255], 0.93);

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: "OFFICIAL LESSON PLAN & PEDAGOGICAL RECORD",
    subtitle: `${data.subject || "Academic Subject"}  •  ${data.gradeLevel || "Class"}  •  ${data.issueDate}`,
    motto: data.school.motto,
  });

  y = drawKpiTiles(
    doc,
    y,
    [
      { label: "Subject", value: data.subject || "General" },
      { label: "Class / Grade", value: data.gradeLevel || "Standard" },
      { label: "Duration", value: `${data.durationMinutes || 40} Mins` },
      { label: "Educator", value: data.educatorName || "Subject Teacher" },
    ],
    primary
  );

  // Topic Banner with Left Accent Stripe
  y = ensurePageSpace(doc, y, 16);
  doc.setFillColor(...primarySoft);
  doc.roundedRect(margin, y, contentWidth, 12.5, 1.5, 1.5, "F");
  doc.setFillColor(...primary);
  doc.rect(margin, y, 3, 12.5, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.2);
  doc.setTextColor(...primary);
  doc.text(
    fitSingleLine(
      doc,
      `LESSON TOPIC: ${(data.topic || data.title).toUpperCase()}`,
      contentWidth - 8
    ),
    margin + 6,
    y + 7.8
  );
  y += 16.5;

  // Learning Objectives
  if (data.objectives && data.objectives.length > 0) {
    y = ensurePageSpace(doc, y, 14);
    y = drawSectionHeading(doc, "Specific Learning Outcomes / Objectives", margin, y, primary);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    for (let i = 0; i < data.objectives.length; i++) {
      const obj = data.objectives[i];
      const lines = doc.splitTextToSize(obj, contentWidth - 11);
      y = ensurePageSpace(doc, y, lines.length * 4.4 + 2.5);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(...primary);
      doc.text(`${i + 1}.`, margin + 1.5, y);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(30, 41, 59);
      doc.text(lines, margin + 7.5, y);
      y += lines.length * 4.3 + 2;
    }
    y += 2.5;
  }

  // Introduction
  if (data.introduction) {
    const introLines = doc.splitTextToSize(data.introduction, contentWidth - 8);
    const introBoxH = introLines.length * 4.3 + 7;
    y = ensurePageSpace(doc, y, introBoxH + 10);
    y = drawSectionHeading(doc, "Introduction & Starter Engagement", margin, y, primary);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y - 1, contentWidth, introBoxH, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.4);
    doc.setTextColor(30, 41, 59);
    doc.text(introLines, margin + 4, y + 4);
    y += introBoxH + 4.5;
  }

  // Lesson Development Steps
  if (data.mainContent && data.mainContent.length > 0) {
    y = ensurePageSpace(doc, y, 22);
    y = drawSectionHeading(
      doc,
      "Lesson Development & Instructional Phases",
      margin,
      y,
      primary
    );

    for (const step of data.mainContent) {
      const descLines = doc.splitTextToSize(step.content || "", contentWidth - 10);
      const tLines = step.teacherActivity
        ? doc.splitTextToSize(`Teacher Role: ${step.teacherActivity}`, contentWidth - 10)
        : [];
      const sLines = step.studentActivity
        ? doc.splitTextToSize(`Learner Activity: ${step.studentActivity}`, contentWidth - 10)
        : [];

      const totalTextLines = descLines.length + tLines.length + sLines.length;
      const boxHeight = Math.max(14, 9 + totalTextLines * 4.1 + 3);

      y = ensurePageSpace(doc, y, boxHeight + 3.5);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.roundedRect(margin, y, contentWidth, boxHeight, 1.5, 1.5, "FD");

      // Header bar inside phase card
      doc.setFillColor(...primarySoft);
      doc.roundedRect(margin + 0.4, y + 0.4, contentWidth - 0.8, 6.5, 1.2, 1.2, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.3);
      doc.setTextColor(...primary);
      doc.text(
        fitSingleLine(doc, step.section, contentWidth - 36),
        margin + 3.5,
        y + 4.8
      );

      if (step.duration) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.6);
        doc.text(`${step.duration} mins`, pageWidth - margin - 3.5, y + 4.8, {
          align: "right",
        });
      }

      let innerY = y + 10.5;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(descLines, margin + 4, innerY);
      innerY += descLines.length * 4.1;

      if (tLines.length > 0) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(51, 65, 85);
        doc.text(tLines, margin + 4, innerY);
        innerY += tLines.length * 4.1;
      }
      if (sLines.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setTextColor(71, 85, 105);
        doc.text(sLines, margin + 4, innerY);
      }

      y += boxHeight + 3.5;
    }
  }

  // Materials, Assessment & Homework
  const extraBlocks = [
    {
      label: "Learning Resources & Materials",
      text: (data.materials || []).join("  •  "),
    },
    { label: "Formative Assessment & Checks", text: data.assessment || "" },
    { label: "Assigned Homework / Extension", text: data.homework || "" },
    {
      label: "Teacher Reflection & Differentiation Notes",
      text: data.teacherNotes || "",
    },
  ].filter((b) => b.text);

  for (const blk of extraBlocks) {
    const lines = doc.splitTextToSize(blk.text, contentWidth - 6);
    y = ensurePageSpace(doc, y, lines.length * 4.3 + 11);
    y = drawSectionHeading(doc, blk.label, margin, y, primary);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    doc.text(lines, margin + 2, y);
    y += lines.length * 4.2 + 4;
  }

  // Sign-off Row
  y = ensurePageSpace(doc, y, 24);
  y += 6;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(margin, y + 8, margin + 72, y + 8);
  doc.line(pageWidth - margin - 72, y + 8, pageWidth - margin, y + 8);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text("SUBJECT TEACHER SIGNATURE & DATE", margin, y + 12.5);
  doc.text("HEAD OF DEPARTMENT / PRINCIPAL APPROVAL", pageWidth - margin - 72, y + 12.5);

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}

// ============================================================================
// 2. SCHEME OF WORK RENDERER (LANDSCAPE A4)
// ============================================================================

export async function renderSchoolSchemeOfWork(
  data: AcademicPedagogicalDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const primary: RGB = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primarySoft: RGB = mixRgb(primary, [255, 255, 255], 0.93);

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: `TERMLY SCHEME OF WORK — ${(data.term || "CURRENT TERM").toUpperCase()}`,
    subtitle: `${data.subject || "Subject"}  •  ${data.gradeLevel || "Grade"}  •  Educator: ${data.educatorName || "Assigned Teacher"}`,
    motto: data.school.motto,
  });

  // Scheme Summary Strip
  const weeks = data.weeks || [];
  doc.setFillColor(...primarySoft);
  doc.roundedRect(margin, y, contentWidth, 8.5, 1.2, 1.2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(...primary);
  doc.text(
    fitSingleLine(
      doc,
      `TERM: ${data.term || "Term 1"}   |   SUBJECT: ${data.subject || "General"}   |   GRADE / CLASS: ${data.gradeLevel || "All"}   |   PLANNED WEEKS: ${weeks.length}`,
      contentWidth - 8
    ),
    margin + 4,
    y + 5.5
  );
  y += 11.5;

  const cols = [
    { header: "WK", width: 13 },
    { header: "STRAND & SUB-STRAND", width: 49 },
    { header: "SPECIFIC LEARNING OUTCOMES", width: 66 },
    { header: "LEARNING EXPERIENCES", width: 58 },
    { header: "RESOURCES", width: 44 },
    { header: "ASSESSMENT & REMARKS", width: contentWidth - 229 },
  ];

  const drawTableHeader = (startY: number) => {
    doc.setFillColor(...primary);
    doc.rect(margin, startY, contentWidth, 8.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.4);
    doc.setTextColor(255, 255, 255);
    let x = margin + 2;
    for (const col of cols) {
      doc.text(fitSingleLine(doc, col.header, col.width - 3), x, startY + 5.4);
      x += col.width;
    }
    return startY + 8.5;
  };

  y = drawTableHeader(y);

  for (let i = 0; i < weeks.length; i++) {
    const w = weeks[i];
    const col1 = [`Wk ${w.week}`];
    const col2 = doc.splitTextToSize(
      `${w.strand}${w.subStrand ? `\n• ${w.subStrand}` : ""}`,
      cols[1].width - 4
    );
    const col3 = doc.splitTextToSize(
      (w.specificLearningOutcomes || []).map((o) => `• ${o}`).join("\n"),
      cols[2].width - 4
    );
    const col4 = doc.splitTextToSize(w.learningExperiences || "", cols[3].width - 4);
    const col5 = doc.splitTextToSize(w.learningResources || "", cols[4].width - 4);
    const col6 = doc.splitTextToSize(
      `${w.assessmentMethods || ""}${w.remarks ? `\n[${w.remarks}]` : ""}`,
      cols[5].width - 4
    );

    const maxLines = Math.max(
      col1.length,
      col2.length,
      col3.length,
      col4.length,
      col5.length,
      col6.length
    );
    const rowHeight = Math.max(10.5, maxLines * 3.8 + 4.5);

    if (y + rowHeight > pageHeight - 18) {
      doc.addPage();
      y = drawTableHeader(margin + 3);
    }

    if (i % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentWidth, rowHeight, "S");

    doc.setFontSize(7.4);
    doc.setTextColor(30, 41, 59);

    let x = margin + 2;
    const cells = [col1, col2, col3, col4, col5, col6];
    cells.forEach((cellLines, idx) => {
      if (idx === 0) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...primary);
      } else {
        doc.setFont("helvetica", "normal");
        doc.setTextColor(30, 41, 59);
      }
      doc.text(cellLines, x, y + 4.5);
      x += cols[idx].width;
    });

    y += rowHeight;
  }

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}

// ============================================================================
// 3. EXAMINATION QUESTION PAPER, WORKSHEET & MARKING SCHEME RENDERER
// ============================================================================

export async function renderSchoolExamOrWorksheet(
  data: AcademicPedagogicalDocumentData
): Promise<jsPDF> {
  const isMarkingScheme = data.documentType === "MARKING_SCHEME";
  const isWorksheet = data.documentType === "WORKSHEET";
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const primary: RGB = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primarySoft: RGB = mixRgb(primary, [255, 255, 255], 0.93);

  const headerTitle = isMarkingScheme
    ? "CONFIDENTIAL MARKING SCHEME & GRADING RUBRIC"
    : isWorksheet
      ? "STUDENT PRACTICE WORKSHEET & REVISION GUIDE"
      : "OFFICIAL EXAMINATION PAPER";

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: headerTitle,
    subtitle: `${data.title}  •  ${data.gradeLevel || ""}  •  ${data.subject || ""}`,
    motto: data.school.motto,
  });

  if (isMarkingScheme) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(252, 165, 165);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentWidth, 7.5, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(185, 28, 28);
    doc.text(
      "CONFIDENTIAL — FOR AUTHORIZED EXAMINERS & TEACHING STAFF ONLY",
      pageWidth / 2,
      y + 5,
      { align: "center" }
    );
    y += 10.5;
  }

  y = drawKpiTiles(
    doc,
    y,
    [
      { label: "Subject", value: data.subject || "Subject" },
      { label: "Class / Grade", value: data.gradeLevel || "All Streams" },
      { label: "Time Allowed", value: `${data.durationMinutes || 60} Minutes` },
      { label: "Total Marks", value: `${data.totalMarks || 100} Marks` },
    ],
    primary
  );

  // Student Candidate Box on Question Paper / Worksheet
  if (!isMarkingScheme) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin, y, contentWidth, 15.5, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    doc.text("CANDIDATE NAME: ________________________________________", margin + 4, y + 6.2);
    doc.text("ADM NO: ___________________", margin + 115, y + 6.2);
    doc.text("STREAM / CLASS: ___________________________", margin + 4, y + 12.2);
    doc.text("DATE: _____________________", margin + 115, y + 12.2);
    y += 19.5;
  }

  // Instructions
  if (data.instructions && data.instructions.length > 0) {
    y = ensurePageSpace(doc, y, 14);
    y = drawSectionHeading(doc, "Candidate Instructions", margin, y, primary);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    for (const inst of data.instructions) {
      const lines = doc.splitTextToSize(`•  ${inst}`, contentWidth - 4);
      y = ensurePageSpace(doc, y, lines.length * 4.1 + 1.5);
      doc.text(lines, margin + 2, y);
      y += lines.length * 4.1 + 1;
    }
    y += 3;
  }

  // Questions
  const questions = data.questions || [];
  let currentSection = "";

  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    const qNum = q.questionNumber || idx + 1;

    if (q.section && q.section !== currentSection) {
      currentSection = q.section;
      y = ensurePageSpace(doc, y, 13);
      doc.setFillColor(...primary);
      doc.roundedRect(margin, y, contentWidth, 7.5, 1.2, 1.2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(255, 255, 255);
      doc.text(currentSection.toUpperCase(), margin + 3.5, y + 5);
      y += 11.5;
    }

    const markLabel = `[${q.points} ${q.points === 1 ? "Mark" : "Marks"}]`;
    const markWidth = doc.getTextWidth(markLabel) + 6;
    const qTextLines = doc.splitTextToSize(
      `${qNum}. ${q.questionText}`,
      contentWidth - markWidth
    );

    const estHeight =
      qTextLines.length * 4.4 + (q.options?.length || 0) * 4.4 + (isMarkingScheme ? 18 : 15);
    y = ensurePageSpace(doc, y, estHeight);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(qTextLines, margin, y);

    // Mark Pill on Right
    doc.setFillColor(...primarySoft);
    doc.roundedRect(pageWidth - margin - markWidth, y - 3.2, markWidth, 5.2, 1, 1, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.6);
    doc.setTextColor(...primary);
    doc.text(markLabel, pageWidth - margin - 2, y + 0.6, { align: "right" });

    y += qTextLines.length * 4.4 + 1.5;

    if (q.options && q.options.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.3);
      doc.setTextColor(51, 65, 85);
      for (const opt of q.options) {
        const optLines = doc.splitTextToSize(opt, contentWidth - 12);
        y = ensurePageSpace(doc, y, optLines.length * 4.2 + 1);
        doc.text(optLines, margin + 5, y);
        y += optLines.length * 4.2 + 0.8;
      }
      y += 1.5;
    } else if (!isMarkingScheme) {
      const lineCount = q.questionType === "ESSAY" ? 5 : 2;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      for (let l = 0; l < lineCount; l++) {
        y = ensurePageSpace(doc, y, 7);
        doc.line(margin + 4, y + 4, pageWidth - margin, y + 4);
        y += 6.5;
      }
      y += 2;
    }

    if (isMarkingScheme) {
      const ansLines = doc.splitTextToSize(
        `Model Answer: ${q.correctAnswer || "See rubric"}`,
        contentWidth - 10
      );
      const rubLines = doc.splitTextToSize(
        `Rubric / Notes: ${q.markingRubric || q.explanation || `Award up to ${q.points} marks for accurate working.`}`,
        contentWidth - 10
      );
      const boxH = (ansLines.length + rubLines.length) * 4 + 6.5;
      y = ensurePageSpace(doc, y, boxH + 3.5);

      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(134, 239, 172);
      doc.setLineWidth(0.35);
      doc.roundedRect(margin + 2, y, contentWidth - 2, boxH, 1.5, 1.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.9);
      doc.setTextColor(22, 101, 52);
      doc.text(ansLines, margin + 5, y + 4.5);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(21, 128, 61);
      doc.text(rubLines, margin + 5, y + 4.5 + ansLines.length * 4);
      y += boxH + 4;
    } else {
      y += 2.5;
    }
  }

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}

// ============================================================================
// 4. OFFICIAL SCHOOL LETTER / CIRCULAR / EXECUTIVE REPORT RENDERER
// ============================================================================

export async function renderSchoolOfficialLetter(
  data: AcademicPedagogicalDocumentData
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const primary: RGB = hexToRgb(data.school.primaryColor || "#1E3A8A");
  const primarySoft: RGB = mixRgb(primary, [255, 255, 255], 0.94);

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: data.subtitle || "OFFICIAL SCHOOL COMMUNICATION & CIRCULAR",
    subtitle: `Ref: ${data.documentNumber}  •  Date: ${data.issueDate}`,
    motto: data.school.motto,
  });

  y += 2;
  if (data.recipientGroup) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      fitSingleLine(doc, `TO: ${data.recipientGroup.toUpperCase()}`, contentWidth),
      margin,
      y
    );
    y += 6;
  }

  if (data.salutation) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.4);
    doc.setTextColor(15, 23, 42);
    doc.text(data.salutation, margin, y);
    y += 6.5;
  }

  // Subject Callout Banner
  const titleLines = doc.splitTextToSize(
    `RE: ${data.title.toUpperCase()}`,
    contentWidth - 8
  );
  const subjectBoxH = titleLines.length * 5 + 4;
  y = ensurePageSpace(doc, y, subjectBoxH + 4);

  doc.setFillColor(...primarySoft);
  doc.roundedRect(margin, y - 1, contentWidth, subjectBoxH, 1.5, 1.5, "F");
  doc.setFillColor(...primary);
  doc.rect(margin, y - 1, 2.8, subjectBoxH, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.8);
  doc.setTextColor(...primary);
  doc.text(titleLines, margin + 5.5, y + 3.5);
  y += subjectBoxH + 5;

  // Body Paragraphs
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.3);
  doc.setTextColor(30, 41, 59);
  for (const para of data.bodyParagraphs || []) {
    const lines = doc.splitTextToSize(para, contentWidth);
    y = ensurePageSpace(doc, y, lines.length * 4.7 + 4);
    doc.text(lines, margin, y);
    y += lines.length * 4.6 + 3.8;
  }

  // Structured Sections (for executive reports, meeting minutes, policies)
  for (const sec of data.sections || []) {
    y = ensurePageSpace(doc, y, 16);
    y = drawSectionHeading(doc, sec.heading, margin, y, primary);

    if (sec.body) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      const bLines = doc.splitTextToSize(sec.body, contentWidth);
      y = ensurePageSpace(doc, y, bLines.length * 4.5 + 2);
      doc.text(bLines, margin, y);
      y += bLines.length * 4.4 + 2.5;
    }

    for (const bullet of sec.bullets || []) {
      const bulLines = doc.splitTextToSize(bullet, contentWidth - 8);
      y = ensurePageSpace(doc, y, bulLines.length * 4.4 + 1.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...primary);
      doc.text("•", margin + 2, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(30, 41, 59);
      doc.text(bulLines, margin + 6.5, y);
      y += bulLines.length * 4.3 + 1.5;
    }
    y += 3;
  }

  // Sign-off Block
  y = ensurePageSpace(doc, y, 28);
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.4);
  doc.setTextColor(30, 41, 59);
  doc.text("Yours faithfully,", margin, y);
  y += 12;

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.line(margin, y, margin + 66, y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.4);
  doc.setTextColor(...primary);
  doc.text(
    data.signatoryName || data.school.principalName || "School Principal",
    margin,
    y + 5
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.4);
  doc.setTextColor(100, 116, 139);
  doc.text(data.signatoryTitle || `For: ${data.school.name}`, margin, y + 9.5);

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}