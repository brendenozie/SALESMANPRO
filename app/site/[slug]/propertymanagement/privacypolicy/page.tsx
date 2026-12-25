"use client";

import React from "react";
import Link from "next/link";
import Section from "@/components/site/Section/Section";
import { useStoreContext } from "@/contexts/StoreContext";

/** What the business wrote under Policies. */
export default function PrivacyPolicyPage() {
  const policies: any[] = (useStoreContext()?.storeFormData as any)?.policies || [];
  const mine = policies.filter((p) => /privacy|data/i.test(`${p?.type || ""} ${p?.title || ""}`) && p?.content);
  return (
    <Section title="Privacy Policy" background="none">
      <div className="max-w-3xl mx-auto space-y-6 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
        {mine.map((p, i) => (
          <div key={p.id || i}>
            {p.title && <h3 className="mb-2 font-semibold text-lg text-gray-900 dark:text-white">{p.title}</h3>}
            <p className="whitespace-pre-line">{p.content}</p>
          </div>
        ))}
        {!mine.length && <p>To ask how we use your personal information, or for a copy of our privacy policy: <Link href="/propertymanagement/contact" className="font-semibold text-emerald-700 dark:text-emerald-400 underline">Contact us</Link>.</p>}
      </div>
    </Section>
  );
}
