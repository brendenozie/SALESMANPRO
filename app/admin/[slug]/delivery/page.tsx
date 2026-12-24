// app/admin/[slug]/delivery/page.tsx
import React from "react";
import DeliveryClient from "./DeliveryClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

export type OrderItem = {
  id: string;
  marketplaceListingId: string;
  marketplaceListing: {
    name: string;
    images: { url: string }[];
    finalPrice: number;
  };
  quantity: number;
  price: number;
};

export type CustomerOrder = {
  id: string;
  consumerId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  items: OrderItem[];
  totalPrice: number;
  orderSource: "WEBSITE" | "IN_PERSON" | "MOBILE";
  status: "PENDING" | "COMPLETED" | "CANCELLED" | "SHIPPED" | "OUT_FOR_DELIVERY" | "RECURRING";
  delivery: boolean | null;
  trackingNumber: string | null;
  estimatedArrival: string | null;
  deliveryStatus:
    | "PENDING"
    | "PROCESSING"
    | "SHIPPED"
    | "OUT_FOR_DELIVERY"
    | "DELIVERED"
    | "CANCELLED"
    | "ATTEMPTED_DELIVERY"
    | "RETURNED";
  deliveryPersonName: string | null;
  deliveryPersonContact: string | null;
  shippingAddress: {
    street: string;
    city: string;
    zip: string;
    country?: string;
  } | null;
  shippingMethod: string | null;
  createdAt: string;
  updatedAt: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DeliveryPage({ params }: PageProps) {
  const { slug } = await params;
  let deliveryOrdersData: CustomerOrder[] = [];
  let error: string | null = null;

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  }
  await requireAdminPage(company, "delivery");

  const companyId = company.id;

  try {
    const orders = await prisma.customerOrder.findMany({
      where: { companyId, delivery: true },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        items: {
          include: {
            marketplaceListing: {
              select: { name: true, images: true, finalPrice: true },
            },
          },
        },
      },
    });

    deliveryOrdersData = orders.map((o: any) => ({
      id: o.id,
      consumerId: o.consumerId || "",
      name: o.name ?? null,
      email: o.email ?? null,
      phone: o.phone ?? null,
      items: (o.items || []).map((it: any) => ({
        id: it.id,
        marketplaceListingId: it.marketplaceListingId || "",
        marketplaceListing: {
          name: it.marketplaceListing?.name || "Item",
          images: Array.isArray(it.marketplaceListing?.images) ? it.marketplaceListing.images : [],
          finalPrice: Number(it.marketplaceListing?.finalPrice || it.price || 0),
        },
        quantity: Number(it.quantity || 1),
        price: Number(it.price || 0),
      })),
      totalPrice: Number(o.totalFinalPrice ?? o.totalPrice ?? 0),
      orderSource: (o.orderSource || "WEBSITE") as any,
      status: (o.status || "PENDING") as any,
      delivery: o.delivery ?? true,
      trackingNumber: o.trackingNumber ?? null,
      estimatedArrival: o.estimatedArrival ? new Date(o.estimatedArrival).toISOString() : null,
      deliveryStatus: (o.deliveryStatus || "PENDING") as any,
      deliveryPersonName: o.deliveryPersonName ?? null,
      deliveryPersonContact: o.deliveryPersonContact ?? null,
      shippingAddress: o.shippingAddress ?? null,
      shippingMethod: o.shippingMethod ?? null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    }));
  } catch (err: any) {
    error = `Error loading delivery orders: ${err?.message || "Unknown error"}`;
  }

  return (
    <DeliveryClient
      deliveryOrdersData={deliveryOrdersData}
      companyId={companyId}
      initialError={error}
    />
  );
}
