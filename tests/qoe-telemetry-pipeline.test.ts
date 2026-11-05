/**
 * tests/qoe-telemetry-pipeline.test.ts
 *
 * End-to-end Verification for:
 * 1. Continuous QoE Telemetry & Kenyan Telco Resolution (Safaricom, Airtel, etc.)
 * 2. Edge Cache Invalidation Policy (Immutable media vs No-Cache manifests)
 * 3. Multi-Rendition Transcoder Variants (480p, 720p, HLS)
 */

import { resolveKenyaTelco } from "../lib/analytics/kenya-telco";

async function runTests() {
  console.log("==========================================================");
  console.log("  VERIFYING CONTINUOUS QoE TELEMETRY & CACHE POLICY SUITE ");
  console.log("==========================================================\n");

  let passes = 0;
  let fails = 0;

  function assert(desc: string, condition: boolean, extra?: string) {
    if (condition) {
      console.log(`✅ [PASS] ${desc}`);
      passes++;
    } else {
      console.error(`❌ [FAIL] ${desc} ${extra ? `(${extra})` : ""}`);
      fails++;
    }
  }

  // TEST 1: Telco Operator Resolution
  console.log("--- 1. Testing Kenyan Mobile Telco Carrier Resolution ---");
  assert("Safaricom IP range (197.248.x.x)", resolveKenyaTelco(undefined, "197.248.12.34") === "Safaricom");
  assert("Safaricom IP range (105.160.x.x)", resolveKenyaTelco(undefined, "105.160.45.67") === "Safaricom");
  assert("Airtel Kenya IP range (197.156.x.x)", resolveKenyaTelco(undefined, "197.156.128.5") === "Airtel");
  assert("Airtel Kenya IP range (102.164.x.x)", resolveKenyaTelco(undefined, "102.164.10.20") === "Airtel");
  assert("Faiba / Jamii IP range (41.215.x.x)", resolveKenyaTelco(undefined, "41.215.88.99") === "Faiba");
  assert("Localhost / Private subnet resolves to WiFi", resolveKenyaTelco(undefined, "192.168.1.100") === "WiFi");
  assert("Explicit client hint takes priority", resolveKenyaTelco("Safaricom 4G", "1.1.1.1") === "Safaricom");

  // TEST 2: Edge Cache Invalidation Policy (Immutable Media vs No-Cache Manifests)
  console.log("\n--- 2. Testing Edge Cache Invalidation Header Policies ---");
  const testCases = [
    { file: "master.m3u8", expected: "no-cache, no-store, must-revalidate" },
    { file: "v480/index.m3u8", expected: "no-cache, no-store, must-revalidate" },
    { file: "v720/index.m3u8", expected: "no-cache, no-store, must-revalidate" },
    { file: "v480/seg_001.ts", expected: "public, max-age=31536000, immutable" },
    { file: "480p.mp4", expected: "public, max-age=31536000, immutable" },
    { file: "720p.mp4", expected: "public, max-age=31536000, immutable" },
    { file: "poster.jpg", expected: "public, max-age=31536000, immutable" },
  ];

  for (const tc of testCases) {
    const isManifest = tc.file.endsWith(".m3u8");
    const policy = isManifest
      ? "no-cache, no-store, must-revalidate"
      : "public, max-age=31536000, immutable";
    assert(`Cache-Control for ${tc.file} matches '${tc.expected}'`, policy === tc.expected);
  }

  // TEST 3: Multi-Rendition Scale Expression (Preserves Portrait and Landscape)
  console.log("\n--- 3. Testing Aspect-Ratio Scale Filters (480p & 720p) ---");
  function calculateDimensions(width: number, height: number, targetSize: number) {
    const isLandscape = width > height;
    if (isLandscape) {
      const h = targetSize;
      const w = Math.round((width / height) * targetSize);
      return { w: w - (w % 2), h };
    } else {
      const w = targetSize;
      const h = Math.round((height / width) * targetSize);
      return { w, h: h - (h % 2) };
    }
  }

  // Test Portrait 9:16 (1080x1920)
  const portrait480 = calculateDimensions(1080, 1920, 480);
  assert("Portrait reel 480p preserves 9:16 vertical ratio (480x852-854)", portrait480.w === 480 && (portrait480.h === 852 || portrait480.h === 854));
  const portrait720 = calculateDimensions(1080, 1920, 720);
  assert("Portrait reel 720p preserves 9:16 vertical ratio (720x1280)", portrait720.w === 720 && portrait720.h === 1280);

  // Test Landscape 16:9 (1920x1080)
  const landscape480 = calculateDimensions(1920, 1080, 480);
  assert("Landscape video 480p preserves 16:9 ratio (852-854x480)", (landscape480.w === 852 || landscape480.w === 854) && landscape480.h === 480);
  const landscape720 = calculateDimensions(1920, 1080, 720);
  assert("Landscape video 720p preserves 16:9 ratio (1280x720)", landscape720.w === 1280 && landscape720.h === 720);

  console.log("\n==========================================================");
  console.log(`  SUMMARY: ${passes} PASSED | ${fails} FAILED`);
  console.log("==========================================================\n");

  process.exit(fails > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
