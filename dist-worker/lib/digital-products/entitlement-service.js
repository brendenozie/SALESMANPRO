"use strict";
/**
 * lib/digital-products/entitlement-service.ts
 *
 * Server-side Digital Product Entitlement & Private Signed Download Service.
 * Safeguards:
 *   - Strict tenant (companyId) isolation
 *   - Payment verification before entitlement issuance
 *   - Customer ownership verification (userId or normalized email)
 *   - Expiring S3/R2 presigned GET URLs (60s–900s TTL; never exposes permanent private URLs)
 *   - Download count limits & revocation on refund
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.issueDownloadEntitlementsForPaidOrder = issueDownloadEntitlementsForPaidOrder;
exports.revokeEntitlementsForOrder = revokeEntitlementsForOrder;
exports.authorizeAndGenerateSignedDownloadUrl = authorizeAndGenerateSignedDownloadUrl;
exports.listCustomerEntitlements = listCustomerEntitlements;
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
const media_optimizer_1 = require("@/lib/media-optimizer");
function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
}
function sanitizeFilename(fileName) {
    return (fileName || "download").replace(/["\\\r\n]/g, "_").slice(0, 180);
}
/**
 * Issues idempotent download entitlements for all active DigitalProductAssets
 * attached to the purchased listings AFTER server-side payment verification.
 */
async function issueDownloadEntitlementsForPaidOrder(input) {
    if (!input.paymentVerified) {
        throw new Error("PAYMENT_NOT_VERIFIED: Cannot issue digital download entitlements before payment verification.");
    }
    const normalizedEmail = normalizeEmail(input.customerEmail);
    const validListingIds = (input.listingIds || []).filter((id) => /^[0-9a-fA-F]{24}$/.test(id));
    if (!validListingIds.length || !normalizedEmail) {
        return { createdCount: 0, entitlementIds: [] };
    }
    const assets = await prismadb_1.default.digitalProductAsset.findMany({
        where: {
            companyId: input.companyId,
            OR: [
                { listingId: { in: validListingIds } },
                { productId: { in: validListingIds } },
            ],
            isActive: true,
        },
    });
    if (!assets.length) {
        return { createdCount: 0, entitlementIds: [] };
    }
    const expiresAt = input.defaultExpiryDays && input.defaultExpiryDays > 0
        ? new Date(Date.now() + input.defaultExpiryDays * 24 * 60 * 60 * 1000)
        : null;
    const entitlementIds = [];
    for (const asset of assets) {
        const rec = await prismadb_1.default.downloadEntitlement.upsert({
            where: {
                orderId_assetId: {
                    orderId: input.orderId,
                    assetId: asset.id,
                },
            },
            update: {
                status: "ACTIVE",
                revokedAt: null,
                revokedReason: null,
            },
            create: {
                companyId: input.companyId,
                assetId: asset.id,
                listingId: asset.listingId,
                orderId: input.orderId,
                customerEmail: normalizedEmail,
                customerUserId: input.customerUserId && /^[0-9a-fA-F]{24}$/.test(input.customerUserId)
                    ? input.customerUserId
                    : null,
                status: "ACTIVE",
                downloadCount: 0,
                maxDownloads: asset.maxDownloads || 5,
                expiresAt,
                grantSource: input.grantSource || "PURCHASE",
            },
            select: { id: true },
        });
        entitlementIds.push(rec.id);
    }
    return { createdCount: entitlementIds.length, entitlementIds };
}
/**
 * Revokes all download entitlements tied to a refunded or cancelled order.
 */
async function revokeEntitlementsForOrder(companyId, orderId, reason = "ORDER_REFUNDED") {
    const result = await prismadb_1.default.downloadEntitlement.updateMany({
        where: { companyId, orderId },
        data: {
            status: "REVOKED",
            revokedAt: new Date(),
            revokedReason: reason,
        },
    });
    return { revokedCount: result?.count || 0 };
}
/**
 * Verifies tenant scope, customer ownership, active status, expiry, and download limits,
 * then returns a short-lived S3 presigned URL (never exposing the raw private storageKey).
 */
async function authorizeAndGenerateSignedDownloadUrl(params) {
    const reqEmail = normalizeEmail(params.requesterEmail);
    const reqUserId = params.requesterUserId?.trim() || null;
    if (!reqUserId && !reqEmail) {
        return {
            ok: false,
            status: 401,
            code: "UNAUTHENTICATED",
            message: "Authentication required to access digital downloads.",
        };
    }
    if (!/^[0-9a-fA-F]{24}$/.test(params.entitlementId)) {
        return {
            ok: false,
            status: 404,
            code: "NOT_FOUND",
            message: "Download entitlement not found.",
        };
    }
    const entitlement = await prismadb_1.default.downloadEntitlement.findFirst({
        where: {
            id: params.entitlementId,
            companyId: params.companyId,
        },
        include: {
            asset: true,
        },
    });
    if (!entitlement || !entitlement.asset) {
        return {
            ok: false,
            status: 404,
            code: "NOT_FOUND",
            message: "Download entitlement not found for this store.",
        };
    }
    // Ownership check: match userId OR normalized customerEmail
    const ownsByUser = Boolean(reqUserId && entitlement.customerUserId && entitlement.customerUserId === reqUserId);
    const ownsByEmail = Boolean(reqEmail && normalizeEmail(entitlement.customerEmail) === reqEmail);
    if (!ownsByUser && !ownsByEmail) {
        return {
            ok: false,
            status: 403,
            code: "FORBIDDEN_OWNER",
            message: "You are not authorized to download this digital product.",
        };
    }
    if (entitlement.status === "REVOKED") {
        return {
            ok: false,
            status: 403,
            code: "REVOKED",
            message: "Download access has been revoked (e.g. order refunded).",
        };
    }
    if (!entitlement.asset.isActive) {
        return {
            ok: false,
            status: 410,
            code: "ASSET_INACTIVE",
            message: "This digital asset is no longer available.",
        };
    }
    if (entitlement.expiresAt && new Date(entitlement.expiresAt).getTime() <= Date.now()) {
        await prismadb_1.default.downloadEntitlement.update({
            where: { id: entitlement.id },
            data: { status: "EXPIRED" },
        }).catch(() => { });
        return {
            ok: false,
            status: 410,
            code: "EXPIRED",
            message: "Your download link entitlement has expired.",
        };
    }
    const maxDownloads = entitlement.maxDownloads || entitlement.asset.maxDownloads || 5;
    if (entitlement.downloadCount >= maxDownloads || entitlement.status === "EXHAUSTED") {
        return {
            ok: false,
            status: 403,
            code: "DOWNLOAD_LIMIT_REACHED",
            message: `Maximum download limit (${maxDownloads}) has been reached.`,
        };
    }
    // Cap presigned link TTL between 60s and 900s (15 min max)
    const ttlSeconds = Math.min(900, Math.max(60, Number(entitlement.asset.linkTtlSeconds) || 300));
    const safeName = sanitizeFilename(entitlement.asset.fileName);
    const { s3, bucket } = (0, media_optimizer_1.getMediaS3Client)();
    const command = new client_s3_1.GetObjectCommand({
        Bucket: bucket,
        Key: entitlement.asset.storageKey,
        ResponseContentDisposition: `attachment; filename="${safeName}"`,
        ResponseContentType: entitlement.asset.mimeType || "application/octet-stream",
    });
    const downloadUrl = await (0, s3_request_presigner_1.getSignedUrl)(s3, command, { expiresIn: ttlSeconds });
    const nextCount = entitlement.downloadCount + 1;
    const nextStatus = nextCount >= maxDownloads ? "EXHAUSTED" : "ACTIVE";
    const auditEntry = {
        at: new Date().toISOString(),
        ip: params.ip || null,
        userAgent: (params.userAgent || "").slice(0, 160),
        version: entitlement.asset.version || "1.0",
    };
    await prismadb_1.default.downloadEntitlement.update({
        where: { id: entitlement.id },
        data: {
            downloadCount: nextCount,
            status: nextStatus,
            lastDownloadedAt: new Date(),
            downloadLogs: { push: auditEntry },
        },
    });
    return {
        ok: true,
        downloadUrl,
        expiresInSeconds: ttlSeconds,
        fileName: entitlement.asset.fileName,
        mimeType: entitlement.asset.mimeType,
        version: entitlement.asset.version || "1.0",
        remainingDownloads: Math.max(0, maxDownloads - nextCount),
    };
}
/**
 * Lists sanitized customer entitlements for a specific store (never exposes storageKey).
 */
async function listCustomerEntitlements(params) {
    const reqEmail = normalizeEmail(params.requesterEmail);
    const reqUserId = params.requesterUserId?.trim() || null;
    if (!reqUserId && !reqEmail)
        return [];
    const orConditions = [];
    if (reqUserId && /^[0-9a-fA-F]{24}$/.test(reqUserId)) {
        orConditions.push({ customerUserId: reqUserId });
    }
    if (reqEmail) {
        orConditions.push({ customerEmail: reqEmail });
    }
    const rows = await prismadb_1.default.downloadEntitlement.findMany({
        where: {
            companyId: params.companyId,
            OR: orConditions,
        },
        include: {
            asset: {
                select: {
                    id: true,
                    title: true,
                    assetType: true,
                    fileName: true,
                    mimeType: true,
                    fileSizeBytes: true,
                    version: true,
                    isActive: true,
                    // storageKey intentionally omitted!
                },
            },
        },
        orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => ({
        id: r.id,
        orderId: r.orderId,
        listingId: r.listingId,
        status: r.status,
        downloadCount: r.downloadCount,
        maxDownloads: r.maxDownloads,
        remainingDownloads: Math.max(0, (r.maxDownloads || 5) - (r.downloadCount || 0)),
        expiresAt: r.expiresAt,
        lastDownloadedAt: r.lastDownloadedAt,
        createdAt: r.createdAt,
        asset: r.asset,
    }));
}
