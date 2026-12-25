"use client";

import React, { useMemo, useState } from 'react';
import { getTenantProductPublicUrl } from '@/lib/ghuba-slug';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { MapPinIcon, CheckBadgeIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { VideoCameraIcon } from '@heroicons/react/24/solid';

import { useStoreContext } from '@/contexts/StoreContext';
import { propertyMedia } from '@/lib/properties/media';
import { extractPropertyVariants } from '@/lib/properties/variantBooking';
import { isRental, isShortStay } from '@/lib/properties/propertyStatus';
import QuickPropertyBookModal from './QuickPropertyBookModal';

// Custom WhatsApp Icon for Real Estate Agents
const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.658 1.435 5.63 1.435h.008c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const PropertyCard = ({ item, itemVariants }: { item: any; itemVariants?: any }) => {
  const { storeFormData } = useStoreContext();
  const resolvedMedia = propertyMedia(item);
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [selectedVariantKey, setSelectedVariantKey] = useState("");

  const variants = useMemo(() => extractPropertyVariants(item), [item]);

  const currency = storeFormData?.currency || 'KES';
  const rental = isRental(item);
  // Nights are sold only where the price is for a night.
  const nightly = isShortStay(item);
  const period = !rental ? '' : nightly ? '/night' : `/${item.duration || 'month'}`;

  // The contact on the listing, or the business
  const whatsappNumber = String(item.contact || storeFormData?.contactPhone || '').replace(/\D/g, '').replace(/^0(?=\d{9}$)/, '254');
  const message = encodeURIComponent(
    `Hi, I'm interested in viewing the property: "${item.name}". Is it currently available for a site visit?`
  );
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${message}`;

  // 1. Calculate the starting price from variants or tiers, fallback to finalPrice
  const variantPrices = variants.map((v) => v.price).filter((p) => p > 0);
  const startingPrice =
    variantPrices.length > 0
      ? Math.min(...variantPrices)
      : item.pricingTiers?.length > 0
      ? Math.min(...item.pricingTiers.map((tier: any) => tier.price))
      : item.finalPrice || item.sellingPrice || 0;

  // 2. Coordinates are not an address
  const readableLocation = item.locationName && !/^-?\d+\.\d+/.test(item.locationName) ? item.locationName : 'Location on request';

  // 3. Get available unit types from pricing tiers (fallback when no bedroom/studio variants)
  const availableUnits =
    item.pricingTiers?.map((tier: any) =>
      tier.name.replace(' Bedroom', ' BR').replace(' Blocks', '')
    ) || [];

  const unitLabels: string[] = variants.length ? variants.map((v) => v.type) : availableUnits;

  const openBookModal = (e: React.MouseEvent, variantKey = "") => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedVariantKey(variantKey || variants[0]?.key || "");
    setIsBookModalOpen(true);
  };

  return (
    <>
      <Link href={getTenantProductPublicUrl('/propertymanagement/listings', item)} passHref legacyBehavior>
        <motion.a
          className="group relative flex flex-col bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800
                     hover:shadow-xl hover:border-emerald-500/50 dark:hover:border-emerald-400/50 transition-all duration-300 ease-out cursor-pointer
                     focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/50 focus-visible:ring-offset-2 overflow-hidden"
          variants={itemVariants}
          whileHover={{ y: -4 }}
          whileTap={{ scale: 0.98 }}
          aria-label={`View details for ${item.name}`}
        >
          {/* --- Image & Badges Area --- */}
          <div className="relative h-64 w-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            <Image
              decoding="async"
              src={resolvedMedia.thumbnailUrl || resolvedMedia.primaryImageUrl}
              alt={item.name}
              layout="fill"
              objectFit="cover"
              className="transform transition-transform duration-700 group-hover:scale-110"
              {...(resolvedMedia.blurDataUrl
                ? { placeholder: "blur", blurDataURL: resolvedMedia.blurDataUrl }
                : {})}
            />

            {resolvedMedia.hasVideo && (
              <div className="absolute bottom-5 left-5 z-20 flex items-center gap-1 bg-black/90 shadow-sm text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-md border border-white/10 uppercase tracking-wider pointer-events-none">
                <VideoCameraIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>Video</span>
              </div>
            )}

            {/* Gradient Overlay for better badge readability */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

            {/* Top Badges */}
            <div className="absolute top-4 left-4 flex gap-2">
              {item.isFeatured && (
                <span className="bg-amber-500/90 backdrop-blur-sm text-white text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-md shadow-sm">
                  Featured
                </span>
              )}
              <span className="bg-emerald-600/90 backdrop-blur-sm text-white text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-md shadow-sm">
                {rental ? 'For Rent' : 'For Sale'}
              </span>
            </div>

            {/* Quick Contact Agent (WhatsApp Floating) */}
            {whatsappNumber.length >= 9 && <button
              type="button"
              aria-label="Chat on WhatsApp"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                window.open(whatsappUrl, '_blank', 'noopener');
              }}
              className="absolute bottom-5 right-5 z-20 p-3 bg-[#25D366] text-white rounded-2xl shadow-2xl hover:scale-110 transition-transform cursor-pointer"
              title="Chat with Agent"
            >
              <WhatsAppIcon className="w-5 h-5" />
            </button>}
          </div>

          {/* --- Content Area --- */}
          <div className="p-5 flex flex-col flex-grow">
            {/* Price & Title */}
            <div className="mb-3">
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
                {variantPrices.length > 1 ? 'Starting From' : rental ? 'Rent' : 'Price'}
              </p>
              <p className="text-2xl font-black text-gray-900 dark:text-white mb-1">
                {startingPrice > 0 ? `${currency} ${startingPrice.toLocaleString()}` : 'On request'}{' '}
                {startingPrice > 0 && <span className="text-sm font-medium text-gray-500 dark:text-gray-400">{period}</span>}
              </p>
              <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100 truncate" title={item.name}>
                {item.name}
              </h3>
            </div>

            {/* Location */}
            <p className="text-sm text-gray-600 dark:text-gray-400 flex items-center mb-4">
              <MapPinIcon className="w-4 h-4 mr-1.5 text-emerald-500 shrink-0" />
              <span className="truncate">{readableLocation}</span>
            </p>

            {/* Unit Types / Variants (clickable for direct booking) */}
            {variants.length > 0 && nightly ? (
              <div className="flex flex-wrap gap-2 mb-4">
                {variants.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={(e) => openBookModal(e, v.key)}
                    className="bg-gray-100 hover:bg-emerald-50 dark:bg-gray-800 dark:hover:bg-emerald-900/30 text-gray-700 hover:text-emerald-700 dark:text-gray-300 dark:hover:text-emerald-300 text-xs font-semibold px-2.5 py-1 rounded-md border border-gray-200 hover:border-emerald-300 dark:border-gray-700 transition-colors"
                    title={`Book ${v.type}`}
                  >
                    {v.type}
                    {v.price > 0 ? ` • ${currency} ${v.price.toLocaleString()}` : ""}
                  </button>
                ))}
              </div>
            ) : (
              unitLabels.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-4">
                  {unitLabels.map((unit: string, idx: number) => (
                    <span
                      key={idx}
                      className="bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-medium px-2.5 py-1 rounded-md border border-gray-200 dark:border-gray-700"
                    >
                      {unit}
                    </span>
                  ))}
                </div>
              )
            )}

            {/* Amenities Highlights (Takes top 3) */}
            {item.amenities?.length > 0 && (
              <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mb-4 pb-4 border-b border-gray-100 dark:border-gray-800">
                {item.amenities.slice(0, 3).map((amenity: string, idx: number) => (
                  <span key={idx} className="flex items-center capitalize">
                    <CheckBadgeIcon className="w-3.5 h-3.5 mr-1 text-emerald-500" />
                    {amenity.replace(/_/g, ' ')}
                  </span>
                ))}
                {item.amenities.length > 3 && (
                  <span className="text-gray-400">+{item.amenities.length - 3} more</span>
                )}
              </div>
            )}

            {/* Description Snippet */}
            <p className="text-gray-600 dark:text-gray-400 text-sm line-clamp-2 mb-4 flex-grow">
              {item.description}
            </p>

            {/* Call to Action */}
            <div className="mt-auto pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2 text-sm font-semibold">
              {nightly && <button
                type="button"
                onClick={(e) => openBookModal(e)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <CalendarDaysIcon className="w-4 h-4" />
                Book Now
              </button>}
              {!nightly && <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400"><CalendarDaysIcon className="w-4 h-4" /> Viewings by request</span>}
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
                <span className="text-xs font-bold">View Details</span>
                <span className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center group-hover:bg-emerald-500 group-hover:text-white transition-colors duration-300">
                  &rarr;
                </span>
              </div>
            </div>
          </div>
        </motion.a>
      </Link>

      {isBookModalOpen && <QuickPropertyBookModal
        isOpen={isBookModalOpen}
        onClose={() => setIsBookModalOpen(false)}
        property={{
          id: item.id,
          name: item.name,
          locationName: item.locationName,
          finalPrice: item.finalPrice,
          sellingPrice: item.sellingPrice,
        }}
        variants={variants}
        initialVariantKey={selectedVariantKey}
      />}
    </>
  );
};

export default PropertyCard;
