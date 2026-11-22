import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const POST = withApiHandler(
  async () => {
    try {
      const cookieStore = await cookies();
      cookieStore.delete("salesmanpro_impersonation");

      return NextResponse.json({
        success: true,
        message: "Impersonation session terminated.",
        redirectUrl: "/admin/ghuba/companies-full-site",
      });
    } catch (err: any) {
      console.error("[IMPERSONATE_EXIT_ERROR]", err);
      return NextResponse.json({ success: false, error: "Failed to terminate impersonation session" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const cookieStore = await cookies();
    cookieStore.delete("salesmanpro_impersonation");

    return NextResponse.redirect(new URL("/admin/ghuba/companies-full-site", req.url));
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
