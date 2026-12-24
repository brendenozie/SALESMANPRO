import React from "react";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getPublicClinic } from "@/lib/healthcare/publicClinic";
import { BookLink, ClinicPage, ServiceCard } from "@/components/site/healthcare/clinic";

export default async function HealthcareServicesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await findCompanyCached(slug);
  if (!company) notFound();
  const { services } = await getPublicClinic(company.id);
  return (
    <ClinicPage title="Our services" intro="What each visit costs and how long it takes." action={<BookLink />}>
      {services.length === 0 ? (
        <p>The clinic has not listed its services yet. You can book a general consultation, or contact the clinic to ask.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{services.map((s) => <ServiceCard key={s.id} service={s} />)}</div>
      )}
    </ClinicPage>
  );
}
