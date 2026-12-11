"use client";

import React, {
  useState,
  useEffect,
  ChangeEvent,
  FormEvent,
  useMemo,
  useCallback,
  useReducer,
  useRef,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { checkThemeDestinationCompatibility } from "@/lib/website-builder/destination-registry";
import {
  StoreForm,
  Handlers,
  StepConfig,
  GeoLocation,
  HeroSlide,
  IStoreCategory,
  ILocation,
  IProductCategory,
  IPromotion,
  CompanyAddress
} from "@/types/typings";

import {
  storeCategorySelectionSteps,
  storeCategoryVariantSelectionSteps,
  storeProfileSteps,
  pricingSteps,
  websiteSteps,
  locationsSteps,
  paymentSteps,
} from "@/constant/STORE_SITE_STEPS";
import { useSession } from 'next-auth/react';
import { getCategoryDefaultData } from "@/lib/defaultStoreData";
import { sanitizeCategorySampleData } from "@/lib/stores/category-onboarding-registry";
import { isSafeRelativeReturnUrl } from "@/lib/stores/store-domain";
import { STORE_CATEGORY_MAP } from "@/constant/STORE_CATEGORY_MAP";
import { CompanyLocation } from "@prisma/client";
import { categoryReducer } from "@/hooks/categoryReducer";
import toast from "react-hot-toast";
import { PaymentSettings } from "../PaymentAccordion/PaymentAccordion";
import SetupWizardLayout from "./SetupWizardLayout";
import FastSetupAIModal from "../FastSetupAIModal";
import PrePublishAuditCard from "../PrePublishAuditCard";
import ImportBusinessModal from "../ImportBusinessModal";
import { ExtractedBusinessProfile } from "@/lib/stores/business-import-extractor";
import { emitOnboardingTelemetry } from "@/lib/stores/store-change-audit";
import { uploadSingleMedia } from "@/lib/media/unifiedUploadEngine";
import { SparklesIcon, ArrowDownTrayIcon } from "@heroicons/react/24/outline";

const SITE_CATEGORIES_WITH_PRICING = [
  "service provider",
  "booking & appointments",
  "portfolio & personal branding",
  "barbershop",
  "drycleaning"
];

const SITE_CATEGORIES_WITH_LOCATIONS = [
  "real estate",
  "automotive",
  "travel & tourism",
  "property management"
];

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export interface SelectedLocation {
  id: string;
  name: string;
  children: SelectedLocation[];
}

type Props = {
  siteCategories: any[];
  availableCategories: IProductCategory[];
  availableLocations: ILocation[];
  initialData?: Partial<StoreForm> & { id: string };
};



// Helper to build a selected tree from CompanyLocation[] and all Locations
const buildSelectedLocationTree = (
  selectedCompanyLocations: CompanyLocation[], // Use CompanyLocation type
  allLocationsMap: Map<string, ILocation>,
  parentId: string | null = null
): SelectedLocation[] => {
  const children: SelectedLocation[] = [];
  const directChildrenLocations = Array.from(allLocationsMap.values()).filter(
    (loc) => loc.parentId === parentId
  );

  const selectedLocMap = new Map(
    selectedCompanyLocations.map((cl) => [cl.locationId, cl]) // Use locationId
  );

  for (const loc of directChildrenLocations) {
    const isLocSelected = selectedLocMap.has(loc.id);
    const childSelectedNodes = buildSelectedLocationTree(
      selectedCompanyLocations,
      allLocationsMap,
      loc.id
    );

    if (isLocSelected || childSelectedNodes.length > 0) {
      children.push({
        id: loc.id,
        name: loc.name,
        children: childSelectedNodes,
      });
    }
  }
  return children;
};

// Helper to flatten CompanyLocation[] into a Set of location IDs
const flattenCompanyLocationsToIds = (
  companyLocations: CompanyLocation[]
): Set<string> => {
  const ids = new Set<string>();
  if (!companyLocations) return ids;
  companyLocations.forEach((cl) => ids.add(cl.locationId)); // Use locationId
  return ids;
};

// Helper to get all descendant IDs of a given location
const getAllDescendantIds = (
  location: ILocation,
  allLocationsMap: Map<string, ILocation>
): string[] => {
  const ids: string[] = [location.id];
  const queue: string[] = [location.id];
  let head = 0;

  while (head < queue.length) {
    const currentId = queue[head++];
    const children = Array.from(allLocationsMap.values()).filter(
      (loc) => loc.parentId === currentId
    );
    children.forEach((child) => {
      ids.push(child.id);
      queue.push(child.id);
    });
  }
  return ids;
};
// --- END MOCK DATA AND HELPER FUNCTIONS ---

export default function CreateStoreForm({
  siteCategories,
  availableCategories,
  availableLocations,
  initialData,
  // session
}: Props) {

  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: session, status } = useSession();

  const isEditMode = Boolean(initialData?.id);
  // Express Launch for new stores to eliminate onboarding drop-off; full setup for edit
  const [setupMode, setSetupMode] = useState<"EXPRESS" | "FULL">(isEditMode ? "FULL" : "EXPRESS");
  const [stepIndex, setStepIndex] = useState(0);

  // UPDATE: The defaultForm object is now initialized with all the fields
  // from the new, expanded StoreForm interface.
  const defaultForm: StoreForm = {
    id: "",
    name: "",
    slug: "",
    domain: "",
    hasWebsite: false,
    tagline: "",
    description: "",
    category: "",
    variant: "Standard",
    logoUrl: "",
    bannerUrl: "",
    videoUrl: "",
    contactEmail: session?.user?.email || "",
    contactPhone: "",
    address: "",
    geoLocation: { lat: 0, lng: 0 },
    openingHours: {
      mon: { open: "09:00", close: "17:00" },
      tue: { open: "09:00", close: "17:00" },
      wed: { open: "09:00", close: "17:00" },
      thu: { open: "09:00", close: "17:00" },
      fri: { open: "09:00", close: "17:00" },
      sat: { open: "", close: "" },
      sun: { open: "", close: "" },
    },

    // --- Core Relational Data ---
    socialLinks: [],
    policies: [],
    faqs: [],
    testimonials: [],
    heroSlides: [],
    promotions: [],
    projects: [],
    StoreCategory: [],

    // --- NEW: Added missing core fields ---
    currency: 'USD',
    locale: 'en-US',

    // --- NEW: Added missing relational arrays ---
    pageSections: [], // For modular page content
    appPromos: [], // For the app promotion section

    events: [], // For company/school events
    Announcement: [], // For site announcements

    addresses: [], // For multiple company addresses (locations)



    // --- JSON fields ---
    awards: [],
    metrics: [],
    stats: [],
    pricingTiers: [
      {
        name: "Basic",
        price: 0,
        features: [],
        description: "A great starting point.",
        duration: "monthly"
      }
    ],

    // --- Settings Objects ---
    seo: {
      id: "",
      description: null,
      title: null,
      keywords: [],
      // companyId: null
    },
    analyticsConfig: {
      id: "",
      // companyId: "",
      googleAnalyticsId: null,
      googleAdsId: null,
      facebookPixelId: null,
      tiktokPixelId: null,
      hotjarSiteId: null,
      isActive: false
    },
    paymentSettings: {
      id: "",
      // companyId: "", // Keep this commented or include if you use it in your component
      // --- New Enablement Flags ---
      isStripeEnabled: false, // New: Default to false
      isPaypalEnabled: false, // New: Default to false
      isMpesaEnabled: false, // New: Default to false
      isPaystackEnabled: false, // New: Default to false
      isGhubaEnabled: true, // Default to true (Ghuba Managed Payments)



      // --- Configuration Keys ---
      // Stripe
      stripePublishableKey: null,
      stripeSecretKey: null,

      paypalClientId: null,
      paypalClientSecret: null,

      // M-Pesa
      mpesaShortcode: null,
      mpesaConsumerKey: null,
      mpesaConsumerSecret: null,
      mpesaCallbackUrl: null,

      // --- Paystack Keys ---
      paystackPublicKey: null, // New: Paystack Public Key
      paystackSecretKey: null, // New: Paystack Secret Key


      // Ghuba (NEW FIELDS)
      ghubaMerchantId: null,
      ghubaApiKey: null,
      mpesaPasskey: null,
      mpesaSecret_encrypted: null,
      mpesaSecret_iv: null,
      mpesaSecret_tag: null,
      stripeSecret_encrypted: null,
      stripeSecret_iv: null,
      stripeSecret_tag: null,
      paypalSecret_encrypted: null,
      paypalSecret_iv: null,
      paypalSecret_tag: null,
      paystackSecret_encrypted: null,
      paystackSecret_iv: null,
      paystackSecret_tag: null,
      ghubaSecret_encrypted: null,
      ghubaSecret_iv: null,
      ghubaSecret_tag: null,
      whatsappPaymentsEnabled: false,
      whatsappPaymentConfirmationRequired: false,
      whatsappPaymentInstructions: null
    },
    shippingSettings: {
      id: "",
      // companyId: "",
      carrierName: null,
      trackingUrl: null,
      regions: null,
      enablePickup: null,
      pickupInstructions: null,

      standardRate: 0.00,
      expressRate: 0.00,
    },
    blogs: [],
    companyCategoryId: "",

    // This would be populated in a different form, but needs to be in the type
    marketplaceListings: [],
    Writer: [],
    salesAgents: [],
    Doctor: [],
    Podcast: [],
    CompanyLocation: [],
    courses: [],

    services: [],
    site: null,
    userId: null,
    createdAt: null,
    updatedAt: null,
    deletedAt: null,
    sEOId: null,
    settings: null,
    Collection: [],
    CoreValues: [],
    Expert: [],
    packages: [],
    Educator: [],
    destinations: [],
    tourPackages: [],

    partnerLogos: [],
    founderName: "",
    founderQuote: "",
    founderImage: "",
    coFounders: [],

    // --- Theme / Design Settings ---
    themeSettings: {
      primaryColor: "#EA580C",
      secondaryColor: "#FB923C",
      fontFamily: "Inter, sans-serif",
      layoutStyle: "default",
    },
    galleries: [],
    subscription: null,
    whatsappSettings: undefined
  };


  const [form, setForm] = useState<StoreForm>(() => {
    let initialForm = initialData && initialData.id ? { ...defaultForm, ...initialData } : defaultForm;
    if (!initialData?.id && typeof window !== "undefined") {
      try {
        const savedDraft = localStorage.getItem("salesmanpro_store_draft");
        if (savedDraft) {
          const parsed = JSON.parse(savedDraft);
          if (parsed && typeof parsed === "object" && (parsed.name || parsed.category || parsed.slug)) {
            initialForm = { ...defaultForm, ...parsed };
          }
        }
      } catch (e) {
        // Ignore parse error
      }
    }
    // FIX: Ensure companyLocations is always an array, even if initialData provides null/undefined
    initialForm.CompanyLocation = initialData?.CompanyLocation || initialForm.CompanyLocation || [];
    return initialForm;
  });

  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [draftSyncState, setDraftSyncState] = useState<
    "idle" | "saving" | "saved" | "offline" | "conflict"
  >("idle");
  const [lastServerSavedAt, setLastServerSavedAt] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingAiProposal, setPendingAiProposal] = useState<{
    section: string;
    data: Record<string, any>;
    isFallback: boolean;
    generatedAt: number;
  } | null>(null);
  const [aiTone, setAiTone] = useState<"professional" | "luxury" | "friendly" | "local_kenyan">("professional");
  const [proposalFields, setProposalFields] = useState<Record<string, boolean>>({
    tagline: true,
    description: true,
    seoTitle: true,
    seoDescription: true,
    keywords: true,
  });
  const [showImportModal, setShowImportModal] = useState(false);
  const initialSnapshotRef = useRef<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const draftIdRef = useRef<string | null>(null);
  const draftVersionRef = useRef<number | null>(null);
  const hasHydratedServerDraftRef = useRef(false);
  const prevCategoryRef = useRef<string | undefined>(undefined);
  const prevVariantRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (initialSnapshotRef.current === null) {
      initialSnapshotRef.current = JSON.stringify(form);
      return;
    }
    const currentSnapshot = JSON.stringify(form);
    setIsDirty(currentSnapshot !== initialSnapshotRef.current);
  }, [form]);

  useEffect(() => {
    if (typeof window !== "undefined" && !initialData?.id) {
      const saved = localStorage.getItem("salesmanpro_store_draft");
      if (saved) {
        setHasSavedDraft(true);
      }
    }
  }, [initialData?.id]);

  // Cross-device server draft hydration (Desktop <-> Mobile Web <-> Android)
  useEffect(() => {
    if (initialData?.id || !session?.user?.id || hasHydratedServerDraftRef.current) return;
    hasHydratedServerDraftRef.current = true;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/stores/drafts", { method: "GET" });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const serverDraft = json?.data;
        if (!serverDraft || !serverDraft.payload || cancelled) return;

        draftIdRef.current = serverDraft.id || null;
        draftVersionRef.current = typeof serverDraft.version === "number" ? serverDraft.version : 1;
        setLastServerSavedAt(serverDraft.lastSavedAt || serverDraft.updatedAt || null);
        setDraftSyncState("saved");
        setHasSavedDraft(true);

        // Only hydrate form from server if user hasn't already edited locally
        setForm((prev) => {
          const hasLocalInput = Boolean(prev.name || prev.slug || prev.category);
          if (hasLocalInput) return prev;
          const hydrated = { ...defaultForm, ...serverDraft.payload };
          hydrated.CompanyLocation = hydrated.CompanyLocation || [];
          initialSnapshotRef.current = JSON.stringify(hydrated);
          return hydrated;
        });

        if (serverDraft.setupMode === "FULL" || serverDraft.setupMode === "EXPRESS") {
          setSetupMode(serverDraft.setupMode);
        }
        if (typeof serverDraft.currentStep === "number" && serverDraft.currentStep >= 0) {
          setStepIndex(serverDraft.currentStep);
        }
      } catch {
        // Offline or network error: local draft fallback remains intact
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialData?.id, session?.user?.id]);

  const handleClearDraft = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("salesmanpro_store_draft");
      localStorage.removeItem("storeForm");
    }
    const draftIdToDelete = draftIdRef.current;
    draftIdRef.current = null;
    draftVersionRef.current = null;
    setLastServerSavedAt(null);
    setDraftSyncState("idle");

    if (session?.user?.id) {
      const qs = draftIdToDelete ? `?id=${encodeURIComponent(draftIdToDelete)}` : "";
      fetch(`/api/stores/drafts${qs}`, { method: "DELETE" }).catch(() => {});
    }

    setForm(defaultForm);
    setHasSavedDraft(false);
    setStepIndex(0);
    prevCategoryRef.current = undefined;
    prevVariantRef.current = undefined;
    toast.success("Draft discarded. Starting fresh!");
  };

  // Client-side local recovery backup (600ms debounce)
  useEffect(() => {
    if (initialData?.id) return;
    if (!form.name && !form.category && !form.slug) return;
    const timeout = setTimeout(() => {
      try {
        localStorage.setItem("salesmanpro_store_draft", JSON.stringify(form));
        setHasSavedDraft(true);
      } catch (e) {
        // Ignore quota error
      }
    }, 600);
    return () => clearTimeout(timeout);
  }, [form, initialData?.id]);

  // Server-side cross-device draft persistence (2000ms debounce)
  useEffect(() => {
    if (initialData?.id || !session?.user?.id) return;
    if (!form.name && !form.category && !form.slug) return;

    const timeout = setTimeout(async () => {
      setDraftSyncState("saving");
      try {
        const res = await fetch("/api/stores/drafts", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: draftIdRef.current || undefined,
            setupMode,
            currentStep: stepIndex,
            deviceOrigin:
              typeof window !== "undefined" && window.innerWidth < 768
                ? "MOBILE"
                : "WEB",
            expectedVersion: draftVersionRef.current ?? undefined,
            payload: form,
          }),
        });

        if (res.status === 409) {
          setDraftSyncState("conflict");
          toast(
            "This draft was updated more recently on another device. Refresh to load the latest cloud draft.",
            { icon: "⚠️" },
          );
          return;
        }

        if (!res.ok) {
          setDraftSyncState("offline");
          return;
        }

        const json = await res.json();
        if (json?.data) {
          draftIdRef.current = json.data.id || draftIdRef.current;
          draftVersionRef.current = json.data.version ?? draftVersionRef.current;
          setLastServerSavedAt(json.data.lastSavedAt || new Date().toISOString());
          setDraftSyncState("saved");
          setHasSavedDraft(true);
        }
      } catch {
        setDraftSyncState("offline");
      }
    }, 2000);

    return () => clearTimeout(timeout);
  }, [form, stepIndex, setupMode, initialData?.id, session?.user?.id]);

  // NEW: State for all available locations
  const [showFastSetupModal, setShowFastSetupModal] = useState(false);

  const handleApplyAiBlueprint = (blueprint: any) => {
    const matchedCat = blueprint.matchedCategory;
    let updatedStoreCategories = [...(form.StoreCategory || [])];

    if (matchedCat?.id) {
      const dbCat = availableCategories.find((c) => c.id === matchedCat.id);

      const existingSubs = ((dbCat?.subcategories as any[]) || []).filter((s: any) => {
        const sName = s?.name || s?.title || String(s);
        return (matchedCat.matchedExistingSubcategories || []).includes(sName);
      });

      const newSubs = (matchedCat.newSubcategories || []).map((subName: string, idx: number) => ({
        id: `ai_sub_${Date.now()}_${idx}`,
        name: subName,
        title: subName,
        slug: subName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      }));

      const allBrandsCombined = Array.from(
        new Set([
          ...(dbCat?.allBrands || []),
          ...(matchedCat.newBrands || []),
        ])
      );

      const newStoreCatEntry: IStoreCategory = {
        id: "",
        categoryId: matchedCat.id,
        displayName: matchedCat.name || dbCat?.name || "Store Category",
        icon: dbCat?.icon,
        image: dbCat?.image,
        subcategories: [...existingSubs, ...newSubs] as any,
        allBrands: allBrandsCombined,
        sortOrder: 0,
        visible: true,
      };

      const existingIdx = updatedStoreCategories.findIndex((sc) => sc.categoryId === matchedCat.id);
      if (existingIdx >= 0) {
        updatedStoreCategories[existingIdx] = newStoreCatEntry;
      } else {
        updatedStoreCategories.push(newStoreCatEntry);
      }
    }

    const matchedSiteCat = siteCategories.find(
      (sc) =>
        sc.name.toLowerCase() ===
        (blueprint.selectedIndustry || blueprint.suggestedIndustry || "").toLowerCase()
    );
    const resolvedIndustryName = matchedSiteCat ? matchedSiteCat.name : (form.category || "Online Store");

    setForm((prev) => ({
      ...prev,
      name: blueprint.name || prev.name,
      tagline: blueprint.tagline || prev.tagline,
      description: blueprint.description || prev.description,
      currency: blueprint.currency || prev.currency,
      category: resolvedIndustryName,
      companyCategoryId: matchedCat?.id || prev.companyCategoryId,
      StoreCategory: updatedStoreCategories,
      themeSettings: blueprint.theme
        ? {
            ...prev.themeSettings,
            primaryColor: blueprint.theme.primaryColor || prev.themeSettings?.primaryColor || "#0F172A",
            secondaryColor: blueprint.theme.secondaryColor || prev.themeSettings?.secondaryColor || "#3B82F6",
            fontFamily: blueprint.theme.fontFamily || prev.themeSettings?.fontFamily || "Inter, sans-serif",
          }
        : prev.themeSettings,
      faqs:
        Array.isArray(blueprint.faq) && blueprint.faq.length > 0 && (!prev.faqs || prev.faqs.length === 0)
          ? blueprint.faq.map((f: any) => ({
              question: f.question || "",
              answer: f.answer || "",
            }))
          : prev.faqs,
      shippingSettings: blueprint.shipping
        ? {
          id: prev.shippingSettings?.id || "",
          carrierName: prev.shippingSettings?.carrierName ?? null,
          trackingUrl: prev.shippingSettings?.trackingUrl ?? null,
          regions: prev.shippingSettings?.regions ?? null,
          enablePickup: prev.shippingSettings?.enablePickup ?? true,
          pickupInstructions:
            blueprint.shipping.instructions ?? prev.shippingSettings?.pickupInstructions ?? "",
          standardRate: Number(blueprint.shipping.standardRate ?? prev.shippingSettings?.standardRate ?? 0),
          expressRate: Number(blueprint.shipping.expressRate ?? prev.shippingSettings?.expressRate ?? 0),
        }
        : prev.shippingSettings,
      whatsappSettings: blueprint.whatsappGreeting
        ? {
          ...prev.whatsappSettings,
          welcomeMessage: blueprint.whatsappGreeting,
        }
        : prev.whatsappSettings,
      paymentSettings: prev.paymentSettings
        ? {
          ...prev.paymentSettings,
          id: prev.paymentSettings.id || "",
          isGhubaEnabled: true,
        }
        : defaultForm.paymentSettings
          ? {
            ...defaultForm.paymentSettings,
            id: defaultForm.paymentSettings.id || "",
            isGhubaEnabled: true,
          }
          : null,
    }));

    setStepIndex(1);
  };
  // NEW: State for selected location IDs (flat set for efficient lookup)
  const [currentSelectedLocationIds, setCurrentSelectedLocationIds] = useState<Set<string>>(() =>
    initialData?.CompanyLocation ? flattenCompanyLocationsToIds(initialData.CompanyLocation) : new Set()
  );

  // ADD THIS useEffect hook to handle category changes
  const [categoryChanged, setCategoryChanged] = useState(false);

  // ----------------------------------------------------------------
  // REFACTORED HOOK: This now works without the 'categoryChanged' flag
  // ----------------------------------------------------------------
  // Track the previous category to detect a *real* change for sample default data

  useEffect(() => {
    if (initialData?.id) return; // Editing mode → do nothing

    const prevCategory = prevCategoryRef.current;
    const prevVariant = prevVariantRef.current;

    const categoryChanged = prevCategory !== form.category && Boolean(form.category);
    const variantChanged = prevVariant !== form.variant && Boolean(form.variant) && form.variant !== "Standard";

    // Run if:
    // 1. First mount (prevCategory is undefined)
    // 2. Category or variant actually changed
    if (categoryChanged || variantChanged) {
      prevCategoryRef.current = form.category;
      prevVariantRef.current = form.variant;

      const rawSampleData = getCategoryDefaultData(form.category, form.variant);
      const sampleData = sanitizeCategorySampleData(rawSampleData, form.category, form.variant);
      const targetCatName = form.category.toLowerCase().trim();
      const matchedDbCat = availableCategories.find(c =>
        c.name.toLowerCase().trim() === targetCatName ||
        (STORE_CATEGORY_MAP[form.category] || []).some(m => m.toLowerCase().trim() === c.name.toLowerCase().trim())
      );

      setForm(prevForm => {
        const isDefaultDealershipSlides = prevForm.heroSlides?.some((s: any) =>
          s.headline?.includes("APR Financing") || s.ctaLink === "/inventory"
        );
        const shouldReplaceSlides = !prevForm.heroSlides?.length || (variantChanged && isDefaultDealershipSlides);
        const shouldReplaceDesc = !prevForm.description || (variantChanged && prevForm.description.includes("car dealership"));
        const shouldReplaceTagline = !prevForm.tagline || (variantChanged && prevForm.tagline.includes("Dream Car"));
        const isDefaultOrangeTheme =
          !prevForm.themeSettings?.primaryColor ||
          prevForm.themeSettings.primaryColor === "#EA580C";

        return {
          ...prevForm,
          // Only adopt sample defaults for empty fields to avoid clobbering user inputs
          name: prevForm.name || sampleData?.name || "",
          slug: prevForm.slug || sampleData?.slug || "",
          category: form.category,
          companyCategoryId: prevForm.companyCategoryId || matchedDbCat?.id || "",
          contactEmail: prevForm.contactEmail || sampleData?.contactEmail || "",
          tagline: shouldReplaceTagline ? (sampleData?.tagline || prevForm.tagline || "") : prevForm.tagline,
          description: shouldReplaceDesc ? (sampleData?.description || prevForm.description || "") : prevForm.description,
          heroSlides: shouldReplaceSlides ? (sampleData?.heroSlides || prevForm.heroSlides || []) : prevForm.heroSlides,
          promotions: (prevForm.promotions && prevForm.promotions.length > 0)
            ? prevForm.promotions
            : (sampleData?.promotions || []),
          pricingTiers: (prevForm.pricingTiers && prevForm.pricingTiers.length > 0 && prevForm.pricingTiers[0]?.name !== "Basic")
            ? prevForm.pricingTiers
            : (sampleData?.pricingTiers || prevForm.pricingTiers),
          themeSettings: isDefaultOrangeTheme
            ? { ...prevForm.themeSettings, ...sampleData?.themeSettings }
            : prevForm.themeSettings,
          seo: (prevForm.seo?.title || prevForm.seo?.description)
            ? prevForm.seo
            : (sampleData?.seo || prevForm.seo),
        };
      });
    }

  }, [form.category, form.variant, initialData?.id]);

  // ─────────────────────────────────────────────────────────────────────
  // 1) File state (logo, banner, hero slides, promotion slides)
  // ─────────────────────────────────────────────────────────────────────

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [founderImageFile, setFounderImageFile] = useState<File | null>(null);
  const [coFounderImageFiles, setCoFounderImageFiles] = useState<Record<number, File | null>>({});
  const [productImageFiles, setProductImageFiles] = useState<(File | null)[]>(
    () => form.heroSlides.map(() => null)
  );
  const [secondaryImageFiles, setSecondaryImageFiles] = useState<(File | null)[]>(
    () => form.heroSlides.map(() => null)
  );

  // Memoize the selected locations in the hierarchical structure for display

  const selectedLocationsForDisplay: SelectedLocation[] = useMemo(() => {
    const allLocationsMap = new Map(availableLocations.map(loc => [loc.id, loc]));
    return buildSelectedLocationTree(form.CompanyLocation, allLocationsMap);
  }, [form.CompanyLocation, availableLocations]);


  // Track one File per hero slide. Initialize from existing heroSlides length
  const [heroSlideFiles, setHeroSlideFiles] = useState<(File | null)[]>(() =>
    form.heroSlides.map(() => null)
  );

  // Track one File per promotion. Initialize from existing promotions length
  type PromotionFiles = {
    bannerUrl?: File;
    featureImage1?: File;
    featureImage2?: File;
    featureImage3?: File;
  };

  const [promotionSlideFiles, setPromotionSlideFiles] = useState<PromotionFiles[]>(
    () => form.promotions.map(() => ({}))
  );

  // When initialData changes (edit mode), clear out these File states
  useEffect(() => {
    if (!initialData) return;
    setLogoFile(null);
    setBannerFile(null);
    setVideoFile(null);
    setHeroSlideFiles(initialData.heroSlides?.map(() => null) || []);
    setProductImageFiles(initialData.heroSlides?.map(() => null) || []);
    setSecondaryImageFiles(initialData.heroSlides?.map(() => null) || []);
    setPromotionSlideFiles(initialData.promotions?.map(() => ({})) || []);
  }, [initialData]);

  // Whenever form.heroSlides grows/shrinks, sync heroSlideFiles length
  useEffect(() => {
    if (form.heroSlides.length > heroSlideFiles.length) {
      setHeroSlideFiles((prev) => [
        ...prev,
        ...Array(form.heroSlides.length - prev.length).fill(null),
      ]);
    }
    if (form.heroSlides.length < heroSlideFiles.length) {
      setHeroSlideFiles((prev) => prev.slice(0, form.heroSlides.length));
    }
  }, [form.heroSlides.length]);

  useEffect(() => {
    if (form.heroSlides.length > productImageFiles.length) {
      setProductImageFiles((prev) => [
        ...prev,
        ...Array(form.heroSlides.length - prev.length).fill(null),
      ]);
    }
    if (form.heroSlides.length < productImageFiles.length) {
      setProductImageFiles((prev) => prev.slice(0, form.heroSlides.length));
    }
  }, [form.heroSlides.length]);

  useEffect(() => {
    if (form.heroSlides.length > secondaryImageFiles.length) {
      setSecondaryImageFiles((prev) => [
        ...prev,
        ...Array(form.heroSlides.length - prev.length).fill(null),
      ]);
    }
    if (form.heroSlides.length < secondaryImageFiles.length) {
      setSecondaryImageFiles((prev) => prev.slice(0, form.heroSlides.length));
    }
  }, [form.heroSlides.length]);

  const allSteps = useMemo<StepConfig[]>(() => {
    // In Express Launch Mode, streamline to 2 essential steps: category and store essentials
    if (setupMode === "EXPRESS") {
      return [...storeCategorySelectionSteps];
    }
    // 1) always start with your store steps
    const list = [...storeCategorySelectionSteps];

    const hasWebsiteOrEdit = isEditMode || Boolean(form.hasWebsite);

    if (hasWebsiteOrEdit) {
      list.push(...storeCategoryVariantSelectionSteps);
    }

    list.push(...storeProfileSteps);

    // 2) if editing or opted for website, add pricing, website/branding, locations, and payment steps
    if (hasWebsiteOrEdit) {
      const cat = form.category?.toLowerCase().trim() || "";

      if (SITE_CATEGORIES_WITH_PRICING.includes(cat)) {
        list.push(...pricingSteps);
      }

      list.push(...websiteSteps);

      if (SITE_CATEGORIES_WITH_LOCATIONS.includes(cat)) {
        list.push(...locationsSteps);
      }

      list.push(...paymentSteps);
    }

    return list;
  }, [setupMode, form.hasWebsite, form.category, isEditMode]);

  // Jump to specific step requested in URL query params (e.g. ?step=logourl or ?step=branding or ?step=payment)
  useEffect(() => {
    const rawStep = searchParams?.get("step")?.toLowerCase().trim();
    if (!rawStep || allSteps.length === 0) return;

    const stepAliasMap: Record<string, string> = {
      logourl: "branding",
      logo: "branding",
      logos: "branding",
      banner: "branding",
      banners: "branding",
      branding: "branding",
      payments: "payment",
      payment: "payment",
      mpesa: "payment",
      till: "payment",
      paybill: "payment",
      shipping: "shipping",
      pricing: "pricingtiers",
      tiers: "pricingtiers",
      profile: "storeProfile",
      social: "social",
      policies: "content",
    };

    const targetKey = stepAliasMap[rawStep] || rawStep;
    const targetIdx = allSteps.findIndex((s) => s.key === targetKey);
    if (targetIdx !== -1) {
      setStepIndex(targetIdx);
    }
  }, [searchParams, allSteps]);

  // Whenever form.promotions grows/shrinks, sync promotionSlideFiles length

  useEffect(() => {
    if (form.promotions.length > promotionSlideFiles.length) {
      setPromotionSlideFiles((prev) => [
        ...prev,
        ...Array(form.promotions.length - prev.length).fill(null),
      ]);
    }
    if (form.promotions.length < promotionSlideFiles.length) {
      setPromotionSlideFiles((prev) => prev.slice(0, form.promotions.length));
    }
  }, [form.promotions.length]);

  // ─────────────────────────────────────────────────────────────────────
  // 2) Handlers for “Logo / Banner” Accordion
  // ─────────────────────────────────────────────────────────────────────

  const handleMediaUpload = (field: "logoUrl" | "bannerUrl" | "videoUrl" | "founderImage", file: File) => {
    if (field === "logoUrl") {
      setLogoFile(file);
    } else if (field === "videoUrl") {
      setVideoFile(file);
    } else if (field === "founderImage") {
      setFounderImageFile(file);
    } else {
      setBannerFile(file);
    }
    // Immediately generate a preview URL
    const previewURL = URL.createObjectURL(file);
    setForm((prev) => ({
      ...prev,
      [field]: previewURL,
    }));
  };

  const handleMediaRemove = (field: "logoUrl" | "bannerUrl" | "videoUrl" | "founderImage") => {
    if (field === "logoUrl") {
      setLogoFile(null);
    } else if (field === "videoUrl") {
      setVideoFile(null);
    } else if (field === "founderImage") {
      setFounderImageFile(null);
    } else {
      setBannerFile(null);
    }
    setForm((prev) => ({
      ...prev,
      [field]: "",
    }));
  };

  const handleCoFounderMediaUpload = (index: number, file: File) => {
    setCoFounderImageFiles((prev) => ({ ...prev, [index]: file }));
    const previewURL = URL.createObjectURL(file);
    setForm((prev) => {
      const updated = [...(prev.coFounders || [])];
      if (updated[index]) {
        updated[index] = { ...updated[index], image: previewURL };
      }
      return { ...prev, coFounders: updated };
    });
  };

  const handleCoFounderMediaRemove = (index: number) => {
    setCoFounderImageFiles((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
    setForm((prev) => {
      const updated = [...(prev.coFounders || [])];
      if (updated[index]) {
        updated[index] = { ...updated[index], image: "" };
      }
      return { ...prev, coFounders: updated };
    });
  };

  // ─────────────────────────────────────────────────────────────────────
  // 3) Handlers for “Hero Slides” Accordion
  // ─────────────────────────────────────────────────────────────────────

  const onAddHeroSlide = () => {
    setForm((prev) => ({
      ...prev,
      heroSlides: [
        ...prev.heroSlides,
        {
          id: "", // Will be generated by DB
          companyId: prev.id,
          imageUrl: "",
          stats: [],
          productImageUrl: null,
          secondaryImageUrl: null,
          headline: null,
          subline: null,
          ctaText: null,
          ctaLink: null,
          badgeText: null,
          price: null,
          endsAt: null,
          order: 0,
          iconKey: null,
          backgroundColor: null,
          textColor: null,
          videoLink: null,
          type: 'image',
        },
      ],
    }));
  };

  const onRemoveHeroSlide = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.filter((_, i) => i !== idx),
    }));
  };

  const onUpdateHeroSlide = (
    index: number,
    field: keyof HeroSlide,
    value: string
  ) => {
    setForm((prev) => {
      const slides = [...prev.heroSlides];
      slides[index] = { ...slides[index], [field]: value };
      return { ...prev, heroSlides: slides };
    });
  };

  const handleSlideImageUpload = (
    index: number,
    file: File,
    field: keyof HeroSlide
  ) => {
    // store the file if needed
    if (field === "imageUrl") {
      setHeroSlideFiles((prev) => {
        const copy = [...prev];
        copy[index] = file;
        return copy;
      });
    } else if (field === "productImageUrl") {
      setProductImageFiles((prev) => {
        const copy = [...prev];
        copy[index] = file;
        return copy;
      });
    } else if (field === "secondaryImageUrl") {
      setSecondaryImageFiles((prev) => {
        const copy = [...prev];
        copy[index] = file;
        return copy;
      });
    }

    // generate preview URL
    const previewURL = URL.createObjectURL(file);

    // update the form state
    setForm((prev) => {
      const slides = [...prev.heroSlides];
      slides[index] = { ...slides[index], [field]: previewURL };
      return { ...prev, heroSlides: slides };
    });
  };

  // ─────────────────────────────────────────────────────────────────────
  // 4) Handlers for “Promotions” Accordion
  // ─────────────────────────────────────────────────────────────────────
  useEffect(() => {
    setForm(prev => {
      const normalizedPromotions = prev.promotions.map(promo => {
        const nextPerks = Array.isArray(promo.perks)
          ? promo.perks.map((perk: any) => {
            // handles: string, {icon,label}, or already-correct {id,icon,label}
            if (perk && typeof perk === 'object' && 'id' in perk) return perk;
            return {
              id: crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2),
              icon: typeof perk === 'object' ? perk.icon ?? '' : '',
              label: typeof perk === 'object' ? perk.label ?? '' : String(perk ?? ''),
            };
          })
          : [];

        const nextTrustLogos = Array.isArray(promo.trustLogos)
          ? promo.trustLogos.map((logo: any) => {
            // handles: string or already-correct {id,url}
            if (logo && typeof logo === 'object' && 'id' in logo && 'url' in logo) return logo;
            const url = typeof logo === 'string' ? logo : logo?.url ?? '';
            return {
              id: crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2),
              url,
            };
          })
          : [];

        return { ...promo, perks: nextPerks, trustLogos: nextTrustLogos };
      });

      return { ...prev, promotions: normalizedPromotions };
    });
  }, []);


  // Factory function: always consistent types
  const createEmptyPromotion = (companyId: string): IPromotion => ({
    id: "",
    companyId,
    code: "",

    // Strings
    title: "",
    description: "",
    ctaText: "",
    ctaLink: "",
    bannerUrl: "",
    featureImage1: "",
    featureImage2: "",
    featureImage3: "",

    // Dates always stored as ISO strings (empty string = not set)
    startsAt: "",
    endsAt: "",

    // Arrays
    perks: [] as { id: string; icon: string; label: string }[],
    trustLogos: [] as { id: string; url: string; }[],

    // Colors
    themePrimary: "#0d9488",   // sensible defaults
    themeSecondary: "#f97316",

    // Meta
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  // Add promotion
  const onAddPromotion = () => {
    setForm((prev) => ({
      ...prev,
      promotions: [...prev.promotions, createEmptyPromotion(prev.id)],
    }));
  };

  // Remove promotion
  const onRemovePromotion = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      promotions: prev.promotions.filter((_, i) => i !== idx),
    }));
  };

  // In your Parent Form Component
  const onUpdatePromotion = <K extends keyof IPromotion>(
    index: number,
    field: K,
    value: IPromotion[K]
  ) => {
    setForm((prev) => {
      // 1. Create a new promotions array using .map()
      const newPromotions = prev.promotions.map((promotion, idx) => {
        // 2. If it's not the promotion we're updating, do nothing
        if (idx !== index) {
          return promotion;
        }

        // 3. If it IS the promotion, create a new object,
        //    spreading the old properties and setting the updated field.
        //    This works for 'title', 'description', and 'perks' perfectly.
        return { ...promotion, [field]: value };
      });

      // 4. Return the new top-level state object
      return { ...prev, promotions: newPromotions };
    });
  };

  // Upload + preview image for any field
  const onPromotionImageUpload = (
    index: number,
    file: File,
    field: keyof IPromotion
  ) => {
    // resize local array to match promotions length
    setPromotionSlideFiles((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...(copy[index] || {}),
        [field]: file,
      };
      return copy;
    });

    const previewURL = URL.createObjectURL(file);

    setForm((prev) => {
      const promos = [...prev.promotions];
      promos[index] = { ...promos[index], [field]: previewURL };
      return { ...prev, promotions: promos };
    });
  };

  // Add a new perk to a specific promotion

  const onAddPerk = (promoIndex: number) => {
    setForm((prev) => {
      const newPromotions = prev.promotions.map((promo, idx) => {
        if (idx === promoIndex) {
          const currentPerks = promo.perks || [];
          // Generate a unique ID for the new perk
          const newPerk = { id: crypto.randomUUID(), icon: '', label: '' };
          const updatedPerks = [...currentPerks, newPerk];
          return { ...promo, perks: updatedPerks };
        }
        return promo;
      });
      return { ...prev, promotions: newPromotions };
    });
  };

  // New, more specific handler for updating a perk
  const onUpdatePerk = (promoIndex: number, perkIndex: number, field: 'id' | 'icon' | 'label', value: string) => {
    setForm((prev) => {
      // Create a deep copy to ensure we don't mutate state
      const newPromotions = prev.promotions.map((promo, pIdx) => {
        // If it's not the promotion we're interested in, return it as is
        if (pIdx !== promoIndex) {
          return promo;
        }

        // Now, update the specific perk within this promotion
        const updatedPerks = (promo.perks || []).map((perk, perIdx) => {
          // If it's not the perk we're updating, return it as is
          if (perIdx !== perkIndex) {
            return perk;
          }

          // Return a new object for the updated perk, preserving its ID
          return { ...perk, [field]: value };
        });

        // Return the promotion with the updated perks array
        return { ...promo, perks: updatedPerks };
      });

      // Return the new top-level state
      return { ...prev, promotions: newPromotions };
    });
  };

  // You will also need to add onUpdatePerk to the props passed to PromotionsAccordion
  // Also add a dedicated function for removing a perk
  const onRemovePerk = (promoIndex: number, perkIndex: number) => {
    setForm((prev) => {
      const newPromotions = prev.promotions.map((promo, idx) => {
        if (idx === promoIndex) {
          const updatedPerks = (promo.perks || []).filter((_, i) => i !== perkIndex);
          return { ...promo, perks: updatedPerks };
        }
        return promo;
      });
      return { ...prev, promotions: newPromotions };
    });
  };

  const onAddTrustLogo = (promoIndex: number) => {
    setForm((prev) => {
      const newPromotions = prev.promotions.map((promo, idx) => {
        if (idx === promoIndex) {
          const updatedLogos = [...(promo.trustLogos || []), { id: crypto.randomUUID(), url: '' }];
          return { ...promo, trustLogos: updatedLogos };
        }
        return promo;
      });
      return { ...prev, promotions: newPromotions };
    });
  };

  const onRemoveTrustLogo = (promoIndex: number, logoIndex: number) => {
    setForm((prev) => {
      const newPromotions = prev.promotions.map((promo, idx) => {
        if (idx === promoIndex) {
          const updatedLogos = (promo.trustLogos || []).filter((_, i) => i !== logoIndex);
          return { ...promo, trustLogos: updatedLogos };
        }
        return promo;
      });
      return { ...prev, promotions: newPromotions };
    });
  };

  const onUpdateTrustLogo = (
    promoIndex: number,
    logoIndex: number,
    field: 'id' | 'url', // Add the 'field' parameter
    value: string      // The last parameter is the 'value'
  ) => {
    setForm((prev) => {
      const newPromotions = prev.promotions.map((promo, idx) => {
        if (idx === promoIndex) {
          const updatedLogos = (promo.trustLogos || []).map((logo, i) => {
            if (i === logoIndex) {
              // Use dynamic property keys to update the correct field
              return { ...logo, [field]: value };
            }
            return logo;
          });
          return { ...promo, trustLogos: updatedLogos };
        }
        return promo;
      });
      return { ...prev, promotions: newPromotions };
    });
  };

  // ─────────────────────────────────────────────────────────────────────
  // 5) Generic form handlers (arrays, opening hours, etc.)
  // ─────────────────────────────────────────────────────────────────────

  const totalSteps = allSteps.length + 1;

  // Auto-generate slug/domain from name
  useEffect(() => {
    if (initialData) return;
    const slug = form.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
    const domain = slug ? `${slug}.salesmanpro.store` : "";
    setForm((prev) => ({ ...prev, slug, domain }));
  }, [form.name, initialData]);

  useEffect(() => {
    if (!form.name) return;

    const slug = form.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    setForm((prev) => {
      const isSalesmanSubdomain =
        prev.domain?.endsWith(".salesmanpro.store") ||
        !prev.domain; // covers new entries

      return {
        ...prev,
        slug,
        domain: isSalesmanSubdomain
          ? `${slug}.salesmanpro.store`
          : prev.domain, // preserve custom domain
      };
    });
  }, [form.name, form.slug]);

  // Handlers

  // Inside CreateStoreForm.tsx, near other handlers:

  const onUpdatePaymentSettings = useCallback(
    (updatedSettings: PaymentSettings) => {
      setForm((prevForm) => ({
        ...prevForm,
        // Merge with existing paymentSettings to preserve required fields (eg. id)
        paymentSettings: {
          ...prevForm.paymentSettings,
          ...updatedSettings,
          id: updatedSettings?.id || prevForm.paymentSettings?.id || "",
        } as StoreForm["paymentSettings"],
      }));
    },
    [] // No dependency needed if only using prevForm
  );

  const handleChange = (
    e: ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    const { name, type, value } = e.target;

    // when category changes, flag it:
    if (name === "category") {
      setCategoryChanged(true);
    }

    if (type === "checkbox") {
      // cast only inside the checkbox branch
      const checked = (e.target as HTMLInputElement).checked;
      setForm(f => ({ ...f, [name]: checked }));
      return;
    }

    if (name.startsWith("openingHours.")) {
      // …handle openingHours logic
      const [, dayKey, field] = name.split(".");
      setForm((f: any) => ({
        ...f,
        openingHours: {
          ...f.openingHours,
          [dayKey]: {
            ...f.openingHours[dayKey],
            [field]: value,
          },
        },
      }));
    } else {
      setForm(f => ({ ...f, [name]: value }));
    }
  };

  const onUpdateArray = <T,>(
    key: keyof StoreForm,
    idx: number,
    field: keyof T,
    value: any
  ) => {
    setForm((f) => {
      const arr = [...(f[key] as any)];
      arr[idx] = { ...arr[idx], [field]: value };
      return { ...f, [key]: arr };
    });
  };

  const onAddArray = <T,>(key: keyof StoreForm, item: T) => {
    setForm((f) => {
      const arr = Array.isArray(f[key]) ? (f[key] as T[]) : [];
      return { ...f, [key]: [...arr, item] };
    });
  };

  const onRemoveArray = (key: keyof StoreForm, idx: number) => {
    setForm((f) => {
      const arr = Array.isArray(f[key]) ? (f[key] as any[]) : [];
      return { ...f, [key]: arr.filter((_, i) => i !== idx) };
    });
  };

  const onToggleDay = (key: string) => {
    setForm((f) => {
      const day = (f.openingHours as any)?.[key] || { open: "", close: "" };
      const isClosed = !day.open && !day.close;
      const updated = isClosed
        ? { open: "09:00", close: "17:00" }
        : { open: "", close: "" };
      return {
        ...f,
        openingHours: {
          ...(f.openingHours as any),
          [key]: updated,
        },
      };
    });
  };

  //............................
  // State is an object map for O(1) lookups: { [categoryId]: IStoreCategory }
  type SelectedState = Record<string, IStoreCategory>;
  // Assume `availableCategories` is your full list from props/API.
  // Assume `form.StoreCategory` is your initial raw selected data.

  // 1. Initializer function runs ONLY ONCE to set up the reducer's initial state.
  // It normalizes the raw array from the form into our efficient object map.
  const resolveId = (sub: any) => sub?.id || sub?._id?.$oid || sub?.tempId || sub?.name;

  const initializer = (rawSelected: IStoreCategory[]): SelectedState => {
    const initialState: SelectedState = {};
    for (const selection of rawSelected) {
      const catId = selection.categoryId;
      if (!catId) continue;

      if (initialState[catId]) {
        const existing = initialState[catId];

        // Use resolveId to build the comparison set
        const subIds = new Set(existing.subcategories.map(s => resolveId(s)));

        selection.subcategories.forEach(sub => {
          const subId = resolveId(sub);
          if (!subIds.has(subId)) {
            // Inject the guaranteed ID onto the object before saving it
            existing.subcategories.push({ ...sub, id: subId });
          }
        });
        const brandSet = new Set(existing.allBrands || []);
        (selection.allBrands || []).forEach(brand => {
          if (!brandSet.has(brand)) {
            existing.allBrands.push(brand);
          }
        });
      } else {
        // Apply the fallback ID directly into the initialization
        initialState[catId] = {
          ...selection,
          subcategories: selection.subcategories.map(sub => ({
            ...sub,
            id: resolveId(sub)
          }))
        };
      }
    }
    return initialState;
  };

  // 2. Initialize the reducer.
  const [selectedState, dispatch] = useReducer(categoryReducer, form.StoreCategory, initializer);

  // 3. Create the memoized array of selected categories to pass to the child component and for form submission.
  const selectedCategoriesArray = useMemo(() => Object.values(selectedState), [selectedState]);

  // NEW: Handlers for LocationSelectionAccordion
  const onToggleLocation = useCallback(
    (location: ILocation, isSelected: boolean) => {
      setForm((prevForm) => {
        const newCompanyLocations = [...(prevForm.CompanyLocation || [])];
        const allLocationsMap = new Map(
          availableLocations.map((loc) => [loc.id, loc])
        );
        const idsToToggle = getAllDescendantIds(location, allLocationsMap);

        idsToToggle.forEach((locId) => {
          const existingIndex = newCompanyLocations.findIndex(
            (cl) => cl.locationId === locId
          );
          if (isSelected) {
            if (existingIndex === -1) {
              newCompanyLocations.push({
                companyId:
                  prevForm.id || session?.user?.id || "temp-company-id",
                locationId: locId,
                visible: true,
                sortOrder: 0,
                id: "",
                createdAt: null,
                updatedAt: null,
                displayName: null,
                addressLine1Override: null,
                addressLine2Override: null,
                cityOverride: null,
                stateOverride: null,
                postalCodeOverride: null,
                countryOverride: null,
                latitudeOverride: null,
                longitudeOverride: null,
              });
            }
          } else {
            if (existingIndex !== -1) {
              newCompanyLocations.splice(existingIndex, 1);
            }
          }
        });

        return { ...prevForm, CompanyLocation: newCompanyLocations };
      });
    },
    [availableLocations, session?.user?.id]
  );

  const onBulkToggleLocations = useCallback((locationIds: string[]) => {
    setForm((prevForm) => {
      const existingCompanyLocationMap = new Map(
        (prevForm.CompanyLocation || []).map((cl) => [cl.locationId, cl])
      );

      const newCompanyLocations = locationIds.map((locId) => {
        return (
          existingCompanyLocationMap.get(locId) || {
            id: "",
            companyId: prevForm.id || "temp-company-id",
            locationId: locId,
            displayName: null,
            addressLine1Override: null,
            addressLine2Override: null,
            cityOverride: null,
            stateOverride: null,
            postalCodeOverride: null,
            countryOverride: null,
            latitudeOverride: null,
            longitudeOverride: null,
            sortOrder: 0,
            visible: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          }
        );
      });

      return { ...prevForm, CompanyLocation: newCompanyLocations };
    });
  }, []);

  const setAddress = (address: string, geoLocation: GeoLocation) => {
    setForm((f) => ({ ...f, address, geoLocation }));
  };

  const onChangeSettings = (updated: Partial<StoreForm>) => {
    setForm((f) => ({ ...f, ...updated }));
  };

  // ----------------------------
  // Adapters for StoreProfileInfo
  // ----------------------------
  const handleArrayChange = (
    field: "partnerLogos" | "coFounders",
    index: number,
    key: string,
    value: string | number
  ) => {
    switch (field) {
      case "partnerLogos":
        onUpdateArray<{ src: string; alt: string }>(
          field,
          index,
          key as keyof { src: string; alt: string },
          value
        );
        break;
      case "coFounders":
        onUpdateArray<{ name: string; role?: string; quote?: string; image?: string }>(
          field,
          index,
          key as keyof { name: string; role?: string; quote?: string; image?: string },
          value
        );
        break;
    }
  };

  const addItem = (field: 'partnerLogos' | 'coFounders') => {
    let newItem: any = {};
    if (field === 'partnerLogos') newItem = { src: '', alt: '' };
    if (field === 'coFounders') newItem = { name: '', role: '', quote: '', image: '' };
    onAddArray(field as keyof StoreForm, newItem);
  };

  const removeItem = (field: 'partnerLogos' | 'coFounders', index: number) => {
    if (field === 'coFounders') {
      setCoFounderImageFiles((prev) => {
        const next: Record<number, File | null> = {};
        Object.entries(prev).forEach(([k, v]) => {
          const idx = Number(k);
          if (idx < index) next[idx] = v;
          else if (idx > index) next[idx - 1] = v;
        });
        return next;
      });
    }
    onRemoveArray(field as keyof StoreForm, index);
  };

  // --- Company Address Handlers ---

  // Handle selecting or switching the active/main location view
  const handleLocationSelect = (newLocation: CompanyAddress) => {
    // If you store the selected ID in form state or separate state:
    // onChangeSettings({ selectedLocationId: newLocation.id });
  };

  // Handle saving a new address or updating an existing one
  const handleLocationSave = (updatedLocation: CompanyAddress) => {
    const currentLocations = form.addresses || [];
    const exists = currentLocations.some((loc) => loc.id === updatedLocation.id);

    let updatedList: CompanyAddress[];

    if (exists) {
      // Update existing
      updatedList = currentLocations.map((loc) =>
        loc.id === updatedLocation.id ? updatedLocation : loc
      );
    } else {
      // Add new
      updatedList = [...currentLocations, updatedLocation];
    }

    // If this address is marked as main, ensure others are set to false
    if (updatedLocation.isMain) {
      updatedList = updatedList.map((loc) =>
        loc.id === updatedLocation.id ? loc : { ...loc, isMain: false }
      );
    }

    onChangeSettings({ addresses: updatedList });
  };

  const handleLocationUpdate = (updatedLocation: CompanyAddress) => {
    const currentLocations = form.addresses || [];
    const updatedList = currentLocations.map((loc) =>
      loc.id === updatedLocation.id ? updatedLocation : loc
    );
    onChangeSettings({ addresses: updatedList });
  };

  // Handle deleting a location by ID
  const handleLocationDelete = (locationId: string) => {
    const currentLocations = form.addresses || [];
    const updatedList = currentLocations.filter((loc) => loc.id !== locationId);

    onChangeSettings({ addresses: updatedList });

    // If the deleted location was the selected one, clear selection
    // if (form.selectedLocationId === locationId) {
    //   onChangeSettings({ selectedLocationId: null });
    // }
  };

  const next = async (categoryOverride?: string) => {
    if (stepIndex < allSteps.length) {
      const currentStep = allSteps[stepIndex];
      if (currentStep?.key === "businesscategory") {
        const activeCategory =
          typeof categoryOverride === "string" && categoryOverride.trim()
            ? categoryOverride.trim()
            : (form.category || "").trim();

        if (!activeCategory) {
          toast.error("Please select an industry category to continue.");
          return;
        }

        if (categoryOverride && typeof categoryOverride === "string" && categoryOverride.trim() !== form.category) {
          setForm((f) => ({ ...f, category: categoryOverride.trim() }));
          setCategoryChanged(true);
        }
      } else if (currentStep?.key === "basic") {
        if (!form.name || form.name.trim().length < 2) {
          toast.error("Please enter a store name (at least 2 characters).");
          return;
        }
        if (!form.slug || form.slug.trim().length < 2) {
          toast.error("Please enter a store address handle/slug (at least 2 characters).");
          return;
        }
        const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
        if (!slugPattern.test(form.slug.trim())) {
          toast.error("Slug must be lowercase alphanumeric and hyphens only (e.g. 'my-store').");
          return;
        }

        // Verify uniqueness on the server before advancing
        try {
          const params = new URLSearchParams();
          params.set("name", form.name.trim());
          params.set("slug", form.slug.trim());
          if (form.hasWebsite && form.domain?.trim()) {
            params.set("domain", form.domain.trim());
          }
          if (initialData?.id) {
            params.set("excludeId", initialData.id);
          }

          const res = await fetch(`${apiBaseUrl}/companies/check-unique?${params.toString()}`);
          if (res.ok) {
            const data = await res.json();
            if (data.name && !data.name.isUnique) {
              const sugg = data.name.suggestion ? ` (Try: "${data.name.suggestion}")` : "";
              toast.error(`The store name "${form.name}" is already taken by another store.${sugg}`);
              return;
            }
            if (data.slug && !data.slug.isUnique) {
              const sugg = data.slug.suggestion ? ` (Try: "${data.slug.suggestion}")` : "";
              toast.error(`The store address handle "${form.slug}" is already taken.${sugg}`);
              return;
            }
            if (data.domain && !data.domain.isUnique) {
              toast.error(`The domain "${form.domain}" is already registered to another store.`);
              return;
            }
          }
        } catch (checkErr) {
          console.warn("Availability pre-check error:", checkErr);
        }
      }
    }
    setStepIndex((i) => Math.min(i + 1, allSteps.length));
  };
  const prev = () => setStepIndex((i) => Math.max(i - 1, 0));

  const goToStep = (stepKey: string) => {
    const stepIndex = allSteps.findIndex((s) => s.key === stepKey);
    if (stepIndex !== -1) {
      setStepIndex(stepIndex);
    }
  };

  const handlers: Handlers = {
    onUpdatePaymentSettings, // You'll need to update your Handlers type definition
    handleChange,
    onUpdateArray,
    onAddArray,
    onRemoveArray,

    setAddress,

    handleLocationSelect,
    handleLocationSave,
    handleLocationUpdate,
    handleLocationDelete,

    onChangeSettings,

    onToggleDay,

    handleArrayChange,
    addItem,
    removeItem,

    categoryDispatch: dispatch,

    onUpdateHeroSlide,
    onAddHeroSlide,

    onRemoveHeroSlide,
    handleSlideImageUpload,

    onUpdatePromotion,
    onAddPromotion,
    onRemovePromotion,

    onPromotionImageUpload,

    onAddPerk,
    onUpdatePerk,
    onRemovePerk,

    onAddTrustLogo,
    onUpdateTrustLogo,
    onRemoveTrustLogo,

    // Media (logo/banner/video/founder image)
    handleMediaUpload,
    handleMediaRemove,
    handleCoFounderMediaUpload,
    handleCoFounderMediaRemove,

    onToggleLocation,
    onBulkToggleLocations,

    next,
    prev,
    goToStep,
    totalSteps
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  // Navigation guard: only warn when there are actual unsaved changes
  useEffect(() => {
    if (!isDirty || isSubmitting) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, isSubmitting]);

  // AI-related state
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [aiStatus, setAiStatus] = useState("");

  // Constants
  const AI_GENERATION_DELAY_MS = 1000;

  // Apply imported business fields (from URL, bio paste, or voice) safely without clobbering unselected fields
  const handleApplyImportedBusiness = useCallback((imported: Partial<ExtractedBusinessProfile>) => {
    setForm((prev) => {
      const nextSlug =
        !prev.slug && imported.name
          ? imported.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "")
          : prev.slug;

      const existingUrls = new Set((prev.socialLinks || []).map((s: any) => (s.url || "").toLowerCase()));
      const mergedSocials = [
        ...(prev.socialLinks || []),
        ...(imported.socialLinks || [])
          .filter((s) => !existingUrls.has(s.url.toLowerCase()))
          .map((s) => ({
            id: "",
            companyId: prev.id || "",
            platform: s.platform,
            url: s.url,
          })),
      ];

      return {
        ...prev,
        name: imported.name || prev.name,
        slug: nextSlug,
        tagline: imported.tagline || prev.tagline,
        description: imported.description || prev.description,
        contactEmail: imported.contactEmail || prev.contactEmail,
        contactPhone: imported.contactPhone || prev.contactPhone,
        logoUrl: imported.logoUrl || prev.logoUrl,
        category: imported.suggestedCategory || prev.category,
        socialLinks: mergedSocials as any,
      };
    });
    emitOnboardingTelemetry("business_imported", {
      source: imported.source || "TEXT",
      hasCategory: Boolean(imported.suggestedCategory),
    });
    toast.success("Imported business details applied!");
  }, []);

  // Apply an explicitly approved AI proposal into form state (supports field-level selection)
  const applyApprovedAiProposal = useCallback((section: string, data: Record<string, any>) => {
    if (section === "basic") {
      setForm((prev) => ({
        ...prev,
        tagline: proposalFields.tagline && data.tagline ? data.tagline : prev.tagline,
        description: proposalFields.description && data.description ? data.description : prev.description,
      }));
      toast.success("Selected basic info suggestions applied!");
    } else if (section === "seo") {
      const seoTitle = data.title || data.seoTitle;
      const seoDescription = data.description || data.seoDescription;
      setForm((prev) => ({
        ...prev,
        seo: {
          ...(prev.seo || { id: "", description: null, title: null, keywords: [] }),
          title: proposalFields.seoTitle && seoTitle ? seoTitle : prev.seo?.title,
          description:
            proposalFields.seoDescription && seoDescription
              ? seoDescription
              : prev.seo?.description,
          keywords: proposalFields.keywords && data.keywords ? data.keywords : prev.seo?.keywords,
        },
      }));
      toast.success("Selected SEO suggestions applied!");
    } else if (section === "pricing") {
      setForm((prev) => ({
        ...prev,
        pricingTiers: data.pricingTiers || prev.pricingTiers,
      }));
      toast.success("Pricing tiers suggestion applied!");
    } else if (section === "marketing") {
      interface AIGeneratedSlide {
        imageUrl?: string;
        headline?: string;
        title?: string;
        subline?: string;
        subtitle?: string;
        description?: string;
        ctaText?: string;
      }

      const newHeroSlides = (data.heroSlides || []).map((slide: AIGeneratedSlide) => ({
        id: "",
        companyId: form.id,
        imageUrl: slide.imageUrl || "",
        productImageUrl: null,
        headline: slide.headline || slide.title || null,
        subline: slide.subline || slide.subtitle || slide.description || null,
        ctaText: slide.ctaText || null,
        ctaLink: null,
        badgeText: null,
        price: null,
        endsAt: null,
        order: 0,
        iconKey: null,
        backgroundColor: null,
        textColor: null,
        videoLink: null,
        type: 'image' as const,
      }));

      interface AIGeneratedPromotion {
        title?: string;
        description?: string;
      }

      const newPromotions = (data.promotions || []).map((promo: AIGeneratedPromotion) => ({
        id: "",
        title: promo.title || "",
        description: promo.description || "",
        companyId: form.id,
        startDate: null,
        endDate: null,
        isActive: false,
        featureDescription1: null,
        featureDescription2: null,
        featureDescription3: null,
        featureImage1: null,
        featureImage2: null,
        featureImage3: null,
        bannerUrl: null,
        ctaText: null,
        ctaLink: null,
        discount: null,
        perks: [],
        trustLogos: [],
      }));

      setForm((prev) => ({
        ...prev,
        heroSlides: [...prev.heroSlides, ...newHeroSlides],
        promotions: [...prev.promotions, ...newPromotions],
      }));
      toast.success("Marketing content suggestion applied!");
    } else if (section === "faqs") {
      interface AIGeneratedFAQ {
        question?: string;
        answer?: string;
      }

      const newFaqs = (data.faqs || []).map((faq: AIGeneratedFAQ) => ({
        question: faq.question || "",
        answer: faq.answer || "",
      }));
      setForm((prev) => ({
        ...prev,
        faqs: [...prev.faqs, ...newFaqs],
      }));
      toast.success("FAQs suggestion applied!");
    }
    emitOnboardingTelemetry("ai_proposal_accepted", {
      section,
      isEditMode: Boolean(initialData?.id),
    });
    setPendingAiProposal(null);
  }, [form.id, proposalFields, initialData?.id]);

  // Core AI generation logic: creates a reviewable proposal instead of silently overwriting
  const generateContentForSection = async (section: string) => {
    const isEdit = Boolean(initialData?.id);
    const response = await fetch("/api/ai/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        category: form.category,
        variant: form.variant,
        section,
        tone: aiTone,
        currentDescription: form.description,
        companyId: initialData?.id || undefined,
        isEditMode: isEdit,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (response.status === 402 || error.error?.toLowerCase().includes("credit")) {
        throw new Error(
          "Insufficient AI credits. You can continue editing manually or purchase a credit pack in AI Settings."
        );
      }
      throw new Error(error.error || "AI assistance is temporarily unavailable. You can continue editing manually.");
    }

    const data = await response.json();
    const isFallback = Boolean(data.isFallback || data.source === "FALLBACK");

    setProposalFields({
      tagline: true,
      description: true,
      seoTitle: true,
      seoDescription: true,
      keywords: true,
    });
    setPendingAiProposal({
      section,
      data,
      isFallback,
      generatedAt: Date.now(),
    });

    if (isFallback) {
      emitOnboardingTelemetry("ai_fallback_triggered", { section });
      toast("AI is temporarily busy — showing smart category template suggestion for your review.", {
        icon: "ℹ️",
      });
    } else {
      toast.success("Suggestion ready — review and click Accept to apply.");
    }
  };

  // AI Generation Functions
  const handleAiGenerate = async (section: string) => {
    if (!form.name || !form.category) {
      toast.error("Please fill in store name and category first");
      return;
    }

    setIsAiProcessing(true);
    setAiStatus(`Generating ${section} content...`);

    try {
      await generateContentForSection(section);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Failed to generate AI content";
      console.error("AI generation error:", error);
      toast.error(errorMessage);
    } finally {
      setIsAiProcessing(false);
      setAiStatus("");
    }
  };

  const handleFullStoreAutopilot = async () => {
    if (!form.name || !form.category) {
      toast.error("Please fill in store name and category first");
      return;
    }

    setIsAiProcessing(true);

    try {
      // Generate basic info
      setAiStatus("✨ Crafting your store's personality...");
      await generateContentForSection("basic");
      await new Promise((resolve) => setTimeout(resolve, AI_GENERATION_DELAY_MS));

      // Generate SEO
      setAiStatus("🔍 Optimizing for search engines...");
      await generateContentForSection("seo");
      await new Promise((resolve) => setTimeout(resolve, AI_GENERATION_DELAY_MS));

      // Generate pricing if applicable
      const cat = form.category?.toLowerCase().trim() || "";
      if (SITE_CATEGORIES_WITH_PRICING.includes(cat)) {
        setAiStatus("💰 Setting your prices...");
        await generateContentForSection("pricing");
        await new Promise((resolve) => setTimeout(resolve, AI_GENERATION_DELAY_MS));
      }

      // Generate marketing
      setAiStatus("🎨 Designing your banner...");
      await generateContentForSection("marketing");
      await new Promise((resolve) => setTimeout(resolve, AI_GENERATION_DELAY_MS));

      // Generate FAQs
      setAiStatus("❓ Creating helpful FAQs...");
      await generateContentForSection("faqs");
      await new Promise((resolve) => setTimeout(resolve, AI_GENERATION_DELAY_MS));

      toast.success("🎉 Store autopilot complete! Review your content.");

      // Jump to review step (which is at index allSteps.length)
      setStepIndex(allSteps.length);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Autopilot encountered an error";
      console.error("Autopilot error:", error);
      toast.error(errorMessage);
    } finally {
      setIsAiProcessing(false);
      setAiStatus("");
    }
  };

  ////////////////////////////////////////////////////////////////////////////////
  // Upload helper for getting signed URLs and uploading files
  ////////////////////////////////////////////////////////////////////////////////
  async function uploadFile(files: File[], type: "image" | "video" | "book") {
    if (!files?.length) return [];
    const uploads = files.map(async (file) => {
      const result = await uploadSingleMedia(file, {
        companyId: form.slug || session?.user?.companyId || undefined,
        category: type,
        processVariants: type === "image",
      });
      return {
        url: result.cdnUrl || result.url,
      };
    });

    return Promise.all(uploads);
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !session?.user?.id) return;
    setIsSubmitting(true);

    const payload = { ...form };
    const uploadPromises: Promise<void>[] = [];

    // --- Logo Upload ---
    if (logoFile) {
      uploadPromises.push(
        (async () => {
          const [{ url }] = await uploadFile([logoFile], "image");
          payload.logoUrl = url;
          setForm((prev) => ({ ...prev, logoUrl: url }));
          console.log("✅ Logo uploaded:", url);
        })()
      );
    }

    // --- Banner Upload ---
    if (bannerFile) {
      uploadPromises.push(
        (async () => {
          const [{ url }] = await uploadFile([bannerFile], "image");
          payload.bannerUrl = url;
          setForm((prev) => ({ ...prev, bannerUrl: url }));
          console.log("✅ Banner uploaded:", url);
        })()
      );
    }

    // --- Video Upload ---
    if (videoFile) {
      uploadPromises.push(
        (async () => {
          const [{ url }] = await uploadFile([videoFile], "video");
          payload.videoUrl = url;
          setForm((prev) => ({ ...prev, videoUrl: url }));
          console.log("✅ Video uploaded:", url);
        })()
      );
    }

    // --- Founder Image Upload ---
    if (founderImageFile) {
      uploadPromises.push(
        (async () => {
          const [{ url }] = await uploadFile([founderImageFile], "image");
          payload.founderImage = url;
          setForm((prev) => ({ ...prev, founderImage: url }));
          console.log("✅ Founder image uploaded:", url);
        })()
      );
    }

    // --- Co-Founder Images Upload ---
    Object.entries(coFounderImageFiles).forEach(([idxStr, file]) => {
      const idx = Number(idxStr);
      if (file) {
        uploadPromises.push(
          (async () => {
            const [{ url }] = await uploadFile([file], "image");
            if (!payload.coFounders) payload.coFounders = [...(form.coFounders || [])];
            if (payload.coFounders[idx]) {
              payload.coFounders[idx] = { ...payload.coFounders[idx], image: url };
            }
            setForm((prev) => {
              const updated = [...(prev.coFounders || [])];
              if (updated[idx]) {
                updated[idx] = { ...updated[idx], image: url };
              }
              return { ...prev, coFounders: updated };
            });
            console.log(`✅ Co-founder #${idx + 1} image uploaded:`, url);
          })()
        );
      }
    });

    // --- Hero Slides ---
    heroSlideFiles.forEach((file, idx) => {
      if (file) {
        uploadPromises.push(
          (async () => {
            const [{ url }] = await uploadFile([file], "image");
            if (!payload.heroSlides) payload.heroSlides = [];

            const existing = payload.heroSlides[idx] || {};
            payload.heroSlides[idx] = { ...existing, imageUrl: url };

            setForm((prev) => {
              const slides = [...prev.heroSlides];
              slides[idx] = { ...slides[idx], imageUrl: url };
              return { ...prev, heroSlides: slides };
            });

          })()
        );
      }
    });

    // --- Product Images for Hero Slides ---
    productImageFiles.forEach((file, idx) => {
      if (file) {
        uploadPromises.push(
          (async () => {
            const [{ url }] = await uploadFile([file], "image");
            if (!payload.heroSlides) payload.heroSlides = [];

            const existing = payload.heroSlides[idx] || {};
            payload.heroSlides[idx] = { ...existing, productImageUrl: url };

            setForm((prev) => {
              const slides = [...prev.heroSlides];
              slides[idx] = { ...slides[idx], productImageUrl: url };
              return { ...prev, heroSlides: slides };
            });
          })()
        );
      }
    });

    // --- Supporting / Template Images for Hero Slides ---
    secondaryImageFiles.forEach((file, idx) => {
      if (file) {
        uploadPromises.push(
          (async () => {
            const [{ url }] = await uploadFile([file], "image");
            if (!payload.heroSlides) payload.heroSlides = [];

            const existing = payload.heroSlides[idx] || {};
            payload.heroSlides[idx] = { ...existing, secondaryImageUrl: url };

            setForm((prev) => {
              const slides = [...prev.heroSlides];
              slides[idx] = { ...slides[idx], secondaryImageUrl: url };
              return { ...prev, heroSlides: slides };
            });
          })()
        );
      }
    });

    // --- Promotion Slides ---
    promotionSlideFiles.forEach((promoFiles: PromotionFiles, idx) => {
      if (!promoFiles) return;

      for (const field of ["bannerUrl", "featureImage1", "featureImage2", "featureImage3"]) {
        const file = promoFiles[field as keyof PromotionFiles];
        if (file) {
          uploadPromises.push(
            (async () => {
              const [{ url }] = await uploadFile([file], "image");

              if (!payload.promotions) payload.promotions = [];
              const existing = payload.promotions[idx] || {};
              payload.promotions[idx] = { ...existing, [field]: url };

              setForm((prev) => {
                const promos = [...prev.promotions];
                promos[idx] = { ...promos[idx], [field]: url };
                return { ...prev, promotions: promos };
              });

            })()
          );
        }
      }
    });

    try {
      // Wait for uploads to complete
      await Promise.all(uploadPromises);

      const isEdit = Boolean(initialData?.id);
      const method = isEdit ? "PUT" : "POST";
      const apiStoresUrl = isEdit
        ? `${apiBaseUrl}/stores/${initialData!.id}`
        : `${apiBaseUrl}/stores`;

      const ps = payload.paymentSettings ?? defaultForm.paymentSettings ?? {
        id: "",
        isStripeEnabled: false,
        isPaypalEnabled: false,
        isMpesaEnabled: false,
        isPaystackEnabled: false,
        isGhubaEnabled: true,
      };
      const hasCustomGateway = Boolean(
        ps.isStripeEnabled || ps.isPaypalEnabled || ps.isMpesaEnabled || ps.isPaystackEnabled
      );
      const finalPaymentSettings = {
        ...ps,
        id: ps.id || "",
        isGhubaEnabled: ps.isGhubaEnabled ?? (!hasCustomGateway ? true : false),
      };

      const toSend: any = {
        ...payload,
        paymentSettings: finalPaymentSettings,
        StoreCategory: selectedCategoriesArray,
        userId: session.user.id,
        ...(isEdit && initialData?.updatedAt
          ? { expectedUpdatedAt: initialData.updatedAt }
          : {}),
      };

      if (!isEdit && !idempotencyKeyRef.current) {
        idempotencyKeyRef.current = `store_create_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      }

      const requestHeaders: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (!isEdit && idempotencyKeyRef.current) {
        requestHeaders["Idempotency-Key"] = idempotencyKeyRef.current;
      }

      let res = await fetch(apiStoresUrl, {
        method,
        headers: requestHeaders,
        body: JSON.stringify(toSend),
      });

      // Handle optimistic concurrency conflict (e.g. Website Builder published newer changes while this form was open)
      if (res.status === 409) {
        const conflictText = await res.text();
        let conflictJson: any = null;
        try {
          conflictJson = JSON.parse(conflictText);
        } catch {}

        if (conflictJson?.data?.code === "STALE_STORE_DATA") {
          const shouldOverwrite =
            typeof window !== "undefined" &&
            window.confirm(
              "This store was recently updated in the Website Builder or another tab.\n\nClick Cancel to reload the latest changes (recommended), or OK to overwrite with this form."
            );

          if (!shouldOverwrite) {
            setIsSubmitting(false);
            toast("Reloading latest store data...", { icon: "🔄" });
            if (typeof window !== "undefined") {
              window.location.reload();
            }
            return;
          }

          res = await fetch(apiStoresUrl, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...toSend, forceOverwrite: true }),
          });
        } else {
          setIsSubmitting(false);
          const msg = conflictJson?.message || "Conflict saving store.";
          toast.error(msg);
          setSubmissionError(msg);
          return;
        }
      }

      if (!res.ok) {
        const text = await res.text();
        setIsSubmitting(false);
        console.error("❌ Save failed:", text);

        let parsedMessage = "We encountered an issue saving your store.";
        try {
          const jsonErr = JSON.parse(text);
          if (Array.isArray(jsonErr.data)) {
            parsedMessage = jsonErr.data
              .map((d: any) => `${d.path ? d.path.join(" -> ") : "Field"}: ${d.message}`)
              .join("\n");
            // If name or slug was invalid, automatically navigate user back to basic info step
            const hasBasicError = jsonErr.data.some(
              (d: any) => d.path?.includes("name") || d.path?.includes("slug")
            );
            if (hasBasicError) {
              goToStep("basic");
            }
          } else if (jsonErr.message) {
            parsedMessage = jsonErr.message;
          }
        } catch {
          parsedMessage = text || res.statusText || parsedMessage;
        }

        toast.error(`Error saving store: ${parsedMessage.split("\n")[0]}`);
        setSubmissionError(parsedMessage);
        return;
      }

      let data = await res.json();

      // On successful creation/update, clear local drafts & idempotency key
      idempotencyKeyRef.current = null;
      setIsDirty(false);
      if (typeof window !== "undefined") {
        localStorage.removeItem("salesmanpro_store_draft");
        localStorage.removeItem("storeForm");
      }

      if (isEdit) {
        emitOnboardingTelemetry("store_updated", { category: form.category || "" });
        toast.success("Store updated successfully!");
        const rawReturnUrl = searchParams?.get("returnUrl");
        const safeReturn = rawReturnUrl && isSafeRelativeReturnUrl(rawReturnUrl) ? rawReturnUrl : "/stores";
        router.push(safeReturn);
      } else {
        emitOnboardingTelemetry("store_created", {
          category: form.category || "",
          setupMode,
        });
        const welcomeCredits = data?.data?.welcomeCreditsAmount || 50;
        toast.success(`🎉 Store created! You received ${welcomeCredits} introductory AI credits.`);
        router.push(`/stores?welcome=true&credits=${welcomeCredits}&slug=${data?.data?.slug || ''}`);
      }
    } catch (err: any) {
      console.error("❌ Error uploading or saving store:", err);
      setIsSubmitting(false);
      toast.error(`Error: ${err.message}`);
      setSubmissionError(err.message || "An unexpected error occurred");
    }
  };

  const StepContent = useMemo(() => {
    // 1. Render Specific Steps with AI Injection
    if (stepIndex < allSteps.length) {
      const step = allSteps[stepIndex];
      const stepKey = step.key;

      // Execute the standard render function for the step
      const content = step.render(
        form,
        handlers,
        siteCategories,
        availableCategories,
        availableLocations,
        selectedLocationsForDisplay,
        selectedCategoriesArray,
        dispatch
      );

      // AI Configuration for Banners - Enhanced Color-grading & Theme Variables
      const aiConfig: Record<
        string,
        { label: string; section: string; themeClass: string; btnGrad: string; desc: string }
      > = {
        basic: {
          label: "Magic Wand Autopilot",
          section: "basic",
          themeClass: "bg-violet-500/[0.03] border-violet-500/20 dark:border-violet-500/30 text-violet-600 dark:text-violet-400 shadow-[0_0_20px_rgba(139,92,246,0.02)]",
          btnGrad: "from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 focus:ring-violet-500/20 shadow-indigo-500/20",
          desc: "Generate your business name, tagline, and description automatically."
        },
        seo: {
          label: "Optimize SEO Architecture",
          section: "seo",
          themeClass: "bg-emerald-500/[0.03] border-emerald-500/20 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.02)]",
          btnGrad: "from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 focus:ring-emerald-500/20 shadow-emerald-500/20",
          desc: "Let AI evaluate search metrics and construct high-ranking semantic meta tags."
        },
        pricing: {
          label: "Synthesize Tier Strategy",
          section: "pricing",
          themeClass: "bg-amber-500/[0.03] border-amber-500/20 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.02)]",
          btnGrad: "from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 focus:ring-amber-500/20 shadow-orange-500/20",
          desc: "Analyze industry standard models and construct maximized retail pricing matrixes."
        },
        marketing: {
          label: "Generate High-Conversion Copy",
          section: "marketing",
          themeClass: "bg-rose-500/[0.03] border-rose-500/20 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.02)]",
          btnGrad: "from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 focus:ring-rose-500/20 shadow-rose-500/20",
          desc: "Write engaging headlines, copy frameworks, and promotional incentives."
        },
      };

      const currentAi = aiConfig[stepKey];

      const draftRestoredNotice = hasSavedDraft && !initialData?.id && (
        <div className="mb-4 p-3.5 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/50 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-medium">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                draftSyncState === "saved"
                  ? "bg-emerald-500"
                  : draftSyncState === "conflict"
                    ? "bg-rose-500"
                    : "bg-amber-500 animate-pulse"
              }`}
            />
            <span>
              {draftSyncState === "saving"
                ? "Syncing draft to cloud..."
                : draftSyncState === "saved" && lastServerSavedAt
                  ? `Draft synced across devices (${new Date(lastServerSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}).`
                  : draftSyncState === "offline"
                    ? "Draft saved locally (pending cloud sync when back online)."
                    : draftSyncState === "conflict"
                      ? "Newer draft detected on another device."
                      : "Restored your store progress from an unsaved draft."}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearDraft}
            className="text-amber-900 dark:text-amber-100 hover:text-rose-600 dark:hover:text-rose-400 font-bold hover:underline shrink-0 text-left sm:text-right"
          >
            Clear draft & start over →
          </button>
        </div>
      );

      const themeCompatBanner = (() => {
        const warnings: Array<{ source: string; msg: string; targetStep: string }> = [];
        (form.heroSlides || []).forEach((sl: any, i: number) => {
          const dest = sl?.destination || sl?.stats?.__destination;
          if (!dest) return;
          const res = checkThemeDestinationCompatibility(dest, form.category, form.variant);
          if (!res.compatible && res.warnings.length > 0) {
            warnings.push({ source: `Hero Slide ${i + 1}`, msg: res.warnings[0], targetStep: "marketing" });
          }
        });
        (form.promotions || []).forEach((pr: any, i: number) => {
          if (!pr?.destination) return;
          const res = checkThemeDestinationCompatibility(pr.destination, form.category, form.variant);
          if (!res.compatible && res.warnings.length > 0) {
            warnings.push({ source: `Promotion ${i + 1}`, msg: res.warnings[0], targetStep: "promotions" });
          }
        });
        if (warnings.length === 0) return null;
        return (
          <div className="mb-4 p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl text-xs text-amber-900 dark:text-amber-100 space-y-1.5">
            <div className="font-bold">
              Theme Destination Compatibility Notice ({warnings.length})
            </div>
            <p className="text-[11px] leading-snug">
              {warnings[0].source}: {warnings[0].msg}
            </p>
            <button
              type="button"
              onClick={() => {
                const idx = allSteps.findIndex((s) => s.key === warnings[0].targetStep);
                if (idx >= 0) setStepIndex(idx);
              }}
              className="text-[11px] font-bold underline text-amber-950 dark:text-amber-200"
            >
              Repair in {warnings[0].source.startsWith("Hero") ? "Hero Slides" : "Promotions"} →
            </button>
          </div>
        );
      })();

      if (currentAi) {
        const isButtonDisabled = isAiProcessing || !form.category;

        return (
          <div className="space-y-6 animate-fade-in bg-zinc-100 dark:bg-zinc-900">
            {draftRestoredNotice}
            {themeCompatBanner}

            {/* AI Copilot Action Box */}
            <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-all duration-300 relative overflow-hidden backdrop-blur-sm ${currentAi.themeClass}`}>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex-shrink-0">
                  <SparklesIcon className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                    {currentAi.label}
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30">
                      AI Copilot
                    </span>
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xl">
                    {currentAi.desc}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
                      Tone:
                    </span>
                    {(
                      [
                        ["professional", "Professional"],
                        ["luxury", "Luxury"],
                        ["friendly", "Friendly"],
                        ["local_kenyan", "Local / Kenyan"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setAiTone(key)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                          aiTone === key
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-white/70 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-indigo-400"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                <button
                  type="button"
                  disabled={isButtonDisabled}
                  onClick={() => handleAiGenerate(currentAi.section)}
                  className={`whitespace-nowrap flex-1 md:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 text-white text-xs font-bold rounded-xl shadow-md transition active:scale-[0.98] bg-gradient-to-r ${currentAi.btnGrad} disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <SparklesIcon className="w-4 h-4" />
                  <span>
                    {isAiProcessing
                      ? "Generating..."
                      : `Auto-Fill ${currentAi.section.charAt(0).toUpperCase() + currentAi.section.slice(1)}`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFastSetupModal(true)}
                  className="whitespace-nowrap flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white/80 hover:bg-white dark:bg-zinc-800/80 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-bold rounded-xl border border-zinc-200/60 dark:border-zinc-700/60 transition shadow-xs"
                  title="Generate complete store blueprint (name, branding, catalog, policies)"
                >
                  <span>Full Store Autopilot</span>
                </button>
              </div>
            </div>

            {/* Pending AI Proposal Review Card (Explicit Approval Gate) */}
            {pendingAiProposal && pendingAiProposal.section === currentAi.section && (
              <div className="p-4 sm:p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SparklesIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-200">
                      {pendingAiProposal.isFallback
                        ? "Smart Template Suggestion (AI Temporarily Unavailable)"
                        : "AI Proposal — Pending Your Approval"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        emitOnboardingTelemetry("ai_proposal_rejected", {
                          section: pendingAiProposal.section,
                        });
                        setPendingAiProposal(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 transition"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyApprovedAiProposal(
                          pendingAiProposal.section,
                          pendingAiProposal.data
                        )
                      }
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition"
                    >
                      Accept & Apply
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {pendingAiProposal.section === "basic" && (
                    <>
                      <div className="p-3 rounded-xl bg-white/80 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Current
                        </div>
                        <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                          {form.tagline || "No tagline yet"}
                        </p>
                        <p className="text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-3">
                          {form.description || "No description yet"}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-700 space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                          Proposed (Select Fields to Apply)
                        </div>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(proposalFields.tagline)}
                            onChange={() =>
                              setProposalFields((p) => ({ ...p, tagline: !p.tagline }))
                            }
                            className="mt-0.5 rounded border-zinc-300 text-indigo-600"
                          />
                          <div>
                            <span className="text-[10px] font-bold uppercase text-zinc-400 block">
                              Tagline
                            </span>
                            <span className="font-semibold text-zinc-900 dark:text-white">
                              {pendingAiProposal.data.tagline}
                            </span>
                          </div>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(proposalFields.description)}
                            onChange={() =>
                              setProposalFields((p) => ({ ...p, description: !p.description }))
                            }
                            className="mt-0.5 rounded border-zinc-300 text-indigo-600"
                          />
                          <div>
                            <span className="text-[10px] font-bold uppercase text-zinc-400 block">
                              Description
                            </span>
                            <span className="text-zinc-600 dark:text-zinc-300 line-clamp-4">
                              {pendingAiProposal.data.description}
                            </span>
                          </div>
                        </label>
                      </div>
                    </>
                  )}
                  {pendingAiProposal.section === "seo" && (
                    <>
                      <div className="p-3 rounded-xl bg-white/80 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                          Current SEO
                        </div>
                        <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                          {form.seo?.title || "No SEO title yet"}
                        </p>
                        <p className="text-zinc-500 dark:text-zinc-400 mt-1">
                          {form.seo?.description || "No meta description yet"}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-700 space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                          Proposed SEO (Select Fields to Apply)
                        </div>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(proposalFields.seoTitle)}
                            onChange={() =>
                              setProposalFields((p) => ({ ...p, seoTitle: !p.seoTitle }))
                            }
                            className="mt-0.5 rounded border-zinc-300 text-indigo-600"
                          />
                          <span className="font-semibold text-zinc-900 dark:text-white">
                            {pendingAiProposal.data.title || pendingAiProposal.data.seoTitle}
                          </span>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(proposalFields.seoDescription)}
                            onChange={() =>
                              setProposalFields((p) => ({
                                ...p,
                                seoDescription: !p.seoDescription,
                              }))
                            }
                            className="mt-0.5 rounded border-zinc-300 text-indigo-600"
                          />
                          <span className="text-zinc-600 dark:text-zinc-300">
                            {pendingAiProposal.data.description ||
                              pendingAiProposal.data.seoDescription}
                          </span>
                        </label>
                      </div>
                    </>
                  )}
                  {pendingAiProposal.section !== "basic" && pendingAiProposal.section !== "seo" && (
                    <div className="md:col-span-2 p-3 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-700 text-zinc-700 dark:text-zinc-300">
                      Ready to apply generated {pendingAiProposal.section} items to your store form. Your existing unrelated fields will remain untouched.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Form Content Container Viewport */}
            <div className="relative pt-2 bg-white dark:bg-zinc-900">
              {content}
            </div>
          </div>
        );
      }

      return (
        <div className="animate-fade-in bg-zinc-100 dark:bg-zinc-900">
          {draftRestoredNotice}
          {content}
        </div>
      );
    }

    /* ====================================================================
      2. REVIEW MODULE (Rendered when stepIndex >= allSteps.length)
      ==================================================================== */
    return (
      <div className="space-y-8 max-w-4xl mx-auto py-2">
        {/* Structural Header */}
        <div className="border-b border-zinc-100 dark:border-zinc-800 pb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-pulse" />
            <span className="text-xs font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
              Final Review
            </span>
          </div>
          <h2 className="text-3xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
            Review Store Information
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Verify all details before submission. Click on any section to edit specific information.
          </p>
        </div>

        {/* Pre-Publish Quality Guardrails & Readiness Audit */}
        <PrePublishAuditCard form={form} onJumpToStep={goToStep} />

        {/* Segmented Cards Loop */}
        <div className="grid gap-5">
          {allSteps.map((s: any, i: number) => (
            <div
              key={s.key}
              onClick={() => setStepIndex(i)}
              className="group p-5 border border-zinc-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-indigo-500/40 hover:dark:border-indigo-500/40 hover:shadow-[0_8px_30px_rgb(0,0,0,0.02)] transition-all duration-300 rounded-2xl cursor-pointer relative overflow-hidden"
            >
              {/* Hover Accent Glow */}
              <div className="absolute top-0 bottom-0 left-0 w-1 bg-zinc-200 dark:bg-zinc-800 group-hover:bg-indigo-600 transition-colors duration-300" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-zinc-50 dark:bg-zinc-800 group-hover:bg-indigo-50 group-hover:dark:bg-indigo-950/40 text-zinc-500 dark:text-zinc-400 group-hover:text-indigo-600 group-hover:dark:text-indigo-400 border border-zinc-100 dark:border-zinc-700/60 flex items-center justify-center text-xs font-black transition-colors duration-300">
                    {i + 1}
                  </span>
                  <h3 className="font-bold text-base text-zinc-800 dark:text-zinc-200 tracking-tight group-hover:text-zinc-900 dark:group-hover:text-white transition-colors">
                    {s.title}
                  </h3>
                </div>

                <span className="text-xs font-bold text-zinc-400 dark:text-zinc-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center gap-1.5 transition-colors">
                  <span>Modify Parameters</span>
                  <span className="transform group-hover:translate-x-1 transition-transform duration-200">➔</span>
                </span>
              </div>

              {/* Injected Content Inner Container */}
              <div className="text-sm text-zinc-600 dark:text-zinc-300 bg-zinc-50/50 dark:bg-zinc-950/40 px-4 py-3.5 rounded-xl border border-zinc-200/30 dark:border-zinc-800/40 font-medium leading-relaxed shadow-inner">
                {renderReviewContent(s.key, form, selectedCategoriesArray, availableLocations)}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }, [
    stepIndex,
    allSteps,
    form,
    handlers,
    siteCategories,
    availableCategories,
    availableLocations,
    selectedLocationsForDisplay,
    selectedCategoriesArray,
    dispatch,
    isAiProcessing,
    handleAiGenerate,
    handleFullStoreAutopilot,
    hasSavedDraft,
    initialData,
    handleClearDraft,
  ]);

  const currentTitle =
    stepIndex < allSteps.length ? allSteps[stepIndex].title : "Review & Submit";
  const percent = Math.min(((stepIndex + 1) / totalSteps) * 100, 100);

  return (
    <>
      <SetupWizardLayout
        isSubmitting={isSubmitting}
        submissionError={submissionError}
        setSubmissionError={setSubmissionError}
        setIsSubmitting={setIsSubmitting}
        isAiProcessing={isAiProcessing}
        aiStatus={aiStatus}
        stepIndex={stepIndex}
        totalSteps={totalSteps}
        currentTitle={currentTitle}
        allSteps={allSteps}
        percent={percent}
        StepContent={StepContent}
        prev={prev}
        next={next}
        handleSubmit={handleSubmit}
        setStepIndex={setStepIndex}
        hasSavedDraft={hasSavedDraft && !initialData?.id}
        onClearDraft={handleClearDraft}
        setupMode={setupMode}
        setSetupMode={isEditMode ? undefined : setSetupMode}
        isEditMode={isEditMode}
        isDirty={isDirty}
        previewForm={form}
        headerActions={
          !isEditMode ? (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700 transition normal-case"
              title="Import from existing website, social bio, or voice"
            >
              <ArrowDownTrayIcon className="w-3.5 h-3.5" />
              <span>Import / Voice</span>
            </button>
          ) : undefined
        }
      />
      <ImportBusinessModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onApply={handleApplyImportedBusiness}
      />
      <FastSetupAIModal
        isOpen={showFastSetupModal}
        onClose={() => setShowFastSetupModal(false)}
        onApply={handleApplyAiBlueprint}
        siteCategories={siteCategories}
        availableCategories={availableCategories}
        currentBusinessCategory={form.category || ""}
        initialCategoryId={form.companyCategoryId || ""}
        isEditMode={Boolean(initialData?.id)}
      />
    </>
  );
}

// Helper to render review info for each step

const ReviewSection = ({ title, children }: any) => (
  <div className="bg-white dark:bg-slate-800 shadow-sm rounded-lg p-4 space-y-2">
    <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 border-b pb-1">
      {title}
    </h3>
    <div>{children}</div>
  </div>
);

const EmptyState = ({ message }: any) => (
  <em className="text-gray-400 dark:text-gray-500 italic">{message}</em>
);

const renderList = (items: any, renderItem: any, emptyMessage = "No items") =>
  items && items.length > 0 ? (
    <ul className="list-disc list-inside space-y-1">{items.map(renderItem)}</ul>
  ) : (
    <EmptyState message={emptyMessage} />
  );

const renderJSON = (data: any, emptyMessage = "No data") =>
  data && Object.keys(data).length > 0 ? (
    <pre className="bg-gray-50 dark:bg-slate-900 text-xs p-3 rounded overflow-x-auto">
      {JSON.stringify(data, null, 2)}
    </pre>
  ) : (
    <EmptyState message={emptyMessage} />
  );

const renderReviewContent = (
  stepKey: any,
  form: any,
  selectedCategoriesArray: any[] = [],
  availableLocations: any[] = []
) => {
  switch (stepKey) {
    case "businesscategory":
      return (
        <ReviewSection title="Business Category">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <strong>Name:</strong>{" "}
              {form.category || <EmptyState message="Not set" />}
            </div>
          </div>
        </ReviewSection>
      );

    case "storeLocations": {
      const locNames = form.CompanyLocation?.map((cl: any) => {
        const found = availableLocations?.find((al: any) => al.id === cl.locationId);
        return found?.name || cl.displayName || cl.locationId;
      }).filter(Boolean);

      return (
        <ReviewSection title="Operating Locations">
          {locNames && locNames.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {locNames.map((name: string, idx: number) => (
                <span
                  key={idx}
                  className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                >
                  📍 {name}
                </span>
              ))}
            </div>
          ) : (
            <EmptyState message="All locations or none selected" />
          )}
        </ReviewSection>
      );
    }

    case "basic":
      return (
        <ReviewSection title="Basic Info">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <strong>Name:</strong>{" "}
              {form.name || <EmptyState message="Not set" />}
            </div>
            <div>
              <strong>Slug:</strong>{" "}
              {form.slug || <EmptyState message="Not set" />}
            </div>
            <div>
              <strong>Domain:</strong>{" "}
              {form.domain || <EmptyState message="Not set" />}
            </div>
            <div>
              <strong>Tagline:</strong>{" "}
              {form.tagline || <EmptyState message="Not set" />}
            </div>
            <div className="sm:col-span-2">
              <strong>Description:</strong>{" "}
              {form.description || <EmptyState message="Not set" />}
            </div>
          </div>
        </ReviewSection>
      );

    case "categories": {
      const categoriesToDisplay =
        selectedCategoriesArray && selectedCategoriesArray.length > 0
          ? selectedCategoriesArray
          : form.StoreCategory || [];

      return (
        <ReviewSection title="Product & Catalog Categories">
          {categoriesToDisplay.length > 0 ? (
            <div className="space-y-3">
              {categoriesToDisplay.map((cat: any, idx: number) => (
                <div
                  key={cat.categoryId || cat.id || idx}
                  className="p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60"
                >
                  <div className="font-semibold text-sm text-zinc-900 dark:text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    {cat.displayName || "Category"}
                  </div>
                  {cat.subcategories && cat.subcategories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2 ml-4">
                      {cat.subcategories.map((sub: any, sIdx: number) => (
                        <span
                          key={sIdx}
                          className="text-xs px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300"
                        >
                          {sub.name || sub.title || String(sub)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No product categories selected" />
          )}
        </ReviewSection>
      );
    }

    case "branding":
      return (
        <ReviewSection title="Branding">
          <div className="flex flex-wrap gap-6 text-sm">
            <div className="flex-shrink-0">
              <p className="font-medium mb-1">Logo</p>
              {form.logoUrl ? (
                <img
                  src={form.logoUrl}
                  alt="Logo"
                  className="h-16 w-16 object-cover rounded-md shadow"
                />
              ) : (
                <EmptyState message="Not uploaded" />
              )}
            </div>
            <div className="flex-shrink-0">
              <p className="font-medium mb-1">Banner</p>
              {form.bannerUrl ? (
                <img
                  src={form.bannerUrl}
                  alt="Banner"
                  className="h-16 w-32 object-cover rounded-md shadow"
                />
              ) : (
                <EmptyState message="Not uploaded" />
              )}
            </div>
          </div>
        </ReviewSection>
      );

    case "touchpoints":
      return (
        <ReviewSection title="Contact & Hours">
          <div className="space-y-2 text-sm">
            <div>
              <strong>Email:</strong>{" "}
              {form.contactEmail || <EmptyState message="Not set" />}
            </div>
            <div>
              <strong>Phone:</strong>{" "}
              {form.contactPhone || <EmptyState message="Not set" />}
            </div>
            <div>
              <strong>Opening Hours:</strong>
              {Object.keys(form.openingHours || {}).length > 0 ? (
                <ul className="list-disc list-inside ml-4 mt-1">
                  {Object.entries(form.openingHours).map(([day, hrs]) => {
                    const { open, close } = hrs as {
                      open: string;
                      close: string;
                    };
                    const display =
                      open && close ? `${open} – ${close}` : "Closed";
                    // Capitalize day label (Monday, Tuesday, etc.)
                    const label = day.charAt(0).toUpperCase() + day.slice(1);
                    return (
                      <li key={day}>
                        <span className="font-medium">{label}:</span> {display}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState message="Not set" />
              )}
            </div>
          </div>
        </ReviewSection>
      );

    case "location":
      return (
        <ReviewSection title="Location">
          <div className="space-y-1 text-sm">
            <div>
              <strong>Address:</strong>{" "}
              {form.address || <EmptyState message="Not set" />}
            </div>
            {form.geoLocation ? (
              <div>
                <strong>Coordinates:</strong> {form.geoLocation.lat},{" "}
                {form.geoLocation.lng}
              </div>
            ) : null}
          </div>
        </ReviewSection>
      );

    case "social":
      return (
        <ReviewSection title="Social Links">
          {renderList(
            form.socialLinks,
            (link: any, i: any) => (
              <li key={i}>
                <strong>{link.channel}:</strong>{" "}
                <a
                  href={link.url}
                  className="text-blue-600 hover:underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  {link.url}
                </a>
              </li>
            ),
            "No social links"
          )}
        </ReviewSection>
      );

    case "content":
      return (
        <ReviewSection title="Policies & Content">
          {renderList(
            form.policies,
            (policy: any, i: any) => (
              <li key={i}>
                <strong>{policy.type}:</strong> {policy.content}
              </li>
            ),
            "No policies"
          )}
        </ReviewSection>
      );

    case "awards":
      return (
        <ReviewSection title="Awards">
          {renderList(
            form.awards,
            (award: any, i: any) => (
              <li key={i}>{award.name}</li>
            ),
            "No awards"
          )}
        </ReviewSection>
      );

    case "metrics":
      return (
        <ReviewSection title="Metrics">
          {renderList(
            form.metrics,
            (m: any, i: any) => (
              <li key={i}>
                <strong>{m.label}:</strong> {m.value}
              </li>
            ),
            "No metrics"
          )}
        </ReviewSection>
      );

    case "stats":
      return (
        <ReviewSection title="Statistics">
          {renderList(
            form.stats,
            (s: any, i: any) => (
              <li key={i}>
                <strong>{s.label}:</strong> {s.value}
              </li>
            ),
            "No statistics"
          )}
        </ReviewSection>
      );

    case "faqs":
      return (
        <ReviewSection title="FAQs">
          {form.faqs && form.faqs.length > 0 ? (
            form.faqs.map((faq: any, i: any) => (
              <div key={i} className="space-y-1 text-sm">
                <p className="font-semibold">Q: {faq.question}</p>
                <p className="ml-4">A: {faq.answer}</p>
              </div>
            ))
          ) : (
            <EmptyState message="No FAQs" />
          )}
        </ReviewSection>
      );

    case "testimonials":
      return (
        <ReviewSection title="Testimonials">
          {form.testimonials && form.testimonials.length > 0 ? (
            form.testimonials.map((t: any, i: any) => (
              <blockquote
                key={i}
                className="border-l-2 pl-4 italic text-gray-600"
              >
                “{t.quote}” — {t.author}
              </blockquote>
            ))
          ) : (
            <EmptyState message="No testimonials" />
          )}
        </ReviewSection>
      );

    case "marketing":
      return (
        <ReviewSection title="Hero Slides">
          {renderList(
            form.heroSlides,
            (slide: any, i: any) => (
              <li key={i}>{slide.headline || "Untitled slide"}</li>
            ),
            "No slides"
          )}
        </ReviewSection>
      );

    case "promotions":
      return (
        <ReviewSection title="Promotions">
          {renderList(
            form.promotions,
            (promo: any, i: any) => (
              <li key={i}>{promo.title}</li>
            ),
            "No promotions"
          )}
        </ReviewSection>
      );

    case "seo": {
      const seo = form.seo;
      const hasSeo =
        seo &&
        (seo.title ||
          seo.description ||
          (seo.keywords && seo.keywords.length > 0));
      return (
        <ReviewSection title="Search Engine Optimization (SEO)">
          {hasSeo ? (
            <div className="space-y-3 text-sm">
              <div>
                <span className="text-xs uppercase tracking-wider font-bold text-zinc-400 block mb-0.5">
                  Meta Title
                </span>
                <p className="font-medium text-zinc-800 dark:text-zinc-200">
                  {seo.title || "Not specified"}
                </p>
              </div>
              <div>
                <span className="text-xs uppercase tracking-wider font-bold text-zinc-400 block mb-0.5">
                  Meta Description
                </span>
                <p className="text-zinc-600 dark:text-zinc-300 text-xs leading-relaxed">
                  {seo.description || "Not specified"}
                </p>
              </div>
              {seo.keywords && seo.keywords.length > 0 && (
                <div>
                  <span className="text-xs uppercase tracking-wider font-bold text-zinc-400 block mb-1">
                    Keywords
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {seo.keywords.map((kw: string, i: number) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-xs"
                      >
                        #{kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <EmptyState message="No SEO metadata configured (defaults will be generated automatically)" />
          )}
        </ReviewSection>
      );
    }

    case "theme": {
      const theme = form.themeSettings;
      return (
        <ReviewSection title="Store Theme & Styling">
          {theme ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="flex items-center gap-3 p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60">
                <span
                  className="w-8 h-8 rounded-lg shadow-sm border border-zinc-200 dark:border-zinc-700"
                  style={{ backgroundColor: theme.primaryColor || "#EA580C" }}
                />
                <div>
                  <span className="text-xs text-zinc-400 block">Primary Color</span>
                  <span className="font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    {theme.primaryColor || "#EA580C"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60">
                <span
                  className="w-8 h-8 rounded-lg shadow-sm border border-zinc-200 dark:border-zinc-700"
                  style={{ backgroundColor: theme.secondaryColor || "#FB923C" }}
                />
                <div>
                  <span className="text-xs text-zinc-400 block">Secondary Color</span>
                  <span className="font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    {theme.secondaryColor || "#FB923C"}
                  </span>
                </div>
              </div>
              <div className="p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60">
                <span className="text-xs text-zinc-400 block">Font Family</span>
                <span className="font-semibold text-xs text-zinc-800 dark:text-zinc-200">
                  {theme.fontFamily || "Inter, sans-serif"}
                </span>
              </div>
            </div>
          ) : (
            <EmptyState message="Default theme settings applied" />
          )}
        </ReviewSection>
      );
    }

    case "analytics": {
      const ac = form.analyticsConfig;
      const configured = [
        ac?.googleAnalyticsId && { label: "Google Analytics", id: ac.googleAnalyticsId },
        ac?.googleAdsId && { label: "Google Ads", id: ac.googleAdsId },
        ac?.facebookPixelId && { label: "Meta / Facebook Pixel", id: ac.facebookPixelId },
        ac?.tiktokPixelId && { label: "TikTok Pixel", id: ac.tiktokPixelId },
        ac?.hotjarSiteId && { label: "Hotjar Site ID", id: ac.hotjarSiteId },
      ].filter(Boolean) as { label: string; id: string }[];

      return (
        <ReviewSection title="Tracking & Analytics">
          {configured.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {configured.map((item, i) => (
                <div
                  key={i}
                  className="p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60"
                >
                  <span className="text-xs text-zinc-400 block font-medium">
                    {item.label}
                  </span>
                  <span className="font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    {item.id}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No analytics pixels configured" />
          )}
        </ReviewSection>
      );
    }

    case "payment": {
      const ps = form.paymentSettings;
      const gateways = [
        {
          name: "M-Pesa",
          enabled: ps?.isMpesaEnabled,
          detail: ps?.mpesaShortcode ? `Till/Paybill: ${ps.mpesaShortcode}` : "Active",
        },
        {
          name: "Stripe",
          enabled: ps?.isStripeEnabled,
          detail: ps?.stripePublishableKey ? "Publishable Key Configured" : "Active",
        },
        {
          name: "PayPal",
          enabled: ps?.isPaypalEnabled,
          detail: ps?.paypalClientId ? "Client ID Configured" : "Active",
        },
        {
          name: "Paystack",
          enabled: ps?.isPaystackEnabled,
          detail: ps?.paystackPublicKey ? "Public Key Configured" : "Active",
        },
        {
          name: "Ghuba",
          enabled: ps?.isGhubaEnabled,
          detail: ps?.ghubaMerchantId ? `Merchant ID: ${ps.ghubaMerchantId}` : "Active",
        },
      ].filter((g) => g.enabled);

      return (
        <ReviewSection title="Payment Gateways">
          {gateways.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {gateways.map((g, i) => (
                <div
                  key={i}
                  className="p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-emerald-500/30 flex items-center justify-between"
                >
                  <div>
                    <span className="font-bold text-sm text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      {g.name}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 block mt-0.5">
                      {g.detail}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    Active
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No online payment gateways enabled (Manual / Cash on delivery active)" />
          )}
        </ReviewSection>
      );
    }

    case "shipping": {
      const ss = form.shippingSettings;
      return (
        <ReviewSection title="Shipping & Fulfilment">
          {ss ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60">
                <span className="text-xs text-zinc-400 block">Standard Delivery Rate</span>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                  {form.currency || "$"} {Number(ss.standardRate || 0).toFixed(2)}
                </span>
              </div>
              <div className="p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60">
                <span className="text-xs text-zinc-400 block">Express Delivery Rate</span>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                  {form.currency || "$"} {Number(ss.expressRate || 0).toFixed(2)}
                </span>
              </div>
              <div className="p-3 bg-white dark:bg-zinc-800/60 rounded-xl border border-zinc-200/60 dark:border-zinc-700/60 sm:col-span-2">
                <span className="text-xs text-zinc-400 block">Store Pickup</span>
                <span className="font-medium text-xs text-zinc-700 dark:text-zinc-300">
                  {ss.enablePickup
                    ? `Enabled ${ss.pickupInstructions ? `— ${ss.pickupInstructions}` : ""}`
                    : "Disabled"}
                </span>
              </div>
            </div>
          ) : (
            <EmptyState message="No shipping settings configured" />
          )}
        </ReviewSection>
      );
    }

    default:
      return (
        <p className="text-sm text-gray-500">
          No data available for this section.
        </p>
      );
  }
};
