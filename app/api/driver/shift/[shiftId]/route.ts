import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function PATCH(
  req: Request,
  { params }: { params: { shiftId: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const parsedBody = await parseJsonBody(req, requestPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { status } = parsedBody.data as any; // IN_PROGRESS or COMPLETED
    const { shiftId } = params;
    if (!isValidObjectId(shiftId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const updatedShift = await prisma.transportShift.update({
      where: { id: shiftId },
      data: { status },
      include: { vehicle: true }
    });

    // Side effect: Update vehicle status based on trip activity
    const vehicleStatus = status === "IN_PROGRESS" ? "ACTIVE" : "ACTIVE"; 
    // You could add a 'ON_ROUTE' status to TransportVehicleStatus if needed

    await prisma.transportVehicle.update({
      where: { id: updatedShift.vehicleId },
      data: { status: vehicleStatus }
    });

    return formatResponse(true, updatedShift, `Shift marked as ${status}`, 200);
  } catch (error: any) {
    return formatResponse(false, null, "Failed to update driver shift", 500);
  }
}