/**
 * lib/pdf-editor/model/operations.ts
 *
 * Every user-visible edit is an EditorOperation. Operations are:
 *   - pure (applyOperation never mutates its input),
 *   - self-inverting (each carries the data needed to undo it),
 *   - serialisable (persisted in MongoDB as the project's edit log).
 *
 * The persisted project state = base analysed model + ordered operation log.
 * Reopening a project replays the log; nothing is re-inferred from the PDF.
 */
import type {
  PDFAnnotationElement,
  PDFAssetInfo,
  PDFBrandingConfig,
  PDFDocumentModel,
  PDFElement,
  PDFFormFieldElement,
  PDFImageElement,
  PDFLinkElement,
  PDFPageModel,
  PDFShapeElement,
  PDFSourceFeatureBinding,
  PDFTableModel,
  PDFTextElement,
  PageRotation,
  PageSizePreset,
  Rect,
  RGBColor,
} from "./types";

type Patchable<T> = Partial<Omit<T, "id" | "kind" | "pageId" | "origin" | "source">>;

/** Union-safe patch: any property of any element kind (validated per kind at runtime). */
export type ElementPatch = Patchable<PDFTextElement> &
  Patchable<PDFImageElement> &
  Patchable<PDFShapeElement> &
  Patchable<PDFLinkElement> &
  Patchable<PDFAnnotationElement> &
  Patchable<PDFFormFieldElement>;

export type OperationIntent =
  | "text"
  | "font"
  | "style"
  | "color"
  | "move"
  | "resize"
  | "rotate"
  | "image"
  | "zorder"
  | "theme"
  | "ocr"
  | "annotation"
  | "form"
  | "formField"
  | "redact"
  | "table";

export interface UpdateElementOperation {
  type: "updateElement";
  intent: OperationIntent;
  pageId: string;
  elementId: string;
  patch: ElementPatch;
  previous: ElementPatch;
}

export interface AddElementOperation {
  type: "addElement";
  pageId: string;
  element: PDFElement;
}

export interface DeleteElementOperation {
  type: "deleteElement";
  pageId: string;
  elementId: string;
  /** Snapshot for undo. */
  element: PDFElement;
  index: number;
}

export interface AddPageOperation {
  type: "addPage";
  page: PDFPageModel;
  index: number;
}

export interface DeletePageOperation {
  type: "deletePage";
  page: PDFPageModel;
  index: number;
}

export interface MovePageOperation {
  type: "movePage";
  from: number;
  to: number;
}

export interface PagePatch {
  rotation?: PageRotation;
  width?: number;
  height?: number;
  background?: RGBColor | null;
  pageSizePreset?: PageSizePreset;
  cropBox?: Rect | null;
}

export interface UpdatePageOperation {
  type: "updatePage";
  pageId: string;
  patch: PagePatch;
  previous: PagePatch;
}

export interface RegisterAssetOperation {
  type: "registerAsset";
  asset: PDFAssetInfo;
}

export interface UpdateBrandingOperation {
  type: "updateBranding";
  branding: PDFBrandingConfig;
  previous?: PDFBrandingConfig;
}

export interface UpdateSourceFeatureOperation {
  type: "updateSourceFeature";
  sourceFeature: PDFSourceFeatureBinding;
  previous?: PDFSourceFeatureBinding;
}

export interface AddTableOperation {
  type: "addTable";
  pageId: string;
  table: PDFTableModel;
}

export interface DeleteTableOperation {
  type: "deleteTable";
  pageId: string;
  tableId: string;
  table: PDFTableModel;
}

export interface BatchOperation {
  type: "batch";
  label: string;
  operations: EditorOperation[];
}

export type EditorOperation =
  | UpdateElementOperation
  | AddElementOperation
  | DeleteElementOperation
  | AddPageOperation
  | DeletePageOperation
  | MovePageOperation
  | UpdatePageOperation
  | RegisterAssetOperation
  | UpdateBrandingOperation
  | UpdateSourceFeatureOperation
  | AddTableOperation
  | DeleteTableOperation
  | BatchOperation;

export class OperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OperationError";
  }
}

const IMMUTABLE_KEYS = new Set(["id", "kind", "pageId", "origin", "source"]);

const KIND_KEYS: Record<PDFElement["kind"], ReadonlySet<string>> = {
  text: new Set([
    "bbox", "rotation", "zIndex", "editable", "limitations", "text", "lines", "fontKey", "fontFamily",
    "fontSize", "fontWeight", "fontStyle", "color", "alignment", "lineHeight", "charSpacing", "wordSpacing",
    "layout", "originalFont", "embeddedFont", "confidence", "renderMode", "fontFallback", "role",
    "highlightColor", "underline", "strikethrough", "paragraphSpacing", "listStyle",
  ]),
  image: new Set([
    "bbox", "rotation", "zIndex", "editable", "limitations", "sourceType", "mimeType", "originalWidth",
    "originalHeight", "xobjectRef", "sharedCount", "imageHash", "assetId", "flipH", "flipV", "crop", "imageData",
    "aspectRatioLocked", "isLogo",
  ]),
  shape: new Set([
    "bbox", "rotation", "zIndex", "editable", "limitations", "shapeType", "fill", "stroke", "lineWidth",
    "paint", "evenOdd", "role", "pathData",
  ]),
  link: new Set(["bbox", "rotation", "zIndex", "editable", "limitations", "uri", "destPageIndex"]),
  annotation: new Set([
    "bbox", "rotation", "zIndex", "editable", "limitations", "annotationType", "color", "opacity",
    "strokeWidth", "contents", "authorId", "authorName", "createdAt", "updatedAt", "resolved", "replies",
    "points", "signatureDataUrl",
  ]),
  formField: new Set([
    "bbox", "rotation", "zIndex", "editable", "limitations", "fieldType", "fieldName", "label",
    "value", "defaultValue", "options", "required", "readOnly", "validationPattern", "fontSize",
    "textColor", "backgroundColor", "borderColor",
  ]),
};

/** Throws when a patch touches keys that are immutable or not valid for the element kind. */
export function assertPatchValid(element: PDFElement, patch: ElementPatch): void {
  const allowed = KIND_KEYS[element.kind];
  for (const key of Object.keys(patch)) {
    if (IMMUTABLE_KEYS.has(key)) throw new OperationError(`Property "${key}" is immutable`);
    if (!allowed.has(key)) throw new OperationError(`Property "${key}" is not valid for ${element.kind} elements`);
  }
}

function findPage(doc: PDFDocumentModel, pageId: string): [PDFPageModel, number] {
  const idx = doc.pages.findIndex((p) => p.id === pageId);
  if (idx < 0) throw new OperationError(`Unknown page ${pageId}`);
  return [doc.pages[idx], idx];
}

function replacePage(doc: PDFDocumentModel, idx: number, page: PDFPageModel): PDFDocumentModel {
  const pages = doc.pages.slice();
  pages[idx] = page;
  return { ...doc, pages };
}

function sortByZ(elements: PDFElement[]): PDFElement[] {
  return elements.slice().sort((a, b) => a.zIndex - b.zIndex);
}

export function applyOperation(doc: PDFDocumentModel, op: EditorOperation): PDFDocumentModel {
  switch (op.type) {
    case "updateElement": {
      const [page, idx] = findPage(doc, op.pageId);
      const elIdx = page.elements.findIndex((e) => e.id === op.elementId);
      if (elIdx < 0) throw new OperationError(`Unknown element ${op.elementId}`);
      const current = page.elements[elIdx];
      if (!current.editable && op.intent !== "ocr") {
        throw new OperationError(`Element ${op.elementId} cannot be structurally edited: ${current.limitations.join("; ")}`);
      }
      assertPatchValid(current, op.patch);
      const next = { ...current, ...op.patch } as PDFElement;
      const elements = page.elements.slice();
      elements[elIdx] = next;
      const reorder = op.patch.zIndex !== undefined;
      return replacePage(doc, idx, { ...page, elements: reorder ? sortByZ(elements) : elements });
    }
    case "addElement": {
      const [page, idx] = findPage(doc, op.pageId);
      if (page.elements.some((e) => e.id === op.element.id)) throw new OperationError(`Duplicate element id ${op.element.id}`);
      if (op.element.pageId !== op.pageId) throw new OperationError("Element pageId mismatch");
      return replacePage(doc, idx, { ...page, elements: sortByZ([...page.elements, op.element]) });
    }
    case "deleteElement": {
      const [page, idx] = findPage(doc, op.pageId);
      if (!page.elements.some((e) => e.id === op.elementId)) throw new OperationError(`Unknown element ${op.elementId}`);
      return replacePage(doc, idx, { ...page, elements: page.elements.filter((e) => e.id !== op.elementId) });
    }
    case "addPage": {
      if (doc.pages.some((p) => p.id === op.page.id)) throw new OperationError(`Duplicate page id ${op.page.id}`);
      const pages = doc.pages.slice();
      pages.splice(Math.max(0, Math.min(op.index, pages.length)), 0, op.page);
      return { ...doc, pages };
    }
    case "deletePage": {
      if (doc.pages.length <= 1) throw new OperationError("A document must keep at least one page");
      return { ...doc, pages: doc.pages.filter((p) => p.id !== op.page.id) };
    }
    case "movePage": {
      const n = doc.pages.length;
      if (op.from < 0 || op.from >= n || op.to < 0 || op.to >= n) throw new OperationError("Page index out of range");
      const pages = doc.pages.slice();
      const [moved] = pages.splice(op.from, 1);
      pages.splice(op.to, 0, moved);
      return { ...doc, pages };
    }
    case "updatePage": {
      const [page, idx] = findPage(doc, op.pageId);
      if (op.patch.rotation !== undefined && ![0, 90, 180, 270].includes(op.patch.rotation)) {
        throw new OperationError("Page rotation must be 0, 90, 180 or 270");
      }
      return replacePage(doc, idx, { ...page, ...op.patch });
    }
    case "registerAsset": {
      return { ...doc, assets: { ...doc.assets, [op.asset.id]: op.asset } };
    }
    case "updateBranding": {
      return { ...doc, branding: op.branding };
    }
    case "updateSourceFeature": {
      return { ...doc, sourceFeature: op.sourceFeature };
    }
    case "addTable": {
      const [page, idx] = findPage(doc, op.pageId);
      return replacePage(doc, idx, { ...page, tables: [...page.tables, op.table] });
    }
    case "deleteTable": {
      const [page, idx] = findPage(doc, op.pageId);
      return replacePage(doc, idx, { ...page, tables: page.tables.filter((t) => t.id !== op.tableId) });
    }
    case "batch": {
      return op.operations.reduce(applyOperation, doc);
    }
  }
}

/** Returns the exact inverse of an operation (assets are append-only and never un-registered). */
export function invertOperation(op: EditorOperation): EditorOperation {
  switch (op.type) {
    case "updateElement":
      return { ...op, patch: op.previous, previous: op.patch };
    case "addElement":
      return { type: "deleteElement", pageId: op.pageId, elementId: op.element.id, element: op.element, index: -1 };
    case "deleteElement":
      return { type: "addElement", pageId: op.pageId, element: op.element };
    case "addPage":
      return { type: "deletePage", page: op.page, index: op.index };
    case "deletePage":
      return { type: "addPage", page: op.page, index: op.index };
    case "movePage":
      return { type: "movePage", from: op.to, to: op.from };
    case "updatePage":
      return { ...op, patch: op.previous, previous: op.patch };
    case "registerAsset":
      return { type: "batch", label: "noop", operations: [] };
    case "updateBranding":
      return { type: "updateBranding", branding: op.previous || {}, previous: op.branding };
    case "updateSourceFeature":
      return {
        type: "updateSourceFeature",
        sourceFeature: op.previous || op.sourceFeature,
        previous: op.sourceFeature,
      };
    case "addTable":
      return { type: "deleteTable", pageId: op.pageId, tableId: op.table.id, table: op.table };
    case "deleteTable":
      return { type: "addTable", pageId: op.pageId, table: op.table };
    case "batch":
      return { type: "batch", label: `undo ${op.label}`, operations: op.operations.slice().reverse().map(invertOperation) };
  }
}

export function replayOperations(base: PDFDocumentModel, ops: EditorOperation[]): PDFDocumentModel {
  return ops.reduce(applyOperation, base);
}

/** Collects every element id referenced by an operation (for server-side authorisation checks). */
export function referencedIds(op: EditorOperation): { pageIds: string[]; elementIds: string[]; assetIds: string[] } {
  const out = { pageIds: [] as string[], elementIds: [] as string[], assetIds: [] as string[] };
  const visit = (o: EditorOperation) => {
    switch (o.type) {
      case "updateElement":
        out.pageIds.push(o.pageId);
        out.elementIds.push(o.elementId);
        if (o.patch.assetId) out.assetIds.push(o.patch.assetId);
        break;
      case "addElement":
        out.pageIds.push(o.pageId);
        if (o.element.kind === "image" && o.element.assetId) out.assetIds.push(o.element.assetId);
        break;
      case "deleteElement":
        out.pageIds.push(o.pageId);
        out.elementIds.push(o.elementId);
        break;
      case "updatePage":
      case "addTable":
      case "deleteTable":
        out.pageIds.push(o.pageId);
        break;
      case "batch":
        o.operations.forEach(visit);
        break;
      default:
        break;
    }
  };
  visit(op);
  return out;
}

export function findElement(doc: PDFDocumentModel, elementId: string): { page: PDFPageModel; element: PDFElement } | null {
  for (const page of doc.pages) {
    const element = page.elements.find((e) => e.id === elementId);
    if (element) return { page, element };
  }
  return null;
}

/** Build an updateElement op capturing the previous values automatically. */
export function makeUpdate(
  doc: PDFDocumentModel,
  elementId: string,
  patch: ElementPatch,
  intent: OperationIntent,
): UpdateElementOperation {
  const hit = findElement(doc, elementId);
  if (!hit) throw new OperationError(`Unknown element ${elementId}`);
  const previous: Record<string, unknown> = {};
  const el = hit.element as unknown as Record<string, unknown>;
  for (const key of Object.keys(patch)) previous[key] = el[key];
  return { type: "updateElement", intent, pageId: hit.page.id, elementId, patch, previous: previous as ElementPatch };
}

/** Standard page size presets in PDF points (1/72 inch). */
export const PAGE_SIZE_PRESETS: Record<Exclude<PageSizePreset, "CUSTOM">, { width: number; height: number; label: string }> = {
  A4: { width: 595.28, height: 841.89, label: "A4 (210 × 297 mm)" },
  A3: { width: 841.89, height: 1190.55, label: "A3 (297 × 420 mm)" },
  LETTER: { width: 612, height: 792, label: "US Letter (8.5 × 11 in)" },
  THERMAL_80MM: { width: 226.77, height: 600, label: "Thermal 80mm Roll" },
  THERMAL_58MM: { width: 164.41, height: 500, label: "Thermal 58mm Roll" },
};

/** Clones a page (including all elements with fresh IDs) and inserts it right after `pageIndex`. */
export function createDuplicatePageOperation(doc: PDFDocumentModel, pageIndex: number): AddPageOperation {
  const srcPage = doc.pages[pageIndex];
  if (!srcPage) throw new OperationError(`Invalid page index ${pageIndex}`);
  const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const newPageId = `page_dup_${stamp}`;

  const clonedElements: PDFElement[] = srcPage.elements.map((el, idx) => {
    const cloned = JSON.parse(JSON.stringify(el)) as PDFElement;
    return {
      ...cloned,
      id: `${el.kind}_dup_${stamp}_${idx}`,
      pageId: newPageId,
      // Keep source binding if duplicating a native page so exporter can copy source page + apply edits
    };
  });

  const newPage: PDFPageModel = {
    ...JSON.parse(JSON.stringify(srcPage)),
    id: newPageId,
    duplicatedFrom: srcPage.id,
    elements: clonedElements,
    tables: [],
  };

  return {
    type: "addPage",
    page: newPage,
    index: pageIndex + 1,
  };
}

/** Creates an interactive table grid (header + body cells + cell text elements + PDFTableModel) in one undoable batch. */
export function createTableInsertionOperation(
  doc: PDFDocumentModel,
  pageId: string,
  options?: {
    rows?: number;
    cols?: number;
    x?: number;
    y?: number;
    width?: number;
    rowHeight?: number;
    headerFill?: RGBColor;
    borderColor?: RGBColor;
    headers?: string[];
    cells?: string[][];
  }
): BatchOperation {
  const [page] = findPage(doc, pageId);
  const rows = Math.max(2, Math.min(30, options?.rows ?? 4));
  const cols = Math.max(1, Math.min(12, options?.cols ?? 4));
  const tableX = options?.x ?? 42;
  const tableY = options?.y ?? 120;
  const tableW = options?.width ?? Math.min(510, page.width - 84);
  const rowH = options?.rowHeight ?? 24;
  const colW = tableW / cols;
  const tableH = rows * rowH;

  const headerFill: RGBColor = options?.headerFill ?? { r: 30, g: 58, b: 138 };
  const borderColor: RGBColor = options?.borderColor ?? { r: 203, g: 213, b: 225 };
  const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const tableId = `tbl_${stamp}`;

  const maxZ = page.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
  let zCursor = maxZ + 1;

  const ops: EditorOperation[] = [];
  const cellShapeIds: string[] = [];
  const cellTextIds: string[] = [];
  const headerShapeIds: string[] = [];
  const rowPositions: number[] = [];
  const colPositions: number[] = [];

  for (let r = 0; r <= rows; r++) rowPositions.push(tableY + r * rowH);
  for (let c = 0; c <= cols; c++) colPositions.push(tableX + c * colW);

  for (let r = 0; r < rows; r++) {
    const isHeader = r === 0;
    for (let c = 0; c < cols; c++) {
      const cellX = tableX + c * colW;
      const cellY = tableY + r * rowH;
      const shapeId = `shp_${tableId}_${r}_${c}`;
      const textId = `txt_${tableId}_${r}_${c}`;

      const shapeEl: PDFShapeElement = {
        id: shapeId,
        kind: "shape",
        pageId,
        bbox: { x: cellX, y: cellY, width: colW, height: rowH },
        rotation: 0,
        origin: "added",
        zIndex: zCursor++,
        editable: true,
        limitations: [],
        shapeType: "rect",
        fill: isHeader ? headerFill : r % 2 === 1 ? { r: 248, g: 250, b: 252 } : { r: 255, g: 255, b: 255 },
        stroke: borderColor,
        lineWidth: 0.75,
        paint: "fillStroke",
        evenOdd: false,
        role: "table-cell",
      };

      cellShapeIds.push(shapeId);
      if (isHeader) headerShapeIds.push(shapeId);
      ops.push({ type: "addElement", pageId, element: shapeEl });

      const defaultText = isHeader
        ? options?.headers?.[c] ?? `Column ${c + 1}`
        : options?.cells?.[r - 1]?.[c] ?? `Row ${r} - ${c + 1}`;

      const textColor: RGBColor = isHeader ? { r: 255, g: 255, b: 255 } : { r: 15, g: 23, b: 42 };
      const fontSize = isHeader ? 9.5 : 9;

      const textEl: PDFTextElement = {
        id: textId,
        kind: "text",
        pageId,
        bbox: { x: cellX + 6, y: cellY + 6, width: Math.max(20, colW - 12), height: rowH - 8 },
        rotation: 0,
        origin: "added",
        zIndex: zCursor++,
        editable: true,
        limitations: [],
        text: defaultText,
        lines: [
          {
            text: defaultText,
            x: cellX + 6,
            baseline: cellY + 6 + fontSize,
            width: Math.max(20, colW - 12),
            runs: [{ text: defaultText, fontKey: isHeader ? "Helvetica-Bold" : "Helvetica", fontSize, color: textColor }],
          },
        ],
        fontKey: isHeader ? "Helvetica-Bold" : "Helvetica",
        fontFamily: "Helvetica",
        fontSize,
        fontWeight: isHeader ? "bold" : "normal",
        fontStyle: "normal",
        color: textColor,
        alignment: "left",
        lineHeight: fontSize * 1.2,
        charSpacing: 0,
        wordSpacing: 0,
        layout: "paragraph",
        confidence: 1,
        renderMode: 0,
        role: "table-cell",
      };

      cellTextIds.push(textId);
      ops.push({ type: "addElement", pageId, element: textEl });
    }
  }

  const tableModel: PDFTableModel = {
    id: tableId,
    bbox: { x: tableX, y: tableY, width: tableW, height: tableH },
    rows: rowPositions,
    columns: colPositions,
    rowCount: rows,
    colCount: cols,
    cellShapeIds,
    cellTextIds,
    headerShapeIds,
    confidence: 1,
  };

  ops.push({ type: "addTable", pageId, table: tableModel });

  return {
    type: "batch",
    label: `Insert ${rows}x${cols} table`,
    operations: ops,
  };
}

function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/**
 * True Content-Stream Redaction:
 * Identifies all text elements intersecting `rect` on `pageId`, deletes them so the exporter
 * physically wipes their underlying `Tj`/`TJ` operators from the PDF content stream, and places
 * a permanent opaque redaction marker over the area.
 */
export function createTrueRedactionOperation(
  doc: PDFDocumentModel,
  pageId: string,
  rect: Rect,
  authorName = "Authorized Editor",
  label = "REDACTED"
): BatchOperation {
  const [page] = findPage(doc, pageId);
  const ops: EditorOperation[] = [];

  page.elements.forEach((el, idx) => {
    if (el.kind === "text" && rectsIntersect(el.bbox, rect)) {
      ops.push({
        type: "deleteElement",
        pageId,
        elementId: el.id,
        element: el,
        index: idx,
      });
    }
  });

  const maxZ = page.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
  const redactEl: PDFAnnotationElement = {
    id: `ann_redact_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "annotation",
    annotationType: "redact",
    pageId,
    bbox: rect,
    rotation: 0,
    origin: "added",
    zIndex: maxZ + 10,
    editable: true,
    limitations: [],
    color: { r: 15, g: 23, b: 42 },
    opacity: 1,
    contents: label,
    authorName,
    createdAt: new Date().toISOString(),
  };

  ops.push({ type: "addElement", pageId, element: redactEl });

  return {
    type: "batch",
    label: "True Content Redaction",
    operations: ops,
  };
}

/**
 * Finds and replaces matching text across the specified page or entire document,
 * returning a single undoable BatchOperation and the count of replacements.
 */
export function createFindAndReplaceOperation(
  doc: PDFDocumentModel,
  searchQuery: string,
  replaceWith: string,
  options?: { pageId?: string; caseSensitive?: boolean }
): { batch: BatchOperation; operation: BatchOperation; matchCount: number } {
  if (!searchQuery) {
    const empty: BatchOperation = { type: "batch", label: "Find & Replace (0)", operations: [] };
    return { batch: empty, operation: empty, matchCount: 0 };
  }

  const flags = options?.caseSensitive ? "g" : "gi";
  const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, flags);

  const ops: EditorOperation[] = [];
  let matchCount = 0;

  for (const page of doc.pages) {
    if (options?.pageId && page.id !== options.pageId) continue;
    for (const el of page.elements) {
      if (el.kind !== "text" || !el.editable) continue;
      if (regex.test(el.text)) {
        regex.lastIndex = 0;
        const matches = el.text.match(regex);
        matchCount += matches ? matches.length : 1;
        const nextText = el.text.replace(regex, replaceWith);
        ops.push(makeUpdate(doc, el.id, { text: nextText }, "text"));
      }
    }
  }

  const batch: BatchOperation = {
    type: "batch",
    label: `Replace "${searchQuery}" with "${replaceWith}" (${matchCount})`,
    operations: ops,
  };
  return {
    batch,
    operation: batch,
    matchCount,
  };
}

/**
 * Computes a reversible operation that adjusts an element's stacking order (zIndex)
 * within its page: "forward" | "backward" | "front" | "back".
 */
export function createLayerOrderOperation(
  doc: PDFDocumentModel,
  pageId: string,
  elementId: string,
  direction: "forward" | "backward" | "front" | "back"
): EditorOperation | null {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page) return null;
  const el = page.elements.find((e) => e.id === elementId);
  if (!el) return null;

  const zValues = page.elements.map((e) => e.zIndex ?? 0);
  const maxZ = zValues.length > 0 ? Math.max(...zValues) : 10;
  const minZ = zValues.length > 0 ? Math.min(...zValues) : 1;
  const curZ = el.zIndex ?? 0;

  let nextZ = curZ;
  if (direction === "front") nextZ = maxZ + 1;
  else if (direction === "back") nextZ = Math.max(1, minZ - 1);
  else if (direction === "forward") nextZ = curZ + 1;
  else if (direction === "backward") nextZ = Math.max(1, curZ - 1);

  if (nextZ === curZ) return null;
  return makeUpdate(doc, elementId, { zIndex: nextZ } as any, "move");
}

/** Linear undo/redo history operating on document operations (never snapshots). */
export interface HistoryState {
  base: PDFDocumentModel;
  doc: PDFDocumentModel;
  done: EditorOperation[];
  undone: EditorOperation[];
}

export function createHistory(base: PDFDocumentModel, ops: EditorOperation[] = []): HistoryState {
  return { base, doc: replayOperations(base, ops), done: ops.slice(), undone: [] };
}

export function historyApply(state: HistoryState, op: EditorOperation): HistoryState {
  return { ...state, doc: applyOperation(state.doc, op), done: [...state.done, op], undone: [] };
}

export function historyUndo(state: HistoryState): HistoryState {
  const last = state.done[state.done.length - 1];
  if (!last) return state;
  return {
    ...state,
    doc: applyOperation(state.doc, invertOperation(last)),
    done: state.done.slice(0, -1),
    undone: [...state.undone, last],
  };
}

export function historyRedo(state: HistoryState): HistoryState {
  const next = state.undone[state.undone.length - 1];
  if (!next) return state;
  return { ...state, doc: applyOperation(state.doc, next), done: [...state.done, next], undone: state.undone.slice(0, -1) };
}
