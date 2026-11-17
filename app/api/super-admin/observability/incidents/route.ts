/**
 * app/api/super-admin/observability/incidents/route.ts
 *
 * Technical Incident Management & Post-Mortem Timeline API.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const incidentPostSchema = z.object({
  id: objectIdSchema.optional(),
  title: z.string().trim().optional(),
  description: z.string().trim().optional(),
  severity: z.string().trim().optional(),
  status: z.string().trim().optional(),
  affectedServices: z.array(z.string()).optional(),
  timelineMessage: z.string().trim().optional(),
});

export const GET = withApiHandler(
  async () => {
    try {
      const incidents = await prisma.monitoringIncident.findMany({
        orderBy: { startedAt: "desc" },
        take: 200,
      });

      return NextResponse.json({
        success: true,
        data: {
          incidents: incidents.map((i) => ({
            ...i,
            startedAt: i.startedAt.toISOString(),
            resolvedAt: i.resolvedAt?.toISOString() || null,
            createdAt: i.createdAt.toISOString(),
            updatedAt: i.updatedAt.toISOString(),
          })),
        },
      });
    } catch (err) {
      console.error("[OBSERVABILITY_INCIDENTS_GET]", err);
      return NextResponse.json(
        { success: false, error: "Failed to fetch incident records" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const parsed = await parseJsonBody(req, incidentPostSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { id, title, description, severity, status, affectedServices, timelineMessage } =
        parsed.data;
      const author = context.user?.name || context.user?.email || "super-admin";

      if (id) {
        const existing = await prisma.monitoringIncident.findUnique({ where: { id } });
        if (!existing) {
          return NextResponse.json({ success: false, error: "Incident not found" }, { status: 404 });
        }

        const timeline = (existing.timeline as any[]) || [];
        if (timelineMessage) {
          timeline.push({
            time: new Date().toISOString(),
            message: timelineMessage,
            author,
          });
        }

        const isResolving = status === "RESOLVED" && existing.status !== "RESOLVED";

        const updated = await prisma.monitoringIncident.update({
          where: { id },
          data: {
            title: title || existing.title,
            description: description || existing.description,
            severity: (severity as any) || existing.severity,
            status: (status as any) || existing.status,
            affectedServices: affectedServices || existing.affectedServices,
            resolvedAt: isResolving ? new Date() : existing.resolvedAt,
            timeline,
          },
        });

        return NextResponse.json({ success: true, data: updated });
      } else {
        if (!title || !description) {
          return NextResponse.json(
            { success: false, error: "Title and description are required" },
            { status: 400 }
          );
        }

        const timeline = [
          {
            time: new Date().toISOString(),
            message: timelineMessage || "Incident reported and investigation started.",
            author,
          },
        ];

        const created = await prisma.monitoringIncident.create({
          data: {
            title,
            description,
            severity: (severity as any) || "WARNING",
            status: (status as any) || "INVESTIGATING",
            affectedServices: affectedServices || [],
            timeline,
          },
        });

        return NextResponse.json({ success: true, data: created });
      }
    } catch (err) {
      console.error("[OBSERVABILITY_INCIDENTS_POST]", err);
      return NextResponse.json(
        { success: false, error: "Failed to save incident record" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
