"use client";

import React, { useRef } from "react";
import Link from "next/link";
import {
  ArchiveBoxArrowDownIcon,
  ArrowUpRightIcon,
  ArrowRightStartOnRectangleIcon,
  TruckIcon,
  WrenchIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { motion, useScroll, useSpring } from "framer-motion";
import { EditableElement } from "@/contexts/EditableContentContext";
import { useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";

interface ProcessStep {
  icon: React.ElementType;
  stepCode: string;
  title: string;
  sla: string;
  desc: string;
}

const STEPS: ProcessStep[] = [
  {
    icon: ArrowRightStartOnRectangleIcon,
    stepCode: "01",
    title: "Get a Price",
    sla: "Before you book",
    desc: "Tell us where it goes and what it weighs. You see the price, or we send you one.",
  },
  {
    icon: WrenchIcon,
    stepCode: "02",
    title: "We Assign a Driver",
    sla: "You are told who",
    desc: "A driver and a suitable vehicle are given your shipment, and you get a message.",
  },
  {
    icon: ArchiveBoxArrowDownIcon,
    stepCode: "03",
    title: "Pickup",
    sla: "Recorded",
    desc: "The driver confirms the collection. You receive a PIN for the handover.",
  },
  {
    icon: TruckIcon,
    stepCode: "04",
    title: "Tracked Final Delivery",
    sla: "Released by PIN",
    desc: "Follow each step online. The parcel is handed over against your PIN, and you get a confirmation.",
  },
];

export interface ProcessTimelineProps {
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

export function ProcessTimeline({ storeFormData, config }: ProcessTimelineProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start center", "end center"],
  });

  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });

  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";
  const { storeUrl } = useThemeContent();

  const badgeText = config?.badge || "How We Execute";
  const titleText = config?.title || "From Dispatch to Doorstep";
  const descriptionText =
    config?.description ||
    "What happens from the moment you ask for a price until the parcel is in the right hands.";
  const ctaText = config?.ctaText || "Start a Shipment Quote";
  const ctaHref = config?.ctaHref || "#booking";

  return (
    <section
      ref={containerRef}
      id="process"
      className="relative overflow-hidden bg-white dark:bg-slate-950 py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Technical Grid & Ambient Glow */}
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
        className="pointer-events-none absolute -top-24 right-0 -z-10 h-80 w-80 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* --- SECTION HEADER --- */}
        <div className="mb-12 sm:mb-16 lg:mb-20 flex flex-col items-center text-center space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5"
            style={{
              backgroundColor: `${primaryColor}15`,
              color: primaryColor,
            }}
          >
            <ClockIcon className="h-4 w-4" />
            <EditableElement
              targetId="delivery.home.process.badge"
              componentKey="ProcessTimeline"
              elementKey="badge"
              label="Badge Text"
              defaultValue={badgeText}
              type="text"
            >
              {(val) => (
                <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                  {val || badgeText}
                </span>
              )}
            </EditableElement>
          </motion.div>

          <EditableElement
            targetId="delivery.home.process.title"
            componentKey="ProcessTimeline"
            elementKey="title"
            label="Section Title"
            defaultValue={titleText}
            type="text"
          >
            {(val) => (
              <h2 className="max-w-3xl text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                {val ? (
                  val
                ) : (
                  <>
                    From Dispatch to{" "}
                    <span style={{ color: primaryColor }}>Doorstep</span>
                  </>
                )}
              </h2>
            )}
          </EditableElement>

          <EditableElement
            targetId="delivery.home.process.description"
            componentKey="ProcessTimeline"
            elementKey="description"
            label="Narrative Description"
            defaultValue={descriptionText}
            type="textarea"
          >
            {(val) => (
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {val || descriptionText}
              </p>
            )}
          </EditableElement>
        </div>

        {/* --- TIMELINE FLOW --- */}
        <div className="relative">
          {/* Desktop Scroll-Linked Connector Track */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-10 left-[12.5%] right-[12.5%] h-0.5 bg-slate-200 dark:bg-slate-700"
          >
            <motion.div
              style={{
                scaleX,
                background: `linear-gradient(90deg, #0f172a 0%, ${primaryColor} 100%)`,
              }}
              className="h-full w-full origin-left"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;

              return (
                <motion.div
                  key={step.stepCode}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: idx * 0.1, duration: 0.5 }}
                  className="group relative flex flex-col justify-between rounded-3xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-white dark:hover:bg-slate-800 hover:shadow-xl"
                >
                  <div>
                    {/* Step Header Row: Icon Badge + Step Counter */}
                    <div className="mb-6 flex items-center justify-between">
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm transition-transform duration-300 group-hover:scale-105">
                        <Icon
                          className="h-7 w-7 transition-colors"
                          style={{ color: primaryColor }}
                        />
                      </div>

                      <span className="rounded-full bg-white dark:bg-slate-900 px-3 py-1 text-xs font-black tabular-nums text-slate-400 border border-slate-200/70 dark:border-slate-700 group-hover:text-slate-950 dark:group-hover:text-white transition-colors">
                        STEP {step.stepCode}
                      </span>
                    </div>

                    {/* Step Title & Description */}
                    <div className="space-y-2.5">
                      <EditableElement
                        targetId={`delivery.home.process.items.${idx}.title`}
                        componentKey="ProcessTimeline"
                        elementKey={`items.${idx}.title`}
                        label={`Step ${idx + 1} Title`}
                        defaultValue={step.title}
                        type="text"
                      >
                        {(val) => (
                          <h3 className="text-lg sm:text-xl font-black tracking-tight text-slate-950 dark:text-white leading-snug">
                            {val || step.title}
                          </h3>
                        )}
                      </EditableElement>

                      <EditableElement
                        targetId={`delivery.home.process.items.${idx}.desc`}
                        componentKey="ProcessTimeline"
                        elementKey={`items.${idx}.desc`}
                        label={`Step ${idx + 1} Description`}
                        defaultValue={step.desc}
                        type="textarea"
                      >
                        {(val) => (
                          <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {val || step.desc}
                          </p>
                        )}
                      </EditableElement>
                    </div>
                  </div>

                  {/* Step SLA Footer */}
                  <div className="mt-6 pt-4 border-t border-slate-200/60 dark:border-slate-700 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
                    <span className="text-slate-400">For you</span>
                    <span style={{ color: primaryColor }}>{step.sla}</span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* --- BOTTOM ACTION --- */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mt-12 sm:mt-16 flex flex-col items-center justify-center gap-4 text-center"
        >
          <EditableElement
            targetId="delivery.home.process.ctaText"
            componentKey="ProcessTimeline"
            elementKey="ctaText"
            label="CTA Button Text"
            defaultValue={ctaText}
            type="text"
          >
            {(val) => (
              <Link
                href={ctaHref}
                className="group inline-flex h-12 sm:h-12 items-center justify-center gap-2.5 rounded-full bg-slate-950 px-8 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg shadow-slate-950/15 transition-all hover:scale-[1.02] hover:text-white active:scale-[0.99]"
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = primaryColor;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = "#0f172a";
                }}
              >
                <span>{val || ctaText}</span>
                <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            )}
          </EditableElement>

          <Link
            href={storeUrl("/logistics/trackorder")}
            className="text-xs font-bold text-slate-500 dark:text-slate-400 underline-offset-4 hover:text-slate-900 dark:hover:text-white hover:underline"
          >
            Already have a tracking ID? Track your active shipment →
          </Link>
        </motion.div>
      </div>
    </section>
  );
}