/**
 * Zero-Dependency In-Memory PKZip Archive Generator
 * Uses native Node.js 18+ `node:zlib` (crc32, deflateRawSync).
 * Generates standard PKZip 2.0 archives compatible with all OS extractors (Windows, macOS, Linux, Android).
 */

import * as zlib from "node:zlib";

export interface ZipFileInput {
  name: string; // e.g., "reports/Student-John-Doe.pdf"
  content: Buffer | Uint8Array | string;
  date?: Date;
}

/**
 * Encodes DOS date & time format for PKZip headers
 */
function dosDateTime(d: Date = new Date()): { time: number; date: number } {
  const time =
    ((d.getHours() & 0x1f) << 11) |
    ((d.getMinutes() & 0x3f) << 5) |
    ((Math.floor(d.getSeconds() / 2)) & 0x1f);

  const year = Math.max(1980, d.getFullYear());
  const date =
    (((year - 1980) & 0x7f) << 9) |
    (((d.getMonth() + 1) & 0x0f) << 5) |
    (d.getDate() & 0x1f);

  return { time, date };
}

/**
 * Creates a standard PKZIP archive buffer from a list of files in memory
 */
export function createZipArchive(files: ZipFileInput[]): Buffer {
  const localHeaders: Buffer[] = [];
  const centralHeaders: Buffer[] = [];
  let currentOffset = 0;

  for (const file of files) {
    const cleanPath = file.name.replace(/\\/g, "/").replace(/^\/+/, "");
    const filenameBuf = Buffer.from(cleanPath, "utf-8");
    const rawContent = Buffer.isBuffer(file.content)
      ? file.content
      : typeof file.content === "string"
      ? Buffer.from(file.content, "utf-8")
      : Buffer.from(file.content);

    const crc = (zlib as any).crc32 ? (zlib as any).crc32(rawContent) : 0;
    const compressed = zlib.deflateRawSync(rawContent, { level: 6 });
    const { time, date } = dosDateTime(file.date || new Date());

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30 + filenameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local header signature
    localHeader.writeUInt16LE(20, 4); // Version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // Flags: bit 11 = UTF-8 filename
    localHeader.writeUInt16LE(8, 8); // Compression method: 8 (Deflate)
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawContent.length, 22);
    localHeader.writeUInt16LE(filenameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length
    filenameBuf.copy(localHeader, 30);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46 + filenameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central header signature
    centralHeader.writeUInt16LE(20, 4); // Version made by (2.0)
    centralHeader.writeUInt16LE(20, 6); // Version needed (2.0)
    centralHeader.writeUInt16LE(0x0800, 8); // Flags: UTF-8
    centralHeader.writeUInt16LE(8, 10); // Compression method: Deflate
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawContent.length, 24);
    centralHeader.writeUInt16LE(filenameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra field length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number
    centralHeader.writeUInt16LE(0, 36); // Internal file attributes
    centralHeader.writeUInt32LE(0x81a40000, 38); // External file attributes (regular file rw-r--r--)
    centralHeader.writeUInt32LE(currentOffset, 42); // Offset of local header
    filenameBuf.copy(centralHeader, 46);

    localHeaders.push(localHeader, compressed);
    centralHeaders.push(centralHeader);

    currentOffset += localHeader.length + compressed.length;
  }

  const centralDirOffset = currentOffset;
  let centralDirSize = 0;
  for (const ch of centralHeaders) {
    centralDirSize += ch.length;
  }

  // End of Central Directory Record (22 bytes)
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0); // EOCD signature
  endRecord.writeUInt16LE(0, 4); // Number of this disk
  endRecord.writeUInt16LE(0, 6); // Disk where central directory starts
  endRecord.writeUInt16LE(files.length, 8); // Entries on this disk
  endRecord.writeUInt16LE(files.length, 10); // Total entries
  endRecord.writeUInt32LE(centralDirSize, 12); // Central directory size
  endRecord.writeUInt32LE(centralDirOffset, 16); // Central directory offset
  endRecord.writeUInt16LE(0, 20); // ZIP comment length

  return Buffer.concat([...localHeaders, ...centralHeaders, endRecord]);
}
