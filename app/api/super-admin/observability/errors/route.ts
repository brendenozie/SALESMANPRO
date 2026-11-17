/**
 * app/api/super-admin/observability/errors/route.ts
 *
 * Centralized Application Error & Exception Monitoring API.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const patchErrorSchema = z.object({
  fingerprint: z.string().trim().min(1, "fingerprint is required"),
  status: z.string().trim().min(1, "status is required"),
  notes: z.string().optional().nullable(),
});

export const GET = withApiHandler(
  async (req) => {
    try {
      const { searchParams } = new URL(req.url);
      const status = searchParams.get("status");
      const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "30", 10) || 30));

      const where: any = {};
      if (status && status !== "ALL") {
        where.status = status;
      }

      const errors = await prisma.monitoringError.findMany({
        where,
        orderBy: { lastSeenAt: "desc" },
        take: limit,
      });

      return NextResponse.json({
        success: true,
        data: {
          errors: errors.map((e) => ({
            ...e,
            firstSeenAt: e.firstSeenAt.toISOString(),
            lastSeenAt: e.lastSeenAt.toISOString(),
            resolvedAt: e.resolvedAt?.toISOString() || null,
          })),
        },
      });
    } catch (err) {
      console.error("[OBSERVABILITY_ERRORS_GET]", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch error records" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const parsed = await parseJsonBody(req, patchErrorSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { fingerprint, status, notes } = parsed.data;

      const updated = await prisma.monitoringError.update({
        where: { fingerprint },
        data: {
          status: status as any,
          notes: notes !== undefined ? notes : undefined,
          resolvedAt: status === "RESOLVED" ? new Date() : null,
          resolvedBy: status === "RESOLVED" ? context.user?.email || "super-admin" : null,
        },
      });

      return NextResponse.json({
        success: true,
        data: {
          ...updated,
          firstSeenAt: updated.firstSeenAt.toISOString(),
          lastSeenAt: updated.lastSeenAt.toISOString(),
          resolvedAt: updated.resolvedAt?.toISOString() || null,
        },
      });
    } catch (err) {
      console.error("[OBSERVABILITY_ERRORS_PATCH]", err);
      return NextResponse.json(
        { success: false, error: "Failed to update error status" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
