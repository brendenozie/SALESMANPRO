import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findGym, listBranches, listTrainers } from "@/lib/fitness/publicFitness";
import TrainersDirectoryClient from "./TrainersDirectoryClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}
export const revalidate = 60;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const gym = await findGym((await params).slug);
  return gym ? { title: `Trainers | ${gym.name}`, description: `Meet the trainers at ${gym.name} and ask for a personal session.` } : {};
}

export default async function FitnessTrainersDirectoryPage({ params }: PageProps) {
  const { slug } = await params;
  const gym = await findGym(slug);
  if (!gym) notFound();
  const [trainers, branches] = await Promise.all([listTrainers(gym.id), listBranches(gym.id)]);
  return <TrainersDirectoryClient slug={slug} trainers={trainers} branches={branches.map(({ id, name }) => ({ id, name }))} />;
}
