"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ScaleIcon,
  MapPinIcon,
  ChevronDownIcon,
  PaperAirplaneIcon,
  MagnifyingGlassIcon,
  PhoneArrowUpRightIcon,
  ClockIcon,
  ArrowRightIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
  TruckIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";
import { EditableElement } from "@/contexts/EditableContentContext";

export interface BookingSectionProps {
  storeFormData?: any;
  config?: any;
  sectionId?: string;
}

interface QuoteResult {
  total: number;
  estimatedDistanceKm: number;
  estimatedTimeMins: number;
  currency?: string;
}

function useSafeRouter() {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useRouter();
  } catch {
    return { push: (_url: string) => { } } as ReturnType<typeof useRouter>;
  }
}

export function BookingSection({
  storeFormData,
  config,
  sectionId,
}: BookingSectionProps) {
  const router = useSafeRouter();
  const [activeTab, setActiveTab] = useState<"quote" | "track" | "support">("quote");

  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";
  const slug = storeFormData?.slug || "";
  const sId = sectionId || "booking";

  const badgeText = config?.badge || "Instant Dispatch & Tracking";
  const titleText = config?.title || "Streamline Your Supply Chain";
  const descriptionText =
    config?.description ||
    "Calculate transparent route estimates, track active consignments in real time, or connect directly with our 24/7 dispatch desk.";
  const buttonText = config?.buttonText || "Calculate Route Quote";

  // Form State
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [weightKg, setWeightKg] = useState("10");
  const [serviceType, setServiceType] = useState("STANDARD");
  const [trackingCode, setTrackingCode] = useState("");

  // Async & Inline Feedback State
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteResult, setQuoteResult] = useState<QuoteResult | null>(null);

  const tabs = [
    {
      id: "quote" as const,
      label: "Instant Quote",
      shortLabel: "Quote",
      icon: PaperAirplaneIcon,
    },
    {
      id: "track" as const,
      label: "Track Cargo",
      shortLabel: "Track",
      icon: MagnifyingGlassIcon,
    },
    {
      id: "support" as const,
      label: "Dispatch Desk",
      shortLabel: "Support",
      icon: PhoneArrowUpRightIcon,
    },
  ];

  const handleFieldChange = (setter: (val: string) => void) => (val: string) => {
    setter(val);
    if (quoteResult) setQuoteResult(null);
    if (quoteError) setQuoteError(null);
  };

  const handleCalculateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuoteError(null);

    if (!pickupAddress.trim() || !dropoffAddress.trim()) {
      setQuoteError("Please enter both pickup and destination addresses.");
      return;
    }

    setLoadingQuote(true);
    try {
      const res = await fetch("/api/logistics/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companySlug: slug,
          pickupAddress: pickupAddress.trim(),
          dropoffAddress: dropoffAddress.trim(),
          weightKg: Math.max(0.1, Number(weightKg) || 1),
          serviceType,
        }),
      });
      const data = await res.json();
      if (res.ok && data.quote) {
        setQuoteResult(data.quote);
      } else {
        setQuoteError(data.error || "Unable to calculate quote for this route.");
      }
    } catch (err) {
      console.error(err);
      setQuoteError("Network error while calculating quote. Please try again.");
    } finally {
      setLoadingQuote(false);
    }
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingCode.trim()) return;
    const targetUrl = slug
      ? `/site/${slug}/logistics/trackorder?tracking=${encodeURIComponent(trackingCode.trim())}`
      : `/logistics/trackorder?tracking=${encodeURIComponent(trackingCode.trim())}`;
    router.push(targetUrl);
  };

  const handleProceedToBook = () => {
    const query = new URLSearchParams({
      pickup: pickupAddress.trim(),
      dropoff: dropoffAddress.trim(),
      weight: weightKg,
      service: serviceType,
    });
    const targetUrl = slug
      ? `/site/${slug}/logistics/book?${query.toString()}`
      : `/logistics/book?${query.toString()}`;
    router.push(targetUrl);
  };

  const bookBaseUrl = slug ? `/site/${slug}/logistics/book` : "/logistics/book";
  const contactUrl = slug ? `/site/${slug}/contact` : "/contact";

  return (
    <section
      id="booking"
      className="relative overflow-hidden bg-slate-950 py-16 sm:py-24 lg:py-32"
    >
      {/* Architectural Grid & Ambient Brand Lighting */}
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
        className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-blue-600/15 blur-3xl"
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-12 sm:gap-16 lg:grid-cols-12 lg:gap-12">

          {/* --- LEFT COLUMN: COMMAND CENTER VALUE PROP --- */}
          <div className="space-y-6 sm:space-y-8 lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 backdrop-blur-md"
            >
              <span className="relative flex h-2 w-2">
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                  style={{ backgroundColor: primaryColor }}
                />
                <span
                  className="relative inline-flex h-2 w-2 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
              </span>
              <EditableElement
                targetId={`delivery.home.${sId}.badge`}
                componentKey="BookingSection"
                elementKey="badge"
                label="Badge Text"
                defaultValue={badgeText}
                inline
              >
                {(val) => (
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-slate-200">
                    {val || badgeText}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
            >
              <EditableElement
                targetId={`delivery.home.${sId}.title`}
                componentKey="BookingSection"
                elementKey="title"
                label="Section Title"
                defaultValue={titleText}
              >
                {(val) => (
                  <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.08]">
                    {val ? (
                      val
                    ) : (
                      <>
                        Streamline{" "}
                        <span style={{ color: primaryColor }}>
                          Your Supply Chain
                        </span>
                      </>
                    )}
                  </h2>
                )}
              </EditableElement>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.15 }}
            >
              <EditableElement
                targetId={`delivery.home.${sId}.description`}
                componentKey="BookingSection"
                elementKey="description"
                label="Narrative Description"
                type="textarea"
                defaultValue={descriptionText}
              >
                {(val) => (
                  <p className="text-sm sm:text-base leading-relaxed text-slate-400">
                    {val || descriptionText}
                  </p>
                )}
              </EditableElement>
            </motion.div>

            {/* Operational SLA Highlights */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="grid grid-cols-1 gap-3.5 pt-2 sm:grid-cols-2 lg:grid-cols-1"
            >
              {[
                {
                  icon: ClockIcon,
                  title: "Under 60-Sec Rate Estimates",
                  desc: "Distance-based pricing with zero hidden surcharges",
                },
                {
                  icon: TruckIcon,
                  title: "Live GPS Telemetry",
                  desc: "Milestone notifications from pickup to proof-of-delivery",
                },
                {
                  icon: ShieldCheckIcon,
                  title: "Goods-in-Transit Protection",
                  desc: "Verified drivers and insured chain-of-custody",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
                >
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${primaryColor}20`, color: primaryColor }}
                  >
                    <item.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400 leading-snug">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </motion.div>
          </div>

          {/* --- RIGHT COLUMN: INTERACTIVE DISPATCH WIDGET --- */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            className="relative lg:col-span-7"
          >
            {/* Subtle Ambient Border Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-3xl opacity-25 blur-xl"
              style={{
                background: `linear-gradient(135deg, ${primaryColor}, #2563eb)`,
              }}
            />

            <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl backdrop-blur-xl">
              {/* Segmented Tab Bar */}
              <div
                role="tablist"
                aria-label="Logistics actions"
                className="grid grid-cols-3 border-b border-white/10 bg-slate-950/60 p-1.5 sm:p-2 gap-1.5"
              >
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative flex items-center justify-center gap-2 rounded-2xl px-3 py-3.5 text-xs font-extrabold uppercase tracking-wider transition-colors ${isActive
                          ? "text-white"
                          : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                        }`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="bookingActiveTabPill"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-2xl border border-white/15 bg-white/10"
                        />
                      )}
                      <Icon
                        className="relative z-10 h-4 w-4 shrink-0"
                        style={isActive ? { color: primaryColor } : undefined}
                      />
                      <span className="relative z-10 hidden sm:inline">
                        {tab.label}
                      </span>
                      <span className="relative z-10 sm:hidden">
                        {tab.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Tab Content Panel */}
              <div className="p-5 sm:p-8 lg:p-10">
                <AnimatePresence mode="wait">
                  {/* TAB 1: QUOTE CALCULATOR */}
                  {activeTab === "quote" && (
                    <motion.form
                      key="quote"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      onSubmit={handleCalculateQuote}
                      className="space-y-5"
                    >
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <InputField
                          icon={<MapPinIcon className="h-4 w-4" />}
                          label="Pickup Location"
                          placeholder="e.g. Industrial Area, Nairobi"
                          value={pickupAddress}
                          onChange={handleFieldChange(setPickupAddress)}
                          primaryColor={primaryColor}
                          required
                        />
                        <InputField
                          icon={<MapPinIcon className="h-4 w-4" />}
                          label="Destination"
                          placeholder="e.g. Westlands, Delta Corner"
                          value={dropoffAddress}
                          onChange={handleFieldChange(setDropoffAddress)}
                          primaryColor={primaryColor}
                          required
                        />
                        <InputField
                          icon={<ScaleIcon className="h-4 w-4" />}
                          label="Cargo Weight (KG)"
                          placeholder="10"
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={weightKg}
                          onChange={handleFieldChange(setWeightKg)}
                          primaryColor={primaryColor}
                        />
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Service Tier
                          </label>
                          <div className="relative">
                            <select
                              value={serviceType}
                              onChange={(e) =>
                                handleFieldChange(setServiceType)(e.target.value)
                              }
                              className="h-12 w-full appearance-none rounded-xl border border-white/10 bg-slate-950/70 px-4 pr-10 text-xs sm:text-sm font-semibold text-white outline-none transition-colors focus:border-white/30"
                            >
                              <option value="STANDARD">Standard Dispatch</option>
                              <option value="EXPRESS">Express Courier</option>
                              <option value="SAME_DAY">Same-Day Urgent</option>
                              <option value="COLD_CHAIN">Cold-Chain Refrigerated</option>
                            </select>
                            <ChevronDownIcon className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          </div>
                        </div>
                      </div>

                      {/* Inline Validation / Error Alert */}
                      {quoteError && (
                        <div
                          role="alert"
                          className="flex items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
                        >
                          <ExclamationCircleIcon className="h-4 w-4 shrink-0 text-rose-400" />
                          <span>{quoteError}</span>
                        </div>
                      )}

                      {/* Calculated Quote Breakdown Card */}
                      {quoteResult ? (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="space-y-4 rounded-2xl border border-white/15 bg-slate-950/80 p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Estimated Dispatch Fee
                              </p>
                              <p
                                className="mt-0.5 text-3xl sm:text-4xl font-black tabular-nums"
                                style={{ color: primaryColor }}
                              >
                                {quoteResult.currency || "$"}
                                {Number(quoteResult.total).toFixed(2)}
                              </p>
                            </div>

                            <div className="flex gap-4 text-right">
                              <div className="rounded-xl bg-white/5 px-3.5 py-2">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Distance
                                </span>
                                <span className="text-sm font-extrabold text-white tabular-nums">
                                  ~{quoteResult.estimatedDistanceKm} km
                                </span>
                              </div>
                              <div className="rounded-xl bg-white/5 px-3.5 py-2">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Est. Transit
                                </span>
                                <span className="text-sm font-extrabold text-white tabular-nums">
                                  ~{quoteResult.estimatedTimeMins} mins
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-3">
                            <button
                              type="button"
                              onClick={handleProceedToBook}
                              className="flex-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 text-xs font-extrabold uppercase tracking-wider text-slate-950 shadow-lg transition-all hover:bg-emerald-400 active:scale-[0.99]"
                            >
                              <span>Proceed to Book Delivery</span>
                              <ArrowRightIcon className="h-4 w-4" />
                            </button>
                            <button
                              type="submit"
                              disabled={loadingQuote}
                              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold uppercase tracking-wider text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                            >
                              <ArrowPathIcon className="h-4 w-4" />
                              <span>Recalculate</span>
                            </button>
                          </div>
                        </motion.div>
                      ) : (
                        <button
                          type="submit"
                          disabled={loadingQuote}
                          className="inline-flex h-13 w-full items-center justify-center gap-2.5 rounded-xl px-6 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <span>
                            {loadingQuote
                              ? "Calculating Optimal Route..."
                              : buttonText}
                          </span>
                          <PaperAirplaneIcon className="h-4 w-4" />
                        </button>
                      )}
                    </motion.form>
                  )}

                  {/* TAB 2: TRACK CARGO */}
                  {activeTab === "track" && (
                    <motion.form
                      key="track"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      onSubmit={handleTrackSubmit}
                      className="space-y-6 py-2"
                    >
                      <div className="flex items-start gap-4">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5"
                          style={{ color: primaryColor }}
                        >
                          <MagnifyingGlassIcon className="h-6 w-6" />
                        </div>
                        <div>
                          <h3 className="text-lg sm:text-xl font-black text-white">
                            Live Consignment Tracking
                          </h3>
                          <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                            Enter your waybill or consignment ID to view live GPS location, driver status, and delivery milestones.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label
                          htmlFor="consignment-id"
                          className="block text-[11px] font-bold uppercase tracking-wider text-slate-400"
                        >
                          Consignment / Tracking ID
                        </label>
                        <input
                          id="consignment-id"
                          type="text"
                          value={trackingCode}
                          onChange={(e) => setTrackingCode(e.target.value)}
                          placeholder="e.g. TRK-990-221-X"
                          className="h-13 w-full rounded-xl border border-white/15 bg-slate-950/80 px-4 text-sm sm:text-base font-mono font-bold tracking-widest text-white placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-600 outline-none transition-colors focus:border-white/40"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={!trackingCode.trim()}
                        className="inline-flex h-13 w-full items-center justify-center gap-2.5 rounded-xl px-6 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ backgroundColor: primaryColor }}
                      >
                        <span>Locate Consignment Now</span>
                        <ArrowRightIcon className="h-4 w-4" />
                      </button>
                    </motion.form>
                  )}

                  {/* TAB 3: LIVE SUPPORT */}
                  {activeTab === "support" && (
                    <motion.div
                      key="support"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6 py-2"
                    >
                      <div className="flex items-start gap-4">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5"
                          style={{ color: primaryColor }}
                        >
                          <PhoneArrowUpRightIcon className="h-6 w-6" />
                        </div>
                        <div>
                          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            Dispatchers Online 24/7
                          </div>
                          <h3 className="mt-1.5 text-lg sm:text-xl font-black text-white">
                            Dedicated Operations Desk
                          </h3>
                          <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                            Coordinate multi-drop manifests, dedicated commercial trucks, customs documentation, or urgent route diversions.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Link
                          href={contactUrl}
                          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-white/10"
                        >
                          <span>Send Dispatch Inquiry</span>
                        </Link>
                        <Link
                          href={bookBaseUrl}
                          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <span>Book Dedicated Fleet</span>
                          <ArrowRightIcon className="h-4 w-4" />
                        </Link>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function InputField({
  icon,
  label,
  placeholder,
  value,
  onChange,
  primaryColor,
  type = "text",
  min,
  step,
  required,
}: {
  icon: React.ReactNode;
  label: string;
  placeholder: string;
  value?: string;
  onChange?: (value: string) => void;
  primaryColor: string;
  type?: string;
  min?: string;
  step?: string;
  required?: boolean;
}) {
  return (
    <div className="group space-y-1.5">
      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 transition-colors group-focus-within:text-white">
        {label}
      </label>
      <div className="relative">
        <div
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition-colors"
          style={value ? { color: primaryColor } : undefined}
        >
          {icon}
        </div>
        <input
          type={type}
          min={min}
          step={step}
          required={required}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          className="h-12 w-full rounded-xl border border-white/10 bg-slate-950/70 pl-10 pr-4 text-xs sm:text-sm font-medium text-white placeholder:text-slate-600 outline-none transition-colors focus:border-white/30"
        />
      </div>
    </div>
  );
}

export default BookingSection;