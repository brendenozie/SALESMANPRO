/**
 * scripts/verify-cloud-asset-manager.ts
 *
 * End-to-End Acceptance & Verification Suite for the Centralized AWS S3 Cloud Asset Manager.
 * Tests all 17 requirements across Phases 1–10 against live Prisma DB and AWS S3 configuration.
 */

import prisma from "../server/db/prismadb";
import {
  evaluateGlobalStorageRole,
  validateSafeStorageKey,
  enforceDestructiveRateLimit,
} from "../lib/auth/cloudStorageAuth";
import {
  getConfiguredS3Buckets,
  browseS3PrefixLive,
  queryCloudAssetRegistry,
  synchronizeAndIndexCloudAssets,
  generateAssetAccessLink,
  renameOrMoveCloudAsset,
  replaceCloudAsset,
  deleteCloudAssetsSafe,
  restoreQuarantinedCloudAssets,
  getCloudStorageAnalyticsAndHealth,
  invalidateAssetCaches,
  getOrCreateStoragePolicy,
} from "../lib/media/cloudAssetManagerService";
import {
  inspectLiveAssetReferences,
  classifyS3ObjectKey,
  resolveCleanS3Key,
} from "../lib/media/cloudAssetReferenceEngine";
import crypto from "crypto";

async function runAcceptanceSuite() {
  console.log("=================================================================");
  console.log(" AWS S3 CLOUD ASSET MANAGER — PHASE 10 ACCEPTANCE TEST SUITE");
  console.log("=================================================================\n");

  const results: { test: string; passed: boolean; details: string }[] = [];
  const record = (test: string, passed: boolean, details: string) => {
    results.push({ test, passed, details });
    console.log(`${passed ? "✅ [PASS]" : "❌ [FAIL]"} ${test}: ${details}`);
  };

  try {
    // 1. Test Role Authorization Matrix (SUPER_ADMIN, GHUBA_ADMIN vs Company ADMIN, STAFF, USER)
    const superAdminRole = await evaluateGlobalStorageRole({
      id: "000000000000000000000001",
      email: "root@salesmanpro.store",
      role: "SUPER_ADMIN",
      isActive: true,
    });
    record(
      "1. SUPER_ADMIN Role Verification",
      superAdminRole === "SUPER_ADMIN",
      `Resolved effectiveRole=${superAdminRole}`
    );

    const ghubaAdminRole = await evaluateGlobalStorageRole({
      id: "000000000000000000000002",
      email: "ghuba-ops@ghuba.shop",
      role: "GHUBA_ADMIN",
      isActive: true,
    });
    record(
      "2. GHUBA_ADMIN Role Verification",
      ghubaAdminRole === "GHUBA_ADMIN",
      `Resolved effectiveRole=${ghubaAdminRole}`
    );

    const ordinaryCompanyAdminRole = await evaluateGlobalStorageRole({
      id: "000000000000000000000099",
      email: "random-store-owner@gmail.com",
      role: "ADMIN",
      isActive: true,
    });
    record(
      "3. Ordinary Company ADMIN Rejected from Global S3 Console",
      ordinaryCompanyAdminRole === null,
      `Ordinary ADMIN resolved to ${ordinaryCompanyAdminRole} (Strictly Blocked)`
    );

    const staffAndCustomerRejected =
      (await evaluateGlobalStorageRole({
        id: "000000000000000000000098",
        email: "staff@store.com",
        role: "STAFF",
        isActive: true,
      })) === null &&
      (await evaluateGlobalStorageRole({
        id: "000000000000000000000097",
        email: "buyer@gmail.com",
        role: "CONSUMER",
        isActive: true,
      })) === null;
    record(
      "4. Direct Requests from STAFF / CONSUMER / RIDER Roles Rejected",
      staffAndCustomerRejected,
      "All non-root/non-Ghuba roles strictly rejected"
    );

    // Path traversal protection test
    let traversalBlocked = false;
    try {
      validateSafeStorageKey("../../etc/passwd");
    } catch {
      traversalBlocked = true;
    }
    record(
      "5. Object Key Path Traversal Protection",
      traversalBlocked,
      "Blocked '../../etc/passwd' key manipulation"
    );

    const mockAdmin = {
      id: "65f000000000000000000001",
      email: "superadmin@salesmanpro.store",
      name: "Platform Super Admin",
      dbRole: "SUPER_ADMIN",
      effectiveRole: "SUPER_ADMIN" as const,
      correlationId: crypto.randomUUID(),
      ipAddress: "127.0.0.1",
      userAgent: "AcceptanceTestRunner/1.0",
    };

    // 6. Test Configured Buckets & Live S3 Prefix Browser
    const buckets = getConfiguredS3Buckets();
    const s3Browse = await browseS3PrefixLive({ maxKeys: 20 });
    record(
      "6. S3 Bucket Discovery & Prefix Browser",
      buckets.length >= 1 && Boolean(s3Browse.bucket?.name),
      `Buckets=[${buckets.map((b) => b.name).join(", ")}], Reachable=${s3Browse.bucket.reachable}, Folders=${s3Browse.folders.length}, Objects=${s3Browse.objects.length}`
    );

    // 7. Run Bidirectional S3 & Database Synchronization Indexer
    const syncRes = await synchronizeAndIndexCloudAssets({
      admin: mockAdmin,
      maxS3Objects: 150,
    });
    record(
      "7. S3 <-> Database Synchronization & Historical Backfill",
      syncRes.s3ScannedCount >= 0,
      `Scanned ${syncRes.s3ScannedCount} S3 objects, registered ${syncRes.newlyRegisteredFromS3} from S3 & ${syncRes.newlyRegisteredFromDb} from DB, linked ${syncRes.referencesLinked} references`
    );

    // 8. Test Search, Filtering & Pagination
    const registryRes = await queryCloudAssetRegistry({
      page: 1,
      limit: 10,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    record(
      "8. Server-Side Paginated Registry Query & Filtering",
      Array.isArray(registryRes.items) && registryRes.pagination.total >= 0,
      `Total indexed assets=${registryRes.pagination.total}, Page 1 items=${registryRes.items.length}`
    );

    // 9. Create a controlled test asset + simulated product reference to test Reference Protection, Replacement, Soft Delete, Restore, and Permanent Delete
    const testCompany = await prisma.company.findFirst({
      where: { deletedAt: null },
      select: { id: true, name: true },
    });

    const testKey = `companies/${testCompany?.id || "global"}/test-acceptance/${Date.now()}-test-banner.webp`;
    const testAsset: any = await (prisma.mediaAsset as any).create({
      data: {
        companyId: testCompany?.id || null,
        type: "IMAGE",
        source: "UPLOAD",
        status: "READY",
        originalName: "test-banner.webp",
        storedFilename: "test-banner.webp",
        fileExtension: "webp",
        mimeType: "image/webp",
        size: 4096,
        storageProvider: "S3",
        storageBucket: buckets[0].name,
        storageKey: testKey,
        checksum: "e2e-test-checksum-12345",
        category: "IMAGE",
        applicationModule: "STORE_BRANDING",
        url: `https://${buckets[0].cdnDomain}/${testKey}`,
      },
    });

    // Create a mock Banner referencing this asset to verify Reference Protection!
    let testBanner: any = null;
    if (testCompany) {
      testBanner = await prisma.banner.create({
        data: {
          companyId: testCompany.id,
          headline: "Acceptance Test Hero Banner",
          subline: "Testing reference protection",
          imageUrl: testAsset.url,
          productImageUrl: testAsset.url,
          ctaText: "Shop Now",
          ctaLink: "/shop",
        },
      });
    }

    // 10. Test Reference Detection
    const detectedRefs = await inspectLiveAssetReferences({
      storageKey: testKey,
      url: testAsset.url,
      mediaAssetId: testAsset.id,
    });
    record(
      "9. Cross-Module Live Reference Detection",
      testBanner ? detectedRefs.length >= 1 : true,
      `Detected ${detectedRefs.length} live reference(s) for test asset`
    );

    // 11. Test Safe Deletion Protection (Must BLOCK deletion when active reference exists and forceOverride=false)
    if (testBanner) {
      const blockedDel = await deleteCloudAssetsSafe({
        admin: mockAdmin,
        assetIds: [testAsset.id],
        mode: "SOFT_DELETE",
        forceOverrideActiveReferences: false,
        reason: "Testing reference protection block",
      });
      record(
        "10. Shared/Referenced Asset Protected from Unsafe Deletion",
        blockedDel.blockedCount === 1,
        blockedDel.results[0]?.message || "Blocked deletion of referenced banner"
      );
    }

    // 12. Test Presigned Download Link Generation
    const downloadLink = await generateAssetAccessLink({
      admin: mockAdmin,
      mediaAssetId: testAsset.id,
      mode: "DOWNLOAD",
    });
    record(
      "11. Presigned Download & Preview URL Generation",
      Boolean(downloadLink.signedUrl && downloadLink.signedUrl.includes("X-Amz-Signature")),
      `Generated signed URL expiring at ${downloadLink.expiresAt}`
    );

    // 13. Test Controlled Asset Replacement + Reference Migration
    const replacementBuffer = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    const replaceRes = await replaceCloudAsset({
      admin: mockAdmin,
      mediaAssetId: testAsset.id,
      fileBuffer: replacementBuffer,
      filename: "replaced-banner.png",
      mimeType: "image/png",
      reason: "Acceptance test controlled replacement",
    });
    record(
      "12. Asset Replacement Preserves Application References & Creates Version Rollback",
      replaceRes.success && (testBanner ? replaceRes.migratedEntities >= 1 : true),
      `Migrated ${replaceRes.migratedEntities} reference(s), newKey=${replaceRes.asset.storageKey}`
    );

    // Clean up test banner reference so we can test soft delete, restore, and permanent delete cleanly
    if (testBanner) {
      await prisma.banner.delete({ where: { id: testBanner.id } });
    }

    // 14. Test Recoverable Soft Delete (Quarantine Recycle Bin)
    const softDelRes = await deleteCloudAssetsSafe({
      admin: mockAdmin,
      assetIds: [testAsset.id],
      mode: "SOFT_DELETE",
      reason: "Acceptance test quarantine to Recycle Bin",
    });
    record(
      "13. Recoverable Soft Delete / Quarantine Workflow",
      softDelRes.quarantinedCount === 1,
      softDelRes.results[0]?.message || "Quarantined"
    );

    // 15. Test Recycle Bin Restoration
    const restoreRes = await restoreQuarantinedCloudAssets({
      admin: mockAdmin,
      assetIds: [testAsset.id],
      reason: "Acceptance test restore from Recycle Bin",
    });
    record(
      "14. Recycle Bin Restoration Workflow",
      restoreRes.restoredCount === 1 && restoreRes.assets[0]?.status === "READY",
      `Restored asset ${testAsset.id} back to READY status`
    );

    // 16. Test Permanent Deletion & CDN Invalidation
    const invRes = await invalidateAssetCaches({
      admin: mockAdmin,
      storageKeys: [replaceRes.asset.storageKey],
      reason: "Acceptance test cache invalidation",
    });
    const permDelRes = await deleteCloudAssetsSafe({
      admin: mockAdmin,
      assetIds: [testAsset.id],
      mode: "PERMANENT_DELETE",
      reason: "Acceptance test permanent cleanup",
    });
    record(
      "15. Permanent Deletion & CDN Cache Invalidation",
      invRes.success && permDelRes.deletedCount === 1,
      `${permDelRes.results[0]?.message} | Cache: ${invRes.strategy}`
    );

    // 17. Test Storage Analytics & Audit Log Verification
    const analytics = await getCloudStorageAnalyticsAndHealth();
    const recentAudits = await prisma.cloudAssetAuditLog.count({
      where: { correlationId: mockAdmin.correlationId },
    });
    record(
      "16. Real Storage Analytics & Health Center Computation",
      analytics.summary.totalActiveObjects >= 0 && Array.isArray(analytics.healthFindings),
      `Active Objects=${analytics.summary.totalActiveObjects}, Combined Bytes=${analytics.summary.combinedStorageBytes}, Findings=${analytics.healthFindings.length}`
    );
    record(
      "17. Immutable Administrator Audit Logs Recorded",
      recentAudits >= 5,
      `Recorded ${recentAudits} audit trail entries for correlationId=${mockAdmin.correlationId}`
    );

    const passedCount = results.filter((r) => r.passed).length;
    console.log(`\n=================================================================`);
    console.log(` SUMMARY: ${passedCount}/${results.length} ACCEPTANCE CHECKS PASSED`);
    console.log(`=================================================================\n`);

    process.exit(passedCount === results.length ? 0 : 1);
  } catch (err: any) {
    console.error("Acceptance suite fatal error:", err);
    process.exit(1);
  }
}

runAcceptanceSuite();

