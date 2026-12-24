import React from "react";
import ShipmentsClient from "./ShipmentsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export type Shipment = {
  id: string;
  trackingNumber: string;
  customer: string;
  content: string;
  weight: string;
  status: "In Warehouse" | "In Transit" | "Delivered" | "On Hold" | "Cancelled";
  lastLocation: string;
  shippingMode: "Air Freight" | "Sea Freight" | "Land Transport";
  value: string;
  createdAt: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

function mapStatusToShipment(status: string): Shipment["status"] {
  switch (status) {
    case "DELIVERED":
    case "COMPLETED":
      return "Delivered";
    case "IN_TRANSIT":
    case "INPROGRESS":
    case "OUT_FOR_DELIVERY":
    case "DRIVER_EN_ROUTE_TO_PICKUP":
    case "ARRIVED_AT_PICKUP":
    case "PICKED_UP":
      return "In Transit";
    case "CANCELLED":
      return "Cancelled";
    case "ON_HOLD":
    case "FAILED":
    case "FAILED_DELIVERY":
      return "On Hold";
    default:
      return "In Warehouse";
  }
}

export default async function ShipmentsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "logistics-shipments");

  const companyId = company.id;
  let shipmentsData: Shipment[] = [];

  try {
    const deliveries = await prisma.delivery.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      include: {
        vehicle: { select: { registration: true, type: true } },
        tracking: { orderBy: { recordedAt: "desc" }, take: 1 },
      },
      take: 250,
    });

    shipmentsData = deliveries.map((d) => {
      const mode =
        d.vehicle?.type === "TRUCK"
          ? "Sea Freight"
          : d.weightKg && d.weightKg > 100
          ? "Air Freight"
          : "Land Transport";
      const lastLoc = d.tracking?.[0]?.locationName || d.pickupAddress || "Dispatch Hub";

      return {
        id: d.id,
        trackingNumber: d.trackingNumber,
        customer: d.customerName || "Customer Account",
        content: d.packageDescription || "General Cargo",
        weight: `${d.weightKg || d.packageWeightKg || 1} kg`,
        status: mapStatusToShipment(d.status),
        lastLocation: lastLoc,
        shippingMode: mode,
        value: `KES ${(d.packageValue || d.totalAmount || 0).toLocaleString()}`,
        createdAt: d.createdAt.toISOString(),
      };
    });
  } catch (err) {
    console.error("[ShipmentsPage] Error loading shipments:", err);
  }

  return <ShipmentsClient params={{ companyId, shipmentsData }} />;
}