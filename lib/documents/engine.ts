/**
 * Unified Document Architecture — Central Generation Engine
 * Coordinates resolution of template settings, data mapping, template rendering, and audit logging.
 */

import prisma from "../../server/db/prismadb";
import { jsPDF } from "jspdf";
import {
  DocumentType,
  GenerateDocumentOptions,
  GeneratedDocumentResult,
  InvoiceDocumentData,
  QuotationDocumentData,
  PurchaseOrderDocumentData,
  ReceiptDocumentData,
  StudentReportDocumentData,
  ClassBroadsheetDocumentData,
  ClassTimetableDocumentData,
  StatementDocumentData,
  CertificateDocumentData,
  AcademicPedagogicalDocumentData,
} from "./types";
import {
  getDefaultTemplateId,
  SAMPLE_INVOICE_DATA,
  SAMPLE_QUOTATION_DATA,
  SAMPLE_PURCHASE_ORDER_DATA,
  SAMPLE_RECEIPT_DATA,
  SAMPLE_STUDENT_REPORT_DATA,
  SAMPLE_CLASS_BROADSHEET_DATA,
  SAMPLE_CLASS_TIMETABLE_DATA,
  SAMPLE_STATEMENT_DATA,
  SAMPLE_CERTIFICATE_DATA,
} from "./registry";
import {
  mapInvoiceToDocumentData,
  mapQuotationToDocumentData,
  mapPurchaseOrderToDocumentData,
  mapReceiptToDocumentData,
  mapStudentReportToDocumentData,
  mapStudentFeeRecordToInvoiceData,
  mapStudentFeePaymentToReceiptData,
  mapClassBroadsheetToDocumentData,
  mapClassTimetableToDocumentData,
  mapCustomerStatementToDocumentData,
  mapCertificateToDocumentData,
} from "./mappers";
import {
  renderInvoiceCorporate,
  renderInvoiceMinimal,
  renderInvoiceExecutive,
  renderInvoicePos,
  renderInvoiceCreative,
  renderInvoiceClassic,
  renderInvoiceModern,
} from "./renderers/invoiceRenderers";
import {
  renderQuotationCorporate,
  renderQuotationMinimal,
  renderQuotationExecutive,
  renderQuotationProposal,
  renderQuotationCreative,
  renderQuotationClassic,
  renderQuotationModern,
} from "./renderers/quotationRenderers";
import {
  renderPurchaseOrderStandard,
  renderPurchaseOrderIndustrial,
  renderPurchaseOrderExecutive,
} from "./renderers/purchaseOrderRenderers";
import {
  renderReceiptStandard,
  renderReceiptMinimal,
  renderReceiptExecutive,
  renderReceiptVoucher,
  renderReceiptThermal,
} from "./renderers/receiptRenderers";
import {
  renderStudentReportClassic,
  renderStudentReportModern,
  renderStudentReportDetailed,
} from "./renderers/studentReportRenderers";
import {
  renderSchoolFeeInvoiceAcademic,
  renderSchoolFeeInvoiceModern,
  renderSchoolFeeReceiptStandard,
  renderSchoolFeeReceiptThermal,
} from "./renderers/schoolFeeRenderers";
import {
  renderClassBroadsheetMatrix,
  renderClassMeritList,
} from "./renderers/gradeBroadsheetRenderers";
import {
  renderClassTimetableGrid,
  renderClassTimetableAgenda,
} from "./renderers/timetableRenderers";
import {
  renderStatementStandard,
  renderStatementModern,
} from "./renderers/statementRenderers";
import {
  renderCertificateClassic,
  renderCertificateModern,
} from "./renderers/certificateRenderers";
import {
  renderSchoolLessonPlan,
  renderSchoolSchemeOfWork,
  renderSchoolExamOrWorksheet,
  renderSchoolOfficialLetter,
} from "./renderers/schoolAcademicRenderers";

/**
 * Applies permitted source field overrides onto mapped document data prior to PDF rendering.
 */
function applySourceOverrides<T extends Record<string, any>>(data: T, overrides?: Record<string, any>): T {
  if (!overrides || Object.keys(overrides).length === 0) return data;
  const next: any = JSON.parse(JSON.stringify(data));

  if (overrides.notes !== undefined) next.notes = String(overrides.notes);
  if (overrides.terms !== undefined) {
    next.terms = String(overrides.terms);
    next.termsAndConditions = String(overrides.terms);
  }
  if (overrides.paymentInstructions !== undefined) next.paymentInstructions = String(overrides.paymentInstructions);
  if (overrides.footerText !== undefined) next.footerText = String(overrides.footerText);
  if (overrides.dueDate !== undefined) next.dueDate = String(overrides.dueDate);
  if (overrides.validUntil !== undefined) next.validUntil = String(overrides.validUntil);
  if (overrides.expectedDate !== undefined) next.expectedDate = String(overrides.expectedDate);

  if (next.customer) {
    if (overrides.customerName !== undefined) next.customer.name = String(overrides.customerName);
    if (overrides.customerPhone !== undefined) next.customer.phone = String(overrides.customerPhone);
    if (overrides.customerEmail !== undefined) next.customer.email = String(overrides.customerEmail);
    if (overrides.customerAddress !== undefined) {
      next.customer.billingAddress = String(overrides.customerAddress);
      next.customer.address = String(overrides.customerAddress);
    }
  }

  if (next.supplier) {
    if (overrides.supplierName !== undefined) next.supplier.name = String(overrides.supplierName);
    if (overrides.deliveryAddress !== undefined) next.deliveryAddress = String(overrides.deliveryAddress);
  }

  if (next.summary) {
    if (overrides.classTeacherComment !== undefined) {
      next.summary.classTeacherComment = String(overrides.classTeacherComment);
    }
    if (overrides.principalComment !== undefined) {
      next.summary.principalComment = String(overrides.principalComment);
    }
    if (overrides.nextTermBegins !== undefined) {
      next.summary.nextTermBegins = String(overrides.nextTermBegins);
    }
  }

  if (next.signatures) {
    if (overrides.classTeacherSignature !== undefined) {
      next.signatures.classTeacherSignature = String(overrides.classTeacherSignature);
    }
    if (overrides.principalSignature !== undefined) {
      next.signatures.principalSignature = String(overrides.principalSignature);
    }
  }

  if (next.recipient) {
    if (overrides.recipientName !== undefined) next.recipient.name = String(overrides.recipientName);
    if (overrides.awardTitle !== undefined) next.awardTitle = String(overrides.awardTitle);
    if (overrides.achievementCitation !== undefined) {
      next.achievementCitation = String(overrides.achievementCitation);
    }
    if (overrides.category !== undefined) next.category = String(overrides.category);
  }

  if (next.company && overrides.primaryColor) {
    next.company.primaryColor = String(overrides.primaryColor);
  }
  if (next.school && overrides.primaryColor) {
    next.school.primaryColor = String(overrides.primaryColor);
  }

  return next as T;
}

/**
 * Resolves the tenant's configured template for a document type
 */
export async function resolveActiveTemplateId(
  companyId: string,
  documentType: DocumentType,
  preferredTemplateId?: string
): Promise<string> {
  if (preferredTemplateId) {
    return preferredTemplateId;
  }

  try {
    const setting = await prisma.documentTemplateSetting.findUnique({
      where: {
        companyId_documentType: {
          companyId,
          documentType: documentType as any,
        },
      },
    });

    if (setting?.templateId) {
      return setting.templateId;
    }
  } catch (err) {
    // Graceful fallback to default
  }

  return getDefaultTemplateId(documentType);
}

/**
 * Main Centralized Document Generator
 */
export async function generateDocument(
  options: GenerateDocumentOptions
): Promise<GeneratedDocumentResult> {
  const { type, companyId, sourceId, isPreview, sampleData, sourceOverrides, userId, pageSize } = options;

  // 1. Resolve template
  const activeTemplateId = options.templateId || (await resolveActiveTemplateId(companyId, type, options.templateId));

  let doc: jsPDF;
  let documentNumber = "DOC-PREVIEW";
  let companyName = "Business";

  // 2. Render based on Document Type & Template ID
  if (
    type === "INVOICE" ||
    type === "PROFORMA_INVOICE" ||
    type === "CREDIT_NOTE" ||
    type === "DEBIT_NOTE" ||
    type === "DELIVERY_NOTE"
  ) {
    const rawData: InvoiceDocumentData = isPreview
      ? ((sampleData as InvoiceDocumentData) || { ...SAMPLE_INVOICE_DATA, templateId: activeTemplateId })
      : await mapInvoiceToDocumentData(sourceId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.invoiceNumber;
    companyName = data.company?.name || "Store";

    // Handle Document Sub-types cleanly (distinct heading + footer per sub-type)
    if (type === "DELIVERY_NOTE") {
      data.documentTitle = "DELIVERY NOTE";
      data.footerText = `Delivery Note & Dispatch Statement — ${data.company.name}`;
    } else if (type === "CREDIT_NOTE") {
      data.documentTitle = "CREDIT NOTE";
      data.footerText = `Official Credit Note — ${data.company.name}`;
    } else if (type === "DEBIT_NOTE") {
      data.documentTitle = "DEBIT NOTE";
      data.footerText = `Official Debit Note — ${data.company.name}`;
    } else if (type === "PROFORMA_INVOICE") {
      data.documentTitle = "PROFORMA INVOICE";
      data.footerText = `Proforma Invoice — not a demand for payment — ${data.company.name}`;
    }

    if (activeTemplateId === "invoice-corporate" || activeTemplateId === "invoice-classic") {
      doc = await renderInvoiceCorporate(data);
    } else if (activeTemplateId === "invoice-minimal" || activeTemplateId === "invoice-modern") {
      doc = await renderInvoiceMinimal(data);
    } else if (activeTemplateId === "invoice-executive") {
      doc = await renderInvoiceExecutive(data);
    } else if (activeTemplateId === "invoice-pos") {
      doc = await renderInvoicePos(data);
    } else if (activeTemplateId === "invoice-creative") {
      doc = await renderInvoiceCreative(data);
    } else {
      doc = await renderInvoiceCorporate(data);
    }
  } else if (type === "QUOTATION") {
    const rawData: QuotationDocumentData = isPreview
      ? ((sampleData as QuotationDocumentData) || { ...SAMPLE_QUOTATION_DATA, templateId: activeTemplateId })
      : await mapQuotationToDocumentData(sourceId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.quotationNumber;
    companyName = data.company?.name || "Store";

    if (activeTemplateId === "quotation-corporate" || activeTemplateId === "quotation-classic") {
      doc = await renderQuotationCorporate(data);
    } else if (activeTemplateId === "quotation-minimal" || activeTemplateId === "quotation-modern") {
      doc = await renderQuotationMinimal(data);
    } else if (activeTemplateId === "quotation-executive") {
      doc = await renderQuotationExecutive(data);
    } else if (activeTemplateId === "quotation-proposal") {
      doc = await renderQuotationProposal(data);
    } else if (activeTemplateId === "quotation-creative") {
      doc = await renderQuotationCreative(data);
    } else {
      doc = await renderQuotationCorporate(data);
    }
  } else if (type === "PURCHASE_ORDER") {
    const rawData: PurchaseOrderDocumentData = isPreview
      ? ((sampleData as PurchaseOrderDocumentData) || { ...SAMPLE_PURCHASE_ORDER_DATA, templateId: activeTemplateId })
      : await mapPurchaseOrderToDocumentData(sourceId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.poNumber;
    companyName = data.company?.name || "Store";

    if (activeTemplateId === "po-industrial") {
      doc = renderPurchaseOrderIndustrial(data);
    } else if (activeTemplateId === "po-executive") {
      doc = renderPurchaseOrderExecutive(data);
    } else {
      doc = renderPurchaseOrderStandard(data);
    }
  } else if (type === "SALES_RECEIPT" || type === "PAYMENT_RECEIPT") {
    const rawData: ReceiptDocumentData = isPreview
      ? ((sampleData as ReceiptDocumentData) || { ...SAMPLE_RECEIPT_DATA, templateId: activeTemplateId })
      : await mapReceiptToDocumentData(sourceId, "PAYMENT", companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.receiptNumber;
    companyName = data.company?.name || "Store";

    if (activeTemplateId === "receipt-thermal") {
      doc = await renderReceiptThermal(data);
    } else if (activeTemplateId === "receipt-voucher") {
      doc = await renderReceiptVoucher(data);
    } else if (activeTemplateId === "receipt-minimal") {
      doc = await renderReceiptMinimal(data);
    } else if (activeTemplateId === "receipt-executive") {
      doc = await renderReceiptExecutive(data);
    } else {
      doc = await renderReceiptStandard(data);
    }
  } else if (type === "STUDENT_REPORT") {
    const [studentId, termId] = sourceId.includes(":") ? sourceId.split(":") : [sourceId, "current"];

    const rawData: StudentReportDocumentData = isPreview
      ? ((sampleData as StudentReportDocumentData) || { ...SAMPLE_STUDENT_REPORT_DATA, templateId: activeTemplateId })
      : await mapStudentReportToDocumentData(studentId, termId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = `REP-${data.student.admissionNumber.replace(/\//g, "-")}-${data.term.year}`;
    companyName = data.school?.name || "School";

    if (activeTemplateId === "student-report-modern") {
      doc = await renderStudentReportModern(data);
    } else if (activeTemplateId === "student-report-detailed") {
      doc = await renderStudentReportDetailed(data);
    } else {
      doc = await renderStudentReportClassic(data);
    }
  } else if (type === "STUDENT_FEE_INVOICE") {
    const rawData: InvoiceDocumentData = isPreview
      ? ((sampleData as InvoiceDocumentData) || {
          ...SAMPLE_INVOICE_DATA,
          invoiceNumber: "FEE-2026-001",
          orderReference: "Term 1 (2026/2027)",
          notes: "Official Student Fee Assessment",
          templateId: activeTemplateId,
        })
      : await mapStudentFeeRecordToInvoiceData(sourceId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.invoiceNumber;
    companyName = data.company.name;

    if (activeTemplateId === "fee-invoice-modern" || activeTemplateId === "invoice-minimal") {
      doc = await renderSchoolFeeInvoiceModern(data);
    } else if (activeTemplateId === "invoice-corporate") {
      doc = await renderInvoiceCorporate(data);
    } else {
      doc = await renderSchoolFeeInvoiceAcademic(data);
    }
  } else if (type === "STUDENT_FEE_RECEIPT") {
    const isThermal = pageSize === "THERMAL_80MM" || pageSize === "THERMAL_58MM";
    const paperWidth = pageSize === "THERMAL_58MM" ? "58mm" : "80mm";

    const [recordId, paymentId] = sourceId.includes(":") ? sourceId.split(":") : [sourceId, undefined];

    const rawData: ReceiptDocumentData = isPreview
      ? ((sampleData as ReceiptDocumentData) || {
          ...SAMPLE_RECEIPT_DATA,
          receiptNumber: "FRCP-2026-001",
          notes: "Official School Fee Payment Receipt",
          isThermal,
          paperWidth,
          templateId: activeTemplateId,
        })
      : await mapStudentFeePaymentToReceiptData(recordId, paymentId, companyId, activeTemplateId, isThermal, paperWidth);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.receiptNumber;
    companyName = data.company.name;

    if (isThermal || activeTemplateId === "receipt-thermal") {
      doc = await renderSchoolFeeReceiptThermal(data);
    } else {
      doc = await renderSchoolFeeReceiptStandard(data);
    }
  } else if (type === "CLASS_BROADSHEET") {
    const [classroomId, termId] = sourceId.split(":");
    if (!isPreview && (!classroomId || !termId)) {
      throw new Error("Class broadsheet requires sourceId in the form <classroomId>:<termId>");
    }

    const rawData: ClassBroadsheetDocumentData = isPreview
      ? ((sampleData as ClassBroadsheetDocumentData) || { ...SAMPLE_CLASS_BROADSHEET_DATA, templateId: activeTemplateId })
      : await mapClassBroadsheetToDocumentData(classroomId, termId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    const isMerit = activeTemplateId === "broadsheet-merit-list";
    const cleanClass = data.classroom.name.replace(/[^a-zA-Z0-9]+/g, "-");
    const cleanTerm = `${data.term.name}-${data.term.year}`.replace(/[^a-zA-Z0-9]+/g, "-");
    documentNumber = `${isMerit ? "MERIT" : "BRD"}-${cleanClass}-${cleanTerm}`;
    companyName = data.school?.name || "School";

    doc = isMerit ? await renderClassMeritList(data) : await renderClassBroadsheetMatrix(data);
  } else if (type === "CLASS_TIMETABLE") {
    const rawData: ClassTimetableDocumentData = isPreview
      ? ((sampleData as ClassTimetableDocumentData) || { ...SAMPLE_CLASS_TIMETABLE_DATA, templateId: activeTemplateId })
      : await mapClassTimetableToDocumentData(sourceId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    const isAgenda = activeTemplateId === "timetable-agenda";
    const cleanTarget = data.scheduleFor.name.replace(/[^a-zA-Z0-9]+/g, "-");
    documentNumber = `TT-${cleanTarget}-${Date.now().toString().slice(-4)}`;
    companyName = data.school?.name || "School";

    doc = isAgenda ? await renderClassTimetableAgenda(data) : await renderClassTimetableGrid(data);
  } else if (type === "STATEMENT") {
    const rawData: StatementDocumentData = isPreview
      ? ((sampleData as StatementDocumentData) || {
          ...SAMPLE_STATEMENT_DATA,
          templateId: activeTemplateId,
        })
      : await mapCustomerStatementToDocumentData(sourceId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.statementNumber;
    companyName = data.company?.name || "Store";

    if (activeTemplateId === "statement-modern") {
      doc = await renderStatementModern(data);
    } else {
      doc = await renderStatementStandard(data);
    }
  } else if (type === "CERTIFICATE") {
    const rawData: CertificateDocumentData = isPreview
      ? ((sampleData as CertificateDocumentData) || {
          ...SAMPLE_CERTIFICATE_DATA,
          templateId: activeTemplateId,
        })
      : await mapCertificateToDocumentData(sourceId, companyId, activeTemplateId);
    const data = applySourceOverrides(rawData, sourceOverrides);

    documentNumber = data.certificateNumber;
    companyName = data.school?.name || "School";

    if (activeTemplateId === "certificate-modern") {
      doc = await renderCertificateModern(data);
    } else {
      doc = await renderCertificateClassic(data);
    }
  } else if (
    type === "LESSON_PLAN" ||
    type === "SCHEME_OF_WORK" ||
    type === "EXAM_PAPER" ||
    type === "MARKING_SCHEME" ||
    type === "WORKSHEET" ||
    type === "OFFICIAL_LETTER"
  ) {
  // Load live school branding from Company
    const companyRecord =
      companyId && /^[0-9a-fA-F]{24}$/.test(companyId)
        ? await prisma.company.findUnique({
            where: { id: companyId },
            include: { HeadTeacher: { include: { user: true }, take: 1 } },
          })
        : null;

    const schoolBranding = {
      name: companyRecord?.name || (sampleData as any)?.school?.name || "Premier Academy",
      tagline: companyRecord?.slogan || (sampleData as any)?.school?.motto || companyRecord?.tagline || "Excellence in Education",
      motto: companyRecord?.slogan || (sampleData as any)?.school?.motto || "Excellence in Education",
      logoUrl: companyRecord?.logoUrl || undefined,
      address: [companyRecord?.address, companyRecord?.city, companyRecord?.country].filter(Boolean).join(", ") || "Nairobi, Kenya",
      contactEmail: companyRecord?.contactEmail || undefined,
      contactPhone: companyRecord?.contactPhone || undefined,
      website: companyRecord?.website || undefined,
      registrationNumber: undefined,
      principalName: companyRecord?.HeadTeacher?.[0]?.user?.name || "School Principal",
      currency: "KES",
      primaryColor: companyRecord?.primaryColor || "#1E3A8A",
    };

    let baseAcademicData: AcademicPedagogicalDocumentData = {
      documentType: type,
      templateId: activeTemplateId,
      documentNumber: `${type.slice(0, 3)}-${Date.now().toString().slice(-6)}`,
      school: schoolBranding,
      title: (sampleData as any)?.title || `${type.replace(/_/g, " ")} Document`,
      issueDate: new Date().toISOString().split("T")[0],
      ...((sampleData as any) || {}),
      ...(sourceOverrides || {}),
    };
    baseAcademicData.school = { ...schoolBranding, ...((sampleData as any)?.school || {}) };

    // If sourceId references a persisted database entity (Exam, CourseAssignment, Lesson, Announcement), hydrate automatically
    if (sourceId && /^[0-9a-fA-F]{24}$/.test(sourceId) && !sampleData) {
      if (type === "EXAM_PAPER" || type === "MARKING_SCHEME") {
        const exam = await prisma.exam.findUnique({
          where: { id: sourceId },
          include: {
            course: true,
            academicLevel: true,
            questions: true,
          },
        });
        if (exam) {
          baseAcademicData = {
            ...baseAcademicData,
            documentNumber: `EXM-${exam.id.slice(-6).toUpperCase()}`,
            title: exam.title,
            subject: exam.course?.title || "Subject",
            gradeLevel: exam.academicLevel?.name || "Class",
            term: "Current Term",
            durationMinutes: exam.durationMinutes || 60,
            totalMarks: exam.totalPoints || exam.questions.reduce((s, q) => s + q.points, 0),
            instructions: [
              "Write your Name and Admission Number clearly in the spaces provided.",
              `Answer ALL ${exam.questions.length} questions carefully.`,
              "Show all working clearly in the spaces provided.",
            ],
            questions: exam.questions.map((q, idx) => ({
              questionNumber: idx + 1,
              questionText: q.questionText,
              questionType: q.questionType,
              options: Array.isArray(q.options) ? (q.options as string[]) : [],
              correctAnswer: q.correctAnswer,
              markingRubric: `Award ${q.points} marks for verified working and correct response.`,
              points: q.points,
            })),
          };
        }
      } else if (type === "WORKSHEET") {
        const assignment = await prisma.courseAssignment.findUnique({
          where: { id: sourceId },
          include: {
            course: { include: { academicLevels: { include: { academicLevel: true } } } },
            courseAssignmentQuestions: true,
          },
        });
        if (assignment) {
          baseAcademicData = {
            ...baseAcademicData,
            documentNumber: `WKS-${assignment.id.slice(-6).toUpperCase()}`,
            title: assignment.title,
            subject: assignment.course?.title || "Subject",
            gradeLevel: assignment.course?.academicLevels?.[0]?.academicLevel?.name || "Class",
            totalMarks:
              assignment.maxGrade ||
              assignment.courseAssignmentQuestions.reduce((s, q) => s + q.points, 0),
            instructions: [assignment.description || "Complete all practice questions below."],
            questions: assignment.courseAssignmentQuestions.map((q, idx) => ({
              questionNumber: idx + 1,
              questionText: q.questionText,
              questionType: q.questionType,
              options: Array.isArray(q.options) ? (q.options as string[]) : [],
              correctAnswer: q.correctAnswer || undefined,
              points: q.points,
            })),
          };
        }
      } else if (type === "LESSON_PLAN") {
        const lesson = await prisma.lesson.findUnique({
          where: { id: sourceId },
          include: {
            module: {
              include: {
                course: {
                  include: {
                    academicLevels: { include: { academicLevel: true } },
                    CourseEducatorAssignment: { include: { educator: { include: { user: true } } } },
                  },
                },
              },
            },
          },
        });
        if (lesson) {
          let parsedContent: any = {};
          try {
            parsedContent = JSON.parse(lesson.content || "{}");
          } catch {
            parsedContent = { introduction: lesson.content || lesson.description };
          }
          const eduName =
            lesson.module?.course?.CourseEducatorAssignment?.[0]?.educator?.user?.name;
          baseAcademicData = {
            ...baseAcademicData,
            documentNumber: `LP-${lesson.id.slice(-6).toUpperCase()}`,
            title: lesson.title,
            topic: parsedContent.topic || lesson.title,
            subject: lesson.module?.course?.title || parsedContent.subject || "Subject",
            gradeLevel:
              lesson.module?.course?.academicLevels?.[0]?.academicLevel?.name ||
              parsedContent.gradeLevel ||
              "Class",
            educatorName: eduName || parsedContent.educatorName || "Subject Teacher",
            durationMinutes: lesson.duration || parsedContent.duration || 40,
            objectives: parsedContent.objectives || [lesson.description || "Master core lesson concepts."],
            introduction: parsedContent.introduction || lesson.description || "",
            mainContent: parsedContent.mainContent || [],
            materials: parsedContent.materials || [],
            assessment: parsedContent.assessment || "",
            homework: parsedContent.homework || "",
            teacherNotes: parsedContent.teacherNotes || "",
          };
        }
      } else if (type === "OFFICIAL_LETTER") {
        const announcement = await prisma.announcement.findUnique({
          where: { id: sourceId },
        });
        if (announcement) {
          baseAcademicData = {
            ...baseAcademicData,
            documentNumber: `CIR-${announcement.id.slice(-6).toUpperCase()}`,
            title: announcement.title,
            recipientGroup: announcement.audience || "All Parents, Guardians & School Community",
            salutation: "Dear Parents, Guardians, and Staff,",
            bodyParagraphs: (announcement.content || "").split(/\n\n+/),
          };
        }
      }
    }

    documentNumber = baseAcademicData.documentNumber;
    companyName = baseAcademicData.school.name;

    if (type === "LESSON_PLAN") {
      doc = await renderSchoolLessonPlan(baseAcademicData);
    } else if (type === "SCHEME_OF_WORK") {
      doc = await renderSchoolSchemeOfWork(baseAcademicData);
    } else if (type === "EXAM_PAPER" || type === "MARKING_SCHEME" || type === "WORKSHEET") {
      doc = await renderSchoolExamOrWorksheet(baseAcademicData);
    } else {
      doc = await renderSchoolOfficialLetter(baseAcademicData);
    }
  } else {
    throw new Error(`Unsupported document type: ${type}`);
  }

  // 3. Export PDF ArrayBuffer & Buffer
  const arrayBuffer = doc.output("arraybuffer");
  const buffer = Buffer.from(arrayBuffer);

  // 4. Meaningful, Professional Filename (e.g. Invoice-INV-001042-Flourish-Home.pdf)
  const docPrefix =
    type === "INVOICE"
      ? "Invoice"
      : type === "STUDENT_FEE_INVOICE"
      ? "SchoolFeeInvoice"
      : type === "STUDENT_FEE_RECEIPT"
      ? "SchoolFeeReceipt"
      : type === "QUOTATION"
      ? "Quotation"
      : type === "SALES_RECEIPT" || type === "PAYMENT_RECEIPT"
      ? "Receipt"
      : type === "STUDENT_REPORT"
      ? "ReportCard"
      : type === "PURCHASE_ORDER"
      ? "PurchaseOrder"
      : type === "DELIVERY_NOTE"
      ? "DeliveryNote"
      : type === "CREDIT_NOTE"
      ? "CreditNote"
      : type === "DEBIT_NOTE"
      ? "DebitNote"
      : type === "PROFORMA_INVOICE"
      ? "ProformaInvoice"
      : type === "CLASS_BROADSHEET"
      ? "ClassBroadsheet"
      : type === "CLASS_TIMETABLE"
      ? "ClassTimetable"
      : type === "STATEMENT"
      ? "StatementOfAccount"
      : type === "LESSON_PLAN"
      ? "LessonPlan"
      : type === "SCHEME_OF_WORK"
      ? "SchemeOfWork"
      : type === "EXAM_PAPER"
      ? "ExaminationPaper"
      : type === "MARKING_SCHEME"
      ? "MarkingScheme"
      : type === "WORKSHEET"
      ? "Worksheet"
      : type === "OFFICIAL_LETTER"
      ? "OfficialCircular"
      : type;

  const cleanStoreName = (companyName || "Store")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  const fileName = `${docPrefix}-${documentNumber}-${cleanStoreName}.pdf`;

  // 5. Audit Trail Logging (when not preview)
  if (!isPreview) {
    try {
      await prisma.generatedDocumentLog.create({
        data: {
          companyId,
          documentType: type as any,
          documentNumber,
          sourceEntityId: sourceId,
          templateId: activeTemplateId,
          action: "GENERATED",
          userId: userId || null,
        },
      });
    } catch (logErr) {
      console.warn("Document audit log warning:", logErr);
    }

    // 6. Automated WhatsApp / Email Dispatch (Non-blocking background trigger)
    if (options.dispatchOnGenerate) {
      const dispatch = options.dispatchOnGenerate;
      const targetChannel =
        dispatch.channels && dispatch.channels.length === 1
          ? dispatch.channels[0]
          : "BOTH";

      // Fire asynchronous background dispatch without delaying PDF response
      (async () => {
        try {
          const { shareDocuments } = await import("./sharing");
          await shareDocuments({
            companyId,
            documentType: type,
            channel: targetChannel as any,
            templateId: activeTemplateId,
            customMessage: dispatch.customMessage,
            recipients: [
              {
                name: dispatch.recipientName || companyName,
                email: dispatch.recipientEmail,
                phone: dispatch.recipientPhone,
                sourceEntityId: sourceId,
              },
            ],
            userId,
          });
        } catch (dispatchErr) {
          console.warn("[Document Engine] Background dispatch warning:", dispatchErr);
        }
      })();
    }
  }

  return {
    buffer,
    fileName,
    contentType: "application/pdf",
    documentNumber,
    templateId: activeTemplateId,
  };
}

/**
 * Convenience helper to queue document dispatch directly
 */
export async function queueDocumentDispatch(
  options: Parameters<typeof import("./sharing")["shareDocuments"]>[0]
) {
  const { shareDocuments } = await import("./sharing");
  return shareDocuments(options);
}

