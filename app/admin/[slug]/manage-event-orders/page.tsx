import React from "react";
import AdminOrdersClient from "./AdminOrdersClient";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { listEventOrders } from "@/lib/events/orderList";

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({ params }: Props) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "manage-event-orders");

  return <AdminOrdersClient adminSlug={company.id} initialOrders={await listEventOrders(company.id)} />;
}
