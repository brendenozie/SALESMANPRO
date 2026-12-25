"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  PhoneIcon,
  MapPinIcon,
  PaperAirplaneIcon,
  ClockIcon,
  GlobeAltIcon,
  ShieldCheckIcon,
  CalendarDaysIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";
import { EditableElement } from "@/contexts/EditableContentContext";
import { useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";

export interface ContactSectionProps {
  companyId?: string;
  schedulingLink?: string;
  storeFormData?: {
    name?: string;
    address?: string;
    addresses?: Array<{ address?: string }>;
    contactPhone?: string;
    contactEmail?: string;
    themeSettings?: {
      primaryColor?: string;
    };
  };
}

const DEFAULT_HUB_ITEMS = [
  {
    icon: MapPinIcon,
    label: "Address",
    val: "",
  },
  {
    icon: ClockIcon,
    label: "Opening Hours",
    val: "",
  },
  {
    icon: PhoneIcon,
    label: "Call or Write",
    val: "",
  },
];

export function ContactSection({
  companyId,
  schedulingLink,
  storeFormData,
}: ContactSectionProps) {
  const [senderName, setSenderName] = useState("");
  const [senderContact, setSenderContact] = useState("");
  const [message, setMessage] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle"
  );

  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";
  const { isEditor, hasOwn } = useThemeContent();
  const known = [
    storeFormData?.address || storeFormData?.addresses?.[0]?.address || "",
    "",
    [storeFormData?.contactPhone, storeFormData?.contactEmail].filter(Boolean).join("\n"),
  ];
  const hubItems = DEFAULT_HUB_ITEMS.map((item, i) => ({ ...item, i, val: known[i] || (isEditor ? "Add this" : "") })).filter((item) => item.val || hasOwn(`home.contact.items.${item.i}.val`));

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!message.trim()) return;
    setStatus("sending");


    try {
      // An enquiry, not a chat message: the team can answer it by email or WhatsApp from Inquiries.
      const res = await fetch("/api/admin/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          clientName: senderName.trim(),
          clientEmail: senderContact.trim(),
          clientPhone: senderPhone.trim() || undefined,
          message: message.trim(),
        }),
      });

      if (res.ok) {
        setStatus("sent");
        setSenderName("");
        setSenderContact("");
        setSenderPhone("");
        setMessage("");
        setTimeout(() => {
          setStatus("idle");
        }, 4000);
      } else {
        const json = await res.json().catch(() => ({}));
        setProblem(json.message || json.error || "");
        setStatus("error");
      }
    } catch (err) {
      console.error(err);
      setStatus("error");
    }
  };

  return (
    <section
      id="contact"
      className="relative overflow-hidden bg-slate-50/80 dark:bg-slate-950 py-16 sm:py-24 lg:py-32"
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
        className="pointer-events-none absolute -top-24 -left-24 -z-10 h-80 w-80 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl lg:grid-cols-12">
          
          {/* --- LEFT COLUMN: DISPATCH & CONSULTATION FORM --- */}
          <div className="p-6 sm:p-10 lg:col-span-7 lg:p-12">
            <div className="mb-8 space-y-3 sm:space-y-4">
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
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                <EditableElement
                  targetId="delivery.home.contact.badge"
                  componentKey="ContactSection"
                  elementKey="badge"
                  label="Badge Text"
                  defaultValue="Direct Dispatch & Inquiries"
                  type="text"
                >
                  {(val) => (
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                      {val || "Direct Dispatch & Inquiries"}
                    </span>
                  )}
                </EditableElement>
              </motion.div>

              <EditableElement
                targetId="delivery.home.contact.title"
                componentKey="ContactSection"
                elementKey="title"
                label="Section Title"
                defaultValue="Start Your Shipment Plan"
                type="text"
              >
                {(val) => (
                  <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                    {val ? (
                      val
                    ) : (
                      <>
                        Start Your{" "}
                        <span style={{ color: primaryColor }}>Shipment Plan</span>
                      </>
                    )}
                  </h2>
                )}
              </EditableElement>

              <EditableElement
                targetId="delivery.home.contact.description"
                componentKey="ContactSection"
                elementKey="description"
                label="Narrative Description"
                defaultValue="Ask us about contracts, scheduled route pickups, or commercial freight support."
                type="textarea"
              >
                {(val) => (
                  <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                    {val ||
                      "Ask us about contracts, scheduled route pickups, or commercial freight support."}
                  </p>
                )}
              </EditableElement>
            </div>

            {schedulingLink ? (
              <div className="space-y-6 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-6 sm:p-8">
                <EditableElement
                  targetId="delivery.home.contact.quote"
                  componentKey="ContactSection"
                  elementKey="quote"
                  label="Booking Quote"
                  defaultValue="Book a dedicated consultation with our operations team to map routes, SLAs, and cargo volume."
                  type="textarea"
                >
                  {(val) => (
                    <blockquote
                      className="border-l-4 pl-4 text-base sm:text-lg font-semibold leading-relaxed text-slate-800 dark:text-white"
                      style={{ borderColor: primaryColor }}
                    >
                      &ldquo;
                      {val ||
                        "Book a dedicated consultation with our operations team to map routes, SLAs, and cargo volume."}
                      &rdquo;
                    </blockquote>
                  )}
                </EditableElement>

                <EditableElement
                  targetId="delivery.home.contact.scheduleButton"
                  componentKey="ContactSection"
                  elementKey="scheduleButton"
                  label="Discovery Button Text"
                  defaultValue="Schedule Operations Consultation"
                  type="text"
                >
                  {(val) => (
                    <a
                      href={schedulingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-12 sm:h-12 w-full items-center justify-center gap-2.5 rounded-xl px-7 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99]"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <CalendarDaysIcon className="h-5 w-5" />
                      <span>{val || "Schedule Operations Consultation"}</span>
                      <ArrowUpRightIcon className="h-4 w-4" />
                    </a>
                  )}
                </EditableElement>
              </div>
            ) : (
              <form onSubmit={handleSendMessage} className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-name"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                      Your Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Full name"
                      className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-4 text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors focus:border-slate-400 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-email"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                      Email
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={senderContact}
                      onChange={(e) => setSenderContact(e.target.value)}
                      placeholder="you@example.com"
                      className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-4 text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors focus:border-slate-400 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-phone" className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Phone (optional)</label>
                  <input
                    id="contact-phone"
                    type="tel"
                    autoComplete="tel"
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="0712 345 678"
                    className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-4 text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-message"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Shipment &amp; Route Details
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (status === "error") setStatus("idle");
                    }}
                    placeholder="Share pickup & drop-off hubs, approximate cargo weight or pallet count, and preferred schedule..."
                    className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-4 text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none transition-colors focus:border-slate-400 focus:bg-white"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={status === "sending" || !message.trim()}
                    className="group inline-flex h-12 sm:h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-slate-950 px-7 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg shadow-slate-950/15 transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <EditableElement
                      targetId="delivery.home.contact.submitButton"
                      componentKey="ContactSection"
                      elementKey="submitButton"
                      label="Submit Button Text"
                      defaultValue="Send Dispatch Inquiry"
                      type="text"
                    >
                      {(val) => (
                        <span>
                          {status === "sending"
                            ? "Sending Inquiry..."
                            : val || "Send Dispatch Inquiry"}
                        </span>
                      )}
                    </EditableElement>
                    <PaperAirplaneIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                </div>

                {/* Inline Status Feedback */}
                {status === "sent" && (
                  <div
                    role="status"
                    className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-800"
                  >
                    <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-600" />
                    <span>
                      Thank you. Your message has reached us, and we will reply by email.
                    </span>
                  </div>
                )}

                {status === "error" && (
                  <div
                    role="alert"
                    className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800"
                  >
                    <ExclamationCircleIcon className="h-5 w-5 shrink-0 text-rose-600" />
                    <span>
                      {problem || "Your message was not sent. Please try again, or call us."}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1 text-slate-500 dark:text-slate-400">
                  <ShieldCheckIcon className="h-4 w-4 shrink-0 text-emerald-600" />
                  <EditableElement
                    targetId="delivery.home.contact.encryptedNote"
                    componentKey="ContactSection"
                    elementKey="encryptedNote"
                    label="Security Notice"
                    defaultValue="Your details are used only to answer you"
                    type="text"
                  >
                    {(val) => (
                      <span className="text-[11px] font-semibold">
                        {val || "Your details are used only to answer you"}
                      </span>
                    )}
                  </EditableElement>
                </div>
              </form>
            )}
          </div>

          {/* --- RIGHT COLUMN: CENTRAL HUB DETAILS & LOCATION PREVIEW --- */}
          <div className="relative flex flex-col justify-between bg-slate-950 p-6 sm:p-10 text-white lg:col-span-5 lg:p-12">
            {/* Subtle Ambient Brand Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl opacity-20"
              style={{ backgroundColor: primaryColor }}
            />

            <div className="relative z-10 space-y-8">
              <div className="space-y-1.5">
                <EditableElement
                  targetId="delivery.home.contact.hqTitle"
                  componentKey="ContactSection"
                  elementKey="hqTitle"
                  label="HQ Title"
                  defaultValue="Reach Us"
                  type="text"
                >
                  {(val) => (
                    <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                      {val ? (
                        val
                      ) : (
                        <>
                          Reach{" "}
                          <span style={{ color: primaryColor }}>Us</span>
                        </>
                      )}
                    </h3>
                  )}
                </EditableElement>
                <p className="text-xs text-slate-400">
                  {storeFormData?.name || "How to reach us"}
                </p>
              </div>

              <div className="space-y-6">
                {hubItems.map((item) => {
                  const Icon = item.icon;
                  const i = item.i;
                  return (
                    <div key={item.label} className="flex items-start gap-4">
                      <div
                        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5"
                        style={{ color: primaryColor }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>

                      <div className="min-w-0">
                        <EditableElement
                          targetId={`delivery.home.contact.items.${i}.label`}
                          componentKey="ContactSection"
                          elementKey={`items.${i}.label`}
                          label={`Info ${i + 1} Label`}
                          defaultValue={item.label}
                          type="text"
                        >
                          {(val) => (
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                              {val || item.label}
                            </p>
                          )}
                        </EditableElement>

                        <EditableElement
                          targetId={`delivery.home.contact.items.${i}.val`}
                          componentKey="ContactSection"
                          elementKey={`items.${i}.val`}
                          label={`Info ${i + 1} Value`}
                          defaultValue={item.val}
                          type="textarea"
                        >
                          {(val) => (
                            <p className="mt-1 whitespace-pre-line text-xs sm:text-sm font-semibold leading-relaxed text-white">
                              {val || item.val}
                            </p>
                          )}
                        </EditableElement>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Hub Location Card */}
            <div className="relative z-10 mt-8 pt-6 border-t border-white/10">
              <div className="group relative h-44 sm:h-48 overflow-hidden rounded-2xl border border-white/15 bg-slate-900">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-cover bg-center opacity-35 transition-transform duration-700 group-hover:scale-105"
                  style={{
                    backgroundImage:
                      "url('https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&q=80&w=900')",
                  }}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />

                {/* Hub Beacon Marker */}
                <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                  <div className="relative flex items-center justify-center">
                    <span
                      className="absolute h-10 w-10 animate-ping rounded-full opacity-35"
                      style={{ backgroundColor: primaryColor }}
                    />
                    <span
                      className="relative h-4 w-4 rounded-full border-2 border-white dark:border-slate-800 shadow-lg"
                      style={{ backgroundColor: primaryColor }}
                    />
                  </div>
                </div>

                {/* Hub Footer Status */}
                <div className="absolute inset-x-4 bottom-3.5 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/80 px-3 py-1 backdrop-blur-md">
                    <EditableElement
                      targetId="delivery.home.contact.hubOnlineNote"
                      componentKey="ContactSection"
                      elementKey="hubOnlineNote"
                      label="Online Status Note"
                      defaultValue="Visit us"
                      type="text"
                    >
                      {(val) => (
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                          {val || "Visit us"}
                        </span>
                      )}
                    </EditableElement>
                  </div>

                  <GlobeAltIcon className="h-5 w-5 text-white/40" />
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}