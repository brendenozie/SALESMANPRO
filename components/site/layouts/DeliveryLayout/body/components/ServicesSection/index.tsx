'use client';

import React from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import {
  CubeIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  TruckIcon,
  GlobeAmericasIcon,
  ArrowPathRoundedSquareIcon,
  AcademicCapIcon,
  BriefcaseIcon,
  UserGroupIcon,
  BoltIcon,
  LightBulbIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { EditableElement } from "@/contexts/EditableContentContext";

const dynamicHeroIconMap: Record<string, React.ElementType> = {
  Transport: TruckIcon,
  Logistics: GlobeAmericasIcon,
  "Waste Management": ArrowPathRoundedSquareIcon,
  "Executive Coaching": BriefcaseIcon,
  "Professional Speakers Course": AcademicCapIcon,
  "Corporate Package": UserGroupIcon,
  "Leadership Development Program": BoltIcon,
  "Foundational Speakers Course": LightBulbIcon,
  Service: SparklesIcon,
};

const SERVICE_IMAGES = [
  "/pexels-aboodi-29584217.jpg",
  "/pexels-shantumsingh-29057942.jpg",
  "/pexels-messina-12492225.jpg",
];

interface ServiceItem {
  title: string;
  desc: string;
  icon: React.ElementType;
  image?: string;
  tag: string;
  slug: string;
}

export interface ServicesSectionProps {
  storeFormData?: any;
  config?: any;
  sectionId?: string;
}

const slugify = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export default function ServicesGrid({
  storeFormData,
  config,
  sectionId,
}: ServicesSectionProps) {
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";
  const sId = sectionId || "services";
  const { StoreCategory = [] } = storeFormData || {};

  const defaultServices: ServiceItem[] = [
    {
      title: "Freight & Transport",
      desc: "Dedicated fleet dispatch for regional haulage, scheduled commercial runs, and last-mile urban delivery.",
      icon: TruckIcon,
      image: SERVICE_IMAGES[0],
      tag: "Ground Fleet",
      slug: "transport",
    },
    {
      title: "End-to-End Logistics",
      desc: "Integrated warehousing, cross-border freight forwarding, and real-time supply chain visibility.",
      icon: GlobeAmericasIcon,
      image: SERVICE_IMAGES[1],
      tag: "Supply Chain",
      slug: "logistics",
    },
    {
      title: "Eco Waste Logistics",
      desc: "Compliant commercial waste collection, haulage, and sustainable recycling disposal programs.",
      icon: ArrowPathRoundedSquareIcon,
      image: SERVICE_IMAGES[2],
      tag: "Sustainability",
      slug: "waste-management",
    },
  ];

  let baseOfferings: ServiceItem[] = [];
  if (Array.isArray(config?.services) && config.services.length > 0) {
    baseOfferings = config.services.map((svc: any, idx: number) => {
      const fallback = defaultServices[idx % defaultServices.length];
      const title = svc.title ?? fallback.title;
      return {
        title,
        desc: svc.desc ?? svc.description ?? fallback.desc,
        icon: svc.icon ? dynamicHeroIconMap[title] || CubeIcon : fallback.icon,
        image: svc.image || fallback.image,
        tag: svc.tag || fallback.tag,
        slug: slugify(title),
      };
    });
  } else if (StoreCategory.length > 0) {
    baseOfferings = StoreCategory.flatMap((cat: any) =>
      (cat.subcategories || [{ name: cat.displayName, id: cat.id }]).map(
        (sub: any) => ({
          title: sub.name,
          desc: `Specialized ${sub.name} operations engineered for reliability, speed, and full chain-of-custody accountability.`,
          icon: dynamicHeroIconMap[sub.name] || CubeIcon,
          image: cat.image,
          tag: cat.displayName || "Logistics",
          slug: slugify(sub.name),
        })
      )
    ).slice(0, 6);
  } else {
    baseOfferings = defaultServices;
  }

  const badgeText = config?.badge || "Core Capabilities";
  const sectionTitle = config?.title || "Specialist Logistics Solutions";
  const sublineText = config?.subline || "Insured • Tracked • On-Schedule";
  const descriptionText =
    config?.description ||
    storeFormData?.description ||
    "Purpose-built fleet and supply chain infrastructure engineered to eliminate bottlenecks and keep your cargo moving on budget.";

  return (
    <section
      id="services"
      className="relative overflow-hidden bg-white py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Technical Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #0f172a 1px, transparent 1px), linear-gradient(to bottom, #0f172a 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-96 w-96 -translate-x-1/2 rounded-full blur-3xl opacity-10"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* --- HEADER --- */}
        <div className="mb-12 sm:mb-16 lg:mb-20 flex flex-col justify-between gap-6 lg:flex-row lg:items-end lg:gap-12">
          <div className="max-w-2xl space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 rounded-full px-4 py-1.5"
              style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
            >
              <CubeIcon className="h-4 w-4" />
              <EditableElement
                targetId={`delivery.home.${sId}.ServicesSection.badge`}
                componentKey="ServicesSection"
                elementKey="badge"
                label="Badge Text"
                defaultValue={badgeText}
                type="text"
              >
                {(val) => (
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                    {val ?? badgeText}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId={`delivery.home.${sId}.ServicesSection.title`}
              componentKey="ServicesSection"
              elementKey="title"
              label="Section Title"
              defaultValue={sectionTitle}
              type="text"
            >
              {(val) => (
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 leading-[1.08]">
                  {val ? (
                    val
                  ) : (
                    <>
                      Specialist{" "}
                      <span style={{ color: primaryColor }}>
                        Logistics Solutions
                      </span>
                    </>
                  )}
                </h2>
              )}
            </EditableElement>
          </div>

          <div className="max-w-md space-y-2.5">
            <EditableElement
              targetId={`delivery.home.${sId}.ServicesSection.subline`}
              componentKey="ServicesSection"
              elementKey="subline"
              label="Guarantees / Subline"
              defaultValue={sublineText}
              type="text"
            >
              {(val) => (
                <div
                  className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider"
                  style={{ color: primaryColor }}
                >
                  <ShieldCheckIcon className="h-4 w-4 shrink-0" />
                  <span>{val ?? sublineText}</span>
                </div>
              )}
            </EditableElement>

            <EditableElement
              targetId={`delivery.home.${sId}.ServicesSection.description`}
              componentKey="ServicesSection"
              elementKey="description"
              label="Narrative Description"
              defaultValue={descriptionText}
              type="textarea"
            >
              {(val) => (
                <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                  {val ?? descriptionText}
                </p>
              )}
            </EditableElement>
          </div>
        </div>

        {/* --- SERVICE CARDS GRID --- */}
        <div className="grid grid-cols-1 gap-6 sm:gap-8 md:grid-cols-2 lg:grid-cols-3">
          {baseOfferings.map((service, idx) => {
            const Icon = service.icon || CubeIcon;
            const cardImage =
              service.image || SERVICE_IMAGES[idx % SERVICE_IMAGES.length];

            return (
              <motion.article
                key={`${service.slug}-${idx}`}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ delay: idx * 0.1, duration: 0.5 }}
                className="group relative flex flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-slate-300 hover:shadow-xl"
              >
                {/* Media Header */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                  <EditableElement
                    targetId={`delivery.home.${sId}.ServicesSection.services-${idx}.image`}
                    componentKey="ServicesSection"
                    elementKey={`services.${idx}.image`}
                    label={`Service ${idx + 1} Image`}
                    defaultValue={cardImage}
                    type="image"
                  >
                    {(val) => (
                      <Image
                        src={val || cardImage}
                        alt={service.title}
                        fill
                        sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    )}
                  </EditableElement>

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />

                  {/* Category Pill & Index */}
                  <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2">
                    <EditableElement
                      targetId={`delivery.home.${sId}.ServicesSection.services-${idx}.tag`}
                      componentKey="ServicesSection"
                      elementKey={`services.${idx}.tag`}
                      label={`Service ${idx + 1} Tag`}
                      defaultValue={service.tag}
                      type="text"
                    >
                      {(val) => (
                        <span className="rounded-full border border-white/20 bg-slate-950/70 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
                          {val ?? service.tag}
                        </span>
                      )}
                    </EditableElement>

                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white backdrop-blur-md">
                      0{idx + 1}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="relative flex flex-1 flex-col justify-between p-6 sm:p-7">
                  {/* Floating Icon Badge anchored cleanly on the seam */}
                  <div
                    className="absolute -top-6 right-6 flex h-12 w-12 items-center justify-center rounded-2xl border-4 border-white text-white shadow-lg transition-transform duration-300 group-hover:scale-105"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>

                  <div className="space-y-3 pr-10">
                    <EditableElement
                      targetId={`delivery.home.${sId}.ServicesSection.services-${idx}.title`}
                      componentKey="ServicesSection"
                      elementKey={`services.${idx}.title`}
                      label={`Service ${idx + 1} Title`}
                      defaultValue={service.title}
                      type="text"
                    >
                      {(val) => (
                        <h3 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950 leading-snug">
                          {val ?? service.title}
                        </h3>
                      )}
                    </EditableElement>

                    <EditableElement
                      targetId={`delivery.home.${sId}.ServicesSection.services-${idx}.desc`}
                      componentKey="ServicesSection"
                      elementKey={`services.${idx}.desc`}
                      label={`Service ${idx + 1} Description`}
                      defaultValue={service.desc}
                      type="textarea"
                    >
                      {(val) => (
                        <p className="text-sm leading-relaxed text-slate-600 line-clamp-3">
                          {val ?? service.desc}
                        </p>
                      )}
                    </EditableElement>
                  </div>

                  {/* Card Footer Action */}
                  <div className="mt-6 pt-4 border-t border-slate-100">
                    <Link
                      href={`/logistics/products?category=${service.slug}`}
                      className="inline-flex w-full items-center justify-between text-xs font-extrabold uppercase tracking-wider text-slate-900 transition-colors group-hover:text-slate-950"
                    >
                      <span style={{ color: primaryColor }}>
                        Explore &amp; Book Service
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-900 transition-all duration-200 group-hover:bg-slate-950 group-hover:text-white">
                        <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </Link>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* --- ENTERPRISE CUSTOM QUOTE BANNER --- */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mt-14 sm:mt-16 rounded-3xl bg-slate-950 p-6 sm:p-10 lg:px-12 shadow-xl"
        >
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl space-y-2">
              <p
                className="text-xs font-extrabold uppercase tracking-[0.2em]"
                style={{ color: primaryColor }}
              >
                Dedicated Fleet &amp; Contract Logistics
              </p>
              <EditableElement
                targetId={`delivery.home.${sId}.ServicesSection.ctaPrompt`}
                componentKey="ServicesSection"
                elementKey="ctaPrompt"
                label="CTA Prompt"
                defaultValue="Need a tailored route schedule or high-volume freight plan?"
                type="text"
              >
                {(val) => (
                  <h3 className="text-xl sm:text-2xl font-black text-white leading-snug">
                    {val ||
                      "Need a tailored route schedule or high-volume freight plan?"}
                  </h3>
                )}
              </EditableElement>
            </div>

            <EditableElement
              targetId={`delivery.home.${sId}.ServicesSection.ctaButton`}
              componentKey="ServicesSection"
              elementKey="ctaButton"
              label="CTA Button"
              defaultValue="Request Custom Quote"
              type="text"
            >
              {(val) => (
                <Link
                  href="#booking"
                  className="inline-flex h-12 sm:h-13 w-full sm:w-auto shrink-0 items-center justify-center gap-2.5 rounded-full px-7 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99]"
                  style={{ backgroundColor: primaryColor }}
                >
                  <span>{val || "Request Custom Quote"}</span>
                  <ArrowUpRightIcon className="h-4 w-4" />
                </Link>
              )}
            </EditableElement>
          </div>
        </motion.div>
      </div>
    </section>
  );
}