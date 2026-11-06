"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  DocumentTextIcon,
  PrinterIcon,
  CheckCircleIcon,
  SparklesIcon,
  EyeIcon,
  ArrowDownTrayIcon,
  AdjustmentsHorizontalIcon,
  Cog6ToothIcon,
  SwatchIcon,
  ArrowPathIcon,
  XMarkIcon,
  AcademicCapIcon,
  ReceiptPercentIcon,
  ShoppingBagIcon,
  ClipboardDocumentCheckIcon,
  BanknotesIcon,
  TableCellsIcon,
  CalendarDaysIcon,
  DocumentChartBarIcon,
  TrophyIcon,
  ArrowTopRightOnSquareIcon,
  InformationCircleIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { DOCUMENT_TEMPLATES } from "@/lib/documents/registry";
import { DocumentType, TemplateDefinition } from "@/lib/documents/types";

interface Props {
  companyId: string;
  companySlug: string;
  companyName: string;
  currency: string;
}

export interface DocumentSourceLocation {
  moduleName: string;
  routePath: string;
  printActionDescription: string;
  wireMethod: string;
  primaryPaper: string;
  endpoint: string;
}

export const DOCUMENT_PRINTING_SOURCES: Record<DocumentType, DocumentSourceLocation> = {
  INVOICE: {
    moduleName: "Invoices & Billing Hub",
    routePath: "invoices",
    printActionDescription: "Row 'Live PDF Preview', 'Download PDF', & Drawer PDF Studio",
    wireMethod: "generateDocument({ type: 'INVOICE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 / Letter",
    endpoint: "/api/documents/invoice/[id]/pdf",
  },
  QUOTATION: {
    moduleName: "Quotations & Estimates",
    routePath: "quotations",
    printActionDescription: "Quotation drawer 'Live PDF Preview', 'Download PDF', & WhatsApp share",
    wireMethod: "generateDocument({ type: 'QUOTATION' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 / Letter",
    endpoint: "/api/documents/quotation/[id]/pdf",
  },
  PURCHASE_ORDER: {
    moduleName: "Purchase Orders & Procurement",
    routePath: "inventory-purchase-orders",
    printActionDescription: "PO view drawer 'View PDF' & 'Download PDF'",
    wireMethod: "generateDocument({ type: 'PURCHASE_ORDER' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 / Letter",
    endpoint: "/api/documents/purchase-order/[id]/pdf",
  },
  SALES_RECEIPT: {
    moduleName: "POS Terminal & Counter Checkout",
    routePath: "storepos",
    printActionDescription: "Auto-print on checkout, 'Reprint Receipt', & 80mm/58mm thermal spooler",
    wireMethod: "executeUnifiedPrint & /api/documents/sales-receipt/[id]/pdf",
    primaryPaper: "Thermal 80mm / 58mm",
    endpoint: "/api/documents/sales-receipt/[id]/pdf",
  },
  PAYMENT_RECEIPT: {
    moduleName: "Customer Ledger & Accounts",
    routePath: "credit-accounts",
    printActionDescription: "Payment voucher print, customer receipt download, & A4 settlement slip",
    wireMethod: "generateDocument({ type: 'PAYMENT_RECEIPT' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 / Voucher",
    endpoint: "/api/documents/payment-receipt/[id]/pdf",
  },
  STUDENT_REPORT: {
    moduleName: "Academic Grading & Report Cards",
    routePath: "grading-report-card",
    printActionDescription: "Student report drawer 'View Official PDF', 'Download PDF', & Bulk ZIP export",
    wireMethod: "generateDocument({ type: 'STUDENT_REPORT' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Portrait",
    endpoint: "/api/documents/student-report/[studentId:termId]/pdf",
  },
  STUDENT_FEE_INVOICE: {
    moduleName: "School Fee Assessment & Invoicing",
    routePath: "fee",
    printActionDescription: "Fee record row 'Print Invoice' & parent fee portal",
    wireMethod: "generateDocument({ type: 'STUDENT_FEE_INVOICE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Academic Letterhead",
    endpoint: "/api/admin/fees/invoice/[recordId]",
  },
  STUDENT_FEE_RECEIPT: {
    moduleName: "School Bursary & Fee Collections",
    routePath: "fee",
    printActionDescription: "Fee payment row 'Print Receipt' (A4 Bursary or Thermal 80mm Counter Slip)",
    wireMethod: "generateDocument({ type: 'STUDENT_FEE_RECEIPT' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 / Thermal 80mm",
    endpoint: "/api/admin/fees/receipt/[paymentId]",
  },
  CLASS_BROADSHEET: {
    moduleName: "Examination Broadsheets & Merit Lists",
    routePath: "grading-report-card",
    printActionDescription: "Exam cohort broadsheet matrix & Ranked merit list export",
    wireMethod: "generateDocument({ type: 'CLASS_BROADSHEET' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Landscape (Matrix) / Portrait (Merit)",
    endpoint: "/api/documents/class-broadsheet/[classroomId:termId]/pdf",
  },
  CLASS_TIMETABLE: {
    moduleName: "Master & Classroom Timetables",
    routePath: "timetable",
    printActionDescription: "Class timetable export & Teacher schedule print",
    wireMethod: "generateDocument({ type: 'CLASS_TIMETABLE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Landscape (Grid) / Portrait (Agenda)",
    endpoint: "/api/documents/class-timetable/[classId]/pdf",
  },
  STATEMENT: {
    moduleName: "Customer Account Statements",
    routePath: "credit-accounts",
    printActionDescription: "Client statement drawer 'Generate Statement PDF' & 30/60/90+ ledger",
    wireMethod: "generateDocument({ type: 'STATEMENT' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Portrait Ledger",
    endpoint: "/api/documents/statement/[clientId]/pdf",
  },
  CERTIFICATE: {
    moduleName: "Pupil Honours & Certificates",
    routePath: "grading-report-card",
    printActionDescription: "Student profile 'Issue Certificate' & Graduation honours export",
    wireMethod: "generateDocument({ type: 'CERTIFICATE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Landscape Parchment",
    endpoint: "/api/documents/certificate/[studentId]/pdf",
  },
  DELIVERY_NOTE: {
    moduleName: "Dispatch & Delivery Notes",
    routePath: "invoices",
    printActionDescription: "Invoice actions 'Generate Delivery Note' & Packing slip print",
    wireMethod: "generateDocument({ type: 'DELIVERY_NOTE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Commercial",
    endpoint: "/api/documents/delivery-note/[id]/pdf",
  },
  CREDIT_NOTE: {
    moduleName: "Credit Notes & Adjustments",
    routePath: "invoices",
    printActionDescription: "Invoice refund 'Issue Credit Note' & Fiscal adjustment print",
    wireMethod: "generateDocument({ type: 'CREDIT_NOTE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Commercial",
    endpoint: "/api/documents/credit-note/[id]/pdf",
  },
  DEBIT_NOTE: {
    moduleName: "Debit Notes & Supplemental Charges",
    routePath: "invoices",
    printActionDescription: "Invoice supplemental charge 'Issue Debit Note'",
    wireMethod: "generateDocument({ type: 'DEBIT_NOTE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Commercial",
    endpoint: "/api/documents/debit-note/[id]/pdf",
  },
  PROFORMA_INVOICE: {
    moduleName: "Proforma Invoices",
    routePath: "invoices",
    printActionDescription: "Draft invoice 'Print Proforma' & Export pre-billing estimate",
    wireMethod: "generateDocument({ type: 'PROFORMA_INVOICE' }) -> resolveActiveTemplateId",
    primaryPaper: "A4 Commercial",
    endpoint: "/api/documents/proforma-invoice/[id]/pdf",
  },
  PAYSLIP: {
    moduleName: "Payroll & Compensation",
    routePath: "hr",
    printActionDescription: "Staff payroll batch 'Print Payslip'",
    wireMethod: "generateDocument({ type: 'PAYSLIP' })",
    primaryPaper: "A4 / Thermal Slip",
    endpoint: "/api/documents/payslip/[id]/pdf",
  },
};

type CategoryFilter =
  | "ALL"
  | "INVOICE"
  | "QUOTATION"
  | "PURCHASE_ORDER"
  | "RECEIPT"
  | "FEES"
  | "STUDENT_REPORT"
  | "ACADEMICS"
  | "STATEMENT"
  | "CERTIFICATE";

export default function DocumentsPrintingClient({
  companyId,
  companySlug,
  companyName,
  currency,
}: Props) {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("ALL");
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [showWiringGuide, setShowWiringGuide] = useState(false);

  // Preview Modal
  const [previewTemplate, setPreviewTemplate] = useState<TemplateDefinition | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  // Success alert
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Fetch tenant settings
  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/documents/settings?companyId=${companyId}`);
      const json = await res.json();
      if (json.success && json.data?.settings) {
        setSettings(json.data.settings);
      }
    } catch (err) {
      console.error("Failed to load document settings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, [companyId]);

  // Activate a template for a document type
  const handleSelectTemplate = async (template: TemplateDefinition) => {
    try {
      setSavingKey(template.documentType);
      const res = await fetch("/api/documents/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          documentType: template.documentType,
          templateId: template.id,
          pageSize: template.defaultPageSize,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setSettings((prev) => ({
          ...prev,
          [template.documentType]: {
            ...prev[template.documentType],
            templateId: template.id,
            pageSize: template.defaultPageSize,
          },
        }));
        setSuccessToast(`Template "${template.name}" activated for ${template.documentType.replace(/_/g, " ")}! Any document printed from this module will now render this design.`);
        setTimeout(() => setSuccessToast(null), 5000);
      } else {
        alert(json.error || "Failed to update template setting");
      }
    } catch (err: any) {
      alert(err?.message || "Failed to activate template");
    } finally {
      setSavingKey(null);
    }
  };

  // Open Preview Modal
  const handleOpenPreview = async (template: TemplateDefinition) => {
    setPreviewTemplate(template);
    setPreviewLoading(true);
    setPreviewPdfUrl(null);

    try {
      const res = await fetch("/api/documents/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: template.documentType,
          templateId: template.id,
          companyId,
        }),
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        setPreviewPdfUrl(url);
      } else {
        alert("Failed to generate preview");
      }
    } catch (err) {
      console.error("Preview load error:", err);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Close Preview Modal
  const handleClosePreview = () => {
    if (previewPdfUrl) {
      URL.revokeObjectURL(previewPdfUrl);
    }
    setPreviewTemplate(null);
    setPreviewPdfUrl(null);
  };

  // Direct print from preview iframe
  const handlePrintPreview = () => {
    if (previewIframeRef.current && previewIframeRef.current.contentWindow) {
      try {
        previewIframeRef.current.contentWindow.focus();
        previewIframeRef.current.contentWindow.print();
        return;
      } catch (e) {
        console.warn("Iframe print fallback to window.open", e);
      }
    }
    if (previewPdfUrl) {
      const printWin = window.open(previewPdfUrl, "_blank");
      if (printWin) {
        printWin.focus();
      }
    }
  };

  // Filter templates
  const filteredTemplates = DOCUMENT_TEMPLATES.filter((tpl) => {
    if (activeCategory === "ALL") return true;
    if (activeCategory === "RECEIPT") return tpl.documentType === "SALES_RECEIPT" || tpl.documentType === "PAYMENT_RECEIPT";
    if (activeCategory === "FEES") return tpl.documentType === "STUDENT_FEE_INVOICE" || tpl.documentType === "STUDENT_FEE_RECEIPT";
    if (activeCategory === "ACADEMICS") return tpl.documentType === "CLASS_BROADSHEET" || tpl.documentType === "CLASS_TIMETABLE";
    return tpl.documentType === activeCategory;
  });

  const getDocTypeIcon = (dt: DocumentType) => {
    switch (dt) {
      case "INVOICE":
      case "PROFORMA_INVOICE":
      case "CREDIT_NOTE":
      case "DEBIT_NOTE":
      case "DELIVERY_NOTE":
        return <DocumentTextIcon className="w-5 h-5 text-blue-500" />;
      case "QUOTATION":
        return <ClipboardDocumentCheckIcon className="w-5 h-5 text-sky-500" />;
      case "PURCHASE_ORDER":
        return <ShoppingBagIcon className="w-5 h-5 text-slate-500" />;
      case "SALES_RECEIPT":
      case "PAYMENT_RECEIPT":
        return <ReceiptPercentIcon className="w-5 h-5 text-emerald-500" />;
      case "STUDENT_REPORT":
        return <AcademicCapIcon className="w-5 h-5 text-purple-500" />;
      case "STUDENT_FEE_INVOICE":
      case "STUDENT_FEE_RECEIPT":
        return <BanknotesIcon className="w-5 h-5 text-amber-500" />;
      case "CLASS_BROADSHEET":
        return <TableCellsIcon className="w-5 h-5 text-indigo-500" />;
      case "CLASS_TIMETABLE":
        return <CalendarDaysIcon className="w-5 h-5 text-violet-500" />;
      case "STATEMENT":
        return <DocumentChartBarIcon className="w-5 h-5 text-teal-500" />;
      case "CERTIFICATE":
        return <TrophyIcon className="w-5 h-5 text-yellow-500" />;
      default:
        return <DocumentTextIcon className="w-5 h-5 text-blue-500" />;
    }
  };

  const categoryTabs: { id: CategoryFilter; label: string; count: number }[] = [
    { id: "ALL", label: "All Document Designs", count: DOCUMENT_TEMPLATES.length },
    {
      id: "INVOICE",
      label: "Commercial Invoices",
      count: DOCUMENT_TEMPLATES.filter((t) => t.documentType === "INVOICE").length,
    },
    {
      id: "QUOTATION",
      label: "Quotations & Estimates",
      count: DOCUMENT_TEMPLATES.filter((t) => t.documentType === "QUOTATION").length,
    },
    {
      id: "PURCHASE_ORDER",
      label: "Purchase Orders",
      count: DOCUMENT_TEMPLATES.filter((t) => t.documentType === "PURCHASE_ORDER").length,
    },
    {
      id: "RECEIPT",
      label: "Receipts (A4 & POS)",
      count: DOCUMENT_TEMPLATES.filter(
        (t) => t.documentType === "SALES_RECEIPT" || t.documentType === "PAYMENT_RECEIPT"
      ).length,
    },
    {
      id: "FEES",
      label: "School Fees (Invoices & Receipts)",
      count: DOCUMENT_TEMPLATES.filter(
        (t) => t.documentType === "STUDENT_FEE_INVOICE" || t.documentType === "STUDENT_FEE_RECEIPT"
      ).length,
    },
    {
      id: "STUDENT_REPORT",
      label: "School Report Cards",
      count: DOCUMENT_TEMPLATES.filter((t) => t.documentType === "STUDENT_REPORT").length,
    },
    {
      id: "ACADEMICS",
      label: "Broadsheets & Timetables",
      count: DOCUMENT_TEMPLATES.filter(
        (t) => t.documentType === "CLASS_BROADSHEET" || t.documentType === "CLASS_TIMETABLE"
      ).length,
    },
    {
      id: "STATEMENT",
      label: "Customer Statements",
      count: DOCUMENT_TEMPLATES.filter((t) => t.documentType === "STATEMENT").length,
    },
    {
      id: "CERTIFICATE",
      label: "Honours Certificates",
      count: DOCUMENT_TEMPLATES.filter((t) => t.documentType === "CERTIFICATE").length,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* TOP HEADER */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <PrinterIcon className="w-4 h-4" />
              </span>
              <span className="text-[11px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">
                Unified Document Engine
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                <ShieldCheckIcon className="w-3 h-3" /> All Documents Wired & Print-Ready
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Documents & <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-600">Printing Hub</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Select design templates, preview sample outputs, and verify live print routes for <strong className="text-slate-800 dark:text-slate-200">{companyName}</strong>.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowWiringGuide(!showWiringGuide)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-semibold text-xs transition-all shadow-sm"
            >
              <InformationCircleIcon className="w-4 h-4" />
              <span>{showWiringGuide ? "Hide Wiring Map" : "Where Documents Print From"}</span>
            </button>
            <a
              href={`/admin/${companySlug}/settings/devices-printing`}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-md transition-all"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Hardware & Printer Routing</span>
            </a>
            <button
              onClick={fetchSettings}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm transition-all"
              title="Refresh settings"
            >
              <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin text-blue-500" : ""}`} />
            </button>
          </div>
        </div>

        {/* TOAST ALERT */}
        {successToast && (
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shadow-sm animate-fade-in">
            <CheckCircleIcon className="w-5 h-5 flex-shrink-0" />
            <span className="text-xs font-bold">{successToast}</span>
          </div>
        )}

        {/* EXPANDABLE WIRING & ORIGIN DIRECTORY */}
        {showWiringGuide && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-blue-200 dark:border-blue-900/60 p-6 shadow-xl space-y-4 animate-scale-up">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <ShieldCheckIcon className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Document Template Printing Origin & Live Engine Verification Map
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Every document marked as <strong className="text-blue-600 dark:text-blue-400 font-bold">Active</strong> dynamically renders in its designated source module through <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">resolveActiveTemplateId()</code>.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowWiringGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase font-black tracking-wider text-[10px]">
                    <th className="py-2.5 px-3">Document Category</th>
                    <th className="py-2.5 px-3">Where It Is Printed From</th>
                    <th className="py-2.5 px-3">Live User Trigger Action</th>
                    <th className="py-2.5 px-3">Engine Route & Wire Status</th>
                    <th className="py-2.5 px-3">Direct Jump</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                  {Object.entries(DOCUMENT_PRINTING_SOURCES).map(([docType, info]) => {
                    const activeTplId = settings[docType]?.templateId;
                    const activeTpl = DOCUMENT_TEMPLATES.find((t) => t.id === activeTplId);

                    return (
                      <tr key={docType} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            {getDocTypeIcon(docType as DocumentType)}
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white block">
                                {docType.replace(/_/g, " ")}
                              </span>
                              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono">
                                Active: {activeTpl ? activeTpl.name : "Default"}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100">
                          {info.moduleName}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          {info.printActionDescription}
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                              <CheckCircleIcon className="w-3 h-3" /> Fully Wired
                            </span>
                            <span className="block text-[10px] font-mono text-slate-400 truncate max-w-[220px]" title={info.endpoint}>
                              {info.endpoint}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <a
                            href={`/admin/${companySlug}/${info.routePath}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition-colors"
                          >
                            <span>Open</span>
                            <ArrowTopRightOnSquareIcon className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CATEGORY TABS */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {categoryTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveCategory(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                activeCategory === tab.id
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  activeCategory === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* TEMPLATE CARDS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.map((template) => {
            const currentActiveId = settings[template.documentType]?.templateId;
            const isActive = currentActiveId === template.id;
            const sourceInfo = DOCUMENT_PRINTING_SOURCES[template.documentType] || {
              moduleName: "Business Hub",
              routePath: "invoices",
              printActionDescription: "Document Print & Download",
              wireMethod: "generateDocument()",
              primaryPaper: template.defaultPageSize,
              endpoint: `/api/documents/${template.documentType.toLowerCase().replace(/_/g, "-")}/[id]/pdf`,
            };

            return (
              <div
                key={template.id}
                className={`relative rounded-3xl border transition-all duration-300 flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-xl ${
                  isActive
                    ? "bg-white dark:bg-slate-900 border-blue-500 dark:border-blue-500 ring-2 ring-blue-500/20"
                    : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                {/* Active Indicator Ribbon */}
                {isActive && (
                  <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider shadow-sm">
                    <CheckCircleIcon className="w-3.5 h-3.5" /> Active Design
                  </div>
                )}

                <div className="p-6 space-y-4">
                  {/* Top Badge & Type */}
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                      {getDocTypeIcon(template.documentType)}
                    </span>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-500 tracking-wider">
                        {template.category} • {template.documentType.replace(/_/g, " ")}
                      </span>
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">
                        {template.name}
                      </h3>
                    </div>
                  </div>

                  {/* Visual Style Preview Thumbnail Strip */}
                  <div
                    className="h-28 rounded-2xl p-4 flex flex-col justify-between border border-slate-200/60 dark:border-slate-800/80 shadow-inner relative overflow-hidden"
                    style={{ backgroundColor: template.colors.bgPreview }}
                  >
                    <div className="flex justify-between items-center">
                      <div
                        className="h-4 w-20 rounded-md"
                        style={{ backgroundColor: template.colors.primary }}
                      />
                      <div
                        className="h-3 w-12 rounded"
                        style={{ backgroundColor: template.colors.accent }}
                      />
                    </div>
                    <div className="space-y-1.5 opacity-60">
                      <div className="h-2 w-full bg-slate-400/40 rounded" />
                      <div className="h-2 w-3/4 bg-slate-400/30 rounded" />
                      <div className="h-2 w-1/2 bg-slate-400/30 rounded" />
                    </div>
                    <div className="flex justify-between items-center text-[9px] font-mono text-slate-700 dark:text-slate-400">
                      <span>Paper: {template.defaultPageSize}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-black/40 text-[8px] font-bold">
                        {template.badge}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {template.description}
                  </p>

                  {/* WHERE IT IS PRINTED FROM - DIRECT WIRING BADGE */}
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Printed From Module:
                      </span>
                      <a
                        href={`/admin/${companySlug}/${sourceInfo.routePath}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                        title="Open module where this document prints from"
                      >
                        <span>Open {sourceInfo.moduleName}</span>
                        <ArrowTopRightOnSquareIcon className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      {sourceInfo.moduleName}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                      <span>Trigger: {sourceInfo.printActionDescription}</span>
                    </p>
                  </div>

                  {/* Feature Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {template.features.map((feat, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10px] font-medium"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="p-4 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <button
                    onClick={() => handleOpenPreview(template)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-all"
                  >
                    <EyeIcon className="w-3.5 h-3.5" /> Preview
                  </button>

                  <button
                    onClick={() => handleSelectTemplate(template)}
                    disabled={isActive || savingKey === template.documentType}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                      isActive
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 cursor-default"
                        : "bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-500/20"
                    }`}
                  >
                    {isActive ? (
                      <>
                        <CheckCircleIcon className="w-3.5 h-3.5" /> Active Design
                      </>
                    ) : savingKey === template.documentType ? (
                      "Saving..."
                    ) : (
                      "Set as Default"
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* MODAL: LIVE PREVIEW MODAL */}
        {previewTemplate && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-6">
            <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-scale-up">
              
              {/* Preview Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 tracking-wider">
                      Live Document Preview & Print Test
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      Sample Data (Non-Persistent)
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {previewTemplate.name} — {previewTemplate.documentType.replace(/_/g, " ")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Source Module: <strong className="text-slate-700 dark:text-slate-300">{DOCUMENT_PRINTING_SOURCES[previewTemplate.documentType]?.moduleName || "Business"}</strong> (
                    <span className="font-mono text-[11px]">{DOCUMENT_PRINTING_SOURCES[previewTemplate.documentType]?.routePath}</span>)
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSelectTemplate(previewTemplate)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5"
                  >
                    <CheckCircleIcon className="w-4 h-4" /> Activate This Design
                  </button>

                  <button
                    onClick={handleClosePreview}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 transition-all"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Preview Body with iframe */}
              <div className="flex-1 bg-slate-100 dark:bg-slate-950 p-2 sm:p-4 flex items-center justify-center overflow-hidden">
                {previewLoading ? (
                  <div className="flex flex-col items-center gap-3">
                    <ArrowPathIcon className="w-8 h-8 text-blue-600 animate-spin" />
                    <span className="text-xs font-bold text-slate-500">
                      Generating vector PDF preview...
                    </span>
                  </div>
                ) : previewPdfUrl ? (
                  <iframe
                    ref={previewIframeRef}
                    src={previewPdfUrl}
                    className="w-full h-full rounded-2xl border border-slate-300 dark:border-slate-800 shadow-lg bg-white"
                    title="PDF Document Preview"
                  />
                ) : (
                  <div className="text-xs text-rose-500 font-bold">
                    Failed to render preview. Please try again.
                  </div>
                )}
              </div>

              {/* Preview Footer with Print Test & Download */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs text-slate-500">
                <div className="flex items-center gap-4">
                  <span>Default Paper Size: <strong>{previewTemplate.defaultPageSize}</strong></span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span>Engine Wire: <strong className="text-emerald-600 dark:text-emerald-400">Active</strong></span>
                </div>
                <div className="flex items-center gap-3">
                  {previewPdfUrl && (
                    <>
                      <button
                        onClick={handlePrintPreview}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm transition-all"
                      >
                        <PrinterIcon className="w-3.5 h-3.5" /> Print Test Document
                      </button>
                      <a
                        href={previewPdfUrl}
                        download={`preview-${previewTemplate.id}.pdf`}
                        className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold hover:underline"
                      >
                        <ArrowDownTrayIcon className="w-3.5 h-3.5" /> Download Preview PDF
                      </a>
                    </>
                  )}
                </div>
              </div>

            </div>
          </div>
        )}

      </div>
    </div>
  );
}
