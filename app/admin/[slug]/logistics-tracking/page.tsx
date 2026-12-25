import React from "react";
import TrackingClient from "./TrackingClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { visibleDeliveries } from "@/lib/logistics/staffAccess";

export type TrackedStop = {
  id: string;
  sequence: number;
  customerName: string | null;
  address: string;
  lat: number | null;
  lng: number | null;
  status: string;
};

export type TrackedAsset = {
  id: string;
  assetName: string;
  driver: string;
  lat: number | null;
  lng: number | null;
  hasTelemetry: boolean;
  status: "Moving" | "Idle" | "Offline";
  heading: number;
  speed: number;
  destination: string;
  stops?: TrackedStop[];
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function TrackingPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  const access = await requireAdminPage(company, "logistics-tracking");
  const own = visibleDeliveries({ authContext: access });

  const companyId = company.id;
  const assets: TrackedAsset[] = [];

  try {
    const [activeDeliveries, fleetVehicles] = await Promise.all([
      prisma.delivery.findMany({
        where: {
          companyId,
          AND: [own],
          status: {
            in: [
              "DRIVER_EN_ROUTE_TO_PICKUP",
              "ARRIVED_AT_PICKUP",
              "PICKED_UP",
              "IN_TRANSIT",
              "INPROGRESS",
              "ARRIVED_AT_DESTINATION",
              "OUT_FOR_DELIVERY",
            ],
          },
        },
        include: {
          vehicle: true,
          rider: { select: { name: true } },
          // The last step that came with a position. Steps recorded in the office have none.
          tracking: { where: { NOT: { lat: 0, lng: 0 } }, orderBy: { recordedAt: "desc" }, take: 1 },
          stops: { orderBy: { sequence: "asc" } },
        },
      }),
      prisma.transportVehicle.findMany({
        where: { companyId },
        include: {
          transportShifts: {
            where: { status: "IN_PROGRESS" },
            include: { driver: { include: { user: { select: { name: true } } } } },
            take: 1,
          },
        },
      }),
    ]);

    for (const del of activeDeliveries) {
      const latest = del.tracking?.[0];
      const isMoving = del.status === "IN_TRANSIT" || del.status === "OUT_FOR_DELIVERY";
      const hasTelemetry = Boolean(latest && (latest.lat !== 0 || latest.lng !== 0));
      assets.push({
        id: del.id,
        assetName: del.vehicle
          ? `${del.vehicle.registration} (${del.vehicle.model})`
          : `Courier - ${del.trackingNumber}`,
        driver: del.riderName || del.rider?.name || "Assigned Courier",
        lat: hasTelemetry ? latest!.lat : null,
        lng: hasTelemetry ? latest!.lng : null,
        hasTelemetry,
        status: isMoving ? "Moving" : "Idle",
        heading: latest?.heading ?? 0,
        speed: isMoving ? latest?.speedKph ?? 0 : 0,
        destination: del.deliveryAddress || "Destination Hub",
        stops: (del.stops || []).map((s) => ({
          id: s.id,
          sequence: s.sequence,
          customerName: s.customerName,
          address: s.address,
          lat: s.lat,
          lng: s.lng,
          status: s.status,
        })),
      });
    }

    if (assets.length === 0 && Object.keys(own).length === 0) {
      for (const veh of fleetVehicles) {
        const shift = veh.transportShifts?.[0];
        const isOnline = veh.status === "ACTIVE";
        assets.push({
          id: veh.id,
          assetName: `${veh.registration} (${veh.make} ${veh.model})`,
          driver: shift?.driver?.user?.name || "Ready for Assignment",
          lat: null,
          lng: null,
          hasTelemetry: false,
          status: isOnline ? (shift ? "Moving" : "Idle") : "Offline",
          heading: 0,
          speed: 0,
          destination: shift ? "On Scheduled Route" : "Fleet Depot",
        });
      }
    }
  } catch (err) {
    console.error("[TrackingPage] Failed to load tracking assets:", err);
  }

  return <TrackingClient params={{ companyId, assets }} />;
}