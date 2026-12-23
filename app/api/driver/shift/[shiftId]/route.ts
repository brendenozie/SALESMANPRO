import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getAuthSession } from "@/lib/auth";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";

const requestPayloadSchema = z
  .object({
    status: z.string().trim().min(1),
  })
  .passthrough();

export async function PATCH(
  req: Request,
  { params }: { params: { shiftId: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(`rl:${_ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return formatResponse(false, null, "Unauthorized", 401);
    }

    const parsedBody = await parseJsonBody(req, requestPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const { status } = parsedBody.data as any;
    const { shiftId } = params;
    if (!isValidObjectId(shiftId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    const existingShift = await prisma.transportShift.findUnique({
      where: { id: shiftId },
      include: { driver: { select: { userId: true } } },
    });

    if (!existingShift) {
      return formatResponse(false, null, "Shift not found", 404);
    }

    const isAssignedDriver = existingShift.driver?.userId === session.user.id;
    const companyScope = existingShift.companyId
      ? await resolveStaffCompany(session.user as any, existingShift.companyId, ["logistics.view", "logistics.manage", "school.manage"])
      : { authorized: false };

    if (!isAssignedDriver && !companyScope.authorized) {
      return formatResponse(false, null, "Access denied: Not authorized to update this shift", 403);
    }

    const updatedShift = await prisma.transportShift.update({
      where: { id: shiftId },
      data: { status },
      include: { vehicle: true },
    });

    const vehicleStatus = "ACTIVE";
    await prisma.transportVehicle.update({
      where: { id: updatedShift.vehicleId },
      data: { status: vehicleStatus },
    });

    return formatResponse(true, updatedShift, `Shift marked as ${status}`, 200);
  } catch (error: any) {
    return formatResponse(false, null, "Failed to update driver shift", 500);
  }
}
