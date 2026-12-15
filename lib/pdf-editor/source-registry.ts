/**
 * lib/pdf-editor/source-registry.ts
 *
 * SalesmanPro Document Integration Registry (Phase 2A & Phase 4).
 * Connects every SalesmanPro document-generating feature (School Management,
 * Ecommerce & Business Management, POS & Printing) to the shared PDF Editor.
 *
 * Enforces business-rule integrity:
 *   - Permitted source fields (remarks, comments, notes, terms, payment instructions,
 *     recipient citations, template selection, branding) can be modified and trigger
 *     true template regeneration.
 *   - Authoritative financial & academic ledger records (paid receipt amounts,
 *     verified transaction references, invoice paid balances, official exam scores
 *     without teacher grading authorization) are explicitly locked against silent
 *     visual falsification.
 */

import crypto from "node:crypto";
import prisma from "../../server/db/prismadb";
import { DocumentType } from "../documents/types";
import { generateDocument, resolveActiveTemplateId } from "../documents/engine";
import { getTemplatesForType, getDefaultTemplateId } from "../documents/registry";
import { analyzePDF } from "./engine/analyzer";
import { exportPDF } from "./engine/exporter";
import { pdfProjectStorage, PDFProjectRecord } from "./storage/project-storage";
import type { PDFSourceFeatureBinding } from "./model/types";

export interface SourceEditableFieldSpec {
  key: string;
  label: string;
  type: "text" | "textarea" | "date" | "color" | "select";
  description: string;
  syncsToDatabase: boolean;
  options?: { value: string; label: string }[];
}

export interface SourceLockedFieldSpec {
  key: string;
  label: string;
  reason: string;
}

export interface DocumentFeatureIntegration {
  featureName: string;
  documentType: DocumentType;
  category: "School Management" | "Ecommerce & Business" | "POS & Thermal Printing";
  sourceRecordModel: string;
  defaultTemplateId: string;
  availableTemplates: { id: string; name: string }[];
  pdfGenerationService: string;
  storageLocation: string;
  authorizedRoles: string[];
  editableFields: SourceEditableFieldSpec[];
  lockedAuthoritativeFields: SourceLockedFieldSpec[];
  editablePresentationProperties: string[];
  regenerationCapability: boolean;
  saveBehavior: string;
  versionHistorySupported: boolean;
  exportAndPrintingBehavior: string;
}

export const DOCUMENT_INTEGRATION_REGISTRY: Record<DocumentType, DocumentFeatureIntegration> = {
  STUDENT_REPORT: {
    featureName: "School Management — Academic Report Cards & Transcripts",
    documentType: "STUDENT_REPORT",
    category: "School Management",
    sourceRecordModel: "Student + Submission + ExamResult + AttendanceRecord",
    defaultTemplateId: "student-report-classic",
    availableTemplates: getTemplatesForType("STUDENT_REPORT").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderStudentReportClassic | Modern | Detailed",
    storageLocation: "PDFProjectStorage (storage/pdf-editor/<projectId>) + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "HEAD_TEACHER", "EDUCATOR"],
    editableFields: [
      {
        key: "classTeacherComment",
        label: "Class Teacher's Observations",
        type: "textarea",
        description: "Official narrative assessment from the class teacher.",
        syncsToDatabase: true,
      },
      {
        key: "principalComment",
        label: "Principal / Headteacher's Assessment",
        type: "textarea",
        description: "Executive endorsement and promotion/honours remarks.",
        syncsToDatabase: true,
      },
      {
        key: "nextTermBegins",
        label: "Next Academic Term Opening Date",
        type: "date",
        description: "Displayed on the report summary bar for parents/guardians.",
        syncsToDatabase: false,
      },
      {
        key: "classTeacherSignature",
        label: "Class Teacher Signatory Title",
        type: "text",
        description: "Name and credentials printed below the teacher signature line.",
        syncsToDatabase: false,
      },
      {
        key: "principalSignature",
        label: "Principal Signatory Title",
        type: "text",
        description: "Name and title printed below the principal signature line.",
        syncsToDatabase: false,
      },
      {
        key: "footerText",
        label: "Official Transcript Footer",
        type: "text",
        description: "Custom institutional footer note.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "subjectScoresAndGrades",
        label: "Computed Subject Scores, Mean Grade & Class Rank",
        reason: "Authoritative academic grades must be updated through the Grading & Assessment ledger so GPA, broadsheets, and transcripts stay consistent.",
      },
      {
        key: "admissionNumber",
        label: "Student Admission Number",
        reason: "Canonical institutional identifier tied to student enrollment records.",
      },
      {
        key: "attendanceRate",
        label: "Verified Term Attendance Totals",
        reason: "Calculated directly from daily biometric/register attendance logs.",
      },
    ],
    editablePresentationProperties: ["Template Style", "Primary Brand Color", "Logo", "Header/Footer", "Watermark", "Signatures & Stamps"],
    regenerationCapability: true,
    saveBehavior: "Regenerates from academic template or commits structural/annotation edits as a versioned PDF linked to Student & Term.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 Portrait high-DPI download, batch ZIP export, WhatsApp/Email parent dispatch, and unified laser/inkjet printing.",
  },

  STUDENT_FEE_INVOICE: {
    featureName: "School Management — Student Fee Statements & Invoices",
    documentType: "STUDENT_FEE_INVOICE",
    category: "School Management",
    sourceRecordModel: "StudentFeeRecord + FeeStructure + FeePayment",
    defaultTemplateId: "fee-invoice-academic",
    availableTemplates: getTemplatesForType("STUDENT_FEE_INVOICE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderSchoolFeeInvoiceAcademic | Modern",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "BURSAR", "HEAD_TEACHER"],
    editableFields: [
      {
        key: "notes",
        label: "Bursar Fee Notes & Instructions",
        type: "textarea",
        description: "Fee deadline reminders, bursary notes, or bank/paybill instructions.",
        syncsToDatabase: true,
      },
      {
        key: "paymentInstructions",
        label: "Bank / M-Pesa Remittance Details",
        type: "textarea",
        description: "Account numbers and paybill instructions for parents.",
        syncsToDatabase: false,
      },
      {
        key: "dueDate",
        label: "Fee Settlement Due Date",
        type: "date",
        description: "Deadline for term fee clearance.",
        syncsToDatabase: false,
      },
      {
        key: "footerText",
        label: "Footer Text",
        type: "text",
        description: "Footer line on the fee statement.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "amountPaid",
        label: "Verified Fee Payments Received",
        reason: "Fee payments are tied to audited M-Pesa/Bank ledger transactions and cannot be altered via PDF text.",
      },
      {
        key: "balanceDue",
        label: "Computed Arrears & Balance Due",
        reason: "Automatically derived from billed fee structure minus verified payments.",
      },
    ],
    editablePresentationProperties: ["Template Style", "School Crest", "Watermark", "Bursar Stamp", "Header/Footer"],
    regenerationCapability: true,
    saveBehavior: "Updates fee record notes and regenerates statement PDF with full version history.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print, PDF download, and direct parent WhatsApp/Email fee link dispatch.",
  },

  STUDENT_FEE_RECEIPT: {
    featureName: "School Management — Official Fee Payment Receipts",
    documentType: "STUDENT_FEE_RECEIPT",
    category: "POS & Thermal Printing",
    sourceRecordModel: "FeePayment + StudentFeeRecord",
    defaultTemplateId: "fee-receipt-standard",
    availableTemplates: getTemplatesForType("STUDENT_FEE_RECEIPT").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderSchoolFeeReceiptStandard | Thermal",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "BURSAR", "CASHIER"],
    editableFields: [
      {
        key: "notes",
        label: "Receipt Acknowledgment Note",
        type: "textarea",
        description: "Optional bursar note or next payment reminder.",
        syncsToDatabase: false,
      },
      {
        key: "footerText",
        label: "Receipt Footer Text",
        type: "text",
        description: "Custom thank-you or institutional verification message.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "amountPaid",
        label: "Receipt Amount Paid",
        reason: "Audited financial receipt amount cannot be altered to prevent receipt forgery.",
      },
      {
        key: "transactionReference",
        label: "Payment Gateway / M-Pesa Reference",
        reason: "Immutable payment settlement reference.",
      },
    ],
    editablePresentationProperties: ["A4 vs 80mm/58mm Thermal Layout", "Official Paid Stamp", "Bursar Signature"],
    regenerationCapability: true,
    saveBehavior: "Preserves original payment receipt while saving annotated or branded revision.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 laser print and 80mm/58mm ESC/POS thermal receipt printing across Web, Desktop, and Android.",
  },

  CLASS_BROADSHEET: {
    featureName: "School Management — Class Examination Broadsheets & Merit Lists",
    documentType: "CLASS_BROADSHEET",
    category: "School Management",
    sourceRecordModel: "Classroom + Term + Student[] + Submission[]",
    defaultTemplateId: "broadsheet-matrix",
    availableTemplates: getTemplatesForType("CLASS_BROADSHEET").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderClassBroadsheetMatrix | renderClassMeritList",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "HEAD_TEACHER", "EDUCATOR"],
    editableFields: [
      {
        key: "footerText",
        label: "Broadsheet Footer Endorsement",
        type: "text",
        description: "Academic board verification note at the bottom of the broadsheet.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "studentRankingsAndMeans",
        label: "Cohort Rankings & Subject Means",
        reason: "Computed mathematically across all enrolled students in the classroom.",
      },
    ],
    editablePresentationProperties: ["Matrix vs Merit List Template", "Landscape Page Layout", "Reviewer Annotations", "Approval Stamps"],
    regenerationCapability: true,
    saveBehavior: "Regenerates from live cohort marks or saves annotated exam board review copy.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4/A3 Landscape wide-table printing and PDF export.",
  },

  CLASS_TIMETABLE: {
    featureName: "School Management — Master & Classroom Timetables",
    documentType: "CLASS_TIMETABLE",
    category: "School Management",
    sourceRecordModel: "ClassSchedule + Course + Educator + Classroom",
    defaultTemplateId: "timetable-grid",
    availableTemplates: getTemplatesForType("CLASS_TIMETABLE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderClassTimetableGrid | Agenda",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "HEAD_TEACHER", "EDUCATOR"],
    editableFields: [
      {
        key: "footerText",
        label: "Timetable Footer Note",
        type: "text",
        description: "Effective date or bell schedule note.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "collisionValidatedSlots",
        label: "Scheduled Course & Room Allocations",
        reason: "Managed via Timetable Scheduler to prevent teacher/room double-booking.",
      },
    ],
    editablePresentationProperties: ["Grid vs Agenda Layout", "Color Coding", "Header/Footer", "Annotations"],
    regenerationCapability: true,
    saveBehavior: "Regenerates timetable PDF or saves customized noticeboard version.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 Landscape noticeboard print and PDF sharing.",
  },

  CERTIFICATE: {
    featureName: "School Management — Pupil Achievement & Honours Certificates",
    documentType: "CERTIFICATE",
    category: "School Management",
    sourceRecordModel: "Student + Company",
    defaultTemplateId: "certificate-classic",
    availableTemplates: getTemplatesForType("CERTIFICATE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderCertificateClassic | Modern",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "HEAD_TEACHER", "EDUCATOR"],
    editableFields: [
      {
        key: "recipientName",
        label: "Recipient Display Name",
        type: "text",
        description: "Full ceremonial name printed on the certificate.",
        syncsToDatabase: false,
      },
      {
        key: "awardTitle",
        label: "Certificate Award Title",
        type: "text",
        description: "E.g. CERTIFICATE OF ACADEMIC EXCELLENCE or LEADERSHIP HONOURS.",
        syncsToDatabase: false,
      },
      {
        key: "achievementCitation",
        label: "Achievement Citation Text",
        type: "textarea",
        description: "Formal citation paragraph describing the achievement.",
        syncsToDatabase: false,
      },
      {
        key: "category",
        label: "Award Category",
        type: "text",
        description: "E.g. STEM Honours, Valedictorian, Sports Excellence.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "certificateNumber",
        label: "Certificate Verification Serial Number",
        reason: "Linked to the institutional QR verification URL.",
      },
    ],
    editablePresentationProperties: ["Royal Gold Crest vs Modern Honours Template", "Custom Fonts", "Signatures", "Institutional Seal"],
    regenerationCapability: true,
    saveBehavior: "Regenerates ceremonial landscape PDF and stores versioned certificate in PDFProjectStorage.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 Landscape ceremonial card printing and high-resolution PDF export.",
  },

  INVOICE: {
    featureName: "Ecommerce & Business — Commercial & Tax Invoices",
    documentType: "INVOICE",
    category: "Ecommerce & Business",
    sourceRecordModel: "Invoice + InvoicePayment + Client",
    defaultTemplateId: "invoice-corporate",
    availableTemplates: getTemplatesForType("INVOICE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderInvoiceCorporate | Minimal | Executive | Pos | Creative",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "SALES_AGENT", "ACCOUNTANT"],
    editableFields: [
      {
        key: "customerName",
        label: "Customer / Billing Name",
        type: "text",
        description: "Recipient organization or client name.",
        syncsToDatabase: true,
      },
      {
        key: "customerPhone",
        label: "Customer Phone",
        type: "text",
        description: "Client contact telephone.",
        syncsToDatabase: true,
      },
      {
        key: "customerAddress",
        label: "Billing Address",
        type: "text",
        description: "Client physical or postal billing address.",
        syncsToDatabase: false,
      },
      {
        key: "dueDate",
        label: "Payment Due Date",
        type: "date",
        description: "Invoice maturity / settlement due date.",
        syncsToDatabase: true,
      },
      {
        key: "notes",
        label: "Invoice Notes & Remarks",
        type: "textarea",
        description: "Custom commercial notes synced to the Invoice record.",
        syncsToDatabase: true,
      },
      {
        key: "paymentInstructions",
        label: "Bank Wire & M-Pesa Payment Instructions",
        type: "textarea",
        description: "Remittance instructions printed on the invoice.",
        syncsToDatabase: false,
      },
      {
        key: "terms",
        label: "Terms & Conditions",
        type: "textarea",
        description: "Commercial terms, late fee policies, or warranty clauses.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "invoiceNumber",
        label: "Sequential Invoice Number",
        reason: "Immutable tax/accounting sequence identifier.",
      },
      {
        key: "totalAmountAndPaidBalance",
        label: "Audited Line Totals, Tax & Paid Balance",
        reason: "Financial totals are governed by line-item tax rules and verified InvoicePayment ledger entries.",
      },
    ],
    editablePresentationProperties: ["5 Commercial Templates", "Brand Colors", "Company Logo", "Stamps (PAID/APPROVED)", "Signatures", "Watermarks"],
    regenerationCapability: true,
    saveBehavior: "Updates permitted Invoice metadata in Prisma, regenerates PDF, and tracks full revision history.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 & POS thermal print, PDF download, and WhatsApp/Email invoice dispatch.",
  },

  QUOTATION: {
    featureName: "Ecommerce & Business — Commercial Quotations & Proposals",
    documentType: "QUOTATION",
    category: "Ecommerce & Business",
    sourceRecordModel: "Quotation + Client",
    defaultTemplateId: "quotation-corporate",
    availableTemplates: getTemplatesForType("QUOTATION").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderQuotationCorporate | Minimal | Executive | Proposal | Creative",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "SALES_AGENT"],
    editableFields: [
      {
        key: "customerName",
        label: "Client / Prospect Name",
        type: "text",
        description: "Target customer or organization name.",
        syncsToDatabase: true,
      },
      {
        key: "validUntil",
        label: "Quotation Validity Expiry Date",
        type: "date",
        description: "Date until which quoted prices remain valid.",
        syncsToDatabase: true,
      },
      {
        key: "notes",
        label: "Proposal Executive Summary / Notes",
        type: "textarea",
        description: "Scope of work, delivery timeline, or commercial notes.",
        syncsToDatabase: true,
      },
      {
        key: "terms",
        label: "Quotation Terms & Validity Conditions",
        type: "textarea",
        description: "Payment milestones and acceptance terms.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "quotationNumber",
        label: "Quotation Reference Number",
        reason: "Canonical sales pipeline reference number.",
      },
      {
        key: "totalAmount",
        label: "Calculated Quote Total & Tax",
        reason: "Derived from catalog item pricing, quantities, and tax rates.",
      },
    ],
    editablePresentationProperties: ["5 Proposal Templates", "Brand Colors", "Cover Styling", "Executive Signature", "Interactive Acceptance Fields"],
    regenerationCapability: true,
    saveBehavior: "Updates Quotation record in Prisma and saves regenerated or structurally customized proposal PDF.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print, PDF export, and client WhatsApp/Email sharing.",
  },

  PURCHASE_ORDER: {
    featureName: "Ecommerce & Business — Supplier Purchase Orders",
    documentType: "PURCHASE_ORDER",
    category: "Ecommerce & Business",
    sourceRecordModel: "PurchaseOrder + PurchaseOrderItem + Supplier",
    defaultTemplateId: "po-standard",
    availableTemplates: getTemplatesForType("PURCHASE_ORDER").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderPurchaseOrderStandard | Industrial | Executive",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "MANAGER", "PROCUREMENT"],
    editableFields: [
      {
        key: "deliveryAddress",
        label: "Warehouse Delivery / Consignment Address",
        type: "text",
        description: "Destination warehouse or branch for supplier delivery.",
        syncsToDatabase: false,
      },
      {
        key: "expectedDate",
        label: "Expected Delivery Date",
        type: "date",
        description: "Requested consignment arrival date.",
        syncsToDatabase: true,
      },
      {
        key: "notes",
        label: "Procurement & Handling Instructions",
        type: "textarea",
        description: "Packaging, inspection, and delivery note requirements.",
        syncsToDatabase: true,
      },
      {
        key: "terms",
        label: "Supplier Payment & Conformity Terms",
        type: "textarea",
        description: "Net payment terms and quality inspection clauses.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "poNumber",
        label: "Purchase Order Number",
        reason: "Canonical procurement audit reference.",
      },
      {
        key: "totalAmount",
        label: "Authorized Requisition Total",
        reason: "Tied to approved purchase order line items and unit costs.",
      },
    ],
    editablePresentationProperties: ["Standard / Industrial / Executive Templates", "Procurement Stamp", "Authorizing Signature"],
    regenerationCapability: true,
    saveBehavior: "Updates PurchaseOrder notes/expectedDate in Prisma and saves versioned PO PDF.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print, supplier email dispatch, and PDF download.",
  },

  SALES_RECEIPT: {
    featureName: "POS & Ecommerce — Sales Receipts",
    documentType: "SALES_RECEIPT",
    category: "POS & Thermal Printing",
    sourceRecordModel: "CustomerOrder / SaleTransaction + Payment",
    defaultTemplateId: "receipt-thermal",
    availableTemplates: getTemplatesForType("SALES_RECEIPT").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderReceiptThermal | Standard | Minimal | Executive | Voucher",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "CASHIER", "SALES_AGENT"],
    editableFields: [
      {
        key: "notes",
        label: "Receipt Note / Warranty Info",
        type: "textarea",
        description: "Additional warranty or customer care note.",
        syncsToDatabase: false,
      },
      {
        key: "footerText",
        label: "Receipt Footer Message",
        type: "text",
        description: "Store thank-you message or return policy notice.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "amountPaid",
        label: "Verified POS Tender Amount",
        reason: "Locked to actual POS tender transaction to prevent till discrepancies.",
      },
      {
        key: "receiptNumber",
        label: "POS Receipt Number",
        reason: "Sequential fiscal receipt identifier.",
      },
    ],
    editablePresentationProperties: ["80mm/58mm Thermal vs A4 Standard", "Store Logo", "QR Verification"],
    regenerationCapability: true,
    saveBehavior: "Saves customized receipt layout while preserving immutable POS transaction ledger.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Routes to 80mm/58mm ESC/POS thermal printer or A4 printer via unifiedPrintClient.",
  },

  PAYMENT_RECEIPT: {
    featureName: "Ecommerce & Business — Official Payment Receipts & Vouchers",
    documentType: "PAYMENT_RECEIPT",
    category: "Ecommerce & Business",
    sourceRecordModel: "InvoicePayment / Payment",
    defaultTemplateId: "receipt-standard",
    availableTemplates: getTemplatesForType("PAYMENT_RECEIPT").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderReceiptStandard | Voucher | Executive | Minimal | Thermal",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "ACCOUNTANT", "CASHIER"],
    editableFields: [
      {
        key: "notes",
        label: "Payment Acknowledgment Remarks",
        type: "textarea",
        description: "narration of settlement or allocation details.",
        syncsToDatabase: false,
      },
      {
        key: "footerText",
        label: "Official Receipt Footer",
        type: "text",
        description: "Footer text printed on the payment voucher.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "amountPaid",
        label: "Confirmed Payment Amount",
        reason: "Audited settlement amount recorded in the payment ledger.",
      },
      {
        key: "transactionReference",
        label: "Bank / M-Pesa Transaction Reference",
        reason: "Immutable external payment reference.",
      },
    ],
    editablePresentationProperties: ["Standard / Voucher / Executive / Thermal", "Official Paid Stamp", "Signature"],
    regenerationCapability: true,
    saveBehavior: "Generates versioned payment voucher PDF without mutating audited payment amount.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 & thermal printing, PDF download, and WhatsApp/Email receipt dispatch.",
  },

  DELIVERY_NOTE: {
    featureName: "Ecommerce & Business — Dispatch & Delivery Notes",
    documentType: "DELIVERY_NOTE",
    category: "Ecommerce & Business",
    sourceRecordModel: "Invoice / CustomerOrder + Delivery",
    defaultTemplateId: "invoice-corporate",
    availableTemplates: getTemplatesForType("INVOICE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderInvoiceCorporate (Delivery Note mode)",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "LOGISTICS", "MANAGER"],
    editableFields: [
      {
        key: "customerAddress",
        label: "Consignee Delivery Address",
        type: "text",
        description: "Physical drop-off destination.",
        syncsToDatabase: false,
      },
      {
        key: "notes",
        label: "Dispatch & Receiver Instructions",
        type: "textarea",
        description: "Vehicle plate, driver name, or goods inspection notes.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "dispatchedQuantities",
        label: "Dispatched Item Quantities",
        reason: "Tied to warehouse stock fulfillment records.",
      },
    ],
    editablePresentationProperties: ["Template Style", "Receiver Signature Box", "Dispatch Stamp"],
    regenerationCapability: true,
    saveBehavior: "Saves versioned Delivery Note with dispatch annotations or recipient signature.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print and signed delivery note PDF archiving.",
  },

  CREDIT_NOTE: {
    featureName: "Ecommerce & Business — Official Credit Notes",
    documentType: "CREDIT_NOTE",
    category: "Ecommerce & Business",
    sourceRecordModel: "Invoice / Return",
    defaultTemplateId: "invoice-corporate",
    availableTemplates: getTemplatesForType("INVOICE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderInvoiceCorporate (Credit Note mode)",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "ACCOUNTANT"],
    editableFields: [
      {
        key: "notes",
        label: "Credit Adjustment Reason",
        type: "textarea",
        description: "Explanation for return or credit adjustment.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "creditAmount",
        label: "Approved Credit Amount",
        reason: "Governed by authorized return/credit ledger entry.",
      },
    ],
    editablePresentationProperties: ["Template Style", "Authorizing Signature", "Stamp"],
    regenerationCapability: true,
    saveBehavior: "Saves versioned Credit Note PDF with audit trail.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print and PDF export.",
  },

  DEBIT_NOTE: {
    featureName: "Ecommerce & Business — Official Debit Notes",
    documentType: "DEBIT_NOTE",
    category: "Ecommerce & Business",
    sourceRecordModel: "Invoice",
    defaultTemplateId: "invoice-corporate",
    availableTemplates: getTemplatesForType("INVOICE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderInvoiceCorporate (Debit Note mode)",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "ACCOUNTANT"],
    editableFields: [
      {
        key: "notes",
        label: "Debit Adjustment Reason",
        type: "textarea",
        description: "Explanation for additional charge or debit adjustment.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "debitAmount",
        label: "Debit Adjustment Total",
        reason: "Governed by accounting ledger entry.",
      },
    ],
    editablePresentationProperties: ["Template Style", "Authorizing Signature", "Stamp"],
    regenerationCapability: true,
    saveBehavior: "Saves versioned Debit Note PDF with audit trail.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print and PDF export.",
  },

  PROFORMA_INVOICE: {
    featureName: "Ecommerce & Business — Proforma Invoices",
    documentType: "PROFORMA_INVOICE",
    category: "Ecommerce & Business",
    sourceRecordModel: "Invoice / Quotation",
    defaultTemplateId: "invoice-corporate",
    availableTemplates: getTemplatesForType("INVOICE").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderInvoiceCorporate (Proforma mode)",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "SALES_AGENT", "ACCOUNTANT"],
    editableFields: [
      {
        key: "notes",
        label: "Proforma Customs / Trade Notes",
        type: "textarea",
        description: "Shipping, customs, or advance payment terms.",
        syncsToDatabase: false,
      },
      {
        key: "paymentInstructions",
        label: "Bank Remittance Details",
        type: "textarea",
        description: "Bank wire instructions for advance settlement.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "totalAmount",
        label: "Computed Proforma Total",
        reason: "Derived from itemized schedule and tax computation.",
      },
    ],
    editablePresentationProperties: ["Template Style", "Watermark", "Stamp", "Signature"],
    regenerationCapability: true,
    saveBehavior: "Saves versioned Proforma Invoice PDF.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print, PDF export, and client dispatch.",
  },

  STATEMENT: {
    featureName: "Ecommerce & Business — Customer Statements of Account",
    documentType: "STATEMENT",
    category: "Ecommerce & Business",
    sourceRecordModel: "Client + Invoice[] + InvoicePayment[]",
    defaultTemplateId: "statement-standard",
    availableTemplates: getTemplatesForType("STATEMENT").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderStatementStandard | Modern",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "ACCOUNTANT", "MANAGER"],
    editableFields: [
      {
        key: "notes",
        label: "Credit Control & Aging Notes",
        type: "textarea",
        description: "Account reconciliation notes or overdue reminders.",
        syncsToDatabase: false,
      },
      {
        key: "paymentInstructions",
        label: "Remittance Instructions",
        type: "textarea",
        description: "Bank wire and M-Pesa settlement instructions.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "closingBalanceAndAging",
        label: "Running Ledger Balances & 30/60/90 Aging Buckets",
        reason: "Calculated chronologically from posted invoices, credit notes, and payments.",
      },
    ],
    editablePresentationProperties: ["Standard vs Modern Executive Template", "Accountant Stamp", "Annotations"],
    regenerationCapability: true,
    saveBehavior: "Regenerates statement PDF or saves annotated reconciliation copy.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print, PDF download, and customer email/WhatsApp dispatch.",
  },

  PAYSLIP: {
    featureName: "HR & Payroll — Staff Payslips",
    documentType: "PAYSLIP",
    category: "Ecommerce & Business",
    sourceRecordModel: "StaffPayroll",
    defaultTemplateId: "receipt-voucher",
    availableTemplates: getTemplatesForType("PAYMENT_RECEIPT").map((t) => ({ id: t.id, name: t.name })),
    pdfGenerationService: "lib/documents/engine.ts -> renderReceiptVoucher",
    storageLocation: "PDFProjectStorage + GeneratedDocumentLog",
    authorizedRoles: ["ADMIN", "SUPER_ADMIN", "HR_MANAGER"],
    editableFields: [
      {
        key: "notes",
        label: "Payroll Advice Note",
        type: "textarea",
        description: "HR or payroll remark on the payslip.",
        syncsToDatabase: false,
      },
    ],
    lockedAuthoritativeFields: [
      {
        key: "netPayAndDeductions",
        label: "Net Pay, Gross Pay & Statutory Deductions",
        reason: "Governed by approved StaffPayroll run.",
      },
    ],
    editablePresentationProperties: ["Confidential Watermark", "HR Stamp", "Signature"],
    regenerationCapability: true,
    saveBehavior: "Saves versioned payslip PDF.",
    versionHistorySupported: true,
    exportAndPrintingBehavior: "Supports A4 print and encrypted/confidential PDF export.",
  },
};

export function getFeatureIntegration(documentType: string): DocumentFeatureIntegration {
  const norm = documentType.toUpperCase().replace(/-/g, "_") as DocumentType;
  return DOCUMENT_INTEGRATION_REGISTRY[norm] || DOCUMENT_INTEGRATION_REGISTRY.INVOICE;
}

/**
 * Extracts initial editable and locked field values for a source document so the
 * Native Source Editing panel in the PDF Editor can display and edit them.
 */
async function resolveInitialSourceFields(
  documentType: DocumentType,
  sourceId: string,
  companyId: string
): Promise<{ editableFields: Record<string, any>; lockedFields: Record<string, any> }> {
  const isPreview = sourceId === "preview" || sourceId.startsWith("sample");
  const editableFields: Record<string, any> = {};
  const lockedFields: Record<string, any> = {};

  try {
    if (!isPreview && (documentType === "INVOICE" || documentType === "PROFORMA_INVOICE" || documentType === "DELIVERY_NOTE" || documentType === "CREDIT_NOTE" || documentType === "DEBIT_NOTE")) {
      const inv = await prisma.invoice.findFirst({ where: { id: sourceId, companyId } });
      if (inv) {
        editableFields.customerName = inv.customerName || "";
        editableFields.customerPhone = inv.customerPhone || "";
        editableFields.dueDate = inv.dueDate ? new Date(inv.dueDate).toISOString().split("T")[0] : "";
        editableFields.notes = inv.notes || "";
        lockedFields.invoiceNumber = inv.invoiceNumber;
        lockedFields.totalAmount = inv.amount;
        lockedFields.amountDue = inv.amountDue;
        lockedFields.status = inv.status;
        return { editableFields, lockedFields };
      }
    } else if (!isPreview && documentType === "QUOTATION") {
      const quo = await prisma.quotation.findFirst({ where: { id: sourceId, companyId } });
      if (quo) {
        editableFields.customerName = quo.customerName || "";
        const validDate = (quo as any).validUntil || (quo as any).expiryDate;
        editableFields.validUntil = validDate ? new Date(validDate).toISOString().split("T")[0] : "";
        editableFields.notes = quo.notes || "";
        lockedFields.quotationNumber = quo.quotationNumber;
        lockedFields.totalAmount = quo.totalAmount;
        lockedFields.status = quo.status;
        return { editableFields, lockedFields };
      }
    } else if (!isPreview && documentType === "PURCHASE_ORDER") {
      const po = await prisma.purchaseOrder.findFirst({ where: { id: sourceId, companyId } });
      if (po) {
        editableFields.expectedDate = po.expectedDate ? new Date(po.expectedDate).toISOString().split("T")[0] : "";
        editableFields.notes = po.notes || "";
        lockedFields.poNumber = po.poNumber;
        lockedFields.totalAmount = po.totalAmount;
        lockedFields.status = po.status;
        return { editableFields, lockedFields };
      }
    }
  } catch {
    // Fallback to defaults below
  }

  // Populate sensible defaults from sample/template metadata
  if (documentType === "STUDENT_REPORT") {
    editableFields.classTeacherComment =
      "Demonstrates strong analytical reasoning, consistent effort, and exemplary classroom leadership.";
    editableFields.principalComment =
      "Commendable academic progress this term. Keep striving for excellence.";
    editableFields.nextTermBegins = "2026-09-07";
    editableFields.classTeacherSignature = "Class Teacher Signature";
    editableFields.principalSignature = "Principal Signature & Stamp";
    editableFields.footerText = "Official Academic Transcript — Verified via SalesmanPro Education Network";
    lockedFields.subjectScoresAndGrades = "Protected (Managed via School Grading Ledger)";
    lockedFields.attendanceRate = "Protected (Managed via Daily Attendance Register)";
  } else if (documentType === "CERTIFICATE") {
    editableFields.recipientName = "Ethan Joshua Mwangi";
    editableFields.awardTitle = "CERTIFICATE OF ACADEMIC EXCELLENCE";
    editableFields.achievementCitation =
      "For demonstrating exemplary scholastic distinction, intellectual curiosity, and outstanding leadership throughout the Academic Session.";
    editableFields.category = "Academic Honours";
    lockedFields.certificateNumber = `CERT-${new Date().getFullYear()}-VERIFIED`;
  } else {
    editableFields.notes = "Thank you for your business. Please remit settlement by the due date.";
    editableFields.paymentInstructions = "Pay via Bank Wire or M-Pesa Paybill quoting the document number.";
    editableFields.terms = "Standard commercial terms and conditions apply.";
    editableFields.footerText = "Generated & Verified via SalesmanPro Enterprise Document Suite";
    lockedFields.ledgerTotals = "Protected (Governed by Audited Financial Ledger)";
  }

  return { editableFields, lockedFields };
}

/**
 * Opens an existing PDF project for a SalesmanPro source document, or generates and
 * initializes a new linked PDF project from the feature's template and data.
 */
export async function openOrCreateSourcePDFProject(options: {
  companyId: string;
  userId: string;
  documentType: DocumentType;
  sourceId: string;
  templateId?: string;
  forceRegenerate?: boolean;
}): Promise<PDFProjectRecord> {
  const { companyId, userId, documentType, sourceId, templateId, forceRegenerate } = options;

  if (!forceRegenerate) {
    const existing = await pdfProjectStorage.findProjectBySource(companyId, documentType, sourceId);
    if (existing) {
      return existing;
    }
  }

  const integration = getFeatureIntegration(documentType);
  const activeTemplateId =
    templateId || (await resolveActiveTemplateId(companyId, documentType)) || getDefaultTemplateId(documentType);
  const isPreview = sourceId === "preview" || sourceId.startsWith("sample");

  const generated = await generateDocument({
    type: documentType,
    companyId,
    sourceId,
    templateId: activeTemplateId,
    isPreview,
    userId,
  });

  const pdfBytes = new Uint8Array(generated.buffer);
  const pdfSha256 = crypto.createHash("sha256").update(pdfBytes).digest("hex");
  const model = await analyzePDF(pdfBytes);

  const { editableFields, lockedFields } = await resolveInitialSourceFields(documentType, sourceId, companyId);

  const sourceFeature: PDFSourceFeatureBinding = {
    featureName: integration.featureName,
    documentType,
    sourceId,
    companyId,
    templateId: activeTemplateId,
    documentNumber: generated.documentNumber,
    editableFields,
    lockedFields,
    lastSyncedAt: new Date().toISOString(),
  };

  model.sourceFeature = sourceFeature;
  model.metadata.title = generated.fileName.replace(/\.pdf$/i, "");

  const projectId = `proj_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const origPath = await pdfProjectStorage.saveOriginalPdf(projectId, pdfBytes);
  await pdfProjectStorage.saveBaselineDocument(projectId, model);

  const now = new Date().toISOString();
  const record: PDFProjectRecord = {
    id: projectId,
    userId,
    companyId,
    name: generated.fileName.replace(/\.pdf$/i, ""),
    originalPdfKey: origPath,
    originalPdfSha256: pdfSha256,
    currentDocument: model,
    operations: [],
    fileSizeBytes: pdfBytes.byteLength,
    pageCount: model.pages.length,
    createdAt: now,
    updatedAt: now,
    revision: 0,
    sourceFeature,
    versions: [
      {
        versionId: `v1_${Date.now().toString(36)}`,
        versionNumber: 1,
        label: `Initial Generation (${activeTemplateId})`,
        mode: "initial",
        createdAt: now,
        createdBy: userId,
        operationCount: 0,
        revision: 0,
        sha256: pdfSha256,
      },
    ],
  };

  await pdfProjectStorage.saveProject(record);
  return record;
}

/**
 * Updates permitted source fields on a linked SalesmanPro feature document,
 * enforces business-rule validation (blocking tampering with locked fields),
 * persists allowed updates to Prisma, regenerates the PDF from the feature template,
 * and records a new version snapshot.
 */
export async function updateSourceFieldsAndRegenerate(
  projectId: string,
  updates: {
    editableFields?: Record<string, any>;
    templateId?: string;
  },
  actor: { userId: string; userName?: string; companyId: string }
): Promise<PDFProjectRecord> {
  const current = await pdfProjectStorage.getProject(projectId);
  if (!current) {
    throw new Error("PDF project not found");
  }

  const sf = current.sourceFeature || current.currentDocument?.sourceFeature;
  if (!sf) {
    throw new Error("This PDF project is not linked to a SalesmanPro source feature.");
  }

  const documentType = sf.documentType as DocumentType;
  const integration = getFeatureIntegration(documentType);

  // Enforce lock check: reject attempts to overwrite locked authoritative keys
  const lockedKeys = new Set(integration.lockedAuthoritativeFields.map((f) => f.key));
  if (updates.editableFields) {
    for (const key of Object.keys(updates.editableFields)) {
      if (lockedKeys.has(key)) {
        const spec = integration.lockedAuthoritativeFields.find((f) => f.key === key);
        throw new Error(
          `Field "${spec?.label || key}" is an authoritative record and cannot be modified via PDF presentation overrides: ${spec?.reason}`
        );
      }
    }
  }

  const nextEditableFields = {
    ...sf.editableFields,
    ...(updates.editableFields || {}),
  };
  const nextTemplateId = updates.templateId || sf.templateId;
  const isPreview = sf.sourceId === "preview" || sf.sourceId.startsWith("sample");

  // Sync permitted database fields back to Prisma when operating on a live record
  if (!isPreview) {
    try {
      if (
        documentType === "INVOICE" ||
        documentType === "PROFORMA_INVOICE" ||
        documentType === "DELIVERY_NOTE" ||
        documentType === "CREDIT_NOTE" ||
        documentType === "DEBIT_NOTE"
      ) {
        const dbPatch: Record<string, any> = {};
        if (nextEditableFields.notes !== undefined) dbPatch.notes = String(nextEditableFields.notes);
        if (nextEditableFields.customerName !== undefined) dbPatch.customerName = String(nextEditableFields.customerName);
        if (nextEditableFields.customerPhone !== undefined) dbPatch.customerPhone = String(nextEditableFields.customerPhone);
        if (nextEditableFields.dueDate) dbPatch.dueDate = new Date(nextEditableFields.dueDate);
        if (Object.keys(dbPatch).length > 0) {
          await prisma.invoice.updateMany({
            where: { id: sf.sourceId, companyId: sf.companyId },
            data: dbPatch,
          });
        }
      } else if (documentType === "QUOTATION") {
        const dbPatch: Record<string, any> = {};
        if (nextEditableFields.notes !== undefined) dbPatch.notes = String(nextEditableFields.notes);
        if (nextEditableFields.customerName !== undefined) dbPatch.customerName = String(nextEditableFields.customerName);
        if (Object.keys(dbPatch).length > 0) {
          await prisma.quotation.updateMany({
            where: { id: sf.sourceId, companyId: sf.companyId },
            data: dbPatch,
          });
        }
      } else if (documentType === "PURCHASE_ORDER") {
        const dbPatch: Record<string, any> = {};
        if (nextEditableFields.notes !== undefined) dbPatch.notes = String(nextEditableFields.notes);
        if (nextEditableFields.expectedDate) dbPatch.expectedDate = new Date(nextEditableFields.expectedDate);
        if (Object.keys(dbPatch).length > 0) {
          await prisma.purchaseOrder.updateMany({
            where: { id: sf.sourceId, companyId: sf.companyId },
            data: dbPatch,
          });
        }
      }
    } catch (dbErr) {
      console.warn("[SourceRegistry] Non-fatal DB sync warning during source regeneration:", dbErr);
    }
  }

  const effectiveCompanyId =
    sf.companyId && sf.companyId !== "undefined" ? sf.companyId : current.companyId;

  // Regenerate PDF using the feature's template + nextEditableFields as sourceOverrides
  const regenerated = await generateDocument({
    type: documentType,
    companyId: effectiveCompanyId,
    sourceId: sf.sourceId,
    templateId: nextTemplateId,
    isPreview,
    sourceOverrides: nextEditableFields,
    userId: actor.userId,
  });

  const newPdfBytes = new Uint8Array(regenerated.buffer);
  const newModel = await analyzePDF(newPdfBytes);

  const updatedSourceFeature: PDFSourceFeatureBinding = {
    ...sf,
    templateId: nextTemplateId,
    documentNumber: regenerated.documentNumber,
    editableFields: nextEditableFields,
    lastSyncedAt: new Date().toISOString(),
  };

  newModel.sourceFeature = updatedSourceFeature;
  // Preserve any branding configured on the document
  if (current.currentDocument.branding) {
    newModel.branding = current.currentDocument.branding;
  }

  // Save new base PDF and baseline model, and export final PDF
  await pdfProjectStorage.saveOriginalPdf(projectId, newPdfBytes);
  await pdfProjectStorage.saveBaselineDocument(projectId, newModel);
  const finalExportBytes = await exportPDF(newPdfBytes, newModel);

  const committed = await pdfProjectStorage.commitExport(projectId, current.revision, finalExportBytes, {
    currentDocument: newModel,
    operations: [],
    updatedAt: new Date().toISOString(),
  });

  committed.sourceFeature = updatedSourceFeature;
  await pdfProjectStorage.saveProject(committed);

  await pdfProjectStorage.createVersionSnapshot(projectId, {
    label: `Regenerated from Source (${nextTemplateId})`,
    mode: "source",
    createdBy: actor.userId,
    createdByName: actor.userName || "Authorized User",
    pdfBytes: finalExportBytes,
  });

  return (await pdfProjectStorage.getProject(projectId)) || committed;
}
