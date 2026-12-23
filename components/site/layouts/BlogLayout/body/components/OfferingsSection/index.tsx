"use client";

import React from "react";
import { EditableElement, useEditableContent } from "@/contexts/EditableContentContext";
import { useBlogHref } from "@/components/blog/useBlogHref";
import { sectionText } from "../sectionText";

interface OfferingsSectionProps {
  marketplaceListings?: any[];
  services?: any[];
  currency?: string;
  title?: string;
  subtitle?: string;
}

function firstImage(images: any): string | null {
  const first = Array.isArray(images) ? images[0] : null;
  return typeof first === "string" ? first : first?.url || first?.cdnUrl || null;
}

/** What the business sells or does, from its own listings and services. Hidden when it has none. */
export default function OfferingsSection({
  marketplaceListings = [],
  services = [],
  currency = "KES",
  title,
  subtitle,
}: OfferingsSectionProps) {
  const href = useBlogHref();
  const { isEditorMode } = useEditableContent();
  const heading = sectionText(title, "What we offer");
  const intro = sectionText(subtitle, "The work behind the writing. See how we can help you.");

  const listings = marketplaceListings
    .filter((l) => l?.isAvailable !== false && l?.name)
    .map((l) => ({
      id: l.id,
      name: l.name,
      description: l.description || "",
      image: firstImage(l.images),
      price: Number(l.finalPrice || l.sellingPrice || 0),
      link: `/blog/products/${l.id}`,
    }));
  const named = new Set(listings.map((l) => l.name.toLowerCase()));
  const extra = services
    .filter((s) => s?.name && !named.has(s.name.toLowerCase()))
    .map((s) => ({ id: s.id, name: s.name, description: s.description || "", image: null, price: 0, link: "/blog/contact" }));
  const items = [...listings, ...extra].slice(0, 6);

  if (items.length === 0 && !isEditorMode) return null;

  return (
    <section className="w-full bg-white dark:bg-slate-950 py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-900 font-sans">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12 pb-6 border-b border-slate-200 dark:border-slate-900">
          <div className="max-w-xl">
            <EditableElement targetId="home.offerings.title" componentKey="OfferingsSection" elementKey="title" label="Section Title" defaultValue={heading}>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">{heading}</h2>
            </EditableElement>
            <EditableElement targetId="home.offerings.subtitle" componentKey="OfferingsSection" elementKey="subtitle" label="Section Subtitle" type="textarea" defaultValue={intro}>
              <p className="text-sm text-slate-600 dark:text-slate-400">{intro}</p>
            </EditableElement>
          </div>
          <a href={href("/blog/contact")} className="text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
            <EditableElement targetId="home.offerings.ctaText" componentKey="OfferingsSection" elementKey="ctaText" label="Link Text" defaultValue="Ask us a question" inline>
              <span>Ask us a question</span>
            </EditableElement>
          </a>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">Add products or services and they appear here.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((item) => (
              <a
                key={item.id}
                href={href(item.link)}
                className="flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 overflow-hidden hover:border-slate-300 dark:hover:border-slate-700"
              >
                {item.image && <img src={item.image} alt={item.name} loading="lazy" className="w-full aspect-[16/10] object-cover" />}
                <div className="p-5 flex flex-col flex-1">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">{item.name}</h3>
                  {item.description && (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-3">{item.description.replace(/<[^>]+>/g, " ")}</p>
                  )}
                  <p className="mt-auto pt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {item.price > 0 ? `${currency} ${item.price.toLocaleString("en-US")}` : "Learn more"}
                  </p>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
