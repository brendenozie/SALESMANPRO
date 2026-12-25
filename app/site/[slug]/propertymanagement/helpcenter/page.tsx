"use client";

import React from "react";
import Link from "next/link";
import Section from "@/components/site/Section/Section";

const TOPICS = [
  { title: "Find a home", text: "Search what is available to rent or buy.", href: "/propertymanagement/listings" },
  { title: "Pay rent and see your lease", text: "Your invoices, receipts, lease and deposit.", href: "/propertymanagement/profile?tab=tenancies" },
  { title: "Report a repair", text: "Tell us what is broken and follow the work.", href: "/propertymanagement/profile?tab=maintenance" },
  { title: "Your viewings and applications", text: "Change a viewing, answer questions and send documents.", href: "/propertymanagement/profile?tab=offers" },
  { title: "Owners", text: "Ask us to manage your property.", href: "/#management-quote" },
  { title: "Contact us", text: "Ask us anything else.", href: "/propertymanagement/contact" },
];

export default function HelpCenter() {
  return (
    <Section title="Help Center" background="none">
      <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-6">
        {TOPICS.map((topic) => (
          <Link key={topic.title} href={topic.href} className="block p-6 bg-white dark:bg-gray-800 rounded-xl shadow hover:shadow-lg transition">
            <h3 className="text-lg font-semibold text-emerald-700 dark:text-emerald-400">{topic.title}</h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{topic.text}</p>
          </Link>
        ))}
      </div>
    </Section>
  );
}
