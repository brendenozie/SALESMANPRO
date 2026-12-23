import { cacheDel } from "@/lib/cache";
// app/api/admin/delivery-vehicles/[vehicleId]/route.ts
//
// POST /api/admin/delivery-vehicles creates TransportVehicle records, but this handler
// previously only operated on legacy Product-based vehicles, so edits/deletes of newly
// created vehicles always returned 404. It now handles TransportVehicle first and falls
// back to the legacy Product record. Both paths are tenant-scoped.

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { ListingStatus, TransportVehicleStatus, TransportVehicleType } from "@prisma/client";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const vehiclePayloadSchema = z.object({}).passthrough();

type VehicleData = {
  id: string;
  plateNumber: string;
  make: string;
  model: string;
  type: "Motorbike" | "Car" | "Van" | "Bicycle" | "Lorry";
  year: number;
  assignedRiderId: string | null;
  assignedRiderName: string | "Unassigned";
  status: "Active" | "Maintenance" | "Retired";
  mileageKm: number;
  lastServiceDate: string;
};

const mapStatusToPrisma = (status: VehicleData["status"]): ListingStatus => {
  switch (status) {
    case "Active":
      return ListingStatus.ACTIVE;
    case "Maintenance":
      return ListingStatus.PENDING;
    case "Retired":
      return ListingStatus.INACTIVE;
    default:
      return ListingStatus.DRAFT;
  }
};

const mapTransportStatus = (status?: string): TransportVehicleStatus | undefined => {
  switch (status) {
    case "Active":
      return TransportVehicleStatus.ACTIVE;
    case "Maintenance":
      return TransportVehicleStatus.MAINTENANCE;
    case "Retired":
      return TransportVehicleStatus.RETIRED;
    case "Inactive":
      return TransportVehicleStatus.INACTIVE;
    default:
      return undefined;
  }
};

const mapTransportType = (type?: string): TransportVehicleType | undefined => {
  if (!type) return undefined;
  switch (type.toLowerCase()) {
    case "van":
      return TransportVehicleType.VAN;
    case "car":
      return TransportVehicleType.CAR;
    case "lorry":
    case "truck":
      return TransportVehicleType.TRUCK;
    case "bus":
      return TransportVehicleType.BUS;
    default:
      return TransportVehicleType.OTHER;
  }
};

const finiteNumber = (value: unknown): number | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

async function invalidate(companyId: string) {
  try {
    await cacheDel(`tenant:${companyId}:delivery-vehicles:*`);
    await cacheDel(`admin:delivery-vehicles:*`);
  } catch (e) {}
}

async function resolveVehicleId(context: any): Promise<string | undefined> {
  const params = await context?.params;
  return params?.vehicleId;
}

export const PUT = withApiHandler(async (request, context) => {
  const vehicleId = await resolveVehicleId(context);
  if (!vehicleId || !isValidObjectId(vehicleId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Company context required", 403);
  }

  const parsed_body = await parseJsonBody(request, vehiclePayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body: Partial<VehicleData> = parsed_body.data as any;

  // 1. Primary: TransportVehicle (tenant-scoped lookup)
  const transportVehicle = await prisma.transportVehicle.findFirst({
    where: { id: vehicleId, companyId },
  });

  if (transportVehicle) {
    const data: Record<string, any> = {};
    if (body.plateNumber) data.registration = String(body.plateNumber).trim().toUpperCase();
    if (body.make) data.make = body.make;
    if (body.model) data.model = body.model;
    const type = mapTransportType(body.type);
    if (type) data.type = type;
    const year = finiteNumber(body.year);
    if (year !== undefined) data.year = Math.trunc(year);
    const status = mapTransportStatus(body.status);
    if (status) data.status = status;
    const mileage = finiteNumber(body.mileageKm);
    if (mileage !== undefined) data.mileage = mileage;

    if (Object.keys(data).length === 0) {
      return formatResponse(false, null, "No valid fields provided for update.", 400);
    }

    const updated = await prisma.transportVehicle.update({
      where: { id: vehicleId },
      data,
    });
    await invalidate(companyId);
    return formatResponse(true, updated, "Vehicle updated successfully.", 200);
  }

  // 2. Legacy fallback: Product-backed vehicle
  const legacyVehicle = await prisma.product.findFirst({
    where: { id: vehicleId, companyId },
  });
  if (!legacyVehicle) {
    return formatResponse(false, null, "Vehicle not found or access denied.", 404);
  }

  const dataToUpdate: Record<string, any> = {};
  if (body.plateNumber) dataToUpdate.vin = body.plateNumber;
  if (body.make) dataToUpdate.make = body.make;
  if (body.model) dataToUpdate.model = body.model;
  if (body.type) dataToUpdate.type = body.type;
  const year = finiteNumber(body.year);
  if (year !== undefined) dataToUpdate.year = Math.trunc(year);
  if (body.status) dataToUpdate.status = mapStatusToPrisma(body.status);
  const mileage = finiteNumber(body.mileageKm);
  if (mileage !== undefined) dataToUpdate.mileage = `${mileage} km`;
  if (body.lastServiceDate) {
    const d = new Date(body.lastServiceDate);
    if (Number.isNaN(d.getTime())) {
      return formatResponse(false, null, "Invalid lastServiceDate.", 400);
    }
    dataToUpdate.serviceHistory = d.toISOString();
  }
  if (body.assignedRiderId !== undefined) dataToUpdate.contact = body.assignedRiderId;
  if (body.assignedRiderName) dataToUpdate.contactName = body.assignedRiderName;

  dataToUpdate.name = `${dataToUpdate.year || legacyVehicle.year || ""} ${
    dataToUpdate.make || legacyVehicle.make || ""
  } ${dataToUpdate.model || legacyVehicle.model || ""}`.trim();

  const updatedProduct = await prisma.product.update({
    where: { id: vehicleId },
    data: dataToUpdate,
  });

  await invalidate(companyId);
  return formatResponse(true, updatedProduct, "Vehicle updated successfully.", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["logistics.manage"], companyRecords: { vehicleId: ["transportVehicle", "product"] } });

export const DELETE = withApiHandler(async (_request, context) => {
  const vehicleId = await resolveVehicleId(context);
  if (!vehicleId || !isValidObjectId(vehicleId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Company context required", 403);
  }

  const transportVehicle = await prisma.transportVehicle.findFirst({
    where: { id: vehicleId, companyId },
    select: { id: true, _count: { select: { deliveries: true } } },
  });

  if (transportVehicle) {
    // Preserve delivery history: retire vehicles that have deliveries instead of hard-deleting.
    if (transportVehicle._count.deliveries > 0) {
      await prisma.transportVehicle.update({
        where: { id: vehicleId },
        data: { status: TransportVehicleStatus.RETIRED },
      });
      await invalidate(companyId);
      return formatResponse(
        true,
        { retired: true },
        "Vehicle has delivery history and was retired instead of deleted.",
        200
      );
    }
    await prisma.transportVehicle.delete({ where: { id: vehicleId } });
    await invalidate(companyId);
    return formatResponse(true, null, "Vehicle deleted successfully.", 200);
  }

  const legacyVehicle = await prisma.product.findFirst({
    where: { id: vehicleId, companyId },
    select: { id: true },
  });
  if (!legacyVehicle) {
    return formatResponse(false, null, "Vehicle not found or access denied.", 404);
  }

  await prisma.product.delete({ where: { id: vehicleId } });
  await invalidate(companyId);
  return formatResponse(true, null, "Vehicle deleted successfully.", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["logistics.manage"], companyRecords: { vehicleId: ["transportVehicle", "product"] } });
