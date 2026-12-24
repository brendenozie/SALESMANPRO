import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { extractListingId } from "@/lib/ghuba-slug";
import { findGym, OPEN_PROGRAM, presentProgram, PROGRAM_DETAIL } from "@/lib/fitness/publicFitness";
import FitnessWellnessView from "../../listings/[id]/FitnessWellnessView";

export const revalidate = 60;
interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

async function load(params: PageProps["params"]) {
  const { slug, id } = await params;
  const company = await findGym(slug);
  const realId = extractListingId(id);
  if (!company || !/^[0-9a-f]{24}$/i.test(realId)) notFound();
  // Public columns only: the lessons, and anything about the trainers' accounts, never reach this page.
  const program = await prisma.course.findFirst({ where: { id: realId, companyId: company.id, ...OPEN_PROGRAM }, select: PROGRAM_DETAIL });
  if (!program) {
    // Things the gym sells have their own page.
    const listing = await prisma.marketplaceListings.findFirst({ where: { id: realId, companyId: company.id }, select: { id: true } });
    if (listing) redirect(`../programs/${listing.id}`);
    notFound();
  }
  return { slug, company, program: presentProgram(program, company.currency || "KES") };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { company, program } = await load(params);
  return { title: `${program.title} | ${company.name}`, description: program.description?.slice(0, 160) || undefined, ...(program.image ? { openGraph: { title: program.title, images: [program.image] } } : {}) };
}

export default async function ProgrammePage({ params }: PageProps) {
  const { slug, company, program } = await load(params);
  return <FitnessWellnessView slug={slug} companyId={company.id} program={program} />;
}
