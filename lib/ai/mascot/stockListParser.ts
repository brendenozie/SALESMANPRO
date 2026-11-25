/**
 * lib/ai/mascot/stockListParser.ts
 *
 * Server-side parser for CSV and XLSX stock lists uploaded to the Mascot Chat.
 * Normalizes rows via bulkImportService.normalizeImportRow into StagedCatalogItem[].
 */

import Papa from "papaparse";
import zlib from "zlib";
import { StagedCatalogItem } from "./documentTypes";

type RawImportRow = Record<string, any>;

function parseNum(val: any, fallback = 0): number {
  if (typeof val === "number" && !isNaN(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9.-]+/g, "");
    const n = parseFloat(cleaned);
    return isNaN(n) ? fallback : n;
  }
  return fallback;
}

function toStagedItem(raw: RawImportRow, index: number): StagedCatalogItem | null {
  const name = String(raw.name || raw["Product Name"] || raw["Item Name"] || raw.Title || "").trim();
  if (!name || name.length < 2) return null;

  const sku = String(raw.sku || raw.SKU || raw.model || raw.Model || "").trim();
  const category = String(raw.category || raw.Category || raw["Product Category"] || "General").trim();
  const description = String(raw.description || raw.Description || "").trim();
  const sellingPrice = parseNum(raw.sellingPrice || raw.Price || raw["Selling Price"] || raw["selling price"]);
  const costPrice = parseNum(raw.costPrice || raw.Cost || raw["Cost Price"] || raw["buying price"]);
  const quantity = Math.max(0, Math.floor(parseNum(raw.quantity || raw.Stock || raw.Qty || raw["Stock Quantity"], 1)));
  const brand = String(raw.brand || raw.Brand || "").trim();
  const condition = String(raw.condition || raw.Condition || "New").trim();

  let images: string[] = [];
  const rawImages = raw.images || raw.Image || raw.Images || raw.ImageSource || raw["Image URLs"];
  if (Array.isArray(rawImages)) {
    images = rawImages.map(String).filter((url) => url.startsWith("http"));
  } else if (typeof rawImages === "string" && rawImages.trim().length > 0) {
    images = rawImages
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((url) => url.startsWith("http"));
  }

  return {
    id: `staged_${index + 1}_${Date.now()}`,
    name,
    sku: sku || undefined,
    category: category || "General",
    description: description || undefined,
    sellingPrice: sellingPrice > 0 ? sellingPrice : 0,
    costPrice: costPrice > 0 ? costPrice : 0,
    quantity: quantity >= 0 ? quantity : 1,
    brand: brand || undefined,
    condition: condition || "New",
    images: images.length > 0 ? images : undefined,
    include: true,
  };
}

/**
 * Parses a CSV text buffer/string into StagedCatalogItem[].
 */
export function parseCsvStockList(csvText: string): StagedCatalogItem[] {
  const parsed = Papa.parse<RawImportRow>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const items: StagedCatalogItem[] = [];
  (parsed.data || []).forEach((row, idx) => {
    const item = toStagedItem(row, idx);
    if (item) items.push(item);
  });
  return items;
}

/**
 * Minimal zero-dependency ZIP entry extractor for .xlsx workbooks.
 */
function extractZipEntries(buf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;

  while (offset + 30 <= buf.length) {
    // Local file header signature: 0x04034b50
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;

    const compression = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const fileNameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);

    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLen;
    const fileName = buf.toString("utf8", nameStart, nameEnd);
    const dataStart = nameEnd + extraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > buf.length) break;
    const rawData = buf.subarray(dataStart, dataEnd);

    try {
      if (compression === 0) {
        entries.set(fileName, rawData);
      } else if (compression === 8) {
        entries.set(fileName, zlib.inflateRawSync(rawData));
      }
    } catch {
      // Skip malformed entry
    }

    offset = dataEnd;
  }

  return entries;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "").toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

/**
 * Parses an .xlsx Buffer into StagedCatalogItem[] without external dependencies.
 */
export function parseXlsxStockList(buffer: Buffer): StagedCatalogItem[] {
  const entries = extractZipEntries(buffer);
  const sheetBuf = entries.get("xl/worksheets/sheet1.xml");
  if (!sheetBuf) return [];

  // Parse shared strings if present
  const sharedStrings: string[] = [];
  const ssBuf = entries.get("xl/sharedStrings.xml");
  if (ssBuf) {
    const ssXml = ssBuf.toString("utf8");
    const siMatches = ssXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) || [];
      const combined = tMatches
        .map((t) => decodeXmlEntities(t.replace(/<t\b[^>]*>/, "").replace(/<\/t>$/, "")))
        .join("");
      sharedStrings.push(combined);
    }
  }

  const sheetXml = sheetBuf.toString("utf8");
  const rowMatches = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
  const table: string[][] = [];

  for (const rowXml of rowMatches) {
    const rowArr: string[] = [];
    const cellMatches = rowXml.match(/<c\b[^>]*>[\s\S]*?<\/c>/g) || [];
    for (const cellXml of cellMatches) {
      const refMatch = cellXml.match(/\br="([A-Z]+\d+)"/i);
      const typeMatch = cellXml.match(/\bt="([^"]+)"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : rowArr.length;
      const cellType = typeMatch ? typeMatch[1] : "";

      let val = "";
      if (cellType === "inlineStr") {
        const isMatch = cellXml.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        val = isMatch ? decodeXmlEntities(isMatch[1]) : "";
      } else {
        const vMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
        if (vMatch) {
          if (cellType === "s") {
            const idx = parseInt(vMatch[1], 10);
            val = sharedStrings[idx] ?? "";
          } else {
            val = decodeXmlEntities(vMatch[1]);
          }
        }
      }
      rowArr[colIdx] = val.trim();
    }
    if (rowArr.some((cell) => cell && cell.length > 0)) {
      table.push(rowArr);
    }
  }

  if (table.length < 2) return [];
  const headers = table[0].map((h) => (h || "").trim());
  const items: StagedCatalogItem[] = [];

  for (let r = 1; r < table.length; r++) {
    const rowObj: RawImportRow = {};
    headers.forEach((header, idx) => {
      if (header) {
        rowObj[header] = table[r][idx] ?? "";
      }
    });
    const item = toStagedItem(rowObj, r - 1);
    if (item) items.push(item);
  }

  return items;
}
