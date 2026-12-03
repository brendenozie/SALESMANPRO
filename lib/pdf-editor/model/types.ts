/**
 * lib/pdf-editor/model/types.ts
 *
 * Canonical, isomorphic (server + browser) editable PDF document model.
 *
 * COORDINATE SYSTEM (canonical for the whole module):
 *   - Origin: top-left of the page's MediaBox
 *   - X grows right, Y grows down
 *   - Unit: PDF points (1/72 inch)
 *   - Geometry is expressed in the UNROTATED page space. Page /Rotate is a
 *     separate discrete property (0 | 90 | 180 | 270).
 * Conversion to/from PDF user space (bottom-left origin) happens only at the
 * engine boundary (lib/pdf-editor/engine/*).
 */

export type Matrix = [number, number, number, number, number, number];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type BoundingBox = Rect;

/** sRGB colour, each channel 0..255. */
export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

export type PageRotation = 0 | 90 | 180 | 270;
export type ElementOrigin = "native" | "ocr" | "added";
export type FontWeight = "normal" | "bold";
export type FontStyle = "normal" | "italic";
export type TextAlignment = "left" | "center" | "right" | "justify";

/**
 * Binding between a model element and the original content stream.
 * Op indices refer to the tokenised operator list of the page content
 * (all /Contents streams concatenated) produced by the engine interpreter.
 * Only meaningful for origin === "native". Never trusted from the client:
 * the exporter re-derives bindings by re-analysing the stored original PDF.
 */
export interface SourceBinding {
  opIndices: number[];
  initialX?: number;
  initialY?: number;
}

export interface BaseElement {
  id: string;
  pageId: string;
  bbox: Rect;
  /** Visual rotation in degrees (clockwise, page space). */
  rotation: number;
  origin: ElementOrigin;
  /** Paint order within the page (ascending = drawn later = on top). */
  zIndex: number;
  /** When true, prevents accidental selection/dragging/editing in the canvas. */
  locked?: boolean;
  /** When false, hides the element overlay in the canvas (defaults to true). */
  visible?: boolean;
  /** False when the element cannot be safely structurally edited. */
  editable: boolean;
  /** Human-readable explanations of editing limitations. */
  limitations: string[];
  source?: SourceBinding;
}

export interface TextRun {
  text: string;
  fontKey: string;
  fontSize: number;
  color: RGBColor;
}

export interface TextLine {
  text: string;
  /** Left x of the line (page space, top-left origin). */
  x: number;
  /** Baseline y (page space, top-left origin). */
  baseline: number;
  width: number;
  runs: TextRun[];
}

export interface PDFTextElement extends BaseElement {
  kind: "text";
  /** Full text; lines joined by "\n". */
  text: string;
  lines: TextLine[];
  /** Key into PDFDocumentModel.fonts. */
  fontKey: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: FontWeight;
  fontStyle: FontStyle;
  color: RGBColor;
  alignment: TextAlignment;
  /** Baseline-to-baseline distance in points. */
  lineHeight: number;
  charSpacing: number;
  wordSpacing: number;
  /**
   * "positioned": lines keep their absolute positions (glyph-positioned PDFs).
   * "paragraph": lines are re-wrapped inside bbox.width on edit (reflow).
   */
  layout: "positioned" | "paragraph";
  /** Original PDF BaseFont name (e.g. "ABCDEF+Inter-Bold"). */
  originalFont?: string;
  embeddedFont?: boolean;
  /** 0..1, 1 for native text, OCR engine confidence for OCR text. */
  confidence: number;
  /** PDF text render mode (3 = invisible, used by OCR text layers). */
  renderMode: number;
  /** Set when the exporter had to substitute the requested font. */
  fontFallback?: { requested: string; used: string; reason: string };
  /** Semantic role hints from layout analysis. */
  role?: "heading" | "body" | "header" | "footer" | "table-cell" | "caption";
  /** Optional text highlight / background colour. */
  highlightColor?: RGBColor | null;
  /** Optional text decorations & paragraph spacing. */
  underline?: boolean;
  strikethrough?: boolean;
  paragraphSpacing?: number;
  listStyle?: "none" | "bullet" | "numbered";
}

export interface ImageCrop {
  /** Fractions 0..1 of the source image to keep. */
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PDFImageElement extends BaseElement {
  kind: "image";
  sourceType?: "embedded" | "external";
  resourceName?: string;
  mimeType?: string;
  /** Pixel dimensions of the image data. */
  originalWidth?: number;
  originalHeight?: number;
  naturalWidth?: number;
  naturalHeight?: number;
  opacity?: number;
  /** Indirect reference "num gen" of the image XObject (native only). */
  xobjectRef?: string;
  /** Number of placements (any page) sharing this XObject. */
  sharedCount?: number;
  /** SHA-256 of the encoded image stream bytes. */
  imageHash?: string;
  /** Asset id (PDFDocumentModel.assets) when replaced or added. */
  assetId?: string;
  flipH?: boolean;
  flipV?: boolean;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  crop?: ImageCrop;
  aspectRatioLocked?: boolean;
  isLogo?: boolean;
  /** True when a native image has been explicitly replaced with a new uploaded asset. */
  replaced?: boolean;
  /** Preview or embedded data URL (used for newly uploaded images/logos or replaced previews). */
  imageData?: string;
}

export type ShapeType = "rect" | "line" | "path" | "ellipse" | "arrow";

export interface PDFShapeElement extends BaseElement {
  kind: "shape";
  shapeType: ShapeType;
  fill: RGBColor | null;
  stroke: RGBColor | null;
  lineWidth: number;
  /** Fill rule / paint operator family. */
  paint: "fill" | "stroke" | "fillStroke" | "fill-stroke";
  evenOdd: boolean;
  role?: "background" | "panel" | "accent" | "table-cell" | "table-border" | "divider" | "decoration";
  /** Exact endpoints in canonical page space for line/arrow shapes (preserves vertical & diagonal lines). */
  lineEndpoints?: { x1: number; y1: number; x2: number; y2: number };
  /** Path in page space (top-left origin), only for added shapes. */
  pathData?: string;
}

export interface PDFLinkElement extends BaseElement {
  kind: "link";
  uri?: string;
  destPageIndex?: number;
}

export type AnnotationType =
  | "highlight"
  | "underline"
  | "strikethrough"
  | "note"
  | "comment"
  | "freehand"
  | "stamp"
  | "signature"
  | "redact";

export interface AnnotationReply {
  id: string;
  authorId?: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface PDFAnnotationElement extends BaseElement {
  kind: "annotation";
  annotationType: AnnotationType;
  color: RGBColor;
  opacity: number;
  strokeWidth?: number;
  /** Note/comment text, stamp text (e.g. APPROVED, PAID, CONFIDENTIAL), or redaction label. */
  contents?: string;
  stampLabel?: string;
  authorId?: string;
  authorName?: string;
  createdAt?: string;
  updatedAt?: string;
  resolved?: boolean;
  replies?: AnnotationReply[];
  /** Freehand ink points in page space. */
  points?: Array<{ x: number; y: number }>;
  /** Drawn or uploaded signature image data URL. */
  signatureDataUrl?: string;
}

export type PDFFormFieldType =
  | "text"
  | "multiline"
  | "checkbox"
  | "radio"
  | "dropdown"
  | "date"
  | "signature";

export interface PDFFormFieldElement extends BaseElement {
  kind: "formField";
  fieldType: PDFFormFieldType;
  fieldName: string;
  label?: string;
  value: string | boolean;
  defaultValue?: string | boolean;
  options?: string[];
  required?: boolean;
  readOnly?: boolean;
  validationPattern?: string;
  fontSize?: number;
  textColor?: RGBColor;
  backgroundColor?: RGBColor | null;
  borderColor?: RGBColor | null;
}

export type PDFElement =
  | PDFTextElement
  | PDFImageElement
  | PDFShapeElement
  | PDFLinkElement
  | PDFAnnotationElement
  | PDFFormFieldElement;
export type PDFElementKind = PDFElement["kind"];

export interface PDFTableModel {
  id: string;
  bbox: Rect;
  rows: number[];
  columns: number[];
  rowCount?: number;
  colCount?: number;
  cellShapeIds: string[];
  cellTextIds: string[];
  headerShapeIds: string[];
  confidence: number;
}

export type PageSizePreset = "A4" | "A3" | "LETTER" | "THERMAL_80MM" | "THERMAL_58MM" | "CUSTOM";

export interface PDFPageModel {
  id: string;
  /** Index in the ORIGINAL document, null for inserted blank pages. */
  sourceIndex: number | null;
  /** When duplicated: id of the page this was copied from. */
  duplicatedFrom?: string;
  width: number;
  height: number;
  rotation: PageRotation;
  pageSizePreset?: PageSizePreset;
  cropBox?: Rect | null;
  elements: PDFElement[];
  tables: PDFTableModel[];
  hasNativeText: boolean;
  /** True when the page appears to be a raster scan without native text. */
  isScanned: boolean;
  ocrStatus: "not-needed" | "available" | "done";
  /** Page background colour, null = none/transparent (white paper). */
  background: RGBColor | null;
  warnings: string[];
}

export interface PDFFontInfo {
  key: string;
  /** Raw BaseFont (subset prefix stripped in `family`). */
  baseFont: string;
  family: string;
  subtype: string;
  weight: FontWeight;
  style: FontStyle;
  embedded: boolean;
  subset: boolean;
  encoding: string;
  hasToUnicode: boolean;
  /** "original" = from the uploaded PDF; "library" = bundled/standard font. */
  source: "original" | "library";
  /** For library fonts: registry id (see engine/font-registry). */
  libraryId?: string;
  /** Base64 data URL for custom uploaded .ttf / .otf fonts */
  customDataUrl?: string;
}

export interface PDFAssetInfo {
  id: string;
  kind: "image";
  mimeType: "image/png" | "image/jpeg";
  storageKey: string;
  sha256: string;
  width: number;
  height: number;
  byteLength: number;
  dataUrl?: string;
}

export interface PDFMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: string;
  modificationDate?: string;
  pdfVersion?: string;
}

export interface AnalysisReport {
  unidentified: string[];
  warnings: string[];
  formXObjects: number;
  annotations: number;
  hasAcroForm: boolean;
  hasDigitalSignature?: boolean;
  encrypted: boolean;
}

export type BrandingScope = "all" | "first" | "current" | number[];

export interface PDFBrandingConfig {
  header?: {
    enabled: boolean;
    text: string;
    align?: TextAlignment;
    alignment?: TextAlignment;
    fontSize: number;
    color: RGBColor;
    scope: BrandingScope;
  };
  footer?: {
    enabled: boolean;
    text: string;
    showPageNumbers?: boolean;
    pageNumberFormat?: "page_of_total" | "numeric";
    align?: TextAlignment;
    alignment?: TextAlignment;
    fontSize: number;
    color: RGBColor;
    scope: BrandingScope;
  };
  pageNumbers?: {
    enabled: boolean;
    format?: "page_of_total" | "numeric";
    position?: "header" | "footer";
    align?: TextAlignment;
    alignment?: TextAlignment;
    fontSize?: number;
    color?: RGBColor;
    scope?: BrandingScope;
  };
  watermark?: {
    enabled: boolean;
    text: string;
    opacity: number;
    fontSize: number;
    rotation: number;
    color: RGBColor;
    scope: BrandingScope;
  };
  pageBorder?: {
    enabled: boolean;
    width: number;
    color: RGBColor;
    margin: number;
    style: "single" | "double";
    scope: BrandingScope;
  };
  logo?: {
    enabled: boolean;
    dataUrl: string;
    x: number;
    y: number;
    width: number;
    height: number;
    scope: BrandingScope;
  };
}

export interface PDFSourceFeatureBinding {
  featureName: string;
  documentType: string;
  sourceId: string;
  companyId: string;
  templateId: string;
  documentNumber?: string;
  editableFields: Record<string, any>;
  lockedFields: string[] | Record<string, any>;
  canRegenerate?: boolean;
  lastSyncedAt?: string;
}

export type PDFEditingMode = "direct" | "annotation" | "source" | "forms";

export interface PDFDocumentModel {
  id: string;
  analysisVersion: number;
  pages: PDFPageModel[];
  fonts: Record<string, PDFFontInfo>;
  metadata: PDFMetadata;
  assets: Record<string, PDFAssetInfo>;
  report: AnalysisReport;
  hasDigitalSignature?: boolean;
  branding?: PDFBrandingConfig;
  sourceFeature?: PDFSourceFeatureBinding;
}
