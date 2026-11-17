import { NextResponse } from "next/server";
import { z } from "zod";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { AIPlatformError } from "@/lib/ai/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const upsertModelSchema = z.object({
  providerId: z.string().trim().min(1, "providerId, modelId, and name are required."),
  modelId: z.string().trim().min(1, "providerId, modelId, and name are required."),
  name: z.string().trim().min(1, "providerId, modelId, and name are required."),
}).passthrough();

    const toggleModelSchema = z.object({
      id: objectIdSchema,
      enabled: z.boolean(),
    });

      export const GET = withApiHandler(
        async (req) => {
          try {
            const url = new URL(req.url);
            const providerId = url.searchParams.get("providerId") || undefined;
            const models = await superAdminAIService.getModels(providerId);
            return NextResponse.json({ success: true, models });
          } catch (error: any) {
            const status = error instanceof AIPlatformError ? error.statusCode : 500;
            console.error("[SUPER_ADMIN_AI_MODELS_GET_ERROR]", error);
            return NextResponse.json(
              { success: false, error: status < 500 ? error.message : "Failed to fetch AI models" },
              { status }
            );
          }
        },
        { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
      );

export const POST = withApiHandler(
    async (req) => {
      try {
        const parsed = await parseJsonBody(req, upsertModelSchema);
        if ("error" in parsed) {
          return parsed.error;
        }

              const model = await superAdminAIService.upsertModel(parsed.data as any);
              return NextResponse.json({ success: true, model });
            } catch (error: any) {
              const status = error instanceof AIPlatformError ? error.statusCode : 500;
              console.error("[SUPER_ADMIN_AI_MODELS_POST_ERROR]", error);
              return NextResponse.json(
                { success: false, error: status < 500 ? error.message : "Failed to save AI model" },
                { status }
              );
            }
          },
          { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const PATCH = withApiHandler(
  async (req) => {
    try {
      const parsed = await parseJsonBody(req, toggleModelSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const model = await superAdminAIService.toggleModel(parsed.data.id, parsed.data.enabled);
      return NextResponse.json({ success: true, model });
    } catch (error: any) {
      const status = error instanceof AIPlatformError ? error.statusCode : 500;
      console.error("[SUPER_ADMIN_AI_MODELS_PATCH_ERROR]", error);
      return NextResponse.json(
        { success: false, error: status < 500 ? error.message : "Failed to toggle AI model" },
        { status }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
