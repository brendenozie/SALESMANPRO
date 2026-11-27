/**
 * scripts/ghuba/publish-apk-release.ts
 *
 * Uploads the built Ghuba Flutter release APK to AWS S3 (CloudFront-backed)
 * and updates releases/ghuba/latest.json with the exact size & SHA-256 checksum.
 */

import fs from "fs";
import crypto from "crypto";
import path from "path";
import {
  S3Client,
  PutObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";

async function uploadMultipart(
  s3: S3Client,
  bucket: string,
  key: string,
  body: Buffer,
  contentType: string,
  contentDisposition: string,
  cacheControl: string
) {
  const partSize = 5 * 1024 * 1024; // 5 MB minimum S3 part size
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
            }),
            { abortSignal: AbortSignal.timeout(120_000) }
          );
          break;
        } catch (partErr) {
          if (attempt === 10) throw partErr;
          const waitSec = attempt * 3;
          console.log(`  Part ${partNumber} attempt ${attempt} failed/timed out, retrying in ${waitSec}s...`);
          await new Promise((r) => setTimeout(r, waitSec * 1000));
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
    await s3.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId })).catch(() => { });
    throw err;
  }
}

function loadEnvFile(envPath: string) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnvFile(path.resolve(process.cwd(), ".env"));

  const apkPath =
    process.env.GHUBA_APK_LOCAL_PATH ||
    "C:\\Users\\Brenden\\Desktop\\online\\App\\ONLINE_APP\\ghuba\\build\\app\\outputs\\flutter-apk\\app-release.apk";

  if (!fs.existsSync(apkPath)) {
    throw new Error(`APK not found at ${apkPath}`);
  }

  const bucket = process.env.AWS_BUCKET_NAME || process.env.S3_BUCKET_NAME;
  const region = process.env.AWS_REGION || "us-east-1";
  const cfDomain = (process.env.CLOUDFRONT_DOMAIN || "dozi4r4ug9739.cloudfront.net")
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");

  if (!bucket || !process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    throw new Error("Missing AWS S3 credentials or bucket name in .env");
  }

  const apkBuf = fs.readFileSync(apkPath);
  const sha256 = crypto.createHash("sha256").update(apkBuf).digest("hex");
  const sizeBytes = apkBuf.length;
  const sizeMb = `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;

  const version = "2.2.6";
  const versionCode = 110;
  const releaseDate = new Date().toISOString().slice(0, 10);

  const s3 = new S3Client({
    region,
    maxAttempts: 5,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  const arm64Key = `releases/ghuba/v${version}/ghuba-v${version}-arm64.apk`;
  const universalKey = `releases/ghuba/v${version}/ghuba-v${version}-universal.apk`;
  const manifestKey = `releases/ghuba/latest.json`;

  const keysToUpload =
    process.env.ONLY_UNIVERSAL === "1" || process.env.SKIP_ARM64 === "1"
      ? [universalKey]
      : [arm64Key, universalKey];

  for (const key of keysToUpload) {
    console.log(`Uploading s3://${bucket}/${key} (${sizeMb}) via multipart...`);
    await uploadMultipart(
      s3,
      bucket,
      key,
      apkBuf,
      "application/vnd.android.package-archive",
      `attachment; filename="Ghuba-v${version}.apk"`,
      "public, max-age=300"
    );
  }

  const manifest = {
    appName: "Ghuba",
    packageId: "ke.co.tulivuapps.ghuba",
    version,
    versionCode,
    minSupportedVersionCode: 100,
    releaseDate,
    minAndroidVersion: "Android 7.0+ (API 24)",
    arm64Url: `https://${cfDomain}/${arm64Key}`,
    universalUrl: `https://${cfDomain}/${universalKey}`,
    arm64SizeBytes: sizeBytes,
    universalSizeBytes: sizeBytes,
    arm64SizeLabel: sizeMb,
    universalSizeLabel: sizeMb,
    arm64Sha256: sha256,
    universalSha256: sha256,
    releaseNotes: [
      "Added Store Payments & Disbursements tab in Seller Hub to track all store payments and request Super Admin payouts",
      "Fixed chip label readability across selected and unselected states in Light and Dark modes",
      "Translucent frosted-glass floating bottom navbar with high-contrast active tab & pill styling in Light and Dark modes",
      "Updated SalesmanPro handoff to open store admin directly (/admin/<storeSlug>/) and direct SalesmanPro APK download",
      "Fixed Seller Studio photo/video S3 upload, inline validation, and step navigation",
      "Fixed Reels Quick Buy Confirm & Pay visibility above navbar and multi-image horizontal swiping",
      "New 3-step Seller Listing Studio with cover photo selector, searchable Make/Model pickers, and live buyer card preview",
    ],
  };

  console.log(`Uploading s3://${bucket}/${manifestKey}...`);
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: manifestKey,
      Body: JSON.stringify(manifest, null, 2),
      ContentType: "application/json",
      CacheControl: "public, max-age=300",
    })
  );

  console.log("✅ PUBLISHED_OK");
  console.log(JSON.stringify({ version, sizeMb, sha256, arm64Url: manifest.arm64Url, manifestUrl: `https://${cfDomain}/${manifestKey}` }, null, 2));
}

main().catch((err) => {
  console.error("❌ Publish failed:", err);
  process.exit(1);
});
