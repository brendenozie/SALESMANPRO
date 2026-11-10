import { NextRequest, NextResponse } from "next/server";
import { createMediaAIJob } from "@/lib/media/mediaAIService";
import { MediaAIAction } from "@prisma/client";
import { MediaAIConfig } from "@/lib/media/types";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import prisma from "@/server/db/prismadb";

export async function POST(request: NextRequest) {
  try {
    const auth = await resolveAIAuth(request);
    if (auth.isFirstStore || !auth.companyId || !/^[0-9a-fA-F]{24}$/.test(auth.companyId)) {
      return NextResponse.json({ error: "Active store tenant required" }, { status: 403 });
    }

    const body = await request.json();
    const { mediaId, inputVersionId, action, config, tenantId } = body;

    if (tenantId && tenantId !== auth.companyId && auth.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Cross-tenant access forbidden" },
        { status: 403 },
      );
    }

    const resolvedTenantId = (auth.role === "SUPER_ADMIN" && tenantId) ? tenantId : auth.companyId;

    if (!mediaId) {
      return NextResponse.json({ error: "mediaId is required" }, { status: 400 });
    }

    const mediaAsset = await prisma.mediaAsset.findFirst({
      where: {
        id: mediaId,
        tenantId: resolvedTenantId,
      },
      select: { id: true, tenantId: true },
    });

    if (!mediaAsset) {
      return NextResponse.json(
        { error: "Media asset not found or does not belong to this store" },
        { status: 403 },
      );
    }

    if (!action || !Object.values(MediaAIAction).includes(action)) {
      return NextResponse.json(
        {
          error: "Invalid media AI action",
        },
        { status: 400 },
      );
    }

    const job = await createMediaAIJob({
      userId: auth.userId,
      tenantId: resolvedTenantId,

      mediaId,
      inputVersionId,

      action: action as MediaAIAction,

      config: config as MediaAIConfig,
    });

    return NextResponse.json({
      success: true,

      job: {
        id: job.id,
        status: job.status,
        progress: job.progress,
      },
    });
  } catch (error: any) {
    console.error("MEDIA_AI_ERROR", error);

    return NextResponse.json(
      {
        error: error?.message || "Unable to create media AI job",
      },
      { status: error?.statusCode || 500 },
    );
  }
}
