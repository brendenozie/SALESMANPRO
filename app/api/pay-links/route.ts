import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { getCorsHeaders } from "@/lib/cors";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const createPayLinkBodySchema = z
  .object({
    amount: z.coerce.number().finite().positive().optional(),
    currency: z.string().trim().min(1).max(10).optional(),
    productId: objectIdSchema.optional(),
    orderId: objectIdSchema.optional(),
    title: z.string().trim().max(200).optional(),
    description: z.string().trim().max(1000).optional(),
  })
  .passthrough();
import {
  createDirectPayLink,
  listStoreDirectPayLinks,
} from "@/lib/pay-links/service";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

/**
 * GET /api/pay-links?companyId=...&productId=...&status=...
 * Lists direct pay links for an authorized store.
 */
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const { searchParams } = new URL(req.url);
      const companyId = context.companyId;
      const productId = searchParams.get("productId") || undefined;
      const status = searchParams.get("status") || undefined;
      const rawLimit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 50;
      const limit = Math.min(100, Math.max(1, isNaN(rawLimit) ? 50 : rawLimit));

      if (!companyId) {
        return NextResponse.json(
          { success: false, error: "Authorized companyId is required." },
          { status: 400, headers: CORS_HEADERS },
        );
      }

      const links = await listStoreDirectPayLinks(companyId, {
        productId,
        status,
        limit,
      });

      return NextResponse.json(
        {
          success: true,
          links,
          count: links.length,
        },
        { status: 200, headers: CORS_HEADERS },
      );
    } catch (error: any) {
      console.error("[PayLinks GET Error]", error);
      return NextResponse.json(
        { success: false, error: "Failed to fetch direct pay links." },
        { status: 500, headers: CORS_HEADERS },
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions", "services.view", "services.manage"] },
);

/**
 * POST /api/pay-links
 * Creates a new Direct Pay Link for an authorized store.
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const parsedBody = await parseJsonBody(req, createPayLinkBodySchema);
      if (!parsedBody.success) {
        return parsedBody.response;
      }
      const body = parsedBody.data as any;
      const targetCompanyId = context.companyId;

      if (!targetCompanyId) {
        return NextResponse.json(
          { success: false, error: "Authorized companyId is required." },
          { status: 400, headers: CORS_HEADERS },
        );
      }

      // Verify company exists
      const company = await prisma.company.findUnique({
        where: { id: targetCompanyId },
        select: { id: true, slug: true, name: true },
      });

      if (!company) {
        return NextResponse.json(
          { success: false, error: "Store not found." },
          { status: 404, headers: CORS_HEADERS },
        );
      }

      const baseUrl =
        process.env.NEXTAUTH_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "https://salesmanpro.store";

      const result = await createDirectPayLink(
        {
          ...body,
          companyId: targetCompanyId,
          subdomain: company.slug || undefined,
          creatorId: context.user?.id || undefined,
        },
        baseUrl,
      );

      return NextResponse.json(
        {
          success: true,
          link: result.link,
          payUrl: result.payUrl,
          whatsAppUrl: result.whatsAppUrl,
          shareText: result.shareText,
        },
        { status: 201, headers: CORS_HEADERS },
      );
    } catch (error: any) {
      console.error("[PayLinks POST Error]", error);
      return NextResponse.json(
        { success: false, error: "Failed to create direct pay link." },
        { status: 400, headers: CORS_HEADERS },
      );
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions", "services.manage", "pos.create_sale"] },
);
