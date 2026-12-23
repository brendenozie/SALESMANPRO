/**
 * app/api/admin/digital-assets/route.ts
 *
 * Tenant-isolated Admin API for managing private S3 DigitalProductAsset files
 * (e-books, PDFs, templates, software, audio, video, course materials, artwork)
 * attached to any store's marketplace listings.
 */

import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { canAccessCompanyAdmin } from "@/lib/auth/authorization";
import { getMediaS3Client } from "@/lib/media-optimizer";

const ALLOWED_TYPES = new Set([
  "EBOOK",
  "PDF",
  "TEMPLATE",
  "SOFTWARE",
  "AUDIO",
  "VIDEO",
  "COURSE_MATERIAL",
  "ARTWORK",
  "OTHER",
]);

const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB safety ceiling

async function authorizeCompanyAdmin(companyId: string) {
  const session = await getAuthSession();
  const user = session?.user as any;
  if (!user?.id) return { ok: false as const, status: 401, error: "Unauthorized" };
  if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
    return { ok: false as const, status: 400, error: "Valid companyId required" };
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, userId: true },
  });
  if (!company) return { ok: false as const, status: 404, error: "Store not found" };

  const staff = await prisma.staffProfile
    .findUnique({ where: { userId: user.id }, select: { companyId: true } })
    .catch(() => null);

  const allowed = canAccessCompanyAdmin({
    user: {
      id: user.id,
      role: user.role,
      companyId: user.companyId,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
    },
    company: { id: company.id, userId: company.userId },
    staffCompanyId: staff?.companyId,
  });

  if (!allowed) return { ok: false as const, status: 403, error: "Forbidden" };
  const access = await resolveAuthorizationContext(user, companyId);
  if (!hasAnyPermission(access, ["products.edit", "products.publish", "cms.publish"])) {
    return { ok: false as const, status: 403, error: "You do not have permission to do this." };
  }

  return { ok: true as const, user, company };
}

export async function GET(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get("companyId") || "";
  const auth = await authorizeCompanyAdmin(companyId);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  const assets = await (prisma as any).digitalProductAsset.findMany({
    where: { companyId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      companyId: true,
      listingId: true,
      title: true,
      assetType: true,
      fileName: true,
      mimeType: true,
      fileSizeBytes: true,
      version: true,
      maxDownloads: true,
      linkTtlSeconds: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { entitlements: true } },
    },
  });

  return NextResponse.json({ success: true, data: assets });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const companyId = String(formData.get("companyId") || "").trim();
    const listingId = String(formData.get("listingId") || "").trim();
    const title = String(formData.get("title") || "").trim();
    const assetTypeRaw = String(formData.get("assetType") || "PDF").toUpperCase();
    const version = String(formData.get("version") || "1.0").trim().slice(0, 32);
    const maxDownloads = Math.min(100, Math.max(1, Number(formData.get("maxDownloads") || 5)));
    const linkTtlSeconds = Math.min(900, Math.max(60, Number(formData.get("linkTtlSeconds") || 300)));
    const file = formData.get("file") as File | null;

    const auth = await authorizeCompanyAdmin(companyId);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    if (!listingId || !/^[0-9a-fA-F]{24}$/.test(listingId)) {
      return NextResponse.json({ success: false, error: "Valid listingId required" }, { status: 400 });
    }

    // Verify listing or product belongs to this company (strict tenant isolation)
    const [listing, product] = await Promise.all([
      prisma.marketplaceListings.findFirst({
        where: { id: listingId, companyId },
        select: { id: true, name: true },
      }),
      prisma.product.findFirst({
        where: { id: listingId, companyId },
        select: { id: true, name: true },
      }),
    ]);
    const ownerItem = listing || product;
    if (!ownerItem) {
      return NextResponse.json({ success: false, error: "Listing or product not found in this store" }, { status: 404 });
    }

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ success: false, error: "Digital file is required" }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { success: false, error: "File must be between 1 byte and 100 MB" },
        { status: 400 }
      );
    }

    const assetType = ALLOWED_TYPES.has(assetTypeRaw) ? assetTypeRaw : "OTHER";
    const originalName = (file.name || "digital-asset").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 140);
    const uniquePrefix = crypto.randomBytes(8).toString("hex");
    // Stored strictly under private/ prefix (served ONLY via short-lived presigned S3 GET URLs)
    const storageKey = `private/digital-assets/${companyId}/${listingId}/${uniquePrefix}-${originalName}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const { s3, bucket } = getMediaS3Client();

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: buffer,
        ContentType: file.type || "application/octet-stream",
        ContentDisposition: `attachment; filename="${originalName}"`,
      })
    );

    const created = await (prisma as any).digitalProductAsset.create({
      data: {
        companyId,
        listingId,
        productId: product?.id || null,
        title: title || ownerItem.name || originalName,
        assetType,
        storageKey,
        fileName: originalName,
        mimeType: file.type || "application/octet-stream",
        fileSizeBytes: buffer.length,
        version,
        maxDownloads,
        linkTtlSeconds,
        isActive: true,
      },
      select: {
        id: true,
        listingId: true,
        title: true,
        assetType: true,
        fileName: true,
        mimeType: true,
        fileSizeBytes: true,
        version: true,
        maxDownloads: true,
        linkTtlSeconds: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err: any) {
    console.error("[admin/digital-assets POST]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to upload digital asset" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const companyId = req.nextUrl.searchParams.get("companyId") || "";
  const assetId = req.nextUrl.searchParams.get("id") || "";

  const auth = await authorizeCompanyAdmin(companyId);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  if (!assetId || !/^[0-9a-fA-F]{24}$/.test(assetId)) {
    return NextResponse.json({ success: false, error: "Valid asset id required" }, { status: 400 });
  }

  const updated = await (prisma as any).digitalProductAsset.updateMany({
    where: { id: assetId, companyId },
    data: { isActive: false },
  });

  if (!updated?.count) {
    return NextResponse.json({ success: false, error: "Digital asset not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, deactivated: true });
}
