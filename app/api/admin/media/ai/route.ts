import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createMediaAIJob } from "@/lib/media/mediaAIService";
import { MediaAIAction } from "@prisma/client";
import { MediaAIConfig } from "@/lib/media/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import prisma from "@/server/db/prismadb";

    const mediaAiJobSchema = z.object({
      mediaId: objectIdSchema,
      inputVersionId: objectIdSchema.optional(),
      action: z.nativeEnum(MediaAIAction),
      config: z.record(z.unknown()).optional(),
      tenantId: objectIdSchema.optional(),
    });

    export const POST = withApiHandler(
      async (request: NextRequest, context) => {
        try {
          const companyId = context.companyId!;
          if (!isValidObjectId(companyId)) {
            return NextResponse.json({ error: "Active store tenant required" }, { status: 403 });
          }

          const parsed = await parseJsonBody(request, mediaAiJobSchema);
          if ("error" in parsed) {
            return parsed.error;
          }

          const { mediaId, inputVersionId, action, config, tenantId } = parsed.data;
          const role = (context.user?.role || "").toUpperCase();

          if (tenantId && tenantId !== companyId && role !== "SUPER_ADMIN") {
            return NextResponse.json(
              { error: "Cross-tenant access forbidden" },
              { status: 403 }
            );
          }

              const resolvedTenantId = role === "SUPER_ADMIN" && tenantId ? tenantId : companyId;

              const mediaAsset = await prisma.mediaAsset.findFirst({
                where: {
                  id: mediaId,
                  tenantId: resolvedTenantId,
                },
                select: { id: true, tenantId: true },
              });

              if(!mediaAsset) {
                return NextResponse.json(
                  { error: "Media asset not found or does not belong to this store" },
                  { status: 403 }
                );
              }

      const job = await createMediaAIJob({
                userId: context.user!.id,
                tenantId: resolvedTenantId,
          mediaId,
            inputVersionId,
            action,
            config: (config || {}) as MediaAIConfig,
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
        { error: "Unable to create media AI job" },
        { status: error?.statusCode || 500 }
      );
    }
  },
{ requireAuth: true, requireTenant: true, requireRateLimit: true }
);
