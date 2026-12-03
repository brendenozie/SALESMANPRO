/**
 * lib/pdf-editor/model/hit-test.ts
 *
 * Deterministic geometric hit-testing and text-overflow detection in canonical
 * unrotated page space. Replaces fragile DOM event bubbling for selection.
 */

import type {
  PDFElement,
  PDFPageModel,
  PDFShapeElement,
  PDFTextElement,
  Rect,
  RGBColor,
} from "./types";

export interface HitTestOptions {
  /** Active tool mode influences which element kinds get priority. */
  activeTool?: string;
  /** Extra hit padding in PDF points (helpful for thin lines and small text). */
  tolerance?: number;
  /** Include full-page background shapes as selectable candidates. */
  includeBackground?: boolean;
}

const DEFAULT_KIND_PRIORITY: Record<PDFElement["kind"], number> = {
  formField: 1,
  annotation: 2,
  text: 3,
  image: 4,
  shape: 5,
  link: 6,
};

function getKindPriority(kind: PDFElement["kind"], activeTool?: string): number {
  if (activeTool === "text" && kind === "text") return 0;
  if (activeTool === "image" && kind === "image") return 0;
  if (activeTool === "formField" && kind === "formField") return 0;
  if (
    (activeTool === "highlight" ||
      activeTool === "note" ||
      activeTool === "stamp" ||
      activeTool === "signature" ||
      activeTool === "freehand" ||
      activeTool === "redact") &&
    kind === "annotation"
  ) {
    return 0;
  }
  return DEFAULT_KIND_PRIORITY[kind] ?? 10;
}

export function pointInRect(x: number, y: number, rect: Rect, tolerance = 0): boolean {
  return (
    x >= rect.x - tolerance &&
    x <= rect.x + rect.width + tolerance &&
    y >= rect.y - tolerance &&
    y <= rect.y + rect.height + tolerance
  );
}

/** Distance from point (px, py) to line segment (x1, y1)-(x2, y2). */
function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function elementHitMatches(el: PDFElement, x: number, y: number, tolerance: number): boolean {
  if (el.visible === false || el.locked === true) return false;

  if (el.kind === "shape") {
    const shape = el as PDFShapeElement;
    if ((shape.shapeType === "line" || shape.shapeType === "arrow") && shape.lineEndpoints) {
      const { x1, y1, x2, y2 } = shape.lineEndpoints;
      const dist = pointToSegmentDistance(x, y, x1, y1, x2, y2);
      return dist <= Math.max(tolerance, (shape.lineWidth || 1) / 2 + 3);
    }
  }

  const effTol =
    el.kind === "text"
      ? Math.max(tolerance, 2)
      : el.kind === "shape" && (el.bbox.width < 6 || el.bbox.height < 6)
        ? Math.max(tolerance, 4)
        : tolerance;

  return pointInRect(x, y, el.bbox, effTol);
}

/**
 * Returns all selectable elements under canonical page-space point (pageX, pageY),
 * ordered from highest selection priority (index 0) to lowest.
 */
export function hitTestPageElements(
  page: PDFPageModel,
  pageX: number,
  pageY: number,
  options: HitTestOptions = {}
): PDFElement[] {
  const tolerance = options.tolerance ?? 2;
  const includeBackground = options.includeBackground ?? false;

  const candidates = page.elements.filter((el) => {
    if (
      !includeBackground &&
      el.kind === "shape" &&
      (el as PDFShapeElement).role === "background"
    ) {
      return false;
    }
    return elementHitMatches(el, pageX, pageY, tolerance);
  });

  candidates.sort((a, b) => {
    const pA = getKindPriority(a.kind, options.activeTool);
    const pB = getKindPriority(b.kind, options.activeTool);
    if (pA !== pB) return pA - pB;

    // Within same kind: smaller area wins when one element is nested inside another
    const areaA = Math.max(1, a.bbox.width * a.bbox.height);
    const areaB = Math.max(1, b.bbox.width * b.bbox.height);
    if (areaA < areaB * 0.5) return -1;
    if (areaB < areaA * 0.5) return 1;

    // Otherwise higher paint order (zIndex) wins
    return (b.zIndex ?? 0) - (a.zIndex ?? 0);
  });

  return candidates;
}

/**
 * Picks the next element at a point, supporting cycling through stacked elements
 * when `cycleBehind` is true (e.g. Alt+Click or clicking an already-selected stack).
 */
export function pickElementAtPoint(
  page: PDFPageModel,
  pageX: number,
  pageY: number,
  currentSelectedId: string | null,
  options: HitTestOptions & { cycleBehind?: boolean } = {}
): PDFElement | null {
  const hits = hitTestPageElements(page, pageX, pageY, options);
  if (hits.length === 0) return null;
  if (options.cycleBehind && currentSelectedId) {
    const idx = hits.findIndex((el) => el.id === currentSelectedId);
    if (idx >= 0) {
      return hits[(idx + 1) % hits.length];
    }
  }
  return hits[0];
}

export interface TextOverflowInfo {
  overflows: boolean;
  estimatedWidth: number;
  availableWidth: number;
  ratio: number;
}

/** Estimates whether edited text exceeds its original bounding box width. */
export function detectTextOverflow(el: PDFTextElement, originalBbox?: Rect): TextOverflowInfo {
  const availableWidth = Math.max(10, (originalBbox ?? el.bbox).width);
  const lines = (el.text || "").split(/\r?\n/);
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const avgCharFactor = el.fontWeight === "bold" ? 0.58 : 0.53;
  const estimatedWidth = longest * el.fontSize * avgCharFactor + Math.max(0, longest - 1) * (el.charSpacing || 0);
  const ratio = estimatedWidth / availableWidth;
  return {
    overflows: ratio > 1.08 && longest > 1,
    estimatedWidth: Math.round(estimatedWidth * 10) / 10,
    availableWidth: Math.round(availableWidth * 10) / 10,
    ratio: Math.round(ratio * 100) / 100,
  };
}

/**
 * Resolves the most accurate background color behind an element on ANY PDF design
 * by inspecting enclosing filled vector shapes (headers, banners, shaded table cells)
 * painted beneath the element, falling back to `page.background` or white.
 */
export function resolveElementBackdropColor(
  page: PDFPageModel,
  targetRect: Rect,
  targetZIndex?: number,
  excludeId?: string
): RGBColor {
  const cx = targetRect.x + targetRect.width / 2;
  const cy = targetRect.y + targetRect.height / 2;

  const enclosingShapes = page.elements
    .filter((el): el is PDFShapeElement => {
      if (el.kind !== "shape" || el.id === excludeId || el.visible === false) return false;
      if (!el.fill) return false;
      if (targetZIndex !== undefined && (el.zIndex ?? 0) >= targetZIndex) return false;
      return pointInRect(cx, cy, el.bbox, 0);
    })
    .sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0));

  if (enclosingShapes.length > 0 && enclosingShapes[0].fill) {
    return enclosingShapes[0].fill;
  }
  return page.background ?? { r: 255, g: 255, b: 255 };
}
