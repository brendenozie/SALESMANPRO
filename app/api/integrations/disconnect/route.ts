/**
 * app/api/integrations/disconnect/route.ts
 *
 * Disconnects an account, clears tokens, and sets status to DISCONNECTED.
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { IntegrationVerificationService } from "@/lib/integrations/verification";
import { canAccessCompanyAdmin } from "@/lib/auth/authorization";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { provider, accountId, companyId } = body;

    if (!provider || !accountId || !companyId) {
      return NextResponse.json(
        { success: false, error: "provider, accountId, and companyId are required." },
        { status: 400 }
      );
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, userId: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });
    }

    const hasAccess = canAccessCompanyAdmin({
      user: {
        id: session.user.id,
        role: (session.user as any).role,
        companyId: (session.user as any).companyId,
        emailVerified: (session.user as any).emailVerified,
        isActive: (session.user as any).isActive,
      },
      company: { id: company.id, userId: company.userId },
    });

    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    const result = await IntegrationVerificationService.disconnectAccount({
      provider,
      accountId,
      companyId: company.id,
      userId: session.user.id,
    });

    return NextResponse.json({ success: true, result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Disconnection failed" },
      { status: 500 }
    );
  }
}
