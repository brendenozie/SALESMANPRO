import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { cookies } from "next/headers";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const impersonateSchema = z
  .object({
    companyId: objectIdSchema.optional(),
    slug: z.string().trim().min(1).optional(),
  })
  .refine((d) => Boolean(d.companyId || d.slug), {
    message: "companyId or slug is required",
  });

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const parsed = await parseJsonBody(req, impersonateSchema);
      if (!parsed.success) {
        return parsed.response;
      }

      const { slug } = parsed.data;
      const companyId = parsed.data.companyId;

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
        superAdminId: context.user!.id,
        superAdminEmail: context.user!.email,
        startedAt: Date.now(),
      };

      const cookieStore = await cookies();
      cookieStore.set("salesmanpro_impersonation", JSON.stringify(impersonationPayload), {
        path: "/",
        maxAge: 3600, // 1 hour
        httpOnly: false, // Accessible to client banner component
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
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
        { success: false, error: "Failed to initialize impersonation session" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);

export const GET = withApiHandler(
  async () => {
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
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
