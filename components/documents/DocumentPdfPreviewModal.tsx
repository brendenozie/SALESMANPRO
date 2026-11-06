"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  XMarkIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  MagnifyingGlassPlusIcon,
  MagnifyingGlassMinusIcon,
  ArrowPathIcon,
  SwatchIcon,
  DocumentCheckIcon,
  PencilSquareIcon,
  ArrowTopRightOnSquareIcon,
} from "@heroicons/react/24/outline";
import { DocumentType } from "@/lib/documents/types";
import { getTemplatesForType, getDefaultTemplateId } from "@/lib/documents/registry";
import {
  detectPlatform,
  executeUnifiedPrint,
  NormalizedPrintPayload,
  resolvePrinterAssignment,
  renderA4CommercialDocumentHtml,
  PrinterAssignmentResult,
  PrintingAction,
} from "@/lib/printing/unifiedPrintClient";

interface DocumentPdfPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentType: DocumentType;
  documentId: string;
  documentNumber: string;
  companySlug: string;
  companyId: string;
  initialTemplateId?: string;
  initialDocumentData?: any;
  onTemplateChange?: (newTemplateId: string) => void;
}

export default function DocumentPdfPreviewModal({
  isOpen,
  onClose,
  documentType,
  documentId,
  documentNumber,
  companySlug,
  companyId,
  initialTemplateId,
  initialDocumentData,
  onTemplateChange,
}: DocumentPdfPreviewModalProps) {
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplateId || getDefaultTemplateId(documentType)
  );

  // Sync with active template configured in Document Settings
  useEffect(() => {
    if (!isOpen || initialTemplateId || !companyId) return;
    fetch(`/api/documents/settings?companyId=${companyId}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data?.settings?.[documentType]?.templateId) {
          setSelectedTemplateId(json.data.settings[documentType].templateId);
        }
      })
      .catch((err) => console.warn("Failed to load active template setting:", err));
  }, [isOpen, companyId, documentType, initialTemplateId]);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [assignedPrinter, setAssignedPrinter] = useState<PrinterAssignmentResult | null>(null);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [forceOriginal, setForceOriginal] = useState<boolean>(false);
  const [isServingEditedProject, setIsServingEditedProject] = useState<boolean>(false);
  const [linkedProjectId, setLinkedProjectId] = useState<string | null>(null);

  const activeBlobUrlRef = useRef<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const availableTemplates = getTemplatesForType(documentType);

  const targetActionKey: PrintingAction =
    documentType === "INVOICE"
      ? "CUSTOMER_INVOICE"
      : documentType === "QUOTATION"
      ? "CUSTOMER_QUOTATION"
      : documentType === "STUDENT_REPORT" ||
        documentType === "CLASS_BROADSHEET" ||
        documentType === "CLASS_TIMETABLE" ||
        documentType === "CERTIFICATE"
      ? "STUDENT_REPORT"
      : "POS_RECEIPT";

  useEffect(() => {
    if (!isOpen || !companyId) return;
    resolvePrinterAssignment(companyId, targetActionKey).then((assignment) => {
      setAssignedPrinter(assignment);
    });
  }, [isOpen, companyId, targetActionKey]);

  useEffect(() => {
    if (!isOpen) {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
      setPdfBlobUrl(null);
      return;
    }

    let isSubscribed = true;
    setLoading(true);
    setError(null);

    const fetchPdf = async () => {
      try {
        const queryParams = new URLSearchParams({
          templateId: selectedTemplateId,
          companyId,
        });
        if (forceOriginal) {
          queryParams.set("original", "true");
        }

        const res = await fetch(
          `/api/documents/${documentType.toLowerCase().replace(/_/g, "-")}/${documentId}/pdf?${queryParams.toString()}`
        );
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP ${res.status}: Failed to generate document PDF`);
        }

        const sourceModeHeader = res.headers.get("X-PDF-Source-Mode");
        const projIdHeader = res.headers.get("X-PDF-Project-Id");
        if (isSubscribed) {
          setIsServingEditedProject(sourceModeHeader === "edited-project");
          if (projIdHeader) setLinkedProjectId(projIdHeader);
        }

        const blob = await res.blob();
        if (!isSubscribed) return;

        if (activeBlobUrlRef.current) {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        }

        const url = URL.createObjectURL(blob);
        activeBlobUrlRef.current = url;
        setPdfBlobUrl(url);
      } catch (err: any) {
        if (!isSubscribed) return;
        console.error("PDF Preview Fetch Error:", err);
        setError(err.message || "Failed to load document PDF preview.");
      } finally {
        if (isSubscribed) setLoading(false);
      }
    };

    fetchPdf();

    return () => {
      isSubscribed = false;
    };
  }, [isOpen, documentType, documentId, selectedTemplateId, companyId, forceOriginal]);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setForceOriginal(true);
    if (onTemplateChange) {
      onTemplateChange(templateId);
    }
  };

  const handleOpenInPdfEditor = () => {
    const params = new URLSearchParams({
      sourceType: documentType,
      sourceId: documentId,
      templateId: selectedTemplateId,
    });
    window.location.href = `/admin/${companySlug}/pdf-editor?${params.toString()}`;
  };

  const handlePrint = async () => {
    setIsPrinting(true);
    try {
      const platform = detectPlatform();

      let items: any[] = [];
      let totals = { subtotal: 0, discount: 0, tax: 0, total: 0, currency: "KES" };
      let customer: any = { name: "Valued Customer" };
      let fiscalDetails: any = null;

      if (initialDocumentData) {
        customer = {
          name:
            initialDocumentData.customerName ||
            initialDocumentData.customer?.name ||
            "Valued Customer",
          email: initialDocumentData.customerEmail || initialDocumentData.customer?.email,
          phone: initialDocumentData.customerPhone || initialDocumentData.customer?.phone,
          address:
            initialDocumentData.customerAddress ||
            initialDocumentData.billingAddress ||
            initialDocumentData.customer?.address,
        };

        if (Array.isArray(initialDocumentData.items)) {
          items = initialDocumentData.items.map((it: any) => ({
            id: it.id || it.productId,
            name: it.description || it.name || "Item",
            sku: it.sku || (it.productId ? `PROD-${it.productId.slice(-6)}` : undefined),
            quantity: Number(it.quantity) || 1,
            price: Number(it.unitPrice || it.price) || 0,
            discount: Number(it.discount) || 0,
            total: Number(
              it.totalPrice ||
                it.total ||
                Number(it.quantity || 1) * Number(it.unitPrice || it.price || 0)
            ),
            notes: it.notes,
          }));
        }

        const subtotal =
          Number(
            initialDocumentData.subtotal ||
              initialDocumentData.amount ||
              initialDocumentData.totalAmount
          ) || 0;
        const total =
          Number(
            initialDocumentData.totalAmount ||
              initialDocumentData.amount ||
              initialDocumentData.total
          ) || subtotal;
        const tax =
          Number(initialDocumentData.taxAmount || initialDocumentData.tax) ||
          Math.round(subtotal * 0.16);
        const discount =
          Number(initialDocumentData.discount || initialDocumentData.discountAmount) || 0;
        const currency = initialDocumentData.currency || "KES";

        totals = { subtotal, discount, tax, total, currency };

        if (initialDocumentData.fiscalDetails || initialDocumentData.kraPin) {
          fiscalDetails = initialDocumentData.fiscalDetails || {
            taxpayerPin: initialDocumentData.kraPin,
            controlCode: initialDocumentData.kraControlCode,
            deviceId: initialDocumentData.kraDeviceId,
            qrCodeUrl: initialDocumentData.kraQrCodeUrl,
          };
        }
      }

      const targetPrinterId =
        assignedPrinter?.printerAddress ||
        assignedPrinter?.printerName ||
        assignedPrinter?.printerId ||
        undefined;

      const payload: NormalizedPrintPayload = {
        protocolVersion: 1,
        jobId: `doc_${documentType}_${documentId}_${Date.now()}`,
        actionKey: targetActionKey,
        documentType,
        documentId,
        companyId,
        targetPrinterId,
        createdAt: new Date().toISOString(),
        document: {
          number: documentNumber,
          date: new Date().toISOString(),
          customer,
          items,
          totals,
          fiscalDetails,
          footer:
            initialDocumentData?.notes ||
            initialDocumentData?.terms ||
            "Thank you for your business!",
        },
      };

      const a4Html = renderA4CommercialDocumentHtml(payload, {
        companyName: initialDocumentData?.companyName || "Ghuba SalesmanPro Merchant",
        taxPin: fiscalDetails?.taxpayerPin,
        paymentInstructions: initialDocumentData?.paymentInstructions,
      });

      if (platform === "ANDROID" || platform === "DESKTOP") {
        await executeUnifiedPrint(payload, a4Html);
        return;
      }

      if (iframeRef.current && iframeRef.current.contentWindow) {
        try {
          iframeRef.current.contentWindow.focus();
          iframeRef.current.contentWindow.print();
          return;
        } catch (err) {
          console.warn("Direct iframe print failed, falling back to A4 dispatch", err);
        }
      }

      await executeUnifiedPrint(payload, a4Html);
    } catch (err: any) {
      console.error("Commercial Document Print Dispatch Error:", err);
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownload = () => {
    if (!pdfBlobUrl) return;
    const link = document.createElement("a");
    link.href = pdfBlobUrl;
    link.download = `${documentType.toLowerCase()}-${documentNumber}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md transition-opacity">
      <div className="relative flex flex-col w-full max-w-6xl h-[92vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        {/* TOP TOOLBAR */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/90 border-b border-slate-800">
          {/* Document Meta & Badge */}
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-black uppercase tracking-wider rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <DocumentCheckIcon className="w-4 h-4" />
              {documentType.replace(/_/g, " ")}
            </span>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  {documentNumber}
                </h2>
                {isServingEditedProject && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 rounded-md">
                    Edited PDF Version Active
                  </span>
                )}
                {assignedPrinter && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-md">
                    <PrinterIcon className="w-3 h-3 text-emerald-400" />
                    Routed to {assignedPrinter.printerName} ({assignedPrinter.paperWidth})
                  </span>
                )}
              </div>
              <span className="text-[10px] text-slate-400">
                Official Generated Business Document
              </span>
            </div>
          </div>

          {/* Template Quick Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-1 max-w-full sm:max-w-md">
            <span className="text-[11px] font-semibold text-slate-400 mr-1 flex items-center gap-1">
              <SwatchIcon className="w-3.5 h-3.5 text-blue-400" /> Style:
            </span>
            {availableTemplates.map((tmpl) => {
              const isSelected = tmpl.id === selectedTemplateId;
              return (
                <button
                  key={tmpl.id}
                  onClick={() => handleTemplateSelect(tmpl.id)}
                  title={tmpl.description}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/30 font-bold"
                      : "bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/50"
                  }`}
                >
                  {tmpl.name}
                </button>
              );
            })}
            {linkedProjectId && (
              <button
                onClick={() => setForceOriginal((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition-all ${
                  !forceOriginal
                    ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                    : "bg-slate-800 text-slate-400 border-slate-700"
                }`}
                title="Switch between your saved PDF Editor revision and the fresh template output"
              >
                {forceOriginal ? "Show Saved Edits" : "Show Original Template"}
              </button>
            )}
          </div>

          {/* Actions: Edit PDF, Zoom, Print, Download, Close */}
          <div className="flex items-center gap-2">
            {/* Edit PDF in Studio Button */}
            <button
              onClick={handleOpenInPdfEditor}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold shadow-md shadow-cyan-600/20 transition-all"
              title="Open this document in SalesmanPro PDF Editor (Source Mode, Direct Content Edit, & Annotations)"
            >
              <PencilSquareIcon className="w-4 h-4" />
              <span>Edit PDF</span>
              <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5 opacity-80" />
            </button>

            {/* Zoom Controls */}
            <div className="hidden md:flex items-center bg-slate-800/80 rounded-lg p-0.5 border border-slate-700/60">
              <button
                onClick={() => setZoomLevel((prev) => Math.max(prev - 15, 60))}
                title="Zoom Out"
                disabled={zoomLevel <= 60}
                className="p-1.5 text-slate-300 hover:text-white disabled:opacity-40 transition-colors"
              >
                <MagnifyingGlassMinusIcon className="w-4 h-4" />
              </button>
              <button
                onClick={() => setZoomLevel(100)}
                title="Reset Fit"
                className="px-2 text-[11px] font-mono font-bold text-slate-300 hover:text-white transition-colors"
              >
                {zoomLevel}%
              </button>
              <button
                onClick={() => setZoomLevel((prev) => Math.min(prev + 15, 175))}
                title="Zoom In"
                disabled={zoomLevel >= 175}
                className="p-1.5 text-slate-300 hover:text-white disabled:opacity-40 transition-colors"
              >
                <MagnifyingGlassPlusIcon className="w-4 h-4" />
              </button>
            </div>

            {/* Print Button */}
            <button
              onClick={handlePrint}
              disabled={loading || !!error || isPrinting}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg text-xs font-semibold border border-slate-700 transition-all disabled:opacity-40"
            >
              {isPrinting ? (
                <ArrowPathIcon className="w-4 h-4 text-emerald-400 animate-spin" />
              ) : (
                <PrinterIcon className="w-4 h-4 text-emerald-400" />
              )}
              <span className="hidden sm:inline">
                {isPrinting
                  ? "Printing..."
                  : assignedPrinter?.printerName
                  ? `Print (${assignedPrinter.paperWidth})`
                  : "Print"}
              </span>
            </button>

            {/* Download Button */}
            <button
              onClick={handleDownload}
              disabled={loading || !!error}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold shadow-md shadow-blue-600/30 transition-all disabled:opacity-40"
              title="Download PDF"
            >
              <ArrowDownTrayIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Download</span>
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors ml-1"
              title="Close Preview (Esc)"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* VIEWPORT AREA */}
        <div className="relative flex-1 bg-slate-950 overflow-auto flex items-center justify-center p-2 sm:p-6">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-slate-400">
              <ArrowPathIcon className="w-8 h-8 text-blue-500 animate-spin" />
              <p className="text-sm font-semibold tracking-wide text-slate-300">
                Rendering High-Resolution PDF...
              </p>
              <p className="text-xs text-slate-500">
                Applying branding, verified payment details &amp; vector layouts
              </p>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center justify-center max-w-md p-6 bg-rose-950/40 border border-rose-800/60 rounded-xl text-center">
              <p className="text-sm font-bold text-rose-300 mb-2">PDF Generation Error</p>
              <p className="text-xs text-rose-200/80 mb-4">{error}</p>
              <button
                onClick={() => setSelectedTemplateId(selectedTemplateId)}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold rounded-lg transition-colors"
              >
                Retry Generation
              </button>
            </div>
          )}

          {!loading && !error && pdfBlobUrl && (
            <div
              className="w-full h-full flex items-center justify-center transition-all duration-150"
              style={{
                transform: `scale(${zoomLevel / 100})`,
                transformOrigin: "center center",
              }}
            >
              <iframe
                ref={iframeRef}
                src={`${pdfBlobUrl}#toolbar=0&navpanes=0`}
                className="w-full h-full rounded-lg shadow-2xl bg-white border border-slate-700/50"
                title={`PDF Preview: ${documentNumber}`}
              />
            </div>
          )}
        </div>

        {/* BOTTOM METADATA BAR */}
        <footer className="flex items-center justify-between px-4 py-2 bg-slate-900 border-t border-slate-800 text-[11px] text-slate-400">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              Active Template:{" "}
              <strong className="text-slate-200">
                {availableTemplates.find((t) => t.id === selectedTemplateId)?.name ||
                  selectedTemplateId}
              </strong>
            </span>
          </div>
          <div>
            <span>SalesmanPro Unified PDF Engine &amp; Editor</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
