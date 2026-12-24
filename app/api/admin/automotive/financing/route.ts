import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { findLeadCompany, seesOwnLeadsOnly } from "@/lib/properties/leads";
import { tellRequestOutcome } from "@/lib/automotive/requests";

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
    // Staff with own-record access see the requests whose enquiry is assigned to them.
    const mine = seesOwnLeadsOnly(context.authContext)
      ? (await prisma.inquiry.findMany({ where: { companyId, kind: "FINANCING", assignedToAgentId: context.user!.id }, select: { id: true } })).map((i) => i.id)
      : null;
    const rows = await prisma.financingApplication.findMany({
      where: { companyId, ...(mine ? { inquiryId: { in: mine } } : {}) },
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
    });
    const lead = existing && seesOwnLeadsOnly(context.authContext)
      ? await prisma.inquiry.findFirst({ where: { id: existing.inquiryId || "000000000000000000000000", companyId, assignedToAgentId: context.user!.id }, select: { id: true } })
      : true;
    if (!existing || !lead) {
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

    const company = status && status !== existing.status && status !== "SUBMITTED" ? await findLeadCompany(companyId) : null;
    if (company) {
      const amount = `${company.currency || "KES"} ${updated.requestedAmount.toLocaleString("en-US")}`;
      const text: Record<string, string> = {
        UNDER_REVIEW: `Your financing request for ${amount} is being reviewed${updated.lenderName ? ` by ${updated.lenderName}` : ""}. We will tell you the decision.`,
        APPROVED: `Good news: your financing request for ${amount} has been approved${updated.lenderName ? ` by ${updated.lenderName}` : ""}. We will contact you about the next steps.`,
        DECLINED: `Your financing request for ${amount} was not approved this time. Reply if you would like to discuss other options.`,
      };
      await tellRequestOutcome(company, { inquiryId: updated.inquiryId, name: updated.applicantName, email: updated.applicantEmail, phone: updated.applicantPhone }, {
        key: `financing-${updated.status}`, subject: "Your financing request", text: text[updated.status],
        staffNote: `Financing ${updated.status.toLowerCase().replace("_", " ")}`, by: context.user?.name || context.user?.email,
      });
    }
    return NextResponse.json({ success: true, data: updated });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerContractId: "offerContract", listingId: "marketplaceListings" } },
);
