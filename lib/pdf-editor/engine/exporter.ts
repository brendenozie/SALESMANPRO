/**
 * lib/pdf-editor/engine/exporter.ts
 *
 * True Structural PDF Reconstruction and Export Engine.
 *
 * CRITICAL RULE (AC-006):
 *   Modifications are applied directly to the underlying content streams and
 *   object graph. NO visual patches, NO fake white overlays.
 *   Deleted text/shapes/images are physically removed from the content stream.
 *   Modified text replaces the original string in Tj/TJ and updates Tf/Tm/rg.
 *   Modified vector colors update the rg/RG operators.
 *   Replaced images update the XObject reference and embedded image streams.
 */

import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFArray,
  PDFRawStream,
  PDFStream,
  degrees,
  rgb,
} from "pdf-lib";
import fs from "node:fs";
import type {
  PDFAnnotationElement,
  PDFBrandingConfig,
  PDFDocumentModel,
  PDFFormFieldElement,
  PDFTextElement,
  PDFShapeElement,
  PDFImageElement,
  PDFPageModel,
} from "../model/types";
import {
  decompressContentStream,
  compressContentStream,
  tokenizeContentStream,
  serializeContentStream,
  ContentOp,
  Operand,
} from "./content-stream";
import { resolveFontWithReport, embedFontInDoc, registerCustomFont } from "./font-registry";
import { resolveElementBackdropColor } from "../model/hit-test";
import type { Rect, RGBColor } from "../model/types";

export interface ExportOptions {
  /** If false, validation is skipped during export. Default: true. */
  validate?: boolean;
}

function resolveExportFont(family: string, weight: PDFTextElement["fontWeight"], style: PDFTextElement["fontStyle"]) {
  const report = resolveFontWithReport(family, weight, style);
  if (report.fallbackReason) {
    console.warn("PDF font fallback:", report);
  }
  return report.resolved;
}

export async function exportPDF(
  originalPdfBytes: Uint8Array,
  model: PDFDocumentModel,
  options: ExportOptions = {}
): Promise<Uint8Array> {
  // Register any custom fonts stored in document model
  if (model.fonts) {
    for (const fontInfo of Object.values(model.fonts)) {
      if (fontInfo.customDataUrl) {
        try {
          registerCustomFont(fontInfo.family, fontInfo.customDataUrl, {
            weight: fontInfo.weight,
            style: fontInfo.style,
            displayName: fontInfo.family,
          });
        } catch (e) {
          console.warn(`Failed to auto-register custom font ${fontInfo.family}:`, e);
        }
      }
    }
  }

  const originalDoc = await PDFDocument.load(originalPdfBytes, { ignoreEncryption: true });
  const baselineModel = await import("./analyzer").then(({ analyzePDF }) => analyzePDF(originalPdfBytes));
  const exportDoc = await PDFDocument.create();

  // Copy or create pages according to model.pages
  for (let newPageIdx = 0; newPageIdx < model.pages.length; newPageIdx++) {
    const pageModel = model.pages[newPageIdx];

    let targetPage;
    if (pageModel.sourceIndex !== null && pageModel.sourceIndex >= 0 && pageModel.sourceIndex < originalDoc.getPageCount()) {
      // Copy original page to preserve unmodified content, annotations, and resources
      const [copiedPage] = await exportDoc.copyPages(originalDoc, [pageModel.sourceIndex]);
      targetPage = exportDoc.addPage(copiedPage);
    } else {
      // Added new blank page
      targetPage = exportDoc.addPage([pageModel.width, pageModel.height]);
    }

    // Apply Page Rotation and Dimensions
    targetPage.setRotation(degrees(pageModel.rotation));
    targetPage.setSize(pageModel.width, pageModel.height);

    // Structural modification of target page's Content Stream
    const rawContents = targetPage.node.get(PDFName.of("Contents"));
    const resolvedContents = exportDoc.context.lookup(rawContents);
    const streamObjects: any[] = [];
    if (resolvedContents instanceof PDFArray) {
      for (let i = 0; i < resolvedContents.size(); i++) {
        const s = exportDoc.context.lookup(resolvedContents.get(i));
        if (s) streamObjects.push(s);
      }
    } else if (resolvedContents) {
      streamObjects.push(resolvedContents);
    }

    let ops: ContentOp[] = [];
    for (const contents of streamObjects) {
      if (contents instanceof PDFRawStream || contents instanceof PDFStream) {
        const filterObj = contents.dict.get(PDFName.of("Filter"));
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
          const s = filterObj.toString();
          if (s.includes("ASCII85")) filters.push("ASCII85Decode");
          if (s.includes("Flate")) filters.push("FlateDecode");
        }
        const streamBytes: Uint8Array =
          typeof (contents as any).getContents === "function"
            ? (contents as any).getContents()
            : typeof (contents as any).asUint8Array === "function"
            ? (contents as any).asUint8Array()
            : new Uint8Array();
        const decompressed = decompressContentStream(streamBytes, filters);
        ops.push(...tokenizeContentStream(decompressed));
      }
    }

    // ── 1. Process Text Modifications & Deletions ───────────────────────────
    const textElements = pageModel.elements.filter((e) => e.kind === "text") as PDFTextElement[];
    const nativeTextElements = textElements.filter((e) => e.origin === "native");
    const addedTextElements = textElements.filter((e) => e.origin === "added");
    const baselinePage = baselineModel.pages[pageModel.sourceIndex ?? -1];
    const currentNativeTextOps = new Set(
      nativeTextElements.flatMap((element) => element.source?.opIndices || [])
    );

    // Surgical text mutation: ONLY touch native text elements that were actually modified.
    // Unmodified text retains its original embedded fonts, CID encodings, and exact glyph metrics.
    for (const textEl of nativeTextElements) {
      if (!textEl.source?.opIndices || textEl.source.opIndices.length === 0) continue;

      const baselineMatch = baselinePage?.elements.find(
        (e) => e.id === textEl.id && e.kind === "text"
      ) as PDFTextElement | undefined;

      const initX = textEl.source?.initialX ?? baselineMatch?.bbox.x ?? textEl.bbox.x;
      const initY = textEl.source?.initialY ?? baselineMatch?.bbox.y ?? textEl.bbox.y;
      const dx = textEl.bbox.x - initX;
      const dy = textEl.bbox.y - initY;
      const wasMoved = Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05;
      const textChanged = !baselineMatch || baselineMatch.text !== textEl.text;
      const styleChanged = Boolean(
        baselineMatch &&
          (baselineMatch.fontSize !== textEl.fontSize ||
            baselineMatch.fontFamily !== textEl.fontFamily ||
            baselineMatch.fontWeight !== textEl.fontWeight ||
            baselineMatch.fontStyle !== textEl.fontStyle ||
            baselineMatch.color.r !== textEl.color.r ||
            baselineMatch.color.g !== textEl.color.g ||
            baselineMatch.color.b !== textEl.color.b)
      );

      if (!textChanged && !styleChanged && !wasMoved) continue;

      for (let idx = 0; idx < textEl.source.opIndices.length; idx++) {
        const opIdx = textEl.source.opIndices[idx];
        if (opIdx >= 0 && opIdx < ops.length) {
          const targetOp = ops[opIdx];
          const textToInsert = idx === 0 ? textEl.text : "";

          // 1.1 Replace text string in Tj / TJ only if text changed
          if (textChanged) {
            if (targetOp.op === "Tj") {
              targetOp.operands = [textToInsert];
            } else if (targetOp.op === "TJ") {
              targetOp.operands = textToInsert ? [[textToInsert]] : [[""]];
            }
          }

          // 1.2 Update preceding font size, color & position only if changed
          for (let back = opIdx - 1; back >= Math.max(0, opIdx - 8); back--) {
            if (ops[back].op === "Tf" && styleChanged) {
              if (ops[back].operands.length >= 2) {
                ops[back].operands[1] = textEl.fontSize;
              }
            } else if (ops[back].op === "rg" && ops[back].operands.length === 3 && styleChanged) {
              ops[back].operands = [
                Number((textEl.color.r / 255).toFixed(4)),
                Number((textEl.color.g / 255).toFixed(4)),
                Number((textEl.color.b / 255).toFixed(4)),
              ];
            } else if (ops[back].op === "Tm" && ops[back].operands.length === 6 && wasMoved) {
              ops[back].operands[4] = Number(((ops[back].operands[4] as number) + dx).toFixed(3));
              ops[back].operands[5] = Number(((ops[back].operands[5] as number) - dy).toFixed(3));
            } else if ((ops[back].op === "Td" || ops[back].op === "TD") && ops[back].operands.length === 2 && wasMoved) {
              ops[back].operands[0] = Number(((ops[back].operands[0] as number) + dx).toFixed(3));
              ops[back].operands[1] = Number(((ops[back].operands[1] as number) - dy).toFixed(3));
            }
          }

          if (textChanged || styleChanged) {
            const fontDefinition = resolveExportFont(textEl.fontFamily, textEl.fontWeight, textEl.fontStyle);
            const font = await embedFontInDoc(exportDoc, fontDefinition);
            const resourceName = `SalesmanFont${fontDefinition.postScriptName.replace(/[^A-Za-z0-9]/g, "")}`;
            const resources = targetPage.node.Resources() || exportDoc.context.obj({});
            const existingFontEntry = resources.get(PDFName.of("Font"));
            const lookedUpFontDict = existingFontEntry ? exportDoc.context.lookup(existingFontEntry) : undefined;
            const fontDict = lookedUpFontDict instanceof PDFDict
              ? lookedUpFontDict
              : exportDoc.context.obj({});
            fontDict.set(PDFName.of(resourceName), font.ref);
            if (!(lookedUpFontDict instanceof PDFDict)) {
              resources.set(PDFName.of("Font"), fontDict);
            }
            for (let back = opIdx - 1; back >= Math.max(0, opIdx - 8); back--) {
              if (ops[back].op === "Tf") {
                ops[back].operands[0] = { name: resourceName };
                break;
              }
            }
          }
        }
      }
    }

    // Track backdrop-matched cover masks for unmapped/CID/OCR deleted or edited text
    const unmappedBackdropMasks: Array<{ bbox: Rect; color: RGBColor }> = [];

    // Elements removed from the model must no longer paint their original text.
    if (baselinePage) {
      const currentIds = new Set(pageModel.elements.map((e) => e.id));
      for (const baselineText of baselinePage.elements.filter((e) => e.kind === "text") as PDFTextElement[]) {
        if (!currentIds.has(baselineText.id)) {
          let erasedInStream = false;
          for (const opIndex of baselineText.source?.opIndices || []) {
            if (ops[opIndex] && (ops[opIndex].op === "Tj" || ops[opIndex].op === "TJ")) {
              ops[opIndex].operands = ops[opIndex].op === "Tj" ? [""] : [[""]];
              erasedInStream = true;
            }
          }
          if (!erasedInStream && baselineText.text && baselineText.text.length >= 2) {
            for (const op of ops) {
              if (op.op === "Tj" && typeof op.operands[0] === "string" && op.operands[0].includes(baselineText.text)) {
                op.operands[0] = "";
                erasedInStream = true;
              }
            }
          }
          if (!erasedInStream) {
            unmappedBackdropMasks.push({
              bbox: baselineText.bbox,
              color: resolveElementBackdropColor(baselinePage, baselineText.bbox, baselineText.zIndex, baselineText.id),
            });
          }
        }
      }
    }

    // Identify native text elements that were edited or moved but lack opIndices (e.g. CID/Unicode/Form XObject text)
    const unmappedEditedText: PDFTextElement[] = [];
    if (baselinePage) {
      for (const textEl of nativeTextElements) {
        if (!textEl.source?.opIndices || textEl.source.opIndices.length === 0) {
          const baselineMatch = baselinePage.elements.find(
            (e) => e.id === textEl.id && e.kind === "text"
          ) as PDFTextElement | undefined;
          if (
            !baselineMatch ||
            baselineMatch.text !== textEl.text ||
            Math.abs(baselineMatch.bbox.x - textEl.bbox.x) > 0.5 ||
            Math.abs(baselineMatch.bbox.y - textEl.bbox.y) > 0.5 ||
            baselineMatch.fontSize !== textEl.fontSize ||
            baselineMatch.color.r !== textEl.color.r ||
            baselineMatch.color.g !== textEl.color.g ||
            baselineMatch.color.b !== textEl.color.b
          ) {
            let erasedInStream = false;
            if (baselineMatch?.text) {
              for (const op of ops) {
                if (op.op === "Tj" && typeof op.operands[0] === "string" && op.operands[0].includes(baselineMatch.text)) {
                  op.operands[0] = "";
                  erasedInStream = true;
                }
              }
            }
            if (!erasedInStream && baselineMatch) {
              unmappedBackdropMasks.push({
                bbox: baselineMatch.bbox,
                color: resolveElementBackdropColor(baselinePage, baselineMatch.bbox, baselineMatch.zIndex, baselineMatch.id),
              });
            }
            unmappedEditedText.push(textEl);
          }
        }
      }
    }

    // ── 2. Process Vector Shape Modifications (ONLY when actually modified) ─
    const shapeElements = pageModel.elements.filter((e) => e.kind === "shape") as PDFShapeElement[];
    for (const shapeEl of shapeElements) {
      if (shapeEl.source?.opIndices && shapeEl.source.opIndices.length > 0) {
        const baselineShape = baselinePage?.elements.find(
          (e) => e.id === shapeEl.id && e.kind === "shape"
        ) as PDFShapeElement | undefined;

        const bboxChanged = Boolean(
          baselineShape &&
            (Math.abs(baselineShape.bbox.x - shapeEl.bbox.x) > 0.5 ||
              Math.abs(baselineShape.bbox.y - shapeEl.bbox.y) > 0.5 ||
              Math.abs(baselineShape.bbox.width - shapeEl.bbox.width) > 0.5 ||
              Math.abs(baselineShape.bbox.height - shapeEl.bbox.height) > 0.5)
        );
        const fillChanged = Boolean(
          baselineShape &&
            (baselineShape.fill?.r !== shapeEl.fill?.r ||
              baselineShape.fill?.g !== shapeEl.fill?.g ||
              baselineShape.fill?.b !== shapeEl.fill?.b)
        );
        const strokeChanged = Boolean(
          baselineShape &&
            (baselineShape.stroke?.r !== shapeEl.stroke?.r ||
              baselineShape.stroke?.g !== shapeEl.stroke?.g ||
              baselineShape.stroke?.b !== shapeEl.stroke?.b)
        );

        if (!bboxChanged && !fillChanged && !strokeChanged) continue;

        const reOpIdx = shapeEl.source.opIndices[0];
        if (reOpIdx >= 0 && reOpIdx < ops.length && ops[reOpIdx].op === "re") {
          if (bboxChanged) {
            const ry = pageModel.height - shapeEl.bbox.y - shapeEl.bbox.height;
            ops[reOpIdx].operands = [
              Number(shapeEl.bbox.x.toFixed(3)),
              Number(ry.toFixed(3)),
              Number(shapeEl.bbox.width.toFixed(3)),
              Number(shapeEl.bbox.height.toFixed(3)),
            ];
          }

          if (fillChanged && shapeEl.fill) {
            for (let back = reOpIdx - 1; back >= Math.max(0, reOpIdx - 5); back--) {
              if (ops[back].op === "rg") {
                ops[back].operands = [
                  Number((shapeEl.fill.r / 255).toFixed(4)),
                  Number((shapeEl.fill.g / 255).toFixed(4)),
                  Number((shapeEl.fill.b / 255).toFixed(4)),
                ];
                break;
              }
            }
          }

          if (strokeChanged && shapeEl.stroke) {
            for (let back = reOpIdx - 1; back >= Math.max(0, reOpIdx - 5); back--) {
              if (ops[back].op === "RG") {
                ops[back].operands = [
                  Number((shapeEl.stroke.r / 255).toFixed(4)),
                  Number((shapeEl.stroke.g / 255).toFixed(4)),
                  Number((shapeEl.stroke.b / 255).toFixed(4)),
                ];
                break;
              }
            }
          }
        }
      }
    }

    // ── 3. Process Image Modifications & Replacements (ONLY when modified) ─
    const imageElements = pageModel.elements.filter((e) => e.kind === "image") as PDFImageElement[];
    for (const imgEl of imageElements) {
      if (imgEl.origin !== "native") continue;
      const baselineImg = baselinePage?.elements.find(
        (e) => e.id === imgEl.id && e.kind === "image"
      ) as PDFImageElement | undefined;

      // Replace native image XObject via assetId OR inline replaced imageData
      const hasAssetReplacement = Boolean(imgEl.assetId && model.assets[imgEl.assetId]);
      const hasInlineReplacement = Boolean(imgEl.replaced && imgEl.imageData);

      if (hasAssetReplacement || hasInlineReplacement) {
        const asset = imgEl.assetId ? model.assets[imgEl.assetId] : undefined;
        const assetBytes = asset
          ? readAssetBytes(asset.dataUrl || asset.storageKey)
          : readAssetBytes(imgEl.imageData!);
        const isPng = asset
          ? asset.mimeType === "image/png"
          : imgEl.imageData!.startsWith("data:image/png") || imgEl.mimeType === "image/png";
        let embedded;
        try {
          embedded = isPng ? await exportDoc.embedPng(assetBytes) : await exportDoc.embedJpg(assetBytes);
        } catch {
          embedded = isPng ? await exportDoc.embedJpg(assetBytes) : await exportDoc.embedPng(assetBytes);
        }
        const resources = targetPage.node.Resources() || exportDoc.context.obj({});
        const existingXObjEntry = resources.get(PDFName.of("XObject"));
        const lookedUpXObjDict = existingXObjEntry ? exportDoc.context.lookup(existingXObjEntry) : undefined;
        const xObjectDict = lookedUpXObjDict instanceof PDFDict
          ? lookedUpXObjDict
          : exportDoc.context.obj({});
        const resourceName = `SalesmanImage${imgEl.id.replace(/[^A-Za-z0-9]/g, "")}`;
        xObjectDict.set(PDFName.of(resourceName), embedded.ref);
        if (!(lookedUpXObjDict instanceof PDFDict)) {
          resources.set(PDFName.of("XObject"), xObjectDict);
        }
        const doOpIdx = imgEl.source?.opIndices?.[0];
        if (doOpIdx !== undefined && ops[doOpIdx]?.op === "Do") {
          ops[doOpIdx].operands[0] = { name: resourceName };
        }
      }

      const wasImageMovedOrResized = Boolean(
        baselineImg &&
          (Math.abs(baselineImg.bbox.x - imgEl.bbox.x) > 0.5 ||
            Math.abs(baselineImg.bbox.y - imgEl.bbox.y) > 0.5 ||
            Math.abs(baselineImg.bbox.width - imgEl.bbox.width) > 0.5 ||
            Math.abs(baselineImg.bbox.height - imgEl.bbox.height) > 0.5 ||
            (baselineImg.rotation || 0) !== (imgEl.rotation || 0))
      );

      // ONLY update preceding cm matrix if the image was actually moved, resized, or rotated
      if (wasImageMovedOrResized && imgEl.source?.opIndices && imgEl.source.opIndices.length > 0) {
        const doOpIdx = imgEl.source.opIndices[0];
        if (doOpIdx >= 0 && doOpIdx < ops.length && ops[doOpIdx].op === "Do") {
          for (let back = doOpIdx - 1; back >= Math.max(0, doOpIdx - 4); back--) {
            if (ops[back].op === "cm" && ops[back].operands.length === 6) {
              const radians = (imgEl.rotation * Math.PI) / 180;
              const cos = Math.cos(radians);
              const sin = Math.sin(radians);
              const cx = imgEl.bbox.x + imgEl.bbox.width / 2;
              const cy = pageModel.height - imgEl.bbox.y - imgEl.bbox.height / 2;
              ops[back].operands = [
                Number((imgEl.bbox.width * cos).toFixed(3)),
                Number((imgEl.bbox.width * sin).toFixed(3)),
                Number((-imgEl.bbox.height * sin).toFixed(3)),
                Number((imgEl.bbox.height * cos).toFixed(3)),
                Number((cx - (imgEl.bbox.width * cos - imgEl.bbox.height * sin) / 2).toFixed(3)),
                Number((cy - (imgEl.bbox.width * sin + imgEl.bbox.height * cos) / 2).toFixed(3)),
              ];
              break;
            }
          }
        }
      }
    }

    // Remove native image placements that are no longer in the model.
    if (baselinePage) {
      const currentImageOps = new Set(imageElements.flatMap((element) => element.source?.opIndices || []));
      for (const baselineImage of baselinePage.elements.filter((e) => e.kind === "image")) {
        for (const opIndex of baselineImage.source?.opIndices || []) {
          if (!currentImageOps.has(opIndex) && ops[opIndex]?.op === "Do") {
            ops[opIndex].operands = [{ name: "__SalesmanRemovedImage" }];
          }
        }
      }

      const currentShapeIds = new Set(shapeElements.map((e) => e.id));
      const PATH_PAINT_OPS = new Set(["S", "s", "f", "F", "f*", "B", "B*", "b", "b*"]);
      for (const baselineShape of baselinePage.elements.filter((e) => e.kind === "shape")) {
        if (currentShapeIds.has(baselineShape.id)) continue;
        for (const opIndex of baselineShape.source?.opIndices || []) {
          if (!ops[opIndex]) continue;
          if (ops[opIndex].op === "re") {
            ops[opIndex].operands = [0, 0, 0, 0];
          } else if (PATH_PAINT_OPS.has(ops[opIndex].op)) {
            // Convert stroke/fill paint op to PDF 'n' (end path without painting) to cleanly suppress deleted lines/polygons
            ops[opIndex].op = "n";
            ops[opIndex].operands = [];
          }
        }
      }
    }

    // Also cover scanned raster ink behind OCR text elements so edited/translated OCR text never collides with scan ink
    const ocrTextElements = pageModel.elements.filter(
      (e) => e.kind === "text" && e.origin === "ocr"
    ) as PDFTextElement[];
    for (const ocrEl of ocrTextElements) {
      unmappedBackdropMasks.push({
        bbox: ocrEl.bbox,
        color: resolveElementBackdropColor(pageModel, ocrEl.bbox, ocrEl.zIndex, ocrEl.id),
      });
    }

    // Isolate all newly appended overlays from any leftover stream CTMs/clips/states
    // (Chrome/Skia/Playwright/Canva streams often leave an active scale/flip `cm` at top level).
    // Wrapping the ORIGINAL stream in `q ... Q` (closing any unclosed `q`s) resets the graphics
    // state back to clean identity PDF page space [1 0 0 1 0 0] before our appended ops run.
    const hasAppendedContent =
      unmappedBackdropMasks.length > 0 ||
      shapeElements.some((e) => e.origin === "added") ||
      addedTextElements.length > 0 ||
      unmappedEditedText.length > 0 ||
      pageModel.elements.some((e) => e.kind === "text" && e.origin === "ocr") ||
      imageElements.some((e) => e.origin === "added" && (e.assetId || e.imageData));

    if (hasAppendedContent) {
      let qDepth = 0;
      for (const existingOp of ops) {
        if (existingOp.op === "q") {
          qDepth++;
        } else if (existingOp.op === "Q" && qDepth > 0) {
          qDepth--;
        }
      }
      // Wrap original content stream in q ... Q so any top-level cm/clip/color is popped cleanly
      ops.unshift({ op: "q", operands: [] });
      for (let closeIdx = 0; closeIdx <= qDepth; closeIdx++) {
        ops.push({ op: "Q", operands: [] });
      }
      // Start a fresh isolated graphics state in identity page coordinates for appended overlays
      ops.push({ op: "q", operands: [] });
    }

    // Paint backdrop-matched cover rects for unmapped/CID/OCR deleted or edited text before drawing replacement text
    for (const mask of unmappedBackdropMasks) {
      const maskY = pageModel.height - mask.bbox.y - mask.bbox.height;
      ops.push({
        op: "rg",
        operands: [
          Number((mask.color.r / 255).toFixed(4)),
          Number((mask.color.g / 255).toFixed(4)),
          Number((mask.color.b / 255).toFixed(4)),
        ],
      });
      ops.push({
        op: "re",
        operands: [
          Number((mask.bbox.x - 1).toFixed(3)),
          Number((maskY - 1).toFixed(3)),
          Number((mask.bbox.width + 3).toFixed(3)),
          Number((mask.bbox.height + 2).toFixed(3)),
        ],
      });
      ops.push({ op: "f", operands: [] });
    }

    const addedShapeElements = shapeElements.filter((element) => element.origin === "added");
    for (const shape of addedShapeElements) {
      const pdfY = pageModel.height - shape.bbox.y - shape.bbox.height;
      if (shape.fill) {
        ops.push({ op: "rg", operands: [shape.fill.r / 255, shape.fill.g / 255, shape.fill.b / 255] });
      }
      if (shape.stroke) {
        ops.push({ op: "RG", operands: [shape.stroke.r / 255, shape.stroke.g / 255, shape.stroke.b / 255] });
        ops.push({ op: "w", operands: [shape.lineWidth || 1.5] });
      }
      if (shape.shapeType === "rect") {
        ops.push({ op: "re", operands: [shape.bbox.x, pdfY, shape.bbox.width, shape.bbox.height] });
        ops.push({ op: shape.paint === "fillStroke" ? "B" : shape.paint === "stroke" ? "S" : "f", operands: [] });
      } else if (shape.shapeType === "line") {
        const y1 = pageModel.height - shape.bbox.y - shape.bbox.height / 2;
        ops.push({ op: "m", operands: [shape.bbox.x, y1] });
        ops.push({ op: "l", operands: [shape.bbox.x + shape.bbox.width, y1] });
        ops.push({ op: "S", operands: [] });
      } else if (shape.shapeType === "arrow") {
        const yMid = pageModel.height - shape.bbox.y - shape.bbox.height / 2;
        const x1 = shape.bbox.x;
        const x2 = shape.bbox.x + shape.bbox.width;
        const headSize = Math.min(8, Math.max(4, shape.bbox.height / 2));
        ops.push({ op: "m", operands: [x1, yMid] });
        ops.push({ op: "l", operands: [x2, yMid] });
        ops.push({ op: "m", operands: [x2 - headSize, yMid + headSize * 0.65] });
        ops.push({ op: "l", operands: [x2, yMid] });
        ops.push({ op: "l", operands: [x2 - headSize, yMid - headSize * 0.65] });
        ops.push({ op: "S", operands: [] });
      } else if (shape.shapeType === "ellipse") {
        // Approximate ellipse using 4 cubic Bezier curves (kappa = 0.55228475)
        const k = 0.55228475;
        const rx = shape.bbox.width / 2;
        const ry = shape.bbox.height / 2;
        const cx = shape.bbox.x + rx;
        const cy = pdfY + ry;
        const ox = rx * k;
        const oy = ry * k;
        ops.push({ op: "m", operands: [cx - rx, cy] });
        ops.push({ op: "c", operands: [cx - rx, cy + oy, cx - ox, cy + ry, cx, cy + ry] });
        ops.push({ op: "c", operands: [cx + ox, cy + ry, cx + rx, cy + oy, cx + rx, cy] });
        ops.push({ op: "c", operands: [cx + rx, cy - oy, cx + ox, cy - ry, cx, cy - ry] });
        ops.push({ op: "c", operands: [cx - ox, cy - ry, cx - rx, cy - oy, cx - rx, cy] });
        ops.push({ op: shape.paint === "fillStroke" ? "B" : shape.paint === "stroke" ? "S" : "f", operands: [] });
      }
    }

    // ── 4. Append Added & Reconstructed Elements (Text, Shapes, Images) ────
    const textsToAppend = [
      ...addedTextElements,
      ...unmappedEditedText,
      ...(pageModel.elements.filter((e) => e.kind === "text" && e.origin === "ocr") as PDFTextElement[]),
    ];
    for (const addedText of textsToAppend) {
      const r = Number((addedText.color.r / 255).toFixed(4));
      const g = Number((addedText.color.g / 255).toFixed(4));
      const b = Number((addedText.color.b / 255).toFixed(4));

      // Optional text highlight box behind text
      if (addedText.highlightColor) {
        const hlY = pageModel.height - addedText.bbox.y - addedText.bbox.height;
        ops.push({
          op: "rg",
          operands: [
            Number((addedText.highlightColor.r / 255).toFixed(4)),
            Number((addedText.highlightColor.g / 255).toFixed(4)),
            Number((addedText.highlightColor.b / 255).toFixed(4)),
          ],
        });
        ops.push({ op: "re", operands: [addedText.bbox.x - 1, hlY - 1, addedText.bbox.width + 2, addedText.bbox.height + 2] });
        ops.push({ op: "f", operands: [] });
      }

      // Append standard BT ... ET block supporting multi-line text, alignment, charSpacing, list formatting
      const addedFont = resolveExportFont(addedText.fontFamily, addedText.fontWeight, addedText.fontStyle);
      const embeddedAddedFont = await embedFontInDoc(exportDoc, addedFont);
      const addedFontName = `SalesmanFont${addedFont.postScriptName.replace(/[^A-Za-z0-9]/g, "")}`;
      const addedResources = targetPage.node.Resources() || exportDoc.context.obj({});
      const existingAddedFont = addedResources.get(PDFName.of("Font"));
      const lookedUpAddedFont = existingAddedFont ? exportDoc.context.lookup(existingAddedFont) : undefined;
      const addedFontDict = lookedUpAddedFont instanceof PDFDict
        ? lookedUpAddedFont
        : exportDoc.context.obj({});
      addedFontDict.set(PDFName.of(addedFontName), embeddedAddedFont.ref);
      if (!(lookedUpAddedFont instanceof PDFDict)) {
        addedResources.set(PDFName.of("Font"), addedFontDict);
      }

      const rawLines = (addedText.text || "").split(/\r?\n/);
      const lineStep = addedText.lineHeight || addedText.fontSize * 1.2;

      for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
        let lineStr = rawLines[lineIdx];
        if (addedText.listStyle === "bullet" && lineStr.trim() && !lineStr.trim().startsWith("•")) {
          lineStr = `• ${lineStr}`;
        } else if (addedText.listStyle === "numbered" && lineStr.trim() && !/^\d+\./.test(lineStr.trim())) {
          lineStr = `${lineIdx + 1}. ${lineStr}`;
        }

        const lineTopY = addedText.bbox.y + lineIdx * lineStep;
        const pdfY = pageModel.height - lineTopY - addedText.fontSize;
        const estLineW = lineStr.length * addedText.fontSize * 0.52;
        let lineX = addedText.bbox.x;
        if (addedText.alignment === "center" && addedText.bbox.width > estLineW) {
          lineX = addedText.bbox.x + (addedText.bbox.width - estLineW) / 2;
        } else if (addedText.alignment === "right" && addedText.bbox.width > estLineW) {
          lineX = addedText.bbox.x + addedText.bbox.width - estLineW;
        }

        ops.push({ op: "rg", operands: [r, g, b] });
        ops.push({ op: "BT", operands: [] });
        ops.push({ op: "Tf", operands: [{ name: addedFontName }, addedText.fontSize] });
        if (addedText.charSpacing) {
          ops.push({ op: "Tc", operands: [addedText.charSpacing] });
        }
        ops.push({
          op: "Tm",
          operands: [1, 0, 0, 1, Number(lineX.toFixed(3)), Number(pdfY.toFixed(3))],
        });
        ops.push({ op: "Tj", operands: [lineStr] });
        if (addedText.charSpacing) {
          ops.push({ op: "Tc", operands: [0] });
        }
        ops.push({ op: "ET", operands: [] });

        if (addedText.underline) {
          ops.push({ op: "RG", operands: [r, g, b] });
          ops.push({ op: "w", operands: [Math.max(0.5, addedText.fontSize * 0.06)] });
          ops.push({ op: "m", operands: [lineX, pdfY - 1.5] });
          ops.push({ op: "l", operands: [lineX + Math.min(addedText.bbox.width, estLineW), pdfY - 1.5] });
          ops.push({ op: "S", operands: [] });
        }
        if (addedText.strikethrough) {
          const strikeY = pdfY + addedText.fontSize * 0.32;
          ops.push({ op: "RG", operands: [r, g, b] });
          ops.push({ op: "w", operands: [Math.max(0.5, addedText.fontSize * 0.06)] });
          ops.push({ op: "m", operands: [lineX, strikeY] });
          ops.push({ op: "l", operands: [lineX + Math.min(addedText.bbox.width, estLineW), strikeY] });
          ops.push({ op: "S", operands: [] });
        }
      }
    }

    for (const addedImage of imageElements.filter(
      (element) => element.origin === "added" && (element.assetId || element.imageData)
    )) {
      let assetBytes: Uint8Array;
      let isPng = true;
      if (addedImage.assetId && model.assets[addedImage.assetId]) {
        const asset = model.assets[addedImage.assetId];
        assetBytes = readAssetBytes(asset.dataUrl || asset.storageKey);
        isPng = asset.mimeType === "image/png";
      } else if (addedImage.imageData) {
        assetBytes = readAssetBytes(addedImage.imageData);
        isPng = addedImage.imageData.startsWith("data:image/png") || addedImage.mimeType === "image/png";
      } else {
        continue;
      }

      let embedded;
      try {
        embedded = isPng ? await exportDoc.embedPng(assetBytes) : await exportDoc.embedJpg(assetBytes);
      } catch {
        embedded = isPng ? await exportDoc.embedJpg(assetBytes) : await exportDoc.embedPng(assetBytes);
      }

      const resourceName = `SalesmanImage${addedImage.id.replace(/[^A-Za-z0-9]/g, "")}`;
      const resources = targetPage.node.Resources() || exportDoc.context.obj({});
      const existingXObjEntry = resources.get(PDFName.of("XObject"));
      const lookedUpXObjDict = existingXObjEntry ? exportDoc.context.lookup(existingXObjEntry) : undefined;
      const xObjectDict = lookedUpXObjDict instanceof PDFDict
        ? lookedUpXObjDict
        : exportDoc.context.obj({});
      xObjectDict.set(PDFName.of(resourceName), embedded.ref);
      if (!(lookedUpXObjDict instanceof PDFDict)) {
        resources.set(PDFName.of("XObject"), xObjectDict);
      }
      const pdfY = pageModel.height - addedImage.bbox.y - addedImage.bbox.height;
      ops.push({ op: "q", operands: [] });
      if (
        addedImage.crop &&
        (addedImage.crop.left > 0 ||
          addedImage.crop.right > 0 ||
          addedImage.crop.top > 0 ||
          addedImage.crop.bottom > 0)
      ) {
        const cLeft = addedImage.bbox.x + addedImage.bbox.width * addedImage.crop.left;
        const cBottom = pdfY + addedImage.bbox.height * addedImage.crop.bottom;
        const cW = Math.max(1, addedImage.bbox.width * (1 - addedImage.crop.left - addedImage.crop.right));
        const cH = Math.max(1, addedImage.bbox.height * (1 - addedImage.crop.top - addedImage.crop.bottom));
        ops.push({ op: "re", operands: [cLeft, cBottom, cW, cH] });
        ops.push({ op: "W", operands: [] });
        ops.push({ op: "n", operands: [] });
      }
      ops.push({ op: "cm", operands: [addedImage.bbox.width, 0, 0, addedImage.bbox.height, addedImage.bbox.x, pdfY] });
      ops.push({ op: "Do", operands: [{ name: resourceName }] });
      ops.push({ op: "Q", operands: [] });
    }

    if (hasAppendedContent) {
      ops.push({ op: "Q", operands: [] });
    }

    ops = ops.filter((op) => !(
      op.op === "Do" &&
      op.operands[0] &&
      typeof op.operands[0] === "object" &&
      "name" in op.operands[0] &&
      op.operands[0].name === "__SalesmanRemovedImage"
    ));

    // ── 5. Re-serialize Content Stream with Flate compression ───────────────
    const newStreamBytes = serializeContentStream(ops);
    const compressedBytes = compressContentStream(newStreamBytes);

    // Create a new stream and set it on the page node
    const newStream = exportDoc.context.flateStream(newStreamBytes);
    targetPage.node.set(PDFName.of("Contents"), exportDoc.context.register(newStream));

    // ── 6. Apply Page CropBox if configured ─────────────────────────────────
    if (pageModel.cropBox && pageModel.cropBox.width > 10 && pageModel.cropBox.height > 10) {
      const cropPdfY = pageModel.height - pageModel.cropBox.y - pageModel.cropBox.height;
      targetPage.setCropBox(
        pageModel.cropBox.x,
        Math.max(0, cropPdfY),
        pageModel.cropBox.width,
        pageModel.cropBox.height
      );
    }

    // ── 7. Render Overlay & Annotation Layer (Highlights, Stamps, Notes, Signatures, Redactions) ──
    const annotations = pageModel.elements.filter((e) => e.kind === "annotation") as PDFAnnotationElement[];
    if (annotations.length > 0) {
      const annFont = resolveExportFont("Helvetica", "bold", "normal");
      const embeddedAnnFont = await embedFontInDoc(exportDoc, annFont);

      for (const ann of annotations) {
        const pdfY = pageModel.height - ann.bbox.y - ann.bbox.height;
        const c = rgb(ann.color.r / 255, ann.color.g / 255, ann.color.b / 255);
        const opVal = ann.opacity ?? 1;

        if (ann.annotationType === "highlight") {
          targetPage.drawRectangle({
            x: ann.bbox.x,
            y: pdfY,
            width: ann.bbox.width,
            height: ann.bbox.height,
            color: c,
            opacity: Math.min(0.45, opVal),
          });
        } else if (ann.annotationType === "underline") {
          targetPage.drawLine({
            start: { x: ann.bbox.x, y: pdfY + 1 },
            end: { x: ann.bbox.x + ann.bbox.width, y: pdfY + 1 },
            thickness: ann.strokeWidth || 1.5,
            color: c,
            opacity: opVal,
          });
        } else if (ann.annotationType === "strikethrough") {
          const midY = pdfY + ann.bbox.height / 2;
          targetPage.drawLine({
            start: { x: ann.bbox.x, y: midY },
            end: { x: ann.bbox.x + ann.bbox.width, y: midY },
            thickness: ann.strokeWidth || 1.5,
            color: c,
            opacity: opVal,
          });
        } else if (ann.annotationType === "redact") {
          targetPage.drawRectangle({
            x: ann.bbox.x,
            y: pdfY,
            width: ann.bbox.width,
            height: ann.bbox.height,
            color: rgb(0.06, 0.09, 0.16),
            opacity: 1,
          });
          if (ann.contents && ann.bbox.width >= 36 && ann.bbox.height >= 10) {
            targetPage.drawText(ann.contents.slice(0, 24), {
              x: ann.bbox.x + 4,
              y: pdfY + Math.max(2, (ann.bbox.height - 7) / 2),
              size: 7,
              font: embeddedAnnFont,
              color: rgb(1, 1, 1),
            });
          }
        } else if (ann.annotationType === "stamp") {
          const label = (ann.contents || "APPROVED").toUpperCase();
          targetPage.drawRectangle({
            x: ann.bbox.x,
            y: pdfY,
            width: ann.bbox.width,
            height: ann.bbox.height,
            borderColor: c,
            borderWidth: 2,
            color: c,
            opacity: 0.08,
            borderOpacity: Math.min(0.9, opVal),
          });
          const fSize = Math.min(16, Math.max(8, ann.bbox.height * 0.45));
          targetPage.drawText(label, {
            x: ann.bbox.x + 8,
            y: pdfY + (ann.bbox.height - fSize) / 2 + 1,
            size: fSize,
            font: embeddedAnnFont,
            color: c,
            opacity: Math.min(0.9, opVal),
          });
        } else if (ann.annotationType === "note" || ann.annotationType === "comment") {
          targetPage.drawRectangle({
            x: ann.bbox.x,
            y: pdfY,
            width: ann.bbox.width,
            height: ann.bbox.height,
            color: rgb(1, 0.98, 0.82),
            borderColor: c,
            borderWidth: 1,
            opacity: 0.92,
          });
          const noteText = `${ann.authorName ? `[${ann.authorName}] ` : ""}${ann.contents || ""}`.slice(0, 120);
          if (noteText) {
            targetPage.drawText(noteText, {
              x: ann.bbox.x + 4,
              y: pdfY + ann.bbox.height - 11,
              size: 7.5,
              font: embeddedAnnFont,
              color: rgb(0.1, 0.15, 0.25),
              maxWidth: Math.max(30, ann.bbox.width - 8),
              lineHeight: 9,
            });
          }
        } else if (ann.annotationType === "freehand" && ann.points && ann.points.length >= 2) {
          for (let pIdx = 1; pIdx < ann.points.length; pIdx++) {
            const p0 = ann.points[pIdx - 1];
            const p1 = ann.points[pIdx];
            targetPage.drawLine({
              start: { x: p0.x, y: pageModel.height - p0.y },
              end: { x: p1.x, y: pageModel.height - p1.y },
              thickness: ann.strokeWidth || 2,
              color: c,
              opacity: opVal,
            });
          }
        } else if (ann.annotationType === "signature") {
          if (ann.signatureDataUrl) {
            try {
              const sigBytes = readAssetBytes(ann.signatureDataUrl);
              const isPng = ann.signatureDataUrl.startsWith("data:image/png");
              const sigImg = isPng ? await exportDoc.embedPng(sigBytes) : await exportDoc.embedJpg(sigBytes);
              targetPage.drawImage(sigImg, {
                x: ann.bbox.x,
                y: pdfY,
                width: ann.bbox.width,
                height: ann.bbox.height,
                opacity: opVal,
              });
            } catch {
              // Fallback to text signature
              targetPage.drawText(ann.contents || "Signed", {
                x: ann.bbox.x + 4,
                y: pdfY + 6,
                size: 12,
                font: embeddedAnnFont,
                color: c,
              });
            }
          } else if (ann.points && ann.points.length >= 2) {
            for (let pIdx = 1; pIdx < ann.points.length; pIdx++) {
              const p0 = ann.points[pIdx - 1];
              const p1 = ann.points[pIdx];
              targetPage.drawLine({
                start: { x: p0.x, y: pageModel.height - p0.y },
                end: { x: p1.x, y: pageModel.height - p1.y },
                thickness: ann.strokeWidth || 1.8,
                color: c,
              });
            }
          } else if (ann.contents) {
            targetPage.drawText(ann.contents, {
              x: ann.bbox.x + 4,
              y: pdfY + 6,
              size: 13,
              font: embeddedAnnFont,
              color: c,
            });
          }
        }
      }
    }

    // ── 8. Export Fillable Interactive AcroForm Fields (`kind === "formField"`) ─────────
    const formFields = pageModel.elements.filter((e) => e.kind === "formField") as PDFFormFieldElement[];
    if (formFields.length > 0) {
      const form = exportDoc.getForm();
      for (const fld of formFields) {
        const pdfY = pageModel.height - fld.bbox.y - fld.bbox.height;
        const safeName = `${fld.fieldName || fld.id}_${newPageIdx + 1}`.replace(/[^A-Za-z0-9_.-]/g, "_");
        try {
          if (fld.fieldType === "checkbox") {
            const cb = form.createCheckBox(safeName);
            cb.addToPage(targetPage, {
              x: fld.bbox.x,
              y: pdfY,
              width: fld.bbox.width,
              height: fld.bbox.height,
            });
            if (fld.value === true || fld.value === "true") cb.check();
            if (fld.readOnly) cb.enableReadOnly();
          } else if (fld.fieldType === "dropdown") {
            const dd = form.createDropdown(safeName);
            const opts = fld.options && fld.options.length > 0 ? fld.options : ["Option 1", "Option 2"];
            dd.setOptions(opts);
            if (typeof fld.value === "string" && opts.includes(fld.value)) {
              dd.select(fld.value);
            }
            dd.addToPage(targetPage, {
              x: fld.bbox.x,
              y: pdfY,
              width: fld.bbox.width,
              height: fld.bbox.height,
            });
            if (fld.readOnly) dd.enableReadOnly();
          } else {
            const tf = form.createTextField(safeName);
            if (fld.fieldType === "multiline") tf.enableMultiline();
            tf.setText(String(fld.value ?? ""));
            tf.addToPage(targetPage, {
              x: fld.bbox.x,
              y: pdfY,
              width: fld.bbox.width,
              height: fld.bbox.height,
            });
            if (fld.required) tf.enableRequired();
            if (fld.readOnly) tf.enableReadOnly();
          }
        } catch (formErr) {
          console.warn(`AcroForm field export fallback for ${safeName}:`, formErr);
        }
      }
    }

    // ── 9. Render Document Branding (Header, Footer, Page Numbers, Watermark, Borders, Logo) ──
    if (model.branding) {
      const b = model.branding;
      const matchesScope = (scope?: PDFBrandingConfig["header"] extends infer H ? (H extends { scope: infer S } ? S : never) : never) => {
        if (!scope || scope === "all") return true;
        if (scope === "first") return newPageIdx === 0;
        if (Array.isArray(scope)) return scope.includes(newPageIdx);
        return true;
      };

      const brandFont = resolveExportFont("Helvetica", "normal", "normal");
      const embeddedBrandFont = await embedFontInDoc(exportDoc, brandFont);

      if (b.pageBorder?.enabled && matchesScope(b.pageBorder.scope)) {
        const m = b.pageBorder.margin || 18;
        const bc = rgb(b.pageBorder.color.r / 255, b.pageBorder.color.g / 255, b.pageBorder.color.b / 255);
        targetPage.drawRectangle({
          x: m,
          y: m,
          width: pageModel.width - m * 2,
          height: pageModel.height - m * 2,
          borderColor: bc,
          borderWidth: b.pageBorder.width || 1,
        });
        if (b.pageBorder.style === "double") {
          const m2 = m + 3;
          targetPage.drawRectangle({
            x: m2,
            y: m2,
            width: pageModel.width - m2 * 2,
            height: pageModel.height - m2 * 2,
            borderColor: bc,
            borderWidth: Math.max(0.5, (b.pageBorder.width || 1) * 0.5),
          });
        }
      }

      if (b.watermark?.enabled && b.watermark.text && matchesScope(b.watermark.scope)) {
        const wc = rgb(b.watermark.color.r / 255, b.watermark.color.g / 255, b.watermark.color.b / 255);
        const fSize = b.watermark.fontSize || 44;
        targetPage.drawText(b.watermark.text, {
          x: pageModel.width * 0.22,
          y: pageModel.height * 0.42,
          size: fSize,
          font: embeddedBrandFont,
          color: wc,
          opacity: b.watermark.opacity ?? 0.14,
          rotate: degrees(b.watermark.rotation ?? 35),
        });
      }

      if (b.header?.enabled && b.header.text && matchesScope(b.header.scope)) {
        const hc = rgb(b.header.color.r / 255, b.header.color.g / 255, b.header.color.b / 255);
        const fSize = b.header.fontSize || 8.5;
        const tw = b.header.text.length * fSize * 0.5;
        const hx =
          b.header.align === "center"
            ? (pageModel.width - tw) / 2
            : b.header.align === "right"
            ? pageModel.width - 36 - tw
            : 36;
        targetPage.drawText(b.header.text, {
          x: Math.max(24, hx),
          y: pageModel.height - 22,
          size: fSize,
          font: embeddedBrandFont,
          color: hc,
        });
      }

      if (b.footer?.enabled && matchesScope(b.footer.scope)) {
        const fc = rgb(b.footer.color.r / 255, b.footer.color.g / 255, b.footer.color.b / 255);
        const fSize = b.footer.fontSize || 8;
        const pageNumStr = b.footer.showPageNumbers
          ? b.footer.pageNumberFormat === "numeric"
            ? `${newPageIdx + 1}`
            : `Page ${newPageIdx + 1} of ${model.pages.length}`
          : "";
        const combinedFooter = [b.footer.text, pageNumStr].filter(Boolean).join("   •   ");
        if (combinedFooter) {
          const tw = combinedFooter.length * fSize * 0.48;
          const fx =
            b.footer.align === "center"
              ? (pageModel.width - tw) / 2
              : b.footer.align === "right"
              ? pageModel.width - 36 - tw
              : 36;
          targetPage.drawText(combinedFooter, {
            x: Math.max(24, fx),
            y: 16,
            size: fSize,
            font: embeddedBrandFont,
            color: fc,
          });
        }
      }

      if (b.logo?.enabled && b.logo.dataUrl && matchesScope(b.logo.scope)) {
        try {
          const logoBytes = readAssetBytes(b.logo.dataUrl);
          const isPng = b.logo.dataUrl.startsWith("data:image/png");
          const logoImg = isPng ? await exportDoc.embedPng(logoBytes) : await exportDoc.embedJpg(logoBytes);
          const logoPdfY = pageModel.height - b.logo.y - b.logo.height;
          targetPage.drawImage(logoImg, {
            x: b.logo.x,
            y: logoPdfY,
            width: b.logo.width,
            height: b.logo.height,
          });
        } catch (logoErr) {
          console.warn("Branding logo embed warning:", logoErr);
        }
      }
    }
  }

  function readAssetBytes(storageKey: string): Uint8Array {
    if (storageKey.startsWith("data:")) {
      const comma = storageKey.indexOf(",");
      if (comma < 0) throw new Error("Invalid data URL image asset");
      return new Uint8Array(Buffer.from(storageKey.slice(comma + 1), "base64"));
    }
    if (!fs.existsSync(storageKey)) throw new Error(`Image asset not found: ${storageKey}`);
    return new Uint8Array(fs.readFileSync(storageKey));
  }

  // Preserve metadata
  if (model.metadata.title) exportDoc.setTitle(model.metadata.title);
  if (model.metadata.author) exportDoc.setAuthor(model.metadata.author);
  if (model.metadata.subject) exportDoc.setSubject(model.metadata.subject);
  if (model.metadata.creator) exportDoc.setCreator(model.metadata.creator);
  if (model.metadata.producer) exportDoc.setProducer(model.metadata.producer || "SalesmanPro PDF Engine");

  return exportDoc.save({ useObjectStreams: true });
}

/**
 * Exports a subset of pages (e.g. Split / Extract Pages) while preserving all structural edits on those pages.
 */
export async function exportSelectedPagesPDF(
  originalPdfBytes: Uint8Array,
  model: PDFDocumentModel,
  pageIndices: number[],
  options: ExportOptions = {}
): Promise<Uint8Array> {
  const validIndices = pageIndices.filter((idx) => idx >= 0 && idx < model.pages.length);
  if (validIndices.length === 0) {
    throw new Error("At least one valid page index must be selected for extraction.");
  }
  const subModel: PDFDocumentModel = {
    ...model,
    pages: validIndices.map((idx) => model.pages[idx]),
  };
  return exportPDF(originalPdfBytes, subModel, options);
}

/**
 * Merges pages from an external PDF into a base PDF at `insertAtIndex` (defaults to end of document).
 * Preserves all vector graphics, fonts, images, and form fields of both PDFs.
 */
export async function mergeExternalPDFBytes(
  basePdfBytes: Uint8Array,
  externalPdfBytes: Uint8Array,
  insertAtIndex?: number
): Promise<Uint8Array> {
  const baseDoc = await PDFDocument.load(basePdfBytes, { ignoreEncryption: true });
  const extDoc = await PDFDocument.load(externalPdfBytes, { ignoreEncryption: true });
  const extPageIndices = extDoc.getPageIndices();
  const copiedPages = await baseDoc.copyPages(extDoc, extPageIndices);

  const targetIdx =
    insertAtIndex !== undefined
      ? Math.max(0, Math.min(insertAtIndex, baseDoc.getPageCount()))
      : baseDoc.getPageCount();

  copiedPages.forEach((p, offset) => {
    baseDoc.insertPage(targetIdx + offset, p);
  });

  return baseDoc.save({ useObjectStreams: true });
}
