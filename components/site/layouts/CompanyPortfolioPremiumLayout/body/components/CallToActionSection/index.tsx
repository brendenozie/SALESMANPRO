"use client";

import React, { useState } from "react";
import { EditableElement } from "@/components/site/EditableElement";
import { motion, AnimatePresence } from "framer-motion";
import {
  EnvelopeIcon,
  CalendarIcon,
  PaperAirplaneIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ArrowUpRightIcon,
} from "@heroicons/react/24/outline";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "/api";

interface CallToActionSectionProps {
  companyId?: string;
  schedulingLink?: string;
  pagedata?: any;
}

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="cta-section-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cta-section-zigzag-bottom)" />
      </svg>
    </div>
  );
}

export default function CallToActionSection({
  companyId,
  schedulingLink,
  pagedata,
}: CallToActionSectionProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const goldAccent = pagedata?.themeSettings?.primaryColor || "#EAB308";
  const resolvedCompanyId = companyId || pagedata?.id;
  const resolvedSchedulingLink = schedulingLink || pagedata?.schedulingLink;

  const rawTitle =
    pagedata?.contactTitle || "Let's Engage &\nStart a $Conversation$";
  const rawDescription =
    pagedata?.contactDescription ||
    "Have a specific question, partnership brief, or growth plan in mind? Send a direct note to our team or schedule an introductory call.";

  const renderFormattedTitle = (rawText: string) => {
    return rawText.split("\n").map((line, i, arr) => {
      if (!line.trim()) return null;
      const segments = line.split("$");
      return (
        <React.Fragment key={i}>
          {segments.map((segment, idx) =>
            idx % 2 === 1 ? (
              <span key={idx} className="italic font-normal" style={{ color: goldAccent }}>
                {segment}
              </span>
            ) : (
              <React.Fragment key={idx}>{segment}</React.Fragment>
            )
          )}
          {i < arr.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !email.trim()) return;
    setStatus("sending");

    const formattedContent = `Sender Name: ${name || "Not provided"}\nContact Email: ${email}\n\nMessage:\n${message}`;

    try {
      const res = await fetch(`${apiBaseUrl}/conversations/send-to-admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: resolvedCompanyId,
          email,
          name,
          content: formattedContent,
        }),
      });

      if (res.ok) {
        setStatus("sent");
        setMessage("");
        setEmail("");
        setName("");
        setTimeout(() => setStatus("idle"), 6000);
      } else {
        setStatus("error");
      }
    } catch (err) {
      console.error("Error sending message:", err);
      setStatus("error");
    }
  };

  return (
    <section
      id="contact"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      {/* Subtle Ambient Gold Radial Glow & Architectural Grid */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute top-1/2 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[75vw] max-w-[760px] h-[440px] rounded-full opacity-[0.07] blur-[140px]"
          style={{
            background: `radial-gradient(circle, ${goldAccent} 0%, transparent 70%)`,
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "96px 96px",
          }}
        />
      </div>

      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          {/* LEFT COLUMN: EDITORIAL POSITIONING & SCHEDULING */}
          <div className="lg:col-span-5 space-y-6">
            {/* Gold Rule + Eyebrow */}
            <div className="flex items-center gap-3">
              <span className="w-5 h-[1.5px] shrink-0" style={{ backgroundColor: goldAccent }} />
              <EditableElement
                targetId="company-portfolio.home.contact.tag"
                componentKey="CallToActionSection"
                elementKey="tag"
                label="Contact Eyebrow Tag"
                type="text"
                defaultValue="GET IN TOUCH"
                inline
              >
                {(val) => (
                  <span
                    className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.24em]"
                    style={{ color: goldAccent }}
                  >
                    {val}
                  </span>
                )}
              </EditableElement>
            </div>

            {/* Editorial Serif Headline */}
            <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2.1rem,4.2vw+0.65rem,3.5rem)] leading-[1.08] tracking-[-0.02em]">
              <EditableElement
                targetId="company-portfolio.home.contact.title"
                componentKey="CallToActionSection"
                elementKey="title"
                label="Contact Title (wrap words in $...$ for gold italic)"
                type="textarea"
                defaultValue={rawTitle}
                inline
              >
                {(val) => <>{renderFormattedTitle(val || rawTitle)}</>}
              </EditableElement>
            </h2>

            {/* Description */}
            <EditableElement
              targetId="company-portfolio.home.contact.description"
              componentKey="CallToActionSection"
              elementKey="description"
              label="Contact Description"
              type="textarea"
              defaultValue={rawDescription}
              inline
            >
              {(val) => (
                <p className="text-zinc-400 text-sm sm:text-[15px] font-normal leading-[1.78] max-w-md">
                  {val}
                </p>
              )}
            </EditableElement>

            {/* Optional Call Scheduler & Status Card */}
            <div className="pt-2 space-y-3.5">
              {resolvedSchedulingLink && (
                <motion.a
                  href={resolvedSchedulingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  whileHover={{ y: -2 }}
                  whileTap={{ y: 0 }}
                  className="flex items-center justify-between gap-4 w-full p-4 rounded-[6px] border border-amber-500/20 bg-[#0D0906] hover:bg-[#150F09] hover:border-amber-400/50 transition-all duration-200 group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded-[6px] border border-amber-500/20 bg-amber-500/[0.07] flex items-center justify-center shrink-0"
                      style={{ color: goldAccent }}
                    >
                      <CalendarIcon className="w-5 h-5 stroke-[1.6]" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-500">
                        Online Scheduler
                      </p>
                      <p className="font-serif text-base text-[#F5F5F0] truncate">
                        Book a 15-Min Intro Call
                      </p>
                    </div>
                  </div>
                  <span
                    className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] shrink-0"
                    style={{ color: goldAccent }}
                  >
                    <span>Book</span>
                    <ArrowUpRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </motion.a>
              )}

              <div className="rounded-[6px] border border-amber-500/15 bg-[#090705] p-4 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-zinc-400 space-y-2.5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-zinc-500">Response Window</span>
                  <span className="text-zinc-200">Under 24 Hours</span>
                </div>
                <div className="h-[1px] bg-amber-500/10" />
                <div className="flex items-center justify-between gap-4">
                  <span className="text-zinc-500">Desk Status</span>
                  <span className="inline-flex items-center gap-2 text-amber-300">
                    <span
                      className="w-1.5 h-1.5 rounded-full animate-pulse"
                      style={{ backgroundColor: goldAccent }}
                    />
                    Active &amp; Reviewing
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: ARCHITECTURAL DIRECT MESSAGE PANEL */}
          <div className="lg:col-span-7">
            <div className="rounded-[6px] border border-amber-500/20 bg-[#090705] p-6 sm:p-9 lg:p-11 shadow-[0_24px_60px_rgba(0,0,0,0.75)] relative overflow-hidden">
              {/* Top Header Bar Inside Frame */}
              <div className="flex items-center justify-between pb-6 mb-6 border-b border-amber-500/15">
                <div className="flex items-center gap-2.5">
                  <EnvelopeIcon className="w-4 h-4 shrink-0" style={{ color: goldAccent }} />
                  <span className="font-serif text-lg sm:text-xl font-normal text-[#F5F5F0]">
                    Send a Direct Message
                  </span>
                </div>
                <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                  Direct Desk
                </span>
              </div>

              <form onSubmit={handleSendMessage} className="space-y-4 sm:space-y-5">
                {/* Dual Name & Email Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="cta-section-name"
                      className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mb-2"
                    >
                      Your Name
                    </label>
                    <input
                      id="cta-section-name"
                      type="text"
                      placeholder="Full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-[4px] bg-[#0E0A07] border border-amber-500/20 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cta-section-email"
                      className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mb-2"
                    >
                      Email Address *
                    </label>
                    <input
                      id="cta-section-email"
                      type="email"
                      required
                      placeholder="you@organization.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-[4px] bg-[#0E0A07] border border-amber-500/20 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors"
                    />
                  </div>
                </div>

                {/* Message Field */}
                <div>
                  <label
                    htmlFor="cta-section-message"
                    className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mb-2"
                  >
                    Your Message *
                  </label>
                  <textarea
                    id="cta-section-message"
                    required
                    rows={5}
                    placeholder="Share details on your business, transaction, or partnership inquiry..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full p-3.5 rounded-[4px] bg-[#0E0A07] border border-amber-500/20 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors resize-none"
                  />
                </div>

                {/* Submit Button */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={status === "sending" || !message.trim() || !email.trim()}
                    style={{ backgroundColor: goldAccent }}
                    className="group/btn w-full h-12 sm:h-[50px] px-7 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-[11px] sm:text-xs uppercase tracking-[0.18em] hover:brightness-110 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center gap-2.5 shadow-[0_8px_25px_rgba(234,179,8,0.16)]"
                  >
                    {status === "sending" ? (
                      <>
                        <svg
                          className="animate-spin h-4 w-4 text-[#0A0A0A]"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        <span>Sending Message...</span>
                      </>
                    ) : (
                      <>
                        <span>Send Message</span>
                        <PaperAirplaneIcon className="w-4 h-4 transition-transform duration-200 group-hover/btn:translate-x-1" />
                      </>
                    )}
                  </button>
                </div>

                {/* Status Banners */}
                <AnimatePresence mode="wait">
                  {status === "sent" && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex items-start gap-2.5 p-3.5 rounded-[4px] border border-emerald-500/30 bg-emerald-950/30 text-emerald-300 text-xs"
                    >
                      <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                      <span>
                        Your message has been received. Our team will follow up shortly.
                      </span>
                    </motion.div>
                  )}

                  {status === "error" && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex items-start gap-2.5 p-3.5 rounded-[4px] border border-rose-500/30 bg-rose-950/30 text-rose-300 text-xs"
                    >
                      <ExclamationCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                      <span>
                        Unable to send your message right now. Please check your connection and try again.
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}