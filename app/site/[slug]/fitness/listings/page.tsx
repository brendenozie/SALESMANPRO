import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findGym, listPrograms } from "@/lib/fitness/publicFitness";
import FitnessCoursesListingView from "./FitnessCoursesListingView";

export const revalidate = 60;
interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const gym = await findGym((await params).slug);
  return gym ? { title: `Training programmes | ${gym.name}`, description: `Follow a training programme from ${gym.name} at your own pace.` } : {};
}

export default async function FitnessCoursesPage({ params }: PageProps) {
  const { slug } = await params;
  const gym = await findGym(slug);
  if (!gym) notFound();
  return <FitnessCoursesListingView slug={slug} programs={await listPrograms(gym.id, gym.currency || "KES")} />;
}
