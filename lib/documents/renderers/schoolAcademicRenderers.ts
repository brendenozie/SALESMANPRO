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

function ensurePageSpace(doc: jsPDF, currentY: number, neededHeight: number, margin = 14): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - 20) {
    doc.addPage();
    return margin + 4;
  }
  return currentY;
}

function drawFooter(doc: jsPDF, schoolName: string, docNumber: string, footerText?: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      footerText || `${schoolName}  •  Ref: ${docNumber}`,
      margin,
      pageHeight - 8.5,
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, {
      align: "right",
    });
  }
}

/**
 * 1. OFFICIAL LESSON PLAN RENDERER
 */
export async function renderSchoolLessonPlan(
  data: AcademicPedagogicalDocumentData,
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const primary = hexToRgb(data.school.primaryColor || "#1E3A8A");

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
    primary,
  );

  // Topic Box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentWidth, 12, 1.5, 1.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...primary);
  doc.text(`LESSON TOPIC: ${(data.topic || data.title).toUpperCase()}`, margin + 4, y + 7.5);
  y += 16;

  // Learning Objectives
  if (data.objectives && data.objectives.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...primary);
    doc.text("SPECIFIC LEARNING OUTCOMES / OBJECTIVES", margin, y);
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    for (const obj of data.objectives) {
      const lines = doc.splitTextToSize(`•  ${obj}`, contentWidth - 4);
      y = ensurePageSpace(doc, y, lines.length * 4.5 + 2);
      doc.text(lines, margin + 2, y);
      y += lines.length * 4.2 + 1.5;
    }
    y += 3;
  }

  // Introduction
  if (data.introduction) {
    y = ensurePageSpace(doc, y, 18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...primary);
    doc.text("INTRODUCTION & STARTER ENGAGEMENT", margin, y);
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    const introLines = doc.splitTextToSize(data.introduction, contentWidth);
    doc.text(introLines, margin, y);
    y += introLines.length * 4.2 + 4;
  }

  // Lesson Development Steps
  if (data.mainContent && data.mainContent.length > 0) {
    y = ensurePageSpace(doc, y, 24);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...primary);
    doc.text("LESSON DEVELOPMENT & INSTRUCTIONAL PHASES", margin, y);
    y += 4;

    for (const step of data.mainContent) {
      const descLines = doc.splitTextToSize(step.content || "", contentWidth - 8);
      const tLines = step.teacherActivity
        ? doc.splitTextToSize(`Teacher: ${step.teacherActivity}`, contentWidth - 8)
        : [];
      const sLines = step.studentActivity
        ? doc.splitTextToSize(`Learners: ${step.studentActivity}`, contentWidth - 8)
        : [];
      const boxHeight = 8 + (descLines.length + tLines.length + sLines.length) * 4 + 4;

      y = ensurePageSpace(doc, y, boxHeight + 3);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, y, contentWidth, boxHeight, 1.5, 1.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(...primary);
      doc.text(
        `${step.section}${step.duration ? ` (${step.duration} mins)` : ""}`,
        margin + 3,
        y + 5.5,
      );

      let innerY = y + 10;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(descLines, margin + 4, innerY);
      innerY += descLines.length * 4;

      if (tLines.length > 0) {
        doc.setTextColor(71, 85, 105);
        doc.text(tLines, margin + 4, innerY);
        innerY += tLines.length * 4;
      }
      if (sLines.length > 0) {
        doc.setTextColor(71, 85, 105);
        doc.text(sLines, margin + 4, innerY);
      }

      y += boxHeight + 3;
    }
  }

  // Materials, Assessment & Homework
  const extraBlocks = [
    { label: "LEARNING RESOURCES & MATERIALS", text: (data.materials || []).join("  •  ") },
    { label: "FORMATIVE ASSESSMENT & CHECKS", text: data.assessment || "" },
    { label: "ASSIGNED HOMEWORK / EXTENSION", text: data.homework || "" },
    { label: "TEACHER REFLECTION & DIFFERENTIATION NOTES", text: data.teacherNotes || "" },
  ].filter((b) => b.text);

  for (const blk of extraBlocks) {
    const lines = doc.splitTextToSize(blk.text, contentWidth);
    y = ensurePageSpace(doc, y, lines.length * 4.5 + 10);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...primary);
    doc.text(blk.label, margin, y + 3);
    y += 7;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    doc.text(lines, margin, y);
    y += lines.length * 4.2 + 3;
  }

  // Sign-off row
  y = ensurePageSpace(doc, y, 22);
  y += 6;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, y + 8, margin + 65, y + 8);
  doc.line(pageWidth - margin - 65, y + 8, pageWidth - margin, y + 8);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text("SUBJECT TEACHER SIGNATURE & DATE", margin, y + 12.5);
  doc.text("HEAD OF DEPARTMENT / PRINCIPAL APPROVAL", pageWidth - margin - 65, y + 12.5);

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}

/**
 * 2. SCHEME OF WORK RENDERER (LANDSCAPE A4)
 */
export async function renderSchoolSchemeOfWork(
  data: AcademicPedagogicalDocumentData,
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const primary = hexToRgb(data.school.primaryColor || "#1E3A8A");

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: `TERMLY SCHEME OF WORK — ${(data.term || "CURRENT TERM").toUpperCase()}`,
    subtitle: `${data.subject || "Subject"}  •  ${data.gradeLevel || "Grade"}  •  Educator: ${data.educatorName || "Assigned Teacher"}`,
    motto: data.school.motto,
  });

  // Table Headers
  const cols = [
    { header: "WK", width: 12 },
    { header: "STRAND & SUB-STRAND", width: 48 },
    { header: "SPECIFIC LEARNING OUTCOMES", width: 65 },
    { header: "LEARNING EXPERIENCES", width: 58 },
    { header: "RESOURCES", width: 44 },
    { header: "ASSESSMENT & REMARKS", width: contentWidth - 227 },
  ];

  const drawTableHeader = (startY: number) => {
    doc.setFillColor(...primary);
    doc.rect(margin, startY, contentWidth, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    let x = margin + 2;
    for (const col of cols) {
      doc.text(col.header, x, startY + 5.2);
      x += col.width;
    }
    return startY + 8;
  };

  y = drawTableHeader(y);

  const weeks = data.weeks || [];
  for (let i = 0; i < weeks.length; i++) {
    const w = weeks[i];
    const col1 = [`Wk ${w.week}`];
    const col2 = doc.splitTextToSize(`${w.strand}\n• ${w.subStrand}`, cols[1].width - 4);
    const col3 = doc.splitTextToSize((w.specificLearningOutcomes || []).map((o) => `• ${o}`).join("\n"), cols[2].width - 4);
    const col4 = doc.splitTextToSize(w.learningExperiences || "", cols[3].width - 4);
    const col5 = doc.splitTextToSize(w.learningResources || "", cols[4].width - 4);
    const col6 = doc.splitTextToSize(`${w.assessmentMethods || ""}${w.remarks ? `\n[${w.remarks}]` : ""}`, cols[5].width - 4);

    const maxLines = Math.max(col1.length, col2.length, col3.length, col4.length, col5.length, col6.length);
    const rowHeight = Math.max(10, maxLines * 3.8 + 4);

    if (y + rowHeight > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      y = drawTableHeader(margin + 4);
    }

    if (i % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, rowHeight, "S");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);

    let x = margin + 2;
    const cells = [col1, col2, col3, col4, col5, col6];
    cells.forEach((cellLines, idx) => {
      if (idx === 0) doc.setFont("helvetica", "bold");
      else doc.setFont("helvetica", "normal");
      doc.text(cellLines, x, y + 4.5);
      x += cols[idx].width;
    });

    y += rowHeight;
  }

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}

/**
 * 3. EXAMINATION QUESTION PAPER, WORKSHEET & MARKING SCHEME RENDERER
 */
export async function renderSchoolExamOrWorksheet(
  data: AcademicPedagogicalDocumentData,
): Promise<jsPDF> {
  const isMarkingScheme = data.documentType === "MARKING_SCHEME";
  const isWorksheet = data.documentType === "WORKSHEET";
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const primary = hexToRgb(data.school.primaryColor || "#1E3A8A");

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

  y = drawKpiTiles(
    doc,
    y,
    [
      { label: "Subject", value: data.subject || "Subject" },
      { label: "Class / Grade", value: data.gradeLevel || "All Streams" },
      { label: "Time Allowed", value: `${data.durationMinutes || 60} Minutes` },
      { label: "Total Marks", value: `${data.totalMarks || 100} Marks` },
    ],
    primary,
  );

  // Student Candidate Box on Question Paper / Worksheet
  if (!isMarkingScheme) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentWidth, 14, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text("CANDIDATE NAME: ________________________________________", margin + 4, y + 6);
    doc.text("ADM NO: ___________________", margin + 115, y + 6);
    doc.text("STREAM / CLASS: ___________________________", margin + 4, y + 11.5);
    doc.text("DATE: _____________________", margin + 115, y + 11.5);
    y += 18;
  }

  // Instructions
  if (data.instructions && data.instructions.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...primary);
    doc.text("CANDIDATE INSTRUCTIONS:", margin, y);
    y += 4.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    for (const inst of data.instructions) {
      const lines = doc.splitTextToSize(`•  ${inst}`, contentWidth - 4);
      doc.text(lines, margin + 2, y);
      y += lines.length * 4;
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
      y = ensurePageSpace(doc, y, 12);
      doc.setFillColor(...primary);
      doc.rect(margin, y, contentWidth, 7, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(currentSection.toUpperCase(), margin + 3, y + 4.8);
      y += 11;
    }

    const qTextLines = doc.splitTextToSize(`${qNum}. ${q.questionText}`, contentWidth - 22);
    const estHeight = qTextLines.length * 4.5 + (q.options?.length || 0) * 4.5 + (isMarkingScheme ? 16 : 14);
    y = ensurePageSpace(doc, y, estHeight);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(qTextLines, margin, y);

    // Marks badge on right
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...primary);
    doc.text(`[${q.points} ${q.points === 1 ? "Mark" : "Marks"}]`, pageWidth - margin, y, {
      align: "right",
    });

    y += qTextLines.length * 4.5 + 1;

    // Options for MCQ
    if (q.options && q.options.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      for (const opt of q.options) {
        const optLines = doc.splitTextToSize(`    ${opt}`, contentWidth - 10);
        doc.text(optLines, margin + 3, y);
        y += optLines.length * 4.2;
      }
      y += 1.5;
    } else if (!isMarkingScheme) {
      // Dotted writing lines for short answer / essay
      const lineCount = q.questionType === "ESSAY" ? 5 : 2;
      doc.setDrawColor(203, 213, 225);
      for (let l = 0; l < lineCount; l++) {
        y = ensurePageSpace(doc, y, 7);
        doc.line(margin + 4, y + 4, pageWidth - margin, y + 4);
        y += 6.5;
      }
      y += 2;
    }

    // If Marking Scheme, show verified answer & rubric box
    if (isMarkingScheme) {
      const ansLines = doc.splitTextToSize(
        `Model Answer: ${q.correctAnswer || "See rubric"}`,
        contentWidth - 8,
      );
      const rubLines = doc.splitTextToSize(
        `Rubric / Explanation: ${q.markingRubric || q.explanation || `Award up to ${q.points} marks for accurate working.`}`,
        contentWidth - 8,
      );
      const boxH = (ansLines.length + rubLines.length) * 4 + 6;
      y = ensurePageSpace(doc, y, boxH + 3);

      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(187, 247, 208);
      doc.roundedRect(margin + 2, y, contentWidth - 2, boxH, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(22, 101, 52);
      doc.text(ansLines, margin + 5, y + 4.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(21, 128, 61);
      doc.text(rubLines, margin + 5, y + 4.5 + ansLines.length * 4);
      y += boxH + 4;
    } else {
      y += 2;
    }
  }

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}

/**
 * 4. OFFICIAL SCHOOL LETTER / CIRCULAR / EXECUTIVE REPORT RENDERER
 */
export async function renderSchoolOfficialLetter(
  data: AcademicPedagogicalDocumentData,
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const primary = hexToRgb(data.school.primaryColor || "#1E3A8A");

  let y = await drawSchoolLetterhead(doc, data.school, {
    title: data.subtitle || "OFFICIAL SCHOOL COMMUNICATION & CIRCULAR",
    subtitle: `Ref: ${data.documentNumber}  •  Date: ${data.issueDate}`,
    motto: data.school.motto,
  });

  y += 2;
  if (data.recipientGroup) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(`TO: ${data.recipientGroup.toUpperCase()}`, margin, y);
    y += 6;
  }

  if (data.salutation) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(data.salutation, margin, y);
    y += 6;
  }

  // Subject Line
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...primary);
  const titleLines = doc.splitTextToSize(`RE: ${data.title.toUpperCase()}`, contentWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 5 + 3;

  // Body paragraphs
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  for (const para of data.bodyParagraphs || []) {
    const lines = doc.splitTextToSize(para, contentWidth);
    y = ensurePageSpace(doc, y, lines.length * 4.8 + 4);
    doc.text(lines, margin, y);
    y += lines.length * 4.6 + 3.5;
  }

  // Structured sections (for executive reports, meeting minutes, policies)
  for (const sec of data.sections || []) {
    y = ensurePageSpace(doc, y, 16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...primary);
    doc.text(sec.heading.toUpperCase(), margin, y);
    y += 4.5;

    if (sec.body) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      const bLines = doc.splitTextToSize(sec.body, contentWidth);
      y = ensurePageSpace(doc, y, bLines.length * 4.5);
      doc.text(bLines, margin, y);
      y += bLines.length * 4.4 + 2;
    }

    for (const bullet of sec.bullets || []) {
      const bulLines = doc.splitTextToSize(`•  ${bullet}`, contentWidth - 4);
      y = ensurePageSpace(doc, y, bulLines.length * 4.5);
      doc.text(bulLines, margin + 3, y);
      y += bulLines.length * 4.3 + 1;
    }
    y += 3;
  }

  // Sign-off
  y = ensurePageSpace(doc, y, 28);
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text("Yours faithfully,", margin, y);
  y += 12;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, y, margin + 60, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...primary);
  doc.text(data.signatoryName || data.school.principalName || "School Principal", margin, y + 5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(data.signatoryTitle || `For: ${data.school.name}`, margin, y + 9.5);

  drawFooter(doc, data.school.name, data.documentNumber, data.footerText);
  return doc;
}

