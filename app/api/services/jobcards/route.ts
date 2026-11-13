/**
 * app/api/services/jobcards/route.ts
 *
 * Tenant-Isolated Operational Work Orders & Job Cards API:
 * - Drycleaning & Laundry (garment inspection, tagging, washing, QC, ready)
 * - Automotive Repair & Mechanics (diagnostics, job cards, parts, labor)
 * - Cleaning & Maintenance (rooms, supervisor inspection, checklists)
 * - Technical / Appliance Repair
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { NotificationService } from "@/lib/notifications/notificationService";

function generateJobNumber(vertical: string): string {
  const prefixMap: Record<string, string> = {
    DRYCLEANING_LAUNDRY: "DRY",
    AUTOMOTIVE_REPAIR: "AUTO",
    CLEANING_MAINTENANCE: "CLN",
    PLUMBING_ELECTRICAL: "TECH",
    APPLIANCE_ELECTRONICS: "REP",
    BARBERSHOP: "BARB",
    SALON_BEAUTY: "SAL",
  };
  const prefix = prefixMap[vertical] || "JOB";
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${Date.now().toString().slice(-4)}${randomSuffix}`;
}

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const vertical = searchParams.get("vertical") as any;
    const stage = searchParams.get("stage") as any;
    const jobNumber = searchParams.get("jobNumber");

    const whereClause: any = { companyId };
    if (vertical) whereClause.vertical = vertical;
    if (stage) whereClause.stage = stage;
    if (jobNumber) whereClause.jobNumber = jobNumber;

    const jobCards = await prisma.serviceJobCard.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        booking: true,
        assignedStaff: {
          select: { id: true, jobTitle: true, user: { select: { name: true, phone: true } } },
        },
        marketplaceListing: {
          select: { id: true, name: true, finalPrice: true },
        },
      },
    });

    return NextResponse.json({ success: true, data: jobCards }, { status: 200 });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const body = await req.json();
    const {
      bookingId,
      orderId,
      marketplaceListingId,
      vertical = "GENERAL_SERVICE",
      stage = "INTAKE",
      customerName,
      customerPhone,
      assignedStaffId,
      servicePayload,
      diagnosticFindings,
      estimatedReadyDate,
      inspectionNotes,
      estimatedLaborCost = 0,
      estimatedPartsCost = 0,
      finalAmount = 0,
    } = body;

    if (!customerName || !customerPhone) {
      return NextResponse.json(
        { success: false, error: "customerName and customerPhone are required" },
        { status: 400 }
      );
    }

    // Verify booking belongs to this tenant if linked
    if (bookingId && /^[0-9a-fA-F]{24}$/.test(bookingId)) {
      const booking = await prisma.serviceBooking.findFirst({
        where: { id: bookingId, companyId },
        select: { id: true },
      });
      if (!booking) {
        return NextResponse.json({ success: false, error: "Booking not found in this tenant" }, { status: 404 });
      }
    }

    const jobNumber = generateJobNumber(vertical);
    const initialAudit = [
      {
        actorId: context.user?.id || "STAFF",
        actorRole: context.user?.role || "STAFF",
        fromStage: null,
        toStage: stage,
        timestamp: new Date().toISOString(),
      },
    ];

    const jobCard = await prisma.serviceJobCard.create({
      data: {
        companyId,
        bookingId: bookingId || null,
        orderId: orderId || null,
        marketplaceListingId: marketplaceListingId || null,
        assignedStaffId: assignedStaffId || null,
        jobNumber,
        vertical,
        stage,
        customerName,
        customerPhone,
        servicePayload: servicePayload || null,
        diagnosticFindings: diagnosticFindings || null,
        estimatedReadyDate: estimatedReadyDate ? new Date(estimatedReadyDate) : null,
        inspectionNotes: inspectionNotes || null,
        estimatedLaborCost: Number(estimatedLaborCost),
        estimatedPartsCost: Number(estimatedPartsCost),
        finalAmount: Number(finalAmount),
        auditHistory: initialAudit,
      },
      include: {
        assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
        marketplaceListing: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ success: true, data: jobCard }, { status: 201 });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  }
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const body = await req.json();
    const {
      id: rawId,
      jobCardId,
      stage,
      servicePayload,
      diagnosticFindings,
      inspectionNotes,
      estimatedLaborCost,
      estimatedPartsCost,
      finalAmount,
      isApprovedByCustomer,
      assignedStaffId,
      actualCompletedDate,
      collectBalance,
    } = body;
    const id = rawId || jobCardId;

    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return NextResponse.json({ success: false, error: "Valid job card ID is required" }, { status: 400 });
    }

    // Strict tenant ownership check before mutation (Prevents IDOR)
    const existing = await prisma.serviceJobCard.findFirst({
      where: { id, companyId },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Job card not found or unauthorized" },
        { status: 404 }
      );
    }

    const prevHistory = Array.isArray(existing.auditHistory)
      ? (existing.auditHistory as any[])
      : [];

    const updateData: any = {};
    if (stage) {
      updateData.stage = stage;
      updateData.auditHistory = [
        ...prevHistory,
        {
          actorId: context.user?.id || "STAFF",
          actorRole: context.user?.role || "STAFF",
          fromStage: existing.stage,
          toStage: stage,
          timestamp: new Date().toISOString(),
        },
      ];
    }
    if (servicePayload !== undefined) updateData.servicePayload = servicePayload;
    if (diagnosticFindings !== undefined) updateData.diagnosticFindings = diagnosticFindings;
    if (inspectionNotes !== undefined) updateData.inspectionNotes = inspectionNotes;
    if (estimatedLaborCost !== undefined) updateData.estimatedLaborCost = Number(estimatedLaborCost);
    if (estimatedPartsCost !== undefined) updateData.estimatedPartsCost = Number(estimatedPartsCost);
    if (finalAmount !== undefined) updateData.finalAmount = Number(finalAmount);
    if (isApprovedByCustomer !== undefined) updateData.isApprovedByCustomer = Boolean(isApprovedByCustomer);
    if (assignedStaffId !== undefined) updateData.assignedStaffId = assignedStaffId || null;
    if (stage === "COMPLETED") {
      updateData.actualCompletedDate = actualCompletedDate ? new Date(actualCompletedDate) : new Date();
    }

    const updated = await prisma.serviceJobCard.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        booking: true,
        assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
        marketplaceListing: { select: { id: true, name: true } },
      },
    });

    if (collectBalance && existing.bookingId) {
      await prisma.serviceBooking.updateMany({
        where: { id: existing.bookingId, companyId },
        data: {
          depositPaid: true,
          ...(finalAmount !== undefined ? { totalAmount: Number(finalAmount) } : {}),
        },
      });
    }

    if (stage && (stage === "READY_FOR_COLLECTION" || stage === "COMPLETED" || stage === "AWAITING_APPROVAL")) {
      NotificationService.publishEvent({
        companyId,
        eventType: stage === "COMPLETED" ? "ORDER_FULFILLED" : "ORDER_UPDATED",
        scope: "STORE",
        severity: "INFO",
        title: `Job ${existing.jobNumber}: ${stage.replace(/_/g, " ")}`,
        message: `Work order ${existing.jobNumber} for ${existing.customerName} moved to ${stage}.`,
        resourceType: "order",
        resourceId: existing.id,
        recipientPolicy: { type: "STORE_STAFF" },
        idempotencyKey: `notif-job-${existing.id}-${stage}-${prevHistory.length}`,
        metadata: { jobCardId: existing.id, jobNumber: existing.jobNumber, stage },
      }).catch(() => { });
    }

    return NextResponse.json({ success: true, data: updated }, { status: 200 });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
  }
);
