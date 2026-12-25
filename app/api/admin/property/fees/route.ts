import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { CONSUMER_CONTACT, withTenantNames } from "@/lib/properties/tenants";
import { cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { clampLimit } from "@/lib/api/pagination";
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
  room: {
    select: { id: true, roomNumber: true },
  },
  hostelMember: {
    select: {
      id: true,
      memberId: true,
      student: { select: { id: true, firstName: true, lastName: true } },
      consumer: CONSUMER_CONTACT,
    },
  },
};

  const getFees = async (req: Request, context: HandlerContext) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ message: "Tenant context is required" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const page = Number(searchParams.get("page") ?? 1);
    const limit = clampLimit(searchParams.get("limit"), 20, 100);
    const status = searchParams.get("status");
    const skip = (page - 1) * limit;

    const where: any = {
      companyId,
      ...(status && { status }),
    };

    const cacheKey = `tenant:${companyId}:fees:page:${page}:limit:${limit}:status:${status || "all"}`;
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return NextResponse.json(cached, { status: 200 });
  } catch (e) { }

  const [fees, total] = await Promise.all([
    prisma.hostelFee.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: FEE_SELECT,
    }),
    prisma.hostelFee.count({ where }),
  ]);

  const responseData = {
    data: fees.map(withTenantNames),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };

  try {
    await cacheSet(cacheKey, responseData, 60);
  } catch (e) { }

  return NextResponse.json(responseData, { status: 200 });
};

  const createFee = async (req: Request, context: HandlerContext) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ message: "Tenant context is required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      invoiceNumber,
      hostelMemberId,
      roomId,
      rentAmount,
      messAmount = 0,
      dueDate,
    } = body;

      if (!invoiceNumber || !hostelMemberId || !roomId || rentAmount === undefined || !dueDate) {
        return NextResponse.json({ message: "Missing required fields" }, { status: 400 });
      }

      if (!isValidObjectId(hostelMemberId) || !isValidObjectId(roomId)) {
        return NextResponse.json({ message: "Invalid hostelMemberId or roomId" }, { status: 400 });
      }

      const [member, room] = await Promise.all([
        prisma.hostelMember.findFirst({ where: { id: hostelMemberId, companyId }, select: { id: true } }),
        prisma.hostelRoom.findFirst({ where: { id: roomId, block: { companyId } }, select: { id: true } }),
      ]);

      if (!member || !room) {
        return NextResponse.json({ message: "Resident or unit not found for this tenant" }, { status: 404 });
      }

      const totalAmount = Number(rentAmount) + Number(messAmount || 0);
      if (!(totalAmount > 0) || Number(rentAmount) < 0 || Number(messAmount || 0) < 0) {
        return NextResponse.json({ message: "Enter the amount to bill" }, { status: 400 });
      }
      if (await prisma.hostelFee.findUnique({ where: { invoiceNumber: String(invoiceNumber) }, select: { id: true } })) {
        return NextResponse.json({ message: "This invoice number is already used" }, { status: 409 });
      }

      const newFee = await prisma.hostelFee.create({
        data: {
          invoiceNumber,
          rentAmount: Number(rentAmount),
          messAmount: Number(messAmount || 0),
          totalAmount,
          dueDate: new Date(dueDate),
          status: "PENDING",
          hostelMember: { connect: { id: hostelMemberId } },
          room: { connect: { id: roomId } },
          companyId,
        },
        select: FEE_SELECT,
      });

      try {
        await cacheDel(`tenant:${companyId}:fees:*`);
        await cacheDel(`admin:fees:*`);
      } catch (e) { }

      return NextResponse.json({ data: withTenantNames(newFee), message: "Fee created successfully" }, { status: 201 });
    };

    const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
    export const GET = withApiHandler(getFees, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.view"] });
    export const POST = withApiHandler(createFee, { ...handlerOptions, requiredPermissions: ["property.manage"] });
