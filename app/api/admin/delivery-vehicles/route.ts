import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import {
  ListingStatus,
  Product,
  TransportVehicleStatus,
  TransportVehicleType,
} from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
type VehicleData = {
  id: string;
  plateNumber: string;
  companyId: string;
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

const mapPrismaToStatus = (status: ListingStatus): VehicleData["status"] => {
  switch (status) {
    case ListingStatus.ACTIVE:
      return "Active";
    case ListingStatus.PENDING:
      return "Maintenance";
    case ListingStatus.INACTIVE:
    case ListingStatus.SOLD:
      return "Retired";
    default:
      return "Active";
  }
};

const formatProductAsVehicle = (product: Product): VehicleData => ({
  id: product.id,
  plateNumber: product.vin || "N/A",
  make: product.make || "",
  companyId: product.companyId || "",
  model: product.model || "",
  type: (product.type as VehicleData["type"]) || "Car",
  year: product.year || new Date().getFullYear(),
  assignedRiderId: product.contact,
  assignedRiderName: product.contactName || "Unassigned",
  status: mapPrismaToStatus(product.status),
  mileageKm: parseInt(product.mileage?.replace(/,/g, "").split(" ")[0] || "0"),
  lastServiceDate: product.serviceHistory || new Date().toISOString(),
});

function mapToTransportStatus(status: VehicleData["status"]): TransportVehicleStatus {
  if (status === "Maintenance") return "MAINTENANCE";
  if (status === "Retired") return "RETIRED";
  return "ACTIVE";
}

function mapFromTransportStatus(status: TransportVehicleStatus): VehicleData["status"] {
  if (status === "MAINTENANCE") return "Maintenance";
  if (status === "RETIRED" || status === "OUT_OF_SERVICE") return "Retired";
  return "Active";
}

function mapToTransportType(type: string): TransportVehicleType {
  const upper = (type || "").toUpperCase();
  if (upper.includes("LORRY") || upper.includes("TRUCK")) return "TRUCK";
  if (upper.includes("BUS")) return "BUS";
  if (upper.includes("CAR")) return "CAR";
  return "VAN";
}

export const GET = withApiHandler(async (request) => {
  const session = await getAuthSession();
  if (!session?.user) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const requestedCompanyId = searchParams.get("companyId");
  const scope = await resolveAuthorizedCompany(session.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  const searchTerm = searchParams.get("searchTerm") || "";
  const filterType = searchParams.get("filterType") || "All";
  const filterStatus = searchParams.get("filterStatus") || "All";

  const cacheKey = buildTenantCacheKey(companyId, "delivery-vehicles", {
    searchTerm,
    filterType,
    filterStatus,
  });
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}

  // 1. Canonical TransportVehicle records
  const transportVehicles = await prisma.transportVehicle.findMany({
    where: {
      companyId,
      ...(filterStatus !== "All"
        ? { status: mapToTransportStatus(filterStatus as VehicleData["status"]) }
        : {}),
      ...(searchTerm
        ? {
            OR: [
              { registration: { contains: searchTerm, mode: "insensitive" } },
              { make: { contains: searchTerm, mode: "insensitive" } },
              { model: { contains: searchTerm, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      transportShifts: {
        where: { status: "IN_PROGRESS" },
        include: { driver: { include: { user: { select: { id: true, name: true } } } } },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const canonicalFormatted: VehicleData[] = transportVehicles.map((v) => ({
    id: v.id,
    plateNumber: v.registration,
    companyId: v.companyId,
    make: v.make,
    model: v.model,
    type: (v.type === "TRUCK" ? "Lorry" : v.type === "CAR" ? "Car" : "Van") as VehicleData["type"],
    year: v.year || new Date().getFullYear(),
    assignedRiderId: v.transportShifts?.[0]?.driver?.user?.id || null,
    assignedRiderName: v.transportShifts?.[0]?.driver?.user?.name || "Unassigned",
    status: mapFromTransportStatus(v.status),
    mileageKm: Math.round(v.mileage || 0),
    lastServiceDate: v.updatedAt.toISOString(),
  }));

  // 2. Legacy Product-based vehicles (backward-compatible read, deduplicated by plateNumber)
  const legacyWhere: any = {
    companyId,
    make: { not: null },
    model: { not: null },
  };
  if (searchTerm) {
    legacyWhere.OR = [
      { vin: { contains: searchTerm, mode: "insensitive" } },
      { make: { contains: searchTerm, mode: "insensitive" } },
      { model: { contains: searchTerm, mode: "insensitive" } },
      { contactName: { contains: searchTerm, mode: "insensitive" } },
    ];
  }
  if (filterType !== "All") legacyWhere.type = filterType;
  if (filterStatus !== "All") legacyWhere.status = mapStatusToPrisma(filterStatus as VehicleData["status"]);

  const products = await prisma.product.findMany({
    where: legacyWhere,
    orderBy: { createdAt: "desc" },
  });

  const seenPlates = new Set(canonicalFormatted.map((v) => v.plateNumber.toUpperCase()));
  const legacyFormatted = products
    .map(formatProductAsVehicle)
    .filter((v) => !seenPlates.has(v.plateNumber.toUpperCase()));

  const vehicles = [...canonicalFormatted, ...legacyFormatted];

  try {
    await cacheSet(cacheKey, vehicles, 60);
  } catch (e) {}

  return formatResponse(true, vehicles, "Vehicles fetched successfully.", 200);
});

export const POST = withApiHandler(async (request) => {
  const session = await getAuthSession();
  if (!session?.user) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body: Omit<VehicleData, "id"> = parsed_body.data as any;
  const {
    plateNumber,
    make,
    model,
    type,
    year,
    status,
    mileageKm,
    companyId: requestedCompanyId,
  } = body;

  const scope = await resolveAuthorizedCompany(session.user, requestedCompanyId);
  if (!scope.authorized || !scope.companyId) {
    return formatResponse(false, null, scope.error || "Forbidden", scope.status);
  }
  const companyId = scope.companyId;

  if (!plateNumber || !make || !model) {
    return formatResponse(false, null, "Plate Number, Make, and Model are required.", 400);
  }

  const created = await prisma.transportVehicle.create({
    data: {
      companyId,
      registration: plateNumber.trim().toUpperCase(),
      make: make.trim(),
      model: model.trim(),
      type: mapToTransportType(type),
      capacity: type === "Lorry" ? 5000 : type === "Van" ? 1500 : 500,
      status: mapToTransportStatus(status || "Active"),
      mileage: Number(mileageKm) || 0,
      year: year ? Number(year) : new Date().getFullYear(),
    },
  });

  const newVehicle: VehicleData = {
    id: created.id,
    plateNumber: created.registration,
    companyId: created.companyId,
    make: created.make,
    model: created.model,
    type: type || "Van",
    year: created.year || new Date().getFullYear(),
    assignedRiderId: null,
    assignedRiderName: "Unassigned",
    status: mapFromTransportStatus(created.status),
    mileageKm: Math.round(created.mileage || 0),
    lastServiceDate: created.updatedAt.toISOString(),
  };

  try {
    await cacheDel(`tenant:${companyId}:delivery-vehicles:*`);
    await cacheDel(`tenant:${companyId}:vehicles:*`);
  } catch (e) {}

  return formatResponse(true, newVehicle, "Vehicle created successfully.", 201);
});
