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

if (typeof window !== "undefined" && (pdfjs as any).GlobalWorkerOptions) {
  (pdfjs as any).GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
}

export type CanvasTool =
  | "select"
  | "text"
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
  searchQuery = "",
}) => {
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    elementId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [resizeState, setResizeState] = useState<{
    elementId: string;
    handle: ResizeHandleDir;
    startX: number;
    startY: number;
    origBbox: Rect;
    lockAspect?: boolean;
  } | null>(null);

  const [freehandPoints, setFreehandPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [isDrawingFreehand, setIsDrawingFreehand] = useState(false);

  const [rawPdfBytes, setRawPdfBytes] = useState<Uint8Array | null>(propPdfBytes || null);
  const [isCanvasRendering, setIsCanvasRendering] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<any>(null);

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

  useEffect(() => {
    if (!rawPdfBytes || !document || !document.pages[activePageIndex]) return;
    const activePage = document.pages[activePageIndex];

    let isMounted = true;
    async function renderPage() {
      try {
        setIsCanvasRendering(true);
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
        }

        const loadingTask = (pdfjs as any).getDocument({
          data: rawPdfBytes!.slice(),
          useSystemFonts: true,
          disableFontFace: false,
        });
        const pdfDoc = await loadingTask.promise;
        if (!isMounted) return;

        const pNum = Math.min(
          (activePage.sourceIndex !== null ? activePage.sourceIndex : activePageIndex) + 1,
          pdfDoc.numPages
        );
        const page = await pdfDoc.getPage(Math.max(1, pNum));
        if (!isMounted) return;

        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        const viewport = page.getViewport({ scale: zoom, rotation: activePage.rotation });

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
            if (activePage.sourceIndex !== null) {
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

        if (viewMode === "compare" && compareCanvasRef.current) {
          const compCanvas = compareCanvasRef.current;
          compCanvas.width = Math.floor(viewport.width * dpr);
          compCanvas.height = Math.floor(viewport.height * dpr);
          compCanvas.style.width = `${viewport.width}px`;
          compCanvas.style.height = `${viewport.height}px`;
          const compCtx = compCanvas.getContext("2d", { alpha: false });
          if (compCtx) {
            compCtx.fillStyle = "#ffffff";
            compCtx.fillRect(0, 0, compCanvas.width, compCanvas.height);
            await page.render({
              canvasContext: compCtx,
              viewport,
              transform: dpr > 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
            }).promise;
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
    };
  }, [rawPdfBytes, activePageIndex, zoom, document, viewMode]);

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
  const isRotated90or270 = activePage.rotation === 90 || activePage.rotation === 270;
  const viewportWidth = (isRotated90or270 ? activePage.height : activePage.width) * zoom;
  const viewportHeight = (isRotated90or270 ? activePage.width : activePage.height) * zoom;

  const handlePointerDown = (e: React.PointerEvent, element: PDFElement) => {
    e.stopPropagation();
    onSelectElement(element.id);
    if (editingTextId === element.id) return;

    setDragState({
      elementId: element.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: element.bbox.x,
      origY: element.bbox.y,
    });
  };

  const handleResizeStart = (
    e: React.PointerEvent,
    element: PDFElement,
    handle: ResizeHandleDir
  ) => {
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
    if (isDrawingFreehand) {
      const rect = e.currentTarget.getBoundingClientRect();
      // Compute relative to active page container if possible
      const pageEl = e.currentTarget.querySelector("[data-pdf-page-overlay]") as HTMLElement | null;
      if (pageEl) {
        const pRect = pageEl.getBoundingClientRect();
        const px = Math.max(0, Math.min(activePage.width, (e.clientX - pRect.left) / zoom));
        const py = Math.max(0, Math.min(activePage.height, (e.clientY - pRect.top) / zoom));
        setFreehandPoints((prev) => [...prev, { x: px, y: py }]);
      }
      return;
    }

    if (resizeState && onResizeElement) {
      const dx = (e.clientX - resizeState.startX) / zoom;
      const dy = (e.clientY - resizeState.startY) / zoom;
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

      onResizeElement(resizeState.elementId, {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        width: Math.round(width * 10) / 10,
        height: Math.round(height * 10) / 10,
      });
      return;
    }

    if (!dragState) return;
    const dx = (e.clientX - dragState.startX) / zoom;
    const dy = (e.clientY - dragState.startY) / zoom;

    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      onMoveElement(dragState.elementId, dx, dy);
      setDragState({
        ...dragState,
        startX: e.clientX,
        startY: e.clientY,
      });
    }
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
        }`}
        style={{ width: `${viewportWidth}px`, height: `${viewportHeight}px` }}
        onPointerDown={(e) => {
          if (isReadOnly) return;
          if (activeTool === "freehand") {
            const rect = e.currentTarget.getBoundingClientRect();
            const px = (e.clientX - rect.left) / zoom;
            const py = (e.clientY - rect.top) / zoom;
            setIsDrawingFreehand(true);
            setFreehandPoints([{ x: px, y: py }]);
          }
        }}
        onClick={(e) => {
          if (isReadOnly) return;
          if (activeTool && activeTool !== "select" && activeTool !== "freehand" && onCanvasPlaceTool) {
            const rect = e.currentTarget.getBoundingClientRect();
            const pdfX = Math.max(12, Math.min(page.width - 60, (e.clientX - rect.left) / zoom));
            const pdfY = Math.max(12, Math.min(page.height - 30, (e.clientY - rect.top) / zoom));
            onCanvasPlaceTool(pdfX, pdfY, activeTool);
            return;
          }
          onSelectElement(null);
        }}
      >
        {/* Cover deleted native text elements */}
        {originalDocument?.pages[activePageIndex]?.elements
          .filter((orig) => orig.kind === "text" && !page.elements.some((e) => e.id === orig.id))
          .map((deleted) => (
            <div
              key={`deleted_txt_${deleted.id}`}
              className="absolute pointer-events-none"
              style={{
                left: `${deleted.bbox.x * zoom}px`,
                top: `${deleted.bbox.y * zoom}px`,
                width: `${(deleted.bbox.width + 4) * zoom}px`,
                height: `${(deleted.bbox.height + 2) * zoom}px`,
                backgroundColor: rgbToCss(page.background, "#ffffff"),
                zIndex: 10,
              }}
            />
          ))}

        {/* Cover deleted native shape elements */}
        {originalDocument?.pages[activePageIndex]?.elements
          .filter((orig) => orig.kind === "shape" && !page.elements.some((e) => e.id === orig.id))
          .map((deleted) => (
            <div
              key={`deleted_shp_${deleted.id}`}
              className="absolute pointer-events-none"
              style={{
                left: `${deleted.bbox.x * zoom}px`,
                top: `${deleted.bbox.y * zoom}px`,
                width: `${deleted.bbox.width * zoom}px`,
                height: `${deleted.bbox.height * zoom}px`,
                backgroundColor: rgbToCss(page.background, "#ffffff"),
                zIndex: 10,
              }}
            />
          ))}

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
          const isSelected = !isReadOnly && tbl.id === selectedElementId;
          return (
            <div
              key={tbl.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!isReadOnly) onSelectElement(tbl.id);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (!isReadOnly) onSelectElement(tbl.id);
              }}
              className={`absolute transition-all ${
                !isReadOnly ? "cursor-pointer" : ""
              } ${
                isSelected
                  ? "border-2 border-emerald-400 bg-emerald-500/15 ring-2 ring-emerald-300 shadow-lg"
                  : "border border-dashed border-emerald-500/30 hover:border-emerald-400 hover:bg-emerald-500/10"
              }`}
              style={{
                left: `${tbl.bbox.x * zoom}px`,
                top: `${tbl.bbox.y * zoom}px`,
                width: `${tbl.bbox.width * zoom}px`,
                height: `${tbl.bbox.height * zoom}px`,
                zIndex: isSelected ? 35 : 15,
              }}
              title={`Table: ${tbl.rowCount || tbl.rows.length} rows × ${tbl.colCount || tbl.columns.length} columns`}
            >
              <div className="pointer-events-none absolute -top-5 left-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow">
                Table ({tbl.rowCount || tbl.rows.length}×{tbl.colCount || tbl.columns.length})
              </div>
            </div>
          );
        })}

        {/* Render Vector Shapes Overlay */}
        {page.elements
          .filter((e) => e.kind === "shape")
          .map((el) => {
            const shape = el as PDFShapeElement;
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
                  Math.abs(origShape.bbox.x - shape.bbox.x) > 0.5 ||
                  Math.abs(origShape.bbox.y - shape.bbox.y) > 0.5 ||
                  Math.abs(origShape.bbox.width - shape.bbox.width) > 0.5 ||
                  Math.abs(origShape.bbox.height - shape.bbox.height) > 0.5)
            );

            const wasShapeMoved = Boolean(
              origShape &&
                (Math.abs(origShape.bbox.x - shape.bbox.x) > 0.5 ||
                  Math.abs(origShape.bbox.y - shape.bbox.y) > 0.5)
            );

            return (
              <React.Fragment key={shape.id}>
                {wasShapeMoved && origShape && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      left: `${origShape.bbox.x * zoom}px`,
                      top: `${origShape.bbox.y * zoom}px`,
                      width: `${origShape.bbox.width * zoom}px`,
                      height: `${origShape.bbox.height * zoom}px`,
                      backgroundColor: rgbToCss(page.background, "#ffffff"),
                      zIndex: 10,
                    }}
                  />
                )}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (!isReadOnly) handlePointerDown(e, shape);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isReadOnly) onSelectElement(shape.id);
                  }}
                  className={`absolute transition-shadow ${
                    !isReadOnly ? "cursor-move" : ""
                  } ${isSelected ? "ring-2 ring-cyan-400 shadow-lg" : ""} ${
                    shape.shapeType === "ellipse" ? "rounded-full" : ""
                  }`}
                  style={{
                    left: `${shape.bbox.x * zoom}px`,
                    top: `${shape.bbox.y * zoom}px`,
                    width: `${shape.bbox.width * zoom}px`,
                    height: `${shape.bbox.height * zoom}px`,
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
                    pointerEvents: shape.role === "background" && !isSelected ? "none" : "auto",
                  }}
                >
                  {(shape.shapeType === "line" || shape.shapeType === "arrow") && (
                    <svg className="h-full w-full overflow-visible">
                      <line
                        x1={0}
                        y1={(shape.bbox.height * zoom) / 2}
                        x2={shape.bbox.width * zoom}
                        y2={(shape.bbox.height * zoom) / 2}
                        stroke={rgbToCss(shape.stroke || shape.fill, "#0ea5e9")}
                        strokeWidth={(shape.lineWidth || 2) * zoom}
                      />
                      {shape.shapeType === "arrow" && (
                        <polyline
                          points={`${shape.bbox.width * zoom - 8 * zoom},${
                            (shape.bbox.height * zoom) / 2 - 5 * zoom
                          } ${shape.bbox.width * zoom},${(shape.bbox.height * zoom) / 2} ${
                            shape.bbox.width * zoom - 8 * zoom
                          },${(shape.bbox.height * zoom) / 2 + 5 * zoom}`}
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
          .filter((e) => e.kind === "image")
          .map((el) => {
            const img = el as PDFImageElement;
            const isSelected = !isReadOnly && img.id === selectedElementId;
            const isReplacedOrAdded =
              img.origin === "added" || Boolean(img.assetId) || Boolean(img.imageData);

            return (
              <div
                key={img.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) handlePointerDown(e, img);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) onSelectElement(img.id);
                }}
                className={`absolute ${!isReadOnly ? "cursor-move" : ""} ${
                  isSelected ? "ring-2 ring-cyan-400 shadow-lg" : ""
                }`}
                style={{
                  left: `${img.bbox.x * zoom}px`,
                  top: `${img.bbox.y * zoom}px`,
                  width: `${img.bbox.width * zoom}px`,
                  height: `${img.bbox.height * zoom}px`,
                  transform: `rotate(${img.rotation || 0}deg) scaleX(${img.flipH ? -1 : 1}) scaleY(${
                    img.flipV ? -1 : 1
                  })`,
                  zIndex: isSelected ? 42 : img.zIndex,
                }}
              >
                {isReplacedOrAdded && img.imageData ? (
                  <img
                    src={img.imageData}
                    alt="PDF Asset"
                    className="h-full w-full object-contain pointer-events-none"
                  />
                ) : isSelected ? (
                  <div className="h-full w-full border-2 border-dashed border-cyan-400 bg-cyan-500/10" />
                ) : null}
                {isSelected && renderResizeHandles(img)}
              </div>
            );
          })}

        {/* Render Text Elements Overlay */}
        {page.elements
          .filter((e) => e.kind === "text")
          .map((el) => {
            const txt = el as PDFTextElement;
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
                (Math.abs(origText.bbox.x - txt.bbox.x) > 0.5 ||
                  Math.abs(origText.bbox.y - txt.bbox.y) > 0.5)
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
                {wasMoved && origText && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      left: `${origText.bbox.x * zoom}px`,
                      top: `${origText.bbox.y * zoom}px`,
                      width: `${(origText.bbox.width + 4) * zoom}px`,
                      height: `${(origText.bbox.height + 2) * zoom}px`,
                      backgroundColor: rgbToCss(page.background, "#ffffff"),
                      zIndex: 10,
                    }}
                  />
                )}

                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (!isReadOnly) handlePointerDown(e, txt);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isReadOnly) onSelectElement(txt.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!isReadOnly) setEditingTextId(txt.id);
                  }}
                  className={`absolute flex items-start whitespace-pre transition-colors ${
                    !isReadOnly ? "cursor-text" : ""
                  } ${
                    isSelected
                      ? "rounded border border-dashed border-cyan-400 bg-cyan-400/15 ring-1 ring-cyan-300"
                      : isSearchMatch
                      ? "rounded bg-amber-400/35 ring-2 ring-amber-400"
                      : "hover:bg-cyan-500/10"
                  }`}
                  style={{
                    left: `${txt.bbox.x * zoom}px`,
                    top: `${txt.bbox.y * zoom}px`,
                    minWidth: `${Math.max(txt.bbox.width, 10) * zoom}px`,
                    minHeight: `${txt.fontSize * 1.2 * zoom}px`,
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
                      ? rgbToCss(page.background, "#ffffff")
                      : "transparent",
                    color: shouldRenderTextVisually
                      ? rgbToCss(txt.color, "#000000")
                      : "transparent",
                    textAlign: txt.alignment || "left",
                    lineHeight: txt.lineHeight ? `${txt.lineHeight * zoom}px` : 1.2,
                    zIndex: isSelected || isEditing ? 50 : txt.zIndex,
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
                  {isSelected && !isEditing && renderResizeHandles(txt)}
                </div>
              </React.Fragment>
            );
          })}

        {/* Render Overlay & Annotation Layer (Distinct from Native PDF Content) */}
        {page.elements
          .filter((e) => e.kind === "annotation")
          .map((el) => {
            const ann = el as PDFAnnotationElement;
            const isSelected = !isReadOnly && ann.id === selectedElementId;
            const colorCss = rgbToCss(ann.color, "#f59e0b");

            return (
              <div
                key={ann.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) handlePointerDown(e, ann);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) onSelectElement(ann.id);
                }}
                className={`absolute ${!isReadOnly ? "cursor-move" : ""} ${
                  isSelected ? "ring-2 ring-amber-400 shadow-lg" : ""
                }`}
                style={{
                  left: `${ann.bbox.x * zoom}px`,
                  top: `${ann.bbox.y * zoom}px`,
                  width: `${ann.bbox.width * zoom}px`,
                  height: `${ann.bbox.height * zoom}px`,
                  zIndex: isSelected ? 65 : ann.zIndex,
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
          .filter((e) => e.kind === "formField")
          .map((el) => {
            const fld = el as PDFFormFieldElement;
            const isSelected = !isReadOnly && fld.id === selectedElementId;

            return (
              <div
                key={fld.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) handlePointerDown(e, fld);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isReadOnly) onSelectElement(fld.id);
                }}
                className={`absolute flex items-center rounded border px-1.5 transition ${
                  isSelected
                    ? "border-violet-500 bg-violet-500/15 ring-2 ring-violet-400"
                    : "border-indigo-400/70 bg-indigo-50/85 hover:border-violet-500"
                }`}
                style={{
                  left: `${fld.bbox.x * zoom}px`,
                  top: `${fld.bbox.y * zoom}px`,
                  width: `${fld.bbox.width * zoom}px`,
                  height: `${fld.bbox.height * zoom}px`,
                  fontSize: `${(fld.fontSize || 10) * zoom}px`,
                  zIndex: isSelected ? 70 : fld.zIndex,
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
      </div>
    );
  };

  return (
    <main
      className="relative flex flex-1 items-center justify-center overflow-auto bg-slate-950 p-6"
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
              <canvas ref={canvasRef} className="block h-full w-full" />
              {renderInteractiveOverlay(activePage, false)}
            </div>
          </div>
        </div>
      ) : (
        <div
          className="relative overflow-hidden rounded bg-white shadow-2xl ring-1 ring-slate-800"
          style={{ width: `${viewportWidth}px`, height: `${viewportHeight}px` }}
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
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
