import React from "react";
import UsersClient from "./UsersClient";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

interface UserItem {
  id: string;
  name: string | null;
  email: string;
  role: 'ADMIN' | 'USER' | 'AGENT' | 'CONSUMER' | 'STAFF' | 'WRITER' | 'FRESHMAN' | 'SOPHOMORE' | 'SENIOR' | 'JUNIOR' | 'PARENT' | 'HEADTEACHER' | 'EDUCATOR' | 'STUDENT' | 'CLIENT';
  plan: string | null;
  status: 'ACTIVE' | 'CANCELLED' | 'EXPIRED' | 'TRIALING' | null;
  emailVerified: boolean | null;
  lastLogin: string | null;
  createdAt: string;
  profilePicture: string | null;
  companyId?: string | null;
  companyName?: string | null;
}

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    page?: string;
    limit?: string;
    search?: string;
    status?: string;
    plan?: string;
    role?: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function UsersPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500 font-semibold">Store not found</div>;
  }
  await requireAdminPage(company, "saas-users");

  const companyId = company.id;

  const {
    page: pageStr,
    limit: limitStr,
    search: searchTerm = "",
    status: filterStatus,
    plan: filterPlan,
    role: filterRole,
  } = await searchParams;

  const page = parseInt(pageStr || "1", 10);
  const limit = parseInt(limitStr || "15", 10);
  const skip = (page - 1) * limit;

  // Build the WHERE clause for the Prisma query (strictly tenant-scoped)
  const where: any = {
    companyId,
  };

  if (searchTerm.trim()) {
    where.OR = [
      { name: { contains: searchTerm.trim(), mode: "insensitive" } },
      { email: { contains: searchTerm.trim(), mode: "insensitive" } },
    ];
  }

  if (filterRole) {
    where.role = filterRole;
  }

  if (filterStatus || filterPlan) {
    where.Subscription = {
      some: {
        ...(filterStatus ? { status: filterStatus } : {}),
        ...(filterPlan ? { plan: { is: { name: filterPlan } } } : {}),
      },
    };
  }

  try {
    const [usersData, totalItems] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        include: {
          Subscription: {
            include: {
              plan: true,
            },
          },
          Company: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      }),
      prisma.user.count({ where }),
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    const formattedUsers: UserItem[] = usersData.map((user: any) => ({
      id: user.id,
      companyId: user.companyId || null,
      companyName: user.Company?.name || null,
      name: user.name || "N/A",
      email: user.email || "",
      plan: user.Subscription?.[0]?.plan?.name || "Free Trial",
      status: (user.Subscription?.[0]?.status as UserItem["status"]) || null,
      lastLogin: user.lastLogin?.toISOString() || null,
      createdAt: user.createdAt?.toISOString() || "",
      role: user.role as UserItem["role"],
      emailVerified: Boolean(user.emailVerified),
      profilePicture: user.profilePicture,
    }));

    return (
      <UsersClient
        companyId={companyId}
        slug={slug}
        users={formattedUsers}
        totalItems={totalItems}
        totalPages={totalPages}
        currentPage={page}
        perPage={limit}
      />
    );
  } catch (err: any) {
    console.error("[UsersPage] Error fetching users:", err.message);
    return (
      <UsersClient
        companyId={companyId}
        slug={slug}
        users={[]}
        totalItems={0}
        totalPages={0}
        currentPage={page}
        perPage={limit}
      />
    );
  }
}
