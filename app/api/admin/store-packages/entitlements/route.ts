import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";
import {
  redeemPackageEntitlement,
  revokeCustomerPackagesForOrder,
} from "@/lib/packages/packageFulfilment";

const redeemSchema = z.object({
  customerPackageId: z.string().min(1),
  entitlementId: z.string().min(1),
  unitsUsed: z.coerce.number().int().min(1).default(1),
  notes: z.string().optional(),
  serviceBookingId: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

const revokeSchema = z.object({
  customerPackageId: z.string().min(1),
  action: z.enum(["CANCEL", "REFUND"]),
  reason: z.string().optional(),
});

async function handleGet(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context required.", 403);

  const { searchParams } = new URL(request.url);
  const voucherCode = searchParams.get("voucherCode")?.trim();
  const status = searchParams.get("status")?.trim();
  const search = searchParams.get("search")?.trim();

  const where: any = { companyId };
  if (voucherCode) where.voucherCode = voucherCode.toUpperCase();
  if (status && status !== "ALL") where.status = status;
  if (search) {
    where.OR = [
      { voucherCode: { contains: search, mode: "insensitive" } },
      { packageName: { contains: search, mode: "insensitive" } },
      { customerName: { contains: search, mode: "insensitive" } },
      { customerEmail: { contains: search, mode: "insensitive" } },
      { customerPhone: { contains: search, mode: "insensitive" } },
    ];
  }

  const records = await prisma.customerPackage.findMany({
    where,
    include: {
      entitlements: true,
      redemptions: { orderBy: { createdAt: "desc" }, take: 25 },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return formatResponse(true, records, "Customer package entitlements fetched", 200);
}

async function handlePost(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  const actorUserId = context.user?.id;
  if (!companyId) return formatResponse(false, null, "Tenant context required.", 403);

  const parsed = await parseJsonBody(request, redeemSchema);
  if (!parsed.success) return parsed.response;

  try {
    const result = await redeemPackageEntitlement({
      companyId,
      customerPackageId: parsed.data.customerPackageId,
      entitlementId: parsed.data.entitlementId,
      unitsUsed: parsed.data.unitsUsed,
      actorUserId,
      serviceBookingId: parsed.data.serviceBookingId,
      notes: parsed.data.notes,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return formatResponse(true, result, "Package entitlement redeemed successfully", 200);
  } catch (err: any) {
    return formatResponse(false, null, err?.message || "Redemption failed", 400);
  }
}

async function handlePatch(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  const actorUserId = context.user?.id;
  if (!companyId) return formatResponse(false, null, "Tenant context required.", 403);

  const parsed = await parseJsonBody(request, revokeSchema);
  if (!parsed.success) return parsed.response;

  const cp = await prisma.customerPackage.findFirst({
    where: { id: parsed.data.customerPackageId, companyId },
    select: { id: true, orderId: true },
  });
  if (!cp) return formatResponse(false, null, "Purchased package not found.", 404);

  const result = await revokeCustomerPackagesForOrder(cp.orderId, {
    reason: parsed.data.reason,
    actorUserId,
    isRefund: parsed.data.action === "REFUND",
  });

  return formatResponse(true, result, `Package ${parsed.data.action.toLowerCase()} processed`, 200);
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["orders.view"], companyRecords: { customerPackageId: "customerPackage", serviceBookingId: "serviceBooking" },
});

export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["orders.process"], companyRecords: { customerPackageId: "customerPackage", serviceBookingId: "serviceBooking" },
});

export const PATCH = withApiHandler(handlePatch, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["orders.refund"], companyRecords: { customerPackageId: "customerPackage", serviceBookingId: "serviceBooking" },
});
