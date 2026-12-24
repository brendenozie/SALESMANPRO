import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { resolveAuthorizationContext } from "@/lib/rbac";
import { bookingScope, memberScope, planScope, seesOwnOnly } from "@/lib/fitness/access";
import { memberWhere } from "@/lib/fitness/members";
import { addDays, FITNESS_BOOKING } from "@/lib/fitness/rules";
import { listClassSchedules } from "@/server/services/fitnessService";
import TrainerPortalClient from "./TrainerPortalClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/** A trainer's own work. The owner and managers, who lead nothing themselves, see everyone's. */
export default async function FitnessTrainerPortalPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-zinc-400">Company not found</div>;
  }
  await requireAdminPage(company, "fitness-trainer-portal");

  const userId = (session?.user as any)?.id;
  const [auth, educator] = await Promise.all([
    resolveAuthorizationContext(session?.user as any, company.id),
    userId ? prisma.educator.findFirst({ where: { companyId: company.id, userId }, select: { id: true, user: { select: { name: true } } } }) : null,
  ]);
  const mine = educator ? { educatorId: educator.id } : {};
  const from = addDays(new Date(), -14);

  const [classes, bookings, trainingPlans, members] = await Promise.all([
    listClassSchedules(company.id, { from, scope: seesOwnOnly(auth) ? { educator: { is: { userId } } } : mine }),
    prisma.booking.findMany({
      where: { companyId: company.id, ...FITNESS_BOOKING, classScheduleId: null as any, startTime: { gte: from }, status: { not: "CANCELLED" }, ...bookingScope(auth), ...mine },
      select: { id: true, title: true, startTime: true, endTime: true, status: true, notes: true, holdExpiresAt: true, consumer: { select: { id: true, user: { select: { name: true } } } }, client: { select: { id: true, user: { select: { name: true } } } }, educator: { select: { user: { select: { name: true } } } }, location: { select: { name: true } } },
      orderBy: { startTime: "asc" },
      take: 200,
    }).catch(() => []),
    prisma.fitnessTrainingPlan.findMany({
      where: { companyId: company.id, ...planScope(auth), ...(educator ? { trainerId: educator.id } : {}) },
      include: { consumer: { select: { id: true, user: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.consumer.findMany({ where: { AND: [memberWhere(company.id), memberScope(auth, company.id)] }, select: { id: true, user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 300 }),
  ]);

  return (
    <TrainerPortalClient
      companyId={company.id}
      educator={educator}
      initialClasses={JSON.parse(JSON.stringify(classes))}
      initialBookings={JSON.parse(JSON.stringify(bookings))}
      initialPlans={JSON.parse(JSON.stringify(trainingPlans))}
      members={JSON.parse(JSON.stringify(members))}
    />
  );
}
