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

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export interface ContactSectionProps {
  companyId?: string;
  schedulingLink?: string;
  storeFormData?: {
    name?: string;
    themeSettings?: {
      primaryColor?: string;
    };
  };
}

const DEFAULT_HUB_ITEMS = [
  {
    icon: MapPinIcon,
    label: "Depot & Hub Address",
    val: "Lusingeti Road, Plot 31, Industrial Area, Nairobi",
  },
  {
    icon: ClockIcon,
    label: "Dispatch Hours",
    val: "Mon – Fri: 08:00 – 18:00\nSat: 09:00 – 14:00 (24/7 Linehaul Desk)",
  },
  {
    icon: PhoneIcon,
    label: "Direct Dispatch Lines",
    val: "0700 700 063 • 0700 700 049",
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
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle"
  );

  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!message.trim()) return;
    setStatus("sending");

    const composedContent = [
      senderName.trim() ? `From: ${senderName.trim()}` : null,
      senderContact.trim() ? `Contact: ${senderContact.trim()}` : null,
      message.trim(),
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const res = await fetch(`${apiBaseUrl}/conversations/send-to-admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          content: composedContent,
        }),
      });

      if (res.ok) {
        setStatus("sent");
        setSenderName("");
        setSenderContact("");
        setMessage("");
        setTimeout(() => {
          setStatus("idle");
        }, 4000);
      } else {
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
      className="relative overflow-hidden bg-slate-50/80 py-16 sm:py-24 lg:py-32"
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
        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xl lg:grid-cols-12">
          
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
                  <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 leading-[1.08]">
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
                defaultValue="Speak with our logistics coordinators for dedicated fleet contracts, scheduled route pickups, or commercial freight support."
                type="textarea"
              >
                {(val) => (
                  <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-600">
                    {val ||
                      "Speak with our logistics coordinators for dedicated fleet contracts, scheduled route pickups, or commercial freight support."}
                  </p>
                )}
              </EditableElement>
            </div>

            {schedulingLink ? (
              <div className="space-y-6 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-6 sm:p-8">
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
                      className="border-l-4 pl-4 text-base sm:text-lg font-semibold leading-relaxed text-slate-800"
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
                      className="inline-flex h-12 sm:h-13 w-full items-center justify-center gap-2.5 rounded-xl px-7 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99]"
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
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                    >
                      Your Name / Company
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g. Amina Wanjiku • Rift Retail"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-slate-400 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-phone-email"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                    >
                      Phone or Work Email
                    </label>
                    <input
                      id="contact-phone-email"
                      type="text"
                      value={senderContact}
                      onChange={(e) => setSenderContact(e.target.value)}
                      placeholder="e.g. +254 7XX XXX XXX or dispatch@company.com"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-slate-400 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-message"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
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
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-slate-400 focus:bg-white"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={status === "sending" || !message.trim()}
                    className="group inline-flex h-12 sm:h-13 w-full items-center justify-center gap-2.5 rounded-xl bg-slate-950 px-7 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg shadow-slate-950/15 transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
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
                      Inquiry sent. Our dispatch desk will follow up shortly.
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
                      Unable to send inquiry right now. Please call our direct line or try again.
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1 text-slate-500">
                  <ShieldCheckIcon className="h-4 w-4 shrink-0 text-emerald-600" />
                  <EditableElement
                    targetId="delivery.home.contact.encryptedNote"
                    componentKey="ContactSection"
                    elementKey="encryptedNote"
                    label="Security Notice"
                    defaultValue="Encrypted & Direct-to-Dispatch Transmission"
                    type="text"
                  >
                    {(val) => (
                      <span className="text-[11px] font-semibold">
                        {val || "Encrypted & Direct-to-Dispatch Transmission"}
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
                  defaultValue="Central Operations Hub"
                  type="text"
                >
                  {(val) => (
                    <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                      {val ? (
                        val
                      ) : (
                        <>
                          Central Operations{" "}
                          <span style={{ color: primaryColor }}>Hub</span>
                        </>
                      )}
                    </h3>
                  )}
                </EditableElement>
                <p className="text-xs text-slate-400">
                  Regional staging, dispatch control, and direct client desk
                </p>
              </div>

              <div className="space-y-6">
                {DEFAULT_HUB_ITEMS.map((item, i) => {
                  const Icon = item.icon;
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
                      className="relative h-4 w-4 rounded-full border-2 border-white shadow-lg"
                      style={{ backgroundColor: primaryColor }}
                    />
                  </div>
                </div>

                {/* Hub Footer Status */}
                <div className="absolute inset-x-4 bottom-3.5 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 rounded-full bg-slate-950/80 px-3 py-1 backdrop-blur-md">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <EditableElement
                      targetId="delivery.home.contact.hubOnlineNote"
                      componentKey="ContactSection"
                      elementKey="hubOnlineNote"
                      label="Online Status Note"
                      defaultValue="Central Hub Active"
                      type="text"
                    >
                      {(val) => (
                        <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                          {val || "Central Hub Active"}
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