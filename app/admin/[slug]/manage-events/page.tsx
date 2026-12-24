import React from "react";
import AdminEventsClient from "./AdminEventsClient";
import { IEvent } from "@/types/typings";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

interface Props {
  params: Promise<{ slug: string }>;
}

export type OrganizerOption = { id: string; name: string; email: string };

export default async function AdminEventsPage({ params }: Props) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "manage-events");

  const companyId = company.id;

  let allEvents: IEvent[] = [];
  let allOrganizers: OrganizerOption[] = [];
  let categories: { id: string; name: string }[] = [];

  try {
    const [eventsRaw, staffRaw, categoriesRaw] = await Promise.all([
      prisma.event.findMany({
        where: { companyId },
        orderBy: { startDateTime: "desc" },
        take: 200,
        include: {
          organizer: { select: { id: true, name: true, email: true } },
          tickets: true,
        },
      }),
      prisma.staffProfile.findMany({
        where: { companyId, employmentStatus: "ACTIVE" },
        select: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.storeCategory.findMany({
        where: { companyId, categoryId: { not: null } },
        orderBy: { sortOrder: "asc" },
        select: { categoryId: true, displayName: true, category: { select: { name: true } } },
      }),
    ]);
    categories = categoriesRaw.map((c) => ({ id: c.categoryId!, name: c.displayName || c.category?.name || "Category" }));

    allEvents = eventsRaw.map((event) => ({
      id: event.id,
      title: event.title,
      summary: event.summary || "",
      description: event.description || "",
      startDateTime: event.startDateTime.toISOString(),
      endDateTime: event.endDateTime ? event.endDateTime.toISOString() : undefined,
      location: event.location || "",
      onlineMeetingLink: event.onlineMeetingLink || "",
      imageUrl: event.imageUrl || "",
      videoUrl: event.videoUrl || "",
      eventType: event.eventType as any,
      eventStatus: event.eventStatus as any,
      audience: event.audience as any,
      organizerId: event.organizerId || undefined,
      companyId: event.companyId || companyId,
      isRegistrationRequired: event.isRegistrationRequired,
      maxCapacity: event.maxCapacity || undefined,
      isPaid: event.isPaid,
      price: event.price || undefined,
      contactPerson: event.contactPerson || "",
      contactEmail: event.contactEmail || "",
      contactPhone: event.contactPhone || "",
      terms: event.terms || "",
      refundPolicy: event.refundPolicy || "",
      schedule: event.schedule || [],
      productCategoryId: event.productCategoryId || "",
      ticketsSold: event.tickets.reduce((sum, t) => sum + t.quantitySold, 0),
      totalCapacity: event.tickets.reduce((sum, t) => sum + t.quantityTotal, 0) || event.maxCapacity || 0,
      tickets: event.tickets as any,
    })) as unknown as IEvent[];

    allOrganizers = staffRaw
      .filter((s) => s.user)
      .map((s) => ({
        id: s.user!.id,
        name: s.user!.name || "Staff",
        email: s.user!.email || "",
      }));
  } catch (err) {
    console.error("AdminEventsPage load error:", err);
  }

  return (
    <AdminEventsClient
      slug={companyId}
      allOrganizers={allOrganizers}
      allEvents={allEvents}
      storeSlug={company.slug}
      categories={categories}
    />
  );
}
