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
import { isAllowedJobStage, isValidJobStageTransition } from "@/lib/services/verticalProfiles";
import { executeStockMutation } from "@/lib/inventory/inventory-service";
import { generateDocumentNumber } from "@/lib/documents/numbering";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";

function generateJobNumber(vertical: string): string {
  const prefixMap: Record<string, string> = {
    DRYCLEANING_LAUNDRY: "DRY",
    AUTOMOTIVE_REPAIR: "AUTO",
    CLEANING_MAINTENANCE: "CLN",
    PLUMBING_ELECTRICAL: "TECH",
    APPLIANCE_ELECTRONICS: "REP",
    BARBERSHOP: "BARB",
    SALON_BEAUTY: "SAL",
    PHOTOGRAPHY_EVENTS: "PHOTO",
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
    const id = searchParams.get("id");
    const vertical = searchParams.get("vertical") as any;
    const stage = searchParams.get("stage") as any;
    const jobNumber = searchParams.get("jobNumber");

    const whereClause: any = { companyId };
    if (id && /^[0-9a-fA-F]{24}$/.test(id)) whereClause.id = id;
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
        lineItems: true,
        quotations: {
          select: {
            id: true,
            quotationNumber: true,
            status: true,
            totalAmount: true,
            convertedInvoiceId: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    const enriched = jobCards.map((jc) => ({
      ...jc,
      trackingToken: buildSignedTrackingToken(companyId, jc.jobNumber),
    }));

    return NextResponse.json({ success: true, data: enriched }, { status: 200 });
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
      intakeNotes,
      estimatedLaborCost = 0,
      estimatedPartsCost = 0,
      estimatedAmount,
      finalAmount,
    } = body;

    const resolvedInspectionNotes = inspectionNotes ?? intakeNotes ?? null;
    const resolvedLabor = Number(estimatedLaborCost || 0);
    const resolvedParts = Number(estimatedPartsCost || 0);
    const resolvedFinal =
      finalAmount !== undefined
        ? Number(finalAmount)
        : estimatedAmount !== undefined
          ? Number(estimatedAmount)
          : resolvedLabor + resolvedParts;

    if (!customerName || !customerPhone) {
      return NextResponse.json(
        { success: false, error: "customerName and customerPhone are required" },
        { status: 400 }
      );
    }

    if (!isAllowedJobStage(vertical, stage)) {
      return NextResponse.json(
        { success: false, error: `Stage '${stage}' is not valid for vertical '${vertical}'` },
        { status: 400 }
      );
    }

    if (assignedStaffId && /^[0-9a-fA-F]{24}$/.test(assignedStaffId)) {
      const staff = await prisma.staffProfile.findFirst({
        where: { id: assignedStaffId, companyId },
        select: { id: true },
      });
      if (!staff) {
        return NextResponse.json({ success: false, error: "Assigned staff not found in this tenant" }, { status: 404 });
      }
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
        inspectionNotes: resolvedInspectionNotes,
        estimatedLaborCost: resolvedLabor,
        estimatedPartsCost: resolvedParts,
        finalAmount: resolvedFinal,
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
      action,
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
      include: { lineItems: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Job card not found or unauthorized" },
        { status: 404 }
      );
    }

    const recalculateJobCardTotals = async (jcId: string) => {
      const items = await prisma.serviceJobCardLineItem.findMany({ where: { jobCardId: jcId } });
      let parts = 0;
      let labor = 0;
      let fees = 0;
      for (const it of items) {
        if (it.itemType === "PART") parts += Number(it.totalCost || 0);
        else if (it.itemType === "LABOR") labor += Number(it.totalCost || 0);
        else fees += Number(it.totalCost || 0);
      }
      const total = Math.round((parts + labor + fees + Number.EPSILON) * 100) / 100;
      return await prisma.serviceJobCard.update({
        where: { id: jcId },
        data: {
          estimatedPartsCost: Math.round((parts + Number.EPSILON) * 100) / 100,
          estimatedLaborCost: Math.round(((labor + fees) + Number.EPSILON) * 100) / 100,
          finalAmount: total,
        },
        include: {
          booking: true,
          assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
          marketplaceListing: { select: { id: true, name: true } },
          lineItems: true,
          quotations: {
            select: { id: true, quotationNumber: true, status: true, totalAmount: true, convertedInvoiceId: true },
            orderBy: { createdAt: "desc" },
          },
        },
      });
    };

    if (action === "ADD_LINE_ITEM") {
      const itemType = String(body.itemType || "PART").toUpperCase();
      const description = String(body.description || "").trim();
      const quantity = Math.max(0.01, Number(body.quantity || 1));
      const unitCost = Math.max(0, Number(body.unitCost || 0));
      const productId = body.productId && /^[0-9a-fA-F]{24}$/.test(body.productId) ? body.productId : null;

      if (!description) {
        return NextResponse.json({ success: false, error: "Line item description is required" }, { status: 400 });
      }

      if (itemType === "PART" && productId) {
        await executeStockMutation({
          companyId,
          productId,
          movementType: "SALE",
          quantityDelta: -quantity,
          referenceId: existing.id,
          referenceType: "SERVICE_JOB_CARD",
          actorId: context.user?.id || "STAFF",
          reason: `Part consumed on Job Card ${existing.jobNumber}`,
        });
      }

      await prisma.serviceJobCardLineItem.create({
        data: {
          jobCardId: existing.id,
          itemType,
          productId,
          description,
          quantity,
          unitCost,
          totalCost: Math.round((quantity * unitCost + Number.EPSILON) * 100) / 100,
        },
      });

      const updated = await recalculateJobCardTotals(existing.id);
      return NextResponse.json({ success: true, data: updated }, { status: 200 });
    }

    if (action === "REMOVE_LINE_ITEM") {
      const lineItemId = String(body.lineItemId || "");
      if (!/^[0-9a-fA-F]{24}$/.test(lineItemId)) {
        return NextResponse.json({ success: false, error: "Valid lineItemId is required" }, { status: 400 });
      }

      const lineItem = await prisma.serviceJobCardLineItem.findFirst({
        where: { id: lineItemId, jobCardId: existing.id },
      });
      if (!lineItem) {
        return NextResponse.json({ success: false, error: "Line item not found" }, { status: 404 });
      }

      if (lineItem.itemType === "PART" && lineItem.productId) {
        await executeStockMutation({
          companyId,
          productId: lineItem.productId,
          movementType: "RESTOCK",
          quantityDelta: Math.abs(Number(lineItem.quantity || 1)),
          referenceId: existing.id,
          referenceType: "SERVICE_JOB_CARD_REVERSAL",
          actorId: context.user?.id || "STAFF",
          reason: `Part returned from Job Card ${existing.jobNumber}`,
        });
      }

      await prisma.serviceJobCardLineItem.delete({ where: { id: lineItem.id } });
      const updated = await recalculateJobCardTotals(existing.id);
      return NextResponse.json({ success: true, data: updated }, { status: 200 });
    }

    if (action === "CREATE_QUOTATION") {
      const quotationNumber = await generateDocumentNumber(companyId, "QUOTATION");
      const itemsToQuote =
        existing.lineItems.length > 0
          ? existing.lineItems.map((li) => ({
            description: `${li.itemType}: ${li.description}`,
            quantity: Math.max(1, Math.round(li.quantity)),
            unitPrice: li.unitCost,
            taxRate: 0,
            discount: 0,
            totalPrice: li.totalCost,
            productId: li.productId || null,
          }))
          : [
            {
              description:
                existing.diagnosticFindings ||
                existing.inspectionNotes ||
                `Service Work Order ${existing.jobNumber}`,
              quantity: 1,
              unitPrice: Number(body.amount ?? existing.finalAmount ?? 0),
              taxRate: 0,
              discount: 0,
              totalPrice: Number(body.amount ?? existing.finalAmount ?? 0),
              productId: null,
            },
          ];

      const subtotal = itemsToQuote.reduce((s, i) => s + i.totalPrice, 0);
      const nextStage = isAllowedJobStage(existing.vertical, "AWAITING_APPROVAL")
        ? "AWAITING_APPROVAL"
        : existing.stage;
      const prevHist = Array.isArray(existing.auditHistory) ? (existing.auditHistory as any[]) : [];

      const [quotation, updated] = await prisma.$transaction([
        prisma.quotation.create({
          data: {
            quotationNumber,
            companyId,
            jobCardId: existing.id,
            bookingId: existing.bookingId || null,
            customerName: existing.customerName,
            customerPhone: existing.customerPhone,
            subtotal,
            taxAmount: 0,
            discountAmount: 0,
            totalAmount: subtotal,
            status: "SENT",
            notes: body.notes || existing.diagnosticFindings || undefined,
            items: { create: itemsToQuote },
          } as any,
          include: { items: true },
        }),
        prisma.serviceJobCard.update({
          where: { id: existing.id },
          data: {
            stage: nextStage as any,
            finalAmount: subtotal,
            isApprovedByCustomer: nextStage === "AWAITING_APPROVAL" ? false : existing.isApprovedByCustomer,
            auditHistory: [
              ...prevHist,
              {
                actorId: context.user?.id || "STAFF",
                actorRole: context.user?.role || "STAFF",
                fromStage: existing.stage,
                toStage: nextStage,
                reason: `Quotation ${quotationNumber} generated`,
                timestamp: new Date().toISOString(),
              },
            ],
          },
          include: {
            booking: true,
            assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
            marketplaceListing: { select: { id: true, name: true } },
            lineItems: true,
            quotations: {
              select: { id: true, quotationNumber: true, status: true, totalAmount: true, convertedInvoiceId: true },
              orderBy: { createdAt: "desc" },
            },
          },
        }),
      ]);

      return NextResponse.json({ success: true, data: updated, quotation }, { status: 201 });
    }

    if (stage && !isValidJobStageTransition(existing.vertical, existing.stage, stage)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid stage transition from '${existing.stage}' to '${stage}' for vertical '${existing.vertical}'`,
        },
        { status: 400 }
      );
    }

    if (assignedStaffId && /^[0-9a-fA-F]{24}$/.test(assignedStaffId)) {
      const staff = await prisma.staffProfile.findFirst({
        where: { id: assignedStaffId, companyId },
        select: { id: true },
      });
      if (!staff) {
        return NextResponse.json({ success: false, error: "Assigned staff not found in this tenant" }, { status: 404 });
      }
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
        lineItems: true,
        quotations: {
          select: { id: true, quotationNumber: true, status: true, totalAmount: true, convertedInvoiceId: true },
          orderBy: { createdAt: "desc" },
        },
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
