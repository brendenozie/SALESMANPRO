import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import {
  getOrCreateWebsite,
  saveWebsiteDraft,
  publishWebsite,
  getWebsiteRevisions,
  rollbackWebsiteRevision,
} from "@/lib/website-builder/website-service";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
interface RouteParams {
  params: Promise<{ slug: string }>;
}

export async function GET(req: Request, { params }: RouteParams) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const session = await getServerSession(authOptions());

    if (!session?.user) {
      return formatResponse(false, null, "Authentication required", 401);
    }

    // Verify tenant access
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, userId: true, name: true, logoUrl: true, contactPhone: true, contactEmail: true },
    });

    if (!company) {
      return formatResponse(false, null, "Store not found", 404);
    }

    const userId = (session.user as any)?.id;
    const userRole = (session.user as any)?.role;
    const userCompanyId = (session.user as any)?.companyId;
    const isAuthorized = userId === company.userId || userCompanyId === company.id || userRole === "SUPER_ADMIN";

    if (!isAuthorized) {
      return formatResponse(false, null, "Forbidden: You do not have access to this store's website configuration", 403);
    }

    const { website, config, isNew, hasUnpublishedDraft } = await getOrCreateWebsite(slug);
    const revisions = await getWebsiteRevisions(company.id);

    return NextResponse.json({
      success: true,
      data: {
        websiteId: website.id,
        companyId: company.id,
        storeName: company.name,
        logoUrl: company.logoUrl,
        contactPhone: company.contactPhone,
        contactEmail: company.contactEmail,
        status: website.status,
        publishedAt: website.publishedAt,
        websiteUpdatedAt: website.updatedAt,
        hasUnpublishedDraft,
        config,
        revisions,
        isNew,
      },
    });
  } catch (error: any) {
    console.error("Error in website-builder GET:", error);
    return formatResponse(false, null, "Failed to load website configuration", 500);
  }
}

export async function POST(req: Request, { params }: RouteParams) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const session = await getServerSession(authOptions());

    if (!session?.user) {
      return formatResponse(false, null, "Authentication required", 401);
    }

    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, userId: true },
    });

    if (!company) {
      return formatResponse(false, null, "Store not found", 404);
    }

    const userId = (session.user as any)?.id;
    const userRole = (session.user as any)?.role;
    const userCompanyId = (session.user as any)?.companyId;
    const isAuthorized = userId === company.userId || userCompanyId === company.id || userRole === "SUPER_ADMIN";

    if (!isAuthorized) {
      return formatResponse(false, null, "Forbidden: You do not have permission to modify this store's website", 403);
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { action, draftConfig, revisionId, changeSummary } = body;

    if (action === "SAVE_DRAFT") {
      if (!draftConfig) {
        return formatResponse(false, null, "draftConfig is required", 400);
      }
      const savedConfig = await saveWebsiteDraft(company.id, draftConfig, (session.user as any)?.id);
      return NextResponse.json({
        success: true,
        message: "Draft saved successfully",
        data: savedConfig,
      });
    }

    if (action === "PUBLISH") {
      const publishResult = await publishWebsite(
        company.id,
        changeSummary || "Published updates from Website Builder",
        (session.user as any)?.id,
        draftConfig || undefined
      );
      const revisions = await getWebsiteRevisions(company.id);
      return NextResponse.json({
        success: true,
        message: `Website published and synced with store profile (v${publishResult.versionNumber})`,
        data: {
          config: publishResult.publishedConfig,
          versionNumber: publishResult.versionNumber,
          companyUpdatedAt: publishResult.companyUpdatedAt,
          syncedToStore: true,
          revisions,
        },
      });
    }

    if (action === "ROLLBACK") {
      if (!revisionId) {
        return formatResponse(false, null, "revisionId is required for rollback", 400);
      }
      const restoredConfig = await rollbackWebsiteRevision(company.id, revisionId, (session.user as any)?.id);
      const revisions = await getWebsiteRevisions(company.id);
      return NextResponse.json({
        success: true,
        message: "Restored revision into draft",
        data: {
          config: restoredConfig,
          revisions,
        },
      });
    }

    return formatResponse(false, null, `Invalid action: ${action}`, 400);
  } catch (error: any) {
    console.error("Error in website-builder POST:", error);
    return formatResponse(false, null, "Failed to process website builder request", 500);
  }
}
