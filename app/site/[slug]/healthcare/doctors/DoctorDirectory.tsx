"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BookLink, ClinicDoctor, clinicField, ClinicPage, DoctorCard, useClinicUrl } from "@/components/site/healthcare/clinic";

export default function DoctorDirectory({ doctors }: { doctors: Array<ClinicDoctor & { department: string | null }> }) {
  const url = useClinicUrl();
  const [specialty, setSpecialty] = useState("");
  const specialties = useMemo(() => [...new Set(doctors.map((d) => d.subtitle || ""))].filter(Boolean).sort(), [doctors]);
  const shown = specialty ? doctors.filter((d) => d.subtitle === specialty) : doctors;
  return (
    <ClinicPage title="Our doctors" intro="Choose who you would like to see." action={<BookLink />}>
      {doctors.length === 0 ? (
        <p>
          The clinic has not listed its doctors yet. You can still book, and the clinic will choose a doctor for you, or{" "}
          <Link className="font-semibold underline" href={url("/healthcare/contact")}>ask a question</Link>.
        </p>
      ) : (
        <>
          {specialties.length > 1 && (
            <label className="mb-8 block max-w-xs text-sm font-semibold">
              Specialty
              <select value={specialty} onChange={(e) => setSpecialty(e.target.value)} className={`mt-1 font-normal ${clinicField}`}>
                <option value="">All specialties</option>
                {specialties.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          )}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{shown.map((d) => <DoctorCard key={d.id} doctor={d} />)}</div>
        </>
      )}
    </ClinicPage>
  );
}
