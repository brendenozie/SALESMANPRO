'use client';

import React from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import {
  ShieldCheckIcon,
  TruckIcon,
  ArrowUpRightIcon,
  CheckBadgeIcon,
} from "@heroicons/react/24/outline";
import { EditableElement } from "@/contexts/EditableContentContext";
import { useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";

interface StoreFormData {
  name?: string;
  founderImage?: string;
  founderName?: string;
  founderRole?: string;
  founderQuote?: string;
  themeSettings?: {
    primaryColor?: string;
  };
}

interface SocialLinkProps {
  href?: string;
  label: string;
  primaryColor: string;
  children: React.ReactNode;
}

const SocialBadge = ({ href, label, primaryColor, children }: SocialLinkProps) => !href ? null : (
  <a
    href={href}
    aria-label={label}
    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/60 text-white backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-transparent"
    onMouseEnter={(e) => {
      e.currentTarget.style.backgroundColor = primaryColor;
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.backgroundColor = "rgba(2, 6, 23, 0.6)";
    }}
  >
    {children}
  </a>
);

export default function TeamSection({ storeFormData }: { storeFormData: StoreFormData }) {
  const media = resolveProductMedia({ imageUrl: storeFormData?.founderImage });
  const {
    name = "",
    founderImage,
    founderName: ownFounder,
    founderRole = "Founder",
    founderQuote = "Tell your customers why you started this business and what they can count on.",
    themeSettings,
  } = storeFormData || {};

  const primaryColor = themeSettings?.primaryColor || "#f7941d";
  const { isEditor, hasOwn, storeUrl } = useThemeContent();
  const founderName = ownFounder || "Your Name";
  const socials = ((storeFormData as any)?.socialLinks || []) as Array<{ channel?: any; url?: string }>;
  const social = (name: RegExp) => socials.find((s) => name.test(String(s.channel?.name || s.channel || "")))?.url;

  // Split name cleanly for high-contrast typography without brittle stroke effects
  const nameParts = founderName?.trim().split(/\s+/) || [];
  const firstName = nameParts[0] || founderName;
  const lastName = nameParts.slice(1).join(" ");

  // Nobody is introduced until the business says who leads it.
  if (!isEditor && !ownFounder && !hasOwn("home.team.founderName")) return null;

  return (
    <section
      id="leadership"
      className="relative overflow-hidden bg-slate-50/70 dark:bg-slate-800/60 py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Architectural Backdrop */}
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
        className="pointer-events-none absolute -top-28 -right-24 -z-10 h-96 w-96 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-24 -z-10 h-96 w-96 rounded-full bg-slate-900/5 blur-3xl"
      />

      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-12 sm:gap-16 lg:grid-cols-12 lg:gap-14">

          {/* --- LEFT COLUMN: EXECUTIVE PORTRAIT CARD --- */}
          <div className="lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6 }}
              className="relative mx-auto max-w-md lg:max-w-none"
            >
              {/* Subtle Offset Border */}
              <div
                aria-hidden="true"
                className="absolute -inset-2 sm:-inset-3 -z-10 translate-x-2 translate-y-2 sm:translate-x-3 sm:translate-y-3 rounded-3xl border-2"
                style={{ borderColor: `${primaryColor}33` }}
              />

              <div className="group relative aspect-[4/5] overflow-hidden rounded-2xl sm:rounded-3xl border-4 border-white dark:border-slate-800 bg-slate-200 dark:bg-slate-700 shadow-2xl">
                <EditableElement
                  targetId="home.team.founderImage"
                  field="imageUrl"
                  label="Founder Image"
                  type="image"
                  defaultContent={founderImage || "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?q=80&w=800"}
                  className="block h-full w-full"
                >
                  <Image
                    src={media.thumbnailUrl || media.originalUrl || founderImage || "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?q=80&w=800"}
                    alt={`${founderName} - ${founderRole} at ${name}`}
                    fill
                    sizes="(max-width: 768px) 92vw, (max-width: 1024px) 60vw, 38vw"
                    placeholder={media.blurDataUrl ? "blur" : "empty"}
                    blurDataURL={media.blurDataUrl || undefined}
                    className="object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                </EditableElement>

                {/* Bottom Readability Gradient */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />

                {/* Top-Left Executive Credential Pill */}
                <div className="pointer-events-none absolute top-4 left-4 sm:top-5 sm:left-5 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3.5 py-1.5 backdrop-blur-md">
                  <CheckBadgeIcon className="h-4 w-4" style={{ color: primaryColor }} />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                    Executive Leadership
                  </span>
                </div>

                {/* Bottom Overlay: Compact Identity & Social Links */}
                <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-lg sm:text-xl font-black text-white leading-tight">
                      {founderName}
                    </p>
                    <p
                      className="mt-0.5 text-xs font-bold uppercase tracking-wider"
                      style={{ color: primaryColor }}
                    >
                      {founderRole} • {name}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <SocialBadge label="LinkedIn Profile" href={social(/linkedin/i)} primaryColor={primaryColor}>
                      <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
                      </svg>
                    </SocialBadge>
                    <SocialBadge label="X / Twitter Profile" href={social(/twitter|^x$/i)} primaryColor={primaryColor}>
                      <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                    </SocialBadge>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* --- RIGHT COLUMN: LEADERSHIP VISION & OPERATIONAL STANDARDS --- */}
          <div className="space-y-7 sm:space-y-8 lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="space-y-4"
            >
              {/* Eyebrow Pill */}
              <div
                className="inline-flex items-center gap-2 rounded-full px-4 py-1.5"
                style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                  <EditableElement
                    targetId="home.team.tag"
                    field="tag"
                    label="Team Tag"
                    type="text"
                    defaultContent="Leadership & Governance"
                  >
                    Leadership &amp; Governance
                  </EditableElement>
                </span>
              </div>

              {/* Proportional Fluid Heading */}
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                <EditableElement
                  targetId="home.team.founderName"
                  field="founderName"
                  label="Founder Name"
                  type="text"
                  defaultContent={founderName}
                >
                  {firstName}{" "}
                  {lastName && (
                    <span style={{ color: primaryColor }}>{lastName}</span>
                  )}
                </EditableElement>
              </h2>

              <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                <EditableElement
                  targetId="home.team.founderRole"
                  field="founderRole"
                  label="Founder Role"
                  type="text"
                  defaultContent={founderRole}
                >
                  {founderRole}
                </EditableElement>
              </p>
            </motion.div>

            {/* Executive Statement Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="relative rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm"
            >
              <svg
                aria-hidden="true"
                className="mb-3 h-7 w-7 opacity-40"
                style={{ color: primaryColor }}
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
              </svg>

              <blockquote className="text-base sm:text-lg lg:text-xl font-medium leading-relaxed text-slate-800 dark:text-white">
                <EditableElement
                  targetId="home.team.founderQuote"
                  field="founderQuote"
                  label="Founder Quote"
                  type="text"
                  defaultContent={founderQuote}
                >
                  &ldquo;{founderQuote}&rdquo;
                </EditableElement>
              </blockquote>
            </motion.div>

            {/* Operational Pillars */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 transition-shadow hover:shadow-md">
                <div
                  className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${primaryColor}18`, color: primaryColor }}
                >
                  <ShieldCheckIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-950 dark:text-white">
                    <EditableElement
                      targetId="home.team.pillar1.title"
                      field="title"
                      label="Pillar #1 Title"
                      type="text"
                      defaultContent="Operational Discipline"
                    >
                      Operational Discipline
                    </EditableElement>
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    <EditableElement
                      targetId="home.team.pillar1.description"
                      field="description"
                      label="Pillar #1 Description"
                      type="text"
                      defaultContent="Every shipment has a record of who handled it and when."
                    >
                      Every shipment has a record of who handled it and when.
                    </EditableElement>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 transition-shadow hover:shadow-md">
                <div
                  className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${primaryColor}18`, color: primaryColor }}
                >
                  <TruckIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-950 dark:text-white">
                    <EditableElement
                      targetId="home.team.pillar2.title"
                      field="title"
                      label="Pillar #2 Title"
                      type="text"
                      defaultContent="The Right Vehicle"
                    >
                      The Right Vehicle
                    </EditableElement>
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    <EditableElement
                      targetId="home.team.pillar2.description"
                      field="description"
                      label="Pillar #2 Description"
                      type="text"
                      defaultContent="Drivers and vehicles are chosen to suit what you are sending."
                    >
                      Drivers and vehicles are chosen to suit what you are sending.
                    </EditableElement>
                  </p>
                </div>
              </div>
            </motion.div>

            {/* CTA Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 pt-2">
              <Link
                href={storeUrl("/logistics/about")}
                className="group inline-flex h-12 sm:h-12 w-full sm:w-auto items-center justify-center gap-2.5 rounded-full bg-slate-950 px-7 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-lg shadow-slate-950/15 transition-all hover:bg-slate-800 active:scale-[0.99]"
              >
                <EditableElement
                  targetId="home.team.ctaText"
                  field="ctaText"
                  label="Team Profile Button"
                  type="text"
                  defaultContent="Meet Our Leadership Team"
                >
                  <span>Meet Our Leadership Team</span>
                </EditableElement>
                <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}