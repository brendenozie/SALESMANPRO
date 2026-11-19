import { NextResponse } from "next/server";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { AIPlatformError } from "@/lib/ai/types";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

    export const PATCH = withApiHandler(
      async (req, context) => {
        try {
          const resolvedParams = await context.params;
          const id = resolvedParams?.id;
          if (!id || !isValidObjectId(id)) {
            return NextResponse.json({ success: false, error: "Valid provider ID is required" }, { status: 400 });
          }

            const parsed_body = await parseJsonBody(req, requestPayloadSchema);
            if (!parsed_body.success) return parsed_body.response;
            const body = parsed_body.data as any;

            if (typeof body.enabled === "boolean") {
              const updated = await superAdminAIService.toggleProvider(id, body.enabled);
              return NextResponse.json({ success: true, provider: updated });
            }

            const updated = await prisma.platformAIProvider.update({
              where: { id },
              data: body,
            });

            return NextResponse.json({ success: true, provider: updated });
          } catch (error: any) {
            const status = error instanceof AIPlatformError ? error.statusCode : 500;
            console.error("[SUPER_ADMIN_AI_PROVIDER_PATCH_ERROR]", error);
            return NextResponse.json(
              { success: false, error: "Failed to update provider" },
              { status }
            );
          }
        },
        { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

    export const DELETE = withApiHandler(
      async (_req, context) => {
        try {
          const resolvedParams = await context.params;
          const id = resolvedParams?.id;
          if (!id || !isValidObjectId(id)) {
            return NextResponse.json({ success: false, error: "Valid provider ID is required" }, { status: 400 });
          }

    await prisma.platformAIProvider.delete({
      where: { id },
    });
    return NextResponse.json({ success: true, message: "Provider deleted successfully" });
  } catch (error: any) {
    const status = error instanceof AIPlatformError ? error.statusCode : 500;
    console.error("[SUPER_ADMIN_AI_PROVIDER_DELETE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete provider" },
      { status }
    );
  }
},
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
