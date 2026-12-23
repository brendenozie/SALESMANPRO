import { formatResponse } from "@/lib/formatResponse";
import type { HandlerContext } from "@/lib/hooks/withApiHandler";
import { restaurantApi } from "@/lib/restaurant/api";
import {
  openTableSession,
  updateTableSession,
  closeTableSession,
} from "@/lib/pos/restaurantService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const posBodySchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

async function handlePostSession(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { tableId, openedById, guestCount, serviceMode, notes } = body;
  const effectiveOpenedById = /^[0-9a-f]{24}$/i.test(String(openedById || "")) ? openedById : context.user?.id;

  if (!tableId || !effectiveOpenedById) {
    return formatResponse(
      false,
      null,
      "tableId and openedById are required",
      400
    );
  }

  const session = await openTableSession({
    companyId,
    tableId,
    openedById: effectiveOpenedById,
    guestCount,
    serviceMode,
    notes,
  });

  return formatResponse(true, session, "Table session opened", 201);
}

async function handlePutSession(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const parsedBody = await parseJsonBody(req, posBodySchema);
  if (!parsedBody.success) return parsedBody.response;
  const body = parsedBody.data as any;
  const { sessionId, guestCount, notes } = body;

  if (!sessionId) {
    return formatResponse(false, null, "sessionId is required", 400);
  }

  const session = await updateTableSession({
    companyId,
    sessionId,
    guestCount,
    notes,
  });

  return formatResponse(true, session, "Table session updated", 200);
}

async function handleDeleteSession(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized companyId is required", 403);
  }
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");

  if (!sessionId) {
    return formatResponse(false, null, "sessionId is required", 400);
  }

  const result = await closeTableSession(companyId, sessionId);
  return formatResponse(true, result, "Table session closed", 200);
}

export const POST = restaurantApi(["pos.access", "restaurant.manage"], handlePostSession, { requireAuth: true, requireTenant: true });
export const PUT = restaurantApi(["pos.access", "restaurant.manage"], handlePutSession, { requireAuth: true, requireTenant: true });
export const DELETE = restaurantApi(["pos.access", "restaurant.manage"], handleDeleteSession, { requireAuth: true, requireTenant: true });
