import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    cookieStore.delete("salesmanpro_impersonation");

    return NextResponse.json({
      success: true,
      message: "Impersonation session terminated.",
      redirectUrl: "/admin/ghuba/companies-full-site",
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const cookieStore = await cookies();
  cookieStore.delete("salesmanpro_impersonation");

  return NextResponse.redirect(new URL("/admin/ghuba/companies-full-site", req.url));
}

