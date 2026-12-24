/**
 * lib/healthcare/publicClinic.ts
 *
 * What a clinic shows the public: active services, doctors who are taking patients and booking terms.
 * Read live, so a service switched off in the dashboard leaves the website at once.
 */
import prisma from "@/server/db/prismadb";
import { businessNow } from "@/lib/services/bookingPolicies";
import { clinicPolicies, DEFAULT_SERVICE } from "@/lib/healthcare/appointments";

export async function getPublicClinic(companyId: string) {
  const [company, services, doctors] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { currency: true, contactPhone: true, serviceBookingPolicies: true } }),
    prisma.service.findMany({
      take: 200,
      where: { companyId, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, description: true, price: true, duration: true },
    }),
    // No login code, phone, address or email: this reaches the browser.
    prisma.doctor.findMany({
      take: 200,
      where: { companyId, status: "ACTIVE", User: { isNot: null } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, specialty: true, bio: true, profilePicture: true,
        User: { select: { name: true, profilePicture: true } },
        StaffProfile: { select: { department: true } },
      },
    }),
  ]);
  const policies = clinicPolicies(company?.serviceBookingPolicies);
  return {
    currency: company?.currency || "KES",
    phone: company?.contactPhone || null,
    today: businessNow(policies).date,
    services,
    /** Offered when the clinic has not listed any service yet. */
    fallbackService: services.length === 0 ? DEFAULT_SERVICE : null,
    doctors: doctors.map((d) => ({
      id: d.id,
      name: d.User?.name || "Doctor",
      specialty: d.specialty || "General Practice",
      department: d.StaffProfile[0]?.department || null,
      bio: d.bio || null,
      profilePicture: d.profilePicture || d.User?.profilePicture || null,
    })),
    terms: {
      confirmedAtOnce: policies.confirmationMode === "AUTO",
      changeCutoffHours: policies.changeCutoffHours,
      allowCancel: policies.allowCustomerCancel,
      allowReschedule: policies.allowCustomerReschedule,
    },
  };
}
