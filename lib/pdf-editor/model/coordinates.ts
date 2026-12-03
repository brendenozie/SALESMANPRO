/**
 * lib/pdf-editor/model/coordinates.ts
 *
 * Single source of truth for coordinate transformations across the PDF Editor:
 *   1. PDF User Space (bottom-left origin, optional non-zero MediaBox/CropBox origin)
 *   2. Canonical Unrotated Page Space (top-left origin, PDF points, 0..width x 0..height)
 *   3. Rotated & Zoomed Screen/Viewport Space (CSS pixels, matching PDF.js getViewport)
 */

import type { PageRotation, Rect } from "./types";

export interface PageBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

/** Normalize any rotation angle to canonical 0 | 90 | 180 | 270. */
export function normalizeRotation(angle: number | undefined | null): PageRotation {
  const norm = ((((angle ?? 0) % 360) + 360) % 360);
  if (norm === 90 || norm === 180 || norm === 270) return norm;
  return 0;
}

/** Convert a point from PDF user space (bottom-left) to canonical unrotated page space (top-left). */
export function pdfPointToPage(pdfX: number, pdfY: number, box: PageBox): Point2D {
  return {
    x: pdfX - box.x,
    y: box.y + box.height - pdfY,
  };
}

/** Convert a point from canonical unrotated page space (top-left) to PDF user space (bottom-left). */
export function pagePointToPdf(pageX: number, pageY: number, box: PageBox): Point2D {
  return {
    x: pageX + box.x,
    y: box.y + box.height - pageY,
  };
}

/** Convert a PDF user-space rect (x, y = bottom-left) to canonical page-space rect (x, y = top-left). */
export function pdfRectToPage(rect: Rect, box: PageBox): Rect {
  return {
    x: rect.x - box.x,
    y: box.y + box.height - (rect.y + rect.height),
    width: rect.width,
    height: rect.height,
  };
}

/** Convert a canonical page-space rect (x, y = top-left) to PDF user-space rect (x, y = bottom-left). */
export function pageRectToPdf(rect: Rect, box: PageBox): Rect {
  return {
    x: rect.x + box.x,
    y: box.y + box.height - (rect.y + rect.height),
    width: rect.width,
    height: rect.height,
  };
}

/** Viewport CSS pixel dimensions for a page at a given rotation and zoom. */
export function getViewportSize(
  pageWidth: number,
  pageHeight: number,
  rotation: PageRotation,
  zoom: number
): ViewportSize {
  const rot = normalizeRotation(rotation);
  const swap = rot === 90 || rot === 270;
  return {
    width: (swap ? pageHeight : pageWidth) * zoom,
    height: (swap ? pageWidth : pageHeight) * zoom,
  };
}

/**
 * Convert a point in canonical unrotated page space to screen CSS pixels,
 * matching PDF.js `page.getViewport({ scale: zoom, rotation })`.
 */
export function pagePointToScreen(
  pageX: number,
  pageY: number,
  pageWidth: number,
  pageHeight: number,
  rotation: PageRotation,
  zoom: number
): Point2D {
  const rot = normalizeRotation(rotation);
  switch (rot) {
    case 90:
      return { x: (pageHeight - pageY) * zoom, y: pageX * zoom };
    case 180:
      return { x: (pageWidth - pageX) * zoom, y: (pageHeight - pageY) * zoom };
    case 270:
      return { x: pageY * zoom, y: (pageWidth - pageX) * zoom };
    case 0:
    default:
      return { x: pageX * zoom, y: pageY * zoom };
  }
}

/**
 * Convert a point in screen CSS pixels (relative to the page container top-left)
 * back to canonical unrotated page space. Exact inverse of `pagePointToScreen`.
 */
export function screenPointToPage(
  screenX: number,
  screenY: number,
  pageWidth: number,
  pageHeight: number,
  rotation: PageRotation,
  zoom: number
): Point2D {
  const safeZoom = zoom > 0 ? zoom : 1;
  const rot = normalizeRotation(rotation);
  switch (rot) {
    case 90:
      return { x: screenY / safeZoom, y: pageHeight - screenX / safeZoom };
    case 180:
      return { x: pageWidth - screenX / safeZoom, y: pageHeight - screenY / safeZoom };
    case 270:
      return { x: pageWidth - screenY / safeZoom, y: screenX / safeZoom };
    case 0:
    default:
      return { x: screenX / safeZoom, y: screenY / safeZoom };
  }
}

/** Convert a pointer drag delta in screen CSS pixels into a canonical page-space delta. */
export function screenDeltaToPageDelta(
  dsx: number,
  dsy: number,
  rotation: PageRotation,
  zoom: number
): Point2D {
  const safeZoom = zoom > 0 ? zoom : 1;
  const rot = normalizeRotation(rotation);
  switch (rot) {
    case 90:
      return { x: dsy / safeZoom, y: -dsx / safeZoom };
    case 180:
      return { x: -dsx / safeZoom, y: -dsy / safeZoom };
    case 270:
      return { x: -dsy / safeZoom, y: dsx / safeZoom };
    case 0:
    default:
      return { x: dsx / safeZoom, y: dsy / safeZoom };
  }
}

/** Convert a canonical page-space rect to its axis-aligned screen-space CSS pixel rect. */
export function pageRectToScreen(
  rect: Rect,
  pageWidth: number,
  pageHeight: number,
  rotation: PageRotation,
  zoom: number
): Rect {
  const p1 = pagePointToScreen(rect.x, rect.y, pageWidth, pageHeight, rotation, zoom);
  const p2 = pagePointToScreen(rect.x + rect.width, rect.y, pageWidth, pageHeight, rotation, zoom);
  const p3 = pagePointToScreen(rect.x, rect.y + rect.height, pageWidth, pageHeight, rotation, zoom);
  const p4 = pagePointToScreen(
    rect.x + rect.width,
    rect.y + rect.height,
    pageWidth,
    pageHeight,
    rotation,
    zoom
  );

  const minX = Math.min(p1.x, p2.x, p3.x, p4.x);
  const maxX = Math.max(p1.x, p2.x, p3.x, p4.x);
  const minY = Math.min(p1.y, p2.y, p3.y, p4.y);
  const maxY = Math.max(p1.y, p2.y, p3.y, p4.y);

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/** Clamp a page-space point inside page bounds. */
export function clampToPage(pt: Point2D, pageWidth: number, pageHeight: number, margin = 0): Point2D {
  return {
    x: Math.max(margin, Math.min(pageWidth - margin, pt.x)),
    y: Math.max(margin, Math.min(pageHeight - margin, pt.y)),
  };
}
