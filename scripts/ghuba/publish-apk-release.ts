/**
 * scripts/ghuba/publish-apk-release.ts
 *
 * Uploads the built Ghuba Flutter release APK to AWS S3 (CloudFront-backed)
 * and updates releases/ghuba/latest.json with the exact size & SHA-256 checksum.
 */

import fs from "fs";
import crypto from "crypto";
import path from "path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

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

  const version = "2.2.0";
  const versionCode = 104;
  const releaseDate = new Date().toISOString().slice(0, 10);

  const s3 = new S3Client({
    region,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });

  const arm64Key = `releases/ghuba/v${version}/ghuba-v${version}-arm64.apk`;
  const universalKey = `releases/ghuba/v${version}/ghuba-v${version}-universal.apk`;
  const manifestKey = `releases/ghuba/latest.json`;

  for (const key of [arm64Key, universalKey]) {
    console.log(`Uploading s3://${bucket}/${key} (${sizeMb})...`);
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: apkBuf,
        ContentType: "application/vnd.android.package-archive",
        ContentDisposition: `attachment; filename="Ghuba-v${version}.apk"`,
        CacheControl: "public, max-age=300",
      })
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
      "Unified Grants, Scholarships, Coupons & Sponsored Access with My Benefits & Opportunities screens",
      "Updated Ghuba Amber (#F59E0B) brand theme and dynamic DB Ghuba logo on Home header",
      "Improved Reels media gallery with uncropped BoxFit.contain framing and multi-image horizontal swipe",
      "Checkout coupon & grant/scholarship award code validation with server-verified pricing breakdown",
      "M-Pesa Escrow STK Push, Paystack, Cash on Delivery, Seller Hub & Rider Mode",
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
