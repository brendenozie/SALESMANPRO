"use client";

import React from "react";
import Link from "next/link";
import {
  ArchiveBoxArrowDownIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import Image from "next/image";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import { EditableElement } from "@/contexts/EditableContentContext";

interface ShowcaseItem {
  title: string;
  category: string;
  metric: string;
  summary: string;
  image: string;
  href: string;
  gridClass: string;
}

const PROJECTS: ShowcaseItem[] = [
  {
    title: "Regional & Cross-Border Freight Corridor",
    category: "Global Logistics",
    metric: "99.4% On-Time SLA",
    summary:
      "Multi-hub linehaul orchestration and customs-cleared cargo movement across East African trade routes.",
    image:
      "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1200&q=80",
    href: "/logistics/products?category=logistics",
    gridClass: "md:col-span-2 lg:col-span-7",
  },
  {
    title: "Automated Dispatch & Fleet Hub",
    category: "Transport Infrastructure",
    metric: "24/7 GPS Telemetry",
    summary:
      "Real-time route optimization, dock scheduling, and rapid last-mile dispatch for commercial fleets.",
    image:
      "https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=1000&q=80",
    href: "/logistics/products?category=transport",
    gridClass: "md:col-span-2 lg:col-span-5",
  },
  {
    title: "Sustainable Commercial Waste & Recovery",
    category: "Eco Logistics",
    metric: "Zero-Landfill Diversion",
    summary:
      "Scheduled industrial waste collection, compliant transport manifests, and circular material recovery.",
    image:
      "https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=1400&q=80",
    href: "/logistics/products?category=waste-management",
    gridClass: "md:col-span-2 lg:col-span-12",
  },
];

export interface WorkShowcaseProps {
  storeFormData?: {
    name?: string;
    slug?: string;
    themeSettings?: {
      primaryColor?: string;
    };
  };
  config?: {
    badge?: string;
    title?: string;
    description?: string;
    ctaText?: string;
    ctaHref?: string;
  };
}

export function WorkShowcase({ storeFormData, config }: WorkShowcaseProps) {
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";
  const slug = storeFormData?.slug || "";

  const badgeText = config?.badge || "Operations Portfolio";
  const titleText = config?.title || "Proven Field Deployments";
  const descriptionText =
    config?.description ||
    "Engineered supply chain, fleet, and sustainable haulage deployments built for high-volume commercial reliability.";
  const ctaText = config?.ctaText || "Explore All Case Studies";
  const ctaHref =
    config?.ctaHref || (slug ? `/site/${slug}/logistics/products` : "/logistics/products");

  const resolveHref = (path: string) =>
    slug && path.startsWith("/") ? `/site/${slug}${path}` : path;

  return (
    <section
      id="solutions"
      className="relative overflow-hidden bg-slate-950 py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Technical Grid & Ambient Brand Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-0 h-96 w-96 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 left-0 h-96 w-96 rounded-full bg-blue-600/10 blur-3xl"
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* --- HEADER --- */}
        <div className="mb-12 sm:mb-16 flex flex-col justify-between gap-6 lg:flex-row lg:items-end lg:gap-12">
          <div className="max-w-2xl space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 backdrop-blur-md"
            >
              <ArchiveBoxArrowDownIcon
                className="h-4 w-4"
                style={{ color: primaryColor }}
              />
              <EditableElement
                targetId="delivery.home.work.badge"
                componentKey="WorkShowcase"
                elementKey="badge"
                label="Badge Text"
                defaultValue={badgeText}
                type="text"
              >
                {(val) => (
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-slate-200">
                    {val || badgeText}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="delivery.home.work.title"
              componentKey="WorkShowcase"
              elementKey="title"
              label="Section Title"
              defaultValue={titleText}
              type="text"
            >
              {(val) => (
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.08]">
                  {val ? (
                    val
                  ) : (
                    <>
                      Proven{" "}
                      <span style={{ color: primaryColor }}>
                        Field Deployments
                      </span>
                    </>
                  )}
                </h2>
              )}
            </EditableElement>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="max-w-md"
          >
            <EditableElement
              targetId="delivery.home.work.description"
              componentKey="WorkShowcase"
              elementKey="description"
              label="Narrative Description"
              defaultValue={descriptionText}
              type="textarea"
            >
              {(val) => (
                <p className="text-sm sm:text-base leading-relaxed text-slate-400">
                  {val || descriptionText}
                </p>
              )}
            </EditableElement>
          </motion.div>
        </div>

        {/* --- ASYMMETRIC SHOWCASE GRID --- */}
        <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2 lg:grid-cols-12">
          {PROJECTS.map((project, idx) => {
            const isWideBanner = idx === 2;

            return (
              <motion.article
                key={project.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ delay: idx * 0.1, duration: 0.55 }}
                className={`group relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900 shadow-xl transition-all duration-300 hover:border-white/25 ${
                  isWideBanner
                    ? "min-h-[300px] sm:min-h-[340px]"
                    : "min-h-[340px] sm:min-h-[380px] lg:min-h-[420px]"
                } ${project.gridClass}`}
              >
                {/* Background Image */}
                <EditableElement
                  targetId={`delivery.home.work.items.${idx}.image`}
                  componentKey="WorkShowcase"
                  elementKey={`items.${idx}.image`}
                  label={`Project ${idx + 1} Image`}
                  defaultValue={project.image}
                  type="image"
                >
                  {(val) => {
                    const media = resolveProductMedia({
                      imageUrl: val || project.image,
                    });
                    const displayImage =
                      val ||
                      media.thumbnailUrl ||
                      media.originalUrl ||
                      project.image;
                    return (
                      <Image
                        src={displayImage}
                        alt={project.title}
                        fill
                        placeholder={media.blurDataUrl ? "blur" : "empty"}
                        blurDataURL={media.blurDataUrl || undefined}
                        sizes={
                          isWideBanner
                            ? "(max-width: 1024px) 100vw, 1200px"
                            : "(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 60vw"
                        }
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    );
                  }}
                </EditableElement>

                {/* Readability Gradient Overlay */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/15 transition-opacity duration-300 group-hover:via-slate-950/65" />

                {/* Top Metadata Bar */}
                <div className="relative z-10 flex items-center justify-between gap-3 p-5 sm:p-7">
                  <EditableElement
                    targetId={`delivery.home.work.items.${idx}.category`}
                    componentKey="WorkShowcase"
                    elementKey={`items.${idx}.category`}
                    label={`Project ${idx + 1} Category`}
                    defaultValue={project.category}
                    type="text"
                  >
                    {(val) => (
                      <span
                        className="inline-flex items-center rounded-full border border-white/15 bg-slate-950/75 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur-md"
                        style={{ color: primaryColor }}
                      >
                        {val || project.category}
                      </span>
                    )}
                  </EditableElement>

                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                    <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{project.metric}</span>
                  </span>
                </div>

                {/* Bottom Content & Action */}
                <div className="relative z-10 mt-auto flex h-[calc(100%-76px)] flex-col justify-end p-5 pt-0 sm:p-7 sm:pt-0">
                  <div
                    className={`flex flex-col gap-4 ${
                      isWideBanner
                        ? "lg:flex-row lg:items-end lg:justify-between"
                        : ""
                    }`}
                  >
                    <div className="max-w-2xl space-y-2">
                      <EditableElement
                        targetId={`delivery.home.work.items.${idx}.title`}
                        componentKey="WorkShowcase"
                        elementKey={`items.${idx}.title`}
                        label={`Project ${idx + 1} Title`}
                        defaultValue={project.title}
                        type="text"
                      >
                        {(val) => (
                          <h3 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white leading-snug">
                            {val || project.title}
                          </h3>
                        )}
                      </EditableElement>

                      <p className="text-xs sm:text-sm leading-relaxed text-slate-300 line-clamp-2">
                        {project.summary}
                      </p>
                    </div>

                    <Link
                      href={resolveHref(project.href)}
                      aria-label={`View ${project.title}`}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full border border-white/20 bg-white/10 px-4 text-xs font-extrabold uppercase tracking-wider text-white backdrop-blur-md transition-all duration-200 hover:border-transparent hover:text-slate-950 lg:self-end"
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = primaryColor;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor =
                          "rgba(255, 255, 255, 0.1)";
                      }}
                    >
                      <span>Case Study</span>
                      <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* --- FOOTER CTA --- */}
        <div className="mt-12 sm:mt-14 flex justify-center">
          <EditableElement
            targetId="delivery.home.work.ctaText"
            componentKey="WorkShowcase"
            elementKey="ctaText"
            label="CTA Button Text"
            defaultValue={ctaText}
            type="text"
          >
            {(val) => (
              <Link
                href={ctaHref}
                className="group inline-flex h-12 sm:h-13 items-center justify-center gap-2.5 rounded-full bg-white px-7 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-lg transition-all hover:scale-[1.02] hover:text-white active:scale-[0.99]"
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = primaryColor;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = "#ffffff";
                }}
              >
                <span>{val || ctaText}</span>
                <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            )}
          </EditableElement>
        </div>
      </div>
    </section>
  );
}