/**
 * lib/pdf-editor/engine/analyzer.ts
 *
 * Dedicated PDF Analysis / Reverse Engineering Layer.
 * Analyzes uploaded PDF documents and constructs the canonical isomorphic
 * PDFDocumentModel with accurate top-left page coordinates, font analysis,
 * image extraction, vector shapes, layout analysis, table recognition, and content stream bindings.
 */

import crypto from "node:crypto";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
// @ts-ignore - worker module declaration provided in types/pdfjs-dist.d.ts
import * as pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs";

if (typeof globalThis !== "undefined" && !(globalThis as any).pdfjsWorker) {
  (globalThis as any).pdfjsWorker = pdfjsWorker;
}

import { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFStream, PDFNumber } from "pdf-lib";
import type {
  PDFDocumentModel,
  PDFPageModel,
  PDFTextElement,
  PDFImageElement,
  PDFShapeElement,
  PDFTableModel,
  PDFFontInfo,
  PDFFormFieldElement,
  PDFFormFieldType,
  TextLine,
  TextRun,
  RGBColor,
  PageRotation,
} from "../model/types";
import {
  roundRect,
  clampByte,
  multiply,
  transformRect,
  matrixRotation,
  applyToPoint,
  boundsOfPoints,
  IDENTITY,
} from "../model/geometry";
import {
  pdfPointToPage,
  pdfRectToPage,
  normalizeRotation,
  type PageBox,
} from "../model/coordinates";
import type { Matrix } from "../model/types";
import {
  decompressContentStream,
  tokenizeContentStream,
  ContentOp,
} from "./content-stream";

function isGarbledOrUnreadable(text: string): boolean {
  if (!text) return true;
  if (text.includes("\0") || text.includes("\u0000") || text.includes("\uFFFD")) return true;

  let controlCount = 0;
  let printableCount = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) {
      controlCount++;
    } else {
      printableCount++;
    }
  }
  if (controlCount > 0 && controlCount / (controlCount + printableCount) > 0.1) {
    return true;
  }
  return false;
}

function sanitizeText(str: string): string {
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

function cmykToRgb(c: number, m: number, y: number, k: number): RGBColor {
  const r = clampByte(255 * (1 - c) * (1 - k));
  const g = clampByte(255 * (1 - m) * (1 - k));
  const b = clampByte(255 * (1 - y) * (1 - k));
  return { r, g, b };
}

export function extractStreams(
  contentsNode: any,
  context: any
): Array<{ bytes: Uint8Array; filters: string[] }> {
  const result: Array<{ bytes: Uint8Array; filters: string[] }> = [];
  if (!contentsNode) return result;

  const resolved = context.lookup(contentsNode);
  if (!resolved) return result;

  const streamObjects: any[] = [];
  if (resolved instanceof PDFArray) {
    for (let i = 0; i < resolved.size(); i++) {
      const s = context.lookup(resolved.get(i));
      if (s) streamObjects.push(s);
    }
  } else {
    streamObjects.push(resolved);
  }

  for (const s of streamObjects) {
    if (s instanceof PDFRawStream || s instanceof PDFStream) {
      const filterObj = s.dict?.get(PDFName.of("Filter"));
      const filters: string[] = [];
      if (filterObj instanceof PDFName) {
        filters.push(filterObj.asString());
      } else if (filterObj instanceof PDFArray) {
        for (let i = 0; i < filterObj.size(); i++) {
          const item = filterObj.get(i);
          if (item instanceof PDFName) filters.push(item.asString());
        }
      } else if (Array.isArray(filterObj)) {
        filterObj.forEach((f: any) => {
          if (f instanceof PDFName) filters.push(f.asString());
          else if (typeof f === "string") filters.push(f);
        });
      } else if (filterObj) {
        const str = filterObj.toString();
        if (str.includes("ASCII85")) filters.push("ASCII85Decode");
        if (str.includes("Flate")) filters.push("FlateDecode");
      }

      const streamBytes: Uint8Array =
        typeof (s as any).getContents === "function"
          ? (s as any).getContents()
          : typeof (s as any).asUint8Array === "function"
          ? (s as any).asUint8Array()
          : new Uint8Array();

      if (streamBytes.length > 0) {
        result.push({ bytes: streamBytes, filters });
      }
    }
  }

  return result;
}

export async function analyzePDF(pdfBytes: Uint8Array): Promise<PDFDocumentModel> {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const isEncryptedPdf = Boolean((pdfDoc as any).isEncrypted);
  const pdfjsLib: any = pdfjs;
  let pdfJsDoc: any = null;
  let passwordProtected = false;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: pdfBytes.slice(),
      useSystemFonts: true,
      disableFontFace: true,
    });
    pdfJsDoc = await loadingTask.promise;
  } catch (err: any) {
    if (err?.name === "PasswordException" || /password/i.test(String(err?.message || ""))) {
      passwordProtected = true;
    } else {
      throw err;
    }
  }

  const docId = `doc_${crypto.randomBytes(8).toString("hex")}`;
  const pages: PDFPageModel[] = [];
  const fonts: Record<string, PDFFontInfo> = {};
  const pageFontMaps: Array<Record<string, PDFFontInfo>> = [];
  const imageHashCounts = new Map<string, number>();
  let totalFormXObjects = 0;

  // Pass 1: Per-page + Global Font and Resource Analysis
  for (let pageIdx = 0; pageIdx < pdfDoc.getPageCount(); pageIdx++) {
    const localFonts: Record<string, PDFFontInfo> = {};
    pageFontMaps.push(localFonts);
    const pageNode = pdfDoc.getPage(pageIdx).node;
    const resources = pageNode.Resources();
    if (!resources) continue;

    const fontRef = resources.get(PDFName.of("Font"));
    const fontDict = fontRef ? pdfDoc.context.lookup(fontRef) : undefined;
    if (fontDict instanceof PDFDict) {
      for (const [keyName, fRef] of fontDict.entries()) {
        const k = keyName.asString().replace(/^\//, "");
        const fontObj = pdfDoc.context.lookup(fRef);
        let baseFont = "Helvetica";
        let subtype = "Type1";
        let isEmbedded = false;
        let hasToUnicode = false;
        let encoding = "WinAnsiEncoding";

        if (fontObj instanceof PDFDict) {
          const bf = fontObj.get(PDFName.of("BaseFont"));
          if (bf instanceof PDFName) baseFont = bf.asString().replace(/^\//, "");
          const st = fontObj.get(PDFName.of("Subtype"));
          if (st instanceof PDFName) subtype = st.asString().replace(/^\//, "");
          isEmbedded = Boolean(fontObj.get(PDFName.of("FontDescriptor")));
          hasToUnicode = Boolean(fontObj.get(PDFName.of("ToUnicode")));
          const enc = fontObj.get(PDFName.of("Encoding"));
          if (enc instanceof PDFName) encoding = enc.asString().replace(/^\//, "");
        }

        const cleanFamily = baseFont.replace(/^[A-Z]{6}\+/, "").split("-")[0] || "Helvetica";
        const isBold = /bold/i.test(baseFont);
        const isItalic = /italic|oblique/i.test(baseFont);

        const info: PDFFontInfo = {
          key: k,
          baseFont,
          family: cleanFamily,
          subtype,
          weight: isBold ? "bold" : "normal",
          style: isItalic ? "italic" : "normal",
          embedded: isEmbedded,
          subset: /^[A-Z]{6}\+/.test(baseFont),
          encoding,
          hasToUnicode,
          source: "original",
        };
        localFonts[k] = info;
        if (!fonts[k]) {
          fonts[k] = info;
        }
      }
    }
  }

  // Pass 2: Per-page deep structural inspection
  const totalPagesToInspect = pdfJsDoc ? pdfJsDoc.numPages : pdfDoc.getPageCount();
  for (let pageIdx = 0; pageIdx < totalPagesToInspect; pageIdx++) {
    const jsPage = pdfJsDoc ? await pdfJsDoc.getPage(pageIdx + 1) : null;
    const libPage = pdfDoc.getPage(pageIdx);
    const mediaBox = libPage.getMediaBox();
    const cropBoxRaw = typeof libPage.getCropBox === "function" ? libPage.getCropBox() : null;
    const activeBox: PageBox =
      cropBoxRaw && cropBoxRaw.width > 0 && cropBoxRaw.height > 0
        ? { x: cropBoxRaw.x, y: cropBoxRaw.y, width: cropBoxRaw.width, height: cropBoxRaw.height }
        : { x: mediaBox.x, y: mediaBox.y, width: mediaBox.width, height: mediaBox.height };
    const pageWidth = activeBox.width;
    const pageHeight = activeBox.height;
    const rotation: PageRotation = normalizeRotation(libPage.getRotation().angle);
    const localFonts = pageFontMaps[pageIdx] || fonts;

    const pageId = `page_${pageIdx + 1}_${crypto.randomBytes(4).toString("hex")}`;
    const pageElements: Array<PDFTextElement | PDFImageElement | PDFShapeElement> = [];

    // Parse Content Stream for operators & operands
    let rawOps: ContentOp[] = [];
    const streamItems = extractStreams(libPage.node.Contents(), pdfDoc.context);
    for (const item of streamItems) {
      try {
        const decompressed = decompressContentStream(item.bytes, item.filters);
        const ops = tokenizeContentStream(decompressed);
        rawOps.push(...ops);
      } catch (err) {
        console.warn(`Warning decompressing content stream segment on page ${pageIdx + 1}:`, err);
      }
    }

    // 2.1 Content Stream Graphics & Text State Machine
    let ctm: Matrix = [...IDENTITY];
    const ctmStack: Matrix[] = [];
    let curFont = "F1";
    let curFontSize = 12;
    let curColor: RGBColor = { r: 0, g: 0, b: 0 };
    let textMatrix: Matrix = [...IDENTITY];
    let lineMatrix: Matrix = [...IDENTITY];
    let leading = 12;
    let charSpacing = 0;
    let wordSpacing = 0;
    let renderMode = 0;

    for (let opIdx = 0; opIdx < rawOps.length; opIdx++) {
      const op = rawOps[opIdx];
      if (op.op === "q") {
        ctmStack.push([...ctm] as Matrix);
      } else if (op.op === "Q") {
        if (ctmStack.length > 0) ctm = ctmStack.pop()!;
      } else if (op.op === "cm" && op.operands.length === 6) {
        const m = op.operands.map(Number) as Matrix;
        ctm = multiply(m, ctm);
      } else if (op.op === "rg" && op.operands.length === 3) {
        curColor = {
          r: clampByte((op.operands[0] as number) * 255),
          g: clampByte((op.operands[1] as number) * 255),
          b: clampByte((op.operands[2] as number) * 255),
        };
      } else if (op.op === "g" && op.operands.length === 1) {
        const val = clampByte((op.operands[0] as number) * 255);
        curColor = { r: val, g: val, b: val };
      } else if (op.op === "k" && op.operands.length === 4) {
        curColor = cmykToRgb(
          Number(op.operands[0]),
          Number(op.operands[1]),
          Number(op.operands[2]),
          Number(op.operands[3])
        );
      } else if (op.op === "BT") {
        textMatrix = [...IDENTITY];
        lineMatrix = [...IDENTITY];
      } else if (op.op === "Tf" && op.operands.length >= 2) {
        const fName =
          typeof op.operands[0] === "object" && op.operands[0] !== null && "name" in op.operands[0]
            ? (op.operands[0] as { name: string }).name
            : String(op.operands[0]);
        curFont = fName;
        curFontSize = Number(op.operands[1]) || 12;
      } else if (op.op === "TL" && op.operands.length >= 1) {
        leading = Number(op.operands[0]) || 12;
      } else if (op.op === "Tc" && op.operands.length >= 1) {
        charSpacing = Number(op.operands[0]) || 0;
      } else if (op.op === "Tw" && op.operands.length >= 1) {
        wordSpacing = Number(op.operands[0]) || 0;
      } else if (op.op === "Tr" && op.operands.length >= 1) {
        renderMode = Number(op.operands[0]) || 0;
      } else if (op.op === "Tm" && op.operands.length === 6) {
        textMatrix = op.operands.map(Number) as Matrix;
        lineMatrix = [...textMatrix] as Matrix;
      } else if ((op.op === "Td" || op.op === "TD") && op.operands.length === 2) {
        const tx = Number(op.operands[0]);
        const ty = Number(op.operands[1]);
        if (op.op === "TD") leading = -ty;
        lineMatrix = multiply([1, 0, 0, 1, tx, ty], lineMatrix);
        textMatrix = [...lineMatrix] as Matrix;
      } else if (op.op === "T*") {
        lineMatrix = multiply([1, 0, 0, 1, 0, -leading], lineMatrix);
        textMatrix = [...lineMatrix] as Matrix;
      } else if (op.op === "Tj" || op.op === "TJ" || op.op === "'" || op.op === "\"") {
        if (op.op === "'") {
          lineMatrix = multiply([1, 0, 0, 1, 0, -leading], lineMatrix);
          textMatrix = [...lineMatrix] as Matrix;
        } else if (op.op === "\"" && op.operands.length >= 3) {
          wordSpacing = Number(op.operands[0]) || 0;
          charSpacing = Number(op.operands[1]) || 0;
          lineMatrix = multiply([1, 0, 0, 1, 0, -leading], lineMatrix);
          textMatrix = [...lineMatrix] as Matrix;
        }

        const combined = multiply(textMatrix, ctm);
        const effScaleY = Math.hypot(combined[2], combined[3]) || Math.hypot(combined[0], combined[1]) || 1;
        const effFontSize = Math.max(1, Math.abs(curFontSize) * effScaleY);
        const textRot = -matrixRotation(combined);

        let str = "";
        let advanceLocalX = 0;
        const stringOperand = op.op === "\"" ? op.operands[2] : op.operands[0];
        if ((op.op === "Tj" || op.op === "'" || op.op === "\"") && typeof stringOperand === "string") {
          str = stringOperand;
          advanceLocalX = str.length * Math.abs(curFontSize) * 0.52;
        } else if (op.op === "TJ" && Array.isArray(op.operands[0])) {
          for (const item of op.operands[0]) {
            if (typeof item === "string") {
              str += item;
              advanceLocalX += item.length * Math.abs(curFontSize) * 0.52;
            } else if (typeof item === "number") {
              advanceLocalX -= (item / 1000) * Math.abs(curFontSize);
            }
          }
        }

        const cleanStr = sanitizeText(str);

        if (cleanStr.trim()) {
          const [pdfX, pdfY] = applyToPoint(combined, 0, 0);
          const pagePt = pdfPointToPage(pdfX, pdfY, activeBox);
          const ascent = effFontSize * 0.85;
          const topY = pagePt.y - ascent;
          const effScaleX = Math.hypot(combined[0], combined[1]) || effScaleY;
          const w = Math.max(Math.abs(advanceLocalX * effScaleX), cleanStr.length * effFontSize * 0.45, 8);

          const fontDef = localFonts[curFont] || fonts[curFont] || {
            family: "Helvetica",
            weight: /f2|bold/i.test(curFont) ? "bold" : "normal",
            style: "normal",
            embedded: false,
            subset: false,
          };

          const isHeading = effFontSize >= 15 || /title|heading|offer/i.test(cleanStr);
          const limitations: string[] = [];
          if (fontDef.subset || fontDef.subtype === "Type0") {
            limitations.push("Subset/CID font: direct edits may substitute standard font metrics");
          }

          pageElements.push({
            id: `txt_${pageIdx + 1}_${pageElements.length + 1}`,
            pageId,
            kind: "text",
            text: cleanStr,
            lines: [
              {
                text: cleanStr,
                x: pagePt.x,
                baseline: pagePt.y,
                width: w,
                runs: [
                  {
                    text: cleanStr,
                    fontKey: curFont,
                    fontSize: Math.round(effFontSize * 10) / 10,
                    color: { ...curColor },
                  },
                ],
              },
            ],
            bbox: roundRect({
              x: pagePt.x,
              y: topY,
              width: w,
              height: effFontSize * 1.2,
            }),
            rotation: Math.abs(textRot) < 0.5 ? 0 : textRot,
            origin: "native",
            zIndex: Math.max(2, opIdx + 1),
            editable: true,
            limitations,
            fontKey: curFont,
            fontFamily: fontDef.family,
            fontSize: Math.round(effFontSize * 10) / 10,
            fontWeight: fontDef.weight as any,
            fontStyle: fontDef.style as any,
            originalFont: fontDef.baseFont,
            embeddedFont: fontDef.embedded,
            color: { ...curColor },
            alignment: "left",
            lineHeight: effFontSize * 1.2,
            charSpacing,
            wordSpacing,
            layout: "positioned",
            confidence: 1.0,
            renderMode,
            role: isHeading ? "heading" : "body",
            source: { opIndices: [opIdx], initialX: pagePt.x, initialY: topY },
          });
        }

        textMatrix = multiply([1, 0, 0, 1, advanceLocalX, 0], textMatrix);
      }
    }

    // 2.2 Vector Shape & Line Extraction
    let curFillColor: RGBColor = { r: 0, g: 0, b: 0 };
    let curStrokeColor: RGBColor = { r: 0, g: 0, b: 0 };
    let curLineWidth = 1.0;
    let shapeCtm = [1, 0, 0, 1, 0, 0];
    const shapeCtmStack: number[][] = [];
    let pathStart: [number, number] | null = null;
    let pathCurrent: [number, number] | null = null;
    let pathPoints: Array<[number, number]> = [];
    let pathStartOpIdx = 0;

    for (let opIdx = 0; opIdx < rawOps.length; opIdx++) {
      const op = rawOps[opIdx];

      if (op.op === "q") {
        shapeCtmStack.push([...shapeCtm]);
      } else if (op.op === "Q") {
        if (shapeCtmStack.length > 0) shapeCtm = shapeCtmStack.pop()!;
      } else if (op.op === "cm" && op.operands.length === 6) {
        const [a, b, c, d, e, f] = op.operands as number[];
        shapeCtm = [
          shapeCtm[0] * a + shapeCtm[2] * b,
          shapeCtm[1] * a + shapeCtm[3] * b,
          shapeCtm[0] * c + shapeCtm[2] * d,
          shapeCtm[1] * c + shapeCtm[3] * d,
          shapeCtm[0] * e + shapeCtm[2] * f + shapeCtm[4],
          shapeCtm[1] * e + shapeCtm[3] * f + shapeCtm[5],
        ];
      } else if (op.op === "rg" && op.operands.length === 3) {
        curFillColor = {
          r: clampByte((op.operands[0] as number) * 255),
          g: clampByte((op.operands[1] as number) * 255),
          b: clampByte((op.operands[2] as number) * 255),
        };
      } else if (op.op === "RG" && op.operands.length === 3) {
        curStrokeColor = {
          r: clampByte((op.operands[0] as number) * 255),
          g: clampByte((op.operands[1] as number) * 255),
          b: clampByte((op.operands[2] as number) * 255),
        };
      } else if (op.op === "g" && op.operands.length === 1) {
        const val = clampByte((op.operands[0] as number) * 255);
        curFillColor = { r: val, g: val, b: val };
      } else if (op.op === "G" && op.operands.length === 1) {
        const val = clampByte((op.operands[0] as number) * 255);
        curStrokeColor = { r: val, g: val, b: val };
      } else if (op.op === "k" && op.operands.length === 4) {
        curFillColor = cmykToRgb(
          Number(op.operands[0]),
          Number(op.operands[1]),
          Number(op.operands[2]),
          Number(op.operands[3])
        );
      } else if (op.op === "K" && op.operands.length === 4) {
        curStrokeColor = cmykToRgb(
          Number(op.operands[0]),
          Number(op.operands[1]),
          Number(op.operands[2]),
          Number(op.operands[3])
        );
      } else if (op.op === "w" && op.operands.length >= 1) {
        curLineWidth = Number(op.operands[0]) || 1.0;
      } else if (op.op === "m" && op.operands.length === 2) {
        pathStart = [Number(op.operands[0]), Number(op.operands[1])];
        pathCurrent = [...pathStart];
        pathPoints = [applyToPoint(shapeCtm as Matrix, pathStart[0], pathStart[1])];
        pathStartOpIdx = opIdx;
      } else if (op.op === "l" && op.operands.length === 2 && pathCurrent) {
        const nextPt: [number, number] = [Number(op.operands[0]), Number(op.operands[1])];
        pathPoints.push(applyToPoint(shapeCtm as Matrix, nextPt[0], nextPt[1]));
        // Check if next op is stroke (S or s)
        let strokeNext = false;
        let strokeOpIdx = opIdx + 1;
        for (let next = opIdx + 1; next < Math.min(rawOps.length, opIdx + 4); next++) {
          if (rawOps[next].op === "S" || rawOps[next].op === "s") {
            strokeNext = true;
            strokeOpIdx = next;
            break;
          }
          if (rawOps[next].op === "m" || rawOps[next].op === "re") break;
        }

        if (strokeNext) {
          const [x1Pdf, y1Pdf] = applyToPoint(shapeCtm as Matrix, pathCurrent[0], pathCurrent[1]);
          const [x2Pdf, y2Pdf] = applyToPoint(shapeCtm as Matrix, nextPt[0], nextPt[1]);
          const p1 = pdfPointToPage(x1Pdf, y1Pdf, activeBox);
          const p2 = pdfPointToPage(x2Pdf, y2Pdf, activeBox);

          const minX = Math.min(p1.x, p2.x);
          const maxX = Math.max(p1.x, p2.x);
          const minY = Math.min(p1.y, p2.y);
          const maxY = Math.max(p1.y, p2.y);

          const w = Math.max(maxX - minX, curLineWidth);
          const h = Math.max(maxY - minY, curLineWidth);

          pageElements.push({
            id: `line_${pageIdx + 1}_${pageElements.length + 1}`,
            pageId,
            kind: "shape",
            shapeType: "line",
            bbox: roundRect({ x: minX, y: minY, width: w, height: h }),
            lineEndpoints: {
              x1: Math.round(p1.x * 100) / 100,
              y1: Math.round(p1.y * 100) / 100,
              x2: Math.round(p2.x * 100) / 100,
              y2: Math.round(p2.y * 100) / 100,
            },
            rotation: 0,
            origin: "native",
            zIndex: Math.max(2, opIdx + 1),
            editable: true,
            limitations: [],
            fill: null,
            stroke: { ...curStrokeColor },
            lineWidth: curLineWidth,
            paint: "stroke",
            evenOdd: false,
            role: w >= pageWidth * 0.7 ? "divider" : "table-border",
            source: { opIndices: [opIdx, strokeOpIdx] },
          });
        }
        pathCurrent = nextPt;
      } else if (op.op === "re" && op.operands.length === 4) {
        let isFill = false;
        let isStroke = false;
        let isEvenOdd = false;
        let isNonPainted = false;
        let paintOpIdx = opIdx + 1;

        for (let next = opIdx + 1; next < Math.min(rawOps.length, opIdx + 6); next++) {
          const nextOp = rawOps[next].op;
          if (nextOp === "n" || nextOp === "W" || nextOp === "W*") {
            isNonPainted = true;
            paintOpIdx = next;
            break;
          }
          if (nextOp === "f" || nextOp === "F" || nextOp === "f*") {
            isFill = true;
            isEvenOdd = nextOp === "f*";
            paintOpIdx = next;
            break;
          }
          if (nextOp === "S" || nextOp === "s") {
            isStroke = true;
            paintOpIdx = next;
            break;
          }
          if (nextOp === "B" || nextOp === "B*" || nextOp === "b" || nextOp === "b*") {
            isFill = true;
            isStroke = true;
            isEvenOdd = nextOp.includes("*");
            paintOpIdx = next;
            break;
          }
          if (nextOp === "re" || nextOp === "m" || nextOp === "BT" || nextOp === "Do") {
            break;
          }
        }

        if (isNonPainted || (!isFill && !isStroke)) {
          continue;
        }

        const rx = Number(op.operands[0]);
        const ry = Number(op.operands[1]);
        const rw = Number(op.operands[2]);
        const rh = Number(op.operands[3]);

        const pdfRect = transformRect(shapeCtm as Matrix, {
          x: rw < 0 ? rx + rw : rx,
          y: rh < 0 ? ry + rh : ry,
          width: Math.abs(rw),
          height: Math.abs(rh),
        });
        const pageRect = pdfRectToPage(pdfRect, activeBox);
        const normX = pageRect.x;
        const normY = pageRect.y;
        const normW = pageRect.width;
        const normH = pageRect.height;

        if (normW <= 0.5 || normH <= 0.5) continue;

        let role: PDFShapeElement["role"] = "panel";
        if (normH <= 15 && normW >= pageWidth * 0.8) {
          role = "accent";
        } else if (normH >= 200 && normW >= pageWidth * 0.8) {
          role = "background";
        } else if (normH <= 3) {
          role = "divider";
        }

        const shapeZ = role === "background" ? 1 : Math.max(2, opIdx + 1);

        pageElements.push({
          id: `shp_${pageIdx + 1}_${pageElements.length + 1}`,
          pageId,
          kind: "shape",
          shapeType: "rect",
          bbox: roundRect({ x: normX, y: normY, width: normW, height: normH }),
          rotation: 0,
          origin: "native",
          zIndex: shapeZ,
          editable: true,
          limitations: [],
          fill: isFill ? { ...curFillColor } : null,
          stroke: isStroke ? { ...curStrokeColor } : null,
          lineWidth: curLineWidth,
          paint: isFill && isStroke ? "fillStroke" : isFill ? "fill" : "stroke",
          evenOdd: isEvenOdd,
          role,
          source: { opIndices: [opIdx, paintOpIdx] },
        });
      } else if (
        (op.op === "f" || op.op === "F" || op.op === "f*" || op.op === "B" || op.op === "B*" || op.op === "b" || op.op === "b*") &&
        pathPoints.length >= 3
      ) {
        // Closed/filled multi-segment polygon or rectangle (e.g. pdf-lib drawRectangle, Figma, Illustrator)
        const pdfBounds = boundsOfPoints(pathPoints);
        const pageRect = pdfRectToPage(pdfBounds, activeBox);
        if (pageRect.width > 1 && pageRect.height > 1) {
          let role: PDFShapeElement["role"] = "panel";
          if (pageRect.height <= 15 && pageRect.width >= pageWidth * 0.8) role = "accent";
          else if (pageRect.height >= 200 && pageRect.width >= pageWidth * 0.8) role = "background";
          const isStrokeToo = op.op === "B" || op.op === "B*" || op.op === "b" || op.op === "b*";
          pageElements.push({
            id: `shp_${pageIdx + 1}_${pageElements.length + 1}`,
            pageId,
            kind: "shape",
            shapeType: "rect",
            bbox: roundRect(pageRect),
            rotation: 0,
            origin: "native",
            zIndex: role === "background" ? 1 : Math.max(2, pathStartOpIdx + 1),
            editable: true,
            limitations: [],
            fill: { ...curFillColor },
            stroke: isStrokeToo ? { ...curStrokeColor } : null,
            lineWidth: curLineWidth,
            paint: isStrokeToo ? "fillStroke" : "fill",
            evenOdd: op.op.includes("*"),
            role,
            source: { opIndices: [pathStartOpIdx, opIdx] },
          });
        }
        pathPoints = [];
      } else if (op.op === "n" || op.op === "W" || op.op === "W*" || op.op === "S" || op.op === "s") {
        pathPoints = [];
      }
    }

    // 2.3 Image Extraction via /XObject & `Do` operators
    let curMatrix = [1, 0, 0, 1, 0, 0];
    const matrixStack: number[][] = [];

    // Query Page Resources for XObject image streams and dimensions
    const pageNode = libPage.node;
    const resources = pageNode.Resources();
    const xObjectRef = resources?.get(PDFName.of("XObject"));
    const xObjectDict = xObjectRef ? pdfDoc.context.lookup(xObjectRef) : undefined;

    const xObjectImageMeta = new Map<string, { width: number; height: number; dataUrl?: string }>();
    const xObjectFormNames = new Set<string>();
    let pageFormXObjects = 0;
    if (xObjectDict instanceof PDFDict) {
      for (const [keyName, ref] of xObjectDict.entries()) {
        const name = keyName.asString().replace(/^\//, "");
        const xobj = pdfDoc.context.lookup(ref);
        if (xobj instanceof PDFRawStream || xobj instanceof PDFStream) {
          const subtype = xobj.dict?.get(PDFName.of("Subtype"));
          if (subtype instanceof PDFName && subtype.asString() === "/Form") {
            xObjectFormNames.add(name);
          } else if (subtype instanceof PDFName && subtype.asString() === "/Image") {
            const wNum = xobj.dict?.get(PDFName.of("Width"));
            const hNum = xobj.dict?.get(PDFName.of("Height"));
            const width = wNum instanceof PDFNumber ? wNum.asNumber() : 500;
            const height = hNum instanceof PDFNumber ? hNum.asNumber() : 500;

            let dataUrl: string | undefined;
            const filter = xobj.dict?.get(PDFName.of("Filter"));
            const filterStr = filter ? filter.toString() : "";
            if (filterStr.includes("DCTDecode") || filterStr.includes("DCT")) {
              const bytes = typeof (xobj as any).getContents === "function"
                ? (xobj as any).getContents()
                : (xobj as any).asUint8Array();
              if (bytes && bytes.length > 0) {
                dataUrl = `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
              }
            }

            xObjectImageMeta.set(name, { width, height, dataUrl });
          }
        }
      }
    }

    for (let opIdx = 0; opIdx < rawOps.length; opIdx++) {
      const op = rawOps[opIdx];
      if (op.op === "q") {
        matrixStack.push([...curMatrix]);
      } else if (op.op === "Q") {
        if (matrixStack.length > 0) curMatrix = matrixStack.pop()!;
      } else if (op.op === "cm" && op.operands.length === 6) {
        const m = op.operands.map(Number) as Matrix;
        curMatrix = multiply(m, curMatrix as Matrix);
      } else if (op.op === "Do" && op.operands.length >= 1) {
        const xobjName = typeof op.operands[0] === "object" && op.operands[0] !== null && "name" in op.operands[0]
          ? (op.operands[0] as { name: string }).name
          : String(op.operands[0]);
        const cleanXobjName = xobjName.replace(/^\//, "");

        // Do not misclassify Form XObjects as raster images
        if (xObjectFormNames.has(cleanXobjName)) {
          totalFormXObjects++;
          pageFormXObjects++;
          continue;
        }

        const imgMeta = xObjectImageMeta.get(cleanXobjName) || xObjectImageMeta.get(xobjName);
        if (!imgMeta && xObjectDict instanceof PDFDict) {
          continue;
        }

        // Transform the unit square [0..1, 0..1] through CTM to handle flips (d<0) & rotations accurately
        const unitPdfRect = transformRect(curMatrix as Matrix, { x: 0, y: 0, width: 1, height: 1 });
        const imgPageRect = pdfRectToPage(unitPdfRect, activeBox);
        const imgW = imgPageRect.width > 0.5 ? imgPageRect.width : imgMeta?.width || 80;
        const imgH = imgPageRect.height > 0.5 ? imgPageRect.height : imgMeta?.height || 80;
        const imgX = imgPageRect.x;
        const imgY = imgPageRect.y;
        const imgRot = -matrixRotation(curMatrix as Matrix);

        const imgHash = crypto.createHash("sha256").update(cleanXobjName).digest("hex").slice(0, 16);
        imageHashCounts.set(imgHash, (imageHashCounts.get(imgHash) || 0) + 1);

        pageElements.push({
          id: `img_${pageIdx + 1}_${pageElements.length + 1}`,
          pageId,
          kind: "image",
          bbox: roundRect({ x: imgX, y: imgY, width: imgW, height: imgH }),
          rotation: Math.abs(imgRot) < 0.5 ? 0 : imgRot,
          origin: "native",
          zIndex: Math.max(2, opIdx + 1),
          editable: true,
          limitations: [],
          sourceType: "embedded",
          mimeType: imgMeta?.dataUrl ? "image/jpeg" : "image/png",
          originalWidth: imgMeta?.width || 500,
          originalHeight: imgMeta?.height || 500,
          xobjectRef: xobjName,
          sharedCount: 1,
          imageHash: imgHash,
          flipH: false,
          flipV: false,
          imageData: imgMeta?.dataUrl,
          source: { opIndices: [opIdx] },
        });
      }
    }

    for (const el of pageElements) {
      if (el.kind === "image" && el.imageHash) {
        el.sharedCount = imageHashCounts.get(el.imageHash) || 1;
      }
    }

    // 2.4 Unreadable Text & Collapsed Blobs Detection -> PDF.js Unicode Fallback
    const rawTextElements = pageElements.filter((e) => e.kind === "text") as PDFTextElement[];
    const hasUnreadableText =
      rawTextElements.length === 0 ||
      rawTextElements.some((e) => isGarbledOrUnreadable(e.text)) ||
      (rawTextElements.length > 3 &&
        rawTextElements.filter((e) => isGarbledOrUnreadable(e.text)).length / rawTextElements.length > 0.1);

    let hasCollapsedBlobs = false;
    if (rawTextElements.length > 5) {
      const posCounts = new Map<string, number>();
      for (const t of rawTextElements) {
        const key = `${Math.round(t.bbox.x)}_${Math.round(t.bbox.y)}`;
        const count = (posCounts.get(key) || 0) + 1;
        posCounts.set(key, count);
        if (count >= 5) {
          hasCollapsedBlobs = true;
          break;
        }
      }
    }

    const isFragmented =
      rawTextElements.length > 10 &&
      rawTextElements.filter((e) => e.text.length <= 1).length / rawTextElements.length > 0.35;

    const inferFallbackTextColor = (
      bbox: { x: number; y: number; width: number; height: number },
      shapes: PDFShapeElement[]
    ): RGBColor => {
      // 1. Recover exact fill color from native stream text ops at the same coordinates (even when CID strings were unreadable)
      const cx = bbox.x + bbox.width / 2;
      const cy = bbox.y + bbox.height / 2;
      let bestRawMatch: PDFTextElement | null = null;
      let bestDist = Infinity;
      for (const rt of rawTextElements) {
        const yOverlap = Math.abs((rt.bbox.y + rt.bbox.height / 2) - cy) <= Math.max(8, bbox.height * 0.9);
        const xOverlap =
          rt.bbox.x <= bbox.x + bbox.width + 6 &&
          rt.bbox.x + Math.max(rt.bbox.width, 4) >= bbox.x - 6;
        if (yOverlap && xOverlap) {
          const dist = Math.hypot(rt.bbox.x - bbox.x, rt.bbox.y - bbox.y);
          if (dist < bestDist) {
            bestDist = dist;
            bestRawMatch = rt;
          }
        }
      }
      if (bestRawMatch) {
        return { ...bestRawMatch.color };
      }

      // 2. Fallback: inspect the topmost filled shape covering the text center (supports dark headers/banners/panels)
      let topmostBg: PDFShapeElement | null = null;
      for (const sh of shapes) {
        if (!sh.fill || sh.bbox.width < 6 || sh.bbox.height < 6) continue;
        if (
          cx >= sh.bbox.x - 2 &&
          cx <= sh.bbox.x + sh.bbox.width + 2 &&
          cy >= sh.bbox.y - 2 &&
          cy <= sh.bbox.y + sh.bbox.height + 2
        ) {
          if (!topmostBg || sh.zIndex >= topmostBg.zIndex) {
            topmostBg = sh;
          }
        }
      }
      if (topmostBg?.fill) {
        const lum = 0.299 * topmostBg.fill.r + 0.587 * topmostBg.fill.g + 0.114 * topmostBg.fill.b;
        if (lum < 115) {
          return { r: 255, g: 255, b: 255 };
        }
      }
      return { r: 15, g: 23, b: 42 };
    };

    if (hasUnreadableText || hasCollapsedBlobs || isFragmented) {
      const pageShapesForColor = pageElements.filter((e): e is PDFShapeElement => e.kind === "shape");

      const nonTextElements = pageElements.filter((e) => e.kind !== "text");
      pageElements.length = 0;
      pageElements.push(...nonTextElements);

      try {
        if (!jsPage) throw new Error("PDF.js page unavailable");
        const textContent = await jsPage.getTextContent();
        let textZCounter = 30;

        interface RawItem {
          str: string;
          tx: number;
          ty: number;
          width: number;
          fontSize: number;
          fontName: string;
        }

        const rawItems: RawItem[] = [];
        for (let i = 0; i < textContent.items.length; i++) {
          const item = textContent.items[i] as any;
          if (!item.str || !item.str.trim()) continue;
          const cleanStr = sanitizeText(item.str);
          if (!cleanStr.trim()) continue;

          const [a, b, c, d, tx, ty] = item.transform || [1, 0, 0, 1, 50, 50];
          const fontSize = Math.hypot(c, d) || Math.hypot(a, b) || 12;
          const w = item.width > 0 ? item.width : Math.max(cleanStr.length * fontSize * 0.52, 6);
          const pagePt = pdfPointToPage(tx, ty, activeBox);

          rawItems.push({
            str: cleanStr,
            tx: pagePt.x,
            ty: pagePt.y,
            width: w,
            fontSize,
            fontName: item.fontName || "F1",
          });
        }

        rawItems.sort((a, b) => {
          if (Math.abs(a.ty - b.ty) > 2) {
            return a.ty - b.ty;
          }
          return a.tx - b.tx;
        });

        const grouped: RawItem[] = [];
        for (const it of rawItems) {
          const prev = grouped[grouped.length - 1];
          if (
            prev &&
            Math.abs(prev.ty - it.ty) <= Math.max(2, prev.fontSize * 0.3) &&
            Math.abs(prev.fontSize - it.fontSize) <= 1.5 &&
            it.tx >= prev.tx - 2 &&
            it.tx <= prev.tx + prev.width + prev.fontSize * 1.5
          ) {
            const gap = it.tx - (prev.tx + prev.width);
            const needsSpace = gap > prev.fontSize * 0.15 && !prev.str.endsWith(" ") && !it.str.startsWith(" ");
            prev.str += (needsSpace ? " " : "") + it.str;
            prev.width = Math.max(prev.width, it.tx + it.width - prev.tx);
          } else {
            grouped.push({ ...it });
          }
        }

        for (const line of grouped) {
          const style = line.fontName ? textContent.styles[line.fontName] : null;
          const rawFamily = style?.fontFamily || "Helvetica";
          const cleanFamily = rawFamily.replace(/^[A-Z]{6}\+/, "").split(",")[0].trim() || "Helvetica";
          const isBold = /bold/i.test(line.fontName || "") || /bold/i.test(rawFamily);
          const isItalic = /italic|oblique/i.test(line.fontName || "") || /italic|oblique/i.test(rawFamily);
          const topY = line.ty - line.fontSize * 0.85;

          // Determine role
          let role: PDFTextElement["role"] = "body";
          if (line.fontSize >= 15 || /title|heading|procedure|agreement|offer/i.test(line.str)) {
            role = "heading";
          } else if (topY <= 65) {
            role = "header";
          } else if (topY >= pageHeight - 55) {
            role = "footer";
          }

          // Recover real PDF text color from native ops or underlying filled banner/panel
          const lineBbox = roundRect({ x: line.tx, y: topY, width: line.width, height: line.fontSize * 1.2 });
          const assignedColor: RGBColor = inferFallbackTextColor(lineBbox, pageShapesForColor);

          pageElements.push({
            id: `txt_${pageIdx + 1}_${pageElements.length + 1}`,
            pageId,
            kind: "text",
            text: line.str,
            lines: [
              {
                text: line.str,
                x: line.tx,
                baseline: topY + line.fontSize * 0.8,
                width: line.width,
                runs: [{ text: line.str, fontKey: line.fontName, fontSize: line.fontSize, color: assignedColor }],
              },
            ],
            bbox: lineBbox,
            rotation: 0,
            origin: "native",
            zIndex: textZCounter++,
            editable: true,
            limitations: [],
            fontKey: line.fontName,
            fontFamily: cleanFamily,
            fontSize: Math.round(line.fontSize),
            fontWeight: isBold ? "bold" : "normal",
            fontStyle: isItalic ? "italic" : "normal",
            color: assignedColor,
            alignment: "left",
            lineHeight: line.fontSize * 1.2,
            charSpacing: 0,
            wordSpacing: 0,
            layout: "positioned",
            confidence: 1.0,
            renderMode: 0,
            role,
            source: { opIndices: [] },
          });
        }
      } catch (err) {
        console.warn(`PDF.js textContent fallback warning on page ${pageIdx + 1}:`, err);
      }
    } else if (rawTextElements.length > 0 && jsPage) {
      // Calibrate native text widths & baselines against PDF.js actual glyph metrics while preserving opIndices
      try {
        if (!jsPage) throw new Error("PDF.js page unavailable");
        const textContent = await jsPage.getTextContent();
        const jsItems = (textContent.items as any[])
          .filter((it) => it && typeof it.str === "string" && it.str.trim())
          .map((it) => {
            const [a, b, c, d, tx, ty] = it.transform || [1, 0, 0, 1, 0, 0];
            const pt = pdfPointToPage(tx, ty, activeBox);
            const fs = Math.hypot(c, d) || Math.hypot(a, b) || 12;
            const w = it.width > 0 ? (it.width as number) : Math.max(sanitizeText(it.str).trim().length * fs * 0.52, 6);
            return {
              str: sanitizeText(it.str).trim(),
              x: pt.x,
              y: pt.y,
              width: w,
              fontSize: fs,
              fontName: it.fontName || "F1",
            };
          });

        const matchedJsIndices = new Set<number>();
        for (const el of rawTextElements) {
          const elTrim = el.text.trim();
          const baseY = el.lines?.[0]?.baseline ?? el.bbox.y + el.fontSize * 0.85;
          const matchIdx = jsItems.findIndex(
            (ji, idx) =>
              !matchedJsIndices.has(idx) &&
              ji.str === elTrim &&
              Math.abs(ji.x - el.bbox.x) <= Math.max(4, el.fontSize * 0.6) &&
              Math.abs(ji.y - baseY) <= Math.max(4, el.fontSize * 0.6)
          );
          if (matchIdx >= 0) {
            matchedJsIndices.add(matchIdx);
            const match = jsItems[matchIdx];
            if (match.width > 0) {
              el.bbox = roundRect({ ...el.bbox, width: match.width });
              if (el.lines?.[0]) {
                el.lines[0].width = match.width;
              }
            }
          }
        }

        // On mixed pages containing Form XObjects (Canva, Figma, Illustrator, merged PDFs),
        // merge any PDF.js text items extracted from inside Form XObjects not already in the direct stream.
        if (pageFormXObjects > 0) {
          let nextZ = Math.max(...pageElements.map((e) => e.zIndex || 0), 30) + 1;
          for (let idx = 0; idx < jsItems.length; idx++) {
            if (matchedJsIndices.has(idx)) continue;
            const ji = jsItems[idx];
            const topY = ji.y - ji.fontSize * 0.85;
            const overlapsExisting = rawTextElements.some(
              (el) =>
                Math.abs(el.bbox.x - ji.x) < Math.max(6, ji.fontSize) &&
                Math.abs(el.bbox.y - topY) < Math.max(6, ji.fontSize)
            );
            if (overlapsExisting) continue;

            const style = ji.fontName ? textContent.styles[ji.fontName] : null;
            const rawFamily = style?.fontFamily || "Helvetica";
            const cleanFamily = rawFamily.replace(/^[A-Z]{6}\+/, "").split(",")[0].trim() || "Helvetica";
            const fxBbox = roundRect({ x: ji.x, y: topY, width: ji.width, height: ji.fontSize * 1.2 });
            const fxShapes = pageElements.filter((e): e is PDFShapeElement => e.kind === "shape");
            const fxColor = inferFallbackTextColor(fxBbox, fxShapes);
            pageElements.push({
              id: `txt_${pageIdx + 1}_fx_${pageElements.length + 1}`,
              pageId,
              kind: "text",
              text: ji.str,
              lines: [
                {
                  text: ji.str,
                  x: ji.x,
                  baseline: ji.y,
                  width: ji.width,
                  runs: [{ text: ji.str, fontKey: ji.fontName, fontSize: ji.fontSize, color: fxColor }],
                },
              ],
              bbox: fxBbox,
              rotation: 0,
              origin: "native",
              zIndex: nextZ++,
              editable: true,
              limitations: ["Extracted from Form XObject: edits use backdrop-matched overlay reconstruction"],
              fontKey: ji.fontName,
              fontFamily: cleanFamily,
              fontSize: Math.round(ji.fontSize * 10) / 10,
              fontWeight: /bold/i.test(ji.fontName || rawFamily) ? "bold" : "normal",
              fontStyle: /italic|oblique/i.test(ji.fontName || rawFamily) ? "italic" : "normal",
              color: fxColor,
              alignment: "left",
              lineHeight: ji.fontSize * 1.2,
              charSpacing: 0,
              wordSpacing: 0,
              layout: "positioned",
              confidence: 1.0,
              renderMode: 0,
              role: ji.fontSize >= 15 ? "heading" : "body",
              source: { opIndices: [] },
            });
          }
        }
      } catch {
        // Non-fatal: keep content-stream estimated width
      }
    }

    // 2.5 Document Layout Analysis & Table Recognition (Phase 4)
    const tables: PDFTableModel[] = [];
    const textEls = pageElements.filter((e) => e.kind === "text") as PDFTextElement[];
    const shapeEls = pageElements.filter((e) => e.kind === "shape") as PDFShapeElement[];

    // 1. Detect grid patterns from shapes and borders
    const borderShapes = shapeEls.filter((s) => s.role === "table-border" || s.role === "panel");
    if (borderShapes.length >= 4) {
      const minX = Math.min(...borderShapes.map((s) => s.bbox.x));
      const minY = Math.min(...borderShapes.map((s) => s.bbox.y));
      const maxX = Math.max(...borderShapes.map((s) => s.bbox.x + s.bbox.width));
      const maxY = Math.max(...borderShapes.map((s) => s.bbox.y + s.bbox.height));

      const tableBbox = roundRect({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
      const cellTextIds = textEls
        .filter(
          (t) =>
            t.bbox.x >= tableBbox.x - 2 &&
            t.bbox.x + t.bbox.width <= tableBbox.x + tableBbox.width + 2 &&
            t.bbox.y >= tableBbox.y - 2 &&
            t.bbox.y + t.bbox.height <= tableBbox.y + tableBbox.height + 2
        )
        .map((t) => {
          t.role = "table-cell";
          return t.id;
        });

      if (cellTextIds.length >= 4) {
        const rows = [minY, minY + (maxY - minY) / 2, maxY];
        const cols = [minX, minX + (maxX - minX) / 2, maxX];
        tables.push({
          id: `tbl_${pageIdx + 1}_1`,
          bbox: tableBbox,
          rows,
          columns: cols,
          rowCount: rows.length,
          colCount: cols.length,
          cellShapeIds: borderShapes.map((s) => s.id),
          cellTextIds,
          headerShapeIds: [],
          confidence: 0.9,
        });
      }
    }

    // 2. Tabular text alignment heuristic (borderless or partial border tables)
    if (tables.length === 0 && textEls.length >= 4) {
      // Group text elements into horizontal rows (within 8pt y tolerance)
      const sortedByY = [...textEls].sort((a, b) => a.bbox.y - b.bbox.y);
      const rowGroups: PDFTextElement[][] = [];
      for (const t of sortedByY) {
        const lastGroup = rowGroups[rowGroups.length - 1];
        if (lastGroup && Math.abs(lastGroup[0].bbox.y - t.bbox.y) <= 8) {
          lastGroup.push(t);
        } else {
          rowGroups.push([t]);
        }
      }

      // Filter rows that have multiple columns (>= 2 cells across)
      const multiColRows = rowGroups.filter((g) => g.length >= 2);
      if (multiColRows.length >= 2) {
        const candidateCells = multiColRows.flat();
        const minX = Math.min(...candidateCells.map((c) => c.bbox.x));
        const minY = Math.min(...candidateCells.map((c) => c.bbox.y));
        const maxX = Math.max(...candidateCells.map((c) => c.bbox.x + c.bbox.width));
        const maxY = Math.max(...candidateCells.map((c) => c.bbox.y + c.bbox.height));

        const tableBbox = roundRect({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
        const cellTextIds = candidateCells.map((t) => {
          t.role = "table-cell";
          return t.id;
        });

        const rawCols = Array.from(new Set(candidateCells.map((c) => Math.round(c.bbox.x)))).sort((a, b) => a - b);
        const rowYs = multiColRows.map((r) => Math.round(r[0].bbox.y));

        tables.push({
          id: `tbl_${pageIdx + 1}_${tables.length + 1}`,
          bbox: tableBbox,
          rows: rowYs,
          columns: rawCols,
          rowCount: rowYs.length,
          colCount: rawCols.length,
          cellShapeIds: [],
          cellTextIds,
          headerShapeIds: [],
          confidence: 0.85,
        });
      }
    }

    // Scanned page detection
    const imageTotalArea = pageElements
      .filter((e) => e.kind === "image")
      .reduce((sum, e) => sum + e.bbox.width * e.bbox.height, 0);
    const pageArea = pageWidth * pageHeight;
    const textLength = pageElements
      .filter((e) => e.kind === "text")
      .reduce((sum, e) => sum + (e as PDFTextElement).text.length, 0);

    const isScanned = imageTotalArea >= pageArea * 0.7 && textLength < 25;

    // Page background
    const bgShape = pageElements.find(
      (e) => e.kind === "shape" && e.bbox.width >= pageWidth * 0.95 && e.bbox.height >= pageHeight * 0.95
    ) as PDFShapeElement | undefined;

    pages.push({
      id: pageId,
      sourceIndex: pageIdx,
      width: pageWidth,
      height: pageHeight,
      rotation,
      elements: pageElements,
      tables,
      hasNativeText: textLength > 0,
      isScanned,
      ocrStatus: isScanned ? "available" : "not-needed",
      background: bgShape ? bgShape.fill : null,
      warnings: [],
    });
  }

  // Pass 3: Extract Interactive AcroForm Fields & Digital Signatures
  let hasAcroForm = false;
  let hasDigitalSignature = false;
  const globalWarnings: string[] = [];
  if (isEncryptedPdf || passwordProtected) {
    globalWarnings.push(
      passwordProtected
        ? "This PDF requires a password to open. Please unlock/decrypt the file before editing."
        : "This PDF has encryption/permission flags enabled. Some protected streams may require OCR or unlocking."
    );
  }

  try {
    const rawStr = Buffer.from(pdfBytes.subarray(0, Math.min(pdfBytes.length, 65536))).toString("latin1");
    if (rawStr.includes("/ByteRange") && rawStr.includes("/Type /Sig")) {
      hasDigitalSignature = true;
      globalWarnings.push(
        "This PDF contains a cryptographic digital signature. Structural modifications will invalidate the original cryptographic seal; save as a new revision to preserve the signed original."
      );
    }

    const form = pdfDoc.getForm();
    const fields = form.getFields();
    if (fields.length > 0) {
      hasAcroForm = true;
      const libPages = pdfDoc.getPages();

      fields.forEach((field, fIdx) => {
        try {
          const fieldName = field.getName() || `field_${fIdx + 1}`;
          const constructorName = field.constructor?.name || "";
          const widgets = (field as any).acroField?.getWidgets?.() || [];

          let fieldType: PDFFormFieldType = "text";
          let value: string | boolean = "";
          let options: string[] | undefined;

          if (constructorName.includes("CheckBox") || typeof (field as any).isChecked === "function") {
            fieldType = "checkbox";
            value = Boolean((field as any).isChecked?.());
          } else if (constructorName.includes("Dropdown") || typeof (field as any).getOptions === "function") {
            fieldType = "dropdown";
            options = (field as any).getOptions?.() || [];
            const selected = (field as any).getSelected?.();
            value = Array.isArray(selected) ? selected[0] || "" : String(selected || "");
          } else if (constructorName.includes("RadioGroup")) {
            fieldType = "radio";
            options = (field as any).getOptions?.() || [];
            value = String((field as any).getSelected?.() || "");
          } else if (constructorName.includes("Signature") || /sig/i.test(fieldName)) {
            fieldType = "signature";
            hasDigitalSignature = true;
          } else {
            const isMultiline = Boolean((field as any).isMultiline?.());
            fieldType = isMultiline ? "multiline" : "text";
            value = String((field as any).getText?.() || "");
          }

          const widget = widgets[0];
          const rect = widget?.getRectangle?.() || { x: 72, y: 72, width: 160, height: 22 };
          const pageRef = widget?.P?.();
          let targetPageIdx = 0;
          if (pageRef) {
            const matchedIdx = libPages.findIndex((p) => p.ref === pageRef);
            if (matchedIdx >= 0) targetPageIdx = matchedIdx;
          }

          const targetPage = pages[targetPageIdx] || pages[0];
          if (targetPage) {
            const topY = targetPage.height - rect.y - rect.height;
            const formEl: PDFFormFieldElement = {
              id: `fld_${targetPageIdx + 1}_${fIdx + 1}`,
              pageId: targetPage.id,
              kind: "formField",
              fieldType,
              fieldName,
              label: fieldName.replace(/[_-]+/g, " "),
              value,
              defaultValue: value,
              options,
              required: Boolean((field as any).isRequired?.()),
              readOnly: Boolean((field as any).isReadOnly?.()),
              fontSize: 10,
              textColor: { r: 15, g: 23, b: 42 },
              backgroundColor: { r: 248, g: 250, b: 252 },
              borderColor: { r: 148, g: 163, b: 184 },
              bbox: roundRect({
                x: Math.max(0, rect.x),
                y: Math.max(0, topY),
                width: Math.max(14, rect.width),
                height: Math.max(14, rect.height),
              }),
              rotation: 0,
              origin: "native",
              zIndex: 90 + fIdx,
              editable: true,
              limitations: [],
            };
            targetPage.elements.push(formEl);
          }
        } catch {
          // Continue if an exotic widget cannot be parsed
        }
      });
    }
  } catch {
    // Document does not have an AcroForm dictionary
  }

  // Pass 4: Extract Metadata
  const metadata = {
    title: pdfDoc.getTitle() || undefined,
    author: pdfDoc.getAuthor() || undefined,
    subject: pdfDoc.getSubject() || undefined,
    creator: pdfDoc.getCreator() || undefined,
    producer: pdfDoc.getProducer() || undefined,
    creationDate: pdfDoc.getCreationDate()?.toISOString(),
    modificationDate: pdfDoc.getModificationDate()?.toISOString(),
  };

  return {
    id: docId,
    analysisVersion: 1,
    pages,
    fonts,
    metadata,
    assets: {},
    report: {
      unidentified: [],
      warnings: globalWarnings,
      formXObjects: totalFormXObjects,
      annotations: 0,
      hasAcroForm,
      hasDigitalSignature,
      encrypted: isEncryptedPdf || passwordProtected,
    },
  };
}
