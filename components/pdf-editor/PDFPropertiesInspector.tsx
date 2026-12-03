"use client";

import React, { useRef, useState, useEffect } from "react";
import type {
  PDFDocumentModel,
  PDFElement,
  PDFImageElement,
  PDFShapeElement,
  PDFTextElement,
  PDFAnnotationElement,
  PDFFormFieldElement,
  PDFTableModel,
  PDFBrandingConfig,
  PDFEditingMode,
  RGBColor,
} from "@/lib/pdf-editor/model/types";
import { BUILTIN_THEMES, type DocumentTheme } from "@/lib/pdf-editor/engine/theme";
import {
  SparklesIcon,
  SwatchIcon,
  LanguageIcon,
  PlusIcon,
  TrashIcon,
  ArrowUpTrayIcon,
  TableCellsIcon,
  AdjustmentsHorizontalIcon,
  WrenchScrewdriverIcon,
  DocumentTextIcon,
  ClockIcon,
  LockClosedIcon,
  CheckCircleIcon,
  ShieldExclamationIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import {
  registerCustomFont,
  getCustomFonts,
  type FontDefinition,
} from "@/lib/pdf-editor/engine/font-registry";
import type { PDFVersionSnapshot } from "@/lib/pdf-editor/storage/project-storage";
import { SignaturePadWidget } from "./SignaturePadWidget";
import toast from "react-hot-toast";

export interface PDFPropertiesInspectorProps {
  document: PDFDocumentModel | null;
  selectedElement: PDFElement | null;
  selectedTable?: PDFTableModel | null;
  editingMode?: PDFEditingMode;
  activeTool?: "select" | "freehand" | "redact";
  onSetActiveTool?: (tool: "select" | "freehand" | "redact") => void;
  onUpdateText: (elementId: string, patch: Partial<PDFTextElement>) => void;
  onUpdateShape: (elementId: string, patch: Partial<PDFShapeElement>) => void;
  onUpdateImage: (elementId: string, patch: Partial<PDFImageElement>) => void;
  onUpdateAnnotation?: (elementId: string, patch: Partial<PDFAnnotationElement>) => void;
  onUpdateFormField?: (elementId: string, patch: Partial<PDFFormFieldElement>) => void;
  onDeleteElement: (elementId: string) => void;
  onSelectElement?: (elementId: string | null) => void;
  onAlignElementToPage?: (
    elementId: string,
    align: "left" | "centerH" | "right" | "top" | "centerV" | "bottom"
  ) => void;
  onDuplicateElement?: (elementId: string) => void;
  onReorderLayer?: (elementId: string, direction: "front" | "forward" | "backward" | "back") => void;
  onToggleLockElement?: (elementId: string) => void;
  onToggleVisibilityElement?: (elementId: string) => void;
  onApplyTheme: (themeId: string) => void;
  onAddTextElement: () => void;
  onAddShapeElement: (shapeType?: "rect" | "ellipse" | "line" | "arrow") => void;
  onAddAnnotationElement?: (
    annotationType: PDFAnnotationElement["annotationType"],
    extra?: Partial<PDFAnnotationElement>
  ) => void;
  onAddFormFieldElement?: (fieldType: PDFFormFieldElement["fieldType"]) => void;
  onInsertTable?: (rows: number, cols: number) => void;
  onUploadNewImage?: (dataUrl: string, mimeType: "image/png" | "image/jpeg", isLogo?: boolean) => void;
  onTrueRedactSelected?: () => void;
  onUpdateBranding?: (branding: PDFBrandingConfig) => void;
  onRegenerateFromSource?: (updatedFields: Record<string, any>, templateId?: string) => Promise<void>;
  versions?: PDFVersionSnapshot[];
  onCreateSnapshot?: (label?: string) => Promise<void>;
  onRestoreVersion?: (versionId: string) => Promise<void>;
  projectId?: string;
  activePageIndex?: number;
  onRunOCR: (language?: string) => void;
  onRunOCRAllPages?: (language?: string) => void;
  onRescanLayout?: () => void;
  onTranslatePage?: (targetLanguage: string, elementId?: string) => void;
  onTranslateDocument?: (targetLanguage: string) => void;
  isOcrRunning?: boolean;
  onRegisterCustomFont?: (font: FontDefinition) => void;
}

function rgbToHex(c?: RGBColor | null): string {
  if (!c) return "#000000";
  const r = Math.round(c.r).toString(16).padStart(2, "0");
  const g = Math.round(c.g).toString(16).padStart(2, "0");
  const b = Math.round(c.b).toString(16).padStart(2, "0");
  return `#${r}${g}${b}`;
}

function hexToRgb(hex: string): RGBColor {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export const PDFPropertiesInspector: React.FC<PDFPropertiesInspectorProps> = ({
  document,
  selectedElement,
  selectedTable,
  editingMode = "direct",
  activeTool = "select",
  onSetActiveTool,
  onUpdateText,
  onUpdateShape,
  onUpdateImage,
  onUpdateAnnotation,
  onUpdateFormField,
  onDeleteElement,
  onSelectElement,
  onAlignElementToPage,
  onDuplicateElement,
  onReorderLayer,
  onToggleLockElement,
  onToggleVisibilityElement,
  onApplyTheme,
  onAddTextElement,
  onAddShapeElement,
  onAddAnnotationElement,
  onAddFormFieldElement,
  onInsertTable,
  onUploadNewImage,
  onTrueRedactSelected,
  onUpdateBranding,
  onRegenerateFromSource,
  versions = [],
  onCreateSnapshot,
  onRestoreVersion,
  projectId,
  activePageIndex = 0,
  onRunOCR,
  onRunOCRAllPages,
  onRescanLayout,
  onTranslatePage,
  onTranslateDocument,
  isOcrRunning = false,
  onRegisterCustomFont,
}) => {
  const [activeTab, setActiveTab] = useState<
    "attributes" | "tools" | "source" | "branding" | "ai" | "versions"
  >("attributes");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const newImageInputRef = useRef<HTMLInputElement>(null);
  const logoImageInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [replyText, setReplyText] = useState("");
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [ocrLanguage, setOcrLanguage] = useState("eng");
  const [translateTargetLang, setTranslateTargetLang] = useState("English");

  // Source mode form state
  const [sourceFieldsForm, setSourceFieldsForm] = useState<Record<string, any>>({});
  const [sourceTemplateId, setSourceTemplateId] = useState<string>("");
  const [isRegeneratingSource, setIsRegeneratingSource] = useState(false);

  // AI Assistant state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiTone, setAiTone] = useState<"professional" | "concise" | "academic" | "grammar">("professional");
  const [aiSummary, setAiSummary] = useState<any | null>(null);
  const [aiExtracted, setAiExtracted] = useState<any | null>(null);
  const [aiProposals, setAiProposals] = useState<any[]>([]);
  const [aiCreditInfo, setAiCreditInfo] = useState<{ consumed?: number; remaining?: number } | null>(null);

  const [customFonts, setCustomFonts] = useState<FontDefinition[]>(() => {
    try {
      return getCustomFonts();
    } catch {
      return [];
    }
  });

  // Sync editingMode with activeTab
  useEffect(() => {
    if (editingMode === "source" && document?.sourceFeature) {
      setActiveTab("source");
    } else if (editingMode === "annotation" || editingMode === "forms") {
      setActiveTab("tools");
    }
  }, [editingMode, document?.sourceFeature]);

  // Sync sourceFieldsForm when document.sourceFeature changes
  useEffect(() => {
    if (document?.sourceFeature) {
      setSourceFieldsForm(document.sourceFeature.editableFields || {});
      setSourceTemplateId(document.sourceFeature.templateId || "");
    }
  }, [document?.sourceFeature]);

  // When an element or table is clicked/selected, automatically switch to Attributes tab
  useEffect(() => {
    if (selectedElement || selectedTable) {
      setActiveTab("attributes");
    }
  }, [selectedElement, selectedTable]);

  const handleFontFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const baseName = file.name.replace(/\.[^/.]+$/, "");
      const cleanName =
        baseName.replace(/[-_](regular|bold|italic|medium|semibold|black|light)/i, "").trim() ||
        "CustomFont";
      const isBold = /bold/i.test(baseName);
      const isItalic = /italic|oblique/i.test(baseName);

      const arrayBuffer = await file.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuffer);

      const registered = registerCustomFont(cleanName, uint8, {
        weight: isBold ? "bold" : "normal",
        style: isItalic ? "italic" : "normal",
        displayName: `${cleanName} (Custom)`,
      });

      const updated = getCustomFonts();
      setCustomFonts(updated);

      if (onRegisterCustomFont) {
        onRegisterCustomFont(registered);
      }

      if (selectedElement && selectedElement.kind === "text") {
        onUpdateText(selectedElement.id, {
          fontFamily: registered.family,
          fontWeight: registered.weight,
          fontStyle: registered.style,
        });
      }
      toast.success(`Custom font "${registered.family}" uploaded and ready for export!`);
    } catch (err) {
      console.error("Failed to parse/register custom font:", err);
      toast.error("Failed to read font file. Please ensure it is a valid .ttf or .otf font.");
    } finally {
      if (e.target) e.target.value = "";
    }
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedElement || selectedElement.kind !== "image") return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const imageData = event.target?.result as string;
      onUpdateImage(selectedElement.id, {
        imageData,
        mimeType: file.type.includes("png") ? "image/png" : "image/jpeg",
        replaced: true,
      });
      toast.success("Image asset replaced successfully!");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleNewImageUpload = (e: React.ChangeEvent<HTMLInputElement>, isLogo = false) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadNewImage) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const mime = file.type.includes("png") ? "image/png" : "image/jpeg";
      onUploadNewImage(dataUrl, mime, isLogo);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const branding: PDFBrandingConfig = document?.branding || {};
  const updateBrandingField = (patch: Partial<PDFBrandingConfig>) => {
    if (!onUpdateBranding) return;
    onUpdateBranding({
      ...branding,
      ...patch,
    });
  };

  const runAiTask = async (task: "summarize" | "extract" | "rewrite" | "suggest_edits") => {
    if (!projectId || projectId === "default") {
      toast.error("Save or open a PDF project first.");
      return;
    }
    try {
      setAiLoading(true);
      const res = await fetch(`/api/pdf/projects/${projectId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task,
          elementId: selectedElement?.id,
          pageIndex: activePageIndex,
          tone: aiTone,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "AI operation failed");
      const data = json.data || json;
      if (data.creditsConsumed !== undefined || data.remainingCredits !== undefined) {
        setAiCreditInfo({
          consumed: data.creditsConsumed,
          remaining: data.remainingCredits,
        });
      }
      if (task === "summarize") setAiSummary(data);
      if (task === "extract") setAiExtracted(data.extracted);
      if (data.proposals) setAiProposals(data.proposals);
      toast.success("AI analysis complete — review proposals below");
    } catch (err: any) {
      toast.error(err.message || "AI Assistant error");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900/80 backdrop-blur-md">
      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={fontInputRef}
        onChange={handleFontFileChange}
        accept=".ttf,.otf,font/ttf,font/otf"
        className="hidden"
      />
      <input
        type="file"
        ref={imageInputRef}
        onChange={handleImageFileChange}
        accept="image/png,image/jpeg"
        className="hidden"
      />
      <input
        type="file"
        ref={newImageInputRef}
        onChange={(e) => handleNewImageUpload(e, false)}
        accept="image/png,image/jpeg"
        className="hidden"
      />
      <input
        type="file"
        ref={logoImageInputRef}
        onChange={(e) => handleNewImageUpload(e, true)}
        accept="image/png,image/jpeg"
        className="hidden"
      />

      {/* Digital Signature Warning Banner */}
      {document?.hasDigitalSignature && (
        <div className="flex items-start gap-2 border-b border-amber-500/30 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200">
          <ShieldExclamationIcon className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <strong className="font-bold text-amber-300">Signed PDF Detected:</strong> Direct content edits will invalidate cryptographic signatures. Use Export as Copy to preserve original.
          </div>
        </div>
      )}

      {/* Persistent Top Tab Navigation */}
      <div className="grid grid-cols-3 gap-1 border-b border-slate-800 bg-slate-950/60 p-1.5">
        <button
          onClick={() => setActiveTab("attributes")}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
            activeTab === "attributes"
              ? "bg-slate-800 text-cyan-400 shadow-sm"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <AdjustmentsHorizontalIcon className="h-3.5 w-3.5" />
          <span>Inspector</span>
          {(selectedElement || selectedTable) && (
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          )}
        </button>
        <button
          onClick={() => setActiveTab("tools")}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
            activeTab === "tools"
              ? "bg-slate-800 text-cyan-400 shadow-sm"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <WrenchScrewdriverIcon className="h-3.5 w-3.5" />
          <span>Insert &amp; Tools</span>
        </button>
        <button
          onClick={() => setActiveTab("branding")}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
            activeTab === "branding"
              ? "bg-slate-800 text-cyan-400 shadow-sm"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <SwatchIcon className="h-3.5 w-3.5" />
          <span>Branding</span>
        </button>
        {document?.sourceFeature && (
          <button
            onClick={() => setActiveTab("source")}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
              activeTab === "source"
                ? "bg-emerald-900/50 text-emerald-300 border border-emerald-500/30"
                : "text-emerald-400/80 hover:bg-slate-900"
            }`}
          >
            <DocumentTextIcon className="h-3.5 w-3.5" />
            <span>Source Data</span>
          </button>
        )}
        <button
          onClick={() => setActiveTab("ai")}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
            activeTab === "ai"
              ? "bg-slate-800 text-purple-400 shadow-sm"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <SparklesIcon className="h-3.5 w-3.5" />
          <span>AI Studio</span>
        </button>
        <button
          onClick={() => setActiveTab("versions")}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
            activeTab === "versions"
              ? "bg-slate-800 text-cyan-400 shadow-sm"
              : "text-slate-400 hover:bg-slate-900 hover:text-slate-200"
          }`}
        >
          <ClockIcon className="h-3.5 w-3.5" />
          <span>Versions ({versions.length})</span>
        </button>
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 overflow-y-auto p-4 pr-3 space-y-4">
        {/* ==================== ATTRIBUTES TAB ==================== */}
        {activeTab === "attributes" && (
          <>
            {/* 1. TABLE ATTRIBUTES */}
            {selectedTable && (
              <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 shadow-sm">
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                    <TableCellsIcon className="h-4 w-4" />
                    <span>Table Properties</span>
                  </div>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Grid Linked
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-slate-950/80 p-2">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">Rows</span>
                    <p className="text-sm font-bold text-slate-100">
                      {selectedTable.rowCount || selectedTable.rows.length}
                    </p>
                  </div>
                  <div className="rounded bg-slate-950/80 p-2">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">Columns</span>
                    <p className="text-sm font-bold text-slate-100">
                      {selectedTable.colCount || selectedTable.columns.length}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 1.5 LAYER, LOCK, VISIBILITY & DUPLICATE BAR (ALL ELEMENTS) */}
            {selectedElement && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Layer &amp; Object (z:{selectedElement.zIndex ?? 0})
                  </span>
                  <span className="text-[10px] text-slate-500">Alt+Click cycles behind</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {onReorderLayer && (
                    <>
                      <button
                        type="button"
                        onClick={() => onReorderLayer(selectedElement.id, "front")}
                        className="rounded border border-slate-800 bg-slate-900 px-1.5 py-1 text-[10px] font-medium text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                        title="Bring to Front"
                      >
                        Front
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderLayer(selectedElement.id, "forward")}
                        className="rounded border border-slate-800 bg-slate-900 px-1.5 py-1 text-[10px] font-medium text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                        title="Bring Forward"
                      >
                        Forward
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderLayer(selectedElement.id, "backward")}
                        className="rounded border border-slate-800 bg-slate-900 px-1.5 py-1 text-[10px] font-medium text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                        title="Send Backward"
                      >
                        Back -1
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderLayer(selectedElement.id, "back")}
                        className="rounded border border-slate-800 bg-slate-900 px-1.5 py-1 text-[10px] font-medium text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                        title="Send to Back"
                      >
                        To Back
                      </button>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {onToggleLockElement && (
                    <button
                      type="button"
                      onClick={() => onToggleLockElement(selectedElement.id)}
                      className={`flex-1 rounded border px-2 py-1 text-[10px] font-semibold transition ${
                        selectedElement.locked
                          ? "border-amber-500/40 bg-amber-500/20 text-amber-300"
                          : "border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
                      }`}
                      title="Lock or unlock object against accidental edits"
                    >
                      {selectedElement.locked ? "Unlock" : "Lock"}
                    </button>
                  )}
                  {onToggleVisibilityElement && (
                    <button
                      type="button"
                      onClick={() => onToggleVisibilityElement(selectedElement.id)}
                      className={`flex-1 rounded border px-2 py-1 text-[10px] font-semibold transition ${
                        selectedElement.visible === false
                          ? "border-slate-600 bg-slate-800 text-slate-400"
                          : "border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
                      }`}
                      title="Hide or show element overlay"
                    >
                      {selectedElement.visible === false ? "Show" : "Hide"}
                    </button>
                  )}
                  {onDuplicateElement && (
                    <button
                      type="button"
                      onClick={() => onDuplicateElement(selectedElement.id)}
                      className="flex-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-cyan-300 hover:border-cyan-500/40"
                      title="Duplicate selected element (Ctrl+D)"
                    >
                      Duplicate
                    </button>
                  )}
                </div>
                {onAlignElementToPage && (
                  <div className="space-y-1 pt-1 border-t border-slate-800/80">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      Align to Page (Arrow keys nudge 1pt / Shift 10pt)
                    </span>
                    <div className="grid grid-cols-6 gap-1">
                      {(
                        [
                          { id: "left", label: "L", title: "Align Left" },
                          { id: "centerH", label: "CH", title: "Center Horizontally" },
                          { id: "right", label: "R", title: "Align Right" },
                          { id: "top", label: "T", title: "Align Top" },
                          { id: "centerV", label: "CV", title: "Center Vertically" },
                          { id: "bottom", label: "B", title: "Align Bottom" },
                        ] as const
                      ).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onAlignElementToPage(selectedElement.id, a.id)}
                          title={a.title}
                          className="rounded border border-slate-800 bg-slate-900 py-1 text-[9px] font-bold text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 1.6 PAGE LAYERS / OBJECTS OUTLINE (RECOVER HIDDEN OR LOCKED OBJECTS ON ANY PDF) */}
            {document && document.pages[activePageIndex ?? 0] && (
              <details className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  <span>
                    Page Objects ({document.pages[activePageIndex ?? 0].elements.length})
                  </span>
                  <span className="text-[9px] font-normal text-slate-500">Click to expand</span>
                </summary>
                <div className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1">
                  {[...document.pages[activePageIndex ?? 0].elements]
                    .sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0))
                    .map((el) => {
                      const isSel = selectedElement?.id === el.id;
                      const label =
                        el.kind === "text"
                          ? (el as PDFTextElement).text.slice(0, 26) || "Text"
                          : el.kind === "image"
                          ? `Image (${Math.round(el.bbox.width)}×${Math.round(el.bbox.height)})`
                          : el.kind === "shape"
                          ? `Shape (${(el as PDFShapeElement).shapeType})`
                          : el.kind === "formField"
                          ? `Field: ${(el as PDFFormFieldElement).fieldName}`
                          : el.kind === "annotation"
                          ? `Note (${(el as PDFAnnotationElement).annotationType})`
                          : el.id;
                      return (
                        <div
                          key={el.id}
                          className={`flex items-center justify-between gap-1 rounded px-1.5 py-1 text-[10px] transition ${
                            isSel
                              ? "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40"
                              : "bg-slate-900/70 text-slate-300 hover:bg-slate-800/80"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectElement?.(el.id)}
                            className="flex-1 truncate text-left"
                            title={`${el.kind} (z:${el.zIndex ?? 0})`}
                          >
                            <span className="mr-1 rounded bg-slate-800 px-1 text-[8px] uppercase text-slate-400">
                              {el.kind.slice(0, 3)}
                            </span>
                            {label}
                          </button>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {onToggleLockElement && (
                              <button
                                type="button"
                                onClick={() => onToggleLockElement(el.id)}
                                className={`rounded px-1 py-0.5 text-[9px] ${
                                  el.locked ? "bg-amber-500/25 text-amber-300" : "text-slate-500 hover:text-slate-200"
                                }`}
                                title={el.locked ? "Unlock" : "Lock"}
                              >
                                {el.locked ? "Locked" : "Lock"}
                              </button>
                            )}
                            {onToggleVisibilityElement && (
                              <button
                                type="button"
                                onClick={() => onToggleVisibilityElement(el.id)}
                                className={`rounded px-1 py-0.5 text-[9px] ${
                                  el.visible === false ? "bg-rose-500/25 text-rose-300" : "text-slate-500 hover:text-slate-200"
                                }`}
                                title={el.visible === false ? "Show" : "Hide"}
                              >
                                {el.visible === false ? "Hidden" : "Eye"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </details>
            )}

            {/* 2. TEXT ELEMENT ATTRIBUTES */}
            {selectedElement && selectedElement.kind === "text" && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    Text Properties
                  </span>
                  <div className="flex items-center gap-1">
                    {onTrueRedactSelected && (
                      <button
                        onClick={onTrueRedactSelected}
                        className="rounded bg-rose-950 px-2 py-1 text-[10px] font-bold text-rose-300 border border-rose-500/40 hover:bg-rose-900"
                        title="Permanently remove underlying PDF text operators and place black redaction bar"
                      >
                        Redact
                      </button>
                    )}
                    <button
                      onClick={() => onDeleteElement(selectedElement.id)}
                      className="flex items-center gap-1 rounded bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/20"
                      title="Delete text"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Text Content */}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">Text Content</label>
                  <textarea
                    rows={3}
                    value={(selectedElement as PDFTextElement).text}
                    onChange={(e) => onUpdateText(selectedElement.id, { text: e.target.value })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs text-slate-100 outline-none transition focus:border-cyan-500"
                  />
                </div>

                {/* Font Family */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-400">Font Family</label>
                    <button
                      type="button"
                      onClick={() => fontInputRef.current?.click()}
                      className="flex items-center gap-1 text-[11px] font-medium text-cyan-400 hover:text-cyan-300 transition"
                    >
                      <ArrowUpTrayIcon className="h-3 w-3" />
                      <span>Upload .otf/.ttf</span>
                    </button>
                  </div>
                  <select
                    value={(selectedElement as PDFTextElement).fontFamily || "Helvetica"}
                    onChange={(e) => onUpdateText(selectedElement.id, { fontFamily: e.target.value })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200 outline-none focus:border-cyan-500"
                  >
                    <optgroup label="Standard 14 &amp; Web Fonts">
                      <option value="Helvetica">Helvetica (Sans-Serif)</option>
                      <option value="Times">Times Roman (Serif)</option>
                      <option value="Courier">Courier (Monospace)</option>
                      <option value="Arial">Arial</option>
                    </optgroup>
                    {customFonts.length > 0 && (
                      <optgroup label="Custom Uploaded Fonts">
                        {customFonts.map((font) => (
                          <option
                            key={`${font.family}-${font.weight}-${font.style}`}
                            value={font.family}
                          >
                            {font.displayName || `${font.family} (Custom)`}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {/* Typography Controls: Size, Bold, Italic, Underline, Strikethrough */}
                <div className="grid grid-cols-5 gap-1.5">
                  <div className="col-span-2">
                    <label className="mb-1 block text-[10px] font-medium text-slate-400">Size (pt)</label>
                    <input
                      type="number"
                      min={6}
                      max={144}
                      value={Math.round((selectedElement as PDFTextElement).fontSize || 12)}
                      onChange={(e) =>
                        onUpdateText(selectedElement.id, { fontSize: Number(e.target.value) || 12 })
                      }
                      className="w-full rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200 outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-medium text-slate-400">Bold</label>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateText(selectedElement.id, {
                          fontWeight:
                            (selectedElement as PDFTextElement).fontWeight === "bold"
                              ? "normal"
                              : "bold",
                        })
                      }
                      className={`w-full rounded-lg border p-1.5 text-xs font-bold transition ${
                        (selectedElement as PDFTextElement).fontWeight === "bold"
                          ? "border-cyan-500 bg-cyan-500/20 text-cyan-300"
                          : "border-slate-800 bg-slate-950 text-slate-400"
                      }`}
                    >
                      B
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-medium text-slate-400">Italic</label>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateText(selectedElement.id, {
                          fontStyle:
                            (selectedElement as PDFTextElement).fontStyle === "italic"
                              ? "normal"
                              : "italic",
                        })
                      }
                      className={`w-full rounded-lg border p-1.5 text-xs italic transition ${
                        (selectedElement as PDFTextElement).fontStyle === "italic"
                          ? "border-cyan-500 bg-cyan-500/20 text-cyan-300"
                          : "border-slate-800 bg-slate-950 text-slate-400"
                      }`}
                    >
                      I
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-medium text-slate-400">Line</label>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateText(selectedElement.id, {
                            underline: !(selectedElement as PDFTextElement).underline,
                          })
                        }
                        className={`flex-1 rounded border p-1.5 text-[11px] underline transition ${
                          (selectedElement as PDFTextElement).underline
                            ? "border-cyan-500 bg-cyan-500/20 text-cyan-300"
                            : "border-slate-800 bg-slate-950 text-slate-400"
                        }`}
                        title="Underline"
                      >
                        U
                      </button>
                    </div>
                  </div>
                </div>

                {/* Text Color & Highlight Color */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">Text Color</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={rgbToHex((selectedElement as PDFTextElement).color)}
                        onChange={(e) =>
                          onUpdateText(selectedElement.id, { color: hexToRgb(e.target.value) })
                        }
                        className="h-7 w-8 cursor-pointer rounded border border-slate-800 bg-transparent"
                      />
                      <input
                        type="text"
                        value={rgbToHex((selectedElement as PDFTextElement).color)}
                        onChange={(e) =>
                          onUpdateText(selectedElement.id, { color: hexToRgb(e.target.value) })
                        }
                        className="w-full rounded border border-slate-800 bg-slate-950 p-1 font-mono text-[11px] text-slate-200"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-[11px] font-medium text-slate-400">Highlight</label>
                      {(selectedElement as PDFTextElement).highlightColor && (
                        <button
                          onClick={() => onUpdateText(selectedElement.id, { highlightColor: null })}
                          className="text-[10px] text-rose-400 hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={rgbToHex(
                          (selectedElement as PDFTextElement).highlightColor || { r: 253, g: 224, b: 71 }
                        )}
                        onChange={(e) =>
                          onUpdateText(selectedElement.id, { highlightColor: hexToRgb(e.target.value) })
                        }
                        className="h-7 w-8 cursor-pointer rounded border border-slate-800 bg-transparent"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateText(selectedElement.id, {
                            strikethrough: !(selectedElement as PDFTextElement).strikethrough,
                          })
                        }
                        className={`flex-1 rounded border py-1 text-[11px] line-through ${
                          (selectedElement as PDFTextElement).strikethrough
                            ? "border-cyan-500 bg-cyan-500/20 text-cyan-300"
                            : "border-slate-800 bg-slate-950 text-slate-400"
                        }`}
                      >
                        Strike
                      </button>
                    </div>
                  </div>
                </div>

                {/* Alignment & List Style */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">Alignment</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(["left", "center", "right"] as const).map((align) => (
                        <button
                          key={align}
                          type="button"
                          onClick={() => onUpdateText(selectedElement.id, { alignment: align })}
                          className={`rounded py-1 text-[11px] capitalize transition ${
                            (selectedElement as PDFTextElement).alignment === align
                              ? "bg-cyan-500/20 font-semibold text-cyan-300 border border-cyan-500/40"
                              : "bg-slate-950 text-slate-400 border border-slate-800"
                          }`}
                        >
                          {align[0].toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">List Format</label>
                    <select
                      value={(selectedElement as PDFTextElement).listStyle || "none"}
                      onChange={(e) =>
                        onUpdateText(selectedElement.id, {
                          listStyle: e.target.value as "none" | "bullet" | "numbered",
                        })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    >
                      <option value="none">None</option>
                      <option value="bullet">• Bullet List</option>
                      <option value="numbered">1. Numbered</option>
                    </select>
                  </div>
                </div>

                {/* Spacing: Line Height & Char Spacing */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">Line Height (pt)</label>
                    <input
                      type="number"
                      min={8}
                      max={100}
                      value={Math.round((selectedElement as PDFTextElement).lineHeight || 16)}
                      onChange={(e) =>
                        onUpdateText(selectedElement.id, { lineHeight: Number(e.target.value) || 16 })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400">Letter Spacing (pt)</label>
                    <input
                      type="number"
                      step={0.5}
                      min={-5}
                      max={20}
                      value={(selectedElement as PDFTextElement).charSpacing || 0}
                      onChange={(e) =>
                        onUpdateText(selectedElement.id, { charSpacing: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 3. SHAPE ELEMENT ATTRIBUTES */}
            {selectedElement && selectedElement.kind === "shape" && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Shape ({(selectedElement as PDFShapeElement).shapeType})
                  </span>
                  <button
                    onClick={() => onDeleteElement(selectedElement.id)}
                    className="flex items-center gap-1 rounded bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/20"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">Shape Type</label>
                  <select
                    value={(selectedElement as PDFShapeElement).shapeType}
                    onChange={(e) =>
                      onUpdateShape(selectedElement.id, {
                        shapeType: e.target.value as PDFShapeElement["shapeType"],
                      })
                    }
                    className="w-full rounded border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200"
                  >
                    <option value="rect">Rectangle / Box</option>
                    <option value="ellipse">Circle / Ellipse</option>
                    <option value="line">Straight Line</option>
                    <option value="arrow">Directional Arrow</option>
                  </select>
                </div>

                {/* Fill & Stroke Colors */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">Fill Color</label>
                    <input
                      type="color"
                      value={rgbToHex((selectedElement as PDFShapeElement).fill)}
                      onChange={(e) =>
                        onUpdateShape(selectedElement.id, { fill: hexToRgb(e.target.value) })
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-800 bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-400">Stroke Color</label>
                    <input
                      type="color"
                      value={rgbToHex((selectedElement as PDFShapeElement).stroke)}
                      onChange={(e) =>
                        onUpdateShape(selectedElement.id, { stroke: hexToRgb(e.target.value) })
                      }
                      className="h-8 w-full cursor-pointer rounded border border-slate-800 bg-transparent"
                    />
                  </div>
                </div>

                {/* Dimensions */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-500">Width (pt)</label>
                    <input
                      type="number"
                      value={Math.round((selectedElement as PDFShapeElement).bbox.width)}
                      onChange={(e) =>
                        onUpdateShape(selectedElement.id, {
                          bbox: {
                            ...(selectedElement as PDFShapeElement).bbox,
                            width: Number(e.target.value) || 10,
                          },
                        })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Height (pt)</label>
                    <input
                      type="number"
                      value={Math.round((selectedElement as PDFShapeElement).bbox.height)}
                      onChange={(e) =>
                        onUpdateShape(selectedElement.id, {
                          bbox: {
                            ...(selectedElement as PDFShapeElement).bbox,
                            height: Number(e.target.value) || 10,
                          },
                        })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Border (pt)</label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={(selectedElement as PDFShapeElement).lineWidth || 1}
                      onChange={(e) =>
                        onUpdateShape(selectedElement.id, {
                          lineWidth: Number(e.target.value) || 0,
                          paint: Number(e.target.value) > 0 ? "fill-stroke" : "fill",
                        })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. IMAGE ELEMENT ATTRIBUTES */}
            {selectedElement && selectedElement.kind === "image" && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Image Properties
                  </span>
                  <button
                    onClick={() => onDeleteElement(selectedElement.id)}
                    className="flex items-center gap-1 rounded bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/20"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-950 p-3">
                  {(selectedElement as PDFImageElement).imageData ? (
                    <img
                      src={(selectedElement as PDFImageElement).imageData}
                      alt="Selected"
                      className="max-h-32 max-w-full rounded object-contain"
                    />
                  ) : (
                    <div className="text-center text-xs text-slate-500 py-4">Embedded PDF Image</div>
                  )}
                  <button
                    onClick={() => imageInputRef.current?.click()}
                    className="mt-2.5 w-full rounded-lg bg-emerald-600/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-600/30"
                  >
                    Replace Image File
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={(selectedElement as PDFImageElement).aspectRatioLocked !== false}
                    onChange={(e) =>
                      onUpdateImage(selectedElement.id, { aspectRatioLocked: e.target.checked })
                    }
                    className="rounded border-slate-700 bg-slate-900 text-cyan-500"
                  />
                  <span>Maintain Aspect Ratio</span>
                </label>

                {/* Live Image Cropping (Top / Bottom / Left / Right %) */}
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Crop Image (%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateImage(selectedElement.id, {
                          crop: { top: 0, right: 0, bottom: 0, left: 0 },
                        })
                      }
                      className="text-[10px] text-cyan-400 hover:underline"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(["top", "bottom", "left", "right"] as const).map((edge) => {
                      const img = selectedElement as PDFImageElement;
                      const curCrop = img.crop || { top: 0, right: 0, bottom: 0, left: 0 };
                      const pct = Math.round((curCrop[edge] || 0) * 100);
                      return (
                        <label key={edge} className="block text-[10px] text-slate-400">
                          <span className="capitalize">{edge}: {pct}%</span>
                          <input
                            type="range"
                            min={0}
                            max={45}
                            value={pct}
                            onChange={(e) =>
                              onUpdateImage(selectedElement.id, {
                                crop: {
                                  ...curCrop,
                                  [edge]: Number(e.target.value) / 100,
                                },
                              })
                            }
                            className="mt-0.5 w-full accent-cyan-400"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateImage(selectedElement.id, {
                        flipHorizontal: !(selectedElement as PDFImageElement).flipHorizontal,
                      })
                    }
                    className="rounded border border-slate-800 bg-slate-950 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    Flip H
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateImage(selectedElement.id, {
                        flipVertical: !(selectedElement as PDFImageElement).flipVertical,
                      })
                    }
                    className="rounded border border-slate-800 bg-slate-950 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    Flip V
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateImage(selectedElement.id, {
                        rotation: (((selectedElement as PDFImageElement).rotation || 0) + 90) % 360,
                      })
                    }
                    className="rounded border border-slate-800 bg-slate-950 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    Rotate 90°
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-500">Width (pt)</label>
                    <input
                      type="number"
                      value={Math.round((selectedElement as PDFImageElement).bbox.width)}
                      onChange={(e) => {
                        const img = selectedElement as PDFImageElement;
                        const newW = Number(e.target.value) || 20;
                        const ratio = img.bbox.height / Math.max(1, img.bbox.width);
                        onUpdateImage(selectedElement.id, {
                          bbox: {
                            ...img.bbox,
                            width: newW,
                            height: img.aspectRatioLocked !== false ? Math.round(newW * ratio) : img.bbox.height,
                          },
                        });
                      }}
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Height (pt)</label>
                    <input
                      type="number"
                      value={Math.round((selectedElement as PDFImageElement).bbox.height)}
                      onChange={(e) =>
                        onUpdateImage(selectedElement.id, {
                          bbox: {
                            ...(selectedElement as PDFImageElement).bbox,
                            height: Number(e.target.value) || 20,
                          },
                        })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 5. ANNOTATION ELEMENT ATTRIBUTES */}
            {selectedElement && selectedElement.kind === "annotation" && onUpdateAnnotation && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Annotation ({(selectedElement as PDFAnnotationElement).annotationType})
                  </span>
                  <button
                    onClick={() => onDeleteElement(selectedElement.id)}
                    className="flex items-center gap-1 rounded bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/20"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                {((selectedElement as PDFAnnotationElement).annotationType === "note" ||
                  (selectedElement as PDFAnnotationElement).annotationType === "comment" ||
                  (selectedElement as PDFAnnotationElement).annotationType === "signature") && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      {(selectedElement as PDFAnnotationElement).annotationType === "signature"
                        ? "Signer Name / Title"
                        : "Comment / Note Content"}
                    </label>
                    <textarea
                      rows={3}
                      value={(selectedElement as PDFAnnotationElement).contents || ""}
                      onChange={(e) =>
                        onUpdateAnnotation(selectedElement.id, { contents: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-100"
                    />
                  </div>
                )}

                {(selectedElement as PDFAnnotationElement).annotationType === "stamp" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">Stamp Label</label>
                    <select
                      value={(selectedElement as PDFAnnotationElement).stampLabel || "APPROVED"}
                      onChange={(e) =>
                        onUpdateAnnotation(selectedElement.id, {
                          stampLabel: e.target.value as PDFAnnotationElement["stampLabel"],
                          contents: e.target.value,
                        })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200"
                    >
                      <option value="APPROVED">APPROVED</option>
                      <option value="PAID">PAID</option>
                      <option value="CONFIDENTIAL">CONFIDENTIAL</option>
                      <option value="VERIFIED">VERIFIED</option>
                      <option value="DRAFT">DRAFT</option>
                      <option value="COPY">COPY</option>
                    </select>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    By {(selectedElement as PDFAnnotationElement).authorName || "User"}
                  </span>
                  <label className="flex items-center gap-1.5 text-emerald-400 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean((selectedElement as PDFAnnotationElement).resolved)}
                      onChange={(e) =>
                        onUpdateAnnotation(selectedElement.id, { resolved: e.target.checked })
                      }
                      className="rounded border-slate-700 bg-slate-900"
                    />
                    <span>Resolved</span>
                  </label>
                </div>

                {/* Comment Thread Replies */}
                {((selectedElement as PDFAnnotationElement).annotationType === "note" ||
                  (selectedElement as PDFAnnotationElement).annotationType === "comment") && (
                  <div className="space-y-2 border-t border-slate-800 pt-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Replies ({((selectedElement as PDFAnnotationElement).replies || []).length})
                    </span>
                    <div className="max-h-32 space-y-1.5 overflow-y-auto">
                      {((selectedElement as PDFAnnotationElement).replies || []).map((rep) => (
                        <div key={rep.id} className="rounded bg-slate-950 p-2 text-[11px]">
                          <div className="flex justify-between text-[10px] text-slate-500">
                            <span className="font-bold text-slate-300">{rep.authorName}</span>
                            <span>{new Date(rep.createdAt).toLocaleTimeString()}</span>
                          </div>
                          <p className="mt-0.5 text-slate-200">{rep.text}</p>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Add reply..."
                        className="flex-1 rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!replyText.trim()) return;
                          const existing = (selectedElement as PDFAnnotationElement).replies || [];
                          onUpdateAnnotation(selectedElement.id, {
                            replies: [
                              ...existing,
                              {
                                id: `rep_${Date.now()}`,
                                authorName: "Editor",
                                createdAt: new Date().toISOString(),
                                text: replyText.trim(),
                              },
                            ],
                          });
                          setReplyText("");
                        }}
                        className="rounded bg-cyan-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cyan-500"
                      >
                        Post
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 6. FORM FIELD ELEMENT ATTRIBUTES */}
            {selectedElement && selectedElement.kind === "formField" && onUpdateFormField && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                    Form Field ({(selectedElement as PDFFormFieldElement).fieldType})
                  </span>
                  <button
                    onClick={() => onDeleteElement(selectedElement.id)}
                    className="flex items-center gap-1 rounded bg-rose-500/10 px-2 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/20"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">Field Name (Key)</label>
                  <input
                    type="text"
                    value={(selectedElement as PDFFormFieldElement).fieldName}
                    onChange={(e) =>
                      onUpdateFormField(selectedElement.id, { fieldName: e.target.value })
                    }
                    className="w-full rounded border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200"
                  />
                </div>

                {(selectedElement as PDFFormFieldElement).fieldType === "dropdown" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Dropdown Options (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={((selectedElement as PDFFormFieldElement).options || []).join(", ")}
                      onChange={(e) =>
                        onUpdateFormField(selectedElement.id, {
                          options: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full rounded border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200"
                    />
                  </div>
                )}

                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean((selectedElement as PDFFormFieldElement).required)}
                      onChange={(e) =>
                        onUpdateFormField(selectedElement.id, { required: e.target.checked })
                      }
                    />
                    <span>Required</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean((selectedElement as PDFFormFieldElement).readOnly)}
                      onChange={(e) =>
                        onUpdateFormField(selectedElement.id, { readOnly: e.target.checked })
                      }
                    />
                    <span>Read-Only</span>
                  </label>
                </div>
              </div>
            )}

            {/* 7. NO ELEMENT SELECTED */}
            {!selectedElement && !selectedTable && (
              <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-4 text-center">
                <AdjustmentsHorizontalIcon className="mx-auto h-8 w-8 text-slate-600" />
                <h4 className="mt-2 text-xs font-semibold text-slate-300">No Object Selected</h4>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  Click any text, table cell, shape, image, annotation, or form field on the canvas to inspect and edit it.
                </p>

                <div className="mt-4 border-t border-slate-800 pt-3">
                  <span className="mb-2 block text-[10px] uppercase tracking-wider text-slate-500">
                    Quick Insertion
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={onAddTextElement}
                      className="flex items-center justify-center gap-1 rounded bg-slate-900 p-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-cyan-400"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      <span>Text Block</span>
                    </button>
                    <button
                      onClick={() => onAddShapeElement("rect")}
                      className="flex items-center justify-center gap-1 rounded bg-slate-900 p-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-amber-400"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      <span>Shape</span>
                    </button>
                    <button
                      onClick={() => newImageInputRef.current?.click()}
                      className="flex items-center justify-center gap-1 rounded bg-slate-900 p-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-emerald-400"
                    >
                      <ArrowUpTrayIcon className="h-3.5 w-3.5" />
                      <span>Upload Image</span>
                    </button>
                    <button
                      onClick={() => setActiveTab("tools")}
                      className="flex items-center justify-center gap-1 rounded bg-slate-900 p-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-purple-400"
                    >
                      <WrenchScrewdriverIcon className="h-3.5 w-3.5" />
                      <span>More Tools</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ==================== DOCUMENT TOOLS TAB ==================== */}
        {activeTab === "tools" && (
          <div className="space-y-4">
            {/* Pointer / Pen Tool Selector */}
            {onSetActiveTool && (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Canvas Interaction Mode
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => onSetActiveTool("select")}
                    className={`rounded py-1.5 text-xs font-semibold transition ${
                      activeTool === "select"
                        ? "bg-cyan-600 text-white"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Select / Move
                  </button>
                  <button
                    onClick={() => onSetActiveTool("freehand")}
                    className={`rounded py-1.5 text-xs font-semibold transition ${
                      activeTool === "freehand"
                        ? "bg-amber-600 text-white"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Freehand Ink Pen
                  </button>
                </div>
              </div>
            )}

            {/* Direct Content Elements */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-300">
                Direct Content &amp; Vector Shapes
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={onAddTextElement}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs font-medium text-slate-200 hover:border-cyan-500"
                >
                  <PlusIcon className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Text Block</span>
                </button>
                <button
                  onClick={() => newImageInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs font-medium text-slate-200 hover:border-emerald-500"
                >
                  <ArrowUpTrayIcon className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Insert Image</span>
                </button>
                <button
                  onClick={() => onAddShapeElement("rect")}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-300 hover:border-amber-500"
                >
                  ▭ Rectangle
                </button>
                <button
                  onClick={() => onAddShapeElement("ellipse")}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-300 hover:border-amber-500"
                >
                  ◯ Circle / Ellipse
                </button>
                <button
                  onClick={() => onAddShapeElement("line")}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-300 hover:border-amber-500"
                >
                  ╱ Divider Line
                </button>
                <button
                  onClick={() => onAddShapeElement("arrow")}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-300 hover:border-amber-500"
                >
                  ➔ Arrow
                </button>
              </div>
            </div>

            {/* Interactive Table Grid Insertion */}
            {onInsertTable && (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <span className="mb-2 block text-xs font-semibold text-slate-300">
                  Insert Interactive Table
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <div className="flex-1">
                    <label className="text-[10px] text-slate-500">Rows</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={tableRows}
                      onChange={(e) => setTableRows(Number(e.target.value) || 3)}
                      className="w-full rounded border border-slate-800 bg-slate-900 p-1 text-xs text-slate-200"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] text-slate-500">Columns</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={tableCols}
                      onChange={(e) => setTableCols(Number(e.target.value) || 3)}
                      className="w-full rounded border border-slate-800 bg-slate-900 p-1 text-xs text-slate-200"
                    />
                  </div>
                  <button
                    onClick={() => onInsertTable(tableRows, tableCols)}
                    className="mt-4 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30"
                  >
                    Add Grid
                  </button>
                </div>
              </div>
            )}

            {/* Overlay & Review Annotations */}
            {onAddAnnotationElement && (
              <div>
                <span className="mb-2 block text-xs font-semibold text-amber-300">
                  Overlay Annotations &amp; Review
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => onAddAnnotationElement("highlight")}
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-yellow-300 hover:border-yellow-500/50"
                  >
                    Highlight Box
                  </button>
                  <button
                    onClick={() =>
                      onAddAnnotationElement("note", {
                        contents: "Review note: please verify.",
                      })
                    }
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-amber-300 hover:border-amber-500/50"
                  >
                    Sticky Note
                  </button>
                  <button
                    onClick={() =>
                      onAddAnnotationElement("stamp", {
                        stampLabel: "APPROVED",
                        contents: "APPROVED",
                      })
                    }
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-emerald-300 hover:border-emerald-500/50"
                  >
                    Stamp (APPROVED)
                  </button>
                  <button
                    onClick={() =>
                      onAddAnnotationElement("signature", {
                        contents: "Authorized Signatory",
                      })
                    }
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-cyan-300 hover:border-cyan-500/50"
                  >
                    Signature Block
                  </button>
                </div>
              </div>
            )}

            {/* Interactive AcroForm Fields */}
            {onAddFormFieldElement && (
              <div>
                <span className="mb-2 block text-xs font-semibold text-indigo-300">
                  Fillable PDF Form Fields (AcroForm)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => onAddFormFieldElement("text")}
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200 hover:border-indigo-500"
                  >
                    Text Input Field
                  </button>
                  <button
                    onClick={() => onAddFormFieldElement("checkbox")}
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200 hover:border-indigo-500"
                  >
                    Checkbox Field
                  </button>
                  <button
                    onClick={() => onAddFormFieldElement("dropdown")}
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200 hover:border-indigo-500"
                  >
                    Dropdown Select
                  </button>
                  <button
                    onClick={() => onAddFormFieldElement("date")}
                    className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-200 hover:border-indigo-500"
                  >
                    Date Picker Field
                  </button>
                </div>
              </div>
            )}

            {/* Custom Typography & OCR */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Fonts &amp; OCR</span>
                <span className="text-[10px] text-cyan-400 font-mono">
                  {customFonts.length} custom
                </span>
              </div>
              <button
                type="button"
                onClick={() => fontInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
              >
                <ArrowUpTrayIcon className="h-4 w-4" />
                <span>Upload Font (.otf / .ttf)</span>
              </button>
              <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                <label className="block text-[10px] font-medium text-slate-400">
                  OCR Scan Language
                </label>
                <select
                  value={ocrLanguage}
                  onChange={(e) => setOcrLanguage(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200 outline-none focus:border-indigo-500"
                >
                  <option value="eng">English (eng)</option>
                  <option value="fra">French (fra)</option>
                  <option value="swa">Swahili (swa)</option>
                  <option value="ara">Arabic (ara)</option>
                  <option value="spa">Spanish (spa)</option>
                  <option value="deu">German (deu)</option>
                  <option value="por">Portuguese (por)</option>
                  <option value="eng+fra">English + French</option>
                  <option value="eng+swa">English + Swahili</option>
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => onRunOCR(ocrLanguage)}
                    disabled={isOcrRunning}
                    className="flex items-center justify-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-2 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
                  >
                    <LanguageIcon className="h-3.5 w-3.5" />
                    <span>{isOcrRunning ? "Scanning..." : "OCR Page"}</span>
                  </button>
                  {onRunOCRAllPages && (
                    <button
                      type="button"
                      onClick={() => onRunOCRAllPages(ocrLanguage)}
                      disabled={isOcrRunning}
                      className="rounded-lg border border-indigo-500/40 bg-indigo-600/20 p-2 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-600/30 disabled:opacity-50"
                      title="Run OCR across all scanned pages in this document"
                    >
                      OCR All Pages
                    </button>
                  )}
                </div>
                {onRescanLayout && (
                  <button
                    type="button"
                    onClick={onRescanLayout}
                    disabled={isOcrRunning}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
                    title="Re-analyze original PDF structure with upgraded coordinate & object detection"
                  >
                    <span>Rescan Native Document Layout</span>
                  </button>
                )}
              </div>

              {onTranslatePage && (
                <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                  <label className="block text-[10px] font-medium text-slate-400">
                    In-Place Document Translation
                  </label>
                  <select
                    value={translateTargetLang}
                    onChange={(e) => setTranslateTargetLang(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500"
                  >
                    <option value="English">English</option>
                    <option value="French">French</option>
                    <option value="Swahili">Swahili</option>
                    <option value="Spanish">Spanish</option>
                    <option value="Arabic">Arabic</option>
                    <option value="German">German</option>
                    <option value="Portuguese">Portuguese</option>
                    <option value="Chinese">Chinese (Simplified)</option>
                  </select>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      disabled={isOcrRunning}
                      onClick={() => onTranslatePage(translateTargetLang)}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-1.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                    >
                      This Page
                    </button>
                    {onTranslateDocument && (
                      <button
                        type="button"
                        disabled={isOcrRunning}
                        onClick={() => onTranslateDocument(translateTargetLang)}
                        className="rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-1.5 py-1.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-600/30 disabled:opacity-50"
                      >
                        All Pages
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isOcrRunning || !selectedElement || selectedElement.kind !== "text"}
                      onClick={() =>
                        selectedElement && onTranslatePage(translateTargetLang, selectedElement.id)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-800 px-1.5 py-1.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                    >
                      Selected
                    </button>
                  </div>
                </div>
              )}

              {/* Interactive Drawn Signature Pad */}
              <div className="pt-2 border-t border-slate-800/80">
                <SignaturePadWidget
                  buttonLabel={
                    selectedElement?.kind === "annotation" &&
                    (selectedElement as PDFAnnotationElement).annotationType === "signature"
                      ? "Update Selected Signature"
                      : "Place Drawn Signature"
                  }
                  onApplySignature={(dataUrl) => {
                    if (
                      selectedElement?.kind === "annotation" &&
                      (selectedElement as PDFAnnotationElement).annotationType === "signature" &&
                      onUpdateAnnotation
                    ) {
                      onUpdateAnnotation(selectedElement.id, { signatureDataUrl: dataUrl });
                      toast.success("Signature applied to selected block");
                    } else if (onAddAnnotationElement) {
                      onAddAnnotationElement("signature", { signatureDataUrl: dataUrl });
                      toast.success("Drawn signature placed on page");
                    }
                  }}
                />
              </div>
            </div>

            {/* Document Themes */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <SwatchIcon className="h-4 w-4 text-cyan-400" />
                <span>One-Click Document Themes</span>
              </div>
              <div className="space-y-1.5">
                {BUILTIN_THEMES.map((theme: DocumentTheme) => (
                  <div
                    key={theme.id}
                    onClick={() => onApplyTheme(theme.id)}
                    className="group cursor-pointer rounded-lg border border-slate-800 bg-slate-950/70 p-2 transition hover:border-slate-700 hover:bg-slate-900"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200 group-hover:text-cyan-300">
                        {theme.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <span
                          className="h-3 w-3 rounded-full border border-slate-700"
                          style={{ backgroundColor: rgbToHex(theme.primaryColor) }}
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-slate-700"
                          style={{ backgroundColor: rgbToHex(theme.accentColor) }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== SOURCE MODE TAB ==================== */}
        {activeTab === "source" && document?.sourceFeature && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  {document.sourceFeature.featureName}
                </span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                  {document.sourceFeature.documentNumber}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-300">
                Edit permitted source record fields below and regenerate the native PDF from the official feature template.
              </p>
            </div>

            {/*Editable Source Fields */}
            <div className="space-y-3">
              <span className="block text-xs font-semibold text-slate-200">
                Permitted Source Record Fields
              </span>
              {Object.entries(sourceFieldsForm).map(([key, val]) => (
                <div key={key}>
                  <label className="mb-1 block text-[11px] font-medium capitalize text-slate-400">
                    {key.replace(/([A-Z])/g, " $1")}
                  </label>
                  <textarea
                    rows={String(val || "").length > 50 ? 2 : 1}
                    value={val ?? ""}
                    onChange={(e) =>
                      setSourceFieldsForm((prev) => ({
                        ...prev,
                        [key]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs text-slate-100 focus:border-emerald-500 outline-none"
                  />
                </div>
              ))}
            </div>

            {onRegenerateFromSource && (
              <button
                type="button"
                disabled={isRegeneratingSource}
                onClick={async () => {
                  try {
                    setIsRegeneratingSource(true);
                    await onRegenerateFromSource(sourceFieldsForm, sourceTemplateId || undefined);
                  } finally {
                    setIsRegeneratingSource(false);
                  }
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-500 disabled:opacity-50"
              >
                <PencilSquareIcon className="h-4 w-4" />
                <span>
                  {isRegeneratingSource ? "Regenerating PDF..." : "Save Source & Regenerate PDF"}
                </span>
              </button>
            )}

            {/* Locked Authoritative Fields */}
            <div className="rounded-lg border border-amber-500/20 bg-amber-950/15 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <LockClosedIcon className="h-3.5 w-3.5" />
                <span>Protected Authoritative Fields</span>
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                Financial ledger amounts, tax totals, and computed exam grades/ranks are protected from silent PDF override:
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {(Array.isArray(document.sourceFeature.lockedFields)
                  ? document.sourceFeature.lockedFields
                  : Object.keys(document.sourceFeature.lockedFields || {})
                ).map((lf) => (
                  <span
                    key={lf}
                    className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-amber-300 border border-amber-500/20"
                  >
                    🔒 {lf}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== BRANDING TAB ==================== */}
        {activeTab === "branding" && (
          <div className="space-y-4">
            {/* Organization Logo */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-200">Organization Logo</span>
                <button
                  onClick={() => logoImageInputRef.current?.click()}
                  className="rounded bg-cyan-500/20 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/30"
                >
                  Upload Logo
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Inserts a movable, high-resolution logo image onto the document header.
              </p>
            </div>

            {/* Header */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
              <label className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Running Header</span>
                <input
                  type="checkbox"
                  checked={Boolean(branding.header?.enabled)}
                  onChange={(e) =>
                    updateBrandingField({
                      header: {
                        enabled: e.target.checked,
                        text: branding.header?.text || "OFFICIAL DOCUMENT",
                        alignment: branding.header?.alignment || "center",
                        fontSize: branding.header?.fontSize || 9,
                        color: branding.header?.color || { r: 71, g: 85, b: 105 },
                        scope: branding.header?.scope || "all",
                      },
                    })
                  }
                />
              </label>
              {branding.header?.enabled && (
                <input
                  type="text"
                  value={branding.header.text}
                  onChange={(e) =>
                    updateBrandingField({
                      header: { ...branding.header!, text: e.target.value },
                    })
                  }
                  placeholder="Header text..."
                  className="w-full rounded border border-slate-800 bg-slate-900 p-1.5 text-xs text-slate-200"
                />
              )}
            </div>

            {/* Footer & Page Numbers */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
              <label className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Running Footer</span>
                <input
                  type="checkbox"
                  checked={Boolean(branding.footer?.enabled)}
                  onChange={(e) =>
                    updateBrandingField({
                      footer: {
                        enabled: e.target.checked,
                        text: branding.footer?.text || "Generated by SalesmanPro",
                        alignment: branding.footer?.alignment || "left",
                        fontSize: branding.footer?.fontSize || 9,
                        color: branding.footer?.color || { r: 100, g: 116, b: 139 },
                        scope: branding.footer?.scope || "all",
                      },
                    })
                  }
                />
              </label>
              {branding.footer?.enabled && (
                <input
                  type="text"
                  value={branding.footer.text}
                  onChange={(e) =>
                    updateBrandingField({
                      footer: { ...branding.footer!, text: e.target.value },
                    })
                  }
                  placeholder="Footer text..."
                  className="w-full rounded border border-slate-800 bg-slate-900 p-1.5 text-xs text-slate-200"
                />
              )}

              <label className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs font-semibold text-slate-200">
                <span>Automatic Page Numbers (Page X of Y)</span>
                <input
                  type="checkbox"
                  checked={Boolean(branding.pageNumbers?.enabled)}
                  onChange={(e) =>
                    updateBrandingField({
                      pageNumbers: {
                        enabled: e.target.checked,
                        format: "page_of_total",
                        position: "footer",
                        alignment: "right",
                        fontSize: 9,
                        color: { r: 100, g: 116, b: 139 },
                        scope: "all",
                      },
                    })
                  }
                />
              </label>
            </div>

            {/* Watermark */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
              <label className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Diagonal Watermark</span>
                <input
                  type="checkbox"
                  checked={Boolean(branding.watermark?.enabled)}
                  onChange={(e) =>
                    updateBrandingField({
                      watermark: {
                        enabled: e.target.checked,
                        text: branding.watermark?.text || "CONFIDENTIAL",
                        opacity: branding.watermark?.opacity || 0.14,
                        rotation: branding.watermark?.rotation || -35,
                        fontSize: branding.watermark?.fontSize || 48,
                        color: branding.watermark?.color || { r: 148, g: 163, b: 184 },
                        scope: "all",
                      },
                    })
                  }
                />
              </label>
              {branding.watermark?.enabled && (
                <input
                  type="text"
                  value={branding.watermark.text}
                  onChange={(e) =>
                    updateBrandingField({
                      watermark: { ...branding.watermark!, text: e.target.value },
                    })
                  }
                  placeholder="CONFIDENTIAL / PAID / DRAFT"
                  className="w-full rounded border border-slate-800 bg-slate-900 p-1.5 text-xs text-slate-200"
                />
              )}
            </div>

            {/* Page Border */}
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2">
              <label className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Decorative Page Border</span>
                <input
                  type="checkbox"
                  checked={Boolean(branding.pageBorder?.enabled)}
                  onChange={(e) =>
                    updateBrandingField({
                      pageBorder: {
                        enabled: e.target.checked,
                        color: branding.pageBorder?.color || { r: 30, g: 41, b: 59 },
                        width: branding.pageBorder?.width || 1.5,
                        margin: branding.pageBorder?.margin || 18,
                        style: branding.pageBorder?.style || "double",
                        scope: "all",
                      },
                    })
                  }
                />
              </label>
            </div>
          </div>
        )}

        {/* ==================== AI STUDIO TAB ==================== */}
        {activeTab === "ai" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-purple-500/30 bg-purple-950/20 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-purple-300">
                <div className="flex items-center gap-1.5">
                  <SparklesIcon className="h-4 w-4" />
                  <span>AI Document Assistant</span>
                </div>
                {aiCreditInfo?.remaining !== undefined && (
                  <span className="rounded bg-purple-500/20 px-2 py-0.5 font-mono text-[10px] text-purple-200">
                    Credits: {aiCreditInfo.remaining}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-300">
                Powered by SalesmanPro Central AI &amp; Credit Ledger. AI suggestions are previewed below—nothing modifies your PDF until you click Confirm &amp; Apply.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={aiLoading}
                onClick={() => runAiTask("summarize")}
                className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs font-semibold text-slate-200 hover:border-purple-500"
              >
                Summarize PDF
              </button>
              <button
                disabled={aiLoading}
                onClick={() => runAiTask("extract")}
                className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs font-semibold text-slate-200 hover:border-purple-500"
              >
                Extract Data
              </button>
              <button
                disabled={aiLoading}
                onClick={() => runAiTask("suggest_edits")}
                className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-xs font-semibold text-slate-200 hover:border-purple-500"
              >
                Check &amp; Polish Page
              </button>
              <button
                disabled={aiLoading || !selectedElement || selectedElement.kind !== "text"}
                onClick={() => runAiTask("rewrite")}
                className="rounded-lg border border-purple-500/40 bg-purple-500/10 p-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/20 disabled:opacity-40"
              >
                Rewrite Selected
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Tone:</span>
              <select
                value={aiTone}
                onChange={(e) => setAiTone(e.target.value as any)}
                className="flex-1 rounded border border-slate-800 bg-slate-950 p-1.5 text-xs text-slate-200"
              >
                <option value="professional">Executive Professional</option>
                <option value="concise">Concise &amp; Direct</option>
                <option value="academic">Academic / Report Card</option>
                <option value="grammar">Grammar &amp; Spacing Fix</option>
              </select>
            </div>

            {aiSummary && (
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs space-y-1.5">
                <span className="font-bold text-purple-300">{aiSummary.summary}</span>
                <ul className="list-disc pl-4 text-[11px] text-slate-300 space-y-1">
                  {(aiSummary.keyPoints || []).map((pt: string, i: number) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}

            {aiExtracted && (
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] space-y-1">
                <span className="font-bold text-cyan-300 block mb-1">Structured Data Extracted</span>
                <div>Numbers: {(aiExtracted.documentNumbers || []).join(", ") || "None"}</div>
                <div>Dates: {(aiExtracted.dates || []).join(", ") || "None"}</div>
                <div>Amounts: {(aiExtracted.amounts || []).join(", ") || "None"}</div>
                <div>Tables: {aiExtracted.tablesDetected}</div>
              </div>
            )}

            {aiProposals.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-purple-300">
                  Preview Proposals ({aiProposals.length})
                </span>
                {aiProposals.map((prop) => (
                  <div
                    key={prop.id}
                    className="rounded-lg border border-purple-500/30 bg-slate-950 p-2.5 text-xs space-y-1.5"
                  >
                    <div className="text-[10px] text-slate-400">{prop.reason}</div>
                    <div className="line-through text-[11px] text-rose-400/80">{prop.originalText}</div>
                    <div className="text-[11px] text-emerald-300 font-medium">{prop.proposedText}</div>
                    <button
                      onClick={() => {
                        onUpdateText(prop.elementId, { text: prop.proposedText });
                        setAiProposals((prev) => prev.filter((p) => p.id !== prop.id));
                        toast.success("AI text proposal applied");
                      }}
                      className="flex w-full items-center justify-center gap-1 rounded bg-purple-600 py-1 text-[11px] font-bold text-white hover:bg-purple-500"
                    >
                      <CheckCircleIcon className="h-3.5 w-3.5" />
                      <span>Confirm &amp; Apply</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== VERSIONS TAB ==================== */}
        {activeTab === "versions" && (
          <div className="space-y-4">
            {onCreateSnapshot && (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder="Version label (e.g. Approved v2)..."
                  className="flex-1 rounded border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                />
                <button
                  onClick={async () => {
                    await onCreateSnapshot(snapshotLabel.trim() || undefined);
                    setSnapshotLabel("");
                  }}
                  className="rounded bg-cyan-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-500"
                >
                  Save
                </button>
              </div>
            )}

            <div className="space-y-2">
              {/* Baseline Original Entry */}
              {onRestoreVersion && (
                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 text-xs">
                  <div>
                    <div className="font-bold text-emerald-400">Original Unmodified PDF (v0)</div>
                    <div className="text-[10px] text-slate-400">Initial uploaded / generated baseline</div>
                  </div>
                  <button
                    onClick={() => onRestoreVersion("original")}
                    className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    Restore
                  </button>
                </div>
              )}

              {versions
                .slice()
                .reverse()
                .map((ver) => (
                  <div
                    key={ver.versionId}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-200">{ver.label}</div>
                      <div className="text-[10px] text-slate-500">
                        {new Date(ver.createdAt).toLocaleString()} • {ver.createdByName || "User"}
                      </div>
                    </div>
                    {onRestoreVersion && (
                      <button
                        onClick={() => onRestoreVersion(ver.versionId)}
                        className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
