import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const createFinancingSchema = z.object({
  offerContractId: objectIdSchema.optional().nullable(),
  listingId: objectIdSchema.optional().nullable(),
  applicantName: z.string().trim().min(1).max(120),
  applicantPhone: z.string().trim().max(40).optional().nullable(),
  applicantEmail: z.string().trim().max(120).optional().nullable(),
  lenderName: z.string().trim().max(120).optional().nullable(),
  requestedAmount: z.coerce.number().min(0).default(0),
  depositAmount: z.coerce.number().min(0).default(0),
  tenureMonths: z.coerce.number().int().min(1).max(120).optional().default(36),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const patchFinancingSchema = z.object({
  id: objectIdSchema,
  status: z.enum(["SUBMITTED", "UNDER_REVIEW", "APPROVED", "DECLINED"]).optional(),
  lenderName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    const companyId = context.companyId!;
    const rows = await prisma.financingApplication.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ success: true, data: { results: rows } });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "orders.view"], companyRecords: { offerContractId: "offerContract", listingId: "marketplaceListings" } },
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, createFinancingSchema);
    if (!parsed.success) return parsed.response;

    const d = parsed.data;
    const created = await prisma.financingApplication.create({
      data: {
        companyId,
        offerContractId: d.offerContractId || null,
        listingId: d.listingId || null,
        applicantName: d.applicantName,
        applicantPhone: d.applicantPhone || null,
        applicantEmail: d.applicantEmail || null,
        lenderName: d.lenderName || null,
        requestedAmount: d.requestedAmount,
        depositAmount: d.depositAmount,
        tenureMonths: d.tenureMonths,
        status: "SUBMITTED",
        notes: d.notes || null,
      },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerContractId: "offerContract", listingId: "marketplaceListings" } },
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const parsed = await parseJsonBody(req, patchFinancingSchema);
    if (!parsed.success) return parsed.response;

    const { id, status, lenderName, notes } = parsed.data;
    const existing = await prisma.financingApplication.findFirst({
      where: { id, companyId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ success: false, message: "Financing application not found" }, { status: 404 });
    }

    const updated = await prisma.financingApplication.update({
      where: { id: existing.id },
      data: {
        ...(status !== undefined ? { status } : {}),
        ...(lenderName !== undefined ? { lenderName } : {}),
        ...(notes !== undefined ? { notes } : {}),
      },
    });

    return NextResponse.json({ success: true, data: updated });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerContractId: "offerContract", listingId: "marketplaceListings" } },
);
