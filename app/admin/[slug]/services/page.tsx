import React from "react";
import AdminServicesClient from "./AdminServicesClient";
import { IStoreCategory, MarketListingForm } from "@/types/typings";

import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from '@/server/db/prismadb';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function ServicesPage({ params }: PageProps) {
  const { slug } = await params;

  let initialServices: MarketListingForm[] = [];
  let categoriesData: IStoreCategory[] = [];

    const session = await getAuthSession();
  
    // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    const identifier = slug || session?.user?.id || '';
  
    // 2. Retrieve the memoized company data (no extra DB cost)
    const company = await findCompanyCached(identifier, "page");
  
    if (!company) {
      return <div>Company not found</div>;
    }
    await requireAdminPage(company, "services");
  
    // Use the actual database ID for your API calls, ensuring consistency
    const companyId = company.id;

  try {
    // Load all store categories directly from Prisma to avoid server self-fetch issues and pagination truncation
    const rawCategories = await prisma.storeCategory.findMany({
      where: { companyId },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            image: true,
            icon: true,
            allBrands: true,
            tags: true,
            subcategories: true,
          },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    categoriesData = rawCategories.map((cat: any) => ({
      ...cat,
      name: cat.displayName || cat.category?.name || "",
      icon: cat.icon || cat.category?.icon || "",
      image: cat.image || cat.category?.image || null,
      allBrands: Array.isArray(cat.category?.allBrands) ? cat.category.allBrands : [],
      subcategories:
        Array.isArray(cat.subcategories) && cat.subcategories.length > 0
          ? cat.subcategories
          : Array.isArray(cat.category?.subcategories)
          ? cat.category.subcategories
          : [],
    }));

    // Fetch initial listings from Prisma to avoid relative fetch("/api/...") errors on the server
    const rawList = await prisma.marketplaceListings.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { productCategory: true },
    });

    initialServices = rawList.map((item: any) => ({
      ...item,
      startDealDate: item.startDealDate ? new Date(item.startDealDate) : undefined,
      endDealDate: item.endDealDate ? new Date(item.endDealDate) : undefined,
      availabilityStart: item.availabilityStart ? new Date(item.availabilityStart) : undefined,
      availabilityEnd: item.availabilityEnd ? new Date(item.availabilityEnd) : undefined,
      createdAt: item.createdAt ? new Date(item.createdAt) : undefined,
      updatedAt: item.updatedAt ? new Date(item.updatedAt) : undefined,
    }));
  } catch (error) {
    console.error("Critical error building server state for services layout context:", error);
  }

  // Dynamic values injected safely below to match configuration schemas
  // const paymentOptions = ["AT SHOP", "MOBILE MONEY", "BANK TRANSFER", "CREDIT CARD"];
  // const deliveryMethods = ["On-site", "Remote/Virtual", "At Location", "Shipping", "Pickup"];

  return (
    <AdminServicesClient
      initialServices={initialServices}
      companyId={companyId}
      categoriesData={categoriesData}
      // paymentOptions={paymentOptions}
      // deliveryMethods={deliveryMethods}
    />
  );
}