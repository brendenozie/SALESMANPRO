"use client";

import React from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRightIcon, SparklesIcon } from "@heroicons/react/24/solid";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/contexts/EditableContentContext";
import { resolveProductMedia } from "@/lib/product-media-resolver";

interface ServiceItem {
  id: string;
  name: string;
  imageUrl: string;
  slug: string;
  description?: string;
}

interface MedicalServicesSectionProps {
  services: ServiceItem[];
  storeSlug: string;
}

const DEFAULT_PRIMARY_COLOR = "#0d9488";
const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?q=80&w=2091&auto=format&fit=crop";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.08,
    },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
  },
};

export default function MedicalServicesSection({
  services = [],
  storeSlug,
}: MedicalServicesSectionProps) {
  const router = useRouter();
  const { storeFormData } = useStoreContext();

  const primaryColor =
    storeFormData?.themeSettings?.primaryColor || DEFAULT_PRIMARY_COLOR;

  const navigateToService = (slug: string) => {
    router.push(`/${storeSlug}/service/${slug}`);
  };

  return (
    <section
      id="services"
      aria-labelledby="medical-services-heading"
      className="relative py-20 sm:py-24 lg:py-32 bg-slate-50/90 dark:bg-slate-950 overflow-hidden"
    >
      {/* AMBIENT GLOW DECORATIONS */}
      <div
        aria-hidden="true"
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full blur-[130px] pointer-events-none opacity-15 dark:opacity-10"
        style={{ backgroundColor: primaryColor }}
      />
      <div
        aria-hidden="true"
        className="absolute bottom-8 right-0 w-[340px] h-[340px] bg-sky-500/10 dark:bg-sky-500/[0.03] rounded-full blur-[110px] pointer-events-none"
      />

      {/* SUBTLE CLINICAL DOT GRID */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-0 opacity-45 dark:opacity-20 pointer-events-none"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgb(148 163 184 / 0.28) 1px, transparent 0)",
          backgroundSize: "28px 28px",
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* HEADER BLOCK */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-3xl mx-auto mb-12 sm:mb-16 lg:mb-20"
        >
          <EditableElement
            targetId="healthcare.home.medicalServices.badge"
            componentKey="MedicalServicesSection"
            elementKey="badge"
            label="Services Badge"
            defaultValue="Our Specializations"
            inline
          >
            {(val) => (
              <span
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px] sm:text-xs font-bold uppercase tracking-widest mb-5 shadow-xs"
                style={{ color: primaryColor }}
              >
                <SparklesIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{val || "Our Specializations"}</span>
              </span>
            )}
          </EditableElement>

          <EditableElement
            targetId="healthcare.home.medicalServices.title"
            componentKey="MedicalServicesSection"
            elementKey="title"
            label="Services Title"
            defaultValue="World-Class Medical Expertise"
          >
            {(val) => (
              <h2
                id="medical-services-heading"
                className="text-3xl sm:text-5xl lg:text-6xl font-black text-slate-900 dark:text-white tracking-tight leading-[1.12] mb-4 sm:mb-6"
              >
                {val || (
                  <>
                    World-Class{" "}
                    <span className="relative inline-block">
                      <span className="relative z-10">Medical Expertise</span>
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 sm:bottom-2 left-0 w-full h-2 sm:h-2.5 rounded-full opacity-20 -z-10"
                        style={{ backgroundColor: primaryColor }}
                      />
                    </span>
                  </>
                )}
              </h2>
            )}
          </EditableElement>

          <EditableElement
            targetId="healthcare.home.medicalServices.description"
            componentKey="MedicalServicesSection"
            elementKey="description"
            label="Services Description"
            defaultValue="Combining advanced data insights, top-tier clinical machinery, and deeply compassionate environments to look after your overall wellness profile."
          >
            {(val) => (
              <p className="text-sm sm:text-base lg:text-lg text-slate-600 dark:text-slate-400 font-medium leading-relaxed max-w-2xl mx-auto">
                {val ||
                  "Combining advanced data insights, top-tier clinical machinery, and deeply compassionate environments to look after your overall wellness profile."}
              </p>
            )}
          </EditableElement>
        </motion.div>

        {/* SERVICES GRID */}
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6 lg:gap-8"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: "some" }}
        >
          {services.map((svc, idx) => {
            const serviceIndex = String(idx + 1).padStart(2, "0");

            return (
              <motion.article
                key={svc.id}
                variants={cardVariants}
                whileHover={{ y: -6 }}
                onClick={() => navigateToService(svc.slug)}
                className="group relative flex flex-col bg-white dark:bg-slate-900 rounded-2xl sm:rounded-[1.75rem] overflow-hidden border border-slate-200/70 dark:border-slate-800/80 shadow-xs hover:shadow-xl dark:hover:shadow-black/40 transition-all duration-300 cursor-pointer"
              >
                {/* IMAGE CONTAINER */}
                <div className="relative h-48 sm:h-56 w-full overflow-hidden bg-slate-100 dark:bg-slate-950">
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full h-full"
                  >
                    <EditableElement
                      targetId={`healthcare.home.medicalServices.service${idx}.imageUrl`}
                      componentKey="MedicalServicesSection"
                      elementKey={`service${idx}_imageUrl`}
                      label={`Service ${idx + 1} Image`}
                      type="image"
                      defaultValue={svc.imageUrl || FALLBACK_IMAGE}
                      className="w-full h-full"
                    >
                      {(val) => {
                        const media = resolveProductMedia({
                          imageUrl: val || svc.imageUrl,
                        });
                        const displaySrc =
                          val ||
                          media.thumbnailUrl ||
                          media.originalUrl ||
                          svc.imageUrl ||
                          FALLBACK_IMAGE;

                        return (
                          <Image
                            decoding="async"
                            src={displaySrc}
                            alt={svc.name}
                            fill
                            placeholder={media.blurDataUrl ? "blur" : "empty"}
                            blurDataURL={media.blurDataUrl || undefined}
                            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                          />
                        );
                      }}
                    </EditableElement>
                  </div>

                  {/* READABILITY OVERLAY */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-slate-950/10 to-transparent opacity-70 group-hover:opacity-85 transition-opacity duration-300 pointer-events-none"
                  />

                  {/* INDEX & CLINICAL STATUS PILL */}
                  <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between pointer-events-none">
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wider text-white bg-slate-950/55 backdrop-blur-md border border-white/15">
                      {serviceIndex}
                    </span>

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium text-slate-900 dark:text-slate-100 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md shadow-xs">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: primaryColor }}
                      />
                      Care
                    </span>
                  </div>
                </div>

                {/* CARD CONTENT */}
                <div className="flex-1 p-5 sm:p-6 flex flex-col">
                  {/* ACCENT BAR */}
                  <div
                    aria-hidden="true"
                    className="h-1 w-8 group-hover:w-14 rounded-full mb-4 transition-all duration-300"
                    style={{ backgroundColor: primaryColor }}
                  />

                  <EditableElement
                    targetId={`healthcare.home.medicalServices.service${idx}.name`}
                    componentKey="MedicalServicesSection"
                    elementKey={`service${idx}_name`}
                    label={`Service ${idx + 1} Name`}
                    defaultValue={svc.name}
                  >
                    {(val) => (
                      <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight mb-2 line-clamp-1">
                        {val || svc.name}
                      </h3>
                    )}
                  </EditableElement>

                  {svc.description && (
                    <EditableElement
                      targetId={`healthcare.home.medicalServices.service${idx}.description`}
                      componentKey="MedicalServicesSection"
                      elementKey={`service${idx}_description`}
                      label={`Service ${idx + 1} Description`}
                      defaultValue={svc.description}
                      type="textarea"
                    >
                      {(val) => (
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-5 line-clamp-2">
                          {val || svc.description}
                        </p>
                      )}
                    </EditableElement>
                  )}

                  {/* FOOTER ACTION */}
                  <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                    <EditableElement
                      targetId={`healthcare.home.medicalServices.service${idx}.ctaText`}
                      componentKey="MedicalServicesSection"
                      elementKey={`service${idx}_ctaText`}
                      label={`Service ${idx + 1} CTA`}
                      defaultValue="Explore Treatment Details"
                      inline
                    >
                      {(val) => (
                        <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white transition-colors">
                          {val || "Explore Treatment Details"}
                        </span>
                      )}
                    </EditableElement>

                    <span
                      aria-hidden="true"
                      className="w-9 h-9 shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-white"
                      style={{
                        // Subtle dynamic tint on hover via inline style fallback
                      }}
                    >
                      <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:-rotate-45" />
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>

        {/* FULL CATALOGUE CTA */}
        <div className="mt-14 sm:mt-16 text-center">
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => router.push(`/${storeSlug}/all-services`)}
            className="group inline-flex items-center justify-center gap-3 w-full sm:w-auto px-7 py-4 bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-sm sm:text-base font-bold rounded-2xl shadow-md hover:shadow-xl transition-all duration-300 cursor-pointer"
          >
            <EditableElement
              targetId="healthcare.home.medicalServices.ctaButton"
              componentKey="MedicalServicesSection"
              elementKey="ctaButton"
              label="Full Menu Button"
              defaultValue="View Full Service Menu"
              inline
            >
              {(val) => <span>{val || "View Full Service Menu"}</span>}
            </EditableElement>
            <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
          </motion.button>
        </div>
      </div>
    </section>
  );
}