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
import AddressInput, { type PickedAddress } from "@/components/site/shared/AddressInput";
import { money } from "@/lib/logistics/shipmentView";
import { useLogisticsInfo, useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";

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
  const info = useLogisticsInfo();
  const { storeUrl } = useThemeContent();

  const badgeText = config?.badge || "Price, Book, Track";
  const titleText = config?.title || "Send Something Today";
  const descriptionText =
    config?.description ||
    "See what a delivery costs, follow one that is on its way, or talk to us.";
  const buttonText = config?.buttonText || "See the price";

  // Form State
  const [from, setFrom] = useState<PickedAddress>({ address: "", placeKey: "" });
  const [to, setTo] = useState<PickedAddress>({ address: "", placeKey: "" });
  const pickupAddress = from.address;
  const dropoffAddress = to.address;
  const [weightKg, setWeightKg] = useState("5");
  const [serviceType, setServiceType] = useState("STANDARD");
  const [trackingCode, setTrackingCode] = useState("");

  // Async & Inline Feedback State
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteResult, setQuoteResult] = useState<QuoteResult | null>(null);
  const [askForPrice, setAskForPrice] = useState<string | null>(null);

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
    changed();
  };
  const changed = () => {
    if (askForPrice) setAskForPrice(null);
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
          pickupPlaceKey: from.placeKey || undefined,
          dropoffPlaceKey: to.placeKey || undefined,
          weightKg: Math.max(0.1, Number(weightKg) || 1),
          serviceType,
        }),
      });
      const data = await res.json();
      if (res.ok && data.quote) {
        setQuoteResult(data.quote);
      } else if (res.ok && data.needsQuote) {
        setAskForPrice(data.message);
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
    router.push(storeUrl("/logistics/trackorder", { tracking: trackingCode.trim() }));
  };

  const handleProceedToBook = () => {
    // Kept for this visit only, so that addresses do not end up in the page's address.
    try {
      sessionStorage.setItem("logistics-draft", JSON.stringify({ from, to, weightKg, serviceType }));
    } catch { /* The form can be filled in again. */ }
    router.push(storeUrl("/logistics/book", { service: serviceType }));
  };

  const bookBaseUrl = storeUrl("/logistics/book");
  const contactUrl = storeUrl("/logistics/contact");
  const services = (info?.services || []).filter((s) => !s.moving);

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
                        Send Something{" "}
                        <span style={{ color: primaryColor }}>
                          Today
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
                  title: "The full price first",
                  desc: "You see every charge before you book",
                },
                {
                  icon: TruckIcon,
                  title: "Messages as it moves",
                  desc: "From pickup to handover",
                },
                {
                  icon: ShieldCheckIcon,
                  title: "Released by PIN",
                  desc: "Only the right person receives your parcel",
                },
              ].map((item, i) => (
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
                    <EditableElement targetId={`delivery.home.${sId}.points.${i}.title`} componentKey="BookingSection" elementKey={`points.${i}.title`} label={`Point ${i + 1} Title`} defaultValue={item.title}>
                      {(val) => <h3 className="text-xs sm:text-sm font-bold text-white">{val || item.title}</h3>}
                    </EditableElement>
                    <EditableElement targetId={`delivery.home.${sId}.points.${i}.desc`} componentKey="BookingSection" elementKey={`points.${i}.desc`} label={`Point ${i + 1} Text`} defaultValue={item.desc}>
                      {(val) => <p className="mt-0.5 text-xs text-slate-400 leading-snug">{val || item.desc}</p>}
                    </EditableElement>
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
                        <div className="space-y-1.5">
                          <label htmlFor="bk-from" className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Pick up from</label>
                          <AddressInput id="bk-from" slug={slug} value={from} onChange={(next) => { setFrom(next); changed(); }} required placeholder="Building, street, area" className="h-12 w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 text-xs sm:text-sm font-medium text-white placeholder:text-slate-500 focus:border-white/40 focus:outline-none" />
                        </div>
                        <div className="space-y-1.5">
                          <label htmlFor="bk-to" className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Deliver to</label>
                          <AddressInput id="bk-to" slug={slug} value={to} onChange={(next) => { setTo(next); changed(); }} required placeholder="Building, street, area" className="h-12 w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 text-xs sm:text-sm font-medium text-white placeholder:text-slate-500 focus:border-white/40 focus:outline-none" />
                        </div>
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
                              {services.length === 0 && <option value="STANDARD">Standard</option>}
                              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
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

                      {askForPrice && (
                        <div role="status" className="space-y-4 rounded-2xl border border-white/15 bg-slate-950/80 p-5">
                          <p className="text-sm text-slate-200">{askForPrice}</p>
                          <button type="button" onClick={handleProceedToBook} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-emerald-400">Ask for a price <ArrowRightIcon className="h-4 w-4" /></button>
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
                                Price, tax included
                              </p>
                              <p
                                className="mt-0.5 text-3xl sm:text-4xl font-black tabular-nums"
                                style={{ color: primaryColor }}
                              >
                                {money(quoteResult.total, quoteResult.currency)}
                              </p>
                            </div>

                            {(quoteResult as any).distanceSource === "COORDINATES" && <div className="flex gap-4 text-right">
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
                            </div>}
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
                          className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl px-6 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <span>
                            {loadingQuote
                              ? "Working out the price..."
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
                            Track a Shipment
                          </h3>
                          <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                            Enter the number from your confirmation to see where it is.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label
                          htmlFor="consignment-id"
                          className="block text-[11px] font-bold uppercase tracking-wider text-slate-400"
                        >
                          Tracking number
                        </label>
                        <input
                          id="consignment-id"
                          type="text"
                          value={trackingCode}
                          onChange={(e) => setTrackingCode(e.target.value)}
                          placeholder="TRK-"
                          className="h-12 w-full rounded-xl border border-white/15 bg-slate-950/80 px-4 text-sm sm:text-base font-mono font-bold tracking-widest text-white placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-600 outline-none transition-colors focus:border-white/40"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={!trackingCode.trim()}
                        className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl px-6 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ backgroundColor: primaryColor }}
                      >
                        <span>Track</span>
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
                          <h3 className="mt-1.5 text-lg sm:text-xl font-black text-white">
                            Talk to Us
                          </h3>
                          <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                            Regular runs, large loads or a question about a shipment: write to us and we will reply.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Link
                          href={contactUrl}
                          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-white/10"
                        >
                          <span>Write to us</span>
                        </Link>
                        <Link
                          href={bookBaseUrl}
                          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <span>Book a delivery</span>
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