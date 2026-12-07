import React from "react";
import AdminAppointmentsClient, {
  AppointmentItem,
  OrderItem,
  UnifiedItem,
} from "./AdminAppointementsClient";
import { cookies } from "next/headers";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string; limit?: string }>;
}

export default async function AppointmentsPage({ params, searchParams }: Props) {
  
  const parsedSearchParams = await searchParams;
  
  const page = parsedSearchParams.page || "1";
  const limit = parsedSearchParams.limit || "12"; // Increased to 12 for better matching layout cards

  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  
    const { slug } = await params;
  
    const session = await getAuthSession();
  
    // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    const identifier = slug || session?.user?.id || '';
  
    // 2. Retrieve the memoized company data (no extra DB cost)
    const company = await findCompanyCached(identifier, "page");
  
    if (!company) {
      return <div>Company not found</div>;
    }
  
    // Use the actual database ID for your API calls, ensuring consistency
    const companyId = company.id;

  let fetchedAppointments: AppointmentItem[] = [];
  let fetchedOrderItems: OrderItem[] = [];
  let servicesListRaw: Array<{ id: string; name: string; finalPrice: number | null }> = [];
  let staffListRaw: Array<{ id: string; jobTitle: string | null; user: { name: string | null } | null }> = [];
  let totalPages = 1;
  let totalItems = 0;

  try {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(12, Math.min(100, parseInt(limit, 10) || 24));

    const [bookings, totalBookingsCount, ordersArray, fetchedServices, fetchedStaff] = await Promise.all([
      prisma.serviceBooking.findMany({
        where: { companyId },
        orderBy: { bookingDate: "desc" },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        include: {
          marketplaceListing: { select: { name: true } },
          assignedStaff: { select: { jobTitle: true, user: { select: { name: true } } } },
        },
      }).catch(() => []),
      prisma.serviceBooking.count({ where: { companyId } }).catch(() => 0),
      prisma.customerOrder.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: limitNum,
        include: {
          items: {
            include: {
              marketplaceListing: { select: { id: true, name: true, itemType: true } },
            },
          },
        },
      }).catch(() => []),
      prisma.marketplaceListings.findMany({
        where: { companyId },
        select: { id: true, name: true, finalPrice: true },
        take: 100,
      }).catch(() => []),
      prisma.staffProfile.findMany({
        where: { companyId, employmentStatus: "ACTIVE" },
        select: { id: true, jobTitle: true, user: { select: { name: true } } },
        take: 50,
      }).catch(() => []),
    ]);

    servicesListRaw = fetchedServices;
    staffListRaw = fetchedStaff;

    fetchedAppointments = bookings.map((b: any) => {
      const normalizedStatus: AppointmentItem["status"] =
        b.status === "COMPLETED"
          ? "Completed"
          : ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(b.status)
          ? "Cancelled"
          : "Scheduled";
      const staffLabel = b.assignedStaff?.user?.name || b.assignedStaff?.jobTitle;
      return {
        id: b.id,
        type: "Appointment",
        service: b.marketplaceListing?.name || b.notes || b.vertical || "Service Booking",
        date: b.bookingDate.toISOString().split("T")[0],
        timeSlot: `${b.startTime}${b.endTime ? ` - ${b.endTime}` : ""}`,
        client: {
          name: b.customerName,
          email: b.customerEmail || "",
          phone: b.customerPhone,
        },
        status: normalizedStatus,
        rawStatus: b.status,
        staffName: staffLabel || "Unassigned",
        paymentStatus: b.paymentStatus || "PENDING",
        notes: [
          b.bookingReference ? `Ref: ${b.bookingReference}` : "",
          staffLabel ? `Staff: ${staffLabel}` : "",
          b.notes || "",
        ]
          .filter(Boolean)
          .join(" • ") || undefined,
      };
    });

    totalItems = totalBookingsCount + ordersArray.length;
    totalPages = Math.max(1, Math.ceil(totalBookingsCount / limitNum));

    fetchedOrderItems = ordersArray
      .filter((o: any) => o.items?.some((it: any) => it.marketplaceListing?.itemType === "SERVICE"))
      .map((item: any) => ({
        ...item,
        type: "Order",
        consumer: item.consumer || {
          name: item.name || "Unknown Customer",
          email: item.email || "",
          phone: item.phone || "",
        },
        status: item.status || "PENDING",
        items: item.items || [],
      }));
  } catch (err: any) {
    console.error("[AppointmentsPage] Error fetching data →", err.message);
  }

  const initialData: UnifiedItem[] = [...fetchedAppointments, ...fetchedOrderItems];
  const servicesList = (servicesListRaw || []).map((s: any) => ({
    id: s.id,
    name: s.name,
    price: s.finalPrice ?? null,
  }));
  const staffList = (staffListRaw || []).map((st: any) => ({
    id: st.id,
    name: st.user?.name || "Staff Member",
    jobTitle: st.jobTitle || null,
  }));

  const taxonomy = resolveVerticalTaxonomy(company as any, slug);
  const defaultVertical =
    taxonomy.verticalKey === "salon-spa"
      ? "SALON_BEAUTY"
      : taxonomy.verticalKey === "barbershop"
      ? "BARBERSHOP"
      : taxonomy.verticalKey === "drycleaning"
      ? "DRYCLEANING_LAUNDRY"
      : "GENERAL_SERVICE";

  return (
    <AdminAppointmentsClient
      initialData={initialData}
      companyId={companyId}
      servicesList={servicesList}
      staffList={staffList}
      currentPage={parseInt(page, 10)}
      totalPages={totalPages}
      totalItems={totalItems}
      limit={parseInt(limit, 10)}
      defaultVertical={defaultVertical}
    />
  );
}