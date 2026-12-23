'use client';

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { 
  ChevronDownIcon,
  ArrowRightIcon,
  XMarkIcon,
  SparklesIcon,
  ShieldCheckIcon,
  ClockIcon
} from "@heroicons/react/24/outline";
import { HeroSlide, MarketListingForm } from "@/types/typings";
import { EditableElement, useEditableContent } from "@/contexts/EditableContentContext";
import { useStoreContext } from "@/contexts/StoreContext";

import SlotPicker from "@/components/site/services/SlotPicker";
import { formatMoney, localDate } from "@/components/site/services/useServiceBooking";
import bannerLaundry from "@/assets/homebanner.png";

export default function HeroSection({
  storeFormData,
  heroSlides,
  marketplaceListings,
}: {
  storeFormData: any;
  heroSlides?: HeroSlide[];
  marketplaceListings?: MarketListingForm[] | null;
}) {
  const router = useRouter();
  const { buildUrl } = useEditableContent();
  const { storeFormData: contextStoreFormData } = useStoreContext();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // --- Theme & Fallback Orchestration ---
  const defaultStoreData = {
    slug: "your-business",
    name: "Your Life.",
    description: "Effortless solutions for your everyday needs.",
    themeSettings: { primaryColor: "#43A047", secondaryColor: "#FFB300" },
    storeCategories: [
      { id: "cat1", name: "Washing & Laundry", shortDescription: "Fresh clothes, clean delivery.", banner: bannerLaundry.src, slug: "laundry" },
    ],
  };

  const currentStoreData = storeFormData || contextStoreFormData || defaultStoreData;
  const { slug, name, description, themeSettings } = currentStoreData;
  const currency = currentStoreData?.currency || "KES";
  const primaryColor = themeSettings?.primaryColor ?? "#4CAF50"; 
  const secondaryColor = themeSettings?.secondaryColor ?? "#FFC107"; 

  const firstSlide: Partial<HeroSlide> = heroSlides?.[0] || {
    headline: name,
    subline: "Simplified.",
    badgeText: description,
    ctaText: "Book Your Session",
  };

  // Only services this business is taking bookings for.
  const verifiedListings: MarketListingForm[] = (
    marketplaceListings?.length ? marketplaceListings : currentStoreData?.marketplaceListings || []
  ).filter((l: any) => l?.isAvailable !== false);
  const imageOf = (l: any) => l?.images?.[0]?.url || (typeof l?.images?.[0] === "string" ? l.images[0] : "");
  // The business's own picture: the slide's, else one from its services. With neither, its brand colours.
  const heroImage =
    firstSlide.productImageUrl || firstSlide.imageUrl || verifiedListings.map(imageOf).find(Boolean) || "";
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [slot, setSlot] = useState({ date: localDate(), time: "", staffId: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (verifiedListings.length > 0 && !selectedServiceId) {
      setSelectedServiceId(String(verifiedListings[0].id));
    }
  }, [verifiedListings, selectedServiceId]);

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const currentService = verifiedListings.find(item => String(item.id) === selectedServiceId);
    if (!currentService) {
      setError("Please choose a service.");
      return;
    }
    if (!slot.date || !slot.time) {
      setError("Please choose a date and time.");
      return;
    }

    setLoading(true);
    router.push(
      buildUrl("/service-provider/checkout", {
        listingId: String(currentService.id),
        date: slot.date,
        timeSlot: slot.time,
        ...(slot.staffId ? { staffId: slot.staffId } : {}),
      })
    );
  };

  // --- Unified Animation Presets ---
  const slideInRight = {
    hidden: { x: "100%" },
    visible: { x: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] } },
    exit: { x: "100%", transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } }
  };

  const fadeOverlay = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.4 } },
    exit: { opacity: 0, transition: { duration: 0.3 } }
  };

  return (
    <section className="relative w-full min-h-screen flex flex-col items-stretch overflow-hidden bg-gray-50 text-gray-900 font-sans">
      
      {/* Structural Geometry Accents */}
      <div
        className="absolute top-0 right-0 w-[60%] h-full hidden lg:block pointer-events-none z-0"
        style={{
          background: `linear-gradient(145deg, ${primaryColor}0d 0%, ${secondaryColor}1a 100%)`, 
          clipPath: "polygon(25% 0%, 100% 0%, 100% 100%, 0% 100%)",
        }}
      />

      <div className="relative z-10 w-full min-h-screen flex flex-col lg:flex-row items-stretch">
        
        {/* Left Side: Editorial Image Block */}
        <div className="relative w-full lg:w-1/2 min-h-[45vh] lg:min-h-screen flex items-center justify-center overflow-hidden">
          <EditableElement
            targetId="services.home.hero.imageUrl"
            componentKey="HeroSection"
            elementKey="imageUrl"
            label="Hero Image"
            type="image"
            defaultValue={heroImage}
            className="absolute inset-0 w-full h-full"
          >
            {(val) => (
              <motion.div
                initial={{ scale: 1.08, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 bg-cover bg-center"
                style={{
                  backgroundImage: val || heroImage ? `url("${val || heroImage}")` : `linear-gradient(145deg, ${primaryColor}, ${secondaryColor})`,
                }}
              >
                {/* Soft Contrast Shading Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-black/10 mix-blend-multiply" />
                <div className="absolute inset-0 bg-radial-gradient" style={{ background: 'radial-gradient(circle at 50% 50%, transparent 50%, rgba(0,0,0,0.2) 100%)' }} />
              </motion.div>
            )}
          </EditableElement>
          
          {/* Subtle Frame Border Lines */}
          <div className="absolute inset-6 border border-white/10 pointer-events-none hidden sm:block" />
        </div>

        {/* Right Side: Typographic Hero Pane */}
        <div className="relative w-full lg:w-1/2 p-6 sm:p-12 lg:p-24 flex flex-col justify-center text-center lg:text-left z-10">
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl mx-auto lg:mx-0 flex flex-col items-center lg:items-start"
          >
            {/* Interactive Concept Sub-Badge */}
            <div className="mb-6 flex items-center gap-2 px-3 py-1.5 rounded-full bg-white shadow-sm border border-gray-100 text-xs font-bold uppercase tracking-widest text-gray-700">
              <SparklesIcon className="h-3.5 w-3.5" style={{ color: primaryColor }} />
              <EditableElement
                targetId="services.home.hero.badgeText"
                componentKey="HeroSection"
                elementKey="badgeText"
                label="Badge Text"
                defaultValue={firstSlide.badgeText || description}
                inline
              >
                {(val) => <span>{val}</span>}
              </EditableElement>
            </div>

            {/* Dynamic Headline Composition */}
            <EditableElement
              targetId="services.home.hero.headline"
              componentKey="HeroSection"
              elementKey="headline"
              label="Headline"
              defaultValue={firstSlide.headline}
            >
              {(val) => {
                const hl = typeof val === "string" ? val : (firstSlide.headline || "");
                const firstWord = hl.split(" ")[0] || "";
                const restWords = hl.split(" ").slice(1).join(" ");
                return (
                  <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black leading-[0.95] tracking-tight text-gray-900 uppercase">
                    {firstWord} <br />
                    <span className="font-light italic lowercase tracking-normal" style={{ color: primaryColor }}>
                      {restWords || "Redefined."}
                    </span>
                  </h1>
                );
              }}
            </EditableElement>

            {/* Narrative Sub-Description */}
            <EditableElement
              targetId="services.home.hero.subline"
              componentKey="HeroSection"
              elementKey="subline"
              label="Subline"
              defaultValue={firstSlide.subline || "Experience customized operational perfection built cleanly around your custom calendar framework."}
            >
              {(val) => (
                <p className="mt-6 text-lg sm:text-xl font-normal text-gray-600 leading-relaxed max-w-md">
                  {val}
                </p>
              )}
            </EditableElement>

            {/* Cinematic Interaction Trigger Button */}
            <div className="mt-10 w-full sm:w-auto">
              <motion.button
                onClick={() =>
                  verifiedListings.length > 0 ? setIsDrawerOpen(true) : router.push(buildUrl("/service-provider/contact"))
                }
                className="group relative w-full sm:w-auto px-10 py-5 overflow-hidden rounded-xl font-bold tracking-widest text-xs uppercase shadow-xl transition-all duration-300"
                style={{ backgroundColor: primaryColor, color: "#fff" }}
                whileHover={{ scale: 1.03, boxShadow: `0 20px 35px -10px ${primaryColor}50` }}
                whileTap={{ scale: 0.98 }}
              >
                <EditableElement
                  targetId="services.home.hero.ctaText"
                  componentKey="HeroSection"
                  elementKey="ctaText"
                  label="Button Text"
                  defaultValue={firstSlide.ctaText || "Secure Your Session"}
                  inline
                >
                  {(val) => (
                    <span className="relative z-10 flex items-center justify-center gap-3">
                      {val} 
                      <ArrowRightIcon className="h-4 w-4 transform transition-transform duration-300 group-hover:translate-x-2" />
                    </span>
                  )}
                </EditableElement>
                {/* Micro Glare Shimmer Track Effect */}
                <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-1000 ease-out" />
              </motion.button>
            </div>

            {/* Premium Micro-Trust Verification Grid */}
            <div className="mt-16 w-full pt-8 border-t border-gray-200/60 grid grid-cols-3 gap-4 text-left">
              <div className="flex flex-col gap-1">
                <ShieldCheckIcon className="h-5 w-5 text-gray-400" />
                <EditableElement targetId="services.home.hero.trust1Title" componentKey="HeroSection" elementKey="trust1Title" label="Point 1 Title" defaultValue="Real times" inline>
                  {(val) => <span className="text-sm font-bold text-gray-900 mt-1">{val}</span>}
                </EditableElement>
                <EditableElement targetId="services.home.hero.trust1Text" componentKey="HeroSection" elementKey="trust1Text" label="Point 1 Text" defaultValue="See what is free and book it" inline>
                  {(val) => <span className="text-xs text-gray-600">{val}</span>}
                </EditableElement>
              </div>
              <div className="flex flex-col gap-1">
                <ClockIcon className="h-5 w-5 text-gray-400" />
                <EditableElement targetId="services.home.hero.trust2Title" componentKey="HeroSection" elementKey="trust2Title" label="Point 2 Title" defaultValue="Flexible" inline>
                  {(val) => <span className="text-sm font-bold text-gray-900 mt-1">{val}</span>}
                </EditableElement>
                <EditableElement targetId="services.home.hero.trust2Text" componentKey="HeroSection" elementKey="trust2Text" label="Point 2 Text" defaultValue="Change your booking online" inline>
                  {(val) => <span className="text-xs text-gray-600">{val}</span>}
                </EditableElement>
              </div>
              <div className="flex flex-col gap-1">
                <div className="h-5 w-5 flex items-center justify-center text-xs font-mono font-bold bg-gray-200 text-gray-700 rounded-full scale-90 -ml-1">★</div>
                <EditableElement targetId="services.home.hero.trust3Title" componentKey="HeroSection" elementKey="trust3Title" label="Point 3 Title" defaultValue="Clear prices" inline>
                  {(val) => <span className="text-sm font-bold text-gray-900 mt-1">{val}</span>}
                </EditableElement>
                <EditableElement targetId="services.home.hero.trust3Text" componentKey="HeroSection" elementKey="trust3Text" label="Point 3 Text" defaultValue="Know the cost before you book" inline>
                  {(val) => <span className="text-xs text-gray-600">{val}</span>}
                </EditableElement>
              </div>
            </div>

          </motion.div>
        </div>
      </div>

      {/* Embedded Booking Context Side-Drawer System Layout */}
      <AnimatePresence>
        {isDrawerOpen && (
          <>
            {/* Dimmed Overlay Matte Layer */}
            <motion.div
              variants={fadeOverlay}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 bg-black/30 backdrop-blur-md z-40"
            />

            {/* Slide-out Context Form Container Workspace */}
            <motion.div
              variants={slideInRight}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="fixed top-0 right-0 h-full w-full max-w-lg bg-white shadow-2xl z-50 flex flex-col p-6 sm:p-10 border-l border-gray-100"
            >
              {/* Header Configuration Panel */}
              <div className="flex items-center justify-between pb-6 border-b border-gray-100">
                <div>
                  <h3 className="text-2xl font-black uppercase tracking-tight text-gray-900">Book an appointment</h3>
                </div>
                <button 
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Close"
                  className="p-2 rounded-full hover:bg-gray-50 transition-colors text-gray-400 hover:text-gray-900"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {/* Form Input Scrolling Environment Panel */}
              <form onSubmit={handleBookingSubmit} className="flex-1 overflow-y-auto py-8 space-y-8 pr-1 select-none">
                
                {/* Dynamic Selection Input Matrix Column */}
                <div className="group">
                  <label className="block text-xs font-bold uppercase tracking-widest text-gray-400 mb-2.5">
                    Service
                  </label>
                  {verifiedListings.length > 0 ? (
                    <div className="relative flex items-center border-b-2 border-gray-100 group-focus-within:border-gray-900 transition-colors pb-2">
                      <select
                        value={selectedServiceId}
                        aria-label="Service"
                        onChange={(e) => {
                          setSelectedServiceId(e.target.value);
                          setSlot((s) => ({ ...s, time: "" }));
                        }}
                        className="bg-transparent w-full text-gray-900 outline-none cursor-pointer text-base font-semibold appearance-none pr-8"
                      >
                        {verifiedListings.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name} — {formatMoney(service.finalPrice || service.sellingPrice || 0, currency)}
                          </option>
                        ))}
                      </select>
                      <ChevronDownIcon className="absolute right-0 h-4 w-4 pointer-events-none text-gray-400" />
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 border-b-2 border-gray-100 pb-2">
                      General Session (No specific services listed yet)
                    </p>
                  )}
                </div>

                <SlotPicker
                  companyId={currentStoreData?.id}
                  serviceId={selectedServiceId || undefined}
                  date={slot.date}
                  time={slot.time}
                  staffId={slot.staffId}
                  allowStaff
                  primaryColor={primaryColor}
                  onChange={(next) => {
                    setError("");
                    setSlot((s) => ({ ...s, ...next }));
                  }}
                />

                {/* Validation Response Overlay Block */}
                {error && (
                  <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-xs font-bold text-red-500 bg-red-50 p-3 rounded-lg">
                    {error}
                  </motion.p>
                )}
              </form>

              {/* Sticky Action Dynamic Execution Area */}
              <div className="pt-4 border-t border-gray-100 bg-white">
                <button
                  type="submit"
                  onClick={handleBookingSubmit}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 py-4 rounded-xl text-white font-bold text-sm uppercase tracking-widest shadow-lg transition-all duration-300 hover:shadow-xl disabled:opacity-70 disabled:cursor-not-allowed"
                  style={{ backgroundColor: primaryColor }}
                >
                  {loading ? (
                    <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      Continue to checkout <ArrowRightIcon className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>

            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Decorative Interactive Page Navigation Element */}
      <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 text-gray-300 animate-bounce hidden lg:block pointer-events-none z-0">
        <ChevronDownIcon className="w-6 h-6" />
      </div>

    </section>
  );
}