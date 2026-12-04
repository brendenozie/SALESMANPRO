"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { calculateTravelBookingPrice } from '@/lib/travel/travelPricing';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { 
  MapIcon, 
  SunIcon, 
  UserGroupIcon, 
  SparklesIcon,
  CalendarDaysIcon,
  MapPinIcon,
  CameraIcon,
  HeartIcon,
  ShareIcon,
  CloudIcon,
  GlobeAltIcon
} from '@heroicons/react/24/outline';
import { StarIcon as StarSolid } from '@heroicons/react/24/solid';
import WhatsAppInquiry from '@/components/site/layouts/EcommerceLayout/body/components/WhatsAppInquiry';

const loader = ({ src }: { src: string }) => src;

export default function TravelDestinationView({ destination, product, storeFormData }: any) {
  const params = useParams();
  const slug = (params?.slug as string) || '';
  const item = product || destination || {};
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#0ea5e9';
  const [activeTab, setActiveTab] = useState('Itinerary');
  const [livePkg, setLivePkg] = useState<any>(item);
  const [selectedDepartureId, setSelectedDepartureId] = useState<string>('');
  const [adultsCount, setAdultsCount] = useState<number>(1);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [contactName, setContactName] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<{ bookingRef?: string } | null>(null);

  useEffect(() => {
    if (!slug || !item?.id) return;
    let cancelled = false;
    fetch(`/api/site/${encodeURIComponent(slug)}/travel/packages?trackViewId=${encodeURIComponent(item.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.success || !Array.isArray(json?.data)) return;
        const matched = json.data.find((p: any) => p.id === item.id);
        if (matched) {
          setLivePkg(matched);
          if (Array.isArray(matched.departures) && matched.departures.length > 0) {
            const firstOpen = matched.departures.find((d: any) => d.status === 'OPEN');
            if (firstOpen) setSelectedDepartureId(firstOpen.id);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, item?.id]);

  const departures: any[] = Array.isArray(livePkg?.departures) ? livePkg.departures : [];
  const selectedDeparture = departures.find((d) => d.id === selectedDepartureId);
  const currency = livePkg?.currency || 'KES';

  const priceBreakdown = useMemo(() => {
    return calculateTravelBookingPrice({
      baseAdultPrice: Number(livePkg?.price ?? item?.finalPrice ?? item?.sellingPrice ?? 0),
      baseChildPrice: livePkg?.childPrice ?? null,
      departurePriceOverride: selectedDeparture?.priceOverride ?? null,
      seasonalPricing: livePkg?.seasonalPricing,
      groupDiscounts: livePkg?.groupDiscounts,
      supplierCostPerTraveler: livePkg?.supplierCost ?? 0,
      adultsCount,
      childrenCount,
      travelDate: selectedDeparture?.departureDate || customStartDate || new Date(),
    });
  }, [livePkg, item, selectedDeparture, adultsCount, childrenCount, customStartDate]);

  const handleBookNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug || !livePkg?.id || bookingSubmitting) return;
    setBookingSubmitting(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/travel/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tourPackageId: livePkg.id,
          departureId: selectedDepartureId || null,
          startDate: selectedDeparture?.departureDate || customStartDate || undefined,
          adultsCount,
          childrenCount,
          contactName,
          contactEmail,
          contactPhone,
          paymentOption: 'PAY_LATER',
          paymentMethod: 'PAY_LATER',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || 'Booking request failed');
      }
      setBookingResult({ bookingRef: json.data?.bookingRef });
      toast.success('Reservation submitted! Reference: ' + (json.data?.bookingRef || 'Confirmed'));
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit reservation');
    } finally {
      setBookingSubmitting(false);
    }
  };

  // Mock Travel Data
  const tripSpecs = [
    { label: 'Duration', value: '8 Days', icon: <CalendarDaysIcon className="w-5 h-5" /> },
    { label: 'Group Size', value: 'Max 12', icon: <UserGroupIcon className="w-5 h-5" /> },
    { label: 'Difficulty', value: 'Moderate', icon: <MapIcon className="w-5 h-5" /> },
    { label: 'Best Time', value: 'June - Oct', icon: <SunIcon className="w-5 h-5" /> },
  ];

  const itinerary = [
    { day: '01', title: 'Arrival & Sunset Safari', desc: 'Touch down and head straight into the wild for a golden hour drive.' },
    { day: '02', title: 'The Great Migration', desc: 'Witness the breathtaking movement of wildlife across the plains.' },
    { day: '03', title: 'Cultural Immersion', desc: 'A private visit to a local community to learn ancient traditions.' },
  ];

  return (
    <div className="min-h-screen bg-[#FDFDFD] dark:bg-[#050505] selection:bg-emerald-100">
      
      {/* --- IMMERSIVE PANORAMIC HERO --- */}
      <section className="relative h-[80vh] w-full overflow-hidden">
        <motion.div 
          initial={{ scale: 1.1 }}
          animate={{ scale: 1 }}
          transition={{ duration: 10, repeat: Infinity, repeatType: "reverse" }}
          className="absolute inset-0"
        >
          <Image
            src={destination?.imageUrl || 'https://images.unsplash.com/photo-1516426122078-c23e76319801?q=80&w=1600'}
            alt="Destination Backdrop"
            fill
            className="object-cover brightness-90"
            loader={loader}
            priority
          />
        </motion.div>
        
        {/* Gradients for UI readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-[#FDFDFD] dark:to-[#050505]" />
        
        {/* Hero Content Overlay */}
        <div className="absolute inset-0 flex flex-col justify-end px-6 lg:px-20 pb-20 max-w-7xl mx-auto">
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.5 }}
          >
            <div className="flex items-center gap-2 mb-6 text-white/90">
              <MapPinIcon className="w-5 h-5 text-emerald-400" />
              <span className="text-sm font-black uppercase tracking-[0.3em]">Maasai Mara, Kenya</span>
            </div>
            
            <h1 className="text-6xl lg:text-[100px] font-serif font-bold text-white leading-none mb-10 drop-shadow-2xl">
              {destination?.name || "The Great Wildebeest Migration"}
            </h1>

            <div className="flex flex-wrap items-center gap-6">
              <button className="h-16 px-10 rounded-full bg-white text-slate-900 font-black uppercase text-[10px] tracking-[0.2em] shadow-2xl hover:bg-emerald-50 transition-all">
                Check Availability
              </button>
              <button className="w-16 h-16 rounded-full border border-white/30 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/20 transition-all">
                <CameraIcon className="w-6 h-6" />
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* --- TRIP PULSE BAR --- */}
      <section className="relative z-10 -mt-12 px-6 lg:px-20">
        <div className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-white dark:bg-zinc-900 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-zinc-800">
          {tripSpecs.map((s, i) => (
            <div key={i} className="flex items-center gap-5 p-6 rounded-3xl hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors">
              <div className="text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-2xl">{s.icon}</div>
              <div>
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-0.5">{s.label}</p>
                <p className="text-sm font-bold dark:text-white">{s.value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* --- EXPLORATION GRID --- */}
      <main className="max-w-7xl mx-auto px-6 lg:px-20 py-32 grid lg:grid-cols-12 gap-20">
        
        {/* Left: The Experience */}
        <div className="lg:col-span-8">
          <section className="mb-20">
            <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-emerald-600 mb-6">The Essence</h2>
            <p className="text-3xl lg:text-4xl font-serif font-bold dark:text-white leading-tight mb-8">
              "Witness nature's most spectacular theatre under the endless African sky."
            </p>
            <p className="text-xl text-slate-500 dark:text-zinc-400 font-light leading-relaxed">
              {destination?.description || "This isn't just a safari; it's a soul-stirring encounter with the raw rhythm of the earth. From the thunderous hooves across the Mara River to the silent gaze of a leopard in the acacia, every moment is etched in memory."}
            </p>
          </section>

          {/* Interactive Itinerary Tabs */}
          <section>
            <div className="flex gap-10 border-b border-slate-100 dark:border-zinc-900 mb-12">
              {['Itinerary', 'What to Pack', 'Reviews'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`pb-4 text-[10px] font-black uppercase tracking-[0.3em] transition-all relative ${
                    activeTab === tab ? 'text-slate-900 dark:text-white' : 'text-slate-400'
                  }`}
                >
                  {tab}
                  {activeTab === tab && (
                    <motion.div layoutId="tabUnderline" className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-500 rounded-full" />
                  )}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-12"
              >
                {activeTab === 'Itinerary' && itinerary.map((item, i) => (
                  <div key={i} className="flex gap-8 group">
                    <span className="text-4xl font-serif font-bold text-slate-200 dark:text-zinc-800 group-hover:text-emerald-500 transition-colors">
                      {item.day}
                    </span>
                    <div>
                      <h4 className="text-xl font-bold dark:text-white mb-2">{item.title}</h4>
                      <p className="text-slate-500 dark:text-zinc-400 font-light">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </section>
        </div>

        {/* Right: Booking & Sustainability */}
        <aside className="lg:col-span-4">
          <div className="sticky top-32 space-y-8">
            <div className="p-8 bg-white dark:bg-zinc-900 rounded-[2.5rem] border border-slate-100 dark:border-zinc-800 shadow-2xl">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                    {priceBreakdown.appliedSeasonLabel ? `${priceBreakdown.appliedSeasonLabel} Rate` : 'Price per adult'}
                  </p>
                  <h3 className="text-3xl font-black dark:text-white">
                    {currency} {priceBreakdown.adultUnitPrice.toLocaleString()}
                  </h3>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1 rounded-lg text-emerald-600 text-xs font-bold">
                  {livePkg?.duration || 'All Inclusive'}
                </div>
              </div>

              {bookingResult ? (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 mb-4 space-y-2">
                  <p className="font-bold">Reservation Received!</p>
                  <p className="text-xs">Reference: <strong>{bookingResult.bookingRef || 'Pending'}</strong></p>
                  <Link
                    href={slug ? `/site/${slug}/me/travel` : '/me/travel'}
                    className="inline-flex items-center text-xs font-bold text-emerald-700 dark:text-emerald-300 underline hover:no-underline"
                  >
                    View My Bookings →
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleBookNow} className="space-y-3 mb-4">
                  {departures.length > 0 ? (
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Departure Date</label>
                      <select
                        value={selectedDepartureId}
                        onChange={(e) => setSelectedDepartureId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs dark:text-white"
                      >
                        {departures.map((d) => (
                          <option key={d.id} value={d.id} disabled={d.status !== 'OPEN'}>
                            {new Date(d.departureDate).toLocaleDateString()} ({d.remainingSeats ?? Math.max(0, d.totalCapacity - d.bookedSeats)} seats left)
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Preferred Start Date</label>
                      <input
                        type="date"
                        value={customStartDate}
                        onChange={(e) => setCustomStartDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs dark:text-white"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Adults</label>
                      <input
                        type="number"
                        min={1}
                        value={adultsCount}
                        onChange={(e) => setAdultsCount(Math.max(1, parseInt(e.target.value || '1', 10)))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Children</label>
                      <input
                        type="number"
                        min={0}
                        value={childrenCount}
                        onChange={(e) => setChildrenCount(Math.max(0, parseInt(e.target.value || '0', 10)))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs dark:text-white"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs dark:text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      required
                      placeholder="Email *"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs dark:text-white"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Phone *"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs dark:text-white"
                    />
                  </div>

                  {/* Live Price Breakdown */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/70 border border-slate-200/70 dark:border-zinc-700 text-xs space-y-1">
                    <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                      <span>Subtotal ({adultsCount + childrenCount} guests)</span>
                      <span>{currency} {priceBreakdown.subtotal.toLocaleString()}</span>
                    </div>
                    {priceBreakdown.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                        <span>Group Discount ({priceBreakdown.discountPercent}%)</span>
                        <span>- {currency} {priceBreakdown.discountAmount.toLocaleString()}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-black text-slate-900 dark:text-white pt-1 border-t border-slate-200 dark:border-zinc-700">
                      <span>Total</span>
                      <span>{currency} {priceBreakdown.totalPrice.toLocaleString()}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={bookingSubmitting}
                    className="w-full h-12 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black uppercase text-[10px] tracking-[0.2em] shadow-xl hover:scale-[1.01] transition-all disabled:opacity-50"
                  >
                    {bookingSubmitting ? 'Submitting...' : 'Confirm Reservation'}
                  </button>
                </form>
              )}
              
              <div className="flex gap-4">
                <button className="flex-1 py-4 rounded-xl border border-slate-100 dark:border-zinc-800 flex items-center justify-center gap-2 text-[10px] font-black uppercase text-slate-400">
                  <HeartIcon className="w-4 h-4" /> Wishlist
                </button>
                <button className="flex-1 py-4 rounded-xl border border-slate-100 dark:border-zinc-800 flex items-center justify-center gap-2 text-[10px] font-black uppercase text-slate-400">
                  <ShareIcon className="w-4 h-4" /> Share
                </button>
              </div>

              <div className="mt-8 pt-8 border-t border-slate-50 dark:border-zinc-800">
                 <div className="flex items-center gap-3 mb-4">
                    <CloudIcon className="w-5 h-5 text-blue-400" />
                    <span className="text-xs font-bold dark:text-white">Eco-Certified Expedition</span>
                 </div>
                 <p className="text-[10px] text-slate-400 leading-relaxed font-medium uppercase tracking-widest">
                   10% of your booking goes directly to community conservancy projects.
                 </p>
              </div>
            </div>

            {/* Travel Insight Card */}
            <div className="p-8 rounded-[2.5rem] bg-indigo-900 text-white relative overflow-hidden group">
               <div className="relative z-10">
                 <GlobeAltIcon className="w-10 h-10 mb-4 opacity-50 group-hover:rotate-12 transition-transform" />
                 <h5 className="text-lg font-bold mb-2">Travel Expert Tip</h5>
                 <p className="text-xs opacity-70 leading-relaxed font-light italic">"Bring a warm layer for the early morning drives; the savannah breeze is crisp before the sun takes hold."</p>
               </div>
               <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-white/5 rounded-full blur-3xl" />
            </div>
          </div>
        </aside>
      </main>
      
                {/* <WhatsAppInquiry 
                  productName={destination.name}
                  productPrice={destination.finalPrice || destination.sellingPrice || 0}
                  productUrl={window.location.href}
                  phoneNumber = "254712345678"
                /> */}
    </div>
  );
}