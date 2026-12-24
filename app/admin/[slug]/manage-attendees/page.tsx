import React from "react";
import AdminAttendeesClient from "./AdminAttendeesClient";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function AdminAttendeesPage({ params }: Props) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) return <div>Company not found</div>;
  await requireAdminPage(company, "manage-attendees");

  const [events, attendees] = await Promise.all([
    prisma.event.findMany({
      where: { companyId: company.id },
      select: { id: true, title: true },
      orderBy: { startDateTime: "desc" },
    }),
    prisma.eventTicketAttendee.findMany({
      where: { event: { companyId: company.id } },
      // The QR image is large and not shown in the list.
      select: {
        id: true, eventId: true, fullName: true, email: true, phone: true, ticketCode: true, checkInStatus: true, checkedInAt: true, checkedInBy: true,
        event: { select: { id: true, title: true, startDateTime: true, location: true } },
        ticket: { select: { id: true, name: true, ticketType: true, price: true } },
        purchase: { select: { id: true, paymentStatus: true, paymentMethod: true, totalAmount: true, createdAt: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
    }),
  ]);

  return <AdminAttendeesClient companyId={company.id} initialAttendees={JSON.parse(JSON.stringify(attendees))} eventsList={events} />;
}
