import React from "react";
import ShipmentsClient from "./ShipmentsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { hasPermission } from "@/lib/rbac";
import { listShipments } from "@/lib/logistics/shipmentList";
import { visibleDeliveries } from "@/lib/logistics/staffAccess";
import { loadSettings } from "@/lib/logistics/shipments";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ shipment?: string; bucket?: string; search?: string; new?: string }>;
}

export default async function ShipmentsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");
  if (!company) return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  const access = await requireAdminPage(company, "logistics-shipments");

  const [initial, settings, opened] = await Promise.all([
    listShipments(company.id, { bucket: query.bucket, search: query.search, scope: visibleDeliveries({ authContext: access }) }),
    loadSettings(company.id),
    query.shipment
      ? prisma.delivery.findFirst({ where: { companyId: company.id, trackingNumber: query.shipment, AND: [visibleDeliveries({ authContext: access })] }, select: { id: true } })
      : null,
  ]);

  return (
    <ShipmentsClient
      slug={company.slug || slug}
      currency={(company as any).currency || "KES"}
      canManage={hasPermission(access, "logistics.manage")}
      initial={initial}
      initialBucket={query.bucket || ""}
      initialSearch={query.search || ""}
      openShipmentId={opened?.id || null}
      startNew={query.new === "1"}
      services={settings.services.filter((s) => s.enabled).map((s) => ({ id: s.id, name: s.name }))}
    />
  );
}
