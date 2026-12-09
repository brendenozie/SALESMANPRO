"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  EnvelopeIcon,
  ChatBubbleLeftRightIcon,
  ClockIcon,
  PaperAirplaneIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  MapPinIcon,
  PhoneIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/components/site/EditableElement";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

const INQUIRY_TOPICS = [
  "Couture & Delicate Care",
  "Same-Day Express Pickup",
  "Stain Restoration Advice",
  "Corporate / Bulk Account",
];

export default function ContactCTASection() {
  const { storeFormData } = useStoreContext();
  const companyId = storeFormData?.id;
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

  const storePhone = storeFormData?.phone || storeFormData?.contactPhone || "";
  const storeEmail = storeFormData?.email || "";
  const storeAddress =
    storeFormData?.address || storeFormData?.city || "Nairobi, Central District";

  const [selectedTopic, setSelectedTopic] = useState<string>(INQUIRY_TOPICS[0]);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<
    "idle" | "success" | "error"
  >("idle");

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setForm({ ...form, [e.target.id]: e.target.value });
    if (submitStatus !== "idle") setSubmitStatus("idle");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus("idle");

    const formattedContent = [
      `NEW SERVICE INQUIRY (${selectedTopic})`,
      ``,
      `Name: ${form.fullName}`,
      `Email: ${form.email}`,
      form.phone ? `Phone / WhatsApp: ${form.phone}` : null,
      ``,
      `Message:`,
      `${form.message}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const res = await fetch(`${apiBaseUrl}/conversations/send-to-admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, content: formattedContent }),
      });
      if (!res.ok) throw new Error("API Error");
      setSubmitStatus("success");
      setForm({ fullName: "", email: "", phone: "", message: "" });
    } catch {
      setSubmitStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappDigits = storePhone.replace(/\D/g, "");
  const whatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        "Hi! I'd like to inquire about dry cleaning & garment care."
      )}`
    : undefined;

  const contactCards = [
    {
      label: "Service Hours",
      value: "Mon–Sat • 7:00 AM – 9:00 PM",
      subtext: "Sunday express drop-off by appointment",
      icon: ClockIcon,
    },
    {
      label: "Direct Concierge",
      value: storePhone || "WhatsApp & Live Desk",
      subtext: "Average response time under 15 mins",
      icon: ChatBubbleLeftRightIcon,
      href: whatsappHref,
    },
    {
      label: "Atelier & Dispatch",
      value: storeAddress,
      subtext: storeEmail || "Doorstep pickup & delivery citywide",
      icon: MapPinIcon,
    },
  ];

  return (
    <section
      id="contact"
      className="relative py-20 sm:py-28 lg:py-36 px-4 sm:px-6 lg:px-10 bg-white dark:bg-[#070a12] transition-colors duration-500 overflow-hidden"
    >
      {/* Subtle Ambient Brand Glows */}
      <div
        className="pointer-events-none absolute -top-24 right-0 w-[480px] h-[480px] rounded-full opacity-[0.07] dark:opacity-[0.12] blur-[130px]"
        style={{ backgroundColor: primaryColor }}
      />
      <div className="pointer-events-none absolute bottom-0 left-0 w-[360px] h-[360px] bg-sky-200/25 dark:bg-sky-900/10 blur-[120px] rounded-full" />

      <div className="max-w-[1380px] mx-auto relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* --- LEFT COLUMN: CONCIERGE EDITORIAL & CHANNELS --- */}
          <div className="lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              className="mb-10 sm:mb-12"
            >
              <div className="flex items-center gap-3 mb-4">
                <span
                  className="h-[2px] w-8 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                <EditableElement
                  targetId="drycleaning.home.cta.badge"
                  label="Badge Text"
                >
                  <span
                    className="text-xs font-extrabold uppercase tracking-[0.25em]"
                    style={{ color: primaryColor }}
                  >
                    The Concierge Desk
                  </span>
                </EditableElement>
              </div>

              <EditableElement
                targetId="drycleaning.home.cta.title"
                label="Section Title"
              >
                <h2 className="text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold text-slate-900 dark:text-white leading-[1.04] tracking-tight mb-5">
                  Reach Out to{" "}
                  <span
                    className="font-serif italic font-normal"
                    style={{ color: primaryColor }}
                  >
                    The Atelier.
                  </span>
                </h2>
              </EditableElement>

              <EditableElement
                targetId="drycleaning.home.cta.description"
                label="Section Description"
                type="textarea"
              >
                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 font-normal leading-relaxed max-w-md">
                  Have a delicate heirloom garment, special stain question, or
                  custom pickup request? Our textile specialists are ready to
                  assist.
                </p>
              </EditableElement>
            </motion.div>

            {/* Concierge Info Cards */}
            <div className="space-y-4">
              {contactCards.map((item, i) => {
                const Wrapper = item.href ? "a" : "div";
                return (
                  <motion.div
                    key={item.label}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.08, duration: 0.4 }}
                  >
                    <Wrapper
                      {...(item.href
                        ? {
                            href: item.href,
                            target: "_blank",
                            rel: "noopener noreferrer",
                          }
                        : {})}
                      className={`group flex items-start gap-4 p-5 sm:p-6 rounded-2xl bg-slate-50/80 dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 transition-all duration-300 ${
                        item.href
                          ? "hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md cursor-pointer"
                          : ""
                      }`}
                    >
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105"
                        style={{ backgroundColor: `${primaryColor}15` }}
                      >
                        <item.icon
                          className="w-6 h-6"
                          style={{ color: primaryColor }}
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                          {item.label}
                        </p>
                        <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5 truncate">
                          {item.value}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.subtext}
                        </p>
                      </div>
                    </Wrapper>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* --- RIGHT COLUMN: INTERACTIVE INQUIRY CARD --- */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7"
          >
            <div className="relative rounded-3xl sm:rounded-[2.25rem] bg-white dark:bg-[#0e1420] border border-slate-200/90 dark:border-slate-800/90 p-6 sm:p-9 lg:p-11 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.08)] dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.7)] overflow-hidden">
              {/* Top Brand Accent Strip */}
              <div
                className="absolute top-0 inset-x-8 h-1 rounded-b-full opacity-90"
                style={{ backgroundColor: primaryColor }}
              />

              {/* Form Header */}
              <div className="mb-7">
                <div className="flex items-center gap-2 mb-1.5">
                  <SparklesIcon
                    className="w-4 h-4 shrink-0"
                    style={{ color: primaryColor }}
                  />
                  <span
                    className="text-xs font-extrabold uppercase tracking-widest"
                    style={{ color: primaryColor }}
                  >
                    Direct Message
                  </span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Send a Service Inquiry
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Select a topic below or write directly to our care specialists.
                </p>
              </div>

              {/* Topic Selector Pills */}
              <div className="mb-7">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                  1. How can we help?
                </span>
                <div className="flex flex-wrap gap-2">
                  {INQUIRY_TOPICS.map((topic) => {
                    const isSelected = selectedTopic === topic;
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setSelectedTopic(topic)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isSelected
                            ? "text-white border-transparent shadow-xs"
                            : "bg-slate-50 dark:bg-slate-900/80 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                        style={
                          isSelected
                            ? { backgroundColor: primaryColor }
                            : undefined
                        }
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Inquiry Form */}
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                  <div>
                    <label
                      htmlFor="fullName"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
                    >
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      id="fullName"
                      value={form.fullName}
                      onChange={handleChange}
                      required
                      placeholder="e.g. Amara Njoroge"
                      className="w-full px-4 py-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 outline-none text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
                    >
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <EnvelopeIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input
                        type="email"
                        id="email"
                        value={form.email}
                        onChange={handleChange}
                        required
                        placeholder="you@example.com"
                        className="w-full pl-10 pr-4 py-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 outline-none text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="phone"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    Phone or WhatsApp{" "}
                    <span className="text-slate-400 font-normal lowercase">
                      (optional for faster SMS/WhatsApp reply)
                    </span>
                  </label>
                  <div className="relative">
                    <PhoneIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      type="tel"
                      id="phone"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="+254 700 000 000"
                      className="w-full pl-10 pr-4 py-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 outline-none text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="message"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    Garment Details or Question{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="message"
                    rows={4}
                    value={form.message}
                    onChange={handleChange}
                    required
                    placeholder="Tell us about your garments, fabric type, preferred pickup neighborhood, or any specific stain notes..."
                    className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 outline-none text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition resize-none"
                  />
                </div>

                {/* Error Feedback Banner */}
                <AnimatePresence>
                  {submitStatus === "error" && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-xs font-medium text-rose-600 dark:text-rose-300"
                    >
                      <ExclamationCircleIcon className="w-5 h-5 shrink-0" />
                      <span>
                        We couldn&apos;t send your message right now. Please try
                        again or reach us directly via WhatsApp.
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Submit CTA */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 px-6 rounded-2xl font-bold uppercase tracking-wider text-xs sm:text-sm text-white flex items-center justify-center gap-2.5 shadow-lg hover:brightness-110 transition-all active:scale-[0.985] disabled:opacity-60 cursor-pointer"
                  style={{
                    backgroundColor: primaryColor,
                    boxShadow: `0 12px 28px -8px ${primaryColor}66`,
                  }}
                >
                  {isSubmitting ? (
                    <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>Send Inquiry to Concierge</span>
                      <PaperAirplaneIcon className="w-4 h-4 -rotate-45 stroke-[2.2]" />
                    </>
                  )}
                </button>
              </form>

              {/* Success Overlay State */}
              <AnimatePresence>
                {submitStatus === "success" && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-white/98 dark:bg-[#0e1420]/98 backdrop-blur-xl z-20 flex flex-col items-center justify-center text-center p-8 sm:p-12"
                  >
                    <div
                      className="w-20 h-20 rounded-3xl flex items-center justify-center mb-6 shadow-md"
                      style={{ backgroundColor: `${primaryColor}18` }}
                    >
                      <CheckCircleIcon
                        className="w-10 h-10"
                        style={{ color: primaryColor }}
                      />
                    </div>

                    <span
                      className="text-xs font-extrabold uppercase tracking-[0.25em] mb-2"
                      style={{ color: primaryColor }}
                    >
                      Inquiry Received
                    </span>

                    <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-3">
                      We&apos;ve Got Your Request.
                    </h3>

                    <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base max-w-sm leading-relaxed mb-8">
                      One of our garment care specialists will review your{" "}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {selectedTopic}
                      </span>{" "}
                      note and reply shortly.
                    </p>

                    <button
                      type="button"
                      onClick={() => setSubmitStatus("idle")}
                      className="px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider text-white shadow-md hover:brightness-110 transition cursor-pointer"
                      style={{ backgroundColor: primaryColor }}
                    >
                      Send Another Message
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}