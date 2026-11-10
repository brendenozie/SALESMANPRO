import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { cookies } from "next/headers";

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    const userRole = session?.user?.role;

    if (!session?.user || (userRole !== "SUPER_ADMIN" && userRole !== "ADMIN")) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Super Admin privilege required for tenant impersonation." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { companyId, slug } = body;

    if (!companyId && !slug) {
      return NextResponse.json(
        { success: false, error: "companyId or slug is required" },
        { status: 400 }
      );
    }

    const company = await prisma.company.findFirst({
      where: companyId ? { id: companyId } : { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        userId: true,
      },
    });

    if (!company) {
      return NextResponse.json(
        { success: false, error: "Target company not found" },
        { status: 404 }
      );
    }

    const impersonationPayload = {
      impersonatedCompanyId: company.id,
      impersonatedSlug: company.slug,
      impersonatedName: company.name,
      superAdminId: session.user.id,
      superAdminEmail: session.user.email,
      startedAt: Date.now(),
    };

    const cookieStore = await cookies();
    cookieStore.set("salesmanpro_impersonation", JSON.stringify(impersonationPayload), {
      path: "/",
      maxAge: 3600, // 1 hour
      httpOnly: false, // Accessible to client banner component
      sameSite: "lax",
    });

    return NextResponse.json({
      success: true,
      message: `Impersonation session initialized for ${company.name}`,
      redirectUrl: `/admin/${company.slug}/dashboard`,
      company: {
        id: company.id,
        name: company.name,
        slug: company.slug,
      },
    });
  } catch (err: any) {
    console.error("[IMPERSONATE_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to initialize impersonation session" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const cookieStore = await cookies();
  const impersonationCookie = cookieStore.get("salesmanpro_impersonation");

  if (!impersonationCookie?.value) {
    return NextResponse.json({ isImpersonating: false });
  }

  try {
    const data = JSON.parse(impersonationCookie.value);
    return NextResponse.json({ isImpersonating: true, session: data });
  } catch {
    return NextResponse.json({ isImpersonating: false });
  }
}

