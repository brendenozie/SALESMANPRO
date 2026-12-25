import { findForeignLink } from "@/lib/auth/tenantRecords";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const FEE_SELECT = {
  id: true,
  invoiceNumber: true,
  rentAmount: true,
  messAmount: true,
  totalAmount: true,
  amountPaid: true,
  dueDate: true,
  status: true,
  createdAt: true,
  room: { select: { id: true, roomNumber: true } },
  hostelMember: { select: { id: true, memberId: true } },
};

  const getFee = async (_req: Request, context: HandlerContext) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ message: "Tenant context is required" }, { status: 403 });
    }

    const { id } = context.params || {};
    if (!isValidObjectId(id)) {
      return NextResponse.json({ message: "Invalid fee ID" }, { status: 400 });
    }

    const cacheKey = `tenant:${companyId}:fee:${id}`;
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return NextResponse.json({ data: cached }, { status: 200 });
    } catch (e) { }

      const singleFee = await prisma.hostelFee.findFirst({
        where: { id, companyId },
        select: FEE_SELECT,
      });

      if(!singleFee) {
        return NextResponse.json({ message: "Fee not found or access denied" }, { status: 404 });
      }

  try {
        await cacheSet(cacheKey, singleFee, 60);
      } catch(e) { }

  return NextResponse.json({ data: singleFee }, { status: 200 });
    };

      const updateFee = async (req: Request, context: HandlerContext) => {
        const companyId = context.companyId;
        if (!companyId) {
          return NextResponse.json({ message: "Tenant context is required" }, { status: 403 });
        }

        const { id } = context.params || {};
        if (!isValidObjectId(id)) {
          return NextResponse.json({ message: "Invalid fee ID" }, { status: 400 });
        }

        const existing = await prisma.hostelFee.findFirst({ where: { id, companyId } });
        if (!existing) {
          return NextResponse.json({ message: "Fee not found or unauthorized" }, { status: 404 });
        }

        const parsed_body = await parseJsonBody(req, portalPayloadSchema);
        if (!parsed_body.success) return parsed_body.response;
        const body = parsed_body.data as any;
        const { rentAmount, messAmount, dueDate, hostelMemberId, roomId } = body;

        let totalAmount;
        if (rentAmount !== undefined || messAmount !== undefined) {
          const newRent = rentAmount !== undefined ? Number(rentAmount) : existing.rentAmount;
          const newMess = messAmount !== undefined ? Number(messAmount) : existing.messAmount;
          totalAmount = newRent + newMess;
        }

        if (await findForeignLink(companyId, { hostelMember: hostelMemberId, hostelRoom: roomId })) {
          return NextResponse.json({ message: "Resident or unit not found for this tenant" }, { status: 404 });
        }

        const updatedFee = await prisma.hostelFee.update({
          where: { id },
          data: {
            // Follows the money and the date. Payments are recorded at /pay.
            status: existing.amountPaid >= (totalAmount ?? existing.totalAmount) ? "PAID" : (dueDate ? new Date(dueDate) : existing.dueDate) < new Date() ? "OVERDUE" : existing.amountPaid > 0 ? "PARTIAL" : "PENDING",
            ...(rentAmount !== undefined && { rentAmount: Number(rentAmount) }),
            ...(messAmount !== undefined && { messAmount: Number(messAmount) }),
            ...(totalAmount !== undefined && { totalAmount }),
            ...(dueDate && { dueDate: new Date(dueDate) }),
            ...(hostelMemberId && isValidObjectId(hostelMemberId) && {
              hostelMember: { connect: { id: hostelMemberId } },
            }),
            ...(roomId && isValidObjectId(roomId) && {
              room: { connect: { id: roomId } },
            }),
          },
          select: FEE_SELECT,
        });

        try {
          await cacheDel(`tenant:${companyId}:fee:${id}`);
          await cacheDel(`tenant:${companyId}:fees:*`);
          await cacheDel(`admin:fees:*`);
        } catch (e) { }

        return NextResponse.json({ data: updatedFee, message: "Fee updated successfully" }, { status: 200 });
      };

      const deleteFee = async (_req: Request, context: HandlerContext) => {
        const companyId = context.companyId;
        if (!companyId) {
          return NextResponse.json({ message: "Tenant context is required" }, { status: 403 });
        }

        const { id } = context.params || {};
        if (!isValidObjectId(id)) {
          return NextResponse.json({ message: "Invalid fee ID" }, { status: 400 });
        }

        const existing = await prisma.hostelFee.findFirst({ where: { id, companyId }, select: { id: true, amountPaid: true } });
        if (!existing) {
          return NextResponse.json({ message: "Fee not found or unauthorized" }, { status: 404 });
        }
        if (existing.amountPaid > 0) {
          return NextResponse.json({ message: "This invoice has payments and is part of your records" }, { status: 409 });
        }

        await prisma.hostelFee.delete({ where: { id } });

        try {
          await cacheDel(`tenant:${companyId}:fee:${id}`);
          await cacheDel(`tenant:${companyId}:fees:*`);
          await cacheDel(`admin:fees:*`);
        } catch (e) { }

      return NextResponse.json({ message: "Fee deleted successfully", data: { id } }, { status: 200 });
    };

    const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
    export const GET = withApiHandler(getFee, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.view"] });
    export const PUT = withApiHandler(updateFee, { ...handlerOptions, requiredPermissions: ["property.manage"] });
    export const PATCH = withApiHandler(updateFee, { ...handlerOptions, requiredPermissions: ["property.manage"] });
    export const DELETE = withApiHandler(deleteFee, { ...handlerOptions, requiredPermissions: ["property.manage"] });
