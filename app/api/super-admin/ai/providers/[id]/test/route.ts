import { NextResponse } from "next/server";
import { superAdminAIService } from "@/lib/ai/superAdminService";
import { AIPlatformError } from "@/lib/ai/types";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(
  async (_req, context) => {
    try {
      const resolvedParams = await context.params;
      const id = resolvedParams?.id;
      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ success: false, error: "Valid provider ID is required" }, { status: 400 });
      }

      const testResult = await superAdminAIService.testProvider(id);
      return NextResponse.json({ success: true, ...testResult });
    } catch (error: any) {
      const status = error instanceof AIPlatformError ? error.statusCode : 500;
      console.error("[SUPER_ADMIN_AI_PROVIDER_TEST_ERROR]", error);
      return NextResponse.json(
        { success: false, error: status < 500 ? error.message : "Provider test failed" },
        { status }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
