/**
 * lib/digital-products/client-upload.ts
 *
 * Shared client helper used by AddToProductMarketModal, AddProductModal, and
 * GhubaQuickListingModal to attach private S3 DigitalProductAsset records
 * immediately after a listing or product is created/updated.
 */

export interface UploadPrivateDigitalAssetsOptions {
  companyId?: string | null;
  listingId?: string | null;
  files: File[];
  title?: string;
  assetType?: string;
  version?: string;
  maxDownloads?: number;
}

function inferAssetType(file: File, fallback = "PDF"): string {
  const name = (file.name || "").toLowerCase();
  const mime = (file.type || "").toLowerCase();
  if (name.endsWith(".epub") || name.endsWith(".mobi")) return "EBOOK";
  if (name.endsWith(".pdf") || mime === "application/pdf") return "PDF";
  if (name.endsWith(".zip") || name.endsWith(".dmg") || name.endsWith(".exe")) return "SOFTWARE";
  if (mime.startsWith("audio/") || /\.(mp3|wav|m4a|flac)$/.test(name)) return "AUDIO";
  if (mime.startsWith("video/") || /\.(mp4|mov|webm)$/.test(name)) return "VIDEO";
  if (/\.(figma|psd|ai|pptx|docx|xlsx|csv)$/.test(name)) return "TEMPLATE";
  return fallback;
}

export async function uploadPrivateDigitalAssets(
  opts: UploadPrivateDigitalAssetsOptions
): Promise<{ uploaded: number; failed: number }> {
  const { companyId, listingId, files, title, assetType, version = "1.0", maxDownloads = 5 } = opts;
  if (!companyId || !listingId || !Array.isArray(files) || files.length === 0) {
    return { uploaded: 0, failed: 0 };
  }

  let uploaded = 0;
  let failed = 0;

  for (const file of files) {
    try {
      const fd = new FormData();
      fd.append("companyId", companyId);
      fd.append("listingId", listingId);
      fd.append("title", title || file.name);
      fd.append("assetType", assetType || inferAssetType(file));
      fd.append("version", version);
      fd.append("maxDownloads", String(maxDownloads));
      fd.append("file", file);

      const res = await fetch("/api/admin/digital-assets", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      if (res.ok) uploaded++;
      else failed++;
    } catch {
      failed++;
    }
  }

  return { uploaded, failed };
}
