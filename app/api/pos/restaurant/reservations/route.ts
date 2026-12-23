import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import {
  ReservationError,
  listReservations,
  createReservation,
  updateReservation,
} from "@/lib/pos/restaurantReservationService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

/** Our own rules explain themselves. Database errors stay in the log. */
function reservationError(err: any, fallback: string): string {
  if (err instanceof ReservationError) return err.message;
  console.error("[RESERVATION_ERROR]", err);
  return fallback;
}

async function handleGetReservations(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || undefined;
  const status = searchParams.get("status") || undefined;
  const tableId = searchParams.get("tableId") || undefined;

  const reservations = await listReservations(companyId, { date, status, tableId });
  return formatResponse(true, reservations, "Reservations retrieved", 200);
}

async function handlePostReservation(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const {
    tableId,
    customerName,
    customerPhone,
    customerEmail,
    partySize,
    startTime,
    durationMinutes,
    status,
    specialRequests,
    notes,
    autoAssignTable,
  } = body;

  if (!customerName || !customerPhone || !startTime) {
    return formatResponse(
      false,
      null,
      "customerName, customerPhone, and startTime are required",
      400
    );
  }

  try {
    const created = await createReservation(companyId, {
      tableId,
      customerName,
      customerPhone,
      customerEmail,
      partySize: Number(partySize) || 2,
      startTime,
      durationMinutes: Number(durationMinutes) || 90,
      status: status || "CONFIRMED",
      specialRequests,
      notes,
      createdBy: context.user?.name || context.user?.id || "ADMIN",
      autoAssignTable: Boolean(autoAssignTable),
    });
    return formatResponse(true, created, "Reservation created", 201);
  } catch (err: any) {
    return formatResponse(false, null, reservationError(err, "Failed to create reservation"), 409);
  }
}

async function handlePatchReservation(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { reservationId, status, tableId, notes, partySize } = body;

  if (!reservationId) {
    return formatResponse(false, null, "reservationId is required", 400);
  }

  try {
    const updated = await updateReservation(companyId, reservationId, {
      status,
      tableId,
      notes,
      partySize,
    });
    return formatResponse(true, updated, "Reservation updated", 200);
  } catch (err: any) {
    return formatResponse(false, null, reservationError(err, "Failed to update reservation"), 409);
  }
}

export const GET = restaurantApi(["restaurant.view", "restaurant.manage", "pos.access"], handleGetReservations, { requireAuth: true, requireTenant: true });
export const POST = restaurantApi(["restaurant.manage", "pos.access"], handlePostReservation, { requireAuth: true, requireTenant: true });
export const PATCH = restaurantApi(["restaurant.manage", "pos.access"], handlePatchReservation, { requireAuth: true, requireTenant: true });
