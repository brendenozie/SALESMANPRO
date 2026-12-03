"use client";

import React, { useRef } from "react";
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  MagnifyingGlassPlusIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  DocumentArrowUpIcon,
  SparklesIcon,
  DocumentDuplicateIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  PrinterIcon,
  FolderIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import type { PDFEditingMode } from "@/lib/pdf-editor/model/types";
import type { CanvasTool } from "./PDFEditorCanvas";

export interface PDFToolbarProps {
  projectName: string;
  onProjectNameChange: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomChange: (newZoom: number) => void;
  onFitWidth?: () => void;
  onFitPage?: () => void;
  onUploadFile: (file: File) => void;
  onLoadAurumSample?: () => void;
  onExport: () => void;
  isExporting: boolean;
  viewMode: "edited" | "compare" | "original";
  onViewModeChange: (mode: "edited" | "compare" | "original") => void;
  saveStatus?: "saved" | "saving" | "unsaved";
  isAnalyzing?: boolean;
  onOpenDocumentManager?: () => void;
  uploadedCount?: number;
  editingMode?: PDFEditingMode;
  onEditingModeChange?: (mode: PDFEditingMode) => void;
  activeTool?: CanvasTool;
  onActiveToolChange?: (tool: CanvasTool) => void;
  hasSourceFeature?: boolean;
  sourceFeatureLabel?: string;
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
  onPrint?: () => void;
  onSaveSnapshot?: () => void;
  onSaveAsCopy?: () => void;
}

export const PDFToolbar: React.FC<PDFToolbarProps> = ({
  projectName,
  onProjectNameChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomChange,
  onFitWidth,
  onFitPage,
  onUploadFile,
  onExport,
  isExporting,
  viewMode,
  onViewModeChange,
  saveStatus = "saved",
  isAnalyzing = false,
  onOpenDocumentManager,
  uploadedCount = 0,
  editingMode = "direct",
  onEditingModeChange,
  activeTool = "select",
  onActiveToolChange,
  hasSourceFeature = false,
  sourceFeatureLabel,
  isSearchOpen = false,
  onToggleSearch,
  isFullScreen = false,
  onToggleFullScreen,
  onPrint,
  onSaveSnapshot,
  onSaveAsCopy,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      e.target.value = "";
      onUploadFile(file);
    }
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800 bg-slate-900/95 px-3 py-2 backdrop-blur-md">
      {/* Left: Project title, Mode Badge & File actions */}
      <div className="flex items-center gap-2.5">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept=".pdf,application/pdf"
          className="hidden"
        />

        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-md shadow-indigo-500/20">
            <SparklesIcon className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={projectName}
                onChange={(e) => onProjectNameChange(e.target.value)}
                className="w-40 bg-transparent text-xs font-semibold text-slate-100 outline-none transition focus:border-b focus:border-cyan-400 sm:w-52"
                placeholder="Untitled Document"
              />
              {hasSourceFeature && (
                <span className="hidden rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 xl:inline-block">
                  {sourceFeatureLabel || "Source Linked"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              {saveStatus === "saving" && (
                <span className="flex items-center gap-1 text-cyan-400">
                  <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-400" />
                  Saving...
                </span>
              )}
              {saveStatus === "saved" && (
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircleIcon className="h-3.5 w-3.5" />
                  All edits saved
                </span>
              )}
              {saveStatus === "unsaved" && (
                <span className="flex items-center gap-1 text-amber-400">
                  <ExclamationTriangleIcon className="h-3.5 w-3.5" />
                  Unsaved changes
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="hidden h-6 w-px bg-slate-800 md:block" />

        {/* Upload & Document Manager */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isAnalyzing}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-700 disabled:opacity-50"
            title="Import an existing PDF"
          >
            <DocumentArrowUpIcon className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">{isAnalyzing ? "Analyzing..." : "Import PDF"}</span>
          </button>

          {onOpenDocumentManager && (
            <button
              onClick={onOpenDocumentManager}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-slate-700 hover:text-cyan-300"
              title="See all uploaded & generated PDF documents"
            >
              <FolderIcon className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden lg:inline">Documents</span>
              {uploadedCount > 0 && (
                <span className="rounded-full bg-cyan-500/20 px-1.5 py-0.2 text-[10px] font-bold text-cyan-300">
                  {uploadedCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Center: Editing Mode Switcher + Undo/Redo + Zoom + Search + View Mode */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Explicit Editing Mode Indicator & Switcher (Phase Two) */}
        {onEditingModeChange && (
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            {hasSourceFeature && (
              <button
                onClick={() => onEditingModeChange("source")}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                  editingMode === "source"
                    ? "bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="Native Source Document Mode: Modify underlying feature data & regenerate via template"
              >
                1. Native Source
              </button>
            )}
            <button
              onClick={() => onEditingModeChange("direct")}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                editingMode === "direct"
                  ? "bg-cyan-500/25 text-cyan-300 ring-1 ring-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Direct PDF Content Mode: Mutate underlying PDF text, tables, shapes & images"
            >
              {hasSourceFeature ? "2. Direct PDF" : "Direct Content"}
            </button>
            <button
              onClick={() => onEditingModeChange("annotation")}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                editingMode === "annotation"
                  ? "bg-amber-500/25 text-amber-300 ring-1 ring-amber-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Overlay & Annotation Mode: Highlights, sticky notes, comments, stamps, signatures & redaction"
            >
              {hasSourceFeature ? "3. Annotations" : "Annotations"}
            </button>
            <button
              onClick={() => onEditingModeChange("forms")}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                editingMode === "forms"
                  ? "bg-violet-500/25 text-violet-300 ring-1 ring-violet-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Interactive Forms Mode: Create & fill AcroForm fields"
            >
              Forms
            </button>
          </div>
        )}

        {/* Active Canvas Tool Switcher (Select / Text / Image / Draw / Redact) */}
        {onActiveToolChange && (
          <div
            className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5"
            title="Active canvas tool (Esc returns to Select; Alt+Click cycles stacked objects)"
          >
            {(
              [
                { id: "select", label: "Select", hint: "Select, move & resize objects (Esc)" },
                { id: "text", label: "Text", hint: "Click existing text to edit, or empty area to add text" },
                { id: "image", label: "Image", hint: "Select existing image to replace, or place new image" },
                { id: "freehand", label: "Draw", hint: "Freehand ink annotation" },
                { id: "redact", label: "Redact", hint: "Permanently redact selected region" },
              ] as Array<{ id: CanvasTool; label: string; hint: string }>
            ).map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onActiveToolChange(tool.id)}
                title={tool.hint}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                  activeTool === tool.id
                    ? tool.id === "redact"
                      ? "bg-rose-500/25 text-rose-300 ring-1 ring-rose-500/40"
                      : "bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-400/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tool.label}
              </button>
            ))}
          </div>
        )}

        {/* Undo & Redo */}
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="rounded p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:text-slate-600"
            title="Undo (Ctrl+Z)"
          >
            <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="rounded p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:text-slate-600"
            title="Redo (Ctrl+Y)"
          >
            <ArrowUturnRightIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 px-1 py-0.5">
          <button
            onClick={() => onZoomChange(Math.max(0.4, zoom - 0.1))}
            className="rounded p-1 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            title="Zoom Out"
          >
            <MagnifyingGlassMinusIcon className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center text-[11px] font-medium text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => onZoomChange(Math.min(2.5, zoom + 0.1))}
            className="rounded p-1 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            title="Zoom In"
          >
            <MagnifyingGlassPlusIcon className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => onZoomChange(1.0)}
            className="ml-0.5 rounded px-1 py-0.5 text-[10px] font-semibold text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
            title="Reset Zoom to 100%"
          >
            100%
          </button>
          {onFitWidth && (
            <button
              onClick={onFitWidth}
              className="ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 transition hover:bg-slate-800 hover:text-cyan-300"
              title="Fit page width to viewport"
            >
              Fit W
            </button>
          )}
          {onFitPage && (
            <button
              onClick={onFitPage}
              className="ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 transition hover:bg-slate-800 hover:text-cyan-300"
              title="Fit entire page in viewport"
            >
              Fit P
            </button>
          )}
        </div>

        {/* Find & Replace Toggle */}
        {onToggleSearch && (
          <button
            onClick={onToggleSearch}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
              isSearchOpen
                ? "border-cyan-500/50 bg-cyan-500/20 text-cyan-300"
                : "border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800"
            }`}
            title="Find & Replace within PDF (Ctrl+F)"
          >
            <MagnifyingGlassIcon className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Find</span>
          </button>
        )}

        {/* View Mode Toggle */}
        <div className="hidden rounded-lg border border-slate-800 bg-slate-950 p-0.5 md:flex">
          <button
            onClick={() => onViewModeChange("edited")}
            className={`rounded px-2 py-1 text-[11px] font-medium transition ${
              viewMode === "edited"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Edited
          </button>
          <button
            onClick={() => onViewModeChange("compare")}
            className={`rounded px-2 py-1 text-[11px] font-medium transition ${
              viewMode === "compare"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Compare
          </button>
          <button
            onClick={() => onViewModeChange("original")}
            className={`rounded px-2 py-1 text-[11px] font-medium transition ${
              viewMode === "original"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Original
          </button>
        </div>
      </div>

      {/* Right: Save Version / Save Copy / Print / Fullscreen / Export */}
      <div className="flex items-center gap-1.5">
        {onSaveSnapshot && (
          <button
            onClick={onSaveSnapshot}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:bg-slate-700"
            title="Save a named version snapshot in Version History"
          >
            <ClockIcon className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden xl:inline">Save Version</span>
          </button>
        )}

        {onSaveAsCopy && (
          <button
            onClick={onSaveAsCopy}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500/50 hover:bg-slate-700"
            title="Save as a new independent PDF copy"
          >
            <DocumentDuplicateIcon className="h-3.5 w-3.5 text-indigo-400" />
            <span className="hidden xl:inline">Save Copy</span>
          </button>
        )}

        {onPrint && (
          <button
            onClick={onPrint}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:bg-slate-700"
            title="Print PDF (Web, Desktop WPF & Android)"
          >
            <PrinterIcon className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Print</span>
          </button>
        )}

        {onToggleFullScreen && (
          <button
            onClick={onToggleFullScreen}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 transition hover:bg-slate-700 hover:text-white"
            title={isFullScreen ? "Exit Full Screen" : "Full Screen Workspace"}
          >
            {isFullScreen ? (
              <ArrowsPointingInIcon className="h-4 w-4" />
            ) : (
              <ArrowsPointingOutIcon className="h-4 w-4" />
            )}
          </button>
        )}

        <button
          onClick={onExport}
          disabled={isExporting}
          className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:brightness-110 active:scale-95 disabled:opacity-50"
        >
          <ArrowDownTrayIcon className="h-4 w-4" />
          <span>{isExporting ? "Exporting..." : "Save & Export PDF"}</span>
        </button>
      </div>
    </header>
  );
};
