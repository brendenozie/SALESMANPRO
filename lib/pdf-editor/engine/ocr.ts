/**
 * lib/pdf-editor/engine/ocr.ts
 *
 * OCR Engine for scanned document processing.
 * Integrates Tesseract.js to detect and recognize text on image-only pages.
 * Clearly separates native PDF text from OCR-derived text with confidence metrics.
 */

import type { PDFTextElement } from "../model/types";
import { roundRect } from "../model/geometry";

export interface OCRResult {
  success: boolean;
  confidence: number;
  language?: string;
  textElements: PDFTextElement[];
  rawText: string;
  error?: { code: string; message: string };
}

export const SUPPORTED_OCR_LANGUAGES = [
  "eng",
  "fra",
  "spa",
  "deu",
  "por",
  "ita",
  "swa",
  "ara",
  "chi_sim",
] as const;

export type OCRLanguage = (typeof SUPPORTED_OCR_LANGUAGES)[number];

export function normalizeOCRLanguage(lang?: string): string {
  if (!lang || typeof lang !== "string") return "eng";
  const parts = lang
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter((p) => (SUPPORTED_OCR_LANGUAGES as readonly string[]).includes(p));
  return parts.length > 0 ? parts.join("+") : "eng";
}

export interface OCRWorker {
  recognize(input: Buffer | Uint8Array | string): Promise<{ data: any }>;
  terminate(): Promise<void>;
}

let configuredWorkerFactory: (() => Promise<OCRWorker>) | undefined;

export function setOCRWorkerFactoryForTests(factory: (() => Promise<OCRWorker>) | undefined): void {
  configuredWorkerFactory = factory;
}

/** Reads actual raster dimensions from PNG (IHDR) or JPEG (SOF0/SOF2) bytes. */
function detectRasterDimensions(input: Buffer | Uint8Array | string): { width: number; height: number } | null {
  try {
    let buf: Buffer;
    if (typeof input === "string") {
      const b64 = input.includes(",") ? input.split(",")[1] : input;
      buf = Buffer.from(b64, "base64");
    } else {
      buf = Buffer.from(input);
    }
    if (buf.length < 24) return null;
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A -> IHDR width@16, height@20
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    // JPEG signature: FF D8
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let offset = 2;
      while (offset + 8 < buf.length) {
        if (buf[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = buf[offset + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          return { width: buf.readUInt16BE(offset + 7), height: buf.readUInt16BE(offset + 5) };
        }
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {
    // Fallback below
  }
  return null;
}

/**
 * Runs OCR on an image buffer or base64 image data URL.
 */
export async function runPageOCR(
  imageBufferOrDataUrl: Buffer | Uint8Array | string,
  pageId: string,
  pageWidth: number,
  pageHeight: number,
  workerFactory?: () => Promise<OCRWorker>,
  language?: string,
): Promise<OCRResult> {
  const ocrLang = normalizeOCRLanguage(language);
  if (!imageBufferOrDataUrl || (typeof imageBufferOrDataUrl === "string" && !imageBufferOrDataUrl.trim())) {
    return {
      success: false,
      confidence: 0,
      textElements: [],
      rawText: "",
      error: { code: "OCR_INPUT_MISSING", message: "An image buffer or data URL is required" },
    };
  }

  let worker: any = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutMs = Number(process.env.PDF_EDITOR_OCR_TIMEOUT_MS || 45_000);
    const timeout = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        const error = new Error(`OCR timed out after ${timeoutMs}ms`);
        error.name = "OCRTimeoutError";
        reject(error);
      }, timeoutMs);
    });
    const ret = await Promise.race([
      (async () => {
        if (workerFactory || configuredWorkerFactory) {
          worker = await (workerFactory || configuredWorkerFactory)!();
        } else {
          const { createWorker } = await import("tesseract.js");
          worker = await createWorker(ocrLang);
        }
        return worker.recognize(imageBufferOrDataUrl);
      })(),
      timeout,
    ]);
    if (timeoutHandle) clearTimeout(timeoutHandle);

    const textElements: PDFTextElement[] = [];
    const lines = ret.data.lines || [];

    const detectedDims = detectRasterDimensions(imageBufferOrDataUrl);
    const imgWidth = (ret.data as any)?.width || (ret.data as any)?.image_width || detectedDims?.width || 1240;
    const imgHeight = (ret.data as any)?.height || (ret.data as any)?.image_height || detectedDims?.height || 1754;
    const scaleX = pageWidth / imgWidth;
    const scaleY = pageHeight / imgHeight;

    let zIndex = 50;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.text.trim()) continue;

      const bbox = line.bbox;
      const x0 = bbox?.x0 ?? 40;
      const y0 = bbox?.y0 ?? 40;
      const x1 = bbox?.x1 ?? 200;
      const y1 = bbox?.y1 ?? 60;
      const x = x0 * scaleX;
      const y = y0 * scaleY;
      const w = Math.max((x1 - x0) * scaleX, 20);
      const h = Math.max((y1 - y0) * scaleY, 12);

      textElements.push({
        id: `ocr_txt_${pageId}_${i + 1}`,
        pageId,
        kind: "text",
        text: line.text.trim(),
        lines: [
          {
            text: line.text.trim(),
            x,
            baseline: y + h * 0.8,
            width: w,
            runs: [
              {
                text: line.text.trim(),
                fontKey: "F1",
                fontSize: h,
                color: { r: 0, g: 0, b: 0 },
              },
            ],
          },
        ],
        bbox: roundRect({ x, y, width: w, height: h }),
        rotation: 0,
        origin: "ocr", // Explicitly marked as OCR-derived!
        zIndex: zIndex++,
        editable: true,
        limitations: [`OCR-derived text layer (${ocrLang}): please verify recognition accuracy`],
        fontKey: "F1",
        fontFamily: "Helvetica",
        fontSize: Math.round(h),
        fontWeight: "normal",
        fontStyle: "normal",
        color: { r: 0, g: 0, b: 0 },
        alignment: "left",
        lineHeight: h * 1.2,
        charSpacing: 0,
        wordSpacing: 0,
        layout: "paragraph",
        confidence: Number(((line.confidence || 85) / 100).toFixed(2)),
        renderMode: 0,
      });
    }

    return {
      success: true,
      confidence: Number(((ret.data.confidence || 85) / 100).toFixed(2)),
      language: ocrLang,
      textElements,
      rawText: ret.data.text,
    };
  } catch (err: any) {
    console.error("OCR recognition failed:", err);
    return {
      success: false,
      confidence: 0,
      textElements: [],
      rawText: "",
      error: {
        code: err?.name === "OCRTimeoutError" ? "OCR_TIMEOUT" : "OCR_RECOGNITION_FAILED",
        message: err?.message || "OCR recognition failed",
      },
    };
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    if (worker) {
      try {
        await worker.terminate();
      } catch (error) {
        console.error("OCR worker cleanup failed:", error);
      }
    }
  }
}
