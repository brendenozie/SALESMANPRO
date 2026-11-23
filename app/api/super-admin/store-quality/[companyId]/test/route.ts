import { NextRequest, NextResponse } from "next/server";
import { requireStoreQualityAdmin } from "@/lib/store-quality/auth";
import { runAutomatedStoreTests } from "@/lib/store-quality/test-runner";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ companyId: string }> }
) {
  const auth = await requireStoreQualityAdmin();
  if (!auth.authorized) return auth.response;

  const { companyId } = await context.params;
  const body = await request.json().catch(() => ({}));
  const { scope, targetCategory, targetFeature } = body as {
    scope?: "FULL" | "CATEGORY" | "FEATURE";
    targetCategory?: string;
    targetFeature?: string;
  };

  try {
    const testRun = await runAutomatedStoreTests({
      companyId,
      scope: scope || "FULL",
      targetCategory,
      targetFeature,
      triggeredByUserId: auth.admin.id,
    });
    return NextResponse.json({ success: true, testRun });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to execute store tests" },
      { status: err?.message?.includes("already in progress") ? 409 : 500 }
    );
  }
}
