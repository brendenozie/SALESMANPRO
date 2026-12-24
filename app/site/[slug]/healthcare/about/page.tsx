"use client";

import React from "react";
import { EditableElement } from "@/contexts/EditableContentContext";
import { BookLink, ClinicPage, useClinic } from "@/components/site/healthcare/clinic";
import { ContactDetails } from "@/components/site/layouts/HealthcareLayout/body/components/ContactSection";

export default function HealthcareAboutPage() {
  const { store } = useClinic();
  const values = (store.CoreValues || []).filter((v: any) => v?.title);
  return (
    <ClinicPage title={`About ${store.name || "us"}`} action={<BookLink />}>
      <EditableElement targetId="healthcare.about.main.description" componentKey="AboutSection" elementKey="description" label="About the clinic" type="textarea" defaultValue={store.description || store.tagline || ""}>
        {(val) => (val ? <p className="max-w-3xl whitespace-pre-line text-lg leading-relaxed text-slate-700 dark:text-slate-200">{val}</p> : null)}
      </EditableElement>
      {values.length > 0 && (
        <ul className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {values.map((v: any) => (
            <li key={v.id || v.title}>
              <h2 className="text-lg font-bold">{v.title}</h2>
              {v.description && <p className="mt-1 text-slate-600 dark:text-slate-300">{v.description}</p>}
            </li>
          ))}
        </ul>
      )}
      <h2 className="mb-6 mt-14 text-2xl font-black">Visit us</h2>
      <ContactDetails />
    </ClinicPage>
  );
}
