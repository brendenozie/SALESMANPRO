/**
 * tests/pdf-editor-benchmark.test.ts
 *
 * SalesmanPro PDF Editor Benchmark Suite
 * Permanent regression-testing collection covering 15 representative PDF types,
 * coordinate accuracy across 6 zoom levels × 4 rotations, geometric hit-testing,
 * layer management, OCR dimension calibration, and export round-trip integrity.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";
import { analyzePDF } from "../lib/pdf-editor/engine/analyzer";
import { exportPDF } from "../lib/pdf-editor/engine/exporter";
import { runPageOCR, normalizeOCRLanguage } from "../lib/pdf-editor/engine/ocr";
import { serializeContentStream } from "../lib/pdf-editor/engine/content-stream";
import {
  getViewportSize,
  pagePointToScreen,
  screenPointToPage,
  pageRectToScreen,
  screenDeltaToPageDelta,
  pdfPointToPage,
  pagePointToPdf,
} from "../lib/pdf-editor/model/coordinates";
import {
  hitTestPageElements,
  pickElementAtPoint,
  detectTextOverflow,
  resolveElementBackdropColor,
} from "../lib/pdf-editor/model/hit-test";
import {
  createHistory,
  historyApply,
  historyUndo,
  historyRedo,
  makeUpdate,
  createLayerOrderOperation,
} from "../lib/pdf-editor/model/operations";
import type { PageRotation, PDFShapeElement, PDFTextElement } from "../lib/pdf-editor/model/types";

// Minimal valid 1x1 red PNG (68 bytes)
const TINY_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

async function buildFixture(kind: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  if (kind === "simple-text") {
    const p = doc.addPage([595, 842]);
    p.drawText("Simple Business Memo", { x: 72, y: 760, size: 18, font: bold });
    p.drawText("Body line one for coordinate verification.", { x: 72, y: 720, size: 12, font });
  } else if (kind === "multi-column") {
    const p = doc.addPage([595, 842]);
    p.drawText("Left Column Header", { x: 50, y: 760, size: 14, font: bold });
    p.drawText("Left column paragraph content.", { x: 50, y: 735, size: 10, font });
    p.drawText("Right Column Header", { x: 320, y: 760, size: 14, font: bold });
    p.drawText("Right column paragraph content.", { x: 320, y: 735, size: 10, font });
  } else if (kind === "invoice") {
    const p = doc.addPage([595, 842]);
    p.drawRectangle({ x: 0, y: 770, width: 595, height: 72, color: rgb(0.1, 0.12, 0.16) });
    p.drawText("TAX INVOICE #INV-2026-009", { x: 40, y: 800, size: 18, font: bold, color: rgb(1, 1, 1) });
    p.drawText("Total Due: USD 14,500.00", { x: 380, y: 650, size: 13, font: bold });
  } else if (kind === "receipt-80mm") {
    const p = doc.addPage([226, 420]);
    p.drawText("SALESMANPRO POS", { x: 42, y: 390, size: 12, font: bold });
    p.drawText("Item A x2   450.00", { x: 16, y: 350, size: 9, font });
    p.drawText("TOTAL       450.00", { x: 16, y: 320, size: 10, font: bold });
  } else if (kind === "table-heavy") {
    const p = doc.addPage([595, 842]);
    // Horizontal & vertical table borders
    p.drawLine({ start: { x: 50, y: 750 }, end: { x: 545, y: 750 }, thickness: 1, color: rgb(0, 0, 0) });
    p.drawLine({ start: { x: 50, y: 700 }, end: { x: 545, y: 700 }, thickness: 1, color: rgb(0, 0, 0) });
    p.drawLine({ start: { x: 250, y: 750 }, end: { x: 250, y: 650 }, thickness: 1, color: rgb(0, 0, 0) }); // vertical line!
    p.drawText("Item", { x: 60, y: 720, size: 11, font: bold });
    p.drawText("Amount", { x: 260, y: 720, size: 11, font: bold });
    p.drawText("Gold Bar", { x: 60, y: 675, size: 10, font });
    p.drawText("$50,000", { x: 260, y: 675, size: 10, font });
  } else if (kind === "contract") {
    const p1 = doc.addPage([595, 842]);
    p1.drawText("MASTER SUPPLY AGREEMENT", { x: 72, y: 760, size: 16, font: bold });
    const p2 = doc.addPage([595, 842]);
    p2.drawText("CLAUSE 2: SETTLEMENT TERMS", { x: 72, y: 760, size: 14, font: bold });
  } else if (kind === "certificate") {
    const p = doc.addPage([842, 595]);
    p.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: rgb(0.75, 0.6, 0.15), borderWidth: 3 });
    p.drawText("CERTIFICATE OF ASSAY", { x: 260, y: 460, size: 24, font: bold });
  } else if (kind === "brochure") {
    const p = doc.addPage([595, 842]);
    p.drawRectangle({ x: 0, y: 500, width: 595, height: 342, color: rgb(0.08, 0.1, 0.15) });
    p.drawText("EXECUTIVE BROCHURE", { x: 60, y: 700, size: 22, font: bold, color: rgb(0.95, 0.8, 0.3) });
  } else if (kind === "image-heavy") {
    const p = doc.addPage([595, 842]);
    const png = await doc.embedPng(TINY_PNG_BYTES);
    p.drawImage(png, { x: 60, y: 600, width: 160, height: 120 });
    p.drawImage(png, { x: 280, y: 600, width: 160, height: 120 });
    p.drawText("Product Photo Gallery", { x: 60, y: 750, size: 14, font: bold });
  } else if (kind === "scanned") {
    const p = doc.addPage([595, 842]);
    const png = await doc.embedPng(TINY_PNG_BYTES);
    p.drawImage(png, { x: 0, y: 0, width: 595, height: 842 });
  } else if (kind === "rotated-pages") {
    const p90 = doc.addPage([595, 842]);
    p90.setRotation(degrees(90));
    p90.drawText("Rotated 90 Page", { x: 100, y: 700, size: 14, font: bold });
    const p180 = doc.addPage([595, 842]);
    p180.setRotation(degrees(180));
    p180.drawText("Rotated 180 Page", { x: 100, y: 700, size: 14, font: bold });
    const p270 = doc.addPage([595, 842]);
    p270.setRotation(degrees(270));
    p270.drawText("Rotated 270 Page", { x: 100, y: 700, size: 14, font: bold });
  } else if (kind === "mixed-sizes") {
    doc.addPage([595, 842]).drawText("A4 Page", { x: 50, y: 780, size: 12, font });
    doc.addPage([612, 792]).drawText("Letter Page", { x: 50, y: 730, size: 12, font });
    doc.addPage([842, 1191]).drawText("A3 Page", { x: 50, y: 1120, size: 12, font });
  } else if (kind === "overlapping") {
    const p = doc.addPage([595, 842]);
    const png = await doc.embedPng(TINY_PNG_BYTES);
    p.drawRectangle({ x: 80, y: 620, width: 240, height: 100, color: rgb(0.9, 0.92, 0.96) });
    p.drawImage(png, { x: 100, y: 640, width: 120, height: 60 });
    p.drawText("Overlay Title Text", { x: 110, y: 665, size: 14, font: bold });
  } else if (kind === "acroform") {
    const p = doc.addPage([595, 842]);
    p.drawText("Application Form", { x: 72, y: 780, size: 16, font: bold });
    const form = doc.getForm();
    const tf = form.createTextField("applicant_name");
    tf.setText("Sharon Akinyi");
    tf.addToPage(p, { x: 72, y: 720, width: 220, height: 24 });
    const cb = form.createCheckBox("accept_terms");
    cb.check();
    cb.addToPage(p, { x: 72, y: 680, width: 16, height: 16 });
  }

  return doc.save();
}

async function runBenchmark() {
  console.log("==================================================================");
  console.log("         SALESMANPRO PDF EDITOR BENCHMARK SUITE (15 DOCS)         ");
  console.log("==================================================================");

  // 1. Coordinate accuracy across 6 zoom levels × 4 rotations
  const zooms = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
  const rotations: PageRotation[] = [0, 90, 180, 270];
  const W = 595.28;
  const H = 841.89;
  const testPt = { x: 142.5, y: 318.25 };
  const testRect = { x: 80, y: 120, width: 210, height: 48 };

  for (const rot of rotations) {
    for (const z of zooms) {
      const vp = getViewportSize(W, H, rot, z);
      assert.ok(vp.width > 0 && vp.height > 0);
      const sp = pagePointToScreen(testPt.x, testPt.y, W, H, rot, z);
      const rt = screenPointToPage(sp.x, sp.y, W, H, rot, z);
      assert.ok(Math.abs(rt.x - testPt.x) < 1e-6, `Coord round-trip X failed at rot=${rot} zoom=${z}`);
      assert.ok(Math.abs(rt.y - testPt.y) < 1e-6, `Coord round-trip Y failed at rot=${rot} zoom=${z}`);

      const sr = pageRectToScreen(testRect, W, H, rot, z);
      const expectedW = (rot === 90 || rot === 270 ? testRect.height : testRect.width) * z;
      const expectedH = (rot === 90 || rot === 270 ? testRect.width : testRect.height) * z;
      assert.ok(Math.abs(sr.width - expectedW) < 1e-6, `Rect width mismatch at rot=${rot} zoom=${z}`);
      assert.ok(Math.abs(sr.height - expectedH) < 1e-6, `Rect height mismatch at rot=${rot} zoom=${z}`);

      const dPage = screenDeltaToPageDelta(20, -10, rot, z);
      const movedScreen = pagePointToScreen(testPt.x + dPage.x, testPt.y + dPage.y, W, H, rot, z);
      assert.ok(Math.abs(movedScreen.x - (sp.x + 20)) < 1e-6);
      assert.ok(Math.abs(movedScreen.y - (sp.y - 10)) < 1e-6);
    }
  }
  // CropBox round-trip
  const cropBox = { x: 36, y: 36, width: 523, height: 770 };
  const pPt = pdfPointToPage(100, 700, cropBox);
  const backPdf = pagePointToPdf(pPt.x, pPt.y, cropBox);
  assert.ok(Math.abs(backPdf.x - 100) < 1e-6 && Math.abs(backPdf.y - 700) < 1e-6);
  console.log("[PASS] Coordinate accuracy: 6 zooms × 4 rotations + CropBox (<1e-6 pt error)");

  // 2. Run all 14 synthetic fixtures
  const fixtureKinds = [
    "simple-text",
    "multi-column",
    "invoice",
    "receipt-80mm",
    "table-heavy",
    "contract",
    "certificate",
    "brochure",
    "image-heavy",
    "scanned",
    "rotated-pages",
    "mixed-sizes",
    "overlapping",
    "acroform",
  ];

  for (const kind of fixtureKinds) {
    const bytes = await buildFixture(kind);
    const model = await analyzePDF(bytes);
    assert.ok(model.pages.length >= 1, `${kind}: expected >=1 page`);

    if (kind === "table-heavy") {
      const lines = model.pages[0].elements.filter(
        (e) => e.kind === "shape" && (e as PDFShapeElement).shapeType === "line"
      ) as PDFShapeElement[];
      const verticalLine = lines.find((l) => l.lineEndpoints && Math.abs(l.lineEndpoints.x1 - l.lineEndpoints.x2) < 2 && Math.abs(l.lineEndpoints.y1 - l.lineEndpoints.y2) > 40);
      assert.ok(verticalLine, "table-heavy: vertical line endpoints must be preserved");

      // Verify deleting a native vertical line suppresses it on export
      const prunedModel = JSON.parse(JSON.stringify(model));
      prunedModel.pages[0].elements = prunedModel.pages[0].elements.filter((e: any) => e.id !== verticalLine!.id);
      const prunedExport = await exportPDF(bytes, prunedModel, { validate: false });
      const prunedReanalyzed = await analyzePDF(prunedExport);
      const remainingLines = prunedReanalyzed.pages[0].elements.filter(
        (e) => e.kind === "shape" && (e as PDFShapeElement).shapeType === "line"
      );
      assert.ok(remainingLines.length < lines.length, "table-heavy: deleted vertical line must not reappear on export");
    }

    if (kind === "scanned") {
      assert.equal(model.pages[0].isScanned, true, "scanned: must be detected as scanned");
    }

    if (kind === "rotated-pages") {
      assert.deepEqual(
        model.pages.map((p) => p.rotation),
        [90, 180, 270],
        "rotated-pages: must preserve 90/180/270 rotations"
      );
    }

    if (kind === "mixed-sizes") {
      assert.equal(Math.round(model.pages[0].width), 595);
      assert.equal(Math.round(model.pages[1].width), 612);
      assert.equal(Math.round(model.pages[2].width), 842);
    }

    if (kind === "overlapping") {
      // Hit-test at overlapping stack center (x=130, y = 842 - 665 - 8 ≈ 169)
      const textEl = model.pages[0].elements.find((e) => e.kind === "text") as PDFTextElement;
      const cx = textEl.bbox.x + 15;
      const cy = textEl.bbox.y + textEl.bbox.height / 2;
      const hits = hitTestPageElements(model.pages[0], cx, cy, { activeTool: "select" });
      assert.ok(hits.length >= 2, `overlapping: expected >=2 hits, got ${hits.length}`);
      assert.equal(hits[0].kind, "text", "overlapping: text must have highest selection priority over image/shape");
      const next = pickElementAtPoint(model.pages[0], cx, cy, hits[0].id, { cycleBehind: true });
      assert.ok(next && next.id !== hits[0].id, "overlapping: cycleBehind must select element underneath");
    }

    if (kind === "brochure") {
      // Verify smart backdrop detection resolves the dark header banner color (not white) for text over dark panels
      const headerText = model.pages[0].elements.find((e) => e.kind === "text") as PDFTextElement;
      const backdrop = resolveElementBackdropColor(model.pages[0], headerText.bbox, headerText.zIndex, headerText.id);
      assert.ok(backdrop.r < 50 && backdrop.g < 50 && backdrop.b < 60, `brochure: expected dark banner backdrop, got rgb(${backdrop.r},${backdrop.g},${backdrop.b})`);

      // Verify editing unmapped/CID-style text emits a backdrop cover + updated text cleanly on export
      const editedModel = JSON.parse(JSON.stringify(model));
      const targetTxt = editedModel.pages[0].elements.find((e: any) => e.id === headerText.id);
      targetTxt.source = { opIndices: [] };
      targetTxt.text = "UPDATED BROCHURE TITLE";
      const editedExport = await exportPDF(bytes, editedModel, { validate: false });
      const editedReanalyzed = await analyzePDF(editedExport);
      assert.ok(
        editedReanalyzed.pages[0].elements.some((e) => e.kind === "text" && (e as PDFTextElement).text.includes("UPDATED BROCHURE TITLE")),
        "brochure: unmapped/CID text edit must appear in exported PDF"
      );
    }

    if (kind === "acroform") {
      assert.equal(model.report.hasAcroForm, true, "acroform: must detect AcroForm");
      const fields = model.pages[0].elements.filter((e) => e.kind === "formField");
      assert.ok(fields.length >= 2, "acroform: expected >=2 form fields");
    }

    // Export unmodified round-trip check
    const exported = await exportPDF(bytes, model, { validate: false });
    const reanalyzed = await analyzePDF(exported);
    assert.equal(reanalyzed.pages.length, model.pages.length, `${kind}: exported page count mismatch`);
  }
  console.log(`[PASS] All ${fixtureKinds.length} synthetic benchmark fixtures analyzed & exported cleanly`);

  // 3. Real-world fixture #15: CIS Aurum Precious Metals Limited (or Aurum FCO)
  const realFixture = fs.existsSync(path.join(process.cwd(), "storage/pdf-editor/CIS_AURUM_PRECIOUS_METALS_LIMITED.pdf"))
    ? path.join(process.cwd(), "storage/pdf-editor/CIS_AURUM_PRECIOUS_METALS_LIMITED.pdf")
    : path.join(process.cwd(), "tests/fixtures/pdf-editor/aurum-offer.pdf");
  const realBytes = new Uint8Array(fs.readFileSync(realFixture));
  const realModel = await analyzePDF(realBytes);
  assert.ok(realModel.pages.length >= 4, "Real-world Aurum fixture must have >=4 pages");
  const realTexts = realModel.pages[0].elements.filter((e) => e.kind === "text") as PDFTextElement[];
  assert.ok(realTexts.length >= 5, "Real-world fixture page 1 must extract text elements");

  // 4. Undo/Redo + Layer reordering + Overflow warning
  let hist = createHistory(realModel);
  const firstText = realTexts[0];
  const overflow = detectTextOverflow(
    { ...firstText, text: firstText.text + " EXTRA LONG OVERFLOWING REPLACEMENT TEXT STRING" },
    firstText.bbox
  );
  assert.equal(overflow.overflows, true, "detectTextOverflow must flag overflowing replacement text");

  const layerOp = createLayerOrderOperation(hist.doc, realModel.pages[0].id, firstText.id, "front");
  assert.ok(layerOp, "createLayerOrderOperation must return an operation");
  const origZ = firstText.zIndex;
  hist = historyApply(hist, layerOp!);
  const raisedEl = hist.doc.pages[0].elements.find((e) => e.id === firstText.id)!;
  assert.ok(raisedEl.zIndex > origZ, "bringToFront must increase zIndex");
  hist = historyUndo(hist);
  assert.equal(hist.doc.pages[0].elements.find((e) => e.id === firstText.id)!.zIndex, origZ, "Undo must restore zIndex");
  hist = historyRedo(hist);
  assert.equal(hist.doc.pages[0].elements.find((e) => e.id === firstText.id)!.zIndex, raisedEl.zIndex, "Redo must reapply zIndex");
  console.log("[PASS] Real-world Aurum fixture + Layer ordering + Undo/Redo + Overflow detection");

  // 5. OCR raster dimension calibration + multi-language normalization
  assert.equal(normalizeOCRLanguage("eng+fra"), "eng+fra");
  assert.equal(normalizeOCRLanguage("invalid_lang"), "eng");
  const ocrRes = await runPageOCR(
    TINY_PNG_BYTES,
    "p1",
    595,
    842,
    async () => ({
      recognize: async () => ({
        data: {
          text: "SCANNED HEADER",
          confidence: 92,
          lines: [{ text: "SCANNED HEADER", confidence: 92, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }],
        },
      }),
      terminate: async () => {},
    }),
    "eng+fra"
  );
  assert.equal(ocrRes.success, true);
  assert.equal(ocrRes.language, "eng+fra");
  assert.equal(ocrRes.textElements[0].origin, "ocr");
  assert.equal(Math.round(ocrRes.textElements[0].bbox.width), 595, "OCR must calibrate width against real PNG header");
  console.log("[PASS] OCR actual raster dimension calibration + multi-language support");

  // 6. WinAnsi 3-digit octal escaping for Unicode punctuation/symbols (en-dash, em-dash, bullet, euro, curly quote)
  const serialized = new TextDecoder("latin1").decode(
    serializeContentStream([{ op: "Tj", operands: ["Aurum – Gold • €100 ’26 — Done"] }])
  );
  assert.ok(serialized.includes("\\226"), "En-dash must encode to WinAnsi \\226");
  assert.ok(serialized.includes("\\225"), "Bullet must encode to WinAnsi \\225");
  assert.ok(serialized.includes("\\200"), "Euro must encode to WinAnsi \\200");
  assert.ok(serialized.includes("\\222"), "Curly apostrophe must encode to WinAnsi \\222");
  assert.ok(serialized.includes("\\227"), "Em-dash must encode to WinAnsi \\227");
  console.log("[PASS] WinAnsi 3-digit octal escaping for Unicode punctuation & symbols");

  console.log("==================================================================");
  console.log("      ALL BENCHMARK SUITE CHECKS PASSED (15/15 DOCUMENTS)         ");
  console.log("==================================================================");
}

runBenchmark().catch((err) => {
  console.error("BENCHMARK FAILED:", err);
  process.exit(1);
});
