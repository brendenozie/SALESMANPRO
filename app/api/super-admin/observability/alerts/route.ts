/**
 * app/api/super-admin/observability/alerts/route.ts
 *
 * Alert Rules & Notification Configuration Management API.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { ensureDefaultAlertRules } from "@/lib/observability/alertEngine";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const alertUpdateSchema = z.object({
  id: objectIdSchema,
  action: z.enum(["acknowledge", "resolve"]).optional(),
  threshold: z.number().optional(),
  enabled: z.boolean().optional(),
});

export const GET = withApiHandler(
  async () => {
    try {
      await ensureDefaultAlertRules();
      const alerts = await prisma.monitoringAlert.findMany({
        orderBy: { createdAt: "asc" },
        take: 200,
      });

      return NextResponse.json({
        success: true,
        data: {
          alerts: alerts.map((a) => ({
            ...a,
            lastTriggeredAt: a.lastTriggeredAt?.toISOString() || null,
            lastResolvedAt: a.lastResolvedAt?.toISOString() || null,
            acknowledgedAt: a.acknowledgedAt?.toISOString() || null,
            createdAt: a.createdAt.toISOString(),
            updatedAt: a.updatedAt.toISOString(),
          })),
        },
      });
    } catch (err) {
      console.error("[OBSERVABILITY_ALERTS_GET_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch alert definitions" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const parsed = await parseJsonBody(req, alertUpdateSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { id, action, threshold, enabled } = parsed.data;

      const updateData: any = {};
      if (typeof enabled === "boolean") updateData.enabled = enabled;
      if (typeof threshold === "number") updateData.threshold = threshold;

      if (action === "acknowledge") {
        updateData.state = "ACKNOWLEDGED";
        updateData.acknowledgedAt = new Date();
        updateData.acknowledgedBy = context.user?.email || "super-admin";
      } else if (action === "resolve") {
        updateData.state = "RESOLVED";
        updateData.lastResolvedAt = new Date();
      }

      const updated = await prisma.monitoringAlert.update({
        where: { id },
        data: updateData,
      });

      return NextResponse.json({
        success: true,
        data: {
          ...updated,
          lastTriggeredAt: updated.lastTriggeredAt?.toISOString() || null,
          lastResolvedAt: updated.lastResolvedAt?.toISOString() || null,
          acknowledgedAt: updated.acknowledgedAt?.toISOString() || null,
        },
      });
    } catch (err) {
      console.error("[OBSERVABILITY_ALERTS_POST_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to update alert" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
