"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  Suspense,
} from "react";
import Modal from "./Modal";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  XMarkIcon,
  BoltIcon,
  Cog6ToothIcon,
  TagIcon,
  CurrencyDollarIcon,
  PhotoIcon,
  MapPinIcon,
  DocumentMagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import Stepper from "./Stepper";
import { CATEGORY_STEPS } from "@/constant/CATEGORY_STEPS";
import { FORM_COMPONENTS } from "@/constant/FORM_COMPONENTS";
import { STEP_LABELS } from "@/constant/STEP_LABELS";
import CategoryPicker from "./CategoryPicker";
import PricingDetails from "./PricingDetails";
import LocationPicker from "./LocationPicker";
import ImageUploader, { UnifiedMediaItem } from "./ImageUploader";
import DynamicCategoryAttributesForm, { ListingCompletenessBar } from "./ghuba/seller/DynamicCategoryAttributesForm";
import { extractUnifiedAttributesFromRecord, resolveCategoryAttributes } from "@/lib/marketplace/categoryAttributeRegistry";
import { uploadSingleMedia } from "@/lib/media/unifiedUploadEngine";
import { uploadPrivateDigitalAssets } from "@/lib/digital-products/client-upload";
import { MarketListingForm, ProductForm, IStoreCategory, ILocation } from "@/types/typings";
import ProductVariants from "./ProductVariants";
import SocialSeoPreview from "./marketplace/SocialSeoPreview";
import SyncStatusBadge from "./marketplace/SyncStatusBadge";


// NOTE: keep API constants consistent with your app's env
const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

////////////////////////////////////////////////////////////////////////////////
// Constants & API
//////////////////////////////////////////////////////////////////////////////// const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

////////////////////////////////////////////////////////////////////////////////
// Small utilities reused from the product modal design
////////////////////////////////////////////////////////////////////////////////
function useDebouncedCallback<T extends (...a: any[]) => void>(fn: T, wait = 1000) {
  const t = React.useRef<number | null>(null);
  return React.useCallback((...args: Parameters<T>) => {
    if (t.current) window.clearTimeout(t.current);
    t.current = window.setTimeout(() => fn(...args), wait);
  }, [fn, wait]);
}

function Toast({ msg, onClose }: { msg: string; onClose?: () => void }) {
  useEffect(() => {
    const id = setTimeout(() => onClose && onClose(), 3000);
    return () => clearTimeout(id);
  }, [onClose]);
  return (
    <div className="fixed bottom-6 right-6 z-[9999] bg-gray-900 text-white px-4 py-2 rounded-lg shadow-lg">
      {msg}
    </div>
  );
}

function useAutoSaveDraft(key: string, data: any, enabled = true) {
  const [status, setStatus] = useState<"saved" | "saving" | "idle">("idle");
  const save = useCallback((payload: any) => {
    if (!enabled) return;
    setStatus("saving");
    try {
      localStorage.setItem(key, JSON.stringify(payload));
      setStatus("saved");
    } catch (e) {
      setStatus("idle");
    }
  }, [key, enabled]);

  const debouncedSave = useDebouncedCallback(save, 1200);

  useEffect(() => {
    if (!enabled) return;
    debouncedSave(data);
  }, [data, debouncedSave, enabled]);

  const restore = useCallback(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }, [key]);

  const clear = useCallback(() => localStorage.removeItem(key), [key]);

  return { status, restore, clear };
}

////////////////////////////////////////////////////////////////////////////////
// Upload helpers
////////////////////////////////////////////////////////////////////////////////
// utils/uploadFiles.ts
export async function uploadFiles(
  files: File[],
  type: "image" | "video" | "book",
  onProgress?: (progress: number, file: File) => void,
  companyId?: string
): Promise<{ url: string; key: string; contentType: string }[]> {
  if (!files?.length) return [];

  const uploads = files.map(async (file) => {
    try {
      const result = await uploadSingleMedia(file, {
        companyId,
        category: type,
        processVariants: type === "image",
        onProgress: (p) => {
          if (onProgress) {
            onProgress(p.percentage, file);
          }
        },
      });

      return {
        url: result.cdnUrl || result.url,
        key: result.key,
        contentType: result.contentType,
      };
    } catch (err) {
      console.error("❌ Upload error:", err);
      throw err;
    }
  });

  return Promise.all(uploads);
}

////////////////////////////////////////////////////////////////////////////////
// Converters / Payload builders
////////////////////////////////////////////////////////////////////////////////
function productToListingForm(
  p?: ProductForm | null | undefined,
  cat?: IStoreCategory | undefined,
  companyId?: string | undefined
): MarketListingForm {
  // Keep this converter forgiving; copy a sensible default mapping from product fields
  // to market listing fields. Most fields are 1:1.
  // const cat = (categories && categories.find((c) => c.categoryId === p?.productCategoryId)) ?? null;

  return {
    id: "",
    productId: p?.id ?? "",
    sellerType: "ADMIN",
    companyId: p?.companyId ?? companyId,
    propertyTypeId: p?.propertyTypeId || "",
    commissionRateId: "",

    name: p?.name ?? "",
    description: p?.description ?? undefined,
    longDescription: p?.longDescription ?? undefined,

    productCategoryId: p?.productCategoryId ?? "",
    category: p?.category ?? cat ?? null,
    subCategory: p?.subCategory || null,
    subCategoryName: p?.subCategoryName ?? "",
    tags: p?.tags ?? [],

    quantity: p?.quantity ?? 0,
    buyingPrice: 0,
    sellingPrice: p?.sellingPrice ?? 0,
    discount: p?.discount ?? 0,
    finalPrice: p?.finalPrice ?? p?.sellingPrice ?? 0,
    profitMargin: 0,
    pricingTiers: p?.pricingTiers ?? [],

    startDealDate: p?.startDealDate?.toString() || null,
    endDealDate: p?.endDealDate?.toString() || null,

    isAvailable: p?.isAvailable ?? false,
    isOnOffer: p?.isOnOffer ?? false,
    isFlashDeal: p?.isFlashDeal ?? false,
    isNewArrival: p?.isNewArrival ?? false,
    isDiscounted: p?.isDiscounted ?? false,
    isFeatured: p?.isFeatured ?? false,

    delivery: p?.deliveryMethod === "DELIVERY",
    paymentOption: (p as any)?.paymentOption || "AT SHOP",
    showOnGhuba: true,

    contactName: p?.contactName ?? "",
    contact: p?.contact ?? "",
    email: p?.email ?? undefined,
    locationName: p?.locationName ?? "",
    location: p?.location ? JSON.parse(JSON.stringify(p.location)) : null,
    locationId: (p as any)?.locationId ?? undefined,
    latitude: p?.latitude ?? 0.0,
    longitude: p?.longitude ?? 0.0,

    model: p?.model ?? "",
    color: p?.color ?? [],
    size: p?.size ?? [],
    weight: p?.weight ?? [],
    condition: p?.condition ?? "",
    dimensions: p?.dimensions ?? "",
    material: p?.material ?? [],

    make: p?.make ?? "",
    trim: p?.trim ?? "",
    type: p?.type ?? "",
    mileage: p?.mileage ?? "",
    engineType: p?.engineType ?? "",
    engineSize: p?.engineSize ?? 0,
    horsepower: (p as any)?.horsepower ?? 0,
    torque: (p as any)?.torque ?? 0,
    fuelType: (p as any)?.fuelType ?? "",
    fuelEconomy: (p as any)?.fuelEconomy ?? "",

    transmission: p?.transmission ?? "",
    drivetrain: p?.drivetrain ?? "",
    vin: p?.vin ?? "",
    logbookStatus: p?.logbookStatus ?? "",
    serviceHistory: p?.serviceHistory ?? "",
    negotiable: p?.negotiable ?? false,
    financingAvailable: p?.financingAvailable ?? false,
    tradeIn: p?.tradeIn ?? false,
    features: p?.features ?? [],

    hourlyRate: p?.hourlyRate,
    minimumHours: p?.minimumHours,
    minNoticePeriod: p?.minNoticePeriod,
    maxBookingAhead: p?.maxBookingAhead,
    totalCapacity: p?.totalCapacity,
    currentBookedCount: (p as any)?.currentBookedCount,
    providerRating: p?.providerRating,
    bookingSlots: p?.bookingSlots,
    requiredClientInfo: p?.requiredClientInfo,
    fulfillmentStatus: p?.fulfillmentStatus,
    deliveryMethod: p?.deliveryMethod,

    bedrooms: p?.bedrooms ?? [],
    studios: p?.studios ?? [],
    bathrooms: p?.bathrooms ?? 0,
    area: p?.area ?? "",
    serviceSchedule: p?.serviceSchedule ?? "",
    availabilityStart: p?.availabilityStart || null,
    availabilityEnd: p?.availabilityEnd || null,
    amenities: p?.amenities ?? [],

    ingredients: p?.ingredients ?? "",
    usageInstructions: p?.usageInstructions ?? "",
    expirationDate: p?.expirationDate?.toString() || null,

    fabricComposition: p?.fabricComposition ?? "",
    careInstructions: p?.careInstructions ?? "",
    energyRating: p?.energyRating ?? "",
    warrantyPeriod: p?.warrantyPeriod ?? "",
    applianceDimensions: (p as any)?.applianceDimensions,

    commissionStartDate: null,
    commissionEndDate: null,

    author: p?.author ?? "",
    publisher: p?.publisher ?? "",
    isbn: p?.isbn ?? "",
    tax: (p as any)?.tax,
    shippingCost: (p as any)?.shippingCost,

    status: "ACTIVE",
    collectionId: p?.collectionId,
    year: p?.year ?? (new Date()).getFullYear(),

    brand: (p as any)?.brand ?? null,
    option: (p as any)?.option ?? [],

    previousOwners: (p as any)?.previousOwners ?? null,
    tireCondition: (p as any)?.tireCondition ?? "",
    accidentalHistory: (p as any)?.accidentalHistory ?? false,

    digitalUrl: (p as any)?.digitalUrl ?? "",
    autoDeliver: (p as any)?.autoDeliver ?? false,
    duration: undefined,

    images: p?.images ?? [],
    videos: p?.videos ?? [],
    ebooks: p?.ebooks ?? [],

    listingTransactionType: p?.listingTransactionType,
    listingMarketStatus: p?.listingMarketStatus,
    listingSystemStatus: p?.listingSystemStatus
    // NOTE: videos are not part of the standard ProductForm -> MarketListingForm conversion in original code
  } as MarketListingForm;
}

function buildListingPayload(
  f: MarketListingForm,
  imageUrls: any[],
  videoUrls: any[],
  bookUrls: any[]
): any {
  return {
    id: f.id || undefined,
    sellerType: f.sellerType,
    companyId: f.companyId,
    productId: f.productId,
    images: imageUrls || [],
    videos: videoUrls || [],
    ebooks: bookUrls || [],
    name: f.name,
    description: f.description || null,
    longDescription: f.longDescription || null,
    quantity: f.quantity,
    productCategoryId: f.productCategoryId,
    category: f.category || null,
    subCategory: f.subCategory || null,
    subCategoryName: f.subCategoryName || null,
    tags: f.tags,
    option: f.option,
    brand: f.brand || null,
    model: f.model || null,
    color: f.color,
    size: f.size,
    weight: f.weight || null,
    condition: f.condition || null,
    dimensions: f.dimensions || null,
    material: f.material,
    profitMargin: 0,
    discount: f.discount,
    buyingPrice: 0,
    sellingPrice: f.sellingPrice,
    finalPrice: f.finalPrice,
    pricingTiers: f.pricingTiers,
    startDealDate: f.startDealDate,
    endDealDate: f.endDealDate,
    isAvailable: f.isAvailable,
    isOnOffer: f.isOnOffer,
    isFlashDeal: f.isFlashDeal,
    isNewArrival: f.isNewArrival,
    isDiscounted: f.isDiscounted,
    isFeatured: f.isFeatured,
    delivery: f.delivery,
    paymentOption: f.paymentOption || null,
    showOnGhuba: f.showOnGhuba,
    contactName: f.contactName || null,
    contact: f.contact || null,
    email: f.email || null,
    locationName: f.locationName || null,
    location: f.location || null,
    locationId: f.locationId || null,
    latitude: f.latitude,
    longitude: f.longitude,
    make: f.make || null,
    trim: f.trim || null,
    type: f.type || null,
    mileage: f.mileage || null,
    engineType: f.engineType || null,
    engineSize: f.engineSize,
    horsepower: (f as any).horsepower,
    torque: (f as any).torque,
    fuelType: (f as any).fuelType || null,
    fuelEconomy: (f as any).fuelEconomy || null,
    transmission: f.transmission || null,
    drivetrain: f.drivetrain || null,
    vin: f.vin || null,
    logbookStatus: f.logbookStatus || null,
    serviceHistory: f.serviceHistory || null,
    negotiable: f.negotiable,
    financingAvailable: f.financingAvailable,
    tradeIn: f.tradeIn,
    features: f.features || [],
    previousOwners: f.previousOwners,
    tireCondition: f.tireCondition || null,
    accidentalHistory: f.accidentalHistory,
    tax: f.tax,
    shippingCost: f.shippingCost,
    author: f.author || null,
    publisher: f.publisher || null,
    isbn: f.isbn || null,
    fabricComposition: f.fabricComposition || null,
    careInstructions: f.careInstructions || null,
    energyRating: f.energyRating || null,
    warrantyPeriod: f.warrantyPeriod || null,
    applianceDimensions: f.applianceDimensions || null,
    ingredients: f.ingredients || null,
    usageInstructions: f.usageInstructions || null,
    expirationDate: f.expirationDate,
    amenities: f.amenities,
    bedrooms: f.bedrooms,
    studios: f.studios,
    bathrooms: f.bathrooms,
    area: f.area || null,
    serviceSchedule: f.serviceSchedule || null,
    availabilityStart: f.availabilityStart,
    availabilityEnd: f.availabilityEnd,
    bookingSlots: f.bookingSlots || [],
    minNoticePeriod: f.minNoticePeriod || null,
    maxBookingAhead: f.maxBookingAhead || null,
    requiredClientInfo: f.requiredClientInfo || null,
    fulfillmentStatus: f.fulfillmentStatus || null,
    totalCapacity: f.totalCapacity,
    currentBookedCount: f.currentBookedCount,
    providerRating: f.providerRating,
    hourlyRate: f.hourlyRate,
    minimumHours: f.minimumHours,
    deliveryMethod: f.deliveryMethod || null,
    digitalUrl: f.digitalUrl || null,
    autoDeliver: f.autoDeliver,
    status: f.status,
    collectionId: f.collectionId || null,
    year: f.year,
    listingTransactionType: f.listingTransactionType,
    listingMarketStatus: f.listingMarketStatus,
    listingSystemStatus: f.listingSystemStatus,
  };
}

////////////////////////////////////////////////////////////////////////////////
// Hook: market listing form state (keeps logic similar to product modal)
////////////////////////////////////////////////////////////////////////////////
function useMarketListingForm(
  product?: ProductForm | undefined | null,
  marketListItem?: MarketListingForm | undefined | null,
  companyId?: string,
  categories?: IStoreCategory[]
) {
  const getInitial = useCallback((): MarketListingForm => {
    const raw: Partial<MarketListingForm> = marketListItem || {};
    const p: ProductForm | null = product ?? null;


    const cat: IStoreCategory | undefined = (categories && categories.find(
      (c) =>
        Boolean(raw?.productCategoryId) &&
        (c.categoryId === raw.productCategoryId ||
          c.category?.id === raw.productCategoryId ||
          c.id === raw.productCategoryId)
    )) ?? undefined;

    // If editing a market list item, prefer its values; otherwise convert from product
    const base = marketListItem ? { ...productToListingForm(p ?? undefined, cat), ...marketListItem, companyId, category: cat } : productToListingForm(p ?? undefined, cat);

    return base as MarketListingForm;
  }, [product, marketListItem, companyId, categories]);

  const [formData, setFormData] = useState<MarketListingForm>(getInitial);

  // recalc prices when core numeric fields change
  useEffect(() => {
    const buyingPrice = formData.buyingPrice ?? 0;
    const sellingPrice = formData.sellingPrice ?? 0;
    const discount = formData.discount ?? 0;
    const finalPrice = Math.max(sellingPrice - (sellingPrice * discount) / 100, 0);
    const profitMargin = buyingPrice > 0 ? ((finalPrice - buyingPrice) / buyingPrice) * 100 : 0;
    // only update if changed to avoid infinite rerender loops
    setFormData((f) => {
      if (f.finalPrice === finalPrice && f.profitMargin === profitMargin) return f;
      return { ...f, finalPrice, profitMargin };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.buyingPrice, formData.sellingPrice, formData.discount]);

  const updateField = useCallback(
    <K extends keyof MarketListingForm>(name: K, value: MarketListingForm[K]) => {
      setFormData((f) => ({ ...f, [name]: value }));
    },
    []
  );

  // keep form in sync if initial props change
  useEffect(() => {
    setFormData(getInitial());
  }, [getInitial]);

  return { formData, updateField, setFormData };
}

////////////////////////////////////////////////////////////////////////////////
// Fast Mode Section Types
////////////////////////////////////////////////////////////////////////////////
type FastModeSection = "core" | "details" | "pricing" | "variants" | "media" | "location" | "review";

const FAST_MODE_SECTIONS: { id: FastModeSection; label: string; icon: React.ElementType }[] = [
  { id: "core", label: "Core Details", icon: TagIcon },
  { id: "details", label: "Details", icon: Cog6ToothIcon },
  { id: "pricing", label: "Pricing", icon: CurrencyDollarIcon },
  { id: "variants", label: "Variants", icon: PhotoIcon },
  { id: "media", label: "Media", icon: PhotoIcon },
  { id: "location", label: "Location", icon: MapPinIcon },
  { id: "review", label: "Review", icon: DocumentMagnifyingGlassIcon },
];

////////////////////////////////////////////////////////////////////////////////
// Fast Mode Review Component
////////////////////////////////////////////////////////////////////////////////
function FastModeReview({
  formData,
  images,
  videos,
  ebooks,
  onJumpTo,
}: {
  formData: MarketListingForm;
  images: UnifiedMediaItem[];
  videos: UnifiedMediaItem[];
  ebooks: UnifiedMediaItem[];
  onJumpTo: (section: FastModeSection) => void;
}) {
  // Safely extract category display name with proper fallback chain
  const category = formData.category as { displayName?: string; name?: string } | null;
  const categoryName = category?.displayName || category?.name || "Not selected";

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-gray-800">Review Your Listing</h2>
      <p className="text-gray-500 text-sm">Double-check all details before submitting.</p>

      {/* Core Section */}
      <div className="bg-gray-50 rounded-lg p-4 border">
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-semibold text-gray-700 flex items-center gap-2">
            <TagIcon className="h-5 w-5 text-indigo-500" />
            Core Details
          </h3>
          <button
            onClick={() => onJumpTo("core")}
            className="text-sm text-indigo-600 hover:underline"
          >
            Edit
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div><span className="text-gray-500">Name:</span> {formData.name || "—"}</div>
          <div><span className="text-gray-500">Category:</span> {categoryName}</div>
        </div>
      </div>

      {/* Pricing Section */}
      <div className="bg-gray-50 rounded-lg p-4 border">
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-semibold text-gray-700 flex items-center gap-2">
            <CurrencyDollarIcon className="h-5 w-5 text-green-500" />
            Pricing
          </h3>
          <button
            onClick={() => onJumpTo("pricing")}
            className="text-sm text-indigo-600 hover:underline"
          >
            Edit
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div><span className="text-gray-500">Buying Price:</span> {formData.buyingPrice || 0}</div>
          <div><span className="text-gray-500">Selling Price:</span> {formData.sellingPrice || 0}</div>
          <div><span className="text-gray-500">Discount:</span> {formData.discount || 0}%</div>
          <div><span className="text-gray-500">Final Price:</span> {formData.finalPrice?.toFixed(2) || "0.00"}</div>
          <div><span className="text-gray-500">Profit Margin:</span> {formData.profitMargin?.toFixed(2) || "0.00"}%</div>
        </div>
      </div>

      {/* Media Section */}
      <div className="bg-gray-50 rounded-lg p-4 border">
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-semibold text-gray-700 flex items-center gap-2">
            <PhotoIcon className="h-5 w-5 text-purple-500" />
            Media
          </h3>
          <button
            onClick={() => onJumpTo("media")}
            className="text-sm text-indigo-600 hover:underline"
          >
            Edit
          </button>
        </div>
        <div className="text-sm">
          <span className="text-gray-500">Images:</span> {images.length} |{" "}
          <span className="text-gray-500">Videos:</span> {videos.length} |{" "}
          <span className="text-gray-500">Books:</span> {ebooks.length}
        </div>
        {images.length > 0 && (
          <div className="flex gap-2 mt-2 overflow-x-auto">
            {images.slice(0, 4).map((img) => (
              <img
                key={img.id}
                src={img.url}
                alt="Preview"
                className="h-16 w-16 object-cover rounded"
              />
            ))}
            {images.length > 4 && (
              <div className="h-16 w-16 bg-gray-200 rounded flex items-center justify-center text-xs text-gray-500">
                +{images.length - 4}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Location Section */}
      <div className="bg-gray-50 rounded-lg p-4 border">
        <div className="flex justify-between items-center mb-3">
          <h3 className="font-semibold text-gray-700 flex items-center gap-2">
            <MapPinIcon className="h-5 w-5 text-red-500" />
            Location
          </h3>
          <button
            onClick={() => onJumpTo("location")}
            className="text-sm text-indigo-600 hover:underline"
          >
            Edit
          </button>
        </div>
        <div className="text-sm">
          {formData.locationName || formData.locationId ? (
            <span>{formData.locationName || "Location selected"}</span>
          ) : (
            <span className="text-gray-400 italic">No location selected</span>
          )}
        </div>
      </div>
    </div>
  );
}

////////////////////////////////////////////////////////////////////////////////
// Fast Mode Stepper Component
////////////////////////////////////////////////////////////////////////////////
function FastModeStepper({
  currentSection,
  onSectionChange,
}: {
  currentSection: FastModeSection;
  onSectionChange: (section: FastModeSection) => void;
}) {
  return (
    <div className="flex justify-center mb-4">
      <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-full overflow-x-auto">
        {FAST_MODE_SECTIONS.map((section, idx) => {
          const Icon = section.icon;
          const isActive = currentSection === section.id;
          const currentIdx = FAST_MODE_SECTIONS.findIndex((s) => s.id === currentSection);
          const isCompleted = idx < currentIdx;

          return (
            <button
              key={section.id}
              onClick={() => onSectionChange(section.id)}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${isActive
                  ? "bg-indigo-600 text-white shadow"
                  : isCompleted
                    ? "bg-green-100 text-green-700 hover:bg-green-200"
                    : "text-gray-500 hover:bg-gray-200"
                }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{section.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

////////////////////////////////////////////////////////////////////////////////
// Main Component
////////////////////////////////////////////////////////////////////////////////
export default function ProductMarketModal({
  showRequestProductModal,
  setShowRequestProductModal,
  product,
  marketListItem,
  companyId,
  categories,
  locations,
  ebookType = false,
  refreshInventory
}: AddToProductMarketModalProps) {
  const { formData, updateField, setFormData } = useMarketListingForm(
    product,
    marketListItem,
    companyId,
    categories
  );

  // Mode state: Fast Mode (default) vs Advanced Mode
  const [mode, setMode] = useState<"fast" | "advanced">("fast");

  // Fast Mode section state
  const [fastSection, setFastSection] = useState<FastModeSection>("core");

  // local UI state
  const [images, setImages] = useState<UnifiedMediaItem[]>([]);
  const [videos, setVideos] = useState<UnifiedMediaItem[]>([]);
  const [ebooks, setBooks] = useState<UnifiedMediaItem[]>([]);
  const [step, setStep] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [vinLookupBusy, setVinLookupBusy] = useState(false);
  const [vinLookupMessage, setVinLookupMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Sync unified media state when formData changes
  useEffect(() => {
    setImages(
      formData.images?.map((img: any, idx: number) => ({
        id: img.url || `server-img-${idx}`,
        url: typeof img === 'string' ? img : img.url,
        source: 'server',
        file: undefined,
        title: "Untitled Image",
        author: "Unknown",
        coverPreviewUrl: undefined,
        fileName: undefined,
      })) || []
    );
  }, [formData.images]);

  useEffect(() => {
    setVideos(
      formData.videos?.map((vid: any, idx: number) => ({
        id: vid.url || `server-vid-${idx}`,
        url: typeof vid === 'string' ? vid : vid.url,
        source: 'server',
        title: "Untitled Video",
        author: "Unknown",
        coverPreviewUrl: undefined,
        fileName: undefined,
      })) || []
    );
  }, [formData.videos]);

  useEffect(() => {
    if (ebooks.length > 0 && ebooks.some(b => b.source === 'local')) return; // Preserve local files
    setBooks(
      formData.ebooks?.map((book: any, idx: number) => ({
        id: book.url || `server-book-${idx}`,
        url: typeof book === 'string' ? book : book.url,
        source: 'server',
        title: book.title || "Untitled Book",
        author: "Unknown",
        coverPreviewUrl: undefined,
        fileName: undefined,
      })) || []
    );
  }, [formData.ebooks]);

  // draft autosave (useAutoSaveDraft behavior preserved)
  const draftKey = useMemo(() => `market-listing-draft-${companyId}-${product?.id || "new"}`, [companyId, product?.id]);
  const { status: autosaveStatus, restore, clear } = useAutoSaveDraft(draftKey, formData, true);

  const [savedDraft, setSavedDraft] = useState<any | null>(null);

  useEffect(() => {
    // Check for draft if create flow and draft exists
    if (!product && !marketListItem) {
      const draft = restore();
      if (draft && (draft.name || draft.sellingPrice || draft.category)) {
        setSavedDraft(draft);
      }
    }
  }, [product, marketListItem, restore]);

  // Dynamic steps based on category with robust fallback
  const categoryKey = useMemo(() => {
    const categoryName =
      (formData.category as any)?.displayName?.trim?.() ||
      (formData.category as any)?.name ||
      "";

    if (categoryName.toLowerCase() === "cars") {
      return formData.subCategoryName || categoryName;
    }

    return categoryName;
  }, [formData.category, formData.subCategoryName]);

  const stepsForCategory = useMemo(() => {
    if (CATEGORY_STEPS[categoryKey]) return CATEGORY_STEPS[categoryKey];
    const lower = categoryKey.toLowerCase();
    if (
      lower.includes("car") ||
      lower.includes("auto") ||
      lower.includes("vehicle") ||
      lower.includes("motor") ||
      lower.includes("truck") ||
      lower.includes("bike")
    ) {
      return CATEGORY_STEPS["Automotive"] || [1, 3, 4, 5, 7, 8, 10, 12, 14, 11];
    }
    if (
      lower.includes("property") ||
      lower.includes("real estate") ||
      lower.includes("house") ||
      lower.includes("land") ||
      lower.includes("apartment")
    ) {
      return CATEGORY_STEPS["Real Estate"] || [1, 2, 19, 7, 8, 10, 18, 12, 13, 11];
    }
    return CATEGORY_STEPS["Electronics"] || [1, 2, 3, 7, 8, 9, 10, 12, 11];
  }, [categoryKey]);

  const lastStepIndex = stepsForCategory.length;
  const isFirstStep = step === 1;
  const isLastStep = step === lastStepIndex;
  const currentDynamicStep = stepsForCategory[step - 1] || 1;

  const FormComponent = useMemo(() => FORM_COMPONENTS[currentDynamicStep] ?? null, [currentDynamicStep]);

  // handle input generically
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const target = e.target as HTMLInputElement;
      const { name, type } = target;
      let val: any = target.value;

      if (type === "checkbox") {
        val = target.checked;
      } else if (
        [
          "discount",
          "buyingPrice",
          "sellingPrice",
          "finalPrice",
          "profitMargin",
          "quantity",
          "engineSize",
          "horsepower",
          "torque",
          "previousOwners",
          "year",
          "bathrooms",
          "hourlyRate",
          "minimumHours",
          "totalCapacity",
          "currentBookedCount",
          "providerRating",
          "tax",
          "shippingCost",
        ].includes(name)
      ) {
        const parsed = parseFloat(val as string);
        if (isNaN(parsed)) val = undefined;
        else val = parsed;
      } else if (val === "") {
        val = undefined;
      }

      updateField(name as keyof MarketListingForm, val as any);
    },
    [updateField]
  );

  const handleCategoryChange = useCallback(
    (cat: IStoreCategory | null) => {
      updateField("category", cat as any);
      updateField(
        "productCategoryId",
        (cat as any)?.categoryId || (cat as any)?.category?.id || (cat as any)?.id || ""
      );
      updateField("subCategory", null);
      updateField("subCategoryName", "");
      updateField("brand", null);
    },
    [updateField]
  );

  const handleSubCategoryChange = useCallback(
    (sub: any) => {
      updateField("subCategory", sub);
      updateField("subCategoryName", sub?.name || "");
    },
    [updateField]
  );

  const handleBrandChange = useCallback((b: string) => updateField("brand", b), [updateField]);

  const handleLocationSelect = useCallback((locationId: string | null, locationDetails?: ILocation | null) => {
    updateField("locationId", locationId ?? undefined);
    updateField("location", locationDetails ? JSON.stringify(locationDetails) : null);
    updateField("locationName", locationDetails?.name || "");
    updateField("latitude", locationDetails?.latitude ?? 0);
    updateField("longitude", locationDetails?.longitude ?? 0);
  }, [updateField]);

  // load from product
  // const handleLoadFromProduct = useCallback(() => {
  //   const initial = productToListingForm(product ?? undefined, categories, companyId);
  //   Object.entries(initial).forEach(([key, val]) =>
  //     updateField(key as keyof MarketListingForm, val as any)
  //   );
  //   setToast("Loaded data from product");
  // }, [product, categories, companyId, updateField]);

  // drag to go back (mobile)
  const handleDragEnd = (_: any, info: any) => {
    if (info.offset.x > 80 && !isFirstStep) setStep((s) => Math.max(1, s - 1));
  };

  // Save / submit
  // VALIDATION: Validate minimally before submit - require name, productCategoryId, and sellingPrice
  // This is non-blocking but protective validation as per requirements
  const handleCreateListing = useCallback(async () => {
    // Minimal validation: name, category, and sellingPrice are required
    if (!formData.name || !formData.name.trim()) {
      setToast("Please enter a product name");
      return;
    }
    if (!formData.productCategoryId) {
      setToast("Please select a category");
      return;
    }
    if (!formData.sellingPrice || formData.sellingPrice <= 0) {
      setToast("Please enter a valid selling price");
      return;
    }

    if (!window.confirm("Create listing?")) return;
    setLoading(true);
    try {

      // 1. Filter local files that need uploading (uploadFiles helper preserved)
      const newImageItems = images.filter(i => i.source === "local" && i.file);
      const newVideoItems = videos.filter(v => v.source === "local" && v.file);
      const newBookItems = ebooks.filter(b => b.source === "local" && b.file);

      // 2. Create upload promises for new files (parallel upload logic preserved)
      const uploadImagePromises = newImageItems.map(item =>
        uploadFiles([item.file!], "image", (progress, file) => {
          console.log(`Uploading image ${file.name}: ${progress}%`);
        }, companyId).then(result => ({ id: item.id, url: result[0].url }))
      );

      const uploadVideoPromises = newVideoItems.map(item =>
        uploadFiles([item.file!], "video", (progress, file) => {
          console.log(`Uploading video ${file.name}: ${progress}%`);
        }, companyId).then(result => ({ id: item.id, url: result[0].url }))
      );

      const uploadBookPromises = newBookItems.map(item =>
        uploadFiles([item.file!], "book", (progress, file) => {
          console.log(`Uploading book ${file.name}: ${progress}%`);
        }, companyId).then(result => ({ id: item.id, url: result[0].url }))
      );

      // 3. Run all uploads in parallel
      const [uploadedImages, uploadedVideos, uploadedBooks] = await Promise.all([
        Promise.all(uploadImagePromises),
        Promise.all(uploadVideoPromises),
        Promise.all(uploadBookPromises),
      ]);

      // 4. Create lookup maps for quick access
      const imageUrlMap = new Map(uploadedImages.map(i => [i.id, i.url]));
      const videoUrlMap = new Map(uploadedVideos.map(v => [v.id, v.url]));
      const bookUrlMap = new Map(uploadedBooks.map(b => [b.id, b.url]));

      // 5. Build final URL arrays (server + newly uploaded) - urls sent as strings
      const finalImageUrls = images
        .map(img => (img.source === "server" ? img.url : imageUrlMap.get(img.id)!))
        .filter(Boolean);

      const finalVideoUrls = videos
        .map(vid => (vid.source === "server" ? vid.url : videoUrlMap.get(vid.id)!))
        .filter(Boolean);

      const finalBookUrls = ebooks
        .map(book => (book.source === "server" ? book.url : bookUrlMap.get(book.id)!))
        .filter(Boolean);


      // 6. Build payload using buildListingPayload (API COMPLIANCE: payload keys preserved)
      // Category string conversion: use displayName || name || raw category
      const categoryForPayload = formData.category as { displayName?: string; name?: string } | null;
      const payload = {
        ...buildListingPayload(
          {
            ...formData,
            type: ebookType ? "ebook" : formData.type,
            category: categoryForPayload?.displayName || categoryForPayload?.name || formData.category,
            companyId: companyId,
          } as MarketListingForm,
          finalImageUrls,
          finalVideoUrls,
          finalBookUrls
        ),
        ...((formData as any).categoryAttributes
          ? { categoryAttributes: (formData as any).categoryAttributes }
          : {}),
      };

      const res = await fetch(`${apiBaseUrl}/admin/post-market-list`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "include",
      });

      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.message || res.statusText || "Failed to create listing");
      }

      const createdJson = await res.json().catch(() => null);
      const createdListingId =
        createdJson?.data?.id ||
        createdJson?.listing?.id ||
        createdJson?.id ||
        (formData as any)?.id ||
        null;

      // Phase 6: Automatically register attached local digital/book files as private S3 DigitalProductAssets
      if (createdListingId && newBookItems.length > 0) {
        await uploadPrivateDigitalAssets({
          companyId,
          listingId: String(createdListingId),
          files: newBookItems.map((b) => b.file!).filter(Boolean),
          title: formData.name || undefined,
          assetType: ebookType ? "EBOOK" : undefined,
        });
      }

      setToast("Listing created!");
      clear();
      setShowRequestProductModal(false);
      refreshInventory?.();

    } catch (err: any) {
      console.error(err);
      setToast(err?.message || "Error creating listing");
    } finally {
      setLoading(false);
    }
  }, [images, videos, ebooks, formData, companyId, clear, setShowRequestProductModal, ebookType]);


  // progress % for Advanced Mode
  const progress = Math.round((step / Math.max(1, lastStepIndex)) * 100);

  // progress % for Fast Mode
  const fastSectionIndex = FAST_MODE_SECTIONS.findIndex((s) => s.id === fastSection);
  const fastProgress = Math.round(((fastSectionIndex + 1) / FAST_MODE_SECTIONS.length) * 100);

  // Fast Mode navigation helpers
  const isFirstFastSection = fastSection === "core";
  const isLastFastSection = fastSection === "review";

  const goToNextFastSection = () => {
    const idx = FAST_MODE_SECTIONS.findIndex((s) => s.id === fastSection);
    if (idx < FAST_MODE_SECTIONS.length - 1) {
      setFastSection(FAST_MODE_SECTIONS[idx + 1].id);
    }
  };

  const goToPrevFastSection = () => {
    const idx = FAST_MODE_SECTIONS.findIndex((s) => s.id === fastSection);
    if (idx > 0) {
      setFastSection(FAST_MODE_SECTIONS[idx - 1].id);
    }
  };

  // small animation container variants
  const containerVar = {
    hidden: { opacity: 0, y: 12 },
    show: { opacity: 1, y: 0, transition: { when: "beforeChildren", staggerChildren: 0.02 } },
  };

  // Extract brands from either StoreCategory.allBrands or nested ProductCategory.allBrands
  const categoryBrands = useMemo(() => {
    const cat = formData.category as { allBrands?: string[]; category?: { allBrands?: string[] } } | null;
    if (Array.isArray(cat?.allBrands) && cat.allBrands.length > 0) return cat.allBrands;
    if (Array.isArray(cat?.category?.allBrands)) return cat.category.allBrands;
    return [];
  }, [formData.category]);

  // Fast Mode Review Component with Social & Search Preview
  const FastModeReview = ({
    formData,
    images,
    videos,
    ebooks,
    onJumpTo,
  }: {
    formData: any;
    images: any[];
    videos: any[];
    ebooks: any[];
    onJumpTo: (sec: any) => void;
  }) => {
    const primaryImage =
      images.find((i) => i.url)?.url ||
      (typeof images[0] === "string" ? images[0] : undefined);
    const stock = formData.quantity || 1;

    return (
      <div className="space-y-6">
        {/* Sync Health & Status Banner */}
        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/40 dark:to-purple-950/40 border border-indigo-100 dark:border-indigo-900/50 rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <SyncStatusBadge product={formData} />
              <span className="text-xs font-bold text-gray-500">
                • Holding: {stock} units
              </span>
            </div>
            <h4 className="text-base font-extrabold text-gray-900 dark:text-white">
              {formData.name || "Untitled Product"}
            </h4>
            <p className="text-xs text-gray-500">
              Publishing to Ghuba Marketplace and store tenant domain with real-time inventory quantity sync.
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              Selling Price
            </p>
            <p className="text-xl font-black text-indigo-600">
              KES {Number(formData.sellingPrice || 0).toLocaleString()}
            </p>
          </div>
        </div>

        {/* Social & Google Search Real-Time Preview */}
        <SocialSeoPreview
          title={formData.name || ""}
          description={formData.description || formData.longDescription || ""}
          price={formData.sellingPrice || 0}
          imageUrl={primaryImage}
          stock={stock}
        />

        {/* Quick Field Audit & Jump to Section */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <button
            type="button"
            onClick={() => onJumpTo("core")}
            className="p-3.5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-left hover:border-indigo-500 transition group cursor-pointer"
          >
            <p className="text-[10px] font-bold text-gray-400 uppercase">Category</p>
            <p className="font-bold text-gray-800 dark:text-gray-200 truncate group-hover:text-indigo-600">
              {formData.category?.displayName || formData.category?.name || "Selected"}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onJumpTo("details")}
            className="p-3.5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-left hover:border-indigo-500 transition group cursor-pointer"
          >
            <p className="text-[10px] font-bold text-gray-400 uppercase">Title & Details</p>
            <p className="font-bold text-gray-800 dark:text-gray-200 truncate group-hover:text-indigo-600">
              {formData.name || "Not set"}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onJumpTo("pricing")}
            className="p-3.5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-left hover:border-indigo-500 transition group cursor-pointer"
          >
            <p className="text-[10px] font-bold text-gray-400 uppercase">Pricing & Stock</p>
            <p className="font-bold text-gray-800 dark:text-gray-200 truncate group-hover:text-indigo-600">
              KES {Number(formData.sellingPrice || 0).toLocaleString()} ({stock} units)
            </p>
          </button>
          <button
            type="button"
            onClick={() => onJumpTo("media")}
            className="p-3.5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-left hover:border-indigo-500 transition group cursor-pointer"
          >
            <p className="text-[10px] font-bold text-gray-400 uppercase">Media</p>
            <p className="font-bold text-gray-800 dark:text-gray-200 truncate group-hover:text-indigo-600">
              {images.length} images, {videos.length} videos
            </p>
          </button>
        </div>
      </div>
    );
  };

  // Render Fast Mode section content
  const renderFastModeContent = () => {
    switch (fastSection) {
      case "core":
        return (
          <div className="space-y-6">
            {/* Category Picker - reuses existing component */}
            <CategoryPicker
              formData={{ category: formData.category, subCategory: formData.subCategory, brand: formData.brand }}
              categories={categories}
              filteredBrands={
                resolveCategoryAttributes(
                  (formData.category as any)?.displayName ||
                    (formData.category as any)?.category?.name ||
                    (formData.category as any)?.name ||
                    "",
                  formData.subCategoryName || ""
                ).some((a) => a.key === "make" || a.key === "brand")
                  ? []
                  : categoryBrands
              }
              onCategoryChange={handleCategoryChange}
              onSubCategoryChange={handleSubCategoryChange}
              onBrandChange={(b) => updateField("brand", b as any)}
            />
          </div>
        );

      case "details":
        return (
          <div className="space-y-6">
            {/* Inline Product Name Input for Fast Mode */}
            <div className="bg-white rounded-lg border p-4 shadow-sm">
              <label htmlFor="fast-name" className="block text-sm font-medium text-gray-700 mb-2">
                Product Name <span className="text-red-500">*</span>
              </label>
              <input
                id="fast-name"
                type="text"
                name="name"
                value={formData.name || ""}
                onChange={handleInputChange}
                placeholder="Enter product name..."
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
              <p className="text-xs text-gray-500 mt-1">This will be the main title of your product.</p>
            </div>

            {/* Optional: Description field */}
            <div className="bg-white rounded-lg border p-4 shadow-sm">
              <label htmlFor="fast-description" className="block text-sm font-medium text-gray-700 mb-2">
                Description (optional)
              </label>
              <textarea
                id="fast-description"
                name="description"
                value={formData.description || ""}
                onChange={handleInputChange}
                placeholder="Describe your product..."
                rows={3}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm resize-none"
              />
            </div>

            {(() => {
              const catLabel = String(
                (formData.category as any)?.displayName || (formData.category as any)?.name || formData.subCategoryName || "",
              ).toLowerCase();
              const isAuto =
                catLabel.includes("vehicle") ||
                catLabel.includes("car") ||
                catLabel.includes("auto") ||
                catLabel.includes("motor") ||
                catLabel.includes("truck") ||
                Boolean(formData.make || formData.vin);
              if (!isAuto) return null;
              return (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={formData.vin || ""}
                      onChange={(e) => updateField("vin", e.target.value.toUpperCase())}
                      placeholder="Enter 17-char VIN or Registration Plate to auto-fill..."
                      className="flex-1 px-3 py-2 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={vinLookupBusy || !formData.vin || formData.vin.trim().length < 4}
                      onClick={async () => {
                        setVinLookupBusy(true);
                        setVinLookupMessage(null);
                        try {
                          const res = await fetch(
                            `/api/admin/automotive/vin-decode?vin=${encodeURIComponent(formData.vin || "")}`,
                            { credentials: "include" },
                          );
                          const json = await res.json().catch(() => ({}));
                          const specs = json?.data?.specs;
                          if (res.ok && json?.data?.found && specs) {
                            if (specs.make) updateField("make", specs.make);
                            if (specs.model) updateField("model", specs.model);
                            if (specs.year) updateField("year", specs.year);
                            if (specs.fuelType) updateField("fuelType" as any, specs.fuelType);
                            if (specs.transmission) updateField("transmission", specs.transmission);
                            if (specs.drivetrain) updateField("drivetrain" as any, specs.drivetrain);
                            if (specs.engineSize) updateField("engineSize", specs.engineSize);
                            if (specs.type) updateField("type", specs.type);
                            if (specs.trim) updateField("trim" as any, specs.trim);
                            setVinLookupMessage(`Auto-filled from ${json.data.source === "NHTSA_VPIC" ? "NHTSA VIN Registry" : "Dealership History"}.`);
                          } else {
                            setVinLookupMessage("No automatic match found; enter specs manually below.");
                          }
                        } catch {
                          setVinLookupMessage("Lookup unavailable; enter specs manually below.");
                        } finally {
                          setVinLookupBusy(false);
                        }
                      }}
                      className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                    >
                      {vinLookupBusy ? "Decoding..." : "Auto-Fill Specs"}
                    </button>
                  </div>
                  {vinLookupMessage && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{vinLookupMessage}</p>
                  )}
                </div>
              );
            })()}

            <DynamicCategoryAttributesForm
              category={(formData.category as any)?.displayName || (formData.category as any)?.name || ""}
              subCategoryName={formData.subCategoryName || ""}
              values={extractUnifiedAttributesFromRecord(formData as any)}
              onChange={(key, val) => {
                if (["make", "model", "year", "mileage", "fuelType", "transmission", "drivetrain", "trim", "type", "engineSize", "logbookStatus", "serviceHistory", "previousOwners", "negotiable", "financingAvailable", "tradeIn", "condition", "color", "size", "material", "dimensions", "area", "bathrooms", "amenities", "locationName", "listingTransactionType", "warrantyPeriod", "deliveryMethod", "duration", "totalCapacity", "author", "isbn", "brand"].includes(key)) {
                  updateField(key as any, val);
                } else {
                  updateField("categoryAttributes" as any, {
                    ...((formData as any).categoryAttributes || {}),
                    [key]: val,
                  });
                }
              }}
              mode="full"
            />

            <ListingCompletenessBar
              name={formData.name}
              category={(formData.category as any)?.displayName || (formData.category as any)?.name}
              subCategoryName={formData.subCategoryName ?? undefined}
              description={formData.description ?? undefined}
              price={formData.sellingPrice}
              quantity={formData.quantity}
              images={images}
              attributes={extractUnifiedAttributesFromRecord(formData as any)}
            />
          </div>
        );

      case "pricing":
        return (
          // PRICING DERIVATION: finalPrice and profitMargin are derived values computed in useEffect
          // These are read-only in the UI but included in the payload via buildListingPayload
          <PricingDetails<MarketListingForm>
            formData={formData}
            setFormData={updateField}
            costField="buyingPrice"
            revenueField="sellingPrice"
            discountField="discount"
            finalField="finalPrice"
            marginField="profitMargin"
          />
        );

      case "variants":
        return (
          // VARIANTS: Reuses VariantsManager component for sizes, colors, materials, etc.
          <ProductVariants
            formData={formData}
            setFormData={updateField as any}
          />
        );

      case "media":
        return (
          // MEDIA UPLOADS: Reuses ImageUploader (step 8) to manage images/videos/books
          <ImageUploader
            images={images}
            setImages={setImages}
            videos={videos}
            setVideos={setVideos}
            books={ebooks}
            setBooks={setBooks}
            companyId={companyId}
          />
        );

      case "location":
        return (
          // LOCATION PICKER: Sets locationId, location (stringified JSON), locationName, latitude, longitude
          <section className="bg-white p-6 rounded-lg shadow-sm border">
            <h2 className="text-lg font-semibold mb-4">Location Details</h2>
            <LocationPicker
              selectedLocationId={formData.locationId || null}
              availableLocations={locations}
              onLocationSelect={handleLocationSelect}
            />
          </section>
        );

      case "review":
        return (
          <FastModeReview
            formData={formData}
            images={images}
            videos={videos}
            ebooks={ebooks}
            onJumpTo={setFastSection}
          />
        );

      default:
        return null;
    }
  };

  return (
    <Modal isOpen={showRequestProductModal} onClose={() => setShowRequestProductModal(false)} title="" showCloseButton={false} >
      <div className="relative w-full max-w-5xl h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col">

        {/* Loading overlay */}
        <AnimatePresence>
          {loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 bg-white/70 backdrop-blur flex items-center justify-center"
            >
              <div className="animate-pulse text-gray-700">Uploading…</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Bar with Mode Toggle */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b">
          <div className="flex items-center gap-3">
            <button aria-label="close" onClick={() => setShowRequestProductModal(false)} className="p-2 rounded-md hover:bg-gray-100">
              <XMarkIcon className="h-5 w-5 text-gray-700" />
            </button>
            <div>
              <div className="text-sm font-semibold">{marketListItem ? "Edit Listing" : "Add to Marketplace"}</div>
              <div className="text-xs text-gray-500">
                {mode === "fast"
                  ? `${FAST_MODE_SECTIONS.find(s => s.id === fastSection)?.label || "Core"}`
                  : `Step ${step} of ${lastStepIndex}`}
              </div>
            </div>
          </div>

          {/* Mode Toggle (top-right) */}
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-gray-100 rounded-full p-1">
              <button
                onClick={() => setMode("fast")}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${mode === "fast"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-gray-600 hover:bg-gray-200"
                  }`}
                title="Fast Mode - Simplified flow"
              >
                <BoltIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Fast</span>
              </button>
              <button
                onClick={() => setMode("advanced")}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${mode === "advanced"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-gray-600 hover:bg-gray-200"
                  }`}
                title="Advanced Mode - Full step-by-step flow"
              >
                <Cog6ToothIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Advanced</span>
              </button>
            </div>

            {/* Progress bar */}
            <div className="w-32 hidden sm:block">
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 transition-all duration-300"
                  style={{ width: `${mode === "fast" ? fastProgress : progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <motion.div className="flex-1 overflow-y-auto px-4 py-4" variants={containerVar} initial="hidden" animate="show">

          {/* Saved Draft Alert */}
          {savedDraft && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-900 mb-4 shadow-xs">
              <div className="flex items-center gap-2">
                <span className="text-base">📝</span>
                <span>
                  Found an unsaved draft from a previous session
                  {savedDraft.name ? <strong> &ldquo;{savedDraft.name}&rdquo;</strong> : ""}.
                </span>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setFormData((d: any) => ({ ...d, ...savedDraft }));
                    setSavedDraft(null);
                    setToast("Draft restored!");
                  }}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg transition"
                >
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clear();
                    setSavedDraft(null);
                  }}
                  className="px-2 py-1 text-gray-500 hover:text-gray-700 transition font-medium"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* Fast Mode UI */}
          {mode === "fast" && (
            <>
              <FastModeStepper currentSection={fastSection} onSectionChange={setFastSection} />
              <motion.div
                key={fastSection}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ type: "spring", stiffness: 240, damping: 30 }}
                className="mt-4"
              >
                {renderFastModeContent()}
              </motion.div>
            </>
          )}

          {/* Advanced Mode UI (existing numeric step flow using CATEGORY_STEPS + FORM_COMPONENTS) */}
          {mode === "advanced" && (
            <>
              <Stepper step={step} stepsForCategory={stepsForCategory} STEP_LABELS={STEP_LABELS} />
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ type: "spring", stiffness: 240, damping: 30 }}
                className="mt-4"
              >
                {/* Step 1 always renders CategoryPicker */}
                {step === 1 ? (
                  <CategoryPicker
                    formData={{ category: formData.category, subCategory: formData.subCategory, brand: formData.brand }}
                    categories={categories}
                    filteredBrands={categoryBrands}
                    onCategoryChange={handleCategoryChange}
                    onSubCategoryChange={handleSubCategoryChange}
                    onBrandChange={(b) => updateField("brand", b as MarketListingForm["brand"])}
                  />
                ) : currentDynamicStep === 7 ? (
                  // Pricing step (7) uses PricingDetails with derived read-only values
                  <PricingDetails<MarketListingForm>
                    formData={formData}
                    setFormData={updateField}
                    costField="buyingPrice"
                    revenueField="sellingPrice"
                    discountField="discount"
                    finalField="finalPrice"
                    marginField="profitMargin"
                  />
                ) : currentDynamicStep === 18 ? (
                  // Location step (18) renders LocationPicker directly
                  <section className="bg-white p-6 rounded-lg shadow-sm">
                    <h2 className="text-lg font-semibold mb-4">Location Details</h2>
                    <LocationPicker
                      selectedLocationId={formData.locationId || null}
                      availableLocations={locations}
                      onLocationSelect={handleLocationSelect}
                    />
                  </section>
                ) : FormComponent ? (
                  // Other steps render via FORM_COMPONENTS mapping (e.g., ContactLocation at 12)
                  <Suspense fallback={<div className="p-6 text-center text-gray-500">Loading step…</div>}>
                    <FormComponent
                      formData={formData}
                      handleInputChange={handleInputChange}
                      setFormData={updateField}
                      images={images}
                      setImages={setImages}
                      videos={videos}
                      setVideos={setVideos}
                      books={ebooks}
                      setBooks={setBooks}
                    />
                  </Suspense>
                ) : (
                  <div className="p-6 text-sm text-gray-600">No form available for this step.</div>
                )}
              </motion.div>
            </>
          )}
        </motion.div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t bg-white/90 backdrop-blur-sm p-4 sticky bottom-0 left-0 right-0 z-30 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="hidden sm:flex items-center gap-2 text-gray-500 text-xs">
            Progress: {mode === "fast" ? fastProgress : progress}%{" "}
            {autosaveStatus === "saving" ? "• saving…" : autosaveStatus === "saved" ? "• saved" : ""}
          </div>

          {/* Fast Mode Navigation */}
          {mode === "fast" && (
            <div className="flex w-full sm:w-auto justify-between sm:justify-end gap-3">
              {!isFirstFastSection && (
                <button
                  onClick={goToPrevFastSection}
                  className="w-full sm:w-auto px-4 py-2 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center gap-2 text-gray-700"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                  <span className="sm:hidden">Back</span>
                </button>
              )}

              {!isLastFastSection && (
                <button
                  onClick={goToNextFastSection}
                  className="w-full sm:w-auto px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-2"
                >
                  <span className="sm:hidden">Next</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </button>
              )}

              {isLastFastSection && (
                <button
                  onClick={handleCreateListing}
                  className="w-full sm:w-auto px-4 py-2 rounded-full bg-green-600 hover:bg-green-700 text-white flex items-center justify-center gap-2"
                >
                  Submit
                  <CheckCircleIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {/* Advanced Mode Navigation */}
          {mode === "advanced" && (
            <div className="flex w-full sm:w-auto justify-between sm:justify-end gap-3">
              {!isFirstStep && (
                <button
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="w-full sm:w-auto px-4 py-2 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center gap-2 text-gray-700"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                  <span className="sm:hidden">Back</span>
                </button>
              )}

              {!isLastStep && (
                <button
                  onClick={() => setStep((s) => Math.min(lastStepIndex, s + 1))}
                  className="w-full sm:w-auto px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-2"
                >
                  <span className="sm:hidden">Next</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </button>
              )}

              {isLastStep && (
                <button
                  onClick={handleCreateListing}
                  className="w-full sm:w-auto px-4 py-2 rounded-full bg-green-600 hover:bg-green-700 text-white flex items-center justify-center gap-2"
                >
                  Submit
                  <CheckCircleIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Toast */}
        {toast && <Toast msg={toast} onClose={() => setToast(null)} />}
      </div>
    </Modal>
  );
}

interface AddToProductMarketModalProps {
  showRequestProductModal: boolean;
  setShowRequestProductModal: (open: boolean) => void;
  product?: ProductForm | undefined | null;
  marketListItem?: MarketListingForm | undefined | null;
  companyId: string;
  categories: IStoreCategory[];
  locations: ILocation[];
  ebookType?: boolean;
  refreshInventory: () => void;
}