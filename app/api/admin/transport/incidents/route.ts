import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

const createIncidentSchema = z.object({
  bus: z.string().trim().optional(),
  vehicleId: objectIdSchema.optional(),
  type: z.string().trim().optional(),
  severity: z.string().trim().optional(),
  status: z.string().trim().optional(),
  driverId: objectIdSchema.optional(),
  notes: z.string().optional(),
  description: z.string().optional(),
});

const patchIncidentSchema = z.object({
  id: objectIdSchema,
  status: z.string().trim().optional(),
  notes: z.string().optional(),
  severity: z.string().trim().optional(),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Authorized company ID is required." }, 400);
      }

      const records = await (prisma as any).transportIncident.findMany({
        where: { companyId },
        include: {
          vehicle: { select: { id: true, registration: true, make: true, model: true } },
          driver: { include: { user: { select: { name: true } } } },
        },
        orderBy: { date: "desc" },
        take: 200,
      });

      const incidents = records.map((r: any) => ({
        id: r.id,
        date: r.date.toISOString().split("T")[0],
        bus: r.vehicle?.registration || "Fleet Vehicle",
        type: r.type,
        severity: r.severity as "High" | "Medium" | "Low",
        status: r.status,
        driver: r.driver?.user?.name || "Assigned Driver",
        notes: r.notes || "",
        description: r.notes || "",
        createdAt: r.date.toISOString(),
        vehicle: r.vehicle ? { id: r.vehicle.id, plateNumber: r.vehicle.registration } : null,
        hasVideo: r.hasVideo,
        hasPhotos: r.hasPhotos,
      }));

      return json({ success: true, data: incidents });
    } catch (error: any) {
      console.error("[TRANSPORT_INCIDENTS_GET]", error);
      return json({ success: false, message: "Failed to load incidents" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.view", "logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle", driverId: "transportDriver" } },
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Authorized company ID is required." }, 400);
      }

      const parsed = await parseJsonBody(req, createIncidentSchema);
      if (!parsed.success) return parsed.response;

      const { bus, vehicleId, type, severity, status, driverId, notes, description } = parsed.data;
      const effectiveNotes = notes ?? description ?? null;

      let resolvedVehicleId = vehicleId || null;
      if (!resolvedVehicleId && bus) {
        const v = await prisma.transportVehicle.findFirst({
          where: {
            companyId,
            OR: [{ registration: bus }, { id: bus }],
          },
          select: { id: true },
        });
        if (v) resolvedVehicleId = v.id;
      }

      const record = await (prisma as any).transportIncident.create({
        data: {
          companyId,
          vehicleId: resolvedVehicleId,
          driverId: driverId || null,
          type: type || "General Incident",
          severity: severity || "Medium",
          status: status || "Under Investigation",
          date: new Date(),
          notes: effectiveNotes,
        },
        include: {
          vehicle: { select: { registration: true } },
          driver: { include: { user: { select: { name: true } } } },
        },
      });

      return json(
        {
          success: true,
          message: "Incident logged successfully",
          data: {
            id: record.id,
            date: record.date.toISOString().split("T")[0],
            bus: record.vehicle?.registration || "Fleet Vehicle",
            type: record.type,
            severity: record.severity,
            status: record.status,
            driver: record.driver?.user?.name || "Staff",
            notes: record.notes,
            description: record.notes || "",
            createdAt: record.date.toISOString(),
            vehicle: record.vehicle ? { plateNumber: record.vehicle.registration } : null,
          },
        },
        201,
      );
    } catch (error: any) {
      console.error("[TRANSPORT_INCIDENTS_POST]", error);
      return json({ success: false, message: "Failed to log incident" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle", driverId: "transportDriver" } },
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Authorized company ID is required." }, 400);
      }

      const parsed = await parseJsonBody(req, patchIncidentSchema);
      if (!parsed.success) return parsed.response;

      const { id, status, notes, severity } = parsed.data;
      const updateData: any = {};
      if (status) updateData.status = status;
      if (notes !== undefined) updateData.notes = notes;
      if (severity) updateData.severity = severity;

      const existing = await (prisma as any).transportIncident.findFirst({
        where: { id, companyId },
        select: { id: true },
      });

      if (existing) {
        const updated = await (prisma as any).transportIncident.update({
          where: { id: existing.id },
          data: updateData,
          include: {
            vehicle: { select: { registration: true } },
            driver: { include: { user: { select: { name: true } } } },
          },
        });

        return json({
          success: true,
          message: "Incident updated successfully",
          data: {
            id: updated.id,
            date: updated.date.toISOString().split("T")[0],
            bus: updated.vehicle?.registration || "Fleet Vehicle",
            type: updated.type,
            severity: updated.severity,
            status: updated.status,
            driver: updated.driver?.user?.name || "Staff",
            notes: updated.notes,
          },
        });
      }

      const maintExisting = await prisma.transportMaintenance.findFirst({
        where: { id, vehicle: { companyId } },
        select: { id: true },
      });
      if (!maintExisting) {
        return json({ success: false, message: "Incident not found" }, 404);
      }

      const maintUpdated = await prisma.transportMaintenance.update({
        where: { id: maintExisting.id },
        data: {
          status: status === "Resolved" ? "COMPLETED" : "IN_PROGRESS",
          ...(notes ? { notes } : {}),
        },
      });

      return json({
        success: true,
        message: "Maintenance incident updated",
        data: {
          id: maintUpdated.id,
          status: maintUpdated.status,
        },
      });
    } catch (error: any) {
      console.error("[TRANSPORT_INCIDENTS_PATCH]", error);
      return json({ success: false, message: "Failed to update incident" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["logistics.manage", "school.manage"], companyRecords: { vehicleId: "transportVehicle", driverId: "transportDriver" } },
);
