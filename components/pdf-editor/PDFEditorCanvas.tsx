"use client";

import React, { useState, useRef, useEffect } from "react";
import type {
  PDFAnnotationElement,
  PDFDocumentModel,
  PDFElement,
  PDFFormFieldElement,
  PDFImageElement,
  PDFPageModel,
  PDFShapeElement,
  PDFTextElement,
  Rect,
  RGBColor,
} from "@/lib/pdf-editor/model/types";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  getViewportSize,
  pagePointToScreen,
  pageRectToScreen,
  screenDeltaToPageDelta,
  screenPointToPage,
  clampToPage,
} from "@/lib/pdf-editor/model/coordinates";
import {
  detectTextOverflow,
  pickElementAtPoint,
  resolveElementBackdropColor,
} from "@/lib/pdf-editor/model/hit-test";

if (typeof window !== "undefined" && (pdfjs as any).GlobalWorkerOptions) {
  (pdfjs as any).GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
}

export type CanvasTool =
  | "select"
  | "text"
  | "image"
  | "rect"
  | "circle"
  | "line"
  | "arrow"
  | "table"
  | "highlight"
  | "note"
  | "freehand"
  | "stamp"
  | "signature"
  | "redact"
  | "formField";

export interface PDFEditorCanvasProps {
  document: PDFDocumentModel | null;
  activePageIndex: number;
  zoom: number;
  selectedElementId: string | null;
  onSelectElement: (id: string | null) => void;
  onUpdateTextInline: (id: string, newText: string) => void;
  onMoveElement: (id: string, dx: number, dy: number) => void;
  onResizeElement?: (id: string, newBbox: Rect) => void;
  onUpdateFormField?: (id: string, newValue: string | boolean) => void;
  onAddFreehandAnnotation?: (points: Array<{ x: number; y: number }>, bbox: Rect) => void;
  viewMode: "edited" | "compare" | "original";
  originalDocument?: PDFDocumentModel | null;
  projectId?: string;
  pdfBytes?: Uint8Array | null;
  activeTool?: CanvasTool;
  onCanvasPlaceTool?: (x: number, y: number, tool: CanvasTool) => void;
  onZoomChange?: (newZoom: number) => void;
  onQuickUpdateText?: (id: string, patch: Partial<PDFTextElement>) => void;
  onQuickDuplicate?: (id: string) => void;
  onQuickDelete?: (id: string) => void;
  onQuickToggleLock?: (id: string) => void;
  onDropImageOnCanvas?: (payload: {
    dataUrl: string;
    mimeType: "image/png" | "image/jpeg";
    x: number;
    y: number;
    naturalWidth: number;
    naturalHeight: number;
    targetImageId?: string;
  }) => void;
  searchQuery?: string;
}

function rgbToCss(c?: RGBColor | null, defaultColor = "transparent"): string {
  if (!c) return defaultColor;
  return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
}

type ResizeHandleDir = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const PDFEditorCanvas: React.FC<PDFEditorCanvasProps> = ({
  document,
  activePageIndex,
  zoom,
  selectedElementId,
  onSelectElement,
  onUpdateTextInline,
  onMoveElement,
  onResizeElement,
  onUpdateFormField,
  onAddFreehandAnnotation,
  viewMode,
  originalDocument,
  projectId,
  pdfBytes: propPdfBytes,
  activeTool = "select",
  onCanvasPlaceTool,
  onZoomChange,
  onQuickUpdateText,
  onQuickDuplicate,
  onQuickDelete,
  onQuickToggleLock,
  onDropImageOnCanvas,
  searchQuery = "",
}) => {
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    elementId: string;
    startX: number;
    startY: number;
    origBbox: Rect;
    moved: boolean;
  } | null>(null);

  const [resizeState, setResizeState] = useState<{
    elementId: string;
    handle: ResizeHandleDir;
    startX: number;
    startY: number;
    origBbox: Rect;
    lockAspect?: boolean;
  } | null>(null);

  // Local transient preview during drag/resize so we commit ONE undo operation on pointerup
  const [liveBboxOverride, setLiveBboxOverride] = useState<{
    elementId: string;
    bbox: Rect;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number } | null>(null);

  const [freehandPoints, setFreehandPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [isDrawingFreehand, setIsDrawingFreehand] = useState(false);
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const [isDragOverImage, setIsDragOverImage] = useState(false);
  const [panState, setPanState] = useState<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const [rawPdfBytes, setRawPdfBytes] = useState<Uint8Array | null>(propPdfBytes || null);
  const [pdfDocProxy, setPdfDocProxy] = useState<any>(null);
  const [isCanvasRendering, setIsCanvasRendering] = useState<boolean>(false);
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<any>(null);
  const compareRenderTaskRef = useRef<any>(null);

  useEffect(() => {
    if (propPdfBytes) {
      setRawPdfBytes(propPdfBytes);
      return;
    }
    if (!projectId || projectId === "default") return;

    let cancelled = false;
    async function loadBytes() {
      try {
        const res = await fetch(`/api/pdf/projects/${projectId}?binary=original`);
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        if (!cancelled) {
          setRawPdfBytes(new Uint8Array(buf));
        }
      } catch (err) {
        console.warn("Failed to load binary PDF for canvas render:", err);
      }
    }
    loadBytes();
    return () => {
      cancelled = true;
    };
  }, [projectId, propPdfBytes]);

  // Cache parsed PDF.js document proxy per rawPdfBytes (never re-parse on text/element edits)
  useEffect(() => {
    if (!rawPdfBytes) {
      setPdfDocProxy(null);
      return;
    }
    let cancelled = false;
    let loadedDoc: any = null;
    const loadingTask = (pdfjs as any).getDocument({
      data: rawPdfBytes.slice(),
      useSystemFonts: true,
      disableFontFace: false,
    });
    loadingTask.promise
      .then((doc: any) => {
        if (cancelled) {
          doc?.destroy?.().catch?.(() => {});
          return;
        }
        loadedDoc = doc;
        setPdfDocProxy(doc);
      })
      .catch((err: any) => {
        if (!cancelled) console.warn("PDF.js document load notice:", err);
      });

    return () => {
      cancelled = true;
      try {
        loadingTask.destroy?.();
      } catch {}
      if (loadedDoc) {
        try {
          loadedDoc.destroy?.();
        } catch {}
      }
    };
  }, [rawPdfBytes]);

  const activePageMeta = document?.pages?.[activePageIndex];
  const activeSourceIndex = activePageMeta?.sourceIndex ?? null;
  const activePageRotation = activePageMeta?.rotation ?? 0;

  useEffect(() => {
    if (!pdfDocProxy || !activePageMeta) return;

    let isMounted = true;
    async function renderPage() {
      try {
        setIsCanvasRendering(true);
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
        }
        if (compareRenderTaskRef.current) {
          try {
            compareRenderTaskRef.current.cancel();
          } catch {}
        }

        const pNum = Math.min(
          (activeSourceIndex !== null ? activeSourceIndex : activePageIndex) + 1,
          pdfDocProxy.numPages
        );
        const page = await pdfDocProxy.getPage(Math.max(1, pNum));
        if (!isMounted) return;

        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        const viewport = page.getViewport({ scale: zoom, rotation: activePageRotation });

        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;

          const ctx = canvas.getContext("2d", { alpha: false });
          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            if (activeSourceIndex !== null) {
              const renderContext = {
                canvasContext: ctx,
                viewport,
                transform: dpr > 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
              };
              const task = page.render(renderContext);
              renderTaskRef.current = task;
              await task.promise;
            }
          }
        }

        if (viewMode === "compare" && compareCanvasRef.current && activeSourceIndex !== null) {
          const compCanvas = compareCanvasRef.current;
          compCanvas.width = Math.floor(viewport.width * dpr);
          compCanvas.height = Math.floor(viewport.height * dpr);
          compCanvas.style.width = `${viewport.width}px`;
          compCanvas.style.height = `${viewport.height}px`;
          const compCtx = compCanvas.getContext("2d", { alpha: false });
          if (compCtx) {
            compCtx.fillStyle = "#ffffff";
            compCtx.fillRect(0, 0, compCanvas.width, compCanvas.height);
            const compTask = page.render({
              canvasContext: compCtx,
              viewport,
              transform: dpr > 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
            });
            compareRenderTaskRef.current = compTask;
            await compTask.promise;
          }
        }
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException") {
          console.warn("PDF.js canvas render notice:", err);
        }
      } finally {
        if (isMounted) setIsCanvasRendering(false);
      }
    }

    renderPage();
    return () => {
      isMounted = false;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }
      if (compareRenderTaskRef.current) {
        try {
          compareRenderTaskRef.current.cancel();
        } catch {}
      }
    };
  }, [pdfDocProxy, activePageIndex, activeSourceIndex, activePageRotation, zoom, viewMode]);

  // Spacebar hand-pan mode (ignoring when typing in inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      setIsSpaceHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsSpaceHeld(false);
        setPanState(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  if (!document || !document.pages[activePageIndex]) {
    return (
      <main className="flex flex-1 items-center justify-center bg-slate-950 p-8 text-center">
        <div className="max-w-md rounded-2xl border border-slate-800 bg-slate-900/60 p-8 backdrop-blur-md">
          <h2 className="text-base font-semibold text-slate-100">No Document Open</h2>
          <p className="mt-1 text-xs text-slate-400">
            Select an uploaded document or import a new PDF file to inspect and edit.
          </p>
        </div>
      </main>
    );
  }

  const activePage = document.pages[activePageIndex];
  const { width: viewportWidth, height: viewportHeight } = getViewportSize(
    activePage.width,
    activePage.height,
    activePage.rotation,
    zoom
  );

  const toScreenRect = (rect: Rect, page: PDFPageModel = activePage) =>
    pageRectToScreen(rect, page.width, page.height, page.rotation, zoom);

  const getEffectiveBbox = (element: PDFElement): Rect =>
    liveBboxOverride && liveBboxOverride.elementId === element.id
      ? liveBboxOverride.bbox
      : element.bbox;

  /**
   * Smart backdrop color sampling for ANY PDF design (colored banners, shaded tables,
   * gradients, scanned pages). Samples the rendered PDF.js canvas perimeter pixels
   * and falls back to enclosing filled shapes / page.background.
   */
  const sampleBackdropCss = (rect: Rect, page: PDFPageModel, zIndex?: number, excludeId?: string): string => {
    const canvas = canvasRef.current;
    if (canvas && canvas.width > 4 && canvas.height > 4) {
      try {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = canvas.width / Math.max(1, viewportWidth);
          const sr = toScreenRect(rect, page);
          const pts: Array<[number, number]> = [
            [Math.max(1, Math.min(canvas.width - 2, Math.round((sr.x - 1) * dpr))), Math.max(1, Math.min(canvas.height - 2, Math.round((sr.y - 1) * dpr)))],
            [Math.max(1, Math.min(canvas.width - 2, Math.round((sr.x + sr.width + 1) * dpr))), Math.max(1, Math.min(canvas.height - 2, Math.round((sr.y - 1) * dpr)))],
            [Math.max(1, Math.min(canvas.width - 2, Math.round((sr.x - 1) * dpr))), Math.max(1, Math.min(canvas.height - 2, Math.round((sr.y + sr.height + 1) * dpr)))],
            [Math.max(1, Math.min(canvas.width - 2, Math.round((sr.x + sr.width + 1) * dpr))), Math.max(1, Math.min(canvas.height - 2, Math.round((sr.y + sr.height + 1) * dpr)))],
          ];
          const rs: number[] = [];
          const gs: number[] = [];
          const bs: number[] = [];
          for (const [px, py] of pts) {
            const d = ctx.getImageData(px, py, 1, 1).data;
            rs.push(d[0]);
            gs.push(d[1]);
            bs.push(d[2]);
          }
          rs.sort((a, b) => a - b);
          gs.sort((a, b) => a - b);
          bs.sort((a, b) => a - b);
          return `rgb(${rs[1]}, ${gs[1]}, ${bs[1]})`;
        }
      } catch {
        // Fallback to vector shape backdrop below
      }
    }
    return rgbToCss(resolveElementBackdropColor(page, rect, zIndex, excludeId), "#ffffff");
  };

  const handlePointerDown = (e: React.PointerEvent, element: PDFElement) => {
    if (element.locked) return;
    e.stopPropagation();

    // In Text Mode, clicking an existing text element selects & opens inline editing without arming drag
    if (activeTool === "text" && element.kind === "text") {
      onSelectElement(element.id);
      setEditingTextId(element.id);
      return;
    }

    onSelectElement(element.id);
    if (editingTextId === element.id) return;

    setDragState({
      elementId: element.id,
      startX: e.clientX,
      startY: e.clientY,
      origBbox: { ...element.bbox },
      moved: false,
    });
  };

  const handleResizeStart = (
    e: React.PointerEvent,
    element: PDFElement,
    handle: ResizeHandleDir
  ) => {
    if (element.locked) return;
    e.stopPropagation();
    setResizeState({
      elementId: element.id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      origBbox: { ...element.bbox },
      lockAspect: element.kind === "image" && Boolean((element as PDFImageElement).aspectRatioLocked),
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (panState && scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = panState.scrollLeft - (e.clientX - panState.startX);
      scrollContainerRef.current.scrollTop = panState.scrollTop - (e.clientY - panState.startY);
      return;
    }

    if (isDrawingFreehand) {
      const pageEl = e.currentTarget.querySelector("[data-pdf-page-overlay]") as HTMLElement | null;
      if (pageEl) {
        const pRect = pageEl.getBoundingClientRect();
        const pt = clampToPage(
          screenPointToPage(
            e.clientX - pRect.left,
            e.clientY - pRect.top,
            activePage.width,
            activePage.height,
            activePage.rotation,
            zoom
          ),
          activePage.width,
          activePage.height
        );
        setFreehandPoints((prev) => [...prev, pt]);
      }
      return;
    }

    if (resizeState && onResizeElement) {
      const { x: dx, y: dy } = screenDeltaToPageDelta(
        e.clientX - resizeState.startX,
        e.clientY - resizeState.startY,
        activePage.rotation,
        zoom
      );
      let { x, y, width, height } = resizeState.origBbox;
      const h = resizeState.handle;

      if (h.includes("e")) width = Math.max(12, width + dx);
      if (h.includes("s")) height = Math.max(10, height + dy);
      if (h.includes("w")) {
        const nextW = Math.max(12, width - dx);
        x += width - nextW;
        width = nextW;
      }
      if (h.includes("n")) {
        const nextH = Math.max(10, height - dy);
        y += height - nextH;
        height = nextH;
      }

      if (resizeState.lockAspect && resizeState.origBbox.height > 0) {
        const ratio = resizeState.origBbox.width / resizeState.origBbox.height;
        height = Math.max(10, width / ratio);
      }

      setLiveBboxOverride({
        elementId: resizeState.elementId,
        bbox: {
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          width: Math.round(width * 10) / 10,
          height: Math.round(height * 10) / 10,
        },
      });
      return;
    }

    if (!dragState) return;
    const rawDist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    if (!dragState.moved && rawDist < 3) return;

    const { x: dx, y: dy } = screenDeltaToPageDelta(
      e.clientX - dragState.startX,
      e.clientY - dragState.startY,
      activePage.rotation,
      zoom
    );

    if (!dragState.moved) {
      setDragState((prev) => (prev ? { ...prev, moved: true } : null));
    }

    // Snap-to-alignment guides (4pt threshold against page center & sibling edges)
    const SNAP_TOL = 4;
    let nextX = dragState.origBbox.x + dx;
    let nextY = dragState.origBbox.y + dy;
    const w = dragState.origBbox.width;
    const h = dragState.origBbox.height;
    let guideX: number | undefined;
    let guideY: number | undefined;

    const targetXs = [activePage.width / 2];
    const targetYs = [activePage.height / 2];
    for (const sib of activePage.elements) {
      if (sib.id === dragState.elementId || sib.visible === false) continue;
      targetXs.push(sib.bbox.x, sib.bbox.x + sib.bbox.width / 2, sib.bbox.x + sib.bbox.width);
      targetYs.push(sib.bbox.y, sib.bbox.y + sib.bbox.height / 2, sib.bbox.y + sib.bbox.height);
    }

    for (const tx of targetXs) {
      if (Math.abs(nextX - tx) <= SNAP_TOL) { nextX = tx; guideX = tx; break; }
      if (Math.abs(nextX + w / 2 - tx) <= SNAP_TOL) { nextX = tx - w / 2; guideX = tx; break; }
      if (Math.abs(nextX + w - tx) <= SNAP_TOL) { nextX = tx - w; guideX = tx; break; }
    }
    for (const ty of targetYs) {
      if (Math.abs(nextY - ty) <= SNAP_TOL) { nextY = ty; guideY = ty; break; }
      if (Math.abs(nextY + h / 2 - ty) <= SNAP_TOL) { nextY = ty - h / 2; guideY = ty; break; }
      if (Math.abs(nextY + h - ty) <= SNAP_TOL) { nextY = ty - h; guideY = ty; break; }
    }

    setSnapGuides(guideX !== undefined || guideY !== undefined ? { x: guideX, y: guideY } : null);

    setLiveBboxOverride({
      elementId: dragState.elementId,
      bbox: {
        ...dragState.origBbox,
        x: Math.round(nextX * 10) / 10,
        y: Math.round(nextY * 10) / 10,
      },
    });
  };

  const handlePointerUp = () => {
    if (isDrawingFreehand) {
      setIsDrawingFreehand(false);
      if (freehandPoints.length >= 2 && onAddFreehandAnnotation) {
        const xs = freehandPoints.map((p) => p.x);
        const ys = freehandPoints.map((p) => p.y);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const maxX = Math.max(...xs);
        const maxY = Math.max(...ys);
        onAddFreehandAnnotation(freehandPoints, {
          x: minX,
          y: minY,
          width: Math.max(12, maxX - minX),
          height: Math.max(12, maxY - minY),
        });
      }
      setFreehandPoints([]);
    }

    // Commit a single coalesced undo operation on drag/resize completion
    if (resizeState && liveBboxOverride && liveBboxOverride.elementId === resizeState.elementId && onResizeElement) {
      onResizeElement(resizeState.elementId, liveBboxOverride.bbox);
    } else if (dragState && dragState.moved && liveBboxOverride && liveBboxOverride.elementId === dragState.elementId) {
      const dx = liveBboxOverride.bbox.x - dragState.origBbox.x;
      const dy = liveBboxOverride.bbox.y - dragState.origBbox.y;
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
        onMoveElement(dragState.elementId, dx, dy);
      }
    }

    setLiveBboxOverride(null);
    setSnapGuides(null);
    setPanState(null);
    setDragState(null);
    setResizeState(null);
  };

  const renderResizeHandles = (element: PDFElement) => {
    if (!onResizeElement) return null;
    const dirs: ResizeHandleDir[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
    const posStyles: Record<ResizeHandleDir, React.CSSProperties> = {
      nw: { top: -4, left: -4, cursor: "nwse-resize" },
      n: { top: -4, left: "calc(50% - 4px)", cursor: "ns-resize" },
      ne: { top: -4, right: -4, cursor: "nesw-resize" },
      e: { top: "calc(50% - 4px)", right: -4, cursor: "ew-resize" },
      se: { bottom: -4, right: -4, cursor: "nwse-resize" },
      s: { bottom: -4, left: "calc(50% - 4px)", cursor: "ns-resize" },
      sw: { bottom: -4, left: -4, cursor: "nesw-resize" },
      w: { top: "calc(50% - 4px)", left: -4, cursor: "ew-resize" },
    };

    return (
      <>
        {dirs.map((d) => (
          <div
            key={d}
            onPointerDown={(e) => handleResizeStart(e, element, d)}
            className="absolute h-2.5 w-2.5 rounded-full border border-slate-950 bg-cyan-400 shadow"
            style={{ ...posStyles[d], zIndex: 95 }}
          />
        ))}
      </>
    );
  };

  const renderInteractiveOverlay = (page: PDFPageModel, isReadOnly = false) => {
    const branding = document.branding;
    const normSearch = searchQuery.trim().toLowerCase();

    return (
      <div
        data-pdf-page-overlay="true"
        className={`absolute inset-0 select-none overflow-hidden ${
          !isReadOnly && activeTool !== "select" ? "cursor-crosshair" : ""
        } ${isDragOverImage ? "ring-4 ring-inset ring-cyan-400/70 bg-cyan-500/10" : ""}`}
        style={{ width: `${viewportWidth}px`, height: `${viewportHeight}px` }}
        onDragOver={(e) => {
          if (isReadOnly || !onDropImageOnCanvas) return;
          if (Array.from(e.dataTransfer.types || []).includes("Files")) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            if (!isDragOverImage) setIsDragOverImage(true);
          }
        }}
        onDragLeave={() => {
          if (isDragOverImage) setIsDragOverImage(false);
        }}
        onDrop={(e) => {
          if (isReadOnly || !onDropImageOnCanvas) return;
          setIsDragOverImage(false);
          const file = Array.from(e.dataTransfer.files || []).find((f) =>
            f.type === "image/png" || f.type === "image/jpeg" || /\.(png|jpe?g)$/i.test(f.name)
          );
          if (!file) return;
          e.preventDefault();
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const pt = clampToPage(
            screenPointToPage(
              e.clientX - rect.left,
              e.clientY - rect.top,
              page.width,
              page.height,
              page.rotation,
              zoom
            ),
            page.width,
            page.height,
            8
          );
          const hit = pickElementAtPoint(page, pt.x, pt.y, selectedElementId, { activeTool: "image" });
          const targetImageId = hit && hit.kind === "image" ? hit.id : undefined;
          const mimeType: "image/png" | "image/jpeg" =
            file.type.includes("png") || /\.png$/i.test(file.name) ? "image/png" : "image/jpeg";

          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = String(reader.result || "");
            if (!dataUrl) return;
            const probe = new Image();
            probe.onload = () => {
              onDropImageOnCanvas({
                dataUrl,
                mimeType,
                x: pt.x,
                y: pt.y,
                naturalWidth: probe.naturalWidth || 240,
                naturalHeight: probe.naturalHeight || 160,
                targetImageId,
              });
            };
            probe.onerror = () => {
              onDropImageOnCanvas({
                dataUrl,
                mimeType,
                x: pt.x,
                y: pt.y,
                naturalWidth: 240,
                naturalHeight: 160,
                targetImageId,
              });
            };
            probe.src = dataUrl;
          };
          reader.readAsDataURL(file);
        }}
        onPointerDown={(e) => {
          if (isReadOnly) return;
          if (activeTool === "freehand") {
            const rect = e.currentTarget.getBoundingClientRect();
            const pt = screenPointToPage(
              e.clientX - rect.left,
              e.clientY - rect.top,
              page.width,
              page.height,
              page.rotation,
              zoom
            );
            setIsDrawingFreehand(true);
            setFreehandPoints([pt]);
          }
        }}
        onClick={(e) => {
          if (isReadOnly) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const pt = screenPointToPage(
            e.clientX - rect.left,
            e.clientY - rect.top,
            page.width,
            page.height,
            page.rotation,
            zoom
          );

          // Geometric hit test before spawning any new element (prevents accidental overlapping text/image boxes)
          const hit = pickElementAtPoint(page, pt.x, pt.y, selectedElementId, {
            activeTool,
            cycleBehind: e.altKey,
          });

          if (activeTool === "text") {
            if (hit && hit.kind === "text") {
              onSelectElement(hit.id);
              setEditingTextId(hit.id);
              return;
            }
            if (onCanvasPlaceTool) {
              const clamped = clampToPage(pt, page.width, page.height, 12);
              onCanvasPlaceTool(clamped.x, clamped.y, "text");
              return;
            }
          }

          if (activeTool && activeTool !== "select" && activeTool !== "freehand" && onCanvasPlaceTool) {
            if (activeTool === "image" && hit && hit.kind === "image") {
              onSelectElement(hit.id);
              return;
            }
            const clamped = clampToPage(pt, page.width, page.height, 12);
            onCanvasPlaceTool(clamped.x, clamped.y, activeTool);
            return;
          }

          onSelectElement(hit ? hit.id : null);
        }}
      >
        {/* Cover deleted native elements (text, shapes, images) */}
        {originalDocument?.pages[activePageIndex]?.elements
          .filter(
            (orig) =>
              (orig.kind === "text" || orig.kind === "shape" || orig.kind === "image") &&
              !page.elements.some((e) => e.id === orig.id)
          )
          .map((deleted) => {
            const padW = deleted.kind === "text" ? 4 : 0;
            const padH = deleted.kind === "text" ? 2 : 0;
            const sr = toScreenRect(
              {
                x: deleted.bbox.x,
                y: deleted.bbox.y,
                width: deleted.bbox.width + padW,
                height: deleted.bbox.height + padH,
              },
              page
            );
            return (
              <div
                key={`deleted_${deleted.kind}_${deleted.id}`}
                className="absolute pointer-events-none"
                style={{
                  left: `${sr.x}px`,
                  top: `${sr.y}px`,
                  width: `${sr.width}px`,
                  height: `${sr.height}px`,
                  backgroundColor: sampleBackdropCss(deleted.bbox, page, deleted.zIndex, deleted.id),
                  zIndex: 10,
                }}
              />
            );
          })}

        {/* Live Document Branding Preview (Border, Watermark, Header, Footer, Logo) */}
        {branding?.pageBorder?.enabled && (
          <div
            className="pointer-events-none absolute"
            style={{
              left: `${(branding.pageBorder.margin || 18) * zoom}px`,
              top: `${(branding.pageBorder.margin || 18) * zoom}px`,
              width: `${(page.width - (branding.pageBorder.margin || 18) * 2) * zoom}px`,
              height: `${(page.height - (branding.pageBorder.margin || 18) * 2) * zoom}px`,
              border: `${(branding.pageBorder.width || 1) * zoom}px ${
                branding.pageBorder.style === "double" ? "double" : "solid"
              } ${rgbToCss(branding.pageBorder.color, "#1e3a8a")}`,
              zIndex: 4,
            }}
          />
        )}

        {branding?.watermark?.enabled && branding.watermark.text && (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            style={{ zIndex: 5 }}
          >
            <span
              style={{
                fontSize: `${(branding.watermark.fontSize || 44) * zoom}px`,
                color: rgbToCss(branding.watermark.color, "#64748b"),
                opacity: branding.watermark.opacity ?? 0.14,
                transform: `rotate(-${branding.watermark.rotation ?? 35}deg)`,
                fontWeight: "bold",
                letterSpacing: "0.08em",
              }}
            >
              {branding.watermark.text}
            </span>
          </div>
        )}

        {branding?.header?.enabled && branding.header.text && (
          <div
            className="pointer-events-none absolute left-9 right-9"
            style={{
              top: `${12 * zoom}px`,
              textAlign: branding.header.align || "center",
              fontSize: `${(branding.header.fontSize || 8.5) * zoom}px`,
              color: rgbToCss(branding.header.color, "#475569"),
              zIndex: 6,
            }}
          >
            {branding.header.text}
          </div>
        )}

        {branding?.footer?.enabled && (
          <div
            className="pointer-events-none absolute left-9 right-9"
            style={{
              bottom: `${10 * zoom}px`,
              textAlign: branding.footer.align || "center",
              fontSize: `${(branding.footer.fontSize || 8) * zoom}px`,
              color: rgbToCss(branding.footer.color, "#475569"),
              zIndex: 6,
            }}
          >
            {[
              branding.footer.text,
              branding.footer.showPageNumbers
                ? branding.footer.pageNumberFormat === "numeric"
                  ? `${activePageIndex + 1}`
                  : `Page ${activePageIndex + 1} of ${document.pages.length}`
                : "",
            ]
              .filter(Boolean)
              .join("   •   ")}
          </div>
        )}

        {branding?.logo?.enabled && branding.logo.dataUrl && (
          <img
            src={branding.logo.dataUrl}
            alt="Organization Logo"
            className="pointer-events-none absolute object-contain"
            style={{
              left: `${branding.logo.x * zoom}px`,
              top: `${branding.logo.y * zoom}px`,
              width: `${branding.logo.width * zoom}px`,
              height: `${branding.logo.height * zoom}px`,
              zIndex: 7,
            }}
          />
        )}

        {/* Render Tables Overlay */}
        {page.tables?.map((tbl) => {
          const sr = toScreenRect(tbl.bbox, page);
          const isSelected = !isReadOnly && tbl.id === selectedElementId;
          return (
            <div
              key={tbl.id}
              className={`pointer-events-none absolute transition-all ${
                isSelected
                  ? "border-2 border-emerald-400 bg-emerald-500/10 ring-2 ring-emerald-300 shadow-lg"
                  : "border border-dashed border-emerald-500/30"
              }`}
              style={{
                left: `${sr.x}px`,
                top: `${sr.y}px`,
                width: `${sr.width}px`,
                height: `${sr.height}px`,
                zIndex: isSelected ? 35 : 15,
              }}
              title={`Table: ${tbl.rowCount || tbl.rows.length} rows × ${tbl.colCount || tbl.columns.length} columns`}
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) onSelectElement(tbl.id);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) onSelectElement(tbl.id);
                }}
                className={`pointer-events-auto absolute -top-5 left-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow hover:bg-emerald-500 ${
                  !isReadOnly ? "cursor-pointer" : ""
                }`}
              >
                Table ({tbl.rowCount || tbl.rows.length}×{tbl.colCount || tbl.columns.length})
              </button>
            </div>
          );
        })}

        {/* Render Vector Shapes Overlay */}
        {page.elements
          .filter((e) => e.kind === "shape" && e.visible !== false)
          .map((el) => {
            const shape = el as PDFShapeElement;
            const effBbox = getEffectiveBbox(shape);
            const sr = toScreenRect(effBbox, page);
            const isSelected = !isReadOnly && shape.id === selectedElementId;
            const isAdded = shape.origin === "added";

            const origShape = originalDocument?.pages[activePageIndex]?.elements.find(
              (e) => e.id === shape.id && e.kind === "shape"
            ) as PDFShapeElement | undefined;

            const isShapeModified = Boolean(
              origShape &&
                (origShape.fill?.r !== shape.fill?.r ||
                  origShape.fill?.g !== shape.fill?.g ||
                  origShape.fill?.b !== shape.fill?.b ||
                  origShape.stroke?.r !== shape.stroke?.r ||
                  origShape.stroke?.g !== shape.stroke?.g ||
                  origShape.stroke?.b !== shape.stroke?.b ||
                  Math.abs(origShape.bbox.x - effBbox.x) > 0.5 ||
                  Math.abs(origShape.bbox.y - effBbox.y) > 0.5 ||
                  Math.abs(origShape.bbox.width - effBbox.width) > 0.5 ||
                  Math.abs(origShape.bbox.height - effBbox.height) > 0.5)
            );

            const wasShapeMoved = Boolean(
              origShape &&
                (Math.abs(origShape.bbox.x - effBbox.x) > 0.5 ||
                  Math.abs(origShape.bbox.y - effBbox.y) > 0.5)
            );

            const origSr = origShape ? toScreenRect(origShape.bbox, page) : null;
            const shouldDrawLineSvg =
              (shape.shapeType === "line" || shape.shapeType === "arrow") &&
              (isAdded || isShapeModified);

            // Compute exact SVG line endpoints inside the element's screen box
            let lineCoords: { x1: number; y1: number; x2: number; y2: number } | null = null;
            if (shouldDrawLineSvg) {
              if (shape.lineEndpoints) {
                const dx = effBbox.x - shape.bbox.x;
                const dy = effBbox.y - shape.bbox.y;
                const p1 = pagePointToScreen(
                  shape.lineEndpoints.x1 + dx,
                  shape.lineEndpoints.y1 + dy,
                  page.width,
                  page.height,
                  page.rotation,
                  zoom
                );
                const p2 = pagePointToScreen(
                  shape.lineEndpoints.x2 + dx,
                  shape.lineEndpoints.y2 + dy,
                  page.width,
                  page.height,
                  page.rotation,
                  zoom
                );
                lineCoords = { x1: p1.x - sr.x, y1: p1.y - sr.y, x2: p2.x - sr.x, y2: p2.y - sr.y };
              } else if (sr.height > sr.width) {
                lineCoords = { x1: sr.width / 2, y1: 0, x2: sr.width / 2, y2: sr.height };
              } else {
                lineCoords = { x1: 0, y1: sr.height / 2, x2: sr.width, y2: sr.height / 2 };
              }
            }

            return (
              <React.Fragment key={shape.id}>
                {wasShapeMoved && origSr && origShape && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      left: `${origSr.x}px`,
                      top: `${origSr.y}px`,
                      width: `${origSr.width}px`,
                      height: `${origSr.height}px`,
                      backgroundColor: sampleBackdropCss(origShape.bbox, page, origShape.zIndex, origShape.id),
                      zIndex: 10,
                    }}
                  />
                )}
                <div
                  onPointerDown={(e) => {
                    if (shape.locked) return;
                    e.stopPropagation();
                    if (!isReadOnly) handlePointerDown(e, shape);
                  }}
                  onClick={(e) => {
                    if (shape.locked || e.altKey) return;
                    e.stopPropagation();
                    if (!isReadOnly) onSelectElement(shape.id);
                  }}
                  className={`absolute transition-shadow ${
                    !isReadOnly && !shape.locked ? "cursor-move" : ""
                  } ${isSelected ? "ring-2 ring-cyan-400 shadow-lg" : ""} ${
                    shape.shapeType === "ellipse" ? "rounded-full" : ""
                  }`}
                  style={{
                    left: `${sr.x}px`,
                    top: `${sr.y}px`,
                    width: `${Math.max(4, sr.width)}px`,
                    height: `${Math.max(4, sr.height)}px`,
                    backgroundColor:
                      shape.shapeType === "line" || shape.shapeType === "arrow"
                        ? "transparent"
                        : isAdded || isShapeModified
                        ? rgbToCss(shape.fill)
                        : isSelected
                        ? "rgba(6, 182, 212, 0.15)"
                        : "transparent",
                    borderColor:
                      shape.shapeType === "line" || shape.shapeType === "arrow"
                        ? "transparent"
                        : (isAdded || isShapeModified) && shape.stroke
                        ? rgbToCss(shape.stroke)
                        : isSelected
                        ? "#22d3ee"
                        : "transparent",
                    borderWidth:
                      shape.shapeType === "line" || shape.shapeType === "arrow"
                        ? 0
                        : `${(shape.lineWidth || 1) * zoom}px`,
                    borderStyle: isSelected ? "dashed" : shape.stroke ? "solid" : "none",
                    zIndex: isSelected ? 40 : shape.zIndex,
                    pointerEvents:
                      (shape.role === "background" && !isSelected) || shape.locked
                        ? "none"
                        : "auto",
                  }}
                >
                  {shouldDrawLineSvg && lineCoords && (
                    <svg className="h-full w-full overflow-visible pointer-events-none">
                      <line
                        x1={lineCoords.x1}
                        y1={lineCoords.y1}
                        x2={lineCoords.x2}
                        y2={lineCoords.y2}
                        stroke={rgbToCss(shape.stroke || shape.fill, "#0ea5e9")}
                        strokeWidth={(shape.lineWidth || 2) * zoom}
                      />
                      {shape.shapeType === "arrow" && (
                        <polyline
                          points={`${lineCoords.x2 - 8 * zoom},${lineCoords.y2 - 5 * zoom} ${lineCoords.x2},${lineCoords.y2} ${lineCoords.x2 - 8 * zoom},${lineCoords.y2 + 5 * zoom}`}
                          fill="none"
                          stroke={rgbToCss(shape.stroke || shape.fill, "#0ea5e9")}
                          strokeWidth={(shape.lineWidth || 2) * zoom}
                        />
                      )}
                    </svg>
                  )}
                  {isSelected && renderResizeHandles(shape)}
                </div>
              </React.Fragment>
            );
          })}

        {/* Render Images Overlay */}
        {page.elements
          .filter((e) => e.kind === "image" && e.visible !== false)
          .map((el) => {
            const img = el as PDFImageElement;
            const effBbox = getEffectiveBbox(img);
            const sr = toScreenRect(effBbox, page);
            const isSelected = !isReadOnly && img.id === selectedElementId;
            const origImg = originalDocument?.pages[activePageIndex]?.elements.find(
              (e) => e.id === img.id && e.kind === "image"
            ) as PDFImageElement | undefined;
            const wasImageMovedOrResized = Boolean(
              origImg &&
                (Math.abs(origImg.bbox.x - effBbox.x) > 0.5 ||
                  Math.abs(origImg.bbox.y - effBbox.y) > 0.5 ||
                  Math.abs(origImg.bbox.width - effBbox.width) > 0.5 ||
                  Math.abs(origImg.bbox.height - effBbox.height) > 0.5 ||
                  (origImg.rotation || 0) !== (img.rotation || 0))
            );
            const hasCrop = Boolean(
              img.crop &&
                (img.crop.top > 0 || img.crop.right > 0 || img.crop.bottom > 0 || img.crop.left > 0)
            );
            const isReplacedOrAdded =
              img.origin === "added" || Boolean(img.replaced) || Boolean(img.assetId);
            const shouldRenderImageOverlay =
              Boolean(img.imageData) && (isReplacedOrAdded || wasImageMovedOrResized || hasCrop);
            const cropClipPath = hasCrop && img.crop
              ? `inset(${Math.round(img.crop.top * 100)}% ${Math.round(img.crop.right * 100)}% ${Math.round(
                  img.crop.bottom * 100
                )}% ${Math.round(img.crop.left * 100)}%)`
              : undefined;
            const origSr = origImg ? toScreenRect(origImg.bbox, page) : null;
            const flipH = Boolean(img.flipH || img.flipHorizontal);
            const flipV = Boolean(img.flipV || img.flipVertical);

            return (
              <React.Fragment key={img.id}>
                {wasImageMovedOrResized && origSr && origImg && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      left: `${origSr.x}px`,
                      top: `${origSr.y}px`,
                      width: `${origSr.width}px`,
                      height: `${origSr.height}px`,
                      backgroundColor: sampleBackdropCss(origImg.bbox, page, origImg.zIndex, origImg.id),
                      zIndex: 10,
                    }}
                  />
                )}
                <div
                  onPointerDown={(e) => {
                    if (img.locked) return;
                    e.stopPropagation();
                    if (!isReadOnly) handlePointerDown(e, img);
                  }}
                  onClick={(e) => {
                    if (img.locked || e.altKey) return;
                    e.stopPropagation();
                    if (!isReadOnly) onSelectElement(img.id);
                  }}
                  className={`absolute ${!isReadOnly && !img.locked ? "cursor-move" : ""} ${
                    isSelected ? "ring-2 ring-cyan-400 shadow-lg" : ""
                  }`}
                  style={{
                    left: `${sr.x}px`,
                    top: `${sr.y}px`,
                    width: `${sr.width}px`,
                    height: `${sr.height}px`,
                    opacity: img.opacity ?? 1,
                    transform: `rotate(${(img.rotation || 0) + page.rotation}deg) scaleX(${
                      flipH ? -1 : 1
                    }) scaleY(${flipV ? -1 : 1})`,
                    zIndex: isSelected ? 42 : img.zIndex,
                    pointerEvents: img.locked ? "none" : "auto",
                  }}
                >
                  {shouldRenderImageOverlay ? (
                    <img
                      src={img.imageData}
                      alt="PDF Asset"
                      className="h-full w-full object-contain pointer-events-none"
                      style={{ clipPath: cropClipPath }}
                    />
                  ) : isSelected ? (
                    <div className="h-full w-full border-2 border-dashed border-cyan-400 bg-cyan-500/10" />
                  ) : null}
                  {isSelected && renderResizeHandles(img)}
                </div>
              </React.Fragment>
            );
          })}

        {/* Render Text Elements Overlay */}
        {page.elements
          .filter((e) => e.kind === "text" && e.visible !== false)
          .map((el) => {
            const txt = el as PDFTextElement;
            const effBbox = getEffectiveBbox(txt);
            const sr = toScreenRect(effBbox, page);
            const isSelected = !isReadOnly && txt.id === selectedElementId;
            const isEditing = !isReadOnly && txt.id === editingTextId;
            const isAddedOrOcr = txt.origin === "added" || txt.origin === "ocr";
            const isSearchMatch =
              Boolean(normSearch) && txt.text.toLowerCase().includes(normSearch);

            const origText = originalDocument?.pages[activePageIndex]?.elements.find(
              (e) => e.id === txt.id && e.kind === "text"
            ) as PDFTextElement | undefined;

            const wasMoved = Boolean(
              origText &&
                (Math.abs(origText.bbox.x - effBbox.x) > 0.5 ||
                  Math.abs(origText.bbox.y - effBbox.y) > 0.5)
            );

            const isTextModified = Boolean(
              origText &&
                (origText.text !== txt.text ||
                  wasMoved ||
                  origText.fontSize !== txt.fontSize ||
                  origText.fontFamily !== txt.fontFamily ||
                  origText.fontWeight !== txt.fontWeight ||
                  origText.fontStyle !== txt.fontStyle ||
                  origText.color.r !== txt.color.r ||
                  origText.color.g !== txt.color.g ||
                  origText.color.b !== txt.color.b ||
                  Boolean(txt.highlightColor) ||
                  Boolean(txt.underline) ||
                  Boolean(txt.strikethrough) ||
                  Boolean(txt.listStyle && txt.listStyle !== "none"))
            );

            const shouldRenderTextVisually = isAddedOrOcr || isTextModified || isEditing;
            const overflowInfo =
              (isTextModified || isEditing) && origText
                ? detectTextOverflow(txt, origText.bbox)
                : null;
            const origSr = origText ? toScreenRect(origText.bbox, page) : null;

            const displayLines = (txt.text || "").split("\n").map((line, idx) => {
              if (txt.listStyle === "bullet" && line.trim() && !line.trim().startsWith("•")) {
                return `• ${line}`;
              }
              if (txt.listStyle === "numbered" && line.trim() && !/^\d+\./.test(line.trim())) {
                return `${idx + 1}. ${line}`;
              }
              return line;
            });

            return (
              <React.Fragment key={txt.id}>
                {wasMoved && origSr && origText && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      left: `${origSr.x}px`,
                      top: `${origSr.y}px`,
                      width: `${origSr.width + 4 * zoom}px`,
                      height: `${origSr.height + 2 * zoom}px`,
                      backgroundColor: sampleBackdropCss(origText.bbox, page, origText.zIndex, origText.id),
                      zIndex: 10,
                    }}
                  />
                )}

                <div
                  onPointerDown={(e) => {
                    if (txt.locked) return;
                    e.stopPropagation();
                    if (!isReadOnly) handlePointerDown(e, txt);
                  }}
                  onClick={(e) => {
                    if (txt.locked || e.altKey) return;
                    e.stopPropagation();
                    if (!isReadOnly) onSelectElement(txt.id);
                  }}
                  onDoubleClick={(e) => {
                    if (txt.locked) return;
                    e.stopPropagation();
                    if (!isReadOnly) setEditingTextId(txt.id);
                  }}
                  className={`absolute flex items-start whitespace-pre transition-colors ${
                    !isReadOnly && !txt.locked ? "cursor-text" : ""
                  } ${
                    isSelected
                      ? "rounded border border-dashed border-cyan-400 bg-cyan-400/15 ring-1 ring-cyan-300"
                      : isSearchMatch
                      ? "rounded bg-amber-400/35 ring-2 ring-amber-400"
                      : "hover:bg-cyan-500/10"
                  }`}
                  style={{
                    left: `${sr.x}px`,
                    top: `${sr.y}px`,
                    minWidth: `${Math.max(sr.width, 10 * zoom)}px`,
                    minHeight: `${Math.max(sr.height, txt.fontSize * 1.2 * zoom)}px`,
                    fontFamily: txt.fontFamily || "Helvetica, sans-serif",
                    fontSize: `${txt.fontSize * zoom}px`,
                    fontWeight: txt.fontWeight === "bold" ? "bold" : "normal",
                    fontStyle: txt.fontStyle === "italic" ? "italic" : "normal",
                    textDecoration: [
                      txt.underline ? "underline" : "",
                      txt.strikethrough ? "line-through" : "",
                    ]
                      .filter(Boolean)
                      .join(" "),
                    letterSpacing: txt.charSpacing ? `${txt.charSpacing * zoom}px` : undefined,
                    backgroundColor: txt.highlightColor
                      ? rgbToCss(txt.highlightColor)
                      : isTextModified && !wasMoved
                      ? sampleBackdropCss(origText ? origText.bbox : effBbox, page, txt.zIndex, txt.id)
                      : "transparent",
                    color: shouldRenderTextVisually
                      ? rgbToCss(txt.color, "#000000")
                      : "transparent",
                    textAlign: txt.alignment || "left",
                    lineHeight: txt.lineHeight ? `${txt.lineHeight * zoom}px` : 1.2,
                    zIndex: isSelected || isEditing ? 50 : txt.zIndex,
                    pointerEvents: txt.locked ? "none" : "auto",
                  }}
                >
                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={txt.text}
                      rows={Math.max(1, txt.text.split("\n").length)}
                      onChange={(e) => onUpdateTextInline(txt.id, e.target.value)}
                      onBlur={() => setEditingTextId(null)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          setEditingTextId(null);
                        } else if (e.key === "Escape") {
                          setEditingTextId(null);
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full resize-none rounded border-none bg-slate-900/95 p-1 text-white shadow-xl outline-none ring-1 ring-cyan-400"
                      style={{
                        fontFamily: "inherit",
                        fontSize: "inherit",
                        fontWeight: "inherit",
                        lineHeight: "inherit",
                      }}
                    />
                  ) : (
                    <span className="w-full" style={{ pointerEvents: "none" }}>
                      {displayLines.join("\n")}
                    </span>
                  )}
                  {overflowInfo?.overflows && isSelected && (
                    <div
                      className="pointer-events-none absolute -top-5 right-0 rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-slate-950 shadow whitespace-nowrap"
                      title={`Text width (~${overflowInfo.estimatedWidth}pt) exceeds original bounds (${overflowInfo.availableWidth}pt)`}
                    >
                      Overflow ({Math.round(overflowInfo.ratio * 100)}%)
                    </div>
                  )}
                  {txt.origin === "ocr" && isSelected && (
                    <div className="pointer-events-none absolute -top-5 left-0 rounded bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold text-white shadow whitespace-nowrap">
                      OCR {Math.round((txt.confidence || 0) * 100)}%
                    </div>
                  )}
                  {isSelected && !isEditing && renderResizeHandles(txt)}
                </div>
              </React.Fragment>
            );
          })}

        {/* Render Overlay & Annotation Layer (Distinct from Native PDF Content) */}
        {page.elements
          .filter((e) => e.kind === "annotation" && e.visible !== false)
          .map((el) => {
            const ann = el as PDFAnnotationElement;
            const effBbox = getEffectiveBbox(ann);
            const sr = toScreenRect(effBbox, page);
            const isSelected = !isReadOnly && ann.id === selectedElementId;
            const colorCss = rgbToCss(ann.color, "#f59e0b");

            return (
              <div
                key={ann.id}
                onPointerDown={(e) => {
                  if (ann.locked) return;
                  e.stopPropagation();
                  if (!isReadOnly) handlePointerDown(e, ann);
                }}
                onClick={(e) => {
                  if (ann.locked || e.altKey) return;
                  e.stopPropagation();
                  if (!isReadOnly) onSelectElement(ann.id);
                }}
                className={`absolute ${!isReadOnly && !ann.locked ? "cursor-move" : ""} ${
                  isSelected ? "ring-2 ring-amber-400 shadow-lg" : ""
                }`}
                style={{
                  left: `${sr.x}px`,
                  top: `${sr.y}px`,
                  width: `${sr.width}px`,
                  height: `${sr.height}px`,
                  zIndex: isSelected ? 65 : ann.zIndex,
                  pointerEvents: ann.locked ? "none" : "auto",
                }}
                title={`Annotation (${ann.annotationType})${
                  ann.authorName ? ` by ${ann.authorName}` : ""
                }`}
              >
                {ann.annotationType === "highlight" && (
                  <div
                    className="h-full w-full rounded-sm"
                    style={{
                      backgroundColor: colorCss,
                      opacity: ann.opacity ?? 0.38,
                    }}
                  />
                )}

                {ann.annotationType === "underline" && (
                  <div
                    className="h-full w-full"
                    style={{
                      borderBottom: `${(ann.strokeWidth || 2) * zoom}px solid ${colorCss}`,
                    }}
                  />
                )}

                {ann.annotationType === "strikethrough" && (
                  <div className="flex h-full w-full items-center">
                    <div
                      className="w-full"
                      style={{
                        height: `${(ann.strokeWidth || 2) * zoom}px`,
                        backgroundColor: colorCss,
                      }}
                    />
                  </div>
                )}

                {ann.annotationType === "redact" && (
                  <div className="flex h-full w-full items-center justify-center bg-slate-950 px-1 text-[9px] font-bold uppercase tracking-widest text-white shadow">
                    {ann.contents || "REDACTED"}
                  </div>
                )}

                {ann.annotationType === "stamp" && (
                  <div
                    className="flex h-full w-full items-center justify-center rounded border-2 px-2 font-extrabold uppercase tracking-widest"
                    style={{
                      borderColor: colorCss,
                      color: colorCss,
                      backgroundColor: "rgba(255,255,255,0.85)",
                      fontSize: `${Math.max(9, Math.min(18, ann.bbox.height * 0.45)) * zoom}px`,
                    }}
                  >
                    {ann.contents || "APPROVED"}
                  </div>
                )}

                {(ann.annotationType === "note" || ann.annotationType === "comment") && (
                  <div
                    className="flex h-full w-full flex-col justify-between overflow-hidden rounded border p-1.5 shadow-md"
                    style={{
                      backgroundColor: ann.resolved ? "#f0fdf4" : "#fef9c3",
                      borderColor: ann.resolved ? "#22c55e" : colorCss,
                      fontSize: `${8.5 * zoom}px`,
                      color: "#0f172a",
                    }}
                  >
                    <div className="flex items-center justify-between border-b border-black/10 pb-0.5 text-[8px] font-bold">
                      <span className="truncate">{ann.authorName || "Reviewer"}</span>
                      {ann.resolved && (
                        <span className="rounded bg-emerald-600 px-1 text-[7px] text-white">
                          ✓
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-3 flex-1 whitespace-pre-wrap leading-tight">
                      {ann.contents || "Note..."}
                    </p>
                  </div>
                )}

                {ann.annotationType === "freehand" && ann.points && ann.points.length >= 2 && (
                  <svg className="h-full w-full overflow-visible pointer-events-none">
                    <polyline
                      fill="none"
                      stroke={colorCss}
                      strokeWidth={(ann.strokeWidth || 2) * zoom}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={ann.points
                        .map((pt) => `${(pt.x - ann.bbox.x) * zoom},${(pt.y - ann.bbox.y) * zoom}`)
                        .join(" ")}
                    />
                  </svg>
                )}

                {ann.annotationType === "signature" && (
                  <div className="flex h-full w-full items-center justify-center border-b border-dashed border-slate-500/60">
                    {ann.signatureDataUrl ? (
                      <img
                        src={ann.signatureDataUrl}
                        alt="Signature"
                        className="h-full w-full object-contain pointer-events-none"
                      />
                    ) : (
                      <span
                        className="italic font-serif"
                        style={{
                          color: colorCss,
                          fontSize: `${Math.max(12, ann.bbox.height * 0.55) * zoom}px`,
                        }}
                      >
                        {ann.contents || "Authorized Signature"}
                      </span>
                    )}
                  </div>
                )}

                {isSelected && renderResizeHandles(ann)}
              </div>
            );
          })}

        {/* Active Snap-to-Alignment Guides */}
        {snapGuides && !isReadOnly && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 90 }}>
            {snapGuides.x !== undefined && (() => {
              const p1 = pagePointToScreen(snapGuides.x, 0, page.width, page.height, page.rotation, zoom);
              const p2 = pagePointToScreen(snapGuides.x, page.height, page.width, page.height, page.rotation, zoom);
              return (
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#22d3ee"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
              );
            })()}
            {snapGuides.y !== undefined && (() => {
              const p1 = pagePointToScreen(0, snapGuides.y, page.width, page.height, page.rotation, zoom);
              const p2 = pagePointToScreen(page.width, snapGuides.y, page.width, page.height, page.rotation, zoom);
              return (
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#22d3ee"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
              );
            })()}
          </svg>
        )}

        {/* Active Freehand Stroke Preview */}
        {isDrawingFreehand && freehandPoints.length >= 2 && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 80 }}>
            <polyline
              fill="none"
              stroke="#f59e0b"
              strokeWidth={2.5 * zoom}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={freehandPoints.map((pt) => `${pt.x * zoom},${pt.y * zoom}`).join(" ")}
            />
          </svg>
        )}

        {/* Render Interactive AcroForm Fields Layer */}
        {page.elements
          .filter((e) => e.kind === "formField" && e.visible !== false)
          .map((el) => {
            const fld = el as PDFFormFieldElement;
            const effBbox = getEffectiveBbox(fld);
            const sr = toScreenRect(effBbox, page);
            const isSelected = !isReadOnly && fld.id === selectedElementId;

            return (
              <div
                key={fld.id}
                onPointerDown={(e) => {
                  if (fld.locked) return;
                  e.stopPropagation();
                  if (!isReadOnly) handlePointerDown(e, fld);
                }}
                onClick={(e) => {
                  if (fld.locked || e.altKey) return;
                  e.stopPropagation();
                  if (!isReadOnly) onSelectElement(fld.id);
                }}
                className={`absolute flex items-center rounded border px-1.5 transition ${
                  isSelected
                    ? "border-violet-500 bg-violet-500/15 ring-2 ring-violet-400"
                    : "border-indigo-400/70 bg-indigo-50/85 hover:border-violet-500"
                }`}
                style={{
                  left: `${sr.x}px`,
                  top: `${sr.y}px`,
                  width: `${sr.width}px`,
                  height: `${sr.height}px`,
                  fontSize: `${(fld.fontSize || 10) * zoom}px`,
                  zIndex: isSelected ? 70 : fld.zIndex,
                  pointerEvents: fld.locked ? "none" : "auto",
                }}
                title={`Form Field: ${fld.label || fld.fieldName}${fld.required ? " (Required)" : ""}`}
              >
                {fld.fieldType === "checkbox" ? (
                  <input
                    type="checkbox"
                    checked={Boolean(fld.value)}
                    disabled={fld.readOnly}
                    onChange={(e) => onUpdateFormField?.(fld.id, e.target.checked)}
                    onClick={(e) => e.stopPropagation()}
                    className="h-3.5 w-3.5 accent-violet-600 cursor-pointer"
                  />
                ) : fld.fieldType === "dropdown" ? (
                  <select
                    value={String(fld.value || "")}
                    disabled={fld.readOnly}
                    onChange={(e) => onUpdateFormField?.(fld.id, e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full bg-transparent text-slate-900 outline-none"
                  >
                    {(fld.options && fld.options.length > 0
                      ? fld.options
                      : ["Select...", "Option 1", "Option 2"]
                    ).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={fld.fieldType === "date" ? "date" : "text"}
                    value={String(fld.value ?? "")}
                    placeholder={fld.label || fld.fieldName}
                    readOnly={fld.readOnly}
                    onChange={(e) => onUpdateFormField?.(fld.id, e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full bg-transparent text-slate-900 placeholder-slate-400 outline-none"
                  />
                )}
                {fld.required && (
                  <span className="ml-0.5 text-[10px] font-bold text-rose-500">*</span>
                )}
                {isSelected && renderResizeHandles(fld)}
              </div>
            );
          })}
        {/* Context-Sensitive Floating Quick-Toolbar above selected element */}
        {!isReadOnly && selectedElementId && !editingTextId && (() => {
          const sel = page.elements.find((e) => e.id === selectedElementId && e.visible !== false);
          if (!sel) return null;
          const sr = toScreenRect(getEffectiveBbox(sel), page);
          const barTop = Math.max(6, sr.y - 34);
          const barLeft = Math.max(6, Math.min(viewportWidth - 220, sr.x));
          return (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/95 px-1.5 py-1 text-[10px] font-semibold text-slate-200 shadow-2xl backdrop-blur"
              style={{ left: `${barLeft}px`, top: `${barTop}px`, zIndex: 98 }}
            >
              {sel.kind === "text" && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditingTextId(sel.id)}
                    className="rounded px-1.5 py-0.5 text-cyan-300 hover:bg-slate-800"
                    title="Edit text inline"
                  >
                    Edit
                  </button>
                  {onQuickUpdateText && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onQuickUpdateText(sel.id, {
                            fontSize: Math.max(6, Math.round(((sel as PDFTextElement).fontSize || 12) - 1)),
                          })
                        }
                        className="rounded px-1.5 py-0.5 hover:bg-slate-800"
                        title="Decrease font size"
                      >
                        A-
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onQuickUpdateText(sel.id, {
                            fontSize: Math.min(144, Math.round(((sel as PDFTextElement).fontSize || 12) + 1)),
                          })
                        }
                        className="rounded px-1.5 py-0.5 hover:bg-slate-800"
                        title="Increase font size"
                      >
                        A+
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onQuickUpdateText(sel.id, {
                            fontWeight: (sel as PDFTextElement).fontWeight === "bold" ? "normal" : "bold",
                          })
                        }
                        className={`rounded px-1.5 py-0.5 font-bold hover:bg-slate-800 ${
                          (sel as PDFTextElement).fontWeight === "bold" ? "bg-cyan-500/25 text-cyan-300" : ""
                        }`}
                        title="Toggle Bold"
                      >
                        B
                      </button>
                    </>
                  )}
                  <span className="mx-0.5 h-3 w-px bg-slate-700" />
                </>
              )}
              {onQuickDuplicate && (
                <button
                  type="button"
                  onClick={() => onQuickDuplicate(sel.id)}
                  className="rounded px-1.5 py-0.5 hover:bg-slate-800"
                  title="Duplicate (Ctrl+D)"
                >
                  Dup
                </button>
              )}
              {onQuickToggleLock && (
                <button
                  type="button"
                  onClick={() => onQuickToggleLock(sel.id)}
                  className="rounded px-1.5 py-0.5 hover:bg-slate-800"
                  title="Lock element"
                >
                  {sel.locked ? "Unlock" : "Lock"}
                </button>
              )}
              {onQuickDelete && (
                <button
                  type="button"
                  onClick={() => onQuickDelete(sel.id)}
                  className="rounded px-1.5 py-0.5 text-rose-400 hover:bg-rose-500/20"
                  title="Delete (Del)"
                >
                  Del
                </button>
              )}
            </div>
          );
        })()}
      </div>
    );
  };

  return (
    <main
      ref={scrollContainerRef}
      className={`relative flex flex-1 items-center justify-center overflow-auto bg-slate-950 p-6 ${
        isSpaceHeld ? (panState ? "cursor-grabbing" : "cursor-grab") : ""
      }`}
      onPointerDown={(e) => {
        if (isSpaceHeld && scrollContainerRef.current) {
          e.preventDefault();
          setPanState({
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: scrollContainerRef.current.scrollLeft,
            scrollTop: scrollContainerRef.current.scrollTop,
          });
        }
      }}
      onWheel={(e) => {
        if ((e.ctrlKey || e.metaKey) && onZoomChange) {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.1 : -0.1;
          onZoomChange(Math.round(Math.max(0.4, Math.min(2.5, zoom + delta)) * 100) / 100);
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {viewMode === "compare" ? (
        <div className="flex items-start gap-8">
          <div className="flex flex-col items-center">
            <span className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Original Document
            </span>
            <div
              className="relative overflow-hidden rounded bg-white shadow-2xl"
              style={{ width: `${viewportWidth}px`, height: `${viewportHeight}px` }}
            >
              <canvas ref={compareCanvasRef} className="block h-full w-full" />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Live Edited Document
            </span>
            <div
              className="relative overflow-hidden rounded bg-white shadow-2xl ring-2 ring-cyan-500/40"
              style={{ width: `${viewportWidth}px`, height: `${viewportHeight}px` }}
            >
              <canvas ref={canvasRef} data-pdf-rendered-canvas="true" className="block h-full w-full" />
              {renderInteractiveOverlay(activePage, false)}
            </div>
          </div>
        </div>
      ) : (
        <div
          className="relative overflow-hidden rounded bg-white shadow-2xl ring-1 ring-slate-800"
          style={{ width: `${viewportWidth}px`, height: `${viewportHeight}px` }}
        >
          <canvas ref={canvasRef} data-pdf-rendered-canvas="true" className="block h-full w-full" />
          {viewMode === "edited" && renderInteractiveOverlay(activePage, false)}
          {isCanvasRendering && (
            <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-[10px] font-medium text-cyan-400 backdrop-blur">
              Rendering PDF...
            </div>
          )}
        </div>
      )}
    </main>
  );
};
