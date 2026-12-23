import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { requireRouteAccessSuperAdmin, RouteAccessAdminError } from "@/lib/route-access/adminAuth";
import { getRouteAccessRepository } from "@/lib/route-access/repository";
import { isUnset } from "@/lib/isUnset";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const superAdminOnly = searchParams.get("superAdminOnly") === "true";

    const where: any = { AND: isUnset("deletedAt") };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { domain: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
      ];
    }

    const [companies, bundle] = await Promise.all([
      prisma.company.findMany({
        where,
        take: 100,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          slug: true,
          domain: true,
          category: true,
          variant: true,
          contactEmail: true,
          user: {
            select: { id: true, email: true, role: true },
          },
          Subscription: {
            take: 1,
            orderBy: { createdAt: "desc" },
            select: {
              status: true,
              plan: { select: { name: true } },
            },
          },
          staffMembers: {
            take: 30,
            select: {
              userId: true,
              posRole: true,
              jobTitle: true,
              user: { select: { id: true, name: true, email: true, role: true } },
            },
          },
        },
      }),
      getRouteAccessRepository().getPolicyBundle(),
    ]);

    const whitelistByCompany = new Map<string, number>();
    for (const w of bundle.whitelists) {
      if (w.isActive) {
        whitelistByCompany.set(w.companyId, (whitelistByCompany.get(w.companyId) || 0) + 1);
      }
    }

    let items = companies.map((c) => {
      const isSuperAdminOwned =
        c.user?.role === "SUPER_ADMIN" || bundle.config.superAdminStoreIds.includes(c.id);
      const latestSub = c.Subscription?.[0];
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        domain: c.domain,
        category: c.category || "General",
        variant: c.variant,
        contactEmail: c.contactEmail,
        ownerRole: c.user?.role || "USER",
        ownerEmail: c.user?.email || null,
        isSuperAdminOwned,
        planName: latestSub?.plan?.name || "Basic",
        subscriptionStatus: latestSub?.status || "NONE",
        activeWhitelistsCount: whitelistByCompany.get(c.id) || 0,
        staffUsers: (c.staffMembers || [])
          .filter((sp: any) => Boolean(sp.user))
          .map((sp: any) => ({
            userId: sp.userId,
            name: sp.user!.name || sp.user!.email,
            email: sp.user!.email,
            role: sp.posRole || sp.user!.role,
            jobTitle: sp.jobTitle,
          })),
      };
    });

    if (superAdminOnly) {
      items = items.filter((i) => i.isSuperAdminOwned);
    }

    return NextResponse.json({
      success: true,
      data: {
        stores: items,
        total: items.length,
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch tenant stores" },
      { status }
    );
  }
}
