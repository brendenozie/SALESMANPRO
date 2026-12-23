/**
 * app/api/social/connect/[platform]/route.ts
 * Placeholder for social platform OAuth connection initiation.
 */
import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async () => {
    return NextResponse.json(
      { success: false, message: "Social connect endpoint not configured" },
      { status: 501 }
    );
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage"] }
);
