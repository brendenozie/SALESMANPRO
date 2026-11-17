import { NextResponse } from "next/server";
import { z } from "zod";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { AIPlatformError } from "@/lib/ai/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

export const dynamic = "force-dynamic";

const upsertProviderSchema = z.object({
  provider: z.string().trim().min(1, "Provider identifier and name are required."),
  name: z.string().trim().min(1, "Provider identifier and name are required."),
}).passthrough();

    export const GET = withApiHandler(
      async () => {
        try {
          await superAdminAIService.seedStandardProvidersAndModels();
          const providers = await superAdminAIService.getProviders();
          return NextResponse.json({ success: true, providers });
        } catch (error: any) {
          const status = error instanceof AIPlatformError ? error.statusCode : 500;
          console.error("[SUPER_ADMIN_AI_PROVIDERS_GET_ERROR]", error);
          return NextResponse.json(
            { success: false, error: status < 500 ? error.message : "Failed to fetch providers" },
            { status }
          );
        }
      },
      { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
    );

      export const POST = withApiHandler(
        async (req) => {
          try {
            const parsed = await parseJsonBody(req, upsertProviderSchema);
            if ("error" in parsed) {
              return parsed.error;
            }

            const provider = await superAdminAIService.upsertProvider(parsed.data as any);
            return NextResponse.json({ success: true, provider });
          } catch (error: any) {
            const status = error instanceof AIPlatformError ? error.statusCode : 500;
            console.error("[SUPER_ADMIN_AI_PROVIDERS_POST_ERROR]", error);
            return NextResponse.json(
              { success: false, error: status < 500 ? error.message : "Failed to save provider" },
              { status }
            );
          }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
