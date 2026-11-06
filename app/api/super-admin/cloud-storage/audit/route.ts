/**
 * app/api/super-admin/cloud-storage/audit/route.ts
 *
 * Immutable Searchable Audit Trail API for the Centralized AWS S3 Cloud Asset Manager.
 * Strictly restricted to SUPER_ADMIN and GHUBA_ADMIN.
 * Read-only (no DELETE or PATCH endpoints exposed so administrators cannot tamper with or erase audit logs).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireCloudStorageAdmin, CloudStorageAuthError } from "@/lib/auth/cloudStorageAuth";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireCloudStorageAdmin(req);
    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search") || "";
    const action = searchParams.get("action") || "ALL";
    const status = searchParams.get("status") || "ALL";
    const actorRole = searchParams.get("actorRole") || "ALL";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get("limit") || "30", 10)));
    const skip = (page - 1) * limit;

    const where: any = {};

    if (action && action !== "ALL") {
      where.action = action;
    }

    if (status && status !== "ALL") {
      where.status = status;
    }

    if (actorRole && actorRole !== "ALL") {
      where.actorRole = actorRole;
    }

    if (search.trim()) {
      const q = search.trim();
      where.OR = [
        { actorEmail: { contains: q, mode: "insensitive" } },
        { actorName: { contains: q, mode: "insensitive" } },
        { storageKey: { contains: q, mode: "insensitive" } },
        { reason: { contains: q, mode: "insensitive" } },
        { correlationId: { contains: q, mode: "insensitive" } },
        { failureReason: { contains: q, mode: "insensitive" } },
      ];
    }

    const [total, logs] = await Promise.all([
      prisma.cloudAssetAuditLog.count({ where }),
      prisma.cloudAssetAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        logs,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit)),
          hasMore: page * limit < total,
        },
      },
    });
  } catch (err: any) {
    if (err instanceof CloudStorageAuthError) {
      return NextResponse.json(
        { success: false, error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch cloud storage audit history" },
      { status: 500 }
    );
  }
}

