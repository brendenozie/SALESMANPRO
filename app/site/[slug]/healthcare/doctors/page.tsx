import React from "react";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getPublicClinic } from "@/lib/healthcare/publicClinic";
import DoctorDirectory from "./DoctorDirectory";

export default async function HealthcareDoctorsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug);
  if (!company) notFound();
  const { doctors } = await getPublicClinic(company.id);
  return (
    <DoctorDirectory
      doctors={doctors.map((d) => ({ id: d.id, name: d.name, subtitle: d.specialty, bio: d.bio, imageUrl: d.profilePicture, department: d.department }))}
    />
  );
}
