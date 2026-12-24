import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import ClientHistoryClient, { ClientHistoryRecord } from "./ClientHistoryClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function ClientHistoryPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    notFound();
  }
  await requireAdminPage(company, "client-history");

  const companyId = company.id;
  const currency = company.currency || "KES";

  let consumers: Array<{
    id: string;
    stage: string;
    status: string;
    totalOrders: number;
    totalSpent: number;
    notes: string | null;
    createdAt: Date;
    lastActivity: Date | null;
    user: { name: string | null; email: string | null; phone: string | null } | null;
    _count: { serviceBookings: number; Invoice: number };
  }> = [];

  try {
    consumers = await prisma.consumer.findMany({
      where: { companyId },
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: {
        id: true,
        stage: true,
        status: true,
        totalOrders: true,
        totalSpent: true,
        notes: true,
        createdAt: true,
        lastActivity: true,
        user: { select: { name: true, email: true, phone: true } },
        _count: { select: { serviceBookings: true, Invoice: true } },
      },
    });
  } catch {
    consumers = [];
  }

  const records: ClientHistoryRecord[] = consumers.map((c) => ({
    id: c.id,
    name: c.user?.name || "Unnamed Client",
    email: c.user?.email || "",
    phone: c.user?.phone || "",
    stage: c.stage || "new",
    status: c.status || "active",
    totalOrders: c.totalOrders || 0,
    totalSpent: Number(c.totalSpent || 0),
    sessionsCount: c._count?.serviceBookings || 0,
    invoicesCount: c._count?.Invoice || 0,
    notes: c.notes || "",
    joinedAt: c.createdAt ? new Date(c.createdAt).toISOString().split("T")[0] : "",
    lastActivity: c.lastActivity ? new Date(c.lastActivity).toISOString().split("T")[0] : "",
  }));

  return (
    <ClientHistoryClient
      records={records}
      slug={slug}
      currency={currency}
      companyName={company.name || ""}
    />
  );
}
