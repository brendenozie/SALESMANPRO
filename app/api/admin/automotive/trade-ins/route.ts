import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const createTradeInSchema = z.object({
  offerContractId: objectIdSchema.optional().nullable(),
  clientName: z.string().trim().min(1).max(120),
  clientPhone: z.string().trim().max(40).optional().nullable(),
  vehicleMake: z.string().trim().min(1).max(80),
  vehicleModel: z.string().trim().min(1).max(80),
  vehicleYear: z.coerce.number().int().min(1950).max(2100).optional().nullable(),
  registrationNo: z.string().trim().max(40).optional().nullable(),
  mileageKm: z.coerce.number().int().min(0).optional().nullable(),
  condition: z.string().trim().max(60).optional().nullable(),
  appraisedValue: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const patchTradeInSchema = z.object({
  id: objectIdSchema,
  status: z.enum(["PENDING", "APPROVED", "APPLIED", "DECLINED"]).optional(),
  appraisedValue: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    const companyId = context.companyId!;
    const rows = await prisma.tradeInAppraisal.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ success: true, data: { results: rows } });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "orders.view"], companyRecords: { offerContractId: "offerContract" } },
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, createTradeInSchema);
    if (!parsed.success) return parsed.response;

    const d = parsed.data;
    const created = await prisma.tradeInAppraisal.create({
      data: {
        companyId,
        offerContractId: d.offerContractId || null,
        clientName: d.clientName,
        clientPhone: d.clientPhone || null,
        vehicleMake: d.vehicleMake,
        vehicleModel: d.vehicleModel,
        vehicleYear: d.vehicleYear ?? null,
        registrationNo: d.registrationNo || null,
        mileageKm: d.mileageKm ?? null,
        condition: d.condition || "Good",
        appraisedValue: d.appraisedValue,
        status: "PENDING",
        notes: d.notes || null,
      },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerContractId: "offerContract" } },
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, patchTradeInSchema);
    if (!parsed.success) return parsed.response;

    const { id, status, appraisedValue, notes } = parsed.data;
    const existing = await prisma.tradeInAppraisal.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ success: false, message: "Trade-in appraisal not found" }, { status: 404 });
    }

    const updated = await prisma.tradeInAppraisal.update({
      where: { id: existing.id },
      data: {
        ...(status !== undefined ? { status } : {}),
        ...(appraisedValue !== undefined ? { appraisedValue } : {}),
        ...(notes !== undefined ? { notes } : {}),
      },
    });

    return NextResponse.json({ success: true, data: updated });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerContractId: "offerContract" } },
);
