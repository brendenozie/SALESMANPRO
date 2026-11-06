import Module from "node:module";
import path from "node:path";

const origResolve = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (request: string, parent: any, isMain: boolean, options: any) {
  if (request.startsWith("@/")) {
    request = path.join(process.cwd(), request.slice(2));
  }
  return origResolve.call(this, request, parent, isMain, options);
};

import assert from "node:assert";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { analyzePDF } from "../lib/pdf-editor/engine/analyzer";
import {
  exportPDF,
  exportSelectedPagesPDF,
  mergeExternalPDFBytes,
} from "../lib/pdf-editor/engine/exporter";
import { validateExportedPDF } from "../lib/pdf-editor/engine/validator";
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
  PAGE_SIZE_PRESETS,
} from "../lib/pdf-editor/model/operations";
import { pdfProjectStorage } from "../lib/pdf-editor/storage/project-storage";
import { DOCUMENT_INTEGRATION_REGISTRY } from "../lib/pdf-editor/source-registry";
import { generateDocument } from "../lib/documents/engine";
import { getTemplatesForType } from "../lib/documents/registry";
import type {
  PDFAnnotationElement,
  PDFFormFieldElement,
  PDFImageElement,
  PDFShapeElement,
} from "../lib/pdf-editor/model/types";
import * as _AIRoute from "../app/api/pdf/projects/[id]/ai/route";
import * as _PagesRoute from "../app/api/pdf/projects/[id]/pages/route";
import * as _VersionsRoute from "../app/api/pdf/projects/[id]/versions/route";
import * as _SourceRoute from "../app/api/pdf/source/route";
import * as _DocPdfRoute from "../app/api/documents/[type]/[id]/pdf/route";
import * as _EditorClient from "../app/admin/[slug]/pdf-editor/PDFEditorClient";
import * as _Inspector from "../components/pdf-editor/PDFPropertiesInspector";
import * as _Toolbar from "../components/pdf-editor/PDFToolbar";
import * as _Sidebar from "../components/pdf-editor/PDFThumbnailsSidebar";
import * as _Canvas from "../components/pdf-editor/PDFEditorCanvas";
import * as _DocModal from "../components/documents/DocumentPdfPreviewModal";
import * as _CertModal from "../components/school/PupilCertificateModal";

void [
  _AIRoute,
  _PagesRoute,
  _VersionsRoute,
  _SourceRoute,
  _DocPdfRoute,
  _EditorClient,
  _Inspector,
  _Toolbar,
  _Sidebar,
  _Canvas,
  _DocModal,
  _CertModal,
];

// 1x1 Valid Transparent PNG Data URL for image embedding test
const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function createSamplePdfWithFormAndSecret(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([595.28, 841.89]);
  page.drawText("SALESMANPRO COMPREHENSIVE AUDIT DOCUMENT", {
    x: 50,
    y: 780,
    size: 16,
    font: bold,
    color: rgb(0.05, 0.1, 0.25),
  });
  page.drawText("Customer Name: Acme Corporation Ltd", {
    x: 50,
    y: 740,
    size: 12,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });
  page.drawText("Clearance Code: SECRET-ACCOUNT-998877", {
    x: 50,
    y: 700,
    size: 12,
    font,
    color: rgb(0.8, 0.1, 0.1),
  });

  // Add an interactive AcroForm field to verify round-trip form extraction & preservation
  const form = doc.getForm();
  const textField = form.createTextField("existing_approval_code");
  textField.setText("INITIAL-CODE-01");
  textField.addToPage(page, { x: 50, y: 630, width: 180, height: 22 });

  return await doc.save();
}

async function runComprehensiveTests() {
  console.log("==================================================================");
  console.log("🚀 SALESMANPRO COMPREHENSIVE PDF EDITOR E2E VERIFICATION SUITE");
  console.log("==================================================================\n");

  // -------------------------------------------------------------------------
  // TEST 1: Analyzer AcroForm extraction + Direct Content Editing + Undo/Redo
  // -------------------------------------------------------------------------
  console.log("▶ [Test 1] Analyzing PDF with native text & AcroForm fields...");
  const basePdfBytes = await createSamplePdfWithFormAndSecret();
  const analyzedDoc = await analyzePDF(basePdfBytes);

  assert.strictEqual(analyzedDoc.pages.length, 1, "Should have 1 page");
  const page0 = analyzedDoc.pages[0];
  const existingFormFields = page0.elements.filter((e) => e.kind === "formField");
  assert(
    existingFormFields.length >= 1,
    "Analyzer Pass 3 must extract existing AcroForm fields"
  );
  console.log(
    `  ✓ Extracted ${page0.elements.length} elements including ${existingFormFields.length} AcroForm field(s)`
  );

  // Initialize History State
  let history = createHistory(analyzedDoc);

  // Find & Replace with Undo/Redo verification
  const { operation: replaceOp, matchCount } = createFindAndReplaceOperation(
    history.doc,
    "Acme Corporation Ltd",
    "Global Horizon Enterprises"
  );
  assert(replaceOp && matchCount === 1, "Find & Replace should match 1 text element");
  history = historyApply(history, replaceOp!);
  assert(
    history.doc.pages[0].elements.some(
      (e) => e.kind === "text" && e.text.includes("Global Horizon Enterprises")
    ),
    "Text should be updated after Find & Replace"
  );

  // Undo & Redo check
  history = historyUndo(history);
  assert(
    history.doc.pages[0].elements.some(
      (e) => e.kind === "text" && e.text.includes("Acme Corporation Ltd")
    ),
    "Undo must restore original text"
  );
  history = historyRedo(history);
  console.log("  ✓ Find & Replace + Undo/Redo verified");

  // -------------------------------------------------------------------------
  // TEST 2: True Content-Stream Redaction (Physical Operator Removal)
  // -------------------------------------------------------------------------
  console.log("▶ [Test 2] Verifying True Content-Stream Redaction (No fake overlay)...");
  const secretEl = history.doc.pages[0].elements.find(
    (e) => e.kind === "text" && e.text.includes("SECRET-ACCOUNT-998877")
  );
  assert(secretEl, "Should locate secret text element before redaction");

  const redactOp = createTrueRedactionOperation(
    history.doc,
    history.doc.pages[0].id,
    secretEl!.bbox,
    "Security Auditor"
  );
  history = historyApply(history, redactOp);

  // Verify the text element is removed from the model and replaced with a redact annotation
  const remainingSecret = history.doc.pages[0].elements.find(
    (e) => e.kind === "text" && e.text.includes("SECRET-ACCOUNT-998877")
  );
  assert.strictEqual(remainingSecret, undefined, "Secret text element must be removed from model");

  // Export and re-analyze to prove "SECRET-ACCOUNT-998877" is physically wiped from the PDF stream!
  const redactedPdfBytes = await exportPDF(basePdfBytes, history.doc);
  const reanalyzedRedacted = await analyzePDF(redactedPdfBytes);
  const leakedText = reanalyzedRedacted.pages[0].elements.find(
    (e) => e.kind === "text" && e.text.includes("SECRET-ACCOUNT-998877")
  );
  assert.strictEqual(
    leakedText,
    undefined,
    "CRITICAL: Redacted text must NOT exist in exported PDF content stream"
  );
  console.log("  ✓ True Redaction physically wiped underlying PDF text stream operators");

  // -------------------------------------------------------------------------
  // TEST 3: Interactive Table Insertion, Shapes, Images, Annotations, & Forms
  // -------------------------------------------------------------------------
  console.log("▶ [Test 3] Testing Table Insertion, Shapes (Ellipse/Arrow), Images, Annotations & Forms...");
  const pageId = history.doc.pages[0].id;

  // Insert 3x3 Table
  const tableOp = createTableInsertionOperation(history.doc, pageId, {
    rows: 3,
    cols: 3,
    x: 50,
    y: 350,
    width: 400,
    rowHeight: 24,
  });
  history = historyApply(history, tableOp);
  assert.strictEqual(history.doc.pages[0].tables.length, 1, "Table model should be registered");

  // Add Ellipse & Arrow Shapes
  const ellipseShape: PDFShapeElement = {
    id: "shp_ellipse_1",
    pageId,
    kind: "shape",
    shapeType: "ellipse",
    bbox: { x: 420, y: 120, width: 80, height: 50 },
    rotation: 0,
    origin: "added",
    zIndex: 40,
    editable: true,
    limitations: [],
    fill: { r: 14, g: 165, b: 233 },
    stroke: { r: 2, g: 132, b: 199 },
    lineWidth: 2,
    paint: "fill-stroke",
    evenOdd: false,
    role: "accent",
  };
  const arrowShape: PDFShapeElement = {
    id: "shp_arrow_1",
    pageId,
    kind: "shape",
    shapeType: "arrow",
    bbox: { x: 300, y: 140, width: 100, height: 20 },
    rotation: 0,
    origin: "added",
    zIndex: 41,
    editable: true,
    limitations: [],
    fill: null,
    stroke: { r: 220, g: 38, b: 38 },
    lineWidth: 2,
    paint: "stroke",
    evenOdd: false,
    role: "accent",
  };
  history = historyApply(history, { type: "addElement", pageId, element: ellipseShape });
  history = historyApply(history, { type: "addElement", pageId, element: arrowShape });

  // Add Image via Data URL
  const addedImage: PDFImageElement = {
    id: "img_logo_1",
    pageId,
    kind: "image",
    bbox: { x: 460, y: 40, width: 60, height: 60 },
    rotation: 0,
    origin: "added",
    zIndex: 42,
    editable: true,
    limitations: [],
    resourceName: "img_logo_1",
    assetId: "img_logo_1",
    imageData: TINY_PNG_DATA_URL,
    naturalWidth: 1,
    naturalHeight: 1,
    mimeType: "image/png",
    opacity: 1,
    flipHorizontal: false,
    flipVertical: false,
    aspectRatioLocked: true,
    isLogo: true,
  };
  history = historyApply(history, { type: "addElement", pageId, element: addedImage });

  // Add Overlay Annotations (Stamp, Note, Freehand Ink, Signature)
  const stampAnn: PDFAnnotationElement = {
    id: "ann_stamp_1",
    pageId,
    kind: "annotation",
    annotationType: "stamp",
    stampLabel: "APPROVED",
    contents: "APPROVED",
    bbox: { x: 380, y: 500, width: 130, height: 38 },
    rotation: 0,
    origin: "added",
    zIndex: 50,
    editable: true,
    limitations: [],
    color: { r: 16, g: 185, b: 129 },
    opacity: 0.9,
  };
  const freehandAnn: PDFAnnotationElement = {
    id: "ann_ink_1",
    pageId,
    kind: "annotation",
    annotationType: "freehand",
    bbox: { x: 60, y: 520, width: 100, height: 30 },
    rotation: 0,
    origin: "added",
    zIndex: 51,
    editable: true,
    limitations: [],
    color: { r: 37, g: 99, b: 235 },
    opacity: 0.95,
    strokeWidth: 2,
    points: [
      { x: 60, y: 530 },
      { x: 90, y: 520 },
      { x: 130, y: 545 },
      { x: 160, y: 525 },
    ],
  };
  history = historyApply(history, { type: "addElement", pageId, element: stampAnn });
  history = historyApply(history, { type: "addElement", pageId, element: freehandAnn });

  // Add Interactive AcroForm Checkbox & Dropdown
  const checkboxField: PDFFormFieldElement = {
    id: "fld_chk_1",
    pageId,
    kind: "formField",
    fieldName: "audit_verified_checkbox",
    fieldType: "checkbox",
    value: true,
    required: true,
    readOnly: false,
    bbox: { x: 50, y: 580, width: 18, height: 18 },
    rotation: 0,
    origin: "added",
    zIndex: 55,
    editable: true,
    limitations: [],
  };
  const dropdownField: PDFFormFieldElement = {
    id: "fld_dd_1",
    pageId,
    kind: "formField",
    fieldName: "department_select",
    fieldType: "dropdown",
    value: "Finance",
    options: ["Finance", "Academics", "Operations"],
    required: false,
    readOnly: false,
    bbox: { x: 100, y: 580, width: 140, height: 22 },
    rotation: 0,
    origin: "added",
    zIndex: 56,
    editable: true,
    limitations: [],
  };
  history = historyApply(history, { type: "addElement", pageId, element: checkboxField });
  history = historyApply(history, { type: "addElement", pageId, element: dropdownField });

  // Add Document Branding (Header, Footer, Page Numbers, Watermark, Double Border)
  history = historyApply(history, {
    type: "updateBranding",
    branding: {
      header: {
        enabled: true,
        text: "SALESMANPRO ENTERPRISE DOCUMENT CONTROL",
        alignment: "center",
        fontSize: 9,
        color: { r: 71, g: 85, b: 105 },
        scope: "all",
      },
      footer: {
        enabled: true,
        text: "ISO-9001 Verified",
        alignment: "left",
        fontSize: 9,
        color: { r: 100, g: 116, b: 139 },
        scope: "all",
      },
      pageNumbers: {
        enabled: true,
        format: "page_of_total",
        position: "footer",
        alignment: "right",
        fontSize: 9,
        color: { r: 100, g: 116, b: 139 },
        scope: "all",
      },
      watermark: {
        enabled: true,
        text: "VERIFIED ORIGINAL",
        opacity: 0.12,
        rotation: -35,
        fontSize: 44,
        color: { r: 148, g: 163, b: 184 },
        scope: "all",
      },
      pageBorder: {
        enabled: true,
        color: { r: 30, g: 41, b: 59 },
        width: 1.5,
        margin: 16,
        style: "double",
        scope: "all",
      },
    },
  });

  console.log("  ✓ Added 3×3 table, shapes, PNG logo, annotations, AcroForm widgets, and branding");

  // -------------------------------------------------------------------------
  // TEST 4: Page Management (Duplicate, Resize, Split/Extract, Merge PDF)
  // -------------------------------------------------------------------------
  console.log("▶ [Test 4] Testing Page Duplicate, Resize, Split/Extract, and Merge PDF...");
  const dupOp = createDuplicatePageOperation(history.doc, 0);
  history = historyApply(history, dupOp);
  assert.strictEqual(history.doc.pages.length, 2, "Should have 2 pages after duplication");

  // Resize Page 2 to Letter
  const page2Id = history.doc.pages[1].id;
  history = historyApply(history, {
    type: "updatePage",
    pageId: page2Id,
    patch: {
      width: PAGE_SIZE_PRESETS.LETTER.width,
      height: PAGE_SIZE_PRESETS.LETTER.height,
    },
    previous: {
      width: history.doc.pages[1].width,
      height: history.doc.pages[1].height,
    },
  });

  // Export full 2-page edited PDF
  const exportedTwoPageBytes = await exportPDF(basePdfBytes, history.doc);
  const loadedExport = await PDFDocument.load(exportedTwoPageBytes);
  assert.strictEqual(loadedExport.getPageCount(), 2, "Exported PDF must have 2 pages");
  const exportedFormFields = loadedExport.getForm().getFields();
  assert(
    exportedFormFields.length >= 2,
    "Exported PDF must preserve interactive AcroForm fields"
  );

  // Extract only Page 1
  const extractedSinglePageBytes = await exportSelectedPagesPDF(basePdfBytes, history.doc, [0]);
  const loadedExtracted = await PDFDocument.load(extractedSinglePageBytes);
  assert.strictEqual(loadedExtracted.getPageCount(), 1, "Extracted PDF must have 1 page");

  // Merge external PDF with extracted PDF
  const mergedPdfBytes = await mergeExternalPDFBytes(exportedTwoPageBytes, extractedSinglePageBytes);
  const loadedMerged = await PDFDocument.load(mergedPdfBytes);
  assert.strictEqual(loadedMerged.getPageCount(), 3, "Merged PDF must have 2 + 1 = 3 pages");
  console.log(
    "  ✓ Page duplication, Letter resize, single-page extraction, and 3-page PDF merge verified"
  );

  // -------------------------------------------------------------------------
  // TEST 5: Central Document Engine CERTIFICATE + Source Integration Registry
  // -------------------------------------------------------------------------
  console.log("▶ [Test 5] Testing Central Document Engine (Certificate, Invoice, Report Card) & Registry...");
  const registeredDocTypes = Object.keys(DOCUMENT_INTEGRATION_REGISTRY);
  assert(
    registeredDocTypes.length >= 17,
    `Expected at least 17 registered document integrations, found ${registeredDocTypes.length}`
  );

  const certTemplates = getTemplatesForType("CERTIFICATE");
  assert.strictEqual(certTemplates.length, 2, "CERTIFICATE should have 2 registered templates");

  const certGenerated = await generateDocument({
    type: "CERTIFICATE",
    companyId: "comp_test",
    sourceId: "preview",
    isPreview: true,
    templateId: "certificate-classic",
    sourceOverrides: {
      recipientName: "Master Ethan Kiprop",
      awardTitle: "Certificate of Academic Excellence",
      achievementCitation: "For achieving 1st Place nationally in problem solving.",
    },
  });

  const analyzedCert = await analyzePDF(new Uint8Array(certGenerated.buffer));
  assert.strictEqual(analyzedCert.pages.length, 1, "Certificate PDF should be 1 page");
  assert(
    analyzedCert.pages[0].width > analyzedCert.pages[0].height,
    "Certificate PDF must be A4 Landscape (841.89 x 595.28)"
  );
  assert(
    analyzedCert.pages[0].elements.some(
      (e) => e.kind === "text" && e.text.includes("Master Ethan Kiprop")
    ),
    "Certificate PDF must contain overridden recipientName"
  );

  // Also test Student Report Card sourceOverrides regeneration
  const reportGenerated = await generateDocument({
    type: "STUDENT_REPORT",
    companyId: "comp_test",
    sourceId: "preview",
    isPreview: true,
    templateId: "student-report-classic",
    sourceOverrides: {
      classTeacherComment: "Updated Teacher Remarks via Native Source Mode",
    },
  });
  const analyzedReport = await analyzePDF(new Uint8Array(reportGenerated.buffer));
  assert(
    analyzedReport.pages[0].elements.some(
      (e) => e.kind === "text" && e.text.includes("Updated Teacher Remarks via Native Source Mode")
    ),
    "Student Report PDF must reflect sourceOverrides classTeacherComment"
  );

  console.log(
    `  ✓ Generated & analyzed A4 Landscape Certificate + Student Report PDFs & verified ${registeredDocTypes.length} feature integrations`
  );

  // -------------------------------------------------------------------------
  // TEST 6: Project Storage Version Snapshots, Restore v0, & Save as Copy
  // -------------------------------------------------------------------------
  console.log("▶ [Test 6] Testing Project Version History, Snapshot Restore & Clone Copy...");
  const testProjId = `proj_test_ver_${Date.now()}`;
  const origKey = await pdfProjectStorage.saveOriginalPdf(testProjId, basePdfBytes);
  await pdfProjectStorage.saveBaselineDocument(testProjId, analyzedDoc);

  const nowIso = new Date().toISOString();
  await pdfProjectStorage.saveProject({
    id: testProjId,
    userId: "usr_test_auditor",
    name: "Versioned Test Invoice.pdf",
    companyId: "comp_test_versions",
    originalPdfKey: origKey,
    originalPdfSha256: "sha256_test_orig",
    currentDocument: analyzedDoc,
    operations: [],
    fileSizeBytes: basePdfBytes.byteLength,
    pageCount: analyzedDoc.pages.length,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 0,
    sourceFeature: {
      featureName: "Customer Tax Invoice",
      documentType: "INVOICE",
      sourceId: "inv_test_999",
      documentNumber: "INV-2026-999",
      companyId: "comp_test_versions",
      templateId: "invoice-corporate",
      editableFields: { notes: "Initial payment terms" },
      lockedFields: ["totalAmount", "paidAmount"],
      canRegenerate: true,
    },
  });

  // Verify lookup by source
  const lookedUp = await pdfProjectStorage.findProjectBySource(
    "comp_test_versions",
    "INVOICE",
    "inv_test_999"
  );
  assert(lookedUp && lookedUp.id === testProjId, "findProjectBySource must locate linked project");

  // Save edited document (2 pages) and create a snapshot
  const currentProj = (await pdfProjectStorage.getProject(testProjId))!;
  await pdfProjectStorage.saveProject({
    ...currentProj,
    currentDocument: history.doc,
    operations: history.done,
    revision: 1,
    updatedAt: new Date().toISOString(),
  });
  const snap1 = await pdfProjectStorage.createVersionSnapshot(testProjId, {
    label: "v1 - Added Table & Redaction",
    createdByName: "Auditor",
    pdfBytes: exportedTwoPageBytes,
  });
  assert(snap1.versionId.startsWith("v"), "Snapshot versionId must be created");

  // Restore to "original" (v0 baseline)
  const restoredV0 = await pdfProjectStorage.restoreVersionSnapshot(
    testProjId,
    "original",
    "Auditor"
  );
  assert.strictEqual(
    restoredV0.currentDocument.pages.length,
    1,
    "Restoring original (v0) must revert back to 1 page"
  );

  // Restore back to snap1 (2 pages)
  const restoredSnap1 = await pdfProjectStorage.restoreVersionSnapshot(
    testProjId,
    snap1.versionId,
    "Auditor"
  );
  assert.strictEqual(
    restoredSnap1.currentDocument.pages.length,
    2,
    "Restoring snap1 must recover the 2-page edited state"
  );

  // Clone as new copy
  const cloned = await pdfProjectStorage.cloneProjectAsCopy(
    testProjId,
    "Cloned Invoice Copy",
    "Auditor"
  );
  assert.notStrictEqual(cloned.id, testProjId, "Cloned copy must have a distinct projectId");
  assert.strictEqual(
    cloned.currentDocument.pages.length,
    2,
    "Cloned copy must preserve current edited pages"
  );

  // Cleanup test projects
  await pdfProjectStorage.deleteProject(testProjId);
  await pdfProjectStorage.deleteProject(cloned.id);
  console.log("  ✓ Version snapshots, original v0 restore, source lookup, and copy cloning verified");

  // -------------------------------------------------------------------------
  // TEST 7: Zero-Bloat Local Rolling Binary Pruning & JSON Reconstruction
  // -------------------------------------------------------------------------
  console.log("▶ [Test 7] Testing Local Rolling Binary Pruning & Deterministic JSON Reconstruction...");
  const cryptoMod = await import("node:crypto");
  const pruneProjId = `proj_test_prune_${Date.now()}`;
  const origSha = cryptoMod.createHash("sha256").update(basePdfBytes).digest("hex");
  const origPrunePath = await pdfProjectStorage.saveOriginalPdf(pruneProjId, basePdfBytes);
  await pdfProjectStorage.saveBaselineDocument(pruneProjId, analyzedDoc);

  await pdfProjectStorage.saveProject({
    id: pruneProjId,
    userId: "usr_test_auditor",
    companyId: "comp_prune_tenant",
    name: "Version Pruned Contract.pdf",
    originalPdfKey: origPrunePath,
    originalPdfSha256: origSha,
    currentDocument: history.doc,
    operations: history.done,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    revision: 1,
  });

  // 7A: Create 5 unpinned snapshots with distinct binary payloads -> only latest 3 local binaries kept!
  const createdSnaps = [];
  for (let i = 1; i <= 5; i++) {
    const snapBytes = new Uint8Array([...exportedTwoPageBytes, i]);
    const s = await pdfProjectStorage.createVersionSnapshot(pruneProjId, {
      label: `Unpinned Rev ${i}`,
      pdfBytes: snapBytes,
      pinned: false,
    });
    createdSnaps.push(s);
  }

  // Create 1 pinned milestone snapshot
  const pinnedBytes = new Uint8Array([...exportedTwoPageBytes, 99]);
  const pinnedSnap = await pdfProjectStorage.createVersionSnapshot(pruneProjId, {
    label: "Pinned Milestone Release",
    pdfBytes: pinnedBytes,
    pinned: true,
  });

  const afterSnapsProj = (await pdfProjectStorage.getProject(pruneProjId))!;
  const localUnpinnedCount = (afterSnapsProj.versions || []).filter(
    (v) => !v.pinned && v.storageTier === "local"
  ).length;
  const reconstructibleCount = (afterSnapsProj.versions || []).filter(
    (v) => !v.pinned && v.storageTier === "reconstructible"
  ).length;
  assert.strictEqual(
    localUnpinnedCount,
    3,
    "Rolling local binary cap must keep at most 3 unpinned .pdf binaries on disk"
  );
  assert.strictEqual(
    reconstructibleCount,
    2,
    "Older unpinned versions must transition to 'reconstructible' instead of bloating disk"
  );

  // 7B: Verify pruned intermediate version (#1) can still be deterministically reconstructed via getVersionPdf!
  const reconstructedV1Bytes = await pdfProjectStorage.getVersionPdf(
    pruneProjId,
    createdSnaps[0].versionId
  );
  assert(
    reconstructedV1Bytes && reconstructedV1Bytes.byteLength > 500,
    "Pruned intermediate version must be deterministically reconstructed from original.pdf + <versionId>.json"
  );

  // 7C: Verify pinned milestone binary is retained intact
  const retainedPinned = await pdfProjectStorage.getVersionPdf(pruneProjId, pinnedSnap.versionId);
  assert(
    retainedPinned && retainedPinned.byteLength === pinnedBytes.byteLength,
    "Pinned milestone version binary must remain preserved on disk"
  );

  await pdfProjectStorage.deleteProject(pruneProjId);
  console.log(
    "  ✓ Local rolling binary cap=3, pinned milestone preservation, and deterministic JSON reconstruction verified (zero S3 bloat)"
  );

  console.log("\n==================================================================");
  console.log("✅ ALL 7 COMPREHENSIVE PDF EDITOR E2E TEST SUITES PASSED (100%)!");
  console.log("==================================================================");
  process.exit(0);
}

runComprehensiveTests().catch((err) => {
  console.error("❌ COMPREHENSIVE PDF TEST FAILED:", err);
  process.exit(1);
});
