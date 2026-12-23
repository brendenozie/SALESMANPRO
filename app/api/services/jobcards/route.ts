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
import { withApiHandler, type HandlerFn } from "@/lib/hooks/withApiHandler";
import { NotificationService } from "@/lib/notifications/notificationService";
import { isAllowedJobStage, isValidJobStageTransition } from "@/lib/services/verticalProfiles";
import { executeStockMutation } from "@/lib/inventory/inventory-service";
import { generateDocumentNumber } from "@/lib/documents/numbering";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
import { notifyCustomerJobCardStage } from "@/lib/services/jobCardNotifier";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { fetchUnifiedBookingsForCompany } from "@/lib/services/unifiedBookingsReader";
import { generateJobNumber } from "@/lib/services/jobCardSync";
import { moveBookingWithJob, withJobBooking } from "@/lib/services/jobCardLifecycle";
import {
  ALLOWED_BOOKING_TRANSITIONS,
  applyTransition,
  BookingInputError,
  SlotConflictError,
  StateTransitionError,
} from "@/lib/services/serviceLifecycle";
import { getBookingBalance } from "@/lib/services/bookingBalance";
import { recordBookingPayment } from "@/lib/services/bookingPayment";
import { bookingScope, isOwnRecordsOnly, jobCardScope, SERVICE_PAYMENTS, SERVICE_VIEW } from "@/lib/services/serviceAccess";
import { hasAnyPermission } from "@/lib/rbac";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isUnset } from "@/lib/isUnset";

const requestPayloadSchema = z.object({}).passthrough();

/** Turns expected refusals into a clear answer instead of a server error. */
const explainRefusals =
  (handler: HandlerFn): HandlerFn =>
  async (req, context, routeContext) => {
    try {
      return await handler(req, context, routeContext);
    } catch (error: any) {
      if (error instanceof SlotConflictError || error instanceof StateTransitionError || error instanceof BookingInputError) {
        return NextResponse.json({ success: false, error: error.message.replace(/^Slot conflict: /, "") }, { status: error.statusCode === 400 ? 409 : error.statusCode });
      }
      throw error;
    }
  };

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const { searchParams } = new URL(req.url);
    const storeSlug = searchParams.get("slug")?.trim();
    let companyId = context.companyId;
    if (storeSlug) {
      const storeBySlug = await prisma.company.findFirst({
        where: /^[0-9a-fA-F]{24}$/.test(storeSlug)
          ? { OR: [{ slug: storeSlug }, { id: storeSlug }] }
          : { slug: storeSlug },
        select: { id: true },
      });
      if (storeBySlug) {
        const authScope = await resolveAuthorizedCompany(context.user as any, storeBySlug.id);
        if (!authScope.authorized) {
          return NextResponse.json({ success: false, error: "Forbidden for this store" }, { status: 403 });
        }
        companyId = authScope.companyId;
      }
    }
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }
    const id = searchParams.get("id");
    const vertical = searchParams.get("vertical") as any;
    const stage = searchParams.get("stage") as any;
    const jobNumber = searchParams.get("jobNumber");
    const search = (searchParams.get("search") || "").trim();
    const assignedStaffId = searchParams.get("assignedStaffId");
    const unassignedOnly = searchParams.get("unassignedOnly") === "true";
    const overdueOnly = searchParams.get("overdueOnly") === "true";
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const includeMeta = searchParams.get("includeMeta") === "true";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 100)));

    const ownOnly = isOwnRecordsOnly(context.authContext);
    const whereClause: any = { companyId, ...jobCardScope(context.authContext) };
    if (id && /^[0-9a-fA-F]{24}$/.test(id) && !whereClause.id) whereClause.id = id;
    if (vertical) whereClause.vertical = vertical;
    if (stage) whereClause.stage = stage;
    if (jobNumber) whereClause.jobNumber = jobNumber;
    if (unassignedOnly) {
      // Added to the own-records condition, never in place of it.
      whereClause.AND = [...(whereClause.AND || []), isUnset("assignedStaffId")];
    } else if (assignedStaffId && /^[0-9a-fA-F]{24}$/.test(assignedStaffId)) {
      whereClause.assignedStaffId = assignedStaffId;
    }
    if (overdueOnly) {
      whereClause.estimatedReadyDate = { lt: new Date() };
      whereClause.stage = { notIn: ["COMPLETED", "CANCELLED", "DELIVERED"] };
    }
    if (dateFrom || dateTo) {
      whereClause.createdAt = {
        ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
        ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
      };
    }
    if (search) {
      whereClause.OR = [
        { jobNumber: { contains: search, mode: "insensitive" } },
        { customerName: { contains: search, mode: "insensitive" } },
        { customerPhone: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, jobCards] = await Promise.all([
      prisma.serviceJobCard.count({ where: whereClause }),
      prisma.serviceJobCard.findMany({
        where: whereClause,
        // Newest work first; a technician sees what is due next.
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          booking: true,
          consumer: {
            select: { id: true, loginCode: true, loyaltyPoints: true, loyaltyTier: true },
          },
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
              version: true,
              status: true,
              totalAmount: true,
              convertedInvoiceId: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
      }),
    ]);

    const enriched = jobCards.map((jc: any) => ({
      ...jc,
      trackingToken: buildSignedTrackingToken(companyId, jc.jobNumber),
      balance: getBookingBalance(jc.booking || { totalAmount: jc.finalAmount, amountPaid: jc.orderId ? jc.finalAmount : 0 }, jc),
    }));

    let workspaceMeta: any = undefined;
    if (includeMeta) {
      const now = new Date();
      const [staffProfiles, recentBookings, listings, standaloneServices, products, activeCustomerPackages] = await Promise.all([
        prisma.staffProfile.findMany({
          where: { companyId, employmentStatus: "ACTIVE", ...(ownOnly ? { id: context.authContext?.staffProfileId || undefined } : {}) },
          select: { id: true, jobTitle: true, user: { select: { name: true } } },
          orderBy: { createdAt: "asc" },
        }),
        fetchUnifiedBookingsForCompany(companyId, {
          limit: 100,
          excludeInactive: true,
          bookingWhere: bookingScope(context.authContext),
          serviceBookingsOnly: ownOnly,
        }).then((rows) =>
          rows.map((b) => ({
            id: b.id,
            source: b.source,
            bookingReference: b.bookingReference,
            customerName: b.customerName,
            customerPhone: b.customerPhone,
            consumerId: b.consumerId,
            vertical: b.vertical,
            pricingModel: b.pricingModel,
            customerPackageId: b.customerPackageId,
            notes: b.notes || b.serviceName,
            totalAmount: b.totalAmount,
            bookingDate: b.bookingDate,
            startTime: b.startTime,
            channel: b.channel,
            status: b.status,
            depositPaid: b.depositPaid,
            depositAmount: b.depositAmount,
            assignedStaffId: b.assignedStaffId,
            marketplaceListingId: b.marketplaceListingId,
            marketplaceListing: b.marketplaceListingId
              ? { id: b.marketplaceListingId, name: b.marketplaceListingName || b.serviceName }
              : b.serviceName
                ? { id: null, name: b.serviceName }
                : null,
            jobCards: b.jobCards,
          })),
        ),
        // Match /admin/[slug]/services & /store-packages: load all store marketplaceListings and filter PACKAGE/REJECTED/SOLD in JS
        prisma.marketplaceListings.findMany({
          where: {
            companyId,
          },
          select: {
            id: true,
            name: true,
            itemType: true,
            finalPrice: true,
            sellingPrice: true,
            category: true,
            quantity: true,
            productId: true,
            status: true,
          },
          orderBy: { name: "asc" },
          take: 500,
        }),
        prisma.service.findMany({
          where: { companyId },
          select: {
            id: true,
            name: true,
            price: true,
            duration: true,
          },
          orderBy: { name: "asc" },
          take: 300,
        }),
        prisma.product.findMany({
          where: { companyId },
          select: {
            id: true,
            name: true,
            category: true,
            quantity: true,
            costPrice: true,
            sellingPrice: true,
            finalPrice: true,
            inventoryItems: {
              where: { companyId },
              select: { quantity: true },
            },
          },
          orderBy: { name: "asc" },
          take: 300,
        }),
        // Separate active CustomerPackages for cost-offset / entitlement redemption (never mixed with deliverables)
        prisma.customerPackage.findMany({
          where: {
            companyId: ownOnly ? { in: [] } : companyId,
            status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          select: {
            id: true,
            voucherCode: true,
            packageName: true,
            tierName: true,
            consumerId: true,
            customerName: true,
            customerPhone: true,
            customerEmail: true,
            expiresAt: true,
            status: true,
            entitlements: {
              where: { status: "ACTIVE", remainingUnits: { gt: 0 } },
              select: {
                id: true,
                title: true,
                componentType: true,
                targetId: true,
                totalUnits: true,
                remainingUnits: true,
                unitValue: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
      ]);

      const linkedProductIds = new Set<string>();
      const validListings = listings.filter((l) => {
        const normType = String(l.itemType || "PRODUCT").toUpperCase();
        if (normType === "PACKAGE" || l.status === "REJECTED" || l.status === "SOLD") return false;
        if (l.productId) linkedProductIds.add(l.productId);
        return true;
      });

      const mergedDeliverables = [
        ...validListings.map((l) => ({
          id: l.id,
          source: "MARKETPLACE" as const,
          marketplaceListingId: l.id,
          name: l.name,
          itemType: String(l.itemType || "SERVICE").toUpperCase(),
          finalPrice: l.finalPrice,
          sellingPrice: l.sellingPrice,
          category: l.category,
          productId: l.productId,
          serviceId: null,
        })),
        ...products
          .filter((p) => !linkedProductIds.has(p.id))
          .map((p) => ({
            id: `prod:${p.id}`,
            source: "PRODUCT" as const,
            marketplaceListingId: null,
            name: p.name,
            itemType: "PRODUCT",
            finalPrice: p.finalPrice || p.sellingPrice || 0,
            sellingPrice: p.sellingPrice || p.finalPrice || 0,
            category: p.category || "Product",
            productId: p.id,
            serviceId: null,
          })),
        ...standaloneServices.map((s) => ({
          id: `svc:${s.id}`,
          source: "SERVICE" as const,
          marketplaceListingId: null,
          name: s.name,
          itemType: "SERVICE",
          finalPrice: s.price,
          sellingPrice: s.price,
          category: s.duration || "Service",
          productId: null,
          serviceId: s.id,
        })),
      ];

      workspaceMeta = {
        staffList: staffProfiles.map((s) => ({
          id: s.id,
          name: s.user?.name || s.jobTitle || "Staff",
          jobTitle: s.jobTitle,
        })),
        bookingsList: recentBookings,
        serviceListings: mergedDeliverables,
        activeCustomerPackages: activeCustomerPackages.filter((cp) => cp.entitlements.length > 0),
        inventoryProducts: products.map((p) => {
          const invSum = (p.inventoryItems || []).reduce((sum, it) => sum + Number(it.quantity || 0), 0);
          const availableQuantity = invSum > 0 ? invSum : Number(p.quantity ?? 0);
          return {
            id: p.id,
            name: p.name,
            costPrice: ownOnly ? undefined : p.costPrice,
            sellingPrice: p.finalPrice || p.sellingPrice || 0,
            availableQuantity,
          };
        }),
      };
    }

    return NextResponse.json(
      { success: true, companyId, data: enriched, meta: { total, page, limit }, workspaceMeta },
      { status: 200 }
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: [...SERVICE_VIEW, "logistics.view", "logistics.manage", "pos.access"],
  }
);

export const POST = withApiHandler(
  explainRefusals(async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const {
      bookingId,
      orderId,
      consumerId,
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
      allowMultiple = false,
      applyPackageOffset,
      selectedItemName,
      selectedItemType,
    } = body;

    let packageOffsetNote = "";
    let packageOffsetAmount = 0;
    let packageCreditLabel = "";

    if (
      applyPackageOffset &&
      applyPackageOffset.customerPackageId &&
      applyPackageOffset.entitlementId
    ) {
      const { redeemPackageEntitlement } = await import("@/lib/packages/packageFulfilment");
      const redeemResult = await redeemPackageEntitlement({
        companyId,
        customerPackageId: String(applyPackageOffset.customerPackageId),
        entitlementId: String(applyPackageOffset.entitlementId),
        unitsUsed: 1,
        actorUserId: context.user?.id,
        serviceBookingId: bookingId && /^[0-9a-fA-F]{24}$/.test(bookingId) ? bookingId : undefined,
        notes: `Cost offset applied during Job Card intake`,
        idempotencyKey: `jc-intake-offset:${companyId}:${applyPackageOffset.customerPackageId}:${applyPackageOffset.entitlementId}:${Date.now()}`,
      });
      const redeemedEntitlement = "entitlement" in redeemResult ? redeemResult.entitlement : undefined;
      packageOffsetAmount = Math.max(0, Number(applyPackageOffset.offsetAmount || 0));
      const voucherLabel = applyPackageOffset.voucherCode || applyPackageOffset.customerPackageId.slice(-6);
      const entTitle = redeemedEntitlement?.title || applyPackageOffset.entitlementTitle || "Package Credit";
      packageCreditLabel = `Package Credit: ${voucherLabel} · ${entTitle}`;
      packageOffsetNote = `[Package Offset: ${voucherLabel} · ${entTitle} (-KES ${packageOffsetAmount.toLocaleString()})]`;
    }

    const resolvedInspectionNotes = [inspectionNotes ?? intakeNotes ?? "", packageOffsetNote]
      .filter(Boolean)
      .join(" ")
      .trim() || null;
    const resolvedLabor = Number(estimatedLaborCost || 0);
    const resolvedParts = Number(estimatedPartsCost || 0);
    const rawFinal =
      finalAmount !== undefined
        ? Number(finalAmount)
        : estimatedAmount !== undefined
          ? Number(estimatedAmount)
          : resolvedLabor + resolvedParts;
    const resolvedFinal = Math.max(0, Number((rawFinal - packageOffsetAmount).toFixed(2)));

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
        where: { id: assignedStaffId, companyId, employmentStatus: "ACTIVE" },
        select: { id: true },
      });
      if (!staff) {
        return NextResponse.json(
          { success: false, error: "Active assigned staff not found in this tenant" },
          { status: 404 }
        );
      }
    }

    // Someone limited to their own work can only open a card for themselves.
    const ownStaffId = isOwnRecordsOnly(context.authContext) ? context.authContext?.staffProfileId : null;

    // Verify booking, order, listing, and consumer belong to this tenant if linked
    let linkedBooking: any = null;
    let resolvedConsumerId: string | null = null;
    if (consumerId && /^[0-9a-fA-F]{24}$/.test(consumerId)) {
      const consumer = await prisma.consumer.findFirst({
        where: { companyId, OR: [{ id: consumerId }, { userId: consumerId }] },
        select: { id: true },
      });
      if (!consumer) {
        return NextResponse.json({ success: false, error: "Customer not found in this tenant" }, { status: 404 });
      }
      resolvedConsumerId = consumer.id;
    }

    if (bookingId && /^[0-9a-fA-F]{24}$/.test(bookingId)) {
      const booking = await prisma.serviceBooking.findFirst({
        where: { id: bookingId, companyId, ...bookingScope(context.authContext) },
        select: { id: true, consumerId: true, marketplaceListingId: true, assignedStaffId: true, status: true },
      });
      if (booking && ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(booking.status)) {
        return NextResponse.json({ success: false, error: "This booking is closed, so work cannot start on it." }, { status: 409 });
      }
      linkedBooking = booking;
      if (!booking) {
        return NextResponse.json({ success: false, error: "Booking not found in this tenant" }, { status: 404 });
      }
      if (!resolvedConsumerId && booking.consumerId) resolvedConsumerId = booking.consumerId;
    }

    if (orderId && /^[0-9a-fA-F]{24}$/.test(orderId)) {
      const order = await prisma.customerOrder.findFirst({
        where: { id: orderId, companyId },
        select: { id: true },
      });
      if (!order) {
        return NextResponse.json({ success: false, error: "Order not found in this tenant" }, { status: 404 });
      }
    }

    if (marketplaceListingId && /^[0-9a-fA-F]{24}$/.test(marketplaceListingId)) {
      const listing = await prisma.marketplaceListings.findFirst({
        where: { id: marketplaceListingId, companyId },
        select: { id: true },
      });
      if (!listing) {
        return NextResponse.json({ success: false, error: "Service listing not found in this tenant" }, { status: 404 });
      }
    }

    // Prevent accidental duplicate job cards for the same booking or order
    if (!allowMultiple && (bookingId || orderId)) {
      const dupOr: any[] = [];
      if (bookingId && /^[0-9a-fA-F]{24}$/.test(bookingId)) dupOr.push({ bookingId });
      if (orderId && /^[0-9a-fA-F]{24}$/.test(orderId)) dupOr.push({ orderId });
      if (dupOr.length > 0) {
        const existingCard = await prisma.serviceJobCard.findFirst({
          where: { companyId, stage: { not: "CANCELLED" }, OR: dupOr },
          include: {
            booking: true,
            consumer: { select: { id: true, loginCode: true } },
            assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true, phone: true } } } },
            marketplaceListing: { select: { id: true, name: true, finalPrice: true } },
            lineItems: true,
            quotations: {
              select: { id: true, quotationNumber: true, version: true, status: true, totalAmount: true, convertedInvoiceId: true },
              orderBy: { createdAt: "desc" },
            },
          },
        });
        if (existingCard) {
          return NextResponse.json(
            {
              success: true,
              alreadyExists: true,
              data: { ...existingCard, trackingToken: buildSignedTrackingToken(companyId, existingCard.jobNumber) },
            },
            { status: 200 }
          );
        }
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

    const initialLineItems: Array<{
      itemType: string;
      productId: string | null;
      description: string;
      quantity: number;
      unitCost: number;
      totalCost: number;
    }> = [];

    if (rawFinal > 0) {
      const desc =
        String(selectedItemName || "").trim() ||
        String(inspectionNotes || intakeNotes || "").trim() ||
        `Initial ${vertical.replace(/_/g, " ")} Work Order`;
      initialLineItems.push({
        itemType: String(selectedItemType || "").toUpperCase() === "PRODUCT" ? "PART" : "LABOR",
        productId: null,
        description: desc,
        quantity: 1,
        unitCost: rawFinal,
        totalCost: rawFinal,
      });
    }

    if (packageOffsetAmount > 0 && packageCreditLabel) {
      initialLineItems.push({
        itemType: "FEE",
        productId: null,
        description: packageCreditLabel,
        quantity: 1,
        unitCost: -packageOffsetAmount,
        totalCost: -packageOffsetAmount,
      });
    }

    // Verify bookingId belongs to ServiceBooking if provided; otherwise preserve sourceBookingId in servicePayload
    let resolvedServiceBookingId: string | null = null;
    let resolvedServicePayload: Record<string, any> | null = servicePayload ? { ...servicePayload } : null;
    if (bookingId && /^[0-9a-fA-F]{24}$/.test(bookingId)) {
      const sbExists = await prisma.serviceBooking.findFirst({
        where: { id: bookingId, companyId },
        select: { id: true },
      });
      if (sbExists) {
        resolvedServiceBookingId = sbExists.id;
      } else {
        resolvedServicePayload = {
          ...(resolvedServicePayload || {}),
          sourceBookingId: bookingId,
        };
      }
    }

    const actor = { id: context.user?.id || "STAFF", role: context.user?.role || "STAFF" };
    const { jobCard, alreadyExists } = await withJobBooking({ companyId, bookingId: resolvedServiceBookingId }, actor, async (tx, changes) => {
      // Checked again here, where two simultaneous requests cannot both pass.
      if (!allowMultiple && resolvedServiceBookingId) {
        const open = await tx.serviceJobCard.findFirst({
          where: { companyId, bookingId: resolvedServiceBookingId, stage: { not: "CANCELLED" } },
          include: { assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } }, marketplaceListing: { select: { id: true, name: true } }, lineItems: true },
        });
        if (open) return { jobCard: open, alreadyExists: true };
      }
      const jobCard = await tx.serviceJobCard.create({
      data: {
        companyId,
        bookingId: resolvedServiceBookingId,
        orderId: orderId || null,
        consumerId: resolvedConsumerId,
        marketplaceListingId:
          marketplaceListingId && /^[0-9a-fA-F]{24}$/.test(marketplaceListingId)
            ? marketplaceListingId
            : null,
        assignedStaffId: ownStaffId || assignedStaffId || linkedBooking?.assignedStaffId || null,
        jobNumber,
        vertical,
        stage,
        customerName,
        customerPhone,
        servicePayload: resolvedServicePayload,
        diagnosticFindings: diagnosticFindings || null,
        estimatedReadyDate: estimatedReadyDate ? new Date(estimatedReadyDate) : null,
        beforePhotos: Array.isArray(body.beforePhotos) ? body.beforePhotos : [],
        inspectionNotes: resolvedInspectionNotes,
        estimatedLaborCost: resolvedLabor,
        estimatedPartsCost: resolvedParts,
        finalAmount: resolvedFinal,
        auditHistory: initialAudit,
        ...(initialLineItems.length > 0 ? { lineItems: { create: initialLineItems } } : {}),
      },
      include: {
        assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
        marketplaceListing: { select: { id: true, name: true } },
        lineItems: true,
      },
    });

      await moveBookingWithJob(tx, changes, jobCard, stage, actor);
      return { jobCard, alreadyExists: false };
    });

    return NextResponse.json({ success: true, alreadyExists, data: jobCard }, { status: alreadyExists ? 200 : 201 });
  }),
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["services.manage"],
  }
);

export const PATCH = withApiHandler(
  explainRefusals(async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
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
      estimatedReadyDate,
      beforePhotos,
      afterPhotos,
      customerSignature,
      collectBalance,
    } = body;
    const id = rawId || jobCardId;

    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return NextResponse.json({ success: false, error: "Valid job card ID is required" }, { status: 400 });
    }

    // Strict tenant ownership check before mutation (Prevents IDOR)
    const auth = context.authContext;
    const ownOnly = isOwnRecordsOnly(auth);
    const actor = { id: context.user?.id || "STAFF", role: context.user?.role || "STAFF" };
    const existing = await prisma.serviceJobCard.findFirst({
      where: { id, companyId, ...(ownOnly ? jobCardScope(auth) : {}) },
      include: { lineItems: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Job card not found or unauthorized" },
        { status: 404 }
      );
    }

    if (ownOnly && (assignedStaffId !== undefined || finalAmount !== undefined || action === "APPLY_PACKAGE_OFFSET")) {
      return NextResponse.json(
        { success: false, error: "Ask a manager to reassign this job or change its price." },
        { status: 403 }
      );
    }
    if (collectBalance && ownOnly && !hasAnyPermission(auth, SERVICE_PAYMENTS)) {
      return NextResponse.json({ success: false, error: "You do not have permission to record payments." }, { status: 403 });
    }
    if (["COMPLETED", "CANCELLED"].includes(existing.stage) && ["ADD_LINE_ITEM", "REMOVE_LINE_ITEM", "APPLY_PACKAGE_OFFSET"].includes(action)) {
      return NextResponse.json({ success: false, error: "This job is closed, so its items cannot change." }, { status: 409 });
    }

    const recalculateJobCardTotals = async (jcId: string, txClient: any = prisma) => {
      const items = await txClient.serviceJobCardLineItem.findMany({ where: { jobCardId: jcId } });
      let parts = 0;
      let labor = 0;
      let fees = 0;
      for (const it of items) {
        if (it.itemType === "PART") parts += Number(it.totalCost || 0);
        else if (it.itemType === "LABOR") labor += Number(it.totalCost || 0);
        else fees += Number(it.totalCost || 0);
      }
      const total = Math.max(0, Math.round((parts + labor + fees + Number.EPSILON) * 100) / 100);
      return await txClient.serviceJobCard.update({
        where: { id: jcId },
        data: {
          estimatedPartsCost: Math.round((parts + Number.EPSILON) * 100) / 100,
          estimatedLaborCost: Math.round(((labor + fees) + Number.EPSILON) * 100) / 100,
          finalAmount: total,
        },
        include: {
          booking: true,
          consumer: { select: { id: true, loginCode: true } },
          assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
          marketplaceListing: { select: { id: true, name: true } },
          lineItems: true,
          quotations: {
            select: { id: true, quotationNumber: true, version: true, status: true, totalAmount: true, convertedInvoiceId: true },
            orderBy: { createdAt: "desc" },
          },
        },
      });
    };

    if (action === "ADD_LINE_ITEM") {
      const itemType = String(body.itemType || "PART").toUpperCase();
      let description = String(body.description || "").trim();
      const rawQty = Number(body.quantity || 1);
      const productId = body.productId && /^[0-9a-fA-F]{24}$/.test(body.productId) ? body.productId : null;
      const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;

      if (itemType === "PART" && productId && (!Number.isInteger(rawQty) || rawQty < 1)) {
        return NextResponse.json(
          { success: false, error: "Inventory-backed PART quantity must be a positive whole integer" },
          { status: 400 }
        );
      }
      const quantity = itemType === "PART" && productId ? rawQty : Math.max(0.01, rawQty);

      if (idempotencyKey) {
        const dupLog = await prisma.inventoryLog.findFirst({
          where: {
            action: "SALE",
            details: { contains: `idempotencyKey\":\"${idempotencyKey}\"` },
          },
          select: { id: true },
        });
        if (dupLog) {
          const currentCard = await recalculateJobCardTotals(existing.id);
          return NextResponse.json({ success: true, alreadyExists: true, data: currentCard }, { status: 200 });
        }
      }

      let resolvedUnitCost = Math.max(0, Number(body.unitCost || 0));
      if (itemType === "PART" && productId) {
        const product = await prisma.product.findFirst({
          where: { id: productId, companyId },
          select: { id: true, name: true, finalPrice: true, sellingPrice: true },
        });
        if (!product) {
          return NextResponse.json({ success: false, error: "Inventory product not found in this tenant" }, { status: 404 });
        }
        if (!description) description = product.name;
        if (body.unitCost === undefined || body.unitCost === "" || Number(body.unitCost) <= 0) {
          resolvedUnitCost = Number(product.finalPrice || product.sellingPrice || 0);
        }
      }

      if (!description) {
        return NextResponse.json({ success: false, error: "Line item description is required" }, { status: 400 });
      }

      const updated = await prisma.$transaction(
        async (tx) => {
          if (itemType === "PART" && productId) {
            await executeStockMutation({
              companyId,
              productId,
              movementType: "SALE",
              quantityDelta: -quantity,
              referenceId: existing.id,
              referenceType: "SERVICE_JOB_CARD",
              idempotencyKey,
              actorId: context.user?.id || "STAFF",
              reason: `Part consumed on Job Card ${existing.jobNumber}`,
              tx,
            });
          }

          await tx.serviceJobCardLineItem.create({
            data: {
              jobCardId: existing.id,
              itemType,
              productId,
              description,
              quantity,
              unitCost: resolvedUnitCost,
              totalCost: Math.round((quantity * resolvedUnitCost + Number.EPSILON) * 100) / 100,
            },
          });

          return await recalculateJobCardTotals(existing.id, tx);
        },
        { maxWait: 10000, timeout: 20000 }
      );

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

      const updated = await prisma.$transaction(
        async (tx) => {
          if (lineItem.itemType === "PART" && lineItem.productId) {
            await executeStockMutation({
              companyId,
              productId: lineItem.productId,
              movementType: "RESTOCK",
              quantityDelta: Math.abs(Math.round(Number(lineItem.quantity || 1))),
              referenceId: existing.id,
              referenceType: "SERVICE_JOB_CARD_REVERSAL",
              actorId: context.user?.id || "STAFF",
              reason: `Part returned from Job Card ${existing.jobNumber}`,
              tx,
            });
          }

          await tx.serviceJobCardLineItem.delete({ where: { id: lineItem.id } });
          return await recalculateJobCardTotals(existing.id, tx);
        },
        { maxWait: 10000, timeout: 20000 }
      );

      return NextResponse.json({ success: true, data: updated }, { status: 200 });
    }

    if (action === "APPLY_PACKAGE_OFFSET") {
      const customerPackageId = String(body.customerPackageId || "").trim();
      const entitlementId = String(body.entitlementId || "").trim();
      const unitsUsed = Math.max(1, Math.floor(Number(body.unitsUsed || 1)));
      if (!customerPackageId || !entitlementId) {
        return NextResponse.json(
          { success: false, error: "customerPackageId and entitlementId are required" },
          { status: 400 }
        );
      }

      const { redeemPackageEntitlement } = await import("@/lib/packages/packageFulfilment");
      const redeemResult = await redeemPackageEntitlement({
        companyId,
        customerPackageId,
        entitlementId,
        unitsUsed,
        actorUserId: context.user?.id,
        serviceBookingId: existing.bookingId || undefined,
        notes: `Package credit applied on Job Card #${existing.jobNumber}`,
        idempotencyKey:
          body.idempotencyKey ||
          `jc-drawer-offset:${existing.id}:${customerPackageId}:${entitlementId}:${Date.now()}`,
      });

      const redeemedEntitlement = "entitlement" in redeemResult ? redeemResult.entitlement : undefined;
      const fallbackUnitVal = Number((redeemedEntitlement as any)?.unitValue || 0);
      const requestedOffset = Number(body.offsetAmount || 0);
      const offsetAmount = Math.max(0, requestedOffset > 0 ? requestedOffset : fallbackUnitVal * unitsUsed);
      const voucherLabel = body.voucherCode || customerPackageId.slice(-6);
      const entTitle = redeemedEntitlement?.title || body.entitlementTitle || "Package Credit";
      const creditNote = `[Package Offset: ${voucherLabel} · ${entTitle} (-KES ${offsetAmount.toLocaleString()})]`;

      const updated = await prisma.$transaction(async (tx) => {
        if (offsetAmount > 0) {
          await tx.serviceJobCardLineItem.create({
            data: {
              jobCardId: existing.id,
              itemType: "FEE",
              productId: null,
              description: `Package Credit: ${voucherLabel} · ${entTitle}`,
              quantity: unitsUsed,
              unitCost: -Math.round(((offsetAmount / unitsUsed) + Number.EPSILON) * 100) / 100,
              totalCost: -Math.round((offsetAmount + Number.EPSILON) * 100) / 100,
            },
          });
        }
        const nextNotes = [existing.inspectionNotes || "", creditNote].filter(Boolean).join(" ").trim();
        await tx.serviceJobCard.update({
          where: { id: existing.id },
          data: { inspectionNotes: nextNotes },
        });
        return await recalculateJobCardTotals(existing.id, tx);
      });

      return NextResponse.json(
        { success: true, data: updated, redemption: redeemResult.redemption },
        { status: 200 }
      );
    }

    if (action === "CONFIRM_PICKUP") {
      if (existing.stage === "CANCELLED") {
        return NextResponse.json(
          { success: false, error: "Cannot confirm pickup for a cancelled job card." },
          { status: 400 }
        );
      }
      const prevHist = Array.isArray(existing.auditHistory) ? (existing.auditHistory as any[]) : [];
      const updated = await withJobBooking(existing, actor, async (tx, changes) => {
        await moveBookingWithJob(tx, changes, existing, "COMPLETED", actor);
        return tx.serviceJobCard.update({
        where: { id: existing.id },
        data: {
          stage: "COMPLETED",
          actualCompletedDate: new Date(),
          ...(customerSignature ? { customerSignature: String(customerSignature) } : {}),
          ...(body.notes ? { inspectionNotes: [existing.inspectionNotes || "", String(body.notes)].filter(Boolean).join(" · ") } : {}),
          auditHistory: [
            ...prevHist,
            {
              actorId: context.user?.id || "STAFF",
              actorRole: context.user?.role || "STAFF",
              action: "CONFIRM_PICKUP",
              fromStage: existing.stage,
              toStage: "COMPLETED",
              hasSignature: Boolean(customerSignature),
              timestamp: new Date().toISOString(),
            },
          ],
        },
        include: {
          booking: true,
          consumer: { select: { id: true, loginCode: true } },
          assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
          marketplaceListing: { select: { id: true, name: true } },
          lineItems: true,
          quotations: {
            select: { id: true, quotationNumber: true, version: true, status: true, totalAmount: true, convertedInvoiceId: true },
            orderBy: { createdAt: "desc" },
          },
        },
      });
      });

      // A linked booking has already told the customer it is complete.
      if (!existing.bookingId) notifyCustomerJobCardStage({ companyId, jobCard: updated }).catch(() => {});
      return NextResponse.json({ success: true, data: updated }, { status: 200 });
    }

    if (action === "SEND_PICKUP_REMINDER") {
      if (existing.stage !== "READY_FOR_COLLECTION") {
        return NextResponse.json(
          { success: false, error: "Pickup reminders can only be sent for tickets in READY_FOR_COLLECTION." },
          { status: 400 }
        );
      }
      const prevHist = Array.isArray(existing.auditHistory) ? (existing.auditHistory as any[]) : [];
      const delivery = await notifyCustomerJobCardStage({ companyId, jobCard: existing as any, isReminder: true });
      if (delivery.status !== "SENT") {
        return NextResponse.json(
          { success: false, error: "The reminder could not be sent. Connect WhatsApp, SMS or email, or call the customer." },
          { status: 502 }
        );
      }
      const updated = await prisma.serviceJobCard.update({
        where: { id: existing.id },
        data: {
          auditHistory: [
            ...prevHist,
            {
              actorId: context.user?.id || "STAFF",
              actorRole: context.user?.role || "STAFF",
              action: "PICKUP_REMINDER_SENT",
              fromStage: existing.stage,
              toStage: existing.stage,
              timestamp: new Date().toISOString(),
            },
          ],
        },
        include: {
          booking: true,
          consumer: { select: { id: true, loginCode: true } },
          assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
          marketplaceListing: { select: { id: true, name: true } },
          lineItems: true,
          quotations: {
            select: { id: true, quotationNumber: true, version: true, status: true, totalAmount: true, convertedInvoiceId: true },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      return NextResponse.json({ success: true, data: updated }, { status: 200 });
    }

    if (action === "CREATE_QUOTATION") {
      if (existing.stage === "COMPLETED" || existing.stage === "CANCELLED") {
        return NextResponse.json(
          { success: false, error: `Cannot send quote for a ${existing.stage.toLowerCase()} job card.` },
          { status: 400 }
        );
      }
      let quotationNumber = await generateDocumentNumber(companyId, "QUOTATION");
      const existingQuoNum = await prisma.quotation.findUnique({
        where: { quotationNumber },
        select: { id: true },
      });
      if (existingQuoNum) {
        quotationNumber = `QUO-${companyId.slice(-4).toUpperCase()}-${Date.now().toString().slice(-6)}`;
      }
      const latestQuote = await prisma.quotation.findFirst({
        where: { companyId, jobCardId: existing.id },
        orderBy: { createdAt: "desc" },
        select: { id: true, version: true } as any,
      });
      const nextVersion = Number((latestQuote as any)?.version || 0) + 1;
      const itemsToQuote =
        existing.lineItems.length > 0
          ? existing.lineItems.map((li: any) => ({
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

      const subtotal = itemsToQuote.reduce((s: number, i: any) => s + i.totalPrice, 0);
      const nextStage = isAllowedJobStage(existing.vertical, "AWAITING_APPROVAL")
        ? "AWAITING_APPROVAL"
        : existing.stage;
      const prevHist = Array.isArray(existing.auditHistory) ? (existing.auditHistory as any[]) : [];

      const [, quotation, updated] = await prisma.$transaction([
        prisma.quotation.updateMany({
          where: { companyId, jobCardId: existing.id, status: { in: ["DRAFT", "SENT"] } },
          data: { status: "REJECTED" },
        }),
        prisma.quotation.create({
          data: {
            quotationNumber,
            companyId,
            jobCardId: existing.id,
            bookingId: existing.bookingId || null,
            consumerId: existing.consumerId || null,
            customerName: existing.customerName,
            customerPhone: existing.customerPhone,
            subtotal,
            taxAmount: 0,
            discountAmount: 0,
            totalAmount: subtotal,
            version: nextVersion,
            expiryDate: new Date(Date.now() + 7 * 86400000),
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
                reason: `Quotation ${quotationNumber} (v${nextVersion}) generated`,
                timestamp: new Date().toISOString(),
              },
            ],
          },
          include: {
            booking: true,
            consumer: { select: { id: true, loginCode: true } },
            assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
            marketplaceListing: { select: { id: true, name: true } },
            lineItems: true,
            quotations: {
              select: { id: true, quotationNumber: true, version: true, status: true, totalAmount: true, convertedInvoiceId: true },
              orderBy: { createdAt: "desc" },
            },
          },
        }),
      ]);

      notifyCustomerJobCardStage({
        companyId,
        jobCard: updated,
      }).catch(() => {});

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
        where: { id: assignedStaffId, companyId, employmentStatus: "ACTIVE" },
        select: { id: true },
      });
      if (!staff) {
        return NextResponse.json(
          { success: false, error: "Active assigned staff not found in this tenant" },
          { status: 404 }
        );
      }
    }

    const prevHistory = Array.isArray(existing.auditHistory)
      ? (existing.auditHistory as any[])
      : [];

    const updateData: any = {};
    const nextAudit = [...prevHistory];
    if (stage && stage !== existing.stage) {
      updateData.stage = stage;
      nextAudit.push({
        actorId: context.user?.id || "STAFF",
        actorRole: context.user?.role || "STAFF",
        fromStage: existing.stage,
        toStage: stage,
        timestamp: new Date().toISOString(),
      });
    }
    if (assignedStaffId !== undefined && assignedStaffId !== existing.assignedStaffId) {
      updateData.assignedStaffId = assignedStaffId || null;
      nextAudit.push({
        actorId: context.user?.id || "STAFF",
        actorRole: context.user?.role || "STAFF",
        action: "REASSIGN_STAFF",
        fromStaffId: existing.assignedStaffId || null,
        toStaffId: assignedStaffId || null,
        timestamp: new Date().toISOString(),
      });
    }
    if (nextAudit.length !== prevHistory.length) {
      updateData.auditHistory = nextAudit;
    }
    if (servicePayload !== undefined) updateData.servicePayload = servicePayload;
    if (diagnosticFindings !== undefined) updateData.diagnosticFindings = diagnosticFindings;
    if (inspectionNotes !== undefined) updateData.inspectionNotes = inspectionNotes;
    if (estimatedLaborCost !== undefined) updateData.estimatedLaborCost = Number(estimatedLaborCost);
    if (estimatedPartsCost !== undefined) updateData.estimatedPartsCost = Number(estimatedPartsCost);
    if (finalAmount !== undefined) updateData.finalAmount = Number(finalAmount);
    if (isApprovedByCustomer !== undefined) updateData.isApprovedByCustomer = Boolean(isApprovedByCustomer);
    if (estimatedReadyDate !== undefined) updateData.estimatedReadyDate = estimatedReadyDate ? new Date(estimatedReadyDate) : null;
    if (Array.isArray(beforePhotos)) updateData.beforePhotos = beforePhotos;
    if (Array.isArray(afterPhotos)) updateData.afterPhotos = afterPhotos;
    if (customerSignature !== undefined) updateData.customerSignature = customerSignature;
    if (stage === "COMPLETED") {
      updateData.actualCompletedDate = actualCompletedDate ? new Date(actualCompletedDate) : new Date();
    }

    // The team member on the job and on the booking are the same person.
    const updated = await withJobBooking(existing, actor, async (tx, changes) => {
        if (stage && stage !== existing.stage) {
          const latest = await tx.serviceJobCard.findFirst({ where: { id: existing.id, companyId }, select: { stage: true } });
          if (latest?.stage !== existing.stage) {
            throw new StateTransitionError("Someone else has just updated this job. Refresh and try again.");
          }
        }
        if (updateData.assignedStaffId !== undefined && existing.bookingId) {
          const linked = await tx.serviceBooking.findFirst({ where: { id: existing.bookingId, companyId }, select: { status: true } });
          if (linked && ALLOWED_BOOKING_TRANSITIONS[linked.status]?.length) {
            changes.push(
              await applyTransition(tx, {
                bookingId: existing.bookingId,
                companyId,
                toStatus: linked.status,
                assignedStaffId: updateData.assignedStaffId,
                actorId: actor.id,
                actorRole: actor.role,
                reason: `Reassigned on job ${existing.jobNumber}`,
                skipJobCards: true,
              })
            );
          }
        }
        if (stage === "CANCELLED" && existing.stage !== "CANCELLED") {
          const partItems = existing.lineItems.filter((li: any) => li.itemType === "PART" && li.productId);
          for (const li of partItems) {
            const cancelKey = `jc-cancel-restock:${existing.id}:${li.id}`;
            const alreadyRestocked = await tx.inventoryLog.findFirst({
              where: {
                action: "RESTOCK",
                details: { contains: cancelKey },
              },
              select: { id: true },
            });
            if (!alreadyRestocked && li.productId) {
              await executeStockMutation({
                companyId,
                productId: li.productId,
                movementType: "RESTOCK",
                quantityDelta: Math.abs(Math.round(Number(li.quantity || 1))),
                referenceId: existing.id,
                referenceType: "SERVICE_JOB_CARD_CANCEL",
                idempotencyKey: cancelKey,
                actorId: context.user?.id || "STAFF",
                reason: `Part restocked on cancellation of Job Card ${existing.jobNumber} [${cancelKey}]`,
                tx,
              });
            }
          }
        }

        if (stage && stage !== existing.stage) await moveBookingWithJob(tx, changes, existing, stage, actor);

        return await tx.serviceJobCard.update({
          where: { id: existing.id },
          data: updateData,
          include: {
            booking: true,
            consumer: { select: { id: true, loginCode: true } },
            assignedStaff: { select: { id: true, jobTitle: true, user: { select: { name: true } } } },
            marketplaceListing: { select: { id: true, name: true } },
            lineItems: true,
            quotations: {
              select: { id: true, quotationNumber: true, version: true, status: true, totalAmount: true, convertedInvoiceId: true },
              orderBy: { createdAt: "desc" },
            },
          },
        });
    });

    if (collectBalance && existing.bookingId) {
      const booking = await prisma.serviceBooking.findFirst({ where: { id: existing.bookingId, companyId } });
      const { due } = booking ? getBookingBalance(booking, updated) : { due: 0 };
      if (booking && due > 0) {
        await recordBookingPayment({
          booking,
          amount: due,
          provider: String(body.paymentMethod || "CASH").toUpperCase(),
          transactionId: `JOB-${existing.id}-${Math.round(due * 100)}-${prevHistory.length}`,
          ownership: "MERCHANT_MANAGED",
          source: "JOB_CARD_BALANCE",
          metadata: { jobCardId: existing.id, recordedBy: context.user?.id },
        });
      }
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

      if (!(stage === "COMPLETED" && existing.bookingId)) {
        notifyCustomerJobCardStage({ companyId, jobCard: updated }).catch(() => {});
      }
    }

    return NextResponse.json({ success: true, data: updated }, { status: 200 });
  }),
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["services.manage", "logistics.manage"],
  }
);
