import React from "react";
import AdminAppointmentsClient, { AppointmentItem, OrderItem } from "./AdminAppointementsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { buildSignedTrackingToken } from "@/lib/services/trackingToken";
import { fetchUnifiedBookingsForCompany } from "@/lib/services/unifiedBookingsReader";
import { bookingScope, isOwnRecordsOnly } from "@/lib/services/serviceAccess";
import { resolveAuthorizationContext } from "@/lib/rbac";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function AppointmentsPage({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();

  // 1. Safely resolve company
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-slate-500">
        Company not found
      </div>
    );
  }
  await requireAdminPage(company, "calendar");

  const companyId = company.id;
  // Staff limited to their own work see their own diary only.
  const authCtx = await resolveAuthorizationContext(session?.user as any, companyId);
  const ownOnly = isOwnRecordsOnly(authCtx);

  // 2. Fetch live ServiceBooking records, staff, services, and customer order items that have service scheduling
  let liveOrderItems: OrderItem[] = [];
  let liveServiceBookings: AppointmentItem[] = [];
  let staffList: { id: string; name: string; jobTitle: string }[] = [];
  let serviceList: { id: string; name: string; price: number; durationMinutes: number }[] = [];
  try {
    const [bookings, ordersWithItems, staffRows, listingRows] = await Promise.all([
      fetchUnifiedBookingsForCompany(companyId, { limit: 150, bookingWhere: bookingScope(authCtx), serviceBookingsOnly: ownOnly }),
      prisma.customerOrder.findMany({
        where: { companyId: ownOnly ? { in: [] } : companyId },
        include: {
          items: {
            include: {
              marketplaceListing: {
                select: {
                  id: true,
                  name: true,
                  itemType: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }).catch(() => []),
      prisma.staffProfile.findMany({
        where: { companyId, employmentStatus: "ACTIVE", ...(ownOnly ? { id: authCtx.staffProfileId || undefined } : {}) },
        select: { id: true, jobTitle: true, user: { select: { name: true } } },
      }).catch(() => []),
      prisma.marketplaceListings.findMany({
        where: { companyId, itemType: "SERVICE", status: "ACTIVE", isAvailable: true },
        select: { id: true, name: true, sellingPrice: true, finalPrice: true, hourlyRate: true },
        orderBy: { name: "asc" },
        take: 100,
      }).catch(() => []),
    ]);

    staffList = staffRows.map((s: any) => ({
      id: s.id,
      name: s.user?.name || s.jobTitle || "Staff",
      jobTitle: s.jobTitle || "Specialist",
    }));

    serviceList = listingRows.map((l: any) => ({
      id: l.id,
      name: l.name || "Service",
      price: Number(l.finalPrice || l.sellingPrice || l.hourlyRate || 0),
      durationMinutes: 60,
    }));

    liveServiceBookings = bookings.map((b) => ({
      id: b.id,
      bookingReference: b.bookingReference || undefined,
      trackingToken:
        b.source === "SERVICE_BOOKING" && b.bookingReference
          ? buildSignedTrackingToken(companyId, b.bookingReference)
          : undefined,
      marketplaceListingId: b.marketplaceListingId || undefined,
      marketplaceListingName: b.marketplaceListingName || undefined,
      consumerId: b.consumerId || undefined,
      assignedStaffId: b.assignedStaffId || undefined,
      assignedStaffName: b.assignedStaffName || undefined,
      jobCard: b.jobCards?.[0] || null,
      service: b.serviceName,
      date: b.dateStr,
      timeSlot: b.timeSlot,
      client: {
        name: b.customerName,
        email: b.customerEmail,
        phone: b.customerPhone,
      },
      status: b.normalizedStatus,
      rawStatus: b.status,
      notes: b.bookingReference ? `Ref: ${b.bookingReference}${b.notes ? ` • ${b.notes}` : ""}` : b.notes || undefined,
    }));

    for (const order of ordersWithItems) {
      for (const item of order.items || []) {
        const isServiceOrScheduled =
          Boolean(item.date) ||
          Boolean(item.timeSlot) ||
          item.marketplaceListing?.itemType === "SERVICE";
        if (!isServiceOrScheduled) continue;
        const toDateOnly = (d: Date | string) =>
          typeof d === "string" ? d.split("T")[0] : d.toISOString().split("T")[0];
        // Only include items with scheduled dates, or fallback to order creation date for service items
        const itemDate = item.date
          ? toDateOnly(item.date)
          : order.deliveryDate
            ? toDateOnly(order.deliveryDate)
            : toDateOnly(order.createdAt);

        const itemTimeSlot = item.timeSlot || order.deliveryTimeSlot || "10:00 AM";

        liveOrderItems.push({
          id: item.id,
          price: Number(item.totalPrice ?? item.price ?? 0),
          name: item.marketplaceListing?.name || item.serviceNotes || "Service Order",
          email: order.email || undefined,
          phone: order.phone || undefined,
          quantity: item.quantity,
          status: order.status,
          date: itemDate,
          timeSlot: itemTimeSlot,
          marketplaceListing: {
            id: item.marketplaceListing?.id,
            name: item.marketplaceListing?.name || item.serviceNotes || "Service",
            title: item.marketplaceListing?.name,
          },
          order: {
            id: order.id,
            status: order.status,
            rider: order.deliveryPersonName || (order as any).riderId || undefined,
            createdAt: order.createdAt.toISOString(),
            name: order.name || "Customer",
            email: order.email || undefined,
            phone: order.phone || undefined,
            consumer: {
              name: order.name || undefined,
              email: order.email || undefined,
              phone: order.phone || undefined,
            },
          },
        });
      }
    }
  } catch (err: any) {
    console.error("[CalendarPage] Error querying live customer orders:", err);
  }

  return (
    <AdminAppointmentsClient
      companyId={companyId}
      companySlug={company.slug || slug}
      staffMembers={staffList}
      services={serviceList}
      initialAppointments={liveServiceBookings}
      initialOrderItems={liveOrderItems}
    />
  );
}