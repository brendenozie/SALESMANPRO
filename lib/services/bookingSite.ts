/**
 * lib/services/bookingSite.ts
 *
 * What the Booking & Appointments websites show about the business: hours, people, reviews and
 * figures. It reads the same rules the booking engine uses, so the website never promises an hour,
 * a person or a rating that is not real. Everything here is public.
 */
import prisma from "../../server/db/prismadb";
import { takesBookings } from "./availabilityEngine";
import { businessNow, normalizeBookingPolicies, type ServiceArea, type ServicePlace } from "./bookingPolicies";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface BookingSiteInfo {
  hours: { day: string; open: string | null; close: string | null }[];
  /** 0 = Sunday, on the business's own calendar. */
  today: number;
  openNow: boolean;
  closedDates: string[];
  team: { id: string; name: string; jobTitle: string; image: string | null; bio: string; serviceIds: string[] }[];
  reviews: { average: number | null; count: number; latest: { id: string; name: string; rating: number; comment: string; service: string }[] };
  stats: { completed: number; customers: number };
  terms: { approvalNeeded: boolean; allowPayOnSite: boolean; allowCustomerCancel: boolean; allowCustomerReschedule: boolean; changeCutoffHours: number; places: ServicePlace[]; areas: ServiceArea[]; freeAreaFeeOver: number };
}

/** First name and initial only: these are shown to everyone. */
const publicName = (name?: string | null) => {
  const [first = "Customer", second] = String(name || "").trim().split(/\s+/);
  return second ? `${first} ${second[0].toUpperCase()}.` : first || "Customer";
};

export async function getBookingSiteInfo(companyId: string): Promise<BookingSiteInfo | null> {
  const reviewed = {
    companyId,
    status: "COMPLETED" as const,
    reviewRating: { not: null },
    // Unset on most bookings, and MongoDB does not match a missing field with "not true".
    OR: [{ reviewHidden: false }, { reviewHidden: null }, { reviewHidden: { isSet: false } }],
  };
  const [company, staff, rating, latest, completed, customers] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { serviceBookingPolicies: true } }),
    prisma.staffProfile.findMany({
      where: { companyId, employmentStatus: "ACTIVE", isPosActive: true },
      take: 50,
      select: { id: true, jobTitle: true, permissions: true, user: { select: { name: true, image: true } } },
    }),
    prisma.serviceBooking.aggregate({ where: reviewed, _avg: { reviewRating: true }, _count: { _all: true } }),
    prisma.serviceBooking.findMany({
      where: { ...reviewed, reviewComment: { not: null } },
      orderBy: { reviewedAt: "desc" },
      take: 9,
      select: { id: true, customerName: true, reviewRating: true, reviewComment: true, marketplaceListing: { select: { name: true } } },
    }),
    prisma.serviceBooking.count({ where: { companyId, status: "COMPLETED" } }),
    prisma.serviceBooking.findMany({ where: { companyId, status: "COMPLETED" }, distinct: ["customerPhone"], select: { id: true }, take: 5000 }),
  ]);
  if (!company) return null;

  const p = normalizeBookingPolicies(company.serviceBookingPolicies);
  const now = businessNow(p);
  const today = new Date(`${now.date}T00:00:00.000Z`).getUTCDay();
  const closed = (day: number) => p.closedDays.includes(day);
  return {
    hours: DAYS.map((day, i) => ({ day, open: closed(i) ? null : p.openTime, close: closed(i) ? null : p.closeTime })),
    today,
    openNow: !closed(today) && !p.closedDates.includes(now.date) && now.time >= p.openTime && now.time < p.closeTime,
    closedDates: p.closedDates.filter((d) => d >= now.date).slice(0, 6),
    team: staff
      .filter((s: any) => takesBookings(s.permissions) && s.user?.name)
      .map((s: any) => ({
        id: s.id,
        name: s.user.name,
        jobTitle: s.jobTitle,
        image: s.permissions?.publicPhoto || s.user.image || null,
        // Only what was written for the website, never the person's account profile.
        bio: String(s.permissions?.publicBio || "").slice(0, 400),
        serviceIds: Array.isArray(s.permissions?.qualifiedServiceIds) ? s.permissions.qualifiedServiceIds : [],
      })),
    reviews: {
      average: rating._avg.reviewRating ? Math.round(rating._avg.reviewRating * 10) / 10 : null,
      count: rating._count._all,
      latest: latest.map((r: any) => ({ id: r.id, name: publicName(r.customerName), rating: r.reviewRating, comment: r.reviewComment, service: r.marketplaceListing?.name || "" })),
    },
    stats: { completed, customers: customers.length },
    terms: {
      approvalNeeded: p.confirmationMode === "MANUAL",
      allowPayOnSite: p.allowPayOnSite,
      allowCustomerCancel: p.allowCustomerCancel,
      allowCustomerReschedule: p.allowCustomerReschedule,
      changeCutoffHours: p.changeCutoffHours,
      places: p.servicePlaces,
      areas: p.serviceAreas,
      freeAreaFeeOver: p.freeAreaFeeOver,
    },
  };
}
