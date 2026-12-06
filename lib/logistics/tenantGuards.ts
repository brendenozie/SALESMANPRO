import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";

export async function invalidateLogisticsDashboardCache(companyId?: string | null) {
  if (!companyId) return;
  try {
    await cacheDel(`tenant:${companyId}:logistics-dashboard:*`);
  } catch {}
}

/**
 * Shared tenant-isolation guards for Delivery & Logistics admin APIs.
 *
 * Every foreign key an admin can attach to a Delivery (rider user, transport driver,
 * vehicle, route, consumer) must belong to the authenticated company. Without these
 * checks an admin of tenant A could link tenant B's driver/vehicle/route by ID.
 */

export interface AssigneeInput {
  riderId?: string | null;
  driverProfileId?: string | null;
  vehicleId?: string | null;
  routeId?: string | null;
  consumerId?: string | null;
}

export type AssigneeGuardResult =
  | { ok: true; riderName: string | null }
  | { ok: false; status: number; message: string };

export async function assertTenantAssignees(
  companyId: string,
  input: AssigneeInput
): Promise<AssigneeGuardResult> {
  let riderName: string | null = null;

  const [rider, driver, vehicle, route, consumer] = await Promise.all([
    input.riderId
      ? prisma.user.findUnique({
          where: { id: input.riderId },
          select: {
            id: true,
            name: true,
            companyId: true,
            staffProfile: { select: { companyId: true } },
            salesAgentProfile: { select: { companyId: true } },
          },
        })
      : null,
    input.driverProfileId
      ? prisma.transportDriver.findFirst({
          where: { id: input.driverProfileId, companyId },
          select: { id: true, status: true },
        })
      : null,
    input.vehicleId
      ? prisma.transportVehicle.findFirst({
          where: { id: input.vehicleId, companyId },
          select: { id: true },
        })
      : null,
    input.routeId
      ? prisma.transportRoute.findFirst({
          where: { id: input.routeId, companyId },
          select: { id: true },
        })
      : null,
    input.consumerId
      ? prisma.consumer.findFirst({
          where: { id: input.consumerId, companyId } as any,
          select: { id: true },
        })
      : null,
  ]);

  if (input.riderId) {
    const r: any = rider;
    const belongs =
      !!r &&
      (r.companyId === companyId ||
        r.staffProfile?.companyId === companyId ||
        r.salesAgentProfile?.companyId === companyId);
    if (!belongs) {
      // Also allow users registered as a TransportDriver of this company
      const asDriver = r
        ? await prisma.transportDriver.findFirst({
            where: { userId: r.id, companyId },
            select: { id: true },
          })
        : null;
      if (!asDriver) {
        return { ok: false, status: 404, message: "Rider not found for this company" };
      }
    }
    riderName = r?.name ?? null;
  }

  if (input.driverProfileId) {
    if (!driver) return { ok: false, status: 404, message: "Driver not found for this company" };
    if (String(driver.status).toUpperCase() !== "ACTIVE") {
      return { ok: false, status: 409, message: `Driver is ${driver.status} and cannot be assigned` };
    }
  }
  if (input.vehicleId && !vehicle) {
    return { ok: false, status: 404, message: "Vehicle not found for this company" };
  }
  if (input.routeId && !route) {
    return { ok: false, status: 404, message: "Route not found for this company" };
  }
  if (input.consumerId && !consumer) {
    return { ok: false, status: 404, message: "Customer not found for this company" };
  }

  return { ok: true, riderName };
}

/**
 * Maps errors thrown by lib/delivery-lifecycle to HTTP statuses so that business-rule
 * violations surface as 4xx instead of opaque 500s.
 */
export function lifecycleErrorStatus(error: unknown): number {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  if (msg.startsWith("Delivery not found")) return 404;
  if (msg.startsWith("Invalid delivery status transition")) return 409;
  if (msg.startsWith("Proof of delivery")) return 422;
  if (msg.startsWith("Target status is required")) return 400;
  return 500;
}
