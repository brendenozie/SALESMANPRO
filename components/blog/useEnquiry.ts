"use client";

import { useState } from "react";

export interface EnquiryForm {
  name: string;
  email: string;
  phone: string;
  message: string;
  /** What the enquiry is about: a topic or an article title. */
  about?: string;
}

/** Sends a website enquiry to the store's Enquiries inbox and reports what the server said. */
export function useEnquiry(companyId?: string) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const send = async (form: EnquiryForm): Promise<boolean> => {
    setStatus("sending");
    setError("");
    try {
      if (!companyId) throw new Error("The page is still loading. Please try again in a moment.");
      const res = await fetch("/api/admin/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          clientName: form.name.trim(),
          clientEmail: form.email.trim(),
          clientPhone: form.phone.trim() || undefined,
          message: form.message.trim(),
          propertyName: form.about || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || data.error || "Your message was not sent. Please try again.");
      setStatus("sent");
      return true;
    } catch (err: any) {
      setError(err?.message || "Your message was not sent. Please try again.");
      setStatus("error");
      return false;
    }
  };

  return { status, error, send, reset: () => setStatus("idle") };
}
