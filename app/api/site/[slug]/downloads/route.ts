import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { listCustomerEntitlements } from "@/lib/digital-products/entitlement-service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id && !user?.email) {
    return NextResponse.json(
      { success: false, error: "Authentication required" },
      { status: 401 }
    );
  }

  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    return NextResponse.json(
      { success: false, error: "Store not found" },
      { status: 404 }
    );
  }

  const entitlements = await listCustomerEntitlements({
    companyId: company.id,
    requesterUserId: user.id,
    requesterEmail: user.email,
  });

  return NextResponse.json(
    { success: true, data: entitlements },
    { headers: { "Cache-Control": "no-store" } }
  );
}
