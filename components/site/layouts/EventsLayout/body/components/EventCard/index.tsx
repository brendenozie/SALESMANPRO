'use client';

import React, { useState } from 'react';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import {
  CalendarDaysIcon,
  MapPinIcon,
  TicketIcon,
  ShareIcon,
  CheckIcon,
  SparklesIcon,
  ArrowUpRightIcon,
} from '@heroicons/react/24/outline';
import {
  PlayIcon,
  FireIcon,
} from '@heroicons/react/24/solid';
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useMotionTemplate,
} from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import Link from 'next/link';
import Image from 'next/image';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import { EVENT_TIME_ZONE, eventClock, eventDate, money } from '@/lib/events/format';
import type { EventCardData } from '@/lib/events/eventCard';

interface EventCardProps {
  event: EventCardData;
  index?: number;
}

const FALLBACK_IMAGE_URL = 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=800&q=70';
const STATUS_LABEL = { CANCELLED: 'Cancelled', ENDED: 'Ended', POSTPONED: 'Postponed', LIVE: 'Happening now', UPCOMING: null } as const;

// Custom WhatsApp Icon for booking/inquiries
const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const EventCard: React.FC<EventCardProps> = ({ event, index = 0 }) => {
  const { storeFormData } = useStoreContext();
  const [copied, setCopied] = useState(false);

  // Cursor spotlight tracking
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Dynamic store brand color
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#10b981';
  const eventUrl = getTenantProductPublicUrl('/events/products', event);

  const handleMouseMove = ({
    currentTarget,
    clientX,
    clientY,
  }: React.MouseEvent<HTMLElement>) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    mouseX.set(clientX - left);
    mouseY.set(clientY - top);
  };

  const part = (options: Intl.DateTimeFormatOptions) =>
    new Date(event.date).toLocaleString('en-US', { ...options, timeZone: EVENT_TIME_ZONE });
  const monthStr = part({ month: 'short' }).toUpperCase();
  const dayStr = part({ day: '2-digit' });

  const phone = String(storeFormData?.contactPhone || '').replace(/\D/g, '').replace(/^0/, '254');
  const whatsappUrl = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(`Hi! I would like to know more about "${event.name}".`)}`
    : null;

  const isClosed = event.status === 'CANCELLED' || event.status === 'ENDED';
  const isSoldOut = !isClosed && event.isSoldOut;
  const isDimmed = isClosed || isSoldOut;
  const isLowStock = !isDimmed && event.hasTickets && event.ticketsAvailable > 0 && event.ticketsAvailable <= 15;
  const isFree = event.price === 0;
  const badge = STATUS_LABEL[event.status];

  // Unified Media Resolution
  const media = resolveProductMedia(event);
  const displayImage = media.thumbnailUrl || media.originalUrl || FALLBACK_IMAGE_URL;

  // Native Share / Copy Handler
  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${eventUrl}`
        : eventUrl;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: event.name,
          text: `Check out ${event.name} at ${event.location}!`,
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
        duration: 0.5,
        delay: Math.min(index * 0.08, 0.35),
        ease: [0.22, 1, 0.36, 1],
      }}
      onMouseMove={handleMouseMove}
      style={{ '--brand-color': primaryColor } as React.CSSProperties}
      className="group relative flex flex-col rounded-[2rem] bg-zinc-950/90 backdrop-blur-xl border border-white/[0.08] hover:border-white/[0.18] shadow-[0_20px_50px_-15px_rgba(0,0,0,0.75)] hover:-translate-y-1.5 transition-all duration-500 overflow-hidden"
    >
      {/* Interactive Cursor Spotlight Overlay */}
      <motion.div
        className="pointer-events-none absolute -inset-px rounded-[2rem] opacity-0 group-hover:opacity-100 transition-opacity duration-500 z-0"
        style={{
          background: useMotionTemplate`
            radial-gradient(
              420px circle at ${mouseX}px ${mouseY}px,
              color-mix(in srgb, ${primaryColor} 16%, transparent),
              transparent 80%
            )
          `,
        }}
      />

      {/* Top Specular Edge Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-60 group-hover:opacity-100 transition-opacity duration-500 z-20"
      />

      {/* ==== TOP MEDIA STAGE ==== */}
      <div className="relative z-10 p-3 pb-0">
        <div className="relative aspect-[16/10] w-full rounded-[1.5rem] overflow-hidden bg-zinc-900 ring-1 ring-white/10">
          <Link href={eventUrl} className="block w-full h-full">
            <Image
              decoding="async"
              src={displayImage}
              alt={event.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              placeholder={media.blurDataUrl ? 'blur' : 'empty'}
              blurDataURL={media.blurDataUrl || undefined}
              className={`object-cover transition-transform duration-700 ease-out group-hover:scale-105 ${isDimmed ? 'grayscale opacity-50' : ''
                }`}
            />

            {/* Cinematic Obsidian Vignette */}
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-zinc-950/30 opacity-90 group-hover:opacity-80 transition-opacity duration-500" />

            {/* Ambient Brand Glow Bleed on Hover */}
            {!isDimmed && (
              <div
                style={{
                  background: `radial-gradient(circle at 50% 100%, ${primaryColor}35, transparent 70%)`,
                }}
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
              />
            )}

            {/* Center Hover Glass Pill */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="opacity-0 translate-y-2 scale-95 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 transition-all duration-300 flex items-center gap-1.5 bg-zinc-950/80 backdrop-blur-md text-white px-4 py-2 rounded-full font-bold text-[10px] uppercase tracking-[0.18em] shadow-[0_8px_30px_rgba(0,0,0,0.6)] border border-white/20">
                <span>View event</span>
                <ArrowUpRightIcon
                  style={{ color: primaryColor }}
                  className="w-3.5 h-3.5 stroke-[2.5]"
                />
              </div>
            </div>
          </Link>

          {/* Top-Left: VIP Lanyard Date Badge */}
          <div className="absolute top-3 left-3 flex flex-col items-center justify-center bg-zinc-950/80 backdrop-blur-md shadow-[0_8px_20px_rgba(0,0,0,0.5)] rounded-2xl overflow-hidden min-w-[54px] border border-white/15">
            <span
              style={{ backgroundColor: primaryColor }}
              className="w-full py-1 text-[9px] font-black tracking-[0.2em] text-zinc-950 uppercase text-center leading-none"
            >
              {monthStr}
            </span>
            <span className="text-lg font-mono font-black text-white py-1.5 leading-none tracking-tight">
              {dayStr}
            </span>
          </div>

          {/* Top-Right: Frosted Action Controls (Share & Save) */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share event"
              className="relative p-2.5 rounded-full bg-zinc-950/65 hover:bg-zinc-900/95 backdrop-blur-md text-zinc-200 hover:text-white border border-white/15 hover:border-white/30 transition-all active:scale-90 cursor-pointer shadow-lg"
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
                    initial={{ opacity: 0, y: 6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="absolute -bottom-9 right-0 bg-zinc-900 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold px-2.5 py-1 rounded-lg whitespace-nowrap shadow-xl"
                  >
                    Copied link!
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

          </div>

          {/* Bottom Overlay: Category, Live Status & Video Teaser Pill */}
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-1.5 flex-wrap">
              {event.category && (
                <span className="bg-zinc-950/80 backdrop-blur-md text-zinc-200 text-[9px] font-bold tracking-[0.16em] uppercase px-2.5 py-1 rounded-lg border border-white/15">
                  {event.category}
                </span>
              )}

              {badge && (
                <span className="inline-flex items-center gap-1.5 bg-amber-400/95 text-zinc-950 text-[9px] font-black tracking-wider uppercase px-2.5 py-1 rounded-lg shadow-[0_0_15px_rgba(251,191,36,0.4)]">
                  <SparklesIcon className="w-3 h-3" />
                  {badge}
                </span>
              )}
            </div>

            {media.hasVideo && (
              <div className="flex items-center gap-1.5 bg-zinc-950/80 backdrop-blur-md px-2.5 py-1 rounded-full text-white text-[9px] font-bold tracking-wider uppercase border border-white/20 shrink-0 shadow-md">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                  <PlayIcon className="relative w-2 h-2 text-rose-500" />
                </span>
                <span>Teaser</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ==== EVENT DETAILS BODY ==== */}
      <div className="relative z-10 flex flex-col flex-grow px-5 pt-4 pb-3">
        {/* Title */}
        <Link href={eventUrl} className="block mb-3.5 group/title">
          <h3 className="text-lg sm:text-[1.2rem] font-extrabold text-white tracking-tight leading-snug group-hover/title:text-[var(--brand-color)] transition-colors duration-300 line-clamp-2">
            {event.name}
          </h3>
        </Link>

        {/* Structured Metadata Pills */}
        <div className="space-y-2 text-xs text-zinc-400 font-medium">
          <div className="flex items-center gap-2.5">
            <div
              style={{ color: primaryColor }}
              className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] shrink-0"
            >
              <CalendarDaysIcon className="w-3.5 h-3.5" />
            </div>
            <span className="truncate text-zinc-300">
              {eventDate(event.date)}
              <span className="mx-1.5 text-zinc-600">•</span>
              <span className="text-zinc-400 font-mono text-[11px]">
                {eventClock(event.date)}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              style={{ color: primaryColor }}
              className="p-1.5 rounded-lg bg-white/[0.04] border border-white/[0.07] shrink-0"
            >
              <MapPinIcon className="w-3.5 h-3.5" />
            </div>
            <span className="truncate font-medium text-zinc-300">
              {event.location}
            </span>
          </div>
        </div>
      </div>

      {/* ==== TICKET PERFORATION DIVIDER ==== */}
      <div className="relative z-10 flex items-center my-1.5">
        {/* Left Ticket Notch */}
        <div className="w-4 h-7 -ml-2 rounded-r-full bg-[#050507] border-y border-r border-white/[0.1] shadow-inner" />
        {/* Dashed Tear Line */}
        <div className="flex-1 border-t border-dashed border-white/[0.14] mx-2" />
        {/* Right Ticket Notch */}
        <div className="w-4 h-7 -mr-2 rounded-l-full bg-[#050507] border-y border-l border-white/[0.1] shadow-inner" />
      </div>

      {/* ==== TICKET STUB FOOTER (Pricing & Conversion) ==== */}
      <div className="relative z-10 px-5 pt-2 pb-5 mt-auto">
        {/* Scarcity Callout */}
        {isLowStock && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg mb-3">
            <FireIcon className="w-3.5 h-3.5 shrink-0 animate-pulse text-amber-400" />
            <span>Only {event.ticketsAvailable} {event.ticketsAvailable === 1 ? 'ticket' : 'tickets'} left</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          {/* Price Stack */}
          <div className="flex flex-col shrink-0">
            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-500 mb-0.5">
              {isFree ? 'Entry' : 'From'}
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg sm:text-xl font-mono font-black text-white tracking-tight">
                {money(event.price, event.currency)}
              </span>
            </div>
          </div>

          {/* Primary Ticket CTA + WhatsApp Quick Concierge */}
          <div className="flex items-center gap-2 flex-1 justify-end">
            <Link
              href={eventUrl}
              style={!isDimmed ? { backgroundColor: primaryColor, boxShadow: `0 8px 24px -6px ${primaryColor}70` } : undefined}
              className={`flex-1 max-w-[172px] flex items-center justify-center gap-2 py-3 px-4 rounded-2xl font-bold text-xs transition-all duration-300 ${isDimmed
                  ? 'bg-zinc-900 text-zinc-400 border border-white/[0.06]'
                  : 'text-zinc-950 hover:brightness-110'
                }`}
            >
              <TicketIcon className="w-4 h-4 shrink-0 stroke-[2.2]" />
              <span className="truncate">
                {isSoldOut ? 'Sold out' : isClosed || !event.hasTickets ? 'View event' : isFree ? 'Register' : 'Get tickets'}
              </span>
            </Link>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ask about this event on WhatsApp"
                className="p-3 bg-white/[0.04] hover:bg-[#25D366]/15 text-zinc-400 hover:text-[#25D366] rounded-2xl border border-white/[0.08] hover:border-[#25D366]/40 transition-all duration-300 shrink-0"
              >
                <WhatsAppIcon className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
};

export default EventCard;