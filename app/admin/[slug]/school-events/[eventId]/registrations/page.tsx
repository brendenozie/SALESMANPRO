// app/admin/[slug]/events/[eventId]/registrations/page.tsx
import React from "react";
import EventRegistrationsPage, {
  EventRegistrationData,
  EventDetailsForRegistrationPage,
  UserOption,
  StudentOption,
} from "./EventRegistrationsPage";

import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { serverFetchJson } from "@/lib/api/serverFetch";

interface PageProps {
  params: Promise<{
    slug: string; // companyId
    eventId: string;
  }>;
}

// --- Helper function to generate sample data (for fallback) ---
export default async function EventRegistrationsOverviewPage({ params }: PageProps) {
  const { slug, eventId } = await params;

  let initialEventDetails: EventDetailsForRegistrationPage | null = null;
  let initialRegistrations: EventRegistrationData[] = [];
  let allUsers: UserOption[] = [];
  let allStudents: StudentOption[] = [];


    // const { slug } = await params;
  
    const session = await getAuthSession();
  
    // 1. Safely resolve the exact same identifier used in AdminStoreLayout
    const identifier = slug || session?.user?.id || '';
  
    // 2. Retrieve the memoized company data (no extra DB cost)
    const company = await findCompanyCached(identifier, "page");
  
    if (!company) {
      return <div>Company not found</div>;
    }
    await requireAdminPage(company, "school-events/[eventId]/registrations");
  
    // Use the actual database ID for your API calls, ensuring consistency
    const companyId = company.id;

  const [eventRes, registrationsRes, usersRes, studentsRes] = await Promise.all([
    serverFetchJson<any>(`/api/admin/events/${encodeURIComponent(eventId)}?companyId=${companyId}`),
    serverFetchJson<any>(`/api/admin/event-registrations?eventId=${encodeURIComponent(eventId)}&companyId=${companyId}`),
    serverFetchJson<any>(`/api/admin/users?companyId=${companyId}`),
    serverFetchJson<any>(`/api/admin/students?companyId=${companyId}`),
  ]);
  const rows = (value: any): any[] => (Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : []);
  const event = eventRes.data;
  if (eventRes.ok && event?.id) {
    initialEventDetails = {
      id: event.id, title: event.title, startDateTime: event.startDateTime, endDateTime: event.endDateTime, location: event.location, companyId: event.companyId,
      isRegistrationRequired: event.isRegistrationRequired, maxCapacity: event.maxCapacity, isPaid: event.isPaid, price: event.price,
    };
  }
  initialRegistrations = rows(registrationsRes.data);
  allUsers = rows(usersRes.data);
  allStudents = rows(studentsRes.data).map((s) => ({ id: s.id, name: s.name || `${s.firstName || ""} ${s.lastName || ""}`.trim() || s.user?.name || "Pupil", email: s.email || s.user?.email || "" }));

  if (!initialEventDetails) {
    return (
      <div className="p-8 text-center text-red-600">
        Error: Could not load event details. Please ensure the event ID is valid.
      </div>
    );
  }

  return (
    <EventRegistrationsPage
      eventDetails={initialEventDetails}
      initialRegistrations={initialRegistrations}
      allUsers={allUsers}
      allStudents={allStudents}
      companyId={companyId}
    />
  );
}
