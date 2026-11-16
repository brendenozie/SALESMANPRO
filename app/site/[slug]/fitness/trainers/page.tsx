import React from "react";
import prisma from "@/server/db/prismadb";
import { resolveCompany } from "@/server/services/fitnessService";
import TrainersDirectoryClient from "./TrainersDirectoryClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function FitnessTrainersDirectoryPage({ params }: PageProps) {
  const { slug } = await params;
  const company = await resolveCompany(slug);

  if (!company) {
    return <div className="p-10 text-center text-gray-500">Gym not found</div>;
  }

  const [trainers, locations] = await Promise.all([
    prisma.educator.findMany({
      where: { companyId: company.id, status: "ACTIVE" },
      include: { user: { select: { id: true, name: true, email: true, image: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.location.findMany({
      where: { companyId: company.id },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <TrainersDirectoryClient
      slug={slug}
      companyName={company.name}
      trainers={JSON.parse(JSON.stringify(trainers))}
      locations={JSON.parse(JSON.stringify(locations))}
    />
  );
}
