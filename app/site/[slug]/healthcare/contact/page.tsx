"use client";

import React from "react";
import { BookLink, ClinicPage, EnquiryForm } from "@/components/site/healthcare/clinic";
import { ContactDetails } from "@/components/site/layouts/HealthcareLayout/body/components/ContactSection";

export default function HealthcareContactPage() {
  return (
    <ClinicPage title="Contact us" intro="Send a message, call or visit. To see a doctor, book a time." action={<BookLink />}>
      <div className="space-y-14">
        <ContactDetails />
        <div className="max-w-2xl">
          <h2 className="mb-5 text-2xl font-black">Send a message</h2>
          <EnquiryForm />
        </div>
      </div>
    </ClinicPage>
  );
}
