'use client';

import React, { useState, useMemo } from 'react';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import {
  CalendarDaysIcon,
  MapPinIcon,
  TicketIcon,
  ShareIcon,
  CheckIcon,
  HeartIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { PlayIcon, HeartIcon as HeartSolidIcon, FireIcon } from '@heroicons/react/24/solid';
import { motion, AnimatePresence } from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import Link from 'next/link';
import Image from 'next/image';
import { resolveProductMedia } from '@/lib/product-media-resolver';

interface EventCardProps {
  event: any;
  index?: number;
}

const FALLBACK_IMAGE_URL = 'https://via.placeholder.com/600x400';

// Custom WhatsApp Icon for booking/inquiries
const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const EventCard: React.FC<EventCardProps> = ({ event, index = 0 }) => {
  const { storeFormData } = useStoreContext();
  const [isSaved, setIsSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  // Dynamic store brand color
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#10b981';
  const eventUrl = getTenantProductPublicUrl('/events/products', event);

  // Parse Date & Relative Day Indicator
  const { monthStr, dayStr, weekdayStr, relativeBadge } = useMemo(() => {
    const rawDate = event.date || event.startDateTime;
    const d = rawDate ? new Date(rawDate) : new Date();
    const validDate = isNaN(d.getTime()) ? new Date() : d;

    const now = new Date();
    const diffDays = Math.ceil((validDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    let badge: string | null = null;
    if (diffDays === 0) badge = 'Happening Today';
    else if (diffDays === 1) badge = 'Tomorrow';

    return {
      monthStr: validDate.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
      dayStr: validDate.getDate(),
      weekdayStr: validDate.toLocaleString('en-US', { weekday: 'short' }),
      relativeBadge: badge,
    };
  }, [event.date, event.startDateTime]);

  // WhatsApp Config
  const whatsappNumber = `${storeFormData?.contactPhone || '254732771353'}`;
  const message = encodeURIComponent(
    `Hi! I'm interested in getting tickets / more details for the upcoming event: "${event.name}". Could you provide availability details?`
  );
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${message}`;

  // Availability & Pricing Logic
  const isSoldOut = event.ticketsAvailable === 0 || event.isSoldOut;
  const isLowStock =
    !isSoldOut && typeof event.ticketsAvailable === 'number' && event.ticketsAvailable <= 15;
  const isFree = !event.finalPrice || event.finalPrice === 0;
  const hasDiscount =
    !isFree && event.originalPrice && Number(event.originalPrice) > Number(event.finalPrice);

  // Unified Media Resolution
  const media = resolveProductMedia(event);
  const displayImage = media.thumbnailUrl || media.originalUrl || FALLBACK_IMAGE_URL;

  // Native Share / Copy Handler
  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${eventUrl}` : eventUrl;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: event.name,
          text: `Check out ${event.name} at ${event.location || 'this upcoming event'}!`,
          url: fullUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported; fall back to clipboard
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.45,
        delay: Math.min(index * 0.08, 0.35),
        ease: [0.22, 1, 0.36, 1],
      }}
      style={{ '--brand-color': primaryColor } as React.CSSProperties}
      className="group relative flex flex-col bg-white dark:bg-zinc-900/95 rounded-[2.25rem] border border-zinc-200/80 dark:border-zinc-800/90 shadow-sm hover:shadow-2xl hover:shadow-zinc-950/10 dark:hover:shadow-black/40 hover:-translate-y-1.5 transition-all duration-300 overflow-hidden"
    >
      {/* ==== TOP MEDIA STAGE ==== */}
      <div className="p-3 pb-0">
        <div className="relative aspect-[16/10] w-full rounded-[1.65rem] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
          <Link href={eventUrl} className="block w-full h-full">
            <Image
              decoding="async"
              src={displayImage}
              alt={event.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              placeholder={media.blurDataUrl ? 'blur' : 'empty'}
              blurDataURL={media.blurDataUrl || undefined}
              className={`object-cover transition-transform duration-700 ease-out group-hover:scale-105 ${
                isSoldOut ? 'grayscale opacity-75' : ''
              }`}
            />

            {/* Subtle Bottom Vignette for Pill Readability */}
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/65 via-zinc-950/10 to-transparent opacity-80 group-hover:opacity-95 transition-opacity duration-300" />

            {/* Hover Action Pill */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 transition-all duration-300 bg-white/95 dark:bg-zinc-950/90 backdrop-blur-md text-zinc-900 dark:text-white px-5 py-2.5 rounded-full font-black text-[10px] uppercase tracking-widest shadow-2xl border border-white/20">
                Explore Event
              </div>
            </div>
          </Link>

          {/* Top-Left: Calendar Date Badge */}
          <div className="absolute top-3.5 left-3.5 flex flex-col items-center justify-center bg-white/95 dark:bg-zinc-950/90 backdrop-blur-md shadow-lg rounded-2xl overflow-hidden min-w-[52px] border border-black/5 dark:border-white/10">
            <span
              style={{ backgroundColor: primaryColor }}
              className="w-full py-1 text-[9px] font-black tracking-widest text-white uppercase text-center leading-none"
            >
              {monthStr}
            </span>
            <span className="text-lg font-mono font-black text-zinc-900 dark:text-white py-1.5 leading-none">
              {dayStr}
            </span>
          </div>

          {/* Top-Right: Quick Action Buttons (Share & Save) */}
          <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share event"
              className="relative p-2 rounded-full bg-zinc-950/55 hover:bg-zinc-950/80 backdrop-blur-md text-white border border-white/15 transition-all active:scale-90 cursor-pointer"
              title="Share Event"
            >
              {copied ? (
                <CheckIcon className="w-4 h-4 text-emerald-400" />
              ) : (
                <ShareIcon className="w-4 h-4" />
              )}
              <AnimatePresence>
                {copied && (
                  <motion.span
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute -bottom-8 right-0 bg-zinc-900 text-white text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap shadow-lg"
                  >
                    Link Copied!
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsSaved((prev) => !prev);
              }}
              aria-label={isSaved ? 'Remove from saved events' : 'Save event'}
              className="p-2 rounded-full bg-zinc-950/55 hover:bg-zinc-950/80 backdrop-blur-md text-white border border-white/15 transition-all active:scale-90 cursor-pointer"
              title={isSaved ? 'Saved' : 'Save Event'}
            >
              {isSaved ? (
                <HeartSolidIcon className="w-4 h-4 text-rose-500" />
              ) : (
                <HeartIcon className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Bottom-Left: Category & Video Badges */}
          <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-1.5 flex-wrap">
              {event.category && (
                <span className="bg-zinc-950/75 backdrop-blur-md text-white text-[9px] font-bold tracking-widest uppercase px-2.5 py-1 rounded-lg border border-white/15">
                  {event.category}
                </span>
              )}

              {relativeBadge && !isSoldOut && (
                <span className="inline-flex items-center gap-1 bg-amber-500/95 text-zinc-950 text-[9px] font-black tracking-wider uppercase px-2.5 py-1 rounded-lg shadow">
                  <SparklesIcon className="w-3 h-3" />
                  {relativeBadge}
                </span>
              )}
            </div>

            {media.hasVideo && (
              <div className="flex items-center gap-1 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-full text-white text-[9px] font-bold tracking-wider uppercase border border-white/20 shrink-0">
                <PlayIcon className="w-3 h-3 text-rose-500" />
                <span>Preview</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ==== EVENT DETAILS BODY ==== */}
      <div className="flex flex-col flex-grow px-5 pt-4 pb-3">
        {/* Title */}
        <Link href={eventUrl} className="block mb-3">
          <h3 className="text-lg sm:text-xl font-black text-zinc-950 dark:text-white tracking-tight leading-snug group-hover:text-[var(--brand-color)] transition-colors line-clamp-2">
            {event.name}
          </h3>
        </Link>

        {/* Date/Time & Venue Metadata */}
        <div className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400 font-medium">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-300 shrink-0">
              <CalendarDaysIcon className="w-3.5 h-3.5" />
            </div>
            <span className="truncate">
              {weekdayStr}, {monthStr} {dayStr} • {event.timeString || '7:00 PM'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-300 shrink-0">
              <MapPinIcon className="w-3.5 h-3.5" />
            </div>
            <span className="truncate font-semibold text-zinc-700 dark:text-zinc-300">
              {event.location || 'Virtual / Online'}
            </span>
          </div>
        </div>
      </div>

      {/* ==== TICKET PERFORATION DIVIDER ==== */}
      <div className="relative flex items-center my-1">
        {/* Left Ticket Notch */}
        <div className="w-4 h-7 -ml-2 rounded-r-full bg-zinc-50 dark:bg-zinc-950 border-y border-r border-zinc-200/80 dark:border-zinc-800/90" />
        {/* Dashed Tear Line */}
        <div className="flex-1 border-t-2 border-dashed border-zinc-200/80 dark:border-zinc-800 mx-2" />
        {/* Right Ticket Notch */}
        <div className="w-4 h-7 -mr-2 rounded-l-full bg-zinc-50 dark:bg-zinc-950 border-y border-l border-zinc-200/80 dark:border-zinc-800/90" />
      </div>

      {/* ==== TICKET STUB FOOTER (Pricing & Conversion) ==== */}
      <div className="px-5 pt-2 pb-5 mt-auto">
        {/* Scarcity Callout */}
        {isLowStock && (
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400 mb-2.5">
            <FireIcon className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span>Only {event.ticketsAvailable} tickets left!</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          {/* Price Stack */}
          <div className="flex flex-col shrink-0">
            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">
              {isFree ? 'Admission' : 'From'}
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg sm:text-xl font-mono font-black text-zinc-950 dark:text-white tracking-tight">
                {isFree ? 'FREE' : `KSh ${Number(event.finalPrice).toLocaleString()}`}
              </span>
              {hasDiscount && (
                <span className="text-xs font-mono text-zinc-400 line-through">
                  {Number(event.originalPrice).toLocaleString()}
                </span>
              )}
            </div>
          </div>

          {/* Primary Ticket CTA + WhatsApp Quick Inquiry */}
          <div className="flex items-center gap-2 flex-1 justify-end">
            <Link href={eventUrl} className="flex-1 max-w-[175px]">
              <motion.button
                type="button"
                whileHover={{ scale: isSoldOut ? 1 : 1.02 }}
                whileTap={{ scale: isSoldOut ? 1 : 0.97 }}
                disabled={isSoldOut}
                style={!isSoldOut ? { backgroundColor: primaryColor } : undefined}
                className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all duration-300 shadow-sm cursor-pointer ${
                  isSoldOut
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
                    : 'text-white hover:brightness-110 shadow-md'
                }`}
              >
                <TicketIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">{isSoldOut ? 'Sold Out' : 'Get Tickets'}</span>
              </motion.button>
            </Link>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Inquire on WhatsApp"
              className="p-3 bg-zinc-100/80 dark:bg-zinc-800/90 text-zinc-500 dark:text-zinc-400 hover:bg-[#25D366]/15 hover:text-[#25D366] rounded-2xl border border-zinc-200/60 dark:border-zinc-700/50 transition-all shrink-0"
              title="Inquire or Book via WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </motion.article>
  );
};

export default EventCard;