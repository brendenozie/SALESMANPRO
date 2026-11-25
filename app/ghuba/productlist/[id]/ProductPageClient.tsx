"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";

// --- HERO ICONS ---
import {
  WifiIcon,
  SunIcon,
  ShieldCheckIcon,
  TruckIcon,
  BoltIcon,
  FireIcon,
  KeyIcon,
  VideoCameraIcon,
  CheckCircleIcon,
  Square2StackIcon,
  HomeIcon,
  BeakerIcon,
  MinusIcon,
  PlusIcon,
  ShoppingBagIcon,
  CalendarDaysIcon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowLeftIcon,
  ShareIcon,
  HeartIcon,
  MapPinIcon,
  StarIcon,
  InformationCircleIcon,
  PhoneIcon,
  EnvelopeIcon,
  ClockIcon,
  BriefcaseIcon,
  LockClosedIcon,
  TagIcon,
  SparklesIcon,
} from "@heroicons/react/24/solid";
import { UserIcon } from "@heroicons/react/24/outline";

import { useStateContext } from "@/contexts/ContextProvider";
import { MarketListingForm } from "@/types/typings";
import GhubaProductCard from "@/components/site/layouts/GhubaLayout/body/components/GhubaProductCard";
import { UnifiedReelPlayer } from "@/components/media/UnifiedReelPlayer";

const ProductCommentsSection = dynamic(
  () => import("@/components/ghuba/comments/ProductCommentsSection"),
  { ssr: false }
);

import { useProductTelemetry } from "@/hooks/useProductTelemetry";

import {
  ProductType,
  ProductCapabilities,
  ProductWithCapabilities,
  resolveProductType,
  withCapabilities,
} from "@/lib/ghuba-product-type";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import {
  resolveCategoryAttributes,
  extractUnifiedAttributesFromRecord,
} from "@/lib/marketplace/categoryAttributeRegistry";

export type { ProductType, ProductCapabilities, ProductWithCapabilities };

export interface OptionItem {
  category: string;
  name: string;
  extraPrice?: number;
}

export interface BedroomUnit {
  type?: string;
  name?: string;
  count?: number;
}

export interface LocationInfo {
  name?: string;
  state?: string;
  city?: string;
}

export interface ImageObject {
  url?: string;
}

export interface ProductPageProps {
  listing: MarketListingForm;
  related?: MarketListingForm[];
}

const customLoader = ({ src, width, quality }: { src: string; width: number; quality?: number }) => {
  if (src.startsWith("http://") || src.startsWith("https://")) {
    const separator = src.includes("?") ? "&" : "?";
    return `${src}${separator}w=${width}&q=${quality || 75}`;
  }
  return src;
};

const getAmenityIcon = (value: string) => {
  const v = value.toLowerCase();
  if (v.includes("wifi")) return WifiIcon;
  if (v.includes("pool") || v.includes("bath")) return SunIcon;
  if (v.includes("security") || v.includes("cctv")) return ShieldCheckIcon;
  if (v.includes("parking") || v.includes("valet")) return TruckIcon;
  if (v.includes("air_conditioning") || v.includes("heating") || v.includes("ac")) return BoltIcon;
  if (v.includes("generator") || v.includes("power")) return FireIcon;
  if (v.includes("lock")) return KeyIcon;
  if (v.includes("camera")) return VideoCameraIcon;
  return CheckCircleIcon;
};

// --- SUB-COMPONENTS ---
const StatItem = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) => (
  <div className="flex flex-col gap-1 p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-sm hover:border-amber-500/50 transition-all">
    <div className="flex items-center gap-2 text-slate-400 dark:text-zinc-500 mb-0.5">
      {icon}
      <span className="text-[10px] font-extrabold uppercase tracking-widest">{label}</span>
    </div>
    <span className="font-black text-slate-900 dark:text-white truncate">{value || "N/A"}</span>
  </div>
);

const UnitCard = ({ unit, type }: { unit: BedroomUnit; type: string }) => (
  <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-sm flex items-center justify-between hover:border-amber-500/40 transition-all">
    <div>
      <span className="text-[10px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest">{type}</span>
      <h4 className="font-black text-slate-900 dark:text-white mt-1">{unit.type || unit.name || "Standard Unit"}</h4>
    </div>
    <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
      <CheckCircleIcon className="w-5 h-5" />
    </div>
  </div>
);

const FormField = ({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }> | React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="space-y-1.5">
    {label && (
      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 ml-1">
        {label}
      </label>
    )}
    <div className="relative group">
      <div className="absolute left-4 top-1/2 -translate-y-1/2 transition-colors group-focus-within:text-amber-500 dark:group-focus-within:text-amber-400 z-10 pointer-events-none">
        {React.isValidElement(Icon) ? (
          Icon
        ) : (
          //@ts-ignore
          <Icon className="w-5 h-5 text-slate-400 dark:text-zinc-500 transition-colors" />
        )}
      </div>
      {children}
    </div>
  </div>
);

/* ======================================================
   MAIN COMPONENT
====================================================== */
export default function ProductPageClient({ listing, related = [] }: ProductPageProps) {
  const router = useRouter();
  const { addToCart, decreaseQuantity, cart = [] } = useStateContext();
  const { data: session } = useSession();

  // Dynamic Item Resolution
  const itemType = useMemo(() => resolveProductType(listing), [listing]);
  const product = useMemo(() => withCapabilities(listing, itemType), [listing, itemType]);

  // Universal Media Resolution
  const resolvedMedia = useMemo(() => resolveProductMedia(listing), [listing]);
  const gallery = resolvedMedia.gallery;

  // Location Safe Extraction
  const locationData = useMemo(() => {
    if (listing.location && typeof listing.location === "object" && !Array.isArray(listing.location)) {
      return listing.location as LocationInfo & { address?: string };
    }
    return {} as LocationInfo & { address?: string };
  }, [listing.location]);

  // Title and Host representation
  const displayTitle = useMemo(() => {
    return itemType === "AUTO" && listing.make
      ? `${listing.make} ${listing.model || ""}`
      : listing.title || listing.name || "Untitled Listing";
  }, [itemType, listing.make, listing.model, listing.title, listing.name]);

  const hostRole = itemType === "PROPERTY" ? "Property Consultant" : itemType === "AUTO" ? "Sales Specialist" : "Service Provider";
  const host = useMemo(() => ({
    name: listing.contactName || "Authorized Representative",
    role: hostRole,
    phone: listing.contact,
    email: listing.email,
  }), [listing.contactName, hostRole, listing.contact, listing.email]);

  const primaryBookingActionText = useMemo(() => {
    if (itemType === "PROPERTY") return "Schedule a Tour";
    if (itemType === "AUTO") return "Book Inspection";
    if (itemType === "SERVICE") return "Book Service";
    return "Book Now";
  }, [itemType]);

  // Lightbox & Gallery State
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const handleNextImage = useCallback(() => {
    setCurrentImageIndex((prev) => (prev + 1) % (gallery.length || 1));
  }, [gallery.length]);

  const handlePrevImage = useCallback(() => {
    setCurrentImageIndex((prev) => (prev - 1 + (gallery.length || 1)) % (gallery.length || 1));
  }, [gallery.length]);

  // Scheduling & Inquiries State
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [modalType, setModalType] = useState<"showing" | "inquiry">("showing");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [formData, setFormData] = useState({
    clientName: "",
    clientEmail: "",
    clientPhone: "",
    consumerId: "",
    message: "",
    preferredDate: "",
    preferredTime: "09:00",
    guests: 1,
  });

  // Dynamic Options & Cart State
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [likedItems, setLikedItems] = useState<Record<string, boolean>>({});
  const [justAddedToCart, setJustAddedToCart] = useState(false);
  const { trackProductView, trackAddToCart: trackCartAction, trackWhatsAppClick } = useProductTelemetry();

  // Infinite Discovery / Similar Listings State
  const [similarItems, setSimilarItems] = useState<any[]>(related);
  const [similarCursor, setSimilarCursor] = useState<string | null>(null);
  const [hasMoreSimilar, setHasMoreSimilar] = useState<boolean>(true);
  const [isLoadingSimilar, setIsLoadingSimilar] = useState<boolean>(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const inFlightCursorRef = useRef<string | null>(null);

  // Progressive infinite loader for mobile & desktop discovery
  const loadMoreSimilar = useCallback(async () => {
    if (isLoadingSimilar || !hasMoreSimilar) return;
    if (inFlightCursorRef.current === similarCursor && similarCursor !== null) return;

    inFlightCursorRef.current = similarCursor;
    setIsLoadingSimilar(true);

    try {
      const params = new URLSearchParams();
      params.set("excludeId", listing.id);
      if (listing.productCategoryId) params.set("categoryId", listing.productCategoryId);
      else if (listing.category) params.set("category", listing.category);
      if (similarCursor) params.set("cursor", similarCursor);
      params.set("limit", "8");

      const res = await fetch(`/api/ghuba/listings/similar?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load similar listings");

      const data = await res.json();
      const newItems: any[] = data.items || [];

      setSimilarItems((prev) => {
        const seen = new Set(prev.map((i) => i.id || i._id));
        const unique = newItems.filter((i) => !seen.has(i.id || i._id));
        return [...prev, ...unique];
      });

      setSimilarCursor(data.nextCursor || null);
      setHasMoreSimilar(Boolean(data.hasMore && newItems.length > 0));
    } catch (err) {
      console.warn("[SimilarListings] Load error:", err);
    } finally {
      setIsLoadingSimilar(false);
      inFlightCursorRef.current = null;
    }
  }, [isLoadingSimilar, hasMoreSimilar, similarCursor, listing.id, listing.productCategoryId, listing.category]);

  // Observer sentinel triggers next batch 350px before user reaches bottom
  useEffect(() => {
    if (!hasMoreSimilar) return;
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMoreSimilar();
        }
      },
      { rootMargin: "350px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMoreSimilar, hasMoreSimilar]);

  // If no similar items were pre-rendered on SSR, automatically trigger discovery on mount
  useEffect(() => {
    if (similarItems.length === 0 && hasMoreSimilar && !isLoadingSimilar) {
      loadMoreSimilar();
    }
  }, [similarItems.length, hasMoreSimilar, isLoadingSimilar, loadMoreSimilar]);

  useEffect(() => {
    trackProductView(
      {
        marketplaceListingId: listing.id,
        productId: product.id || undefined,
        companyId: listing.companyId || undefined,
      },
      {
        title: displayTitle,
        category: listing.category,
      }
    );

    try {
      const stored = localStorage.getItem("ghuba:recently_viewed");
      const list = stored ? JSON.parse(stored) : [];
      const updated = [
        {
          ...listing,
          id: listing.id,
          name: displayTitle,
          title: displayTitle,
          finalPrice: listing.finalPrice || listing.sellingPrice || 0,
          sellingPrice: listing.sellingPrice || 0,
          images: resolvedMedia.gallery.map((g) => g.url).filter(Boolean),
          category: listing.category,
        },
        ...list.filter((i: any) => i.id !== listing.id),
      ].slice(0, 15);
      localStorage.setItem("ghuba:recently_viewed", JSON.stringify(updated));

      // Asynchronous non-blocking cloud sync for cross-device persistence
      fetch("/api/user/recently-viewed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: listing.id }),
      }).catch(() => { });
    } catch {
      // Ignore storage failures
    }
  }, [listing.id, product.id, listing.companyId, displayTitle, listing.category, listing.finalPrice, listing.sellingPrice, resolvedMedia.gallery, trackProductView]);

  useEffect(() => {
    if (session?.user) {
      setFormData((prev) => ({
        ...prev,
        clientName: session.user?.name || prev.clientName,
        clientEmail: session.user?.email || prev.clientEmail,
        //@ts-ignore
        consumerId: session.user?.id || prev.consumerId,
      }));
    }
  }, [session]);

  const toggleLike = useCallback((id: string) => {
    setLikedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  // Variant resolution logic
  const normalizedOptions = useMemo<OptionItem[]>(() => {
    if (!product.capabilities.canAddToCart || !listing.option) return [];
    try {
      return typeof listing.option === "string" ? JSON.parse(listing.option) : listing.option;
    } catch {
      return [];
    }
  }, [listing.option, product.capabilities.canAddToCart]);

  const groupedOptions = useMemo(() => {
    const groups: Record<string, OptionItem[]> = {};
    normalizedOptions.forEach((opt) => {
      if (!groups[opt.category]) groups[opt.category] = [];
      groups[opt.category].push(opt);
    });
    return groups;
  }, [normalizedOptions]);

  useEffect(() => {
    if (product.capabilities.canAddToCart && Object.keys(groupedOptions).length > 0) {
      const initialSelection: Record<string, string> = {};
      Object.entries(groupedOptions).forEach(([category, options]) => {
        if (options.length > 0) {
          initialSelection[category] = options[0].name;
        }
      });
      setSelectedOptions(initialSelection);
    }
  }, [groupedOptions, product.capabilities.canAddToCart]);

  const livePriceSurcharge = useMemo(() => {
    if (!product.capabilities.canAddToCart) return 0;
    let extra = 0;
    Object.entries(selectedOptions).forEach(([category, selectedValue]) => {
      const match = normalizedOptions.find((o) => o.category === category && o.name === selectedValue);
      if (match?.extraPrice) extra += match.extraPrice;
    });
    return extra;
  }, [selectedOptions, normalizedOptions, product.capabilities.canAddToCart]);

  const liveFinalPrice = (listing.finalPrice || listing.sellingPrice || listing.buyingPrice || 0) + livePriceSurcharge;
  const liveSellingPrice = (listing.finalPrice || listing.sellingPrice || listing.buyingPrice || 0) + livePriceSurcharge;
  const hasDiscount = liveSellingPrice > liveFinalPrice;

  const currentCartItemId = useMemo(() => {
    const optionSignature = Object.entries(selectedOptions)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cat, val]) => `${cat}:${val}`)
      .join("-");
    return optionSignature ? `${listing.id}-${optionSignature}` : listing.id;
  }, [listing.id, selectedOptions]);

  const activeVariantQuantity = useMemo(() => {
    const found = cart.find((item: any) => item.cartItemId === currentCartItemId || item.id === currentCartItemId);
    return found?.quantity || 0;
  }, [cart, currentCartItemId]);

  const handleAddToCart = () => {
    addToCart({
      ...listing,
      id: listing.id,
      title: displayTitle || listing.name,
      name: listing.name || displayTitle,
      finalPrice: liveFinalPrice,
      sellingPrice: liveSellingPrice,
      cartItemId: currentCartItemId,
      selectedOptions: { ...selectedOptions },
    });

    setJustAddedToCart(true);
    setTimeout(() => setJustAddedToCart(false), 1500);
  };

  const handleDecreaseQuantity = () => {
    decreaseQuantity(currentCartItemId, selectedOptions);
  };

  // Lightbox Hotkeys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isGalleryOpen) return;
      if (e.key === "Escape") setIsGalleryOpen(false);
      if (e.key === "ArrowLeft") handlePrevImage();
      if (e.key === "ArrowRight") handleNextImage();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isGalleryOpen, handlePrevImage, handleNextImage]);

  // Form Handlers
  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleError("");
    setIsSubmitting(true);

    try {
      const isServiceBooking = itemType === "SERVICE" && modalType === "showing";
      const endpoint = isServiceBooking
        ? "/api/services/bookings"
        : modalType === "showing"
          ? "/api/admin/showings"
          : "/api/admin/inquiries";
      const combinedDate =
        formData.preferredDate && formData.preferredTime
          ? new Date(`${formData.preferredDate}T${formData.preferredTime}`)
          : new Date();

      const payload = isServiceBooking
        ? {
          companyId: listing.companyId,
          marketplaceListingId: listing.id,
          consumerId: formData.consumerId || null,
          customerName: formData.clientName,
          customerEmail: formData.clientEmail,
          customerPhone: formData.clientPhone,
          bookingDate: formData.preferredDate || new Date().toISOString().split("T")[0],
          startTime: formData.preferredTime || "09:00",
          durationMinutes: Number((listing as any).duration) || 60,
          basePrice: Number((listing as any).sellingPrice || (listing as any).price || (listing as any).hourlyRate || 0),
          totalAmount: Number((listing as any).sellingPrice || (listing as any).price || (listing as any).hourlyRate || 0),
          channel: "GHUBA",
          notes: formData.message,
          idempotencyKey: `ghuba-${listing.id}-${formData.clientPhone}-${formData.preferredDate}-${formData.preferredTime}`,
        }
        : {
          companyId: listing.companyId,
          propertyId: listing.id,
          propertyName: listing.name || listing.title,
          consumerId: formData.consumerId || "",
          clientId: formData.consumerId || listing.userId || "",
          clientName: formData.clientName,
          clientEmail: formData.clientEmail,
          clientPhone: formData.clientPhone,
          agentId: listing.agentId,
          agentName: listing.contactName,
          message: formData.message,
          ...(modalType === "showing" && {
            dateTime: combinedDate.toISOString(),
            notes: `Guests: ${formData.guests}\nPhone: ${formData.clientPhone}\nMessage: ${formData.message}`,
          }),
        };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || result.message || "Something went wrong processing your request.");
      }

      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        setIsScheduleOpen(false);
        setFormData((prev) => ({
          ...prev,
          message: "",
          preferredDate: "",
          preferredTime: "09:00",
          guests: 1,
        }));
      }, 2000);
    } catch (err: any) {
      setScheduleError(err.message || "An error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Specs grid rendering with Ghuba Brand Amber
  const renderSpecsGrid = () => {
    if (itemType === "PROPERTY") {
      let bedroomDisplay = "N/A";
      if (Array.isArray(listing.bedrooms) && listing.bedrooms.length > 0) {
        bedroomDisplay = listing.bedrooms[0].type || `${listing.bedrooms.length} Bedrooms`;
      } else if (typeof listing.bedrooms === "number") {
        bedroomDisplay = `${listing.bedrooms} Beds`;
      }

      const displayArea = listing.area ? `${listing.area.toLocaleString()} sqft` : "N/A";
      return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-6 bg-slate-100/70 dark:bg-zinc-900/60 rounded-3xl border border-slate-200/80 dark:border-zinc-800 shadow-sm backdrop-blur-md">
          <StatItem icon={<HomeIcon className="w-5 h-5 text-amber-500" />} label="Category" value={listing.category || "Property"} />
          <StatItem icon={<CheckCircleIcon className="w-5 h-5 text-amber-500" />} label="Bedrooms" value={bedroomDisplay} />
          <StatItem icon={<BeakerIcon className="w-5 h-5 text-amber-500" />} label="Bathrooms" value={listing.bathrooms ? `${listing.bathrooms} Baths` : "N/A"} />
          <StatItem icon={<Square2StackIcon className="w-5 h-5 text-amber-500" />} label="Total Area" value={displayArea} />
        </div>
      );
    }

    if (itemType === "AUTO") {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-6 bg-slate-100/70 dark:bg-zinc-900/60 rounded-3xl border border-slate-200/80 dark:border-zinc-800 shadow-sm backdrop-blur-md">
          <StatItem icon={<BoltIcon className="w-5 h-5 text-amber-500" />} label="Engine" value={`${listing.engineSize || ""} ${listing.engineType || ""}`.trim() || "N/A"} />
          <StatItem icon={<KeyIcon className="w-5 h-5 text-amber-500" />} label="Transmission" value={listing.transmission || "N/A"} />
          <StatItem icon={<FireIcon className="w-5 h-5 text-amber-500" />} label="Fuel Type" value={listing.fuelType || "N/A"} />
          <StatItem icon={<Square2StackIcon className="w-5 h-5 text-amber-500" />} label="Mileage" value={listing.mileage ? `${Number(listing.mileage).toLocaleString()} km` : "N/A"} />
        </div>
      );
    }

    if (itemType === "SERVICE") {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-6 bg-slate-100/70 dark:bg-zinc-900/60 rounded-3xl border border-slate-200/80 dark:border-zinc-800 shadow-sm backdrop-blur-md">
          <StatItem icon={<BriefcaseIcon className="w-5 h-5 text-amber-500" />} label="Service Type" value={listing.category || "General"} />
          <StatItem icon={<ClockIcon className="w-5 h-5 text-amber-500" />} label="Duration" value={listing.duration || "Flexible"} />
          <StatItem icon={<MapPinIcon className="w-5 h-5 text-amber-500" />} label="Location" value={locationData.name || listing.locationName || "On-Demand / Remote"} />
          <StatItem icon={<CheckCircleIcon className="w-5 h-5 text-amber-500" />} label="Availability" value={listing.status === "ACTIVE" ? "Open Now" : "Closed"} />
        </div>
      );
    }

    const unified = extractUnifiedAttributesFromRecord(listing as any);
    const schema = resolveCategoryAttributes(listing.category, (listing as any).subCategoryName);
    const publicSpecs = schema
      .filter((a) => !a.isPrivate && a.showOnDetailPage !== false)
      .map((a) => {
        const raw = unified[a.key] ?? (a.columnName ? unified[a.columnName] : undefined);
        if (raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0)) {
          return null;
        }
        const display = Array.isArray(raw)
          ? raw.join(", ")
          : typeof raw === "boolean"
          ? raw ? "Yes" : "No"
          : String(raw);
        return { key: a.key, label: a.label, value: display };
      })
      .filter(Boolean) as Array<{ key: string; label: string; value: string }>;

    if (publicSpecs.length > 0) {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 p-6 bg-slate-100/70 dark:bg-zinc-900/60 rounded-3xl border border-slate-200/80 dark:border-zinc-800 shadow-sm backdrop-blur-md">
          {publicSpecs.slice(0, 12).map((spec) => (
            <StatItem
              key={spec.key}
              icon={<TagIcon className="w-4 h-4 text-amber-500" />}
              label={spec.label}
              value={spec.value}
            />
          ))}
        </div>
      );
    }

    return null;
  };

  // Ghuba Brand Action Sidebar
  const renderActionSidebar = () => {
    // E-Commerce Flow
    if (product.capabilities.canAddToCart) {
      return (
        <div className="sticky top-24 bg-white/95 dark:bg-zinc-900/90 backdrop-blur-xl p-8 rounded-[2.5rem] border border-slate-200/80 dark:border-zinc-800 shadow-2xl shadow-slate-200/50 dark:shadow-none space-y-8">
          <div>
            <div className="flex items-baseline gap-3 mb-2">
              <span className="text-4xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight">
                KES {liveFinalPrice.toLocaleString()}
              </span>
              {hasDiscount && (
                <span className="text-lg line-through text-slate-400 font-bold tabular-nums">
                  KES {liveSellingPrice.toLocaleString()}
                </span>
              )}
            </div>
            <p className="text-amber-600 dark:text-amber-400 text-xs font-black uppercase tracking-widest flex items-center gap-1.5">
              <SparklesIcon className="w-4 h-4 text-amber-500" /> In Stock & Ready for Dispatch
            </p>
          </div>

          {/* Variants selector */}
          {Object.keys(groupedOptions).length > 0 && (
            <div className="space-y-5">
              {Object.entries(groupedOptions).map(([category, options]) => (
                <div key={category} className="space-y-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-zinc-500 block">
                    Select {category}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {options.map((opt) => {
                      const isSelected = selectedOptions[category] === opt.name;
                      return (
                        <button
                          key={opt.name}
                          type="button"
                          onClick={() => setSelectedOptions((prev) => ({ ...prev, [category]: opt.name }))}
                          className={`px-4 py-2.5 rounded-xl text-xs font-black border transition-all duration-200 ${isSelected
                            ? "bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20 scale-[1.02]"
                            : "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-amber-500"
                            }`}
                        >
                          {opt.name} {opt.extraPrice ? `(+KES ${opt.extraPrice.toLocaleString()})` : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Cart Buttons with Ghuba Gold Branding */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-zinc-800">
            {activeVariantQuantity > 0 ? (
              <div className="flex items-center justify-between p-2 bg-slate-100 dark:bg-zinc-800/60 rounded-2xl border border-slate-200 dark:border-zinc-700">
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={handleDecreaseQuantity}
                  className="w-12 h-12 rounded-xl bg-white dark:bg-zinc-700 flex items-center justify-center shadow-sm text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-600 transition-colors"
                >
                  <MinusIcon className="w-5 h-5" />
                </motion.button>
                <div className="text-center">
                  <span className="text-xl font-black text-slate-900 dark:text-white">{activeVariantQuantity}</span>
                  <span className="text-[8px] font-black tracking-widest uppercase text-slate-400 block">In Cart</span>
                </div>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={handleAddToCart}
                  className="w-12 h-12 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md hover:bg-amber-400 transition-colors"
                >
                  <PlusIcon className="w-5 h-5 stroke-[2.5]" />
                </motion.button>
              </div>
            ) : (
              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleAddToCart}
                className={`w-full py-5 rounded-2xl font-black uppercase text-sm tracking-widest shadow-xl flex items-center justify-center gap-3 transition-all ${justAddedToCart
                  ? "bg-amber-600 text-slate-950 shadow-amber-600/20 scale-[0.98]"
                  : "bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/25"
                  }`}
              >
                {justAddedToCart ? (
                  <>
                    <CheckCircleIcon className="w-5 h-5" /> Added to Cart!
                  </>
                ) : (
                  <>
                    <ShoppingBagIcon className="w-5 h-5" /> Add to Cart
                  </>
                )}
              </motion.button>
            )}
          </div>

          {/* M-Pesa Escrow Buyer Protection Guarantee */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/30 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 font-bold">
                <ShieldCheckIcon className="w-5 h-5" />
              </div>
              <div>
                <h5 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Ghuba Protection Guarantee
                </h5>
                <span className="text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                  Funds protected via M-Pesa Escrow system
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-amber-500/20 text-[10px] font-bold text-slate-600 dark:text-zinc-400">
              <div className="flex items-center gap-1.5">
                <TruckIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Nairobi & Countrywide</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircleIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Verified Deliveries</span>
              </div>
            </div>
          </div>

          {/* Verified Merchant Physical Store & Contact */}
          <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xs shrink-0 shadow-md">
                {(listing.company?.name || listing.contactName || "G").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {listing.company?.name || listing.contactName || "Verified Merchant"}
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-500/20 text-amber-700 dark:text-amber-400 shrink-0">
                    Verified
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5 truncate font-medium">
                  <MapPinIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="truncate">{listing.company?.address || "Nairobi, Kenya"}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <a
                href={`https://wa.me/${(listing.company?.contactPhone || listing.contact || "254706448146").replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
                  `Hi, I'm inquiring about "${displayTitle}" (KES ${liveFinalPrice.toLocaleString()}) on Ghuba.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackWhatsAppClick?.({ marketplaceListingId: listing.id, listingId: listing.id })}
                className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-md active:scale-95"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                  <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.664-.699c.983.537 1.834.825 2.8.825 3.181 0 5.768-2.586 5.768-5.766 0-3.18-2.587-5.766-5.772-5.766zm3.393 8.167c-.145.405-.838.775-1.171.823-.332.049-.766.075-2.227-.525-1.874-.77-3.076-2.678-3.17-2.802-.093-.125-.764-1.017-.764-1.939 0-.922.484-1.376.656-1.564.172-.188.375-.235.5-.235.125 0 .25.002.359.007.116.005.27-.044.422.322.156.375.531 1.297.578 1.391.047.094.078.203.016.328-.062.125-.094.203-.187.312-.094.109-.198.244-.282.328-.094.094-.192.196-.083.383.109.188.486.802 1.042 1.297.717.639 1.321.837 1.509.93.188.094.297.078.406-.047.109-.125.469-.547.594-.734.125-.188.25-.156.422-.094.172.062 1.094.516 1.281.609.188.094.312.141.359.219.047.078.047.453-.098.858z" />
                </svg>
                <span>WhatsApp Merchant</span>
              </a>
              {(listing.company?.contactPhone || listing.contact) && (
                <a
                  href={`tel:${(listing.company?.contactPhone || listing.contact).replace(/[^0-9]/g, "")}`}
                  className="py-2.5 px-3 rounded-xl bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-slate-800 dark:text-zinc-200 text-xs font-bold transition-all flex items-center justify-center active:scale-95"
                  aria-label="Call Store"
                >
                  <PhoneIcon className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      );
    }

    // Booking / Inquiry Flow
    let primaryActionText = "Book Now";
    if (itemType === "PROPERTY") primaryActionText = "Schedule a Tour";
    if (itemType === "AUTO") primaryActionText = "Book Inspection";
    if (itemType === "SERVICE") primaryActionText = "Book Service";

    return (
      <div className="sticky top-24 bg-white/95 dark:bg-zinc-900/90 backdrop-blur-xl p-8 rounded-[2.5rem] border border-slate-200/80 dark:border-zinc-800 shadow-2xl shadow-slate-200/50 dark:shadow-none space-y-6">
        <div>
          <p className="text-slate-400 dark:text-zinc-500 text-xs font-black uppercase tracking-widest mb-2">
            Estimated Pricing
          </p>
          <div className="text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            {new Intl.NumberFormat("en-KE", {
              style: "currency",
              currency: "KES",
              maximumFractionDigits: 0,
            }).format(listing.finalPrice || listing.sellingPrice || 0)}
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-100/70 dark:bg-zinc-950 flex justify-between items-center">
          <div>
            <span className="text-[10px] font-black text-slate-400 dark:text-zinc-500 uppercase tracking-widest block mb-1">
              Status
            </span>
            <p className="text-slate-900 dark:text-white font-bold text-sm">
              {listing.status === "ACTIVE" || !listing.status ? "Available / Open" : "Currently Unavailable"}
            </p>
          </div>
          {product.capabilities.isPhysicalAsset ? (
            <ShieldCheckIcon className="w-6 h-6 text-amber-500" />
          ) : (
            <CalendarDaysIcon className="w-6 h-6 text-indigo-500" />
          )}
        </div>

        <div className="space-y-3">
          {product.capabilities.canBookSession && (
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setModalType("showing");
                setIsScheduleOpen(true);
              }}
              className="w-full py-5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl shadow-amber-500/20 transition-all flex items-center justify-center gap-2"
            >
              <CalendarDaysIcon className="w-5 h-5" />
              {primaryActionText}
            </motion.button>
          )}

          {product.capabilities.canInquire && (
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setModalType("inquiry");
                setIsScheduleOpen(true);
              }}
              className="w-full py-5 border-2 border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-900 dark:text-white rounded-2xl font-black text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-2"
            >
              <InformationCircleIcon className="w-5 h-5 text-amber-500" />
              {itemType === "SERVICE" ? "Inquire Further" : "Request Details & Offer"}
            </motion.button>
          )}
        </div>

        {/* Verified Merchant Store Info */}
        <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 space-y-2.5">
          <div className="flex items-center gap-2">
            <MapPinIcon className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="text-xs font-black text-slate-900 dark:text-white truncate">
              {listing.company?.address || "Nairobi, Kenya"}
            </span>
          </div>
          <a
            href={`https://wa.me/${(listing.company?.contactPhone || listing.contact || "254706448146").replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
              `Hi, I'm inquiring about "${displayTitle}" on Ghuba.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackWhatsAppClick?.({ marketplaceListingId: listing.id, listingId: listing.id })}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
          >
            <span>Direct WhatsApp Inquiry</span>
          </a>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 font-sans text-slate-900 dark:text-zinc-100 pb-32 transition-colors duration-300">

      {/* Lightbox / Gallery Modal */}
      <AnimatePresence>
        {isGalleryOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-4"
          >
            <button
              onClick={() => setIsGalleryOpen(false)}
              aria-label="Close Lightbox"
              className="absolute top-6 right-6 md:top-8 md:right-8 text-white/70 hover:text-white z-[110] transition-colors p-2 rounded-full bg-white/10"
            >
              <XMarkIcon className="w-8 h-8" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handlePrevImage();
              }}
              aria-label="Previous Image"
              className="absolute left-4 md:left-12 p-3 md:p-4 text-white bg-white/10 hover:bg-white/20 rounded-full backdrop-blur-md z-[110] transition-all"
            >
              <ChevronLeftIcon className="w-6 h-6 md:w-8 md:h-8" />
            </button>
            <motion.div
              key={currentImageIndex}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", damping: 20 }}
              className="relative w-full h-full max-w-6xl flex items-center justify-center"
            >
              {gallery[currentImageIndex]?.type === "VIDEO" ? (
                <div className="relative w-full h-full max-h-[85vh] flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl">
                  <UnifiedReelPlayer
                    src={gallery[currentImageIndex].url}
                    poster={gallery[currentImageIndex].posterUrl}
                    isActive={true}
                    isAdjacent={true}
                    isMuted={false}
                    loop={true}
                    objectFit="contain"
                  />
                </div>
              ) : (
                <Image
                  src={gallery[currentImageIndex]?.url || resolvedMedia.primaryImageUrl}
                  alt={`Gallery View ${currentImageIndex + 1}`}
                  fill
                  className="object-contain"
                  loader={customLoader}
                  priority
                  sizes="100vw"
                />
              )}
            </motion.div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleNextImage();
              }}
              aria-label="Next Image"
              className="absolute right-4 md:right-12 p-3 md:p-4 text-white bg-white/10 hover:bg-white/20 rounded-full backdrop-blur-md z-[110] transition-all"
            >
              <ChevronRightIcon className="w-6 h-6 md:w-8 md:h-8" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Navigation */}
      <nav className="sticky top-0 z-40 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-zinc-800/80 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4 stroke-[2.5]" /> Back
          </button>
          <div className="flex items-center gap-3">
            {resolvedMedia.hasVideo && (
              <button
                type="button"
                onClick={() => {
                  setCurrentImageIndex(0);
                  setIsGalleryOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-amber-500/20 active:scale-95"
              >
                <VideoCameraIcon className="w-4 h-4 text-slate-950" />
                <span>Watch Video</span>
              </button>
            )}
            <button
              aria-label="Share listing"
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: displayTitle, url: window.location.href }).catch(() => { });
                }
              }}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 rounded-full transition-colors text-slate-700 dark:text-zinc-200"
            >
              <ShareIcon className="w-4 h-4" />
            </button>
            <button
              aria-label="Like listing"
              onClick={() => toggleLike(listing.id)}
              className={`p-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 rounded-full transition-colors ${likedItems[listing.id] ? "text-amber-500" : "text-slate-400"
                }`}
            >
              <HeartIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 md:px-6 pt-8 md:pt-12">
        {/* Title & Metadata Info */}
        <div className="mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 mb-4 rounded-full bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-[10px] font-black uppercase tracking-widest">
            {listing.category || "Ghuba Marketplace"}
          </div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 dark:text-white uppercase italic leading-none mb-4">
            {displayTitle}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-slate-500 dark:text-zinc-400 font-medium text-sm mt-4">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-200/60 dark:bg-zinc-800/80 text-[11px] font-extrabold uppercase tracking-widest text-slate-800 dark:text-zinc-200">
              {product.capabilities.canAddToCart && (
                <>
                  <TagIcon className="w-4 h-4 text-amber-500" /> Buy Online
                </>
              )}
              {!product.capabilities.canAddToCart && product.capabilities.isPhysicalAsset && (
                <>
                  <LockClosedIcon className="w-4 h-4 text-amber-500" /> Physical Asset / Inquire
                </>
              )}
              {!product.capabilities.canAddToCart && itemType === "SERVICE" && (
                <>
                  <CalendarDaysIcon className="w-4 h-4 text-indigo-500" /> Bookable Service
                </>
              )}
            </div>

            {(locationData.name || listing.locationName || locationData.address) && (
              <div className="flex items-center gap-1.5">
                <MapPinIcon className="w-5 h-5 text-amber-500" />
                <span className="font-semibold text-slate-700 dark:text-zinc-300">
                  {locationData.name || listing.locationName}
                  {locationData.state ? `, ${locationData.state}` : ""}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-amber-500">
              <StarIcon className="w-5 h-5 fill-current" />
              <span className="text-slate-900 dark:text-zinc-100 font-bold">
                {listing.providerRating || "4.9"} Ratings
              </span>
            </div>
          </div>
        </div>

        {/* Bento Gallery Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-2 md:gap-4 h-[400px] md:h-[550px] rounded-[2.5rem] overflow-hidden mb-12 shadow-2xl shadow-slate-200/60 dark:shadow-none bg-slate-200 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
          <div
            className="col-span-1 md:col-span-2 md:row-span-2 relative group cursor-pointer overflow-hidden"
            onClick={() => {
              setCurrentImageIndex(0);
              setIsGalleryOpen(true);
            }}
          >
            {gallery[0]?.type === "VIDEO" ? (
              <div className="relative w-full h-full">
                <Image
                  src={gallery[0].posterUrl || resolvedMedia.posterUrl || resolvedMedia.primaryImageUrl}
                  loader={customLoader}
                  alt="Video Showcase"
                  fill
                  className="object-cover transition-transform duration-1000 group-hover:scale-105"
                  priority
                />
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center transition-colors group-hover:bg-black/40">
                  <div className="w-16 h-16 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                    <VideoCameraIcon className="w-8 h-8 ml-0.5" />
                  </div>
                </div>
                <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 bg-black/70 backdrop-blur-md text-white text-xs font-black px-3 py-1.5 rounded-full shadow-lg border border-white/10 uppercase tracking-wider">
                  <VideoCameraIcon className="w-4 h-4 text-amber-400" />
                  <span>Watch Video Showcase</span>
                </div>
              </div>
            ) : (
              <>
                <Image
                  src={gallery[0]?.url || resolvedMedia.primaryImageUrl}
                  loader={customLoader}
                  alt="Primary Feature"
                  fill
                  className="object-cover transition-transform duration-1000 group-hover:scale-105"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              </>
            )}
          </div>

          {gallery.slice(1, 5).map((item, idx) => (
            <div
              key={idx}
              className="relative group cursor-pointer hidden md:block overflow-hidden"
              onClick={() => {
                setCurrentImageIndex(idx + 1);
                setIsGalleryOpen(true);
              }}
            >
              <Image
                src={item.thumbnailUrl || item.posterUrl || item.url}
                loader={customLoader}
                alt={`Listing View ${idx + 1}`}
                fill
                className="object-cover transition-transform duration-1000 group-hover:scale-105"
              />
              {item.type === "VIDEO" && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center pointer-events-none">
                  <VideoCameraIcon className="w-6 h-6 text-amber-400 drop-shadow-md" />
                </div>
              )}
              {idx === 3 && gallery.length > 5 && (
                <div className="absolute inset-0 bg-zinc-950/75 flex flex-col items-center justify-center backdrop-blur-sm group-hover:bg-zinc-950/60 transition-all">
                  <Square2StackIcon className="w-8 h-8 text-amber-400 mb-2" />
                  <span className="text-white font-black text-xs uppercase tracking-widest">
                    +{gallery.length - 5} More Media
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Content & Action Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-16">
          <div className="lg:col-span-2 space-y-12">
            {renderSpecsGrid()}

            <section>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-6 flex items-center gap-3">
                <InformationCircleIcon className="w-8 h-8 text-amber-500" /> Overview
              </h2>
              <p className="text-slate-700 dark:text-zinc-300 text-lg leading-relaxed font-medium whitespace-pre-line">
                {listing.description ||
                  "Intuitively designed and engineered to meet your expectations."}
              </p>
            </section>

            {/* Sub-configurations for properties */}
            {itemType === "PROPERTY" && Array.isArray(listing.bedrooms) && listing.bedrooms.length > 0 && (
              <section>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-6">Unit Configurations</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {listing.bedrooms.map((unit, idx) => (
                    <UnitCard key={idx} unit={unit} type="Configuration" />
                  ))}
                </div>
              </section>
            )}

            {/* Amenities Grid */}
            {Array.isArray(listing.amenities) && listing.amenities.length > 0 && (
              <section>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-6">Included Features</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {listing.amenities.map((item, idx) => {
                    const Icon = getAmenityIcon(item);
                    return (
                      <motion.div
                        whileHover={{ x: 5 }}
                        key={idx}
                        className="flex items-center gap-4 p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-sm transition-all group hover:border-amber-500/50"
                      >
                        <div className="p-3 bg-slate-100 dark:bg-zinc-950 rounded-xl group-hover:bg-amber-500/10 text-slate-400 group-hover:text-amber-500 transition-colors">
                          <Icon className="w-6 h-6" />
                        </div>
                        <span className="font-bold text-slate-800 dark:text-zinc-200 capitalize">
                          {item.replace(/_/g, " ")}
                        </span>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Provider Card */}
            {!product.capabilities.canAddToCart && (
              <div className="bg-slate-900 dark:bg-zinc-900 rounded-[2.5rem] p-8 md:p-12 text-white relative overflow-hidden border border-slate-800 shadow-2xl">
                <div className="absolute right-0 top-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
                <div className="relative z-10 flex flex-col sm:flex-row items-center gap-8">
                  <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-amber-500 to-amber-300 text-slate-950 flex items-center justify-center text-4xl font-black shadow-2xl shrink-0">
                    {host.name.charAt(0)}
                  </div>
                  <div className="flex-1 text-center sm:text-left">
                    <h3 className="text-3xl font-black mb-1 text-white">{host.name}</h3>
                    <p className="text-amber-400 text-xs font-black uppercase tracking-widest mb-6">{host.role}</p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setModalType("inquiry");
                          setIsScheduleOpen(true);
                        }}
                        className="px-6 py-3 bg-white/10 hover:bg-white/20 rounded-xl text-white font-bold text-sm transition-colors flex items-center gap-2"
                      >
                        <EnvelopeIcon className="w-5 h-5 text-amber-400" /> Message
                      </button>
                      {host.phone && (
                        <a
                          href={`tel:${host.phone}`}
                          className="px-6 py-3 bg-amber-500 hover:bg-amber-400 rounded-xl text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 transition-all flex items-center gap-2"
                        >
                          <PhoneIcon className="w-5 h-5" /> Call Representative
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Action Sidebar */}
          <div className="lg:col-span-1">{renderActionSidebar()}</div>
        </div>

        {/* Product Comments & Discussion */}
        <div className="mt-16">
          <ProductCommentsSection listingId={listing.id} />
        </div>

        {/* Infinite Discovery / Similar Listings Section */}
        {(similarItems.length > 0 || isLoadingSimilar || hasMoreSimilar) && (
          <section className="mt-20 sm:mt-24 pb-24 lg:pb-12">
            <div className="flex items-center justify-between mb-6 sm:mb-8">
              <div>
                <span className="text-amber-500 font-extrabold text-[11px] sm:text-xs uppercase tracking-widest block mb-1">
                  Discover More
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  Similar &amp; Recommended Listings
                </h2>
              </div>
            </div>

            {/* Responsive 2-Column Mobile Grid, 3-Col Tablet, 4-Col Desktop */}
            {similarItems.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
                {similarItems.map((item, idx) => (
                  <div key={item._id || item.id || idx} className="h-full">
                    <GhubaProductCard
                      product={item}
                      toggleLike={toggleLike}
                      likedItems={likedItems}
                      addToCart={addToCart}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Observer Sentinel */}
            <div ref={sentinelRef} className="h-4 w-full" />

            {/* Seamless Loading Spinner */}
            {isLoadingSimilar && (
              <div className="flex items-center justify-center py-8 gap-2 text-slate-500 dark:text-zinc-400 text-xs font-bold">
                <div className="w-4 h-4 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
                <span>Discovering more listings...</span>
              </div>
            )}

            {/* Caught-Up Indicator */}
            {!hasMoreSimilar && similarItems.length > 0 && (
              <div className="py-10 text-center text-xs font-bold text-slate-400 dark:text-zinc-500">
                <span>✨ You&apos;ve explored all recommendations</span>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Sticky Mobile Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-zinc-800/80 px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500 block leading-tight">
            Price
          </span>
          <span className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums truncate block">
            KES {liveFinalPrice.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={`https://wa.me/${(listing.company?.contactPhone || listing.contact || "254706448146").replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
              `Hi, I'm inquiring about "${displayTitle}" (KES ${liveFinalPrice.toLocaleString()}) on Ghuba.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackWhatsAppClick?.({ marketplaceListingId: listing.id, listingId: listing.id })}
            className="p-3 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 active:scale-95 transition-all"
            aria-label="WhatsApp Inquiry"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.711 2.598 2.664-.699c.983.537 1.834.825 2.8.825 3.181 0 5.768-2.586 5.768-5.766 0-3.18-2.587-5.766-5.772-5.766zm3.393 8.167c-.145.405-.838.775-1.171.823-.332.049-.766.075-2.227-.525-1.874-.77-3.076-2.678-3.17-2.802-.093-.125-.764-1.017-.764-1.939 0-.922.484-1.376.656-1.564.172-.188.375-.235.5-.235.125 0 .25.002.359.007.116.005.27-.044.422.322.156.375.531 1.297.578 1.391.047.094.078.203.016.328-.062.125-.094.203-.187.312-.094.109-.198.244-.282.328-.094.094-.192.196-.083.383.109.188.486.802 1.042 1.297.717.639 1.321.837 1.509.93.188.094.297.078.406-.047.109-.125.469-.547.594-.734.125-.188.25-.156.422-.094.172.062 1.094.516 1.281.609.188.094.312.141.359.219.047.078.047.453-.098.858z" />
            </svg>
          </a>

          {product.capabilities.canAddToCart ? (
            <button
              type="button"
              onClick={handleAddToCart}
              className={`px-5 py-3 rounded-xl font-black text-xs uppercase tracking-wider text-slate-950 shadow-lg flex items-center gap-2 active:scale-95 transition-all ${justAddedToCart
                ? "bg-amber-600 shadow-amber-600/25"
                : "bg-amber-500 hover:bg-amber-400 shadow-amber-500/25"
                }`}
            >
              <ShoppingBagIcon className="w-4 h-4" />
              <span>{justAddedToCart ? "Added!" : "Add to Cart"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setModalType(product.capabilities.canBookSession ? "showing" : "inquiry");
                setIsScheduleOpen(true);
              }}
              className="px-5 py-3 rounded-xl font-black text-xs uppercase tracking-wider text-slate-950 bg-amber-500 hover:bg-amber-400 shadow-lg shadow-amber-500/25 active:scale-95 transition-all flex items-center gap-2"
            >
              <CalendarDaysIcon className="w-4 h-4" />
              <span>{primaryBookingActionText}</span>
            </button>
          )}
        </div>
      </div>

      {/* Booking / Inquiry Modal */}
      <AnimatePresence>
        {isScheduleOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] bg-slate-900/70 dark:bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white dark:bg-zinc-900 rounded-[2.5rem] w-full max-w-lg p-8 relative shadow-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden my-8"
            >
              <button
                type="button"
                onClick={() => setIsScheduleOpen(false)}
                className="absolute top-6 right-6 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors bg-slate-100 dark:bg-zinc-800 p-2 rounded-full"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>

              <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-2">
                {modalType === "showing" ? "Schedule a Tour / Service" : "Send Inquiry"}
              </h2>
              <p className="text-slate-500 dark:text-zinc-400 text-sm mb-8 font-medium">
                {modalType === "showing"
                  ? "Pick a date and time that works best for you."
                  : "We'll get back to you with details as soon as possible."}
              </p>

              {isSuccess ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <div className="w-20 h-20 bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center mb-6">
                    <CheckCircleIcon className="w-10 h-10" />
                  </div>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2">Request Submitted!</h3>
                  <p className="text-slate-500 dark:text-zinc-400 text-sm font-medium">
                    Our representative will contact you shortly to confirm details.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleScheduleSubmit} className="space-y-5">
                  {scheduleError && (
                    <div className="p-3 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-sm font-bold rounded-xl border border-rose-500/20">
                      {scheduleError}
                    </div>
                  )}

                  <FormField label="Full Name" icon={UserIcon}>
                    <input
                      required
                      type="text"
                      name="clientName"
                      value={formData.clientName}
                      onChange={handleFormChange}
                      className="w-full bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 text-sm focus:ring-2 focus:ring-amber-500 outline-none text-slate-900 dark:text-white transition-all font-medium"
                      placeholder="Jane Doe"
                    />
                  </FormField>

                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="Email" icon={EnvelopeIcon}>
                      <input
                        required
                        type="email"
                        name="clientEmail"
                        value={formData.clientEmail}
                        onChange={handleFormChange}
                        className="w-full bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 text-sm focus:ring-2 focus:ring-amber-500 outline-none text-slate-900 dark:text-white transition-all font-medium"
                        placeholder="jane@example.com"
                      />
                    </FormField>
                    <FormField label="Phone" icon={PhoneIcon}>
                      <input
                        required
                        type="tel"
                        name="clientPhone"
                        value={formData.clientPhone}
                        onChange={handleFormChange}
                        className="w-full bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 text-sm focus:ring-2 focus:ring-amber-500 outline-none text-slate-900 dark:text-white transition-all font-medium"
                        placeholder="+254..."
                      />
                    </FormField>
                  </div>

                  {modalType === "showing" && (
                    <div className="grid grid-cols-2 gap-4">
                      <FormField label="Preferred Date" icon={CalendarDaysIcon}>
                        <input
                          required
                          type="date"
                          name="preferredDate"
                          value={formData.preferredDate}
                          onChange={handleFormChange}
                          className="w-full bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 text-sm focus:ring-2 focus:ring-amber-500 outline-none text-slate-900 dark:text-white transition-all font-medium"
                        />
                      </FormField>
                      <FormField label="Preferred Time" icon={ClockIcon}>
                        <input
                          required
                          type="time"
                          name="preferredTime"
                          value={formData.preferredTime}
                          onChange={handleFormChange}
                          className="w-full bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl py-3 pl-12 pr-4 text-sm focus:ring-2 focus:ring-amber-500 outline-none text-slate-900 dark:text-white transition-all font-medium"
                        />
                      </FormField>
                    </div>
                  )}

                  <div className="relative">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-zinc-500 block mb-2">
                      Message
                    </label>
                    <textarea
                      name="message"
                      rows={3}
                      value={formData.message}
                      onChange={handleFormChange}
                      className="w-full bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4 text-sm focus:ring-2 focus:ring-amber-500 outline-none text-slate-900 dark:text-white transition-all resize-none font-medium"
                      placeholder={
                        modalType === "showing"
                          ? "Any specific requirements for your appointment?"
                          : "What would you like to know about this listing?"
                      }
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-4 mt-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-xl font-black text-sm uppercase tracking-widest shadow-xl shadow-amber-500/20 transition-all flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <span className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <CheckCircleIcon className="w-5 h-5" />
                        {modalType === "showing" ? "Confirm Booking" : "Send Inquiry"}
                      </>
                    )}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}