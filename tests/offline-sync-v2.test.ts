import assert from "node:assert/strict";
import {
  signOfflineGrantV2,
  verifyOfflineGrantToken,
  getOfflineGrantPublicKeyInfo,
  resolvePermittedOfflineActions,
} from "../lib/sync/offlineGrantService";

async function main() {
  console.log("=== Cloud Sync v2 & Ed25519 Offline Grant Verification ===");

  const pubInfo = getOfflineGrantPublicKeyInfo();
  assert.ok(pubInfo.keyId.startsWith("ed25519_"), "keyId must have ed25519_ prefix");
  assert.ok(pubInfo.publicKeyPem.includes("BEGIN PUBLIC KEY"), "PEM public key must be valid SPKI");
  assert.ok(pubInfo.publicKeySpkiBase64.length > 32, "SPKI base64 must be non-empty");
  console.log("  ✓ [PASS] Ed25519 SPKI public key generation & export");

  // 1. Sign v2 grant with SUPER_ADMIN -> must downgrade to ADMIN offline
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 168 * 3600 * 1000).toISOString();
  const signed = signOfflineGrantV2({
    grantId: "grant_test_v2",
    companyId: "comp_123",
    storeId: "store_123",
    deviceId: "WPF_TEST001",
    userId: "user_1",
    role: "SUPER_ADMIN",
    permittedOfflineActions: resolvePermittedOfflineActions("ADMIN"),
    offlineStockPolicy: "CONTROLLED",
    offlineAllowanceBuffer: 5,
    maxDiscountPercent: 100,
    receiptPrefix: "OFF-MAIN-001",
    issuedAt: now.toISOString(),
    expiresAt,
    policyVersion: 2,
  });

  assert.equal(signed.algorithm, "EdDSA");
  assert.equal(signed.payload.role, "ADMIN", "SUPER_ADMIN must be downgraded to ADMIN offline");
  assert.equal(signed.payload.offlineOrderRetentionDays, 90, "Default retention must be 90 days");

  const verified = verifyOfflineGrantToken(signed.token);
  assert.equal(verified.valid, true, "Valid Ed25519 token must verify");
  assert.equal(verified.payload?.role, "ADMIN");
  console.log("  ✓ [PASS] Ed25519 grant signing, verification & SUPER_ADMIN downgrade");

  // 2. Tamper test
  const parts = signed.token.split(".");
  const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -4)}AAAA`;
  const tamperRes = verifyOfflineGrantToken(tampered);
  assert.equal(tamperRes.valid, false, "Tampered Ed25519 signature must fail");
  console.log("  ✓ [PASS] Tampered Ed25519 signature rejected");

  console.log("\nALL SYNC V2 / ED25519 TESTS PASSED!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
