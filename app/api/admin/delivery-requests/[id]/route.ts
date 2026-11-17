import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

function json(data: any, status = 200) {
  return NextResponse.json(data, { status });
}

// GET /api/admin/delivery-requests/[id]: Fetch request details, bids, live tracking
export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return json({ success: false, message: "Company ID is required" }, 400);
      }

      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return json({ success: false, message: "Valid delivery request ID is required" }, 400);
      }

      const request = await prisma.deliveryRequest.findFirst({
        where: { id, companyId },
        include: {
          company: {
            select: { id: true, name: true, contactPhone: true, logoUrl: true },
          },
          bids: {
            include: {
              riderProfile: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  rating: true,
                  profilePhoto: true,
                  riderType: true,
                  totalCompletedDeliveries: true,
                },
              },
            },
            orderBy: { proposedFee: "asc" },
          },
          assignment: {
            include: {
              riderProfile: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  rating: true,
                  profilePhoto: true,
                  riderType: true,
                  currentLat: true,
                  currentLng: true,
                  locationUpdatedAt: true,
                },
              },
            },
          },
          offers: {
            include: {
              riderProfile: { select: { fullName: true, rating: true, riderType: true } },
            },
          },
        },
      });

      if (!request) {
        return json({ success: false, message: "Delivery request not found" }, 404);
      }

      return json({ success: true, request });
    } catch (error) {
      console.error("[ADMIN_DELIVERY_REQUEST_DETAIL_ERROR]", error);
      return json({ success: false, message: "Failed to load delivery request" }, 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);
