import React from "react";
import { Metadata } from "next";
import { findCompanyCached } from "@/lib/company-fetcher";
import PlaygroupDashboard from "@/components/admin/PlaygroupDashboard";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  const schoolName = company?.name || "School";

  return {
    title: `Pupil Play Hub | ${schoolName}`,
    description: `Interactive early childhood learning, stories, puzzles, drawing, and sing-alongs for ${schoolName} pupils.`,
  };
}

export default async function StudentPupilPlayHubPage({ params }: PageProps) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");

  return (
    <PlaygroupDashboard
      adminSlug={slug}
      schoolName={company?.name || "School"}
      isStudentPortal={true}
      basePath={`/admin/${slug}/play`}
    />
  );
}

