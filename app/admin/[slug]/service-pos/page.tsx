// app/admin/[slug]/service-pos/page.tsx
import React from "react";
import AdminPOSClient from "./AdminPOSClient";
import { MarketListingForm, IStoreCategory } from "@/types/typings";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from '@/lib/company-fetcher';
import prisma from "@/server/db/prismadb";

import { isGhubaMarketplace } from "@/lib/ghuba-helpers";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; limit?: string; jobCardId?: string; bookingId?: string }>;
}

/**
 * Server Component: Fetches initial data for the Service POS directly from the database.
 * Eliminates loopback HTTP fetch overhead and prevents server deadlocks.
 */
export default async function PosPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  // 1. Safely resolve the company
  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 p-6">
        <div className="text-center">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-white">Service Hub Not Found</h2>
          <p className="text-sm text-zinc-500 mt-2">Unable to find service hub details for identifier: {identifier}</p>
        </div>
      </div>
    );
  }

  const companyId = company.id;
  const isGhuba = isGhubaMarketplace(slug, company);
  const { page = "1", limit = "20", jobCardId, bookingId } = await searchParams;
  const userName = session?.user?.name || "Guest";

  const limitNum = Math.min(Math.max(1, parseInt(limit, 10) || 20), 100);
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const offset = (pageNum - 1) * limitNum;

  // 2. Fetch staff members for service specialist assignment
  let initialStaff: { id: string; name: string; role: string }[] = [];
  try {
    const staffMembers = await prisma.staffProfile.findMany({
      where: { companyId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } }
      },
      orderBy: { createdAt: "asc" }
    });

    initialStaff = staffMembers.map(s => ({
      id: s.id,
      name: s.user?.name || s.jobTitle || "Staff Member",
      role: s.jobTitle || "Specialist"
    }));
  } catch (error) {
    console.error("[SERVICE_POS_STAFF_FETCH_ERROR]", error);
  }

  // Fallback: If no dedicated staff profile records exist, include current user/operator
  if (initialStaff.length === 0) {
    initialStaff.push({
      id: session?.user?.id || "staff-operator",
      name: userName,
      role: "Lead Specialist / Operator"
    });
  }

  // 3. Extract verified company info
  const initialCompanyInfo = {
    name: company.name || "Service Hub",
    address: company.address || company.city || "Headquarters",
    phone: company.phone || company.contactEmail || "+254 700 000 000",
    currency: (company as any).currency || "KES",
    taxRate: (company as any).taxRate ?? 0.00,
  };

  let initialCategories: IStoreCategory[] = [];
  let initialProducts: MarketListingForm[] = [];
  let totalPages = 1;

  // 4. Fetch Store Categories directly from database
  try {
    const storeCategories = await prisma.storeCategory.findMany({
      where: isGhuba ? undefined : { companyId },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            icon: true,
            image: true,
            description: true,
          },
        },
      },
      orderBy: { sortOrder: "asc" },
      take: 50,
    });

    initialCategories = storeCategories.map((sc) => ({
      id: sc.categoryId || sc.id,
      companyId: sc.companyId,
      categoryId: sc.categoryId || sc.id,
      displayName: sc.displayName || sc.category?.name || "Unnamed Category",
      icon: sc.icon || sc.category?.icon || "📦",
      sortOrder: sc.sortOrder,
      visible: sc.visible,
      subcategories: (sc.subcategories as any) || [],
      allBrands: sc.allBrands,
      categoryName: sc.category?.name,
      categorySlug: sc.category?.slug,
    })) as any;
  } catch (error) {
    console.error("[SERVICE_POS_CATEGORIES_FETCH_ERROR]", error);
  }

  let initialJobCardSettlement: {
    jobCardId: string;
    jobNumber: string;
    customerName: string;
    customerPhone: string;
    consumerId: string | null;
    assignedStaffId: string | null;
    totalAmount: number;
    depositPaid: number;
    balanceDue: number;
    alreadySettled: boolean;
  } | null = null;

  // 5. Fetch Marketplace Listings (Services) directly from database
  try {
    let whereClause: any = {
      isAvailable: true,
      status: "ACTIVE",
      itemType: "SERVICE",
      ...(isGhuba ? {} : { companyId }),
    };

    let [total, listings] = await Promise.all([
      prisma.marketplaceListings.count({ where: whereClause }),
      prisma.marketplaceListings.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limitNum,
        select: {
          id: true,
          name: true,
          sellingPrice: true,
          finalPrice: true,
          quantity: true,
          isAvailable: true,
          images: true,
          productCategory: {
            select: {
              id: true,
              name: true,
            },
          },
          option: true,
          category: true,
          productCategoryId: true,
          description: true,
        },
      }),
    ]);

    // Tenant-scoped listings only — never fall back to global cross-tenant inventory

    initialProducts = listings.map((item: any) => ({
      ...item,
      barcode: item.id,
      sku: `SKU-${item.id.slice(-6).toUpperCase()}`,
      categoryId: item.productCategoryId || item.category || "",
    })) as any;
    totalPages = Math.ceil(total / limitNum) || 1;

    // Auto-derive categories if store has 0 configured categories
    if (initialCategories.length === 0 && initialProducts.length > 0) {
      const categoryMap = new Map<string, string>();
      for (const item of initialProducts) {
        const catId = (item as any).productCategoryId || (item as any).categoryId || (typeof (item as any).category === "string" ? (item as any).category : "");
        const catName = (item as any).productCategory?.name || (typeof (item as any).category === "string" ? (item as any).category : "") || "Service Packages";
        if (catId && !categoryMap.has(catId)) {
          categoryMap.set(catId, catName);
        }
      }
      initialCategories = Array.from(categoryMap.entries()).map(([catId, name], idx) => ({
        id: catId,
        companyId,
        categoryId: catId,
        displayName: name,
        icon: "📦",
        sortOrder: idx,
        visible: true,
        subcategories: [],
        allBrands: true,
        categoryName: name,
        categorySlug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      })) as any;
    }

    // Include active Gym Membership Plans in POS catalog for fitness businesses
    const membershipPlans = await prisma.membershipPlan.findMany({
      where: { companyId, isActive: true },
      orderBy: { price: "asc" },
    });
    if (membershipPlans.length > 0) {
      const planItems = membershipPlans.map((plan) => ({
        id: plan.id,
        name: `Membership: ${plan.name} (${plan.durationDays}d)`,
        sellingPrice: plan.price,
        finalPrice: plan.price,
        quantity: 9999,
        isAvailable: true,
        images: [],
        category: "Gym Memberships",
        description: plan.description || `${plan.interval} membership plan`,
        barcode: `PLAN-${plan.id.slice(-6).toUpperCase()}`,
        sku: `MEMBERSHIP_PLAN:${plan.id}`,
        categoryId: "fitness-memberships",
      })) as any[];
      initialProducts = [...planItems, ...initialProducts];
      initialCategories = [
        {
          id: "fitness-memberships",
          companyId,
          categoryId: "fitness-memberships",
          displayName: "Gym Memberships",
          icon: "🏋️",
          sortOrder: -1,
          visible: true,
          subcategories: [],
          allBrands: true,
          categoryName: "Gym Memberships",
          categorySlug: "gym-memberships",
        } as any,
        ...initialCategories,
      ];
    }

    // Include published StorePackages in Service POS catalog for walk-in counter sales
    const storePackages = await prisma.storePackage.findMany({
      where: { companyId, isPublished: true, status: { in: ["ACTIVE", "FEATURED"] } },
      orderBy: { sortOrder: "asc" },
      take: 100,
    });
    if (storePackages.length > 0) {
      const pkgItems = storePackages.map((pkg) => ({
        id: pkg.marketplaceListingId || pkg.id,
        marketplaceListingId: pkg.marketplaceListingId || pkg.id,
        storePackageId: pkg.id,
        itemType: "PACKAGE",
        name: `Package: ${pkg.name}`,
        sellingPrice: pkg.basePrice,
        finalPrice: pkg.basePrice,
        quantity: pkg.packageStock ?? 9999,
        isAvailable: true,
        images: pkg.images || [],
        category: "Packages & Bundles",
        description: pkg.shortDescription || pkg.description || `${pkg.packageType.replace(/_/g, " ")}`,
        barcode: `PKG-${pkg.id.slice(-6).toUpperCase()}`,
        sku: `STORE_PACKAGE:${pkg.id}`,
        categoryId: "store-packages",
      })) as any[];
      initialProducts = [...pkgItems, ...initialProducts];
      initialCategories = [
        {
          id: "store-packages",
          companyId,
          categoryId: "store-packages",
          displayName: "Packages & Bundles",
          icon: "🎁",
          sortOrder: -2,
          visible: true,
          subcategories: [],
          allBrands: true,
          categoryName: "Packages & Bundles",
          categorySlug: "store-packages",
        } as any,
        ...initialCategories,
      ];
    }
  } catch (error) {
    console.error("[SERVICE_POS_PRODUCTS_FETCH_ERROR]", error);
  }

  // If launched from /job-cards?jobCardId=..., preload the job card balance item for immediate POS settlement
  if (jobCardId && /^[0-9a-fA-F]{24}$/.test(jobCardId)) {
    try {
      const jc = await prisma.serviceJobCard.findFirst({
        where: { id: jobCardId, companyId },
        include: {
          booking: { select: { depositPaid: true, depositAmount: true } },
          quotations: {
            where: { status: { in: ["ACCEPTED", "SENT", "CONVERTED"] } },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      });
      if (jc) {
        const acceptedQuote = jc.quotations?.[0];
        const authoritativeTotal = Number(
          acceptedQuote?.totalAmount && Number(acceptedQuote.totalAmount) > 0
            ? acceptedQuote.totalAmount
            : jc.finalAmount || 0
        );
        const depositPaid = jc.booking?.depositPaid ? Number(jc.booking.depositAmount || 0) : 0;
        let invoicePaid = 0;
        if (acceptedQuote?.convertedInvoiceId) {
          const inv = await prisma.invoice.findUnique({
            where: { id: acceptedQuote.convertedInvoiceId },
            select: { amountPaid: true },
          });
          invoicePaid = Number(inv?.amountPaid || 0);
        }
        const totalAlreadyPaid = depositPaid + invoicePaid;
        const balanceDue = Math.max(0, authoritativeTotal - totalAlreadyPaid);
        const alreadySettled =
          jc.stage === "COMPLETED" || Boolean(jc.orderId) || balanceDue <= 0;

        initialJobCardSettlement = {
          jobCardId: jc.id,
          jobNumber: jc.jobNumber,
          customerName: jc.customerName,
          customerPhone: jc.customerPhone,
          consumerId: jc.consumerId || null,
          assignedStaffId: jc.assignedStaffId || null,
          totalAmount: authoritativeTotal,
          depositPaid: totalAlreadyPaid,
          balanceDue,
          alreadySettled,
        };

        if (!alreadySettled) {
          initialProducts = [
            {
              id: jc.id,
              name: `Job #${jc.jobNumber} (${jc.customerName})`,
              sellingPrice: balanceDue,
              finalPrice: balanceDue,
              quantity: 1,
              isAvailable: true,
              images: [],
              category: "Job Card Settlement",
              description:
                jc.diagnosticFindings ||
                jc.inspectionNotes ||
                `Work order balance settlement (Total ${authoritativeTotal}, Paid ${totalAlreadyPaid})`,
              barcode: jc.jobNumber,
              sku: jc.jobNumber,
              categoryId: "job-card-settlement",
            } as any,
            ...initialProducts,
          ];
        }
      }
    } catch (jcErr) {
      console.warn("[SERVICE_POS_JOBCARD_PRELOAD]", jcErr);
    }
  }

  if (bookingId && /^[0-9a-fA-F]{24}$/.test(bookingId) && !initialJobCardSettlement) {
    try {
      const booking = await prisma.serviceBooking.findFirst({
        where: { id: bookingId, companyId },
        include: {
          marketplaceListing: { select: { id: true, name: true } },
          items: { select: { title: true, quantity: true, unitPrice: true } },
        },
      });
      if (booking) {
        const totalAmount = Number(booking.totalAmount || booking.basePrice || 0);
        const depositPaid = booking.depositPaid ? Number(booking.depositAmount || 0) : 0;
        const balanceDue = Math.max(0, totalAmount - depositPaid);
        const alreadySettled =
          booking.paymentStatus === "COMPLETED" || Boolean(booking.orderId) || balanceDue <= 0;

        const serviceSummary =
          booking.items && booking.items.length > 0
            ? booking.items.map((it: any) => `${it.title}${it.quantity > 1 ? ` x${it.quantity}` : ""}`).join(" + ")
            : booking.marketplaceListing?.name || booking.notes || "Grooming Service";

        initialJobCardSettlement = {
          jobCardId: booking.id,
          jobNumber: booking.bookingReference || booking.id.slice(-6).toUpperCase(),
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          consumerId: booking.consumerId || null,
          assignedStaffId: booking.assignedStaffId || null,
          totalAmount,
          depositPaid,
          balanceDue,
          alreadySettled,
        };

        if (!alreadySettled) {
          initialProducts = [
            {
              id: booking.id,
              name: `${serviceSummary} (${booking.customerName})`,
              sellingPrice: balanceDue,
              finalPrice: balanceDue,
              quantity: 1,
              isAvailable: true,
              images: [],
              category: "Booking Checkout",
              description: `Appointment ${booking.bookingReference || ""} · ${booking.startTime}–${booking.endTime}`,
              barcode: booking.bookingReference || booking.id,
              sku: booking.bookingReference || booking.id,
              categoryId: "booking-settlement",
            } as any,
            ...initialProducts,
          ];
        }
      }
    } catch (bErr) {
      console.warn("[SERVICE_POS_BOOKING_PRELOAD]", bErr);
    }
  }

  if (bookingId && /^[0-9a-fA-F]{24}$/.test(bookingId) && !initialJobCardSettlement) {
    try {
      const booking = await prisma.serviceBooking.findFirst({
        where: { id: bookingId, companyId },
        include: {
          marketplaceListing: { select: { id: true, name: true } },
          items: { select: { title: true, quantity: true, unitPrice: true } },
        },
      });
      if (booking) {
        const totalAmount = Number(booking.totalAmount || booking.basePrice || 0);
        const depositPaid = booking.depositPaid ? Number(booking.depositAmount || 0) : 0;
        const balanceDue = Math.max(0, totalAmount - depositPaid);
        const alreadySettled =
          booking.paymentStatus === "COMPLETED" || Boolean(booking.orderId) || balanceDue <= 0;

        const serviceSummary =
          booking.items && booking.items.length > 0
            ? booking.items.map((it: any) => `${it.title}${it.quantity > 1 ? ` x${it.quantity}` : ""}`).join(" + ")
            : booking.marketplaceListing?.name || booking.notes || "Grooming Service";

        initialJobCardSettlement = {
          jobCardId: booking.id,
          jobNumber: booking.bookingReference || booking.id.slice(-6).toUpperCase(),
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          consumerId: booking.consumerId || null,
          assignedStaffId: booking.assignedStaffId || null,
          totalAmount,
          depositPaid,
          balanceDue,
          alreadySettled,
        };

        if (!alreadySettled) {
          initialProducts = [
            {
              id: booking.id,
              name: `${serviceSummary} (${booking.customerName})`,
              sellingPrice: balanceDue,
              finalPrice: balanceDue,
              quantity: 1,
              isAvailable: true,
              images: [],
              category: "Booking Checkout",
              description: `Appointment ${booking.bookingReference || ""} · ${booking.startTime}–${booking.endTime}`,
              barcode: booking.bookingReference || booking.id,
              sku: booking.bookingReference || booking.id,
              categoryId: "booking-settlement",
            } as any,
            ...initialProducts,
          ];
        }
      }
    } catch (bErr) {
      console.warn("[SERVICE_POS_BOOKING_PRELOAD]", bErr);
    }
  }

  return (
    <AdminPOSClient
      companyId={companyId}
      initialCompanyInfo={initialCompanyInfo}
      initialStaff={initialStaff}
      initialCategories={initialCategories}
      initialProducts={initialProducts}
      initialJobCardSettlement={initialJobCardSettlement}
      userId={session?.user?.id || null}
      userName={userName}
      totalPages={totalPages}
      currentPage={pageNum}
    />
  );
}