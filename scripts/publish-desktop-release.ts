/**
 * scripts/publish-desktop-release.ts
 *
 * Standard SalesmanPro Desktop Release Publisher:
 * 1. Copies the built win-x64 artifacts & OfflineUSB ZIP into public/download-desktop/
 * 2. Uploads SalesmanProDesktop-<version>-win-x64-OfflineUSB.zip to AWS S3 (CloudFront-backed)
 *    using resilient 5 MB multipart upload.
 * 3. Updates DESKTOP_BUNDLE_VERSION and download filenames in:
 *    - app/api/download-desktop/route.ts
 *    - app/dashboards/page.tsx
 *    - app/download-desktop/page.tsx
 *
 * Usage:
 *   npm run desktop:publish -- --version 2.7.7
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";

function getArgValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  const eqArg = process.argv.find((a) => a.startsWith(`${flag}=`));
  return eqArg ? eqArg.split("=").slice(1).join("=").trim() : null;
}

async function uploadMultipart(
  s3: S3Client,
  bucket: string,
  key: string,
  body: Buffer,
  contentType: string,
  contentDisposition: string,
  cacheControl: string
) {
  const partSize = 5 * 1024 * 1024;
  const { UploadId } = await s3.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ContentDisposition: contentDisposition,
      CacheControl: cacheControl,
    })
  );
  if (!UploadId) throw new Error("Failed to initiate S3 multipart upload");

  const parts: { ETag: string; PartNumber: number }[] = [];
  const totalParts = Math.ceil(body.length / partSize);

  try {
    for (let i = 0; i < totalParts; i++) {
      const start = i * partSize;
      const end = Math.min(start + partSize, body.length);
      const chunk = body.subarray(start, end);
      const partNumber = i + 1;
      console.log(`  Uploading part ${partNumber}/${totalParts} (${(chunk.length / (1024 * 1024)).toFixed(1)} MB)...`);
      let res;
      for (let attempt = 1; attempt <= 10; attempt++) {
        try {
          res = await s3.send(
            new UploadPartCommand({
              Bucket: bucket,
              Key: key,
              UploadId,
              PartNumber: partNumber,
              Body: chunk,
            })
          );
          break;
        } catch (err: any) {
          console.warn(`  Part ${partNumber} attempt ${attempt} failed: ${err?.message || err}`);
          if (attempt === 10) throw err;
          await new Promise((r) => setTimeout(r, 2000 * attempt));
        }
      }
      if (!res?.ETag) throw new Error(`Missing ETag for part ${partNumber}`);
      parts.push({ ETag: res.ETag, PartNumber: partNumber });
    }

    await s3.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        UploadId,
        MultipartUpload: { Parts: parts },
      })
    );
  } catch (err) {
    await s3.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId })).catch(() => {});
    throw err;
  }
}

function copyDirSync(src: string, dest: string) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function updateVersionInFile(filePath: string, replacer: (content: string) => string) {
  if (!fs.existsSync(filePath)) return;
  const original = fs.readFileSync(filePath, "utf8");
  const updated = replacer(original);
  if (updated !== original) {
    fs.writeFileSync(filePath, updated, "utf8");
    console.log(`Updated ${path.relative(process.cwd(), filePath)}`);
  }
}

async function main() {
  const desktopRepo =
    getArgValue("--desktop-repo") ||
    process.env.SALESMANPRO_DESKTOP_REPO ||
    "C:\\Users\\Brenden\\source\\repos\\SalesmanProDesktop";

  const publishDir = path.join(desktopRepo, "artifacts", "publish-win-x64");
  const manifestPath = path.join(publishDir, "manifest.json");

  let version = getArgValue("--version");
  if (!version && fs.existsSync(manifestPath)) {
    const rawManifest = fs.readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, "");
    const manifest = JSON.parse(rawManifest);
    version = manifest.desktopAppVersion;
  }
  if (!version) {
    throw new Error("Version not provided (--version X.Y.Z) and manifest.json not found.");
  }

  const zipName = `SalesmanProDesktop-${version}-win-x64-OfflineUSB.zip`;
  const zipPath = path.join(desktopRepo, "artifacts", "releases", zipName);
  if (!fs.existsSync(zipPath)) {
    throw new Error(`Desktop release ZIP not found at ${zipPath}. Run build-release.ps1 first.`);
  }

  // 1. Sync public/download-desktop/
  const publicDesktopDir = path.join(process.cwd(), "public", "download-desktop");
  if (fs.existsSync(publishDir)) {
    copyDirSync(publishDir, publicDesktopDir);
  }
  fs.copyFileSync(zipPath, path.join(publicDesktopDir, zipName));
  console.log(`Synced v${version} artifacts to public/download-desktop/`);

  // 2. Upload ZIP to S3
  const bucket = process.env.AS3_BUCKET_NAME || process.env.S3_BUCKET_NAME || "tulivuappsbucket";
  const region = process.env.AREGION || process.env.AWS_REGION || "eu-north-1";
  const accessKeyId = process.env.AACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.ASECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || "";
  const cdnDomain = (process.env.NEXT_PUBLIC_CDN_URL || `${bucket}.s3.${region}.amazonaws.com`)
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");

  if (!accessKeyId || !secretAccessKey) {
    throw new Error("Missing AWS credentials (AACCESS_KEY_ID / ASECRET_ACCESS_KEY).");
  }

  const s3 = new S3Client({ region, credentials: { accessKeyId, secretAccessKey } });
  const s3Key = `downloads/desktop/${zipName}`;
  const body = fs.readFileSync(zipPath);
  const sizeMb = (body.length / (1024 * 1024)).toFixed(0);

  console.log(`Uploading ${zipName} (${(body.length / (1024 * 1024)).toFixed(2)} MB) to s3://${bucket}/${s3Key}...`);
  await uploadMultipart(
    s3,
    bucket,
    s3Key,
    body,
    "application/zip",
    `attachment; filename="${zipName}"`,
    "public, max-age=31536000, immutable"
  );
  console.log(`S3 upload complete: https://${cdnDomain}/${s3Key}`);

  // 3. Update web download route & pages
  const shortVersion = version.split(".").slice(0, 2).join(".");
  updateVersionInFile(path.join(process.cwd(), "app", "api", "download-desktop", "route.ts"), (src) =>
    src.replace(/const DESKTOP_BUNDLE_VERSION = "[^"]+";/, `const DESKTOP_BUNDLE_VERSION = "${version}";`)
  );

  updateVersionInFile(path.join(process.cwd(), "app", "dashboards", "page.tsx"), (src) =>
    src
      .replace(/SalesmanProDesktop-[0-9.]+-win-x64-OfflineUSB\.zip/g, zipName)
      .replace(/SalesmanPro Desktop v[0-9.]+/g, `SalesmanPro Desktop v${version}`)
      .replace(/Download Desktop v[0-9.]+/g, `Download Desktop v${shortVersion}`)
  );

  updateVersionInFile(path.join(process.cwd(), "app", "download-desktop", "page.tsx"), (src) =>
    src
      .replace(/SalesmanProDesktop-[0-9.]+-win-x64-OfflineUSB\.zip/g, zipName)
      .replace(/Download Windows x64 Package \(v[0-9.]+ • ~[0-9]+ MB\)/g, `Download Windows x64 Package (v${version} • ~${sizeMb} MB)`)
  );

  console.log(`Desktop release v${version} published and all links updated.`);
}

main().catch((err) => {
  console.error("[publish-desktop-release] Failed:", err);
  process.exit(1);
});
