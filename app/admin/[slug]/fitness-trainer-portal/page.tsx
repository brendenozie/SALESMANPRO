import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import TrainerPortalClient from "./TrainerPortalClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function FitnessTrainerPortalPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-zinc-400">Company not found</div>;
  }

  const userId = (session?.user as any)?.id;
  const educator = userId
    ? await prisma.educator.findFirst({
        where: { companyId: company.id, userId },
        include: { user: { select: { name: true, email: true } } },
      })
    : null;

  const [bookings, trainingPlans, members, allTrainers] = await Promise.all([
    prisma.booking.findMany({
      where: {
        companyId: company.id,
        ...(educator ? { educatorId: educator.id } : {}),
      },
      include: {
        consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
        client: { select: { id: true, user: { select: { name: true, email: true } } } },
        educator: { select: { id: true, user: { select: { name: true } } } },
        location: { select: { id: true, name: true } },
      },
      orderBy: { startTime: "asc" },
      take: 100,
    }),
    prisma.fitnessTrainingPlan.findMany({
      where: {
        companyId: company.id,
        ...(educator ? { trainerId: educator.id } : {}),
      },
      include: {
        consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.consumer.findMany({
      where: { companyId: company.id },
      select: { id: true, user: { select: { name: true, email: true } } },
    }),
    prisma.educator.findMany({
      where: { companyId: company.id },
      include: { user: { select: { name: true } } },
    }),
  ]);

  return (
    <TrainerPortalClient
      companyId={company.id}
      educator={JSON.parse(JSON.stringify(educator))}
      allTrainers={JSON.parse(JSON.stringify(allTrainers))}
      initialBookings={JSON.parse(JSON.stringify(bookings))}
      initialPlans={JSON.parse(JSON.stringify(trainingPlans))}
      members={JSON.parse(JSON.stringify(members))}
    />
  );
}
