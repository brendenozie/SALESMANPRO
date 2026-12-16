"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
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
  ExclamationTriangleIcon,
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
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [assignedPrinter, setAssignedPrinter] = useState<PrinterAssignmentResult | null>(null);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [forceOriginal, setForceOriginal] = useState<boolean>(false);
  const [isServingEditedProject, setIsServingEditedProject] = useState<boolean>(false);
  const [linkedProjectId, setLinkedProjectId] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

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
    if (initialTemplateId) {
      setSelectedTemplateId(initialTemplateId);
    } else {
      setSelectedTemplateId(getDefaultTemplateId(documentType));
    }
  }, [initialTemplateId, documentType, documentId]);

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

  useEffect(() => {
    if (!isOpen || !companyId) return;
    resolvePrinterAssignment(companyId, targetActionKey).then((assignment) => {
      setAssignedPrinter(assignment);
    });
  }, [isOpen, companyId, targetActionKey]);

  const fetchPdf = useCallback(async (isSubscribedRef: { current: boolean }) => {
    setLoading(true);
    setError(null);

    try {
      const queryParams = new URLSearchParams({
        templateId: selectedTemplateId,
      });
      if (companyId) {
        queryParams.set("companyId", companyId);
      }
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
      if (isSubscribedRef.current) {
        setIsServingEditedProject(sourceModeHeader === "edited-project");
        if (projIdHeader) setLinkedProjectId(projIdHeader);
      }

      const blob = await res.blob();
      if (!isSubscribedRef.current) return;

      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }

      const url = URL.createObjectURL(blob);
      activeBlobUrlRef.current = url;
      setPdfBlobUrl(url);
    } catch (err: any) {
      if (!isSubscribedRef.current) return;
      console.error("PDF Preview Fetch Error:", err);
      setError(err.message || "Failed to load document PDF preview.");
    } finally {
      if (isSubscribedRef.current) setLoading(false);
    }
  }, [companyId, documentId, documentType, forceOriginal, selectedTemplateId]);

  useEffect(() => {
    if (!isOpen) {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
      setPdfBlobUrl(null);
      return;
    }

    const subRef = { current: true };
    fetchPdf(subRef);

    return () => {
      subRef.current = false;
    };
  }, [isOpen, fetchPdf, reloadNonce]);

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
        companyName: initialDocumentData?.companyName || "SalesmanPro Merchant",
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

  const activeTemplateName =
    availableTemplates.find((t) => t.id === selectedTemplateId)?.name ||
    selectedTemplateId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-zinc-950/70 dark:bg-black/80 backdrop-blur-xs transition-colors"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-6xl h-[100dvh] sm:h-[92vh] bg-white dark:bg-zinc-950 border-0 sm:border border-zinc-200 dark:border-zinc-800 rounded-none sm:rounded-3xl overflow-hidden text-zinc-900 dark:text-zinc-100">
        {/* TOP HEADER */}
        <header className="flex flex-col gap-3 px-4 sm:px-6 py-3.5 bg-zinc-50 dark:bg-zinc-900/90 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Document Meta & Status Badges */}
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/25 shrink-0">
                <DocumentCheckIcon className="w-4 h-4" />
                <span>{documentType.replace(/_/g, " ")}</span>
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-extrabold font-mono text-zinc-900 dark:text-white tracking-tight truncate">
                    {documentNumber}
                  </h2>

                  {isServingEditedProject && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 rounded-md">
                      Edited PDF Active
                    </span>
                  )}

                  {assignedPrinter && (
                    <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 rounded-md">
                      <PrinterIcon className="w-3 h-3" />
                      <span>
                        {assignedPrinter.printerName} ({assignedPrinter.paperWidth})
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 hidden sm:block">
                  Vector PDF Preview &amp; Unified Print Studio
                </p>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleOpenInPdfEditor}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-cyan-600 hover:bg-cyan-500 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-zinc-950 rounded-xl text-xs font-extrabold transition cursor-pointer"
                title="Open in PDF Editor"
              >
                <PencilSquareIcon className="w-4 h-4 stroke-[2.2]" />
                <span className="hidden sm:inline">Edit PDF</span>
                <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5 opacity-80 hidden sm:inline" />
              </button>

              {/* Desktop Zoom Controls */}
              <div className="hidden lg:flex items-center bg-white dark:bg-zinc-950 rounded-xl p-0.5 border border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setZoomLevel((prev) => Math.max(prev - 15, 60))}
                  title="Zoom Out"
                  disabled={zoomLevel <= 60}
                  className="p-1.5 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                  <MagnifyingGlassMinusIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomLevel(100)}
                  title="Reset Zoom"
                  className="px-2 text-[11px] font-mono font-bold tabular-nums text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white transition cursor-pointer"
                >
                  {zoomLevel}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoomLevel((prev) => Math.min(prev + 15, 175))}
                  title="Zoom In"
                  disabled={zoomLevel >= 175}
                  className="p-1.5 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                  <MagnifyingGlassPlusIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Print Button */}
              <button
                type="button"
                onClick={handlePrint}
                disabled={loading || !!error || isPrinting}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 rounded-xl text-xs font-bold border border-zinc-200 dark:border-zinc-800 transition disabled:opacity-40 cursor-pointer"
                title="Print Document"
              >
                {isPrinting ? (
                  <ArrowPathIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-spin" />
                ) : (
                  <PrinterIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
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
                type="button"
                onClick={handleDownload}
                disabled={loading || !!error || !pdfBlobUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 rounded-xl text-xs font-extrabold transition disabled:opacity-40 cursor-pointer"
                title="Download PDF"
              >
                <ArrowDownTrayIcon className="w-4 h-4 stroke-[2.2]" />
                <span className="hidden sm:inline">Download</span>
              </button>

              {/* Close Button */}
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-xl transition cursor-pointer"
                title="Close Preview (Esc)"
                aria-label="Close Preview"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Template Switcher Strip */}
          {availableTemplates.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mr-1 inline-flex items-center gap-1 shrink-0">
                <SwatchIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Template:</span>
              </span>

              {availableTemplates.map((tmpl) => {
                const isSelected = tmpl.id === selectedTemplateId;
                return (
                  <button
                    key={tmpl.id}
                    type="button"
                    onClick={() => handleTemplateSelect(tmpl.id)}
                    title={tmpl.description}
                    className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      isSelected
                        ? "bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950"
                        : "bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800"
                    }`}
                  >
                    {tmpl.name}
                  </button>
                );
              })}

              {linkedProjectId && (
                <button
                  type="button"
                  onClick={() => setForceOriginal((prev) => !prev)}
                  className={`ml-auto px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap border transition cursor-pointer shrink-0 ${
                    !forceOriginal
                      ? "bg-cyan-50 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/35"
                      : "bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800"
                  }`}
                  title="Toggle between saved PDF Editor revision and original template"
                >
                  {forceOriginal ? "Show Saved Edits" : "Show Original Template"}
                </button>
              )}
            </div>
          )}
        </header>

        {/* DOCUMENT VIEWPORT */}
        <div className="relative flex-1 bg-zinc-100 dark:bg-zinc-950 overflow-auto flex items-center justify-center p-3 sm:p-6">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-2.5 p-8 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center max-w-sm">
              <ArrowPathIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400 animate-spin" />
              <p className="text-sm font-extrabold text-zinc-900 dark:text-white">
                Rendering PDF Preview...
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Applying branding, layout structure, and verified totals
              </p>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center justify-center max-w-md p-6 bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/30 rounded-2xl text-center">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3">
                <ExclamationTriangleIcon className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-zinc-900 dark:text-white mb-1">
                PDF Generation Error
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mb-4 leading-relaxed">
                {error}
              </p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold rounded-xl transition cursor-pointer"
              >
                Retry Generation
              </button>
            </div>
          )}

          {!loading && !error && pdfBlobUrl && (
            <div
              className="w-full h-full flex items-center justify-center transition-transform duration-150"
              style={{
                transform: `scale(${zoomLevel / 100})`,
                transformOrigin: "center center",
              }}
            >
              <iframe
                ref={iframeRef}
                src={`${pdfBlobUrl}#toolbar=0&navpanes=0`}
                className="w-full h-full rounded-2xl bg-white border border-zinc-200 dark:border-zinc-800"
                title={`PDF Preview: ${documentNumber}`}
              />
            </div>
          )}
        </div>

        {/* BOTTOM STATUS BAR */}
        <footer className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-zinc-50 dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate">
              Template:{" "}
              <strong className="font-bold text-zinc-800 dark:text-zinc-200">
                {activeTemplateName}
              </strong>
            </span>
          </div>
          <span className="shrink-0 hidden sm:inline">
            SalesmanPro Unified PDF Engine
          </span>
        </footer>
      </div>
    </div>
  );
}