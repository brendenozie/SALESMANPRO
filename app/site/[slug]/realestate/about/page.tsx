"use client";

import React, { useState } from "react";
import Link from "next/link";
import { EnvelopeIcon, MapPinIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/contexts/EditableContentContext";

const CARD = "rounded-3xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-8";

export default function RealEstateAboutPage() {
  const store: any = useStoreContext()?.storeFormData;
  if (!store) return null;
  const address = store.address || store.addresses?.[0]?.address;
  const values: any[] = Array.isArray(store.CoreValues) ? store.CoreValues : [];

  return (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <section className="mx-auto max-w-5xl px-6 pt-36 pb-16 text-center">
        <EditableElement targetId="realestate.about.hero.title" componentKey="AboutSection" elementKey="title" label="About Title" defaultValue={`About ${store.name}`} type="text">
          {(val) => <h1 className="text-4xl sm:text-6xl font-black tracking-tight">{val || `About ${store.name}`}</h1>}
        </EditableElement>
        <EditableElement targetId="realestate.about.hero.description" componentKey="AboutSection" elementKey="description" label="About Text" defaultValue={store.description || store.tagline || ""} type="textarea">
          {(val) => <p className="mx-auto mt-6 max-w-2xl whitespace-pre-line text-lg text-gray-600 dark:text-gray-300">{val || store.description || store.tagline}</p>}
        </EditableElement>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <Link href="/realestate/listings" className="rounded-full bg-emerald-600 px-8 py-4 font-bold text-white hover:bg-emerald-700">Browse properties</Link>
          <Link href="/realestate/contact" className="rounded-full border border-gray-300 dark:border-gray-700 px-8 py-4 font-bold hover:bg-gray-100 dark:hover:bg-gray-800">Contact us</Link>
        </div>
      </section>

      {values.length > 0 && (
        <section className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-6 pb-16 md:grid-cols-3">
          {values.map((value) => (
            <div key={value.id || value.title} className={CARD}>
              <h2 className="text-xl font-bold">{value.title}</h2>
              <p className="mt-3 text-gray-600 dark:text-gray-300">{value.description}</p>
            </div>
          ))}
        </section>
      )}

      <LoanEstimate currency={store.currency || "KES"} />

      {(address || store.contactPhone || store.contactEmail) && (
        <section className="mx-auto max-w-5xl px-6 pb-24">
          <div className={`${CARD} flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-10`}>
            {address && <span className="inline-flex items-center gap-2"><MapPinIcon className="h-5 w-5 text-emerald-600" />{address}</span>}
            {store.contactPhone && <a href={`tel:${store.contactPhone}`} className="inline-flex items-center gap-2 hover:underline"><PhoneIcon className="h-5 w-5 text-emerald-600" />{store.contactPhone}</a>}
            {store.contactEmail && <a href={`mailto:${store.contactEmail}`} className="inline-flex items-center gap-2 hover:underline"><EnvelopeIcon className="h-5 w-5 text-emerald-600" />{store.contactEmail}</a>}
          </div>
        </section>
      )}
    </main>
  );
}

/** The visitor enters the rate and term. We do not quote a bank's. */
function LoanEstimate({ currency }: { currency: string }) {
  const [form, setForm] = useState({ price: "", deposit: "20", rate: "", years: "20" });
  const [price, deposit, rate, years] = [form.price, form.deposit, form.rate, form.years].map(Number);
  const loan = price * (1 - deposit / 100);
  const monthly = rate / 1200;
  const months = years * 12;
  const payment = price > 0 && rate > 0 && months > 0 && deposit < 100 ? (loan * monthly) / (1 - Math.pow(1 + monthly, -months)) : null;
  const fields: [keyof typeof form, string][] = [["price", `Property price (${currency})`], ["deposit", "Deposit (%)"], ["rate", "Yearly interest rate (%)"], ["years", "Years"]];

  return (
    <section className="mx-auto max-w-5xl px-6 pb-16">
      <div className={CARD}>
        <h2 className="text-2xl font-bold">Estimate a monthly loan payment</h2>
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {fields.map(([key, label]) => (
            <label key={key} className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              {label}
              <input type="number" min={0} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                className="mt-1 block w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2.5 text-base font-normal text-gray-900 dark:text-white" />
            </label>
          ))}
        </div>
        <p role="status" className="mt-6 text-lg">
          {payment ? <>About <strong>{currency} {Math.round(payment).toLocaleString()}</strong> a month. Your lender will give you the exact figure.</> : "Enter a price and the interest rate your lender offers."}
        </p>
      </div>
    </section>
  );
}
