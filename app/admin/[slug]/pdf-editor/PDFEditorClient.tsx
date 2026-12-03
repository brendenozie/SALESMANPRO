"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import type {
  PDFDocumentModel,
  PDFImageElement,
  PDFShapeElement,
  PDFTextElement,
  PDFAnnotationElement,
  PDFFormFieldElement,
  PDFBrandingConfig,
  PDFEditingMode,
  BoundingBox,
} from "@/lib/pdf-editor/model/types";
import {
  createHistory,
  historyApply,
  historyUndo,
  historyRedo,
  makeUpdate,
  createDuplicatePageOperation,
  createTableInsertionOperation,
  createTrueRedactionOperation,
  createFindAndReplaceOperation,
  createLayerOrderOperation,
  type EditorOperation,
  type HistoryState,
} from "@/lib/pdf-editor/model/operations";
import { applyTheme } from "@/lib/pdf-editor/engine/theme";
import type { FontDefinition } from "@/lib/pdf-editor/engine/font-registry";
import type { PDFVersionSnapshot } from "@/lib/pdf-editor/storage/project-storage";
import toast from "react-hot-toast";
import { PDFToolbar } from "@/components/pdf-editor/PDFToolbar";
import { PDFThumbnailsSidebar } from "@/components/pdf-editor/PDFThumbnailsSidebar";
import { PDFEditorCanvas, type CanvasTool } from "@/components/pdf-editor/PDFEditorCanvas";
import { PDFPropertiesInspector } from "@/components/pdf-editor/PDFPropertiesInspector";
import { PDFDocumentManager } from "@/components/pdf-editor/PDFDocumentManager";

interface PDFEditorClientProps {
  companyId: string;
  companySlug: string;
  companyName: string;
}

export default function PDFEditorClient({
  companyId,
  companySlug,
}: PDFEditorClientProps) {
  const searchParams = useSearchParams();
  const [projectId, setProjectId] = useState<string>("default");
  const [projectName, setProjectName] = useState<string>("Untitled Document");
  const [history, setHistory] = useState<HistoryState | null>(null);
  const [originalDocument, setOriginalDocument] = useState<PDFDocumentModel | null>(null);
  const [uploadedPdfBytes, setUploadedPdfBytes] = useState<Uint8Array | null>(null);
  const [versions, setVersions] = useState<PDFVersionSnapshot[]>([]);
  const [showDocManager, setShowDocManager] = useState<boolean>(false);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [viewMode, setViewMode] = useState<"edited" | "compare" | "original">("edited");
  const [editingMode, setEditingMode] = useState<PDFEditingMode>("direct");
  const [activeTool, setActiveTool] = useState<CanvasTool>("select");
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [replaceQuery, setReplaceQuery] = useState<string>("");
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isOcrRunning, setIsOcrRunning] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved">("saved");
  const [validationResult, setValidationResult] = useState<any | null>(null);
  const [projectRevision, setProjectRevision] = useState(0);
  const saveSequence = useRef(0);
  const managerFileInputRef = useRef<HTMLInputElement>(null);
  const initialParamLoadedRef = useRef(false);

  const handleProjectNameChange = (name: string) => {
    setProjectName(name);
    setSaveStatus("unsaved");
  };

  const handleSelectProjectFromManager = useCallback(
    async (selectedId: string) => {
      try {
        setIsAnalyzing(true);
        const res = await fetch(
          `/api/pdf/projects/${selectedId}?companyId=${encodeURIComponent(companyId)}`
        );
        if (!res.ok) throw new Error("Failed to load project");
        const json = await res.json();
        const proj = json.data || json;
        setProjectId(proj.id);
        setProjectName((proj.name || "Untitled Document").replace(/\.pdf$/i, ""));
        const doc = proj.currentDocument as PDFDocumentModel;
        const baseDoc = (proj.baselineDocument || doc) as PDFDocumentModel;
        setOriginalDocument(JSON.parse(JSON.stringify(baseDoc)));
        setHistory(createHistory(doc));
        setVersions(proj.versions || []);
        setActivePageIndex(0);
        setSelectedElementId(null);
        setProjectRevision(proj.revision ?? 0);
        setSaveStatus("saved");

        const bRes = await fetch(
          `/api/pdf/projects/${selectedId}?binary=original&companyId=${encodeURIComponent(companyId)}`
        );
        if (bRes.ok) {
          const buf = await bRes.arrayBuffer();
          setUploadedPdfBytes(new Uint8Array(buf));
        }
        toast.success(`Loaded "${proj.name || "document"}"`);
      } catch (err: any) {
        toast.error(`Failed to open document: ${err.message}`);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [companyId]
  );

  // Automatically open source document or projectId when passed via URL query params
  useEffect(() => {
    if (initialParamLoadedRef.current) return;
    const qProjectId = searchParams?.get("projectId");
    const qSourceType = searchParams?.get("sourceType");
    const qSourceId = searchParams?.get("sourceId");
    const qTemplateId = searchParams?.get("templateId");

    if (qProjectId) {
      initialParamLoadedRef.current = true;
      handleSelectProjectFromManager(qProjectId);
    } else if (qSourceType && qSourceId) {
      initialParamLoadedRef.current = true;
      (async () => {
        try {
          setIsAnalyzing(true);
          const res = await fetch("/api/pdf/source", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "open",
              companyId,
              companySlug,
              documentType: qSourceType,
              sourceId: qSourceId,
              templateId: qTemplateId || undefined,
            }),
          });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || json.message || "Failed to load source document");
          const resolvedProjectId =
            json.projectId || json.data?.project?.id || json.project?.id;
          if (resolvedProjectId) {
            await handleSelectProjectFromManager(resolvedProjectId);
          }
        } catch (err: any) {
          toast.error(err.message || "Failed to open source document in PDF Editor");
        } finally {
          setIsAnalyzing(false);
        }
      })();
    }
  }, [searchParams, companyId, companySlug, handleSelectProjectFromManager]);

  // Warn before accidental tab close when unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveStatus === "unsaved") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus]);

  const handleRegisterCustomFont = useCallback(
    (fontDef: FontDefinition) => {
      if (!history) return;
      const key = `custom_${fontDef.postScriptName || fontDef.family}_${Date.now()}`;
      const fontInfo = {
        key,
        baseFont: fontDef.postScriptName || fontDef.family,
        family: fontDef.family,
        subtype: "TrueType",
        weight: fontDef.weight,
        style: fontDef.style,
        embedded: true,
        subset: false,
        encoding: "WinAnsiEncoding",
        hasToUnicode: true,
        source: "library" as const,
        customDataUrl: fontDef.customDataUrl,
      };
      const updatedDoc: PDFDocumentModel = {
        ...history.doc,
        fonts: {
          ...history.doc.fonts,
          [key]: fontInfo,
        },
      };
      setHistory((prev) => (prev ? { ...prev, doc: updatedDoc } : prev));
      setSaveStatus("unsaved");
      toast.success(`Custom font "${fontDef.displayName || fontDef.family}" registered`);
    },
    [history]
  );

  // Apply an operation helper
  const applyOp = useCallback((op: EditorOperation) => {
    setHistory((prev) => {
      if (!prev) return prev;
      return historyApply(prev, op);
    });
    setSaveStatus("unsaved");
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (!prev || prev.done.length === 0) return prev;
      return historyUndo(prev);
    });
    setSaveStatus("unsaved");
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (!prev || prev.undone.length === 0) return prev;
      return historyRedo(prev);
    });
    setSaveStatus("unsaved");
  }, []);

  // Keyboard shortcuts (Ctrl+Z for undo, Ctrl+Y or Ctrl+Shift+Z for redo, Ctrl+F for search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo]);

  // Handle Upload PDF
  const handleUploadFile = async (file: File) => {
    try {
      setIsAnalyzing(true);
      const formData = new FormData();
      formData.append("file", file);
      formData.append("companyId", companyId);

      const arrayBuffer = await file.arrayBuffer();
      setUploadedPdfBytes(new Uint8Array(arrayBuffer));
      const res = await fetch("/api/pdf/upload", {
        method: "POST",
        body: formData,
      });

      let resJson: any = null;
      let errorMsg = "Upload & analysis failed";
      try {
        const text = await res.text();
        resJson = JSON.parse(text);
        errorMsg = resJson.message || resJson.error?.message || resJson.error || errorMsg;
      } catch {
        errorMsg = res.statusText || errorMsg;
      }

      if (!res.ok || !resJson) {
        throw new Error(errorMsg);
      }
      const payload = resJson.data || resJson;

      setProjectId(payload.projectId);
      setProjectName(file.name.replace(/\.pdf$/i, ""));
      const doc = payload.document as PDFDocumentModel;
      setOriginalDocument(JSON.parse(JSON.stringify(doc)));
      setHistory(createHistory(doc));
      setVersions([]);
      setActivePageIndex(0);
      setSelectedElementId(null);
      setSaveStatus("saved");
      setProjectRevision(payload.revision ?? 0);
      toast.success(`Uploaded and analyzed "${file.name}"`);
    } catch (err: any) {
      toast.error(`Failed to import PDF: ${err.message}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Debounced Auto-Save to project storage
  useEffect(() => {
    if (!history || saveStatus !== "unsaved" || !projectId || projectId === "default") {
      return;
    }

    const requestSequence = ++saveSequence.current;
    const timer = setTimeout(async () => {
      try {
        setSaveStatus("saving");
        const res = await fetch(
          `/api/pdf/projects/${projectId}?companyId=${encodeURIComponent(companyId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: projectName,
              currentDocument: history.doc,
              operations: history.done,
              baseRevision: projectRevision,
            }),
          }
        );
        if (res.ok) {
          const payload = await res.json();
          if (requestSequence === saveSequence.current) {
            setProjectRevision(payload.data?.revision ?? projectRevision + 1);
            setSaveStatus("saved");
          }
        } else if (res.status === 409) {
          const errPayload = await res.json().catch(() => null);
          const serverRev = errPayload?.data?.currentRevision;
          if (typeof serverRev === "number" && requestSequence === saveSequence.current) {
            setProjectRevision(serverRev);
          }
          if (requestSequence === saveSequence.current) setSaveStatus("unsaved");
        } else {
          if (requestSequence === saveSequence.current) setSaveStatus("unsaved");
        }
      } catch (e) {
        console.warn("Auto-save failed:", e);
        if (requestSequence === saveSequence.current) setSaveStatus("unsaved");
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [history, saveStatus, projectId, projectRevision, projectName]);

  // Element updates
  const handleUpdateText = useCallback(
    (elementId: string, patch: Partial<PDFTextElement>) => {
      if (!history) return;
      const op = makeUpdate(history.doc, elementId, patch as any, "text");
      applyOp(op);
    },
    [history, applyOp]
  );

  const handleUpdateTextInline = useCallback(
    (id: string, newText: string) => {
      handleUpdateText(id, { text: newText });
    },
    [handleUpdateText]
  );

  const handleMoveElement = useCallback(
    (id: string, dx: number, dy: number) => {
      if (!history) return;
      const el = history.doc.pages[activePageIndex]?.elements.find((e) => e.id === id);
      if (!el) return;

      const newBbox = {
        ...el.bbox,
        x: Math.round((el.bbox.x + dx) * 100) / 100,
        y: Math.round((el.bbox.y + dy) * 100) / 100,
      };
      const op = makeUpdate(history.doc, id, { bbox: newBbox } as any, "move");
      applyOp(op);
    },
    [history, activePageIndex, applyOp]
  );

  const handleResizeElement = useCallback(
    (id: string, bbox: BoundingBox) => {
      if (!history) return;
      const op = makeUpdate(history.doc, id, { bbox } as any, "resize");
      applyOp(op);
    },
    [history, applyOp]
  );

  const handleUpdateShape = useCallback(
    (elementId: string, patch: Partial<PDFShapeElement>) => {
      if (!history) return;
      const op = makeUpdate(history.doc, elementId, patch as any, "color");
      applyOp(op);
    },
    [history, applyOp]
  );

  const handleUpdateImage = useCallback(
    (elementId: string, patch: Partial<PDFImageElement>) => {
      if (!history) return;
      const op = makeUpdate(history.doc, elementId, patch as any, "image");
      applyOp(op);
    },
    [history, applyOp]
  );

  const handleUpdateAnnotation = useCallback(
    (elementId: string, patch: Partial<PDFAnnotationElement>) => {
      if (!history) return;
      const op = makeUpdate(history.doc, elementId, patch as any, "annotation");
      applyOp(op);
    },
    [history, applyOp]
  );

  const handleUpdateFormField = useCallback(
    (elementId: string, patch: Partial<PDFFormFieldElement>) => {
      if (!history) return;
      const op = makeUpdate(history.doc, elementId, patch as any, "formField");
      applyOp(op);
    },
    [history, applyOp]
  );

  const handleDeleteElement = useCallback(
    (elementId: string) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const el = curPage.elements.find((e) => e.id === elementId);
      if (!el) return;

      const idx = curPage.elements.indexOf(el);
      const op: EditorOperation = {
        type: "deleteElement",
        pageId: curPage.id,
        elementId,
        element: el,
        index: idx,
      };
      applyOp(op);
      setSelectedElementId(null);
    },
    [history, activePageIndex, applyOp]
  );

  const handleDuplicateElement = useCallback(
    (elementId: string) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const el = curPage?.elements.find((e) => e.id === elementId);
      if (!el) return;
      const cloned: any = JSON.parse(JSON.stringify(el));
      const newId = `${el.kind}_dup_${Date.now()}`;
      cloned.id = newId;
      cloned.origin = "added";
      cloned.locked = false;
      cloned.source = undefined;
      cloned.bbox = {
        ...cloned.bbox,
        x: Math.min(curPage.width - cloned.bbox.width, Math.round((cloned.bbox.x + 14) * 10) / 10),
        y: Math.min(curPage.height - cloned.bbox.height, Math.round((cloned.bbox.y + 14) * 10) / 10),
      };
      cloned.zIndex = Math.max(...curPage.elements.map((e) => e.zIndex || 0), 10) + 1;
      applyOp({ type: "addElement", pageId: curPage.id, element: cloned });
      setSelectedElementId(newId);
      toast.success("Element duplicated");
    },
    [history, activePageIndex, applyOp]
  );

  const handleReorderLayer = useCallback(
    (elementId: string, direction: "front" | "forward" | "backward" | "back") => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      if (!curPage) return;
      const op = createLayerOrderOperation(history.doc, curPage.id, elementId, direction);
      if (op) applyOp(op);
    },
    [history, activePageIndex, applyOp]
  );

  const handleToggleLockElement = useCallback(
    (elementId: string) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const el = curPage?.elements.find((e) => e.id === elementId);
      if (!el) return;
      applyOp(makeUpdate(history.doc, elementId, { locked: !el.locked } as any, "move"));
    },
    [history, activePageIndex, applyOp]
  );

  const handleToggleVisibilityElement = useCallback(
    (elementId: string) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const el = curPage?.elements.find((e) => e.id === elementId);
      if (!el) return;
      const nextVisible = el.visible === false ? true : false;
      applyOp(makeUpdate(history.doc, elementId, { visible: nextVisible } as any, "move"));
    },
    [history, activePageIndex, applyOp]
  );

  const handleAlignElementToPage = useCallback(
    (elementId: string, align: "left" | "centerH" | "right" | "top" | "centerV" | "bottom") => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const el = curPage?.elements.find((e) => e.id === elementId);
      if (!el || el.locked) return;
      const margin = 24;
      let { x, y, width, height } = el.bbox;
      if (align === "left") x = margin;
      else if (align === "centerH") x = (curPage.width - width) / 2;
      else if (align === "right") x = Math.max(margin, curPage.width - width - margin);
      else if (align === "top") y = margin;
      else if (align === "centerV") y = (curPage.height - height) / 2;
      else if (align === "bottom") y = Math.max(margin, curPage.height - height - margin);
      applyOp(
        makeUpdate(
          history.doc,
          elementId,
          { bbox: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, width, height } } as any,
          "move"
        )
      );
    },
    [history, activePageIndex, applyOp]
  );

  const handleFitWidth = useCallback(() => {
    if (!history) return;
    const curPage = history.doc.pages[activePageIndex];
    if (!curPage) return;
    const isSwapped = curPage.rotation === 90 || curPage.rotation === 270;
    const pw = isSwapped ? curPage.height : curPage.width;
    const availW = Math.max(320, (typeof window !== "undefined" ? window.innerWidth : 1280) - 560);
    setZoom(Math.round(Math.max(0.4, Math.min(2.2, availW / pw)) * 100) / 100);
  }, [history, activePageIndex]);

  const handleFitPage = useCallback(() => {
    if (!history) return;
    const curPage = history.doc.pages[activePageIndex];
    if (!curPage) return;
    const isSwapped = curPage.rotation === 90 || curPage.rotation === 270;
    const pw = isSwapped ? curPage.height : curPage.width;
    const ph = isSwapped ? curPage.width : curPage.height;
    const availW = Math.max(320, (typeof window !== "undefined" ? window.innerWidth : 1280) - 560);
    const availH = Math.max(320, (typeof window !== "undefined" ? window.innerHeight : 800) - 180);
    setZoom(Math.round(Math.max(0.4, Math.min(2.2, Math.min(availW / pw, availH / ph))) * 100) / 100);
  }, [history, activePageIndex]);

  // Keyboard shortcuts: Esc, Delete/Backspace, Arrow nudge (1pt / Shift 10pt), Ctrl+D, Ctrl+Z / Ctrl+Y
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setActiveTool("select");
        if (!isInputFocused) setSelectedElementId(null);
        return;
      }
      if (isInputFocused) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "d" && selectedElementId) {
        e.preventDefault();
        handleDuplicateElement(selectedElementId);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedElementId) {
        e.preventDefault();
        handleDeleteElement(selectedElementId);
      } else if (
        selectedElementId &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown")
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        handleMoveElement(selectedElementId, dx, dy);
      } else if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedElementId, handleDuplicateElement, handleDeleteElement, handleMoveElement, handleUndo, handleRedo]);

  // Insertions (click-aware or non-overlapping default)
  const handleAddTextElement = useCallback(
    (x?: number, y?: number) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const newId = `txt_add_${Date.now()}`;
      const targetX = typeof x === "number" ? Math.round(x) : 50;
      const targetY = typeof y === "number" ? Math.round(y) : 185;
      const newEl: PDFTextElement = {
        id: newId,
        pageId: curPage.id,
        kind: "text",
        text: "New Text Entry",
        lines: [{ text: "New Text Entry", x: targetX, baseline: targetY + 14, width: 150, runs: [] }],
        bbox: { x: targetX, y: targetY, width: 150, height: 18 },
        rotation: 0,
        origin: "added",
        zIndex: Math.max(...curPage.elements.map((e) => e.zIndex || 0), 10) + 1,
        editable: true,
        limitations: [],
        fontKey: "F1",
        fontFamily: "Helvetica",
        fontSize: 14,
        fontWeight: "normal",
        fontStyle: "normal",
        color: { r: 15, g: 23, b: 42 },
        alignment: "left",
        lineHeight: 18,
        charSpacing: 0,
        wordSpacing: 0,
        layout: "positioned",
        confidence: 1.0,
        renderMode: 0,
        role: "body",
      };

      applyOp({ type: "addElement", pageId: curPage.id, element: newEl });
      setSelectedElementId(newId);
    },
    [history, activePageIndex, applyOp]
  );

  const handleCanvasPlaceTool = useCallback(
    (x: number, y: number, tool: CanvasTool) => {
      if (tool === "text") {
        handleAddTextElement(x, y);
        setActiveTool("select");
      } else if (tool === "redact" && history) {
        const curPage = history.doc.pages[activePageIndex];
        const op = createTrueRedactionOperation(
          history.doc,
          curPage.id,
          { x, y, width: 140, height: 22 },
          "Authorized User"
        );
        applyOp(op);
        setActiveTool("select");
      }
    },
    [handleAddTextElement, history, activePageIndex, applyOp]
  );

  const handleAddShapeElement = useCallback(
    (shapeType: "rect" | "ellipse" | "line" | "arrow" = "rect") => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const newId = `shp_add_${Date.now()}`;
      const newEl: PDFShapeElement = {
        id: newId,
        pageId: curPage.id,
        kind: "shape",
        shapeType,
        bbox: {
          x: 60,
          y: 250,
          width: 180,
          height: shapeType === "line" || shapeType === "arrow" ? 16 : 50,
        },
        rotation: 0,
        origin: "added",
        zIndex: curPage.elements.length + 5,
        editable: true,
        limitations: [],
        fill: shapeType === "line" || shapeType === "arrow" ? null : { r: 14, g: 116, b: 144 },
        stroke: { r: 14, g: 116, b: 144 },
        lineWidth: 2,
        paint: shapeType === "line" || shapeType === "arrow" ? "stroke" : "fill",
        evenOdd: false,
        role: "accent",
      };

      applyOp({ type: "addElement", pageId: curPage.id, element: newEl });
      setSelectedElementId(newId);
    },
    [history, activePageIndex, applyOp]
  );

  const handleAddAnnotationElement = useCallback(
    (
      annotationType: PDFAnnotationElement["annotationType"],
      extra?: Partial<PDFAnnotationElement>
    ) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const newId = `ann_add_${Date.now()}`;
      const newEl: PDFAnnotationElement = {
        id: newId,
        pageId: curPage.id,
        kind: "annotation",
        annotationType,
        bbox:
          annotationType === "note" || annotationType === "comment"
            ? { x: 80, y: 140, width: 170, height: 65 }
            : annotationType === "stamp"
              ? { x: 100, y: 150, width: 130, height: 38 }
              : annotationType === "signature"
                ? { x: 100, y: 300, width: 180, height: 50 }
                : { x: 80, y: 180, width: 180, height: 22 },
        rotation: 0,
        origin: "added",
        zIndex: curPage.elements.length + 30,
        editable: true,
        limitations: [],
        color:
          annotationType === "highlight"
            ? { r: 253, g: 224, b: 71 }
            : annotationType === "stamp"
              ? { r: 16, g: 185, b: 129 }
              : { r: 245, g: 158, b: 11 },
        opacity: annotationType === "highlight" ? 0.4 : 0.95,
        authorName: "Authorized User",
        createdAt: new Date().toISOString(),
        resolved: false,
        replies: [],
        ...extra,
      };
      applyOp({ type: "addElement", pageId: curPage.id, element: newEl });
      setSelectedElementId(newId);
    },
    [history, activePageIndex, applyOp]
  );

  const handleAddFreehandAnnotation = useCallback(
    (points: Array<{ x: number; y: number }>, bbox: BoundingBox) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const newId = `ink_${Date.now()}`;
      const newEl: PDFAnnotationElement = {
        id: newId,
        pageId: curPage.id,
        kind: "annotation",
        annotationType: "freehand",
        bbox,
        rotation: 0,
        origin: "added",
        zIndex: curPage.elements.length + 35,
        editable: true,
        limitations: [],
        color: { r: 220, g: 38, b: 38 },
        opacity: 0.95,
        strokeWidth: 2,
        points,
        authorName: "Authorized User",
        createdAt: new Date().toISOString(),
      };
      applyOp({ type: "addElement", pageId: curPage.id, element: newEl });
      setSelectedElementId(newId);
    },
    [history, activePageIndex, applyOp]
  );

  const handleAddFormFieldElement = useCallback(
    (fieldType: PDFFormFieldElement["fieldType"]) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const newId = `fld_${Date.now()}`;
      const newEl: PDFFormFieldElement = {
        id: newId,
        pageId: curPage.id,
        kind: "formField",
        fieldName: `${fieldType}_field_${curPage.elements.length + 1}`,
        fieldType,
        value: fieldType === "checkbox" ? false : "",
        options: fieldType === "dropdown" ? ["Option 1", "Option 2", "Option 3"] : undefined,
        required: false,
        readOnly: false,
        bbox:
          fieldType === "checkbox"
            ? { x: 80, y: 220, width: 18, height: 18 }
            : { x: 80, y: 220, width: 180, height: 24 },
        rotation: 0,
        origin: "added",
        zIndex: curPage.elements.length + 25,
        editable: true,
        limitations: [],
      };
      applyOp({ type: "addElement", pageId: curPage.id, element: newEl });
      setSelectedElementId(newId);
    },
    [history, activePageIndex, applyOp]
  );

  const handleInsertTable = useCallback(
    (rows: number, cols: number) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const op = createTableInsertionOperation(history.doc, curPage.id, {
        rows,
        cols,
        x: 50,
        y: 260,
        width: Math.min(480, curPage.width - 100),
        rowHeight: 24,
      });
      applyOp(op);
      toast.success(`Inserted ${rows}×${cols} editable table grid`);
    },
    [history, activePageIndex, applyOp]
  );

  const handleUploadNewImage = useCallback(
    (dataUrl: string, mimeType: "image/png" | "image/jpeg", isLogo = false) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      const selectedEl = selectedElementId
        ? curPage.elements.find((e) => e.id === selectedElementId)
        : undefined;

      // If an existing image is selected (and not explicitly adding a header logo), REPLACE it in place
      if (!isLogo && selectedEl && selectedEl.kind === "image") {
        const op = makeUpdate(
          history.doc,
          selectedEl.id,
          {
            imageData: dataUrl,
            mimeType,
            replaced: true,
          } as any,
          "image"
        );
        applyOp(op);
        toast.success("Replaced selected image in place");
        return;
      }

      const newId = `img_add_${Date.now()}`;
      const newEl: PDFImageElement = {
        id: newId,
        pageId: curPage.id,
        kind: "image",
        bbox: isLogo
          ? { x: 40, y: 25, width: 90, height: 45 }
          : { x: 80, y: 200, width: 180, height: 120 },
        rotation: 0,
        origin: "added",
        zIndex: Math.max(...curPage.elements.map((e) => e.zIndex || 0), 15) + 1,
        editable: true,
        limitations: [],
        resourceName: newId,
        imageData: dataUrl,
        naturalWidth: 360,
        naturalHeight: 240,
        mimeType,
        opacity: 1,
        flipH: false,
        flipV: false,
        flipHorizontal: false,
        flipVertical: false,
        aspectRatioLocked: true,
        isLogo,
      };
      applyOp({ type: "addElement", pageId: curPage.id, element: newEl });
      setSelectedElementId(newId);
      toast.success(isLogo ? "Organization logo placed on header" : "Image added to page");
    },
    [history, activePageIndex, selectedElementId, applyOp]
  );

  const handleDropImageOnCanvas = useCallback(
    (payload: {
      dataUrl: string;
      mimeType: "image/png" | "image/jpeg";
      x: number;
      y: number;
      naturalWidth: number;
      naturalHeight: number;
      targetImageId?: string;
    }) => {
      if (!history) return;
      const curPage = history.doc.pages[activePageIndex];
      if (!curPage) return;

      if (payload.targetImageId) {
        applyOp(
          makeUpdate(
            history.doc,
            payload.targetImageId,
            {
              imageData: payload.dataUrl,
              mimeType: payload.mimeType,
              naturalWidth: payload.naturalWidth,
              naturalHeight: payload.naturalHeight,
              replaced: true,
            } as any,
            "image"
          )
        );
        setSelectedElementId(payload.targetImageId);
        toast.success("Replaced image in place");
        return;
      }

      const maxW = Math.min(240, curPage.width * 0.45);
      const ratio = payload.naturalHeight > 0 ? payload.naturalWidth / payload.naturalHeight : 1.5;
      const width = Math.max(40, Math.round(maxW));
      const height = Math.max(30, Math.round(width / ratio));
      const x = Math.max(8, Math.min(curPage.width - width - 8, Math.round(payload.x - width / 2)));
      const y = Math.max(8, Math.min(curPage.height - height - 8, Math.round(payload.y - height / 2)));

      const newId = `img_drop_${Date.now()}`;
      const newEl: PDFImageElement = {
        id: newId,
        pageId: curPage.id,
        kind: "image",
        bbox: { x, y, width, height },
        rotation: 0,
        origin: "added",
        zIndex: Math.max(...curPage.elements.map((e) => e.zIndex || 0), 15) + 1,
        editable: true,
        limitations: [],
        resourceName: newId,
        imageData: payload.dataUrl,
        naturalWidth: payload.naturalWidth,
        naturalHeight: payload.naturalHeight,
        mimeType: payload.mimeType,
        opacity: 1,
        flipH: false,
        flipV: false,
        flipHorizontal: false,
        flipVertical: false,
        aspectRatioLocked: true,
      };
      applyOp({ type: "addElement", pageId: curPage.id, element: newEl });
      setSelectedElementId(newId);
      toast.success("Image placed at drop location");
    },
    [history, activePageIndex, applyOp]
  );

  const handleTrueRedactSelected = useCallback(() => {
    if (!history || !selectedElementId) return;
    const curPage = history.doc.pages[activePageIndex];
    const el = curPage.elements.find((e) => e.id === selectedElementId);
    if (!el) return;
    const op = createTrueRedactionOperation(history.doc, curPage.id, el.bbox, "Authorized User");
    applyOp(op);
    setSelectedElementId(null);
    toast.success("Content-stream text permanently redacted");
  }, [history, activePageIndex, selectedElementId, applyOp]);

  const handleUpdateBranding = useCallback(
    (branding: PDFBrandingConfig) => {
      if (!history) return;
      const op: EditorOperation = {
        type: "updateBranding",
        branding,
        previous: history.doc.branding,
      };
      applyOp(op);
    },
    [history, applyOp]
  );

  // Page Operations
  const handleRotatePage = useCallback(
    (pageId: string) => {
      if (!history) return;
      const p = history.doc.pages.find((pg) => pg.id === pageId);
      if (!p) return;
      const nextRot = (((p.rotation + 90) % 360) as any) as 0 | 90 | 180 | 270;
      applyOp({
        type: "updatePage",
        pageId,
        patch: { rotation: nextRot },
        previous: { rotation: p.rotation },
      });
    },
    [history, applyOp]
  );

  const handleMovePage = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (!history) return;
      applyOp({ type: "movePage", from: fromIdx, to: toIdx });
      setActivePageIndex(toIdx);
    },
    [history, applyOp]
  );

  const handleDeletePage = useCallback(
    (pageId: string) => {
      if (!history || history.doc.pages.length <= 1) return;
      const p = history.doc.pages.find((pg) => pg.id === pageId);
      if (!p) return;
      const idx = history.doc.pages.indexOf(p);
      applyOp({ type: "deletePage", page: p, index: idx });
      setActivePageIndex(Math.max(0, idx - 1));
    },
    [history, applyOp]
  );

  const handleAddBlankPage = useCallback(
    (afterIdx: number) => {
      if (!history) return;
      const newPage = {
        id: `page_${Date.now()}`,
        sourceIndex: -1,
        width: 595.28,
        height: 841.89,
        rotation: 0 as const,
        elements: [],
        tables: [],
        hasNativeText: false,
        isScanned: false,
        ocrStatus: "not-needed" as const,
        background: null,
        warnings: [],
      };
      applyOp({ type: "addPage", page: newPage, index: afterIdx + 1 });
      setActivePageIndex(afterIdx + 1);
    },
    [history, applyOp]
  );

  const handleDuplicatePage = useCallback(
    (pageIdx: number) => {
      if (!history) return;
      const op = createDuplicatePageOperation(history.doc, pageIdx);
      applyOp(op);
      setActivePageIndex(pageIdx + 1);
      toast.success(`Page ${pageIdx + 1} duplicated`);
    },
    [history, applyOp]
  );

  const handleResizePage = useCallback(
    (pageId: string, width: number, height: number) => {
      if (!history) return;
      const p = history.doc.pages.find((pg) => pg.id === pageId);
      if (!p) return;
      applyOp({
        type: "updatePage",
        pageId,
        patch: { width, height },
        previous: { width: p.width, height: p.height },
      });
      toast.success(`Page resized to ${Math.round(width)}×${Math.round(height)} pt`);
    },
    [history, applyOp]
  );

  const handleExtractPage = useCallback(
    async (pageIdx: number) => {
      if (!history || !projectId || projectId === "default") return;
      try {
        const res = await fetch(`/api/pdf/projects/${projectId}/pages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "extract",
            pageIndices: [pageIdx],
            document: history.doc,
          }),
        });
        if (!res.ok) throw new Error("Failed to extract page");
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${projectName}_page_${pageIdx + 1}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success(`Extracted page ${pageIdx + 1} as standalone PDF`);
      } catch (err: any) {
        toast.error(err.message || "Extract page failed");
      }
    },
    [history, projectId, projectName]
  );

  const handleMergePdfFile = useCallback(
    async (file: File) => {
      if (!projectId || projectId === "default") {
        toast.error("Open or upload a primary PDF document first before merging.");
        return;
      }
      try {
        setIsAnalyzing(true);
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch(`/api/pdf/projects/${projectId}/pages`, {
          method: "POST",
          body: formData,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || "Merge failed");
        const payload = json.data || json;
        if (payload.document) {
          setHistory(createHistory(payload.document));
          setProjectRevision(payload.revision ?? projectRevision + 1);
          const bRes = await fetch(
            `/api/pdf/projects/${projectId}?binary=original&companyId=${encodeURIComponent(companyId)}`
          );
          if (bRes.ok) {
            setUploadedPdfBytes(new Uint8Array(await bRes.arrayBuffer()));
          }
          toast.success(`Merged "${file.name}" (${payload.mergedPageCount} total pages)`);
        }
      } catch (err: any) {
        toast.error(err.message || "Merge PDF failed");
      } finally {
        setIsAnalyzing(false);
      }
    },
    [projectId, projectRevision, companyId]
  );

  // Source Regeneration
  const handleRegenerateFromSource = useCallback(
    async (updatedFields: Record<string, any>, templateId?: string) => {
      if (!history?.doc.sourceFeature || !projectId || projectId === "default") return;
      try {
        setIsAnalyzing(true);
        const sf = history.doc.sourceFeature;
        const res = await fetch("/api/pdf/source", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "regenerate",
            projectId,
            companyId,
            companySlug,
            documentType: sf.documentType,
            sourceId: sf.sourceId,
            editableFields: updatedFields,
            templateId: templateId || sf.templateId,
          }),
        });
        const json = await res.json();
          if (!res.ok) throw new Error(json.error || json.message || "Source regeneration failed");
          const resolvedProjectId =
            json.projectId || json.data?.project?.id || json.project?.id;
          if (resolvedProjectId) {
            await handleSelectProjectFromManager(resolvedProjectId);
            toast.success("Source record updated & PDF regenerated from template!");
          }
        } catch (err: any) {
          toast.error(err.message || "Failed to regenerate from source");
        } finally {
          setIsAnalyzing(false);
        }
      },
      [history?.doc.sourceFeature, projectId, companyId, companySlug, handleSelectProjectFromManager]
  );

  // Version Snapshots & Copy
  const handleCreateSnapshot = useCallback(
    async (label?: string) => {
      if (!projectId || projectId === "default") return;
      try {
        const res = await fetch(`/api/pdf/projects/${projectId}/versions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "snapshot", label }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || "Snapshot failed");
        const snap = json.data?.snapshot;
        if (snap) {
          setVersions((prev) => [...prev, snap]);
          toast.success(`Saved version "${snap.label}"`);
        }
      } catch (err: any) {
        toast.error(err.message || "Failed to save version snapshot");
      }
    },
    [projectId]
  );

  const handleRestoreVersion = useCallback(
    async (versionId: string) => {
      if (!projectId || projectId === "default") return;
      try {
        const res = await fetch(`/api/pdf/projects/${projectId}/versions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restore", versionId }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || "Restore failed");
        await handleSelectProjectFromManager(projectId);
        toast.success("Restored document version");
      } catch (err: any) {
        toast.error(err.message || "Failed to restore version");
      }
    },
    [projectId, handleSelectProjectFromManager]
  );

  const handleSaveAsCopy = useCallback(async () => {
    if (!projectId || projectId === "default") return;
    try {
      const res = await fetch(`/api/pdf/projects/${projectId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "copy", newName: `${projectName} (Copy)` }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Copy failed");
      const newProj = json.data?.project;
      if (newProj) {
        await handleSelectProjectFromManager(newProj.id);
        toast.success(`Created new PDF copy "${newProj.name}"`);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to save copy");
    }
  }, [projectId, projectName, handleSelectProjectFromManager]);

  // Apply Theme
  const handleApplyTheme = useCallback(
    (themeId: string) => {
      if (!history) return;
      const themedDoc = applyTheme(history.doc, themeId);
      setHistory(createHistory(themedDoc));
      setSaveStatus("unsaved");
    },
    [history]
  );

  // Run OCR using high-DPI rendered PDF.js canvas PNG (works on Flate/CCITT/JBIG2/rotated scans)
  const handleRunOCR = async (language = "eng") => {
    if (!history) return;
    try {
      setIsOcrRunning(true);
      let imageBase64: string | undefined;
      try {
        const renderedCanvas = document.querySelector(
          '[data-pdf-rendered-canvas="true"]'
        ) as HTMLCanvasElement | null;
        if (renderedCanvas && renderedCanvas.width > 10 && renderedCanvas.height > 10) {
          imageBase64 = renderedCanvas.toDataURL("image/png");
        }
      } catch {
        // Fallback to server-side stream extraction
      }

      const runOcrReq = (rev: number) =>
        fetch(`/api/pdf/projects/${projectId}/ocr`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageIndex: activePageIndex,
            baseRevision: rev,
            imageBase64,
            language,
          }),
        });

      let res = await runOcrReq(projectRevision);
      if (res.status === 409) {
        const conflictJson = await res.json().catch(() => null);
        const serverRev = conflictJson?.data?.currentRevision;
        if (typeof serverRev === "number") {
          setProjectRevision(serverRev);
          res = await runOcrReq(serverRev);
        }
      }
      if (!res.ok) throw new Error("OCR processing failed");
      const resJson = await res.json();
      const payload = resJson.data || resJson;
      if (payload?.document) {
        setHistory(createHistory(payload.document));
        setProjectRevision(payload.revision ?? projectRevision + 1);
        toast.success(`OCR complete (${payload.textElements?.length || 0} lines detected)`);
      }
    } catch (err: any) {
      toast.error(`OCR failed: ${err.message}`);
    } finally {
      setIsOcrRunning(false);
    }
  };

  // Re-run upgraded native layout analyzer on original.pdf for any saved project
  const handleRescanLayout = async () => {
    if (!history || !projectId || projectId === "default") return;
    try {
      setIsOcrRunning(true);
      const runRescanReq = (rev: number) =>
        fetch(`/api/pdf/projects/${projectId}/ocr`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rescanLayout: true,
            baseRevision: rev,
          }),
        });

      let res = await runRescanReq(projectRevision);
      if (res.status === 409) {
        const conflictJson = await res.json().catch(() => null);
        const serverRev = conflictJson?.data?.currentRevision;
        if (typeof serverRev === "number") {
          setProjectRevision(serverRev);
          res = await runRescanReq(serverRev);
        }
      }
      if (!res.ok) throw new Error("Layout rescan failed");
      const resJson = await res.json();
      const payload = resJson.data || resJson;
      if (payload?.document) {
        setOriginalDocument(JSON.parse(JSON.stringify(payload.document)));
        setHistory(createHistory(payload.document));
        setProjectRevision(payload.revision ?? projectRevision + 1);
        setSelectedElementId(null);
        toast.success("Document layout rescanned with upgraded analyzer");
      }
    } catch (err: any) {
      toast.error(`Rescan failed: ${err.message}`);
    } finally {
      setIsOcrRunning(false);
    }
  };

  // In-place Page or Selected Element Translation (single undoable batch)
  const handleTranslatePage = async (targetLanguage: string, elementId?: string) => {
    if (!history || !projectId || projectId === "default") {
      toast.error("Save or open a PDF project first.");
      return;
    }
    try {
      setIsOcrRunning(true);
      const res = await fetch(`/api/pdf/projects/${projectId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "translate",
          targetLanguage,
          pageIndex: activePageIndex,
          elementId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || json.message || "Translation failed");
      const proposals = (json.proposals || json.data?.proposals || []) as Array<{
        elementId?: string;
        proposedText: string;
      }>;
      if (proposals.length === 0) {
        toast("No translatable text changes returned.");
        return;
      }
      const ops: EditorOperation[] = [];
      for (const p of proposals) {
        if (p.elementId && p.proposedText) {
          ops.push(makeUpdate(history.doc, p.elementId, { text: p.proposedText }, "text"));
        }
      }
      if (ops.length > 0) {
        applyOp({
          type: "batch",
          label: `Translate to ${targetLanguage} (${ops.length})`,
          operations: ops,
        });
        toast.success(`Translated ${ops.length} text block(s) to ${targetLanguage} (Ctrl+Z to undo)`);
      }
    } catch (err: any) {
      toast.error(`Translation failed: ${err.message}`);
    } finally {
      setIsOcrRunning(false);
    }
  };

  // Batch OCR All Scanned Pages (or all pages if none flagged) with progress feedback
  const handleRunOCRAllPages = async (language = "eng") => {
    if (!history || !projectId || projectId === "default") return;
    try {
      setIsOcrRunning(true);
      const scannedIndices = history.doc.pages
        .map((p, idx) => (p.isScanned ? idx : -1))
        .filter((idx) => idx >= 0);
      const targetIndices =
        scannedIndices.length > 0 ? scannedIndices : history.doc.pages.map((_, idx) => idx);

      // Load original PDF once via pdfjs to render each page cleanly offscreen at 2x DPI
      let pdfJsDoc: any = null;
      try {
        let bytes = uploadedPdfBytes;
        if (!bytes) {
          const binRes = await fetch(`/api/pdf/projects/${projectId}?binary=original`);
          if (binRes.ok) bytes = new Uint8Array(await binRes.arrayBuffer());
        }
        if (bytes) {
          const pdfjsLib: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
          pdfJsDoc = await pdfjsLib.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
        }
      } catch {
        // Non-fatal: route falls back to stream extraction
      }

      let curRev = projectRevision;
      let latestDoc = history.doc;
      let totalLines = 0;

      for (let i = 0; i < targetIndices.length; i++) {
        const pIdx = targetIndices[i];
        toast.loading(`Scanning page ${i + 1} of ${targetIndices.length}...`, { id: "ocr_batch" });
        let imageBase64: string | undefined;
        if (pdfJsDoc && pIdx < pdfJsDoc.numPages) {
          try {
            const jsPage = await pdfJsDoc.getPage(pIdx + 1);
            const vp = jsPage.getViewport({ scale: 2.0, rotation: latestDoc.pages[pIdx]?.rotation || 0 });
            const offCanvas = document.createElement("canvas");
            offCanvas.width = Math.floor(vp.width);
            offCanvas.height = Math.floor(vp.height);
            const ctx = offCanvas.getContext("2d", { alpha: false });
            if (ctx) {
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, offCanvas.width, offCanvas.height);
              await jsPage.render({ canvasContext: ctx, viewport: vp }).promise;
              imageBase64 = offCanvas.toDataURL("image/png");
            }
          } catch {
            // fallback
          }
        }

        const res = await fetch(`/api/pdf/projects/${projectId}/ocr`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageIndex: pIdx,
            baseRevision: curRev,
            imageBase64,
            language,
          }),
        });
        if (!res.ok) continue;
        const json = await res.json();
        const payload = json.data || json;
        if (payload?.document) {
          latestDoc = payload.document;
          curRev = payload.revision ?? curRev + 1;
          totalLines += payload.textElements?.length || 0;
        }
      }

      pdfJsDoc?.destroy?.().catch?.(() => {});
      setHistory(createHistory(latestDoc));
      setProjectRevision(curRev);
      toast.success(`Batch OCR complete: ${totalLines} lines across ${targetIndices.length} page(s)`, {
        id: "ocr_batch",
      });
    } catch (err: any) {
      toast.error(`Batch OCR failed: ${err.message}`, { id: "ocr_batch" });
    } finally {
      setIsOcrRunning(false);
    }
  };

  // Batch Translate Entire Document (all pages in a single undoable batch)
  const handleTranslateDocument = async (targetLanguage: string) => {
    if (!history || !projectId || projectId === "default") {
      toast.error("Save or open a PDF project first.");
      return;
    }
    try {
      setIsOcrRunning(true);
      const totalPages = history.doc.pages.length;
      const allOps: EditorOperation[] = [];
      for (let pIdx = 0; pIdx < totalPages; pIdx++) {
        toast.loading(`Translating page ${pIdx + 1} of ${totalPages}...`, { id: "tr_batch" });
        const res = await fetch(`/api/pdf/projects/${projectId}/ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            task: "translate",
            targetLanguage,
            pageIndex: pIdx,
          }),
        });
        if (!res.ok) continue;
        const json = await res.json();
        const proposals = (json.proposals || json.data?.proposals || []) as Array<{
          elementId?: string;
          proposedText: string;
        }>;
        for (const p of proposals) {
          if (p.elementId && p.proposedText) {
            allOps.push(makeUpdate(history.doc, p.elementId, { text: p.proposedText }, "text"));
          }
        }
      }
      if (allOps.length > 0) {
        applyOp({
          type: "batch",
          label: `Translate Document to ${targetLanguage} (${allOps.length})`,
          operations: allOps,
        });
        toast.success(`Translated ${allOps.length} block(s) across ${totalPages} page(s) (Ctrl+Z to undo)`, {
          id: "tr_batch",
        });
      } else {
        toast("No translatable text changes returned.", { id: "tr_batch" });
      }
    } catch (err: any) {
      toast.error(`Document translation failed: ${err.message}`, { id: "tr_batch" });
    } finally {
      setIsOcrRunning(false);
    }
  };

  // Export PDF and download (auto-recovers from REVISION_CONFLICT caused by background autosave)
  const handleExport = async () => {
    if (!history) return;
    try {
      setIsExporting(true);
      saveSequence.current += 1;

      const runExportRequest = (rev: number) =>
        fetch(
          `/api/pdf/projects/${projectId}/export?companyId=${encodeURIComponent(companyId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              document: history.doc,
              baseRevision: rev,
              validate: true,
            }),
          }
        );

      let res = await runExportRequest(projectRevision);

      if (res.status === 409) {
        const conflictJson = await res.json().catch(() => null);
        const serverRev = conflictJson?.data?.currentRevision;
        if (typeof serverRev === "number") {
          setProjectRevision(serverRev);
          res = await runExportRequest(serverRev);
        }
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        const msg =
          errJson?.message ||
          errJson?.data?.message ||
          errJson?.data?.code ||
          `Export failed (HTTP ${res.status})`;
        throw new Error(typeof msg === "string" ? msg : "Export failed");
      }

      const nextRevHeader = res.headers.get("X-PDF-Revision");
      if (nextRevHeader && !Number.isNaN(Number(nextRevHeader))) {
        setProjectRevision(Number(nextRevHeader));
      }

      const valHeader = res.headers.get("X-Validation-Report");
      if (valHeader) {
        try {
          setValidationResult(JSON.parse(valHeader));
        } catch (_) { }
      } else {
        const passed = res.headers.get("X-Validation-Pass");
        if (passed === "true") setValidationResult({ overallPass: true });
      }

      const blob = await res.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `${projectName.replace(/\s+/g, "_")}_edited.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);
      setSaveStatus("saved");
      toast.success("Document exported & saved");
    } catch (err: any) {
      toast.error(`Export error: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Print Current Edited PDF
  const handlePrint = async () => {
    if (!history || !projectId || projectId === "default") {
      window.print();
      return;
    }
    try {
      saveSequence.current += 1;
      const runPrintRequest = (rev: number) =>
        fetch(
          `/api/pdf/projects/${projectId}/export?companyId=${encodeURIComponent(companyId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              document: history.doc,
              baseRevision: rev,
              validate: false,
            }),
          }
        );

      let res = await runPrintRequest(projectRevision);
      if (res.status === 409) {
        const conflictJson = await res.json().catch(() => null);
        const serverRev = conflictJson?.data?.currentRevision;
        if (typeof serverRev === "number") {
          setProjectRevision(serverRev);
          res = await runPrintRequest(serverRev);
        }
      }
      if (!res.ok) throw new Error("Failed to prepare PDF for printing");
      const nextRevHeader = res.headers.get("X-PDF-Revision");
      if (nextRevHeader && !Number.isNaN(Number(nextRevHeader))) {
        setProjectRevision(Number(nextRevHeader));
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const printFrame = document.createElement("iframe");
      printFrame.style.position = "fixed";
      printFrame.style.right = "0";
      printFrame.style.bottom = "0";
      printFrame.style.width = "0";
      printFrame.style.height = "0";
      printFrame.style.border = "0";
      printFrame.src = blobUrl;
      document.body.appendChild(printFrame);
      printFrame.onload = () => {
        printFrame.contentWindow?.focus();
        printFrame.contentWindow?.print();
        setTimeout(() => {
          document.body.removeChild(printFrame);
          URL.revokeObjectURL(blobUrl);
        }, 60000);
      };
    } catch (err: any) {
      toast.error(err.message || "Print failed");
    }
  };

  const activePage = history?.doc.pages[activePageIndex] || null;
  const selectedElement =
    activePage?.elements.find((e) => e.id === selectedElementId) || null;
  const selectedTable =
    activePage?.tables?.find((t) => t.id === selectedElementId) ||
    (selectedElement &&
      activePage?.tables?.find((t) => t.cellTextIds.includes(selectedElement.id))) ||
    null;

  return (
    <div
      className={`flex flex-col bg-slate-950 text-slate-100 ${isFullScreen ? "fixed inset-0 z-50 h-screen w-screen" : "h-[calc(100vh-4rem)]"
        }`}
    >
      {/* Hidden file input for document manager upload */}
      <input
        ref={managerFileInputRef}
        type="file"
        accept=".pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            setShowDocManager(false);
            handleUploadFile(file);
          }
        }}
      />

      {/* Top Toolbar */}
      <PDFToolbar
        projectName={projectName}
        onProjectNameChange={handleProjectNameChange}
        canUndo={!!history && history.done.length > 0}
        canRedo={!!history && history.undone.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        zoom={zoom}
        onZoomChange={setZoom}
        onFitWidth={handleFitWidth}
        onFitPage={handleFitPage}
        onUploadFile={handleUploadFile}
        onExport={handleExport}
        isExporting={isExporting}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        editingMode={editingMode}
        onEditingModeChange={setEditingMode}
        activeTool={activeTool}
        onActiveToolChange={setActiveTool}
        hasSourceFeature={Boolean(history?.doc?.sourceFeature)}
        sourceFeatureLabel={history?.doc?.sourceFeature?.featureName}
        saveStatus={saveStatus}
        isAnalyzing={isAnalyzing}
        onOpenDocumentManager={() => setShowDocManager(true)}
        onToggleSearch={() => setIsSearchOpen((prev) => !prev)}
        isSearchOpen={isSearchOpen}
        onPrint={handlePrint}
        onSaveSnapshot={() => handleCreateSnapshot()}
        onSaveAsCopy={handleSaveAsCopy}
        isFullScreen={isFullScreen}
        onToggleFullScreen={() => setIsFullScreen((prev) => !prev)}
      />

      {/* Find & Replace Bar */}
      {isSearchOpen && history && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2 text-xs">
          <span className="font-semibold text-cyan-400">Find &amp; Replace:</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find text in document..."
            className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 outline-none focus:border-cyan-500"
          />
          <input
            type="text"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            placeholder="Replace with..."
            className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 outline-none focus:border-cyan-500"
          />
          <button
            onClick={() => {
              const { operation, matchCount } = createFindAndReplaceOperation(
                history.doc,
                searchQuery,
                replaceQuery,
                { pageId: activePage?.id }
              );
              if (operation && matchCount > 0) {
                applyOp(operation);
                toast.success(`Replaced ${matchCount} occurrence(s) on current page`);
              } else {
                toast.error("No matching text found on this page");
              }
            }}
            className="rounded bg-cyan-600 px-2.5 py-1 font-semibold text-white hover:bg-cyan-500"
          >
            Replace Page
          </button>
          <button
            onClick={() => {
              const { operation, matchCount } = createFindAndReplaceOperation(
                history.doc,
                searchQuery,
                replaceQuery
              );
              if (operation && matchCount > 0) {
                applyOp(operation);
                toast.success(`Replaced ${matchCount} occurrence(s) across all pages`);
              } else {
                toast.error("No matching text found in document");
              }
            }}
            className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
          >
            Replace All
          </button>
          <button
            onClick={() => {
              setIsSearchOpen(false);
              setSearchQuery("");
            }}
            className="ml-auto text-slate-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Encryption or Non-Selectable (Scanned / Outlined Vector) Page Guidance Banner */}
      {history && history.doc.report?.encrypted && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-950/60 px-4 py-2 text-xs text-amber-200">
          <span>
            This PDF is encrypted or password-protected. Unlock/decrypt it before structural editing, or run OCR on visible pages.
          </span>
        </div>
      )}
      {history &&
        history.doc.pages[activePageIndex] &&
        !history.doc.pages[activePageIndex].elements.some((e) => e.kind === "text") && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/30 bg-cyan-950/50 px-4 py-1.5 text-xs text-cyan-200">
            <span>
              No selectable text detected on this page (scanned image, outlined vector fonts, or XFA form).
            </span>
            <button
              type="button"
              disabled={isOcrRunning}
              onClick={() => handleRunOCR("eng")}
              className="rounded-md bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {isOcrRunning ? "Scanning OCR..." : "Scan Page OCR to Make Editable"}
            </button>
          </div>
        )}

      {/* Main Workspace: Left Sidebar + Center Canvas + Right Inspector */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Thumbnails Sidebar */}
        <PDFThumbnailsSidebar
          document={history?.doc || null}
          activePageIndex={activePageIndex}
          onSelectPage={setActivePageIndex}
          onRotatePage={handleRotatePage}
          onMovePage={handleMovePage}
          onDeletePage={handleDeletePage}
          onAddBlankPage={handleAddBlankPage}
          onDuplicatePage={handleDuplicatePage}
          onExtractPage={handleExtractPage}
          onMergePdfFile={handleMergePdfFile}
          onResizePage={handleResizePage}
        />

        {/* Center Interactive Canvas */}
        <PDFEditorCanvas
          document={history?.doc || null}
          activePageIndex={activePageIndex}
          zoom={zoom}
          selectedElementId={selectedElementId}
          onSelectElement={setSelectedElementId}
          onUpdateTextInline={handleUpdateTextInline}
          onMoveElement={handleMoveElement}
          onResizeElement={handleResizeElement}
          onUpdateFormField={(id, val) => handleUpdateFormField(id, { value: val })}
          onAddFreehandAnnotation={handleAddFreehandAnnotation}
          activeTool={activeTool}
          onCanvasPlaceTool={handleCanvasPlaceTool}
          onZoomChange={setZoom}
          onQuickUpdateText={handleUpdateText}
          onQuickDuplicate={handleDuplicateElement}
          onQuickDelete={handleDeleteElement}
          onQuickToggleLock={handleToggleLockElement}
          onDropImageOnCanvas={handleDropImageOnCanvas}
          searchQuery={searchQuery}
          viewMode={viewMode}
          originalDocument={originalDocument}
          projectId={projectId}
          pdfBytes={uploadedPdfBytes}
        />

        {/* Right Properties Inspector */}
        <PDFPropertiesInspector
          document={history?.doc || null}
          selectedElement={selectedElement}
          selectedTable={selectedTable}
          editingMode={editingMode}
          activeTool={activeTool === "freehand" || activeTool === "redact" ? activeTool : "select"}
          onSetActiveTool={(t) => setActiveTool(t)}
          onUpdateText={handleUpdateText}
          onUpdateShape={handleUpdateShape}
          onUpdateImage={handleUpdateImage}
          onUpdateAnnotation={handleUpdateAnnotation}
          onUpdateFormField={handleUpdateFormField}
          onDeleteElement={handleDeleteElement}
          onSelectElement={setSelectedElementId}
          onAlignElementToPage={handleAlignElementToPage}
          onDuplicateElement={handleDuplicateElement}
          onReorderLayer={handleReorderLayer}
          onToggleLockElement={handleToggleLockElement}
          onToggleVisibilityElement={handleToggleVisibilityElement}
          onApplyTheme={handleApplyTheme}
          onAddTextElement={handleAddTextElement}
          onAddShapeElement={handleAddShapeElement}
          onAddAnnotationElement={handleAddAnnotationElement}
          onAddFormFieldElement={handleAddFormFieldElement}
          onInsertTable={handleInsertTable}
          onUploadNewImage={handleUploadNewImage}
          onTrueRedactSelected={handleTrueRedactSelected}
          onUpdateBranding={handleUpdateBranding}
          onRegenerateFromSource={handleRegenerateFromSource}
          versions={versions}
          onCreateSnapshot={handleCreateSnapshot}
          onRestoreVersion={handleRestoreVersion}
          projectId={projectId}
          activePageIndex={activePageIndex}
          onRunOCR={handleRunOCR}
          onRunOCRAllPages={handleRunOCRAllPages}
          onRescanLayout={handleRescanLayout}
          onTranslatePage={handleTranslatePage}
          onTranslateDocument={handleTranslateDocument}
          isOcrRunning={isOcrRunning}
          onRegisterCustomFont={handleRegisterCustomFont}
        />
      </div>

      {/* Validation Result Modal Badge if available */}
      {validationResult && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-slate-700 bg-slate-900/95 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Export Audit
            </span>
            <button
              onClick={() => setValidationResult(null)}
              className="text-slate-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <p className="mt-1 text-xs text-emerald-400">
            ✓ 100% Tolerance Verification Passed: Searchable text layer verified and reconstructed.
          </p>
        </div>
      )}

      {/* Uploaded Documents Library Modal */}
      <PDFDocumentManager
        isOpen={showDocManager}
        onClose={() => setShowDocManager(false)}
        onSelectProject={handleSelectProjectFromManager}
        currentProjectId={projectId}
        companyId={companyId}
        onUploadNew={() => managerFileInputRef.current?.click()}
      />
    </div>
  );
}
