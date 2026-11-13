import React from "react";
import AdminAppointmentsClient, { AppointmentItem, OrderItem } from "./AdminAppointementsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";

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

  const companyId = company.id;

  // 2. Fetch live ServiceBooking records, staff, services, and customer order items that have service scheduling
  let liveOrderItems: OrderItem[] = [];
  let liveServiceBookings: AppointmentItem[] = [];
  let staffList: { id: string; name: string; jobTitle: string }[] = [];
  let serviceList: { id: string; name: string; price: number; durationMinutes: number }[] = [];
  try {
    const [bookings, ordersWithItems, staffRows, listingRows] = await Promise.all([
      prisma.serviceBooking.findMany({
        where: { companyId },
        orderBy: { bookingDate: "desc" },
        take: 100,
        include: {
          marketplaceListing: { select: { name: true, title: true } },
        },
      }).catch(() => []),
      prisma.customerOrder.findMany({
        where: {
          companyId,
          OR: [
            { orderType: "SERVICE" },
            { items: { some: { date: { not: null } } } },
            { items: { some: { timeSlot: { not: null } } } },
          ],
        },
        include: {
          items: {
            include: {
              marketplaceListing: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.staffProfile.findMany({
        where: { companyId, employmentStatus: "ACTIVE" },
        select: { id: true, jobTitle: true, user: { select: { name: true } } },
      }).catch(() => []),
      prisma.marketplaceListings.findMany({
        where: { companyId, status: "ACTIVE" },
        select: { id: true, name: true, title: true, sellingPrice: true, price: true, hourlyRate: true, duration: true },
        take: 50,
      }).catch(() => []),
    ]);

    staffList = staffRows.map((s: any) => ({
      id: s.id,
      name: s.user?.name || s.jobTitle || "Staff",
      jobTitle: s.jobTitle || "Specialist",
    }));

    serviceList = listingRows.map((l: any) => ({
      id: l.id,
      name: l.title || l.name || "Service",
      price: Number(l.sellingPrice || l.price || l.hourlyRate || 0),
      durationMinutes: parseInt(String(l.duration || "60"), 10) || 60,
    }));

    liveServiceBookings = bookings.map((b: any) => ({
      id: b.id,
      service: b.marketplaceListing?.title || b.marketplaceListing?.name || b.notes || b.vertical || "Service Booking",
      date: b.bookingDate.toISOString().split("T")[0],
      timeSlot: `${b.startTime}${b.endTime ? ` - ${b.endTime}` : ""}`,
      client: {
        name: b.customerName,
        email: b.customerEmail || "",
        phone: b.customerPhone,
      },
      status:
        b.status === "COMPLETED"
          ? "Completed"
          : ["CANCELLED", "REJECTED", "NO_SHOW", "EXPIRED"].includes(b.status)
            ? "Cancelled"
            : "Scheduled",
      rawStatus: b.status,
      notes: b.bookingReference ? `Ref: ${b.bookingReference}${b.notes ? ` • ${b.notes}` : ""}` : b.notes || undefined,
    }));

    for (const order of ordersWithItems) {
      for (const item of order.items) {
        // Only include items with scheduled dates, or fallback to order creation date for service items
        const itemDate = item.date
          ? item.date.toISOString().split("T")[0]
          : order.deliveryDate
            ? order.deliveryDate.toISOString().split("T")[0]
            : order.createdAt.toISOString().split("T")[0];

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
      staffMembers={staffList}
      services={serviceList}
      initialAppointments={liveServiceBookings}
      initialOrderItems={liveOrderItems}
    />
  );
}