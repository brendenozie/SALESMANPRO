import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import WorkoutsClient from "./WorkoutsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function FitnessWorkoutsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-zinc-400">Company not found</div>;
  }

  const [exercises, plans, members, trainers] = await Promise.all([
    prisma.fitnessExercise.findMany({
      where: { companyId: company.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.fitnessTrainingPlan.findMany({
      where: { companyId: company.id },
      include: {
        consumer: { select: { id: true, user: { select: { name: true, email: true } } } },
        trainer: { select: { id: true, user: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.consumer.findMany({
      where: { companyId: company.id },
      select: { id: true, user: { select: { name: true, email: true } } },
    }),
    prisma.educator.findMany({
      where: { companyId: company.id },
      select: { id: true, user: { select: { name: true } } },
    }),
  ]);

  return (
    <WorkoutsClient
      companyId={company.id}
      initialExercises={JSON.parse(JSON.stringify(exercises))}
      initialPlans={JSON.parse(JSON.stringify(plans))}
      members={JSON.parse(JSON.stringify(members))}
      trainers={JSON.parse(JSON.stringify(trainers))}
    />
  );
}
