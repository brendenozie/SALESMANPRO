"use client";

import React from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import {
  MapPinIcon,
  ArrowsPointingOutIcon,
  ArrowUpRightIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import {
  CheckBadgeIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/solid";
import { EditableElement } from "@/components/site/EditableElement";
import { getTenantProductPublicUrl } from "@/lib/ghuba-slug";
import { useStoreContext } from "@/contexts/StoreContext";
import { resolveProductMedia } from "@/lib/product-media-resolver";

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const BedIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5V18m0-4.5h18V18M3 13.5V10.5A1.5 1.5 0 0 1 4.5 9h5.25A1.5 1.5 0 0 1 11.25 10.5v3m0 0V10.5A1.5 1.5 0 0 1 12.75 9h6.75A1.5 1.5 0 0 1 21 10.5v3" />
  </svg>
);

const BathIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12h15m-13.5 0v2.25A3.75 3.75 0 0 0 9.75 18h4.5A3.75 3.75 0 0 0 18 14.25V12M6 12V6.75A2.25 2.25 0 0 1 8.25 4.5h.75A2.25 2.25 0 0 1 11.25 6.75V7.5M7.5 18v1.5m9-1.5v1.5" />
  </svg>
);

const cardVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

const safeRender = (val: unknown, fallback = "—"): string => {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "number") return val > 0 ? String(val) : fallback;
  if (typeof val === "string") return val.trim() || fallback;
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    const candidate = obj.value ?? obj.name ?? obj.label;
    return candidate !== undefined && candidate !== null ? String(candidate) : fallback;
  }
  return String(val);
};

interface PropertyCardProps {
  item: any;
}

const PropertyCardComponent = ({ item }: PropertyCardProps) => {
  const { storeFormData } = useStoreContext();
  const resolvedMedia = React.useMemo(() => resolveProductMedia(item), [item]);

  const rawPhone = storeFormData?.contactPhone || "254732771353";
  const whatsappNumber = String(rawPhone).replace(/\D/g, "") || "254732771353";
  const shortRef = String(item?.id || "PROP").slice(-6).toUpperCase();
  const message = encodeURIComponent(
    `Hi, I'm interested in viewing "${item?.name || "this property"}" (Ref: ${shortRef}). Is it available for a site visit?`
  );
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${message}`;

  const beds =
    typeof item?.bedrooms === "number"
      ? item.bedrooms > 0
        ? String(item.bedrooms)
        : "—"
      : Array.isArray(item?.bedrooms)
        ? String(item.bedrooms.length)
        : safeRender(item?.bedrooms);

  const baths = safeRender(item?.bathrooms);
  const areaValue = safeRender(item?.area);
  const formattedArea =
    areaValue !== "—" && !/[a-zA-Z]/.test(areaValue) ? `${areaValue} sq ft` : areaValue;

  const rawPrice = item?.finalPrice ?? item?.sellingPrice ?? item?.buyingPrice;
  const priceLabel =
    rawPrice && typeof rawPrice === "object"
      ? rawPrice.price
        ? `KES ${Number(rawPrice.price).toLocaleString()}`
        : "Price on request"
      : typeof rawPrice === "number" && rawPrice > 0
        ? `KES ${rawPrice.toLocaleString()}`
        : "Price on request";

  const propertyHref = getTenantProductPublicUrl("/realestate/listings", item);

  const handleWhatsAppClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <motion.article
      variants={cardVariants}
      className="group relative flex flex-col bg-white dark:bg-gray-900 rounded-3xl overflow-hidden border border-gray-200/80 dark:border-gray-800 hover:border-emerald-500/60 dark:hover:border-emerald-500/50 transition-all duration-300 shadow-xs hover:shadow-xl"
    >
      <Link href={propertyHref} className="flex flex-col flex-grow focus:outline-none">
        {/* Media Frame */}
        <div className="relative aspect-[16/11] w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
          <Image
            src={resolvedMedia.thumbnailUrl || resolvedMedia.primaryImageUrl}
            alt={item?.name || "Property listing"}
            fill
            loading="lazy"
            decoding="async"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            {...(resolvedMedia.blurDataUrl
              ? { placeholder: "blur", blurDataURL: resolvedMedia.blurDataUrl }
              : {})}
          />

          {/* Subtle Bottom Scrim for Price Legibility */}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-gray-950/80 via-gray-950/35 to-transparent pointer-events-none" />

          {/* Top Status Pills */}
          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 z-10">
            <span className="inline-flex items-center gap-1.5 bg-emerald-500 text-gray-950 text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full shadow-sm">
              <SparklesIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[140px]">{item?.type || "For Sale"}</span>
            </span>

            <span className="inline-flex items-center gap-1 bg-white/95 dark:bg-gray-950/90 text-gray-900 dark:text-gray-100 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-black/5 dark:border-white/10 backdrop-blur-md">
              <CheckBadgeIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Verified</span>
            </span>
          </div>

          {/* Bottom Price + Video Indicator */}
          <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-2 z-10">
            <div>
              <EditableElement
                targetId="home.property-card.badge"
                componentKey="PropertyCard"
                elementKey="badge"
                label="PropertyCard Badge"
                inline
              >
                <span className="block text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                  Asking Price
                </span>
              </EditableElement>
              <p className="text-xl sm:text-2xl font-black text-white tracking-tight tabular-nums leading-tight">
                {priceLabel}
              </p>
            </div>

            {resolvedMedia.hasVideo && (
              <span className="inline-flex items-center gap-1 bg-gray-950/85 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border border-white/15 backdrop-blur-md">
                <VideoCameraIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>Tour</span>
              </span>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 flex flex-col flex-grow">
          <EditableElement
            targetId="home.property-card.title"
            componentKey="PropertyCard"
            elementKey="title"
            label="PropertyCard Title"
          >
            <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white line-clamp-1 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
              {item?.name}
            </h3>
          </EditableElement>

          <p className="mt-1.5 text-xs sm:text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1.5 truncate">
            <MapPinIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">
              {item?.locationName || "Location details upon request"}
            </span>
          </p>

          {/* Architectural Specs Grid */}
          <div className="mt-4 grid grid-cols-3 divide-x divide-gray-200 dark:divide-gray-800 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-800 py-2.5 text-center">
            <div className="px-2 flex flex-col items-center justify-center">
              <div className="flex items-center gap-1 text-xs font-bold text-gray-900 dark:text-gray-100">
                <BedIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{beds}</span>
              </div>
              <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 mt-0.5">
                Bedrooms
              </span>
            </div>

            <div className="px-2 flex flex-col items-center justify-center">
              <div className="flex items-center gap-1 text-xs font-bold text-gray-900 dark:text-gray-100">
                <BathIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{baths}</span>
              </div>
              <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 mt-0.5">
                Bathrooms
              </span>
            </div>

            <div className="px-2 flex flex-col items-center justify-center">
              <div className="flex items-center gap-1 text-xs font-bold text-gray-900 dark:text-gray-100 max-w-full">
                <ArrowsPointingOutIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">{formattedArea}</span>
              </div>
              <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 mt-0.5">
                Area
              </span>
            </div>
          </div>

          {/* Summary */}
          <p className="mt-4 text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-2">
            {item?.description ||
              "Thoughtfully designed residence offering quality finishes, reliable security, and convenient neighborhood access."}
          </p>

          {/* Footer Bar */}
          <div className="mt-auto pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono font-medium text-gray-400 dark:text-gray-500">
              REF #{shortRef}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleWhatsAppClick}
                aria-label={`Inquire about ${item?.name || "property"} on WhatsApp`}
                title="Inquire via WhatsApp"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-[#25D366] text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200/80 dark:border-emerald-800/80 text-xs font-bold transition-colors cursor-pointer"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Inquire</span>
              </button>

              <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-950 group-hover:bg-emerald-600 dark:group-hover:bg-emerald-400 group-hover:text-white dark:group-hover:text-gray-950 text-xs font-bold transition-colors">
                <span>Details</span>
                <ArrowUpRightIcon className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </div>
          </div>
        </div>
      </Link>
    </motion.article>
  );
};

const PropertyCard = React.memo(PropertyCardComponent, (prev, next) => {
  return (
    prev.item?.id === next.item?.id &&
    prev.item?.finalPrice === next.item?.finalPrice &&
    prev.item?.sellingPrice === next.item?.sellingPrice
  );
});

export default PropertyCard;