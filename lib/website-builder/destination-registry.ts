/**
 * lib/website-builder/destination-registry.ts
 *
 * Central Theme-Aware Content Linking & Destination Registry for SalesmanPro.
 *
 * Responsibilities:
 * 1. Declares supported detail/list page routes, required parameters, accepted entity types,
 *    and fallback behavior for all 57 canonical themes in TEMPLATE_REGISTRY.
 * 2. Resolves structured ContentDestination objects into verified, tenant-scoped,
 *    theme-specific dynamic [id] routes (using tokenized IDs where applicable).
 * 3. Preserves 100% backward compatibility with legacy ctaLink / buttonUrl strings.
 * 4. Evaluates theme-change compatibility without discarding existing destination data.
 */

import {
  ContentDestination,
  ContentDestinationType,
  ContentEntityType,
  DestinationHealthStatus,
  TemplateDefinition,
  TemplatePageDefinition,
} from "@/types/website-builder";
import { TEMPLATE_REGISTRY, resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { encodeListingId, slugifyTitle } from "@/lib/ghuba-slug";
import { buildTenantUrl } from "@/lib/tenant/tenant-router";

/* =========================================================================
   1. TYPES & DECLARATIONS
   ========================================================================= */

export type DestinationLoaderModel =
  | "marketplaceListings"
  | "Product"
  | "StorePackage"
  | "Blog"
  | "Destination"
  | "Course"
  | "Event"
  | "Collection"
  | "StoreCategory"
  | "WebsitePage";

export interface ThemeRouteDeclaration {
  pageType: string;
  /** Route pattern relative to tenant root, e.g. "/automotive/listings/[id]" */
  routePattern: string;
  requiredParams: string[];
  acceptedEntityTypes: ContentEntityType[];
  enabled: boolean;
  fallbackRoutePattern?: string;
  /** True when the [id] page uses extractListingId() tokenized slug--token format */
  useTokenizedId: boolean;
  loaderModel: DestinationLoaderModel;
}

export interface ThemeDestinationProfile {
  templateId: string;
  subfolder: string;
  vertical: string;
  supportedEntityTypes: ContentEntityType[];
  detailRoutes: Partial<Record<ContentEntityType, ThemeRouteDeclaration>>;
  listRoutes: {
    PRODUCT_LIST: string;
    CATEGORY_LIST: string;
    ABOUT: string;
    CONTACT: string;
  };
  fallbackDetailRoute: string;
}

export interface ResolvedDestination {
  /** Path relative to tenant root, e.g. "/ecommerceshoes/products/air-max--abc123" */
  relativePath: string;
  /** Full tenant-aware URL ready for <Link href={...}> */
  url: string;
  openInNewTab: boolean;
  isFallback: boolean;
  isLegacy: boolean;
  matchedRoutePattern?: string;
  warnings: string[];
}

export interface ThemeCompatibilityCheckResult {
  compatible: boolean;
  status: DestinationHealthStatus;
  warnings: string[];
  suggestedFallbackPath?: string;
}

/* =========================================================================
   2. ENTITY TYPE MAPPING HELPERS
   ========================================================================= */

export function destinationTypeToEntityType(destType: ContentDestinationType, explicitEntityType?: string): ContentEntityType {
  if (explicitEntityType) {
    const upper = explicitEntityType.toUpperCase() as ContentEntityType;
    return upper;
  }
  switch (destType) {
    case "PRODUCT":
      return "PRODUCT";
    case "SERVICE":
      return "SERVICE";
    case "PROPERTY":
      return "PROPERTY";
    case "VEHICLE":
      return "VEHICLE";
    case "MENU_ITEM":
      return "MENU_ITEM";
    case "EVENT":
      return "EVENT";
    case "COURSE":
      return "COURSE";
    case "BOOKING":
      return "BOOKING";
    case "PACKAGE":
      return "PACKAGE";
    case "BLOG":
      return "BLOG";
    case "PODCAST":
      return "PODCAST";
    case "PROJECT":
      return "PROJECT";
    case "DESTINATION":
      return "DESTINATION";
    case "CATEGORY":
      return "CATEGORY";
    case "COLLECTION":
      return "COLLECTION";
    case "LISTING":
    default:
      return "MARKETPLACE_LISTING";
  }
}

/* =========================================================================
   3. THEME PROFILE BUILDERS (VERIFIED AGAINST app/site/[slug] ON DISK)
   ========================================================================= */

function buildEcommerceProfile(templateId: string, subfolder: string, vertical = "ecommerce"): ThemeDestinationProfile {
  const productDecl: ThemeRouteDeclaration = {
    pageType: "PRODUCT_DETAIL",
    routePattern: `/${subfolder}/products/[id]`,
    requiredParams: ["id"],
    acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING", "MENU_ITEM", "EVENT", "COURSE", "SERVICE", "PROPERTY", "VEHICLE"],
    enabled: true,
    fallbackRoutePattern: "/products/[id]",
    useTokenizedId: true,
    loaderModel: "marketplaceListings",
  };
  const packageDecl: ThemeRouteDeclaration = {
    pageType: "PACKAGE_DETAIL",
    routePattern: "/packages/[id]",
    requiredParams: ["id"],
    acceptedEntityTypes: ["PACKAGE"],
    enabled: true,
    fallbackRoutePattern: `/${subfolder}/products/[id]`,
    useTokenizedId: false,
    loaderModel: "StorePackage",
  };

  return {
    templateId,
    subfolder,
    vertical,
    supportedEntityTypes: ["MARKETPLACE_LISTING", "PRODUCT", "PACKAGE", "CATEGORY", "COLLECTION"],
    detailRoutes: {
      MARKETPLACE_LISTING: productDecl,
      PRODUCT: productDecl,
      PACKAGE: packageDecl,
    },
    listRoutes: {
      PRODUCT_LIST: `/${subfolder}/products`,
      CATEGORY_LIST: `/${subfolder}/categories`,
      ABOUT: `/${subfolder}/about`,
      CONTACT: `/${subfolder}/contact`,
    },
    fallbackDetailRoute: `/${subfolder}/products/[id]`,
  };
}

/**
 * Explicit verified profiles for all 57 canonical templates.
 * Every routePattern corresponds to an actual app/site/[slug]/.../[id]/page.tsx route.
 */
const EXPLICIT_THEME_PROFILES: Record<string, ThemeDestinationProfile> = {
  // --- ECOMMERCE FAMILY (22) ---
  "ecommerce-default@v1": buildEcommerceProfile("ecommerce-default@v1", "ecommerce"),
  "ecommerce-shoes@v1": buildEcommerceProfile("ecommerce-shoes@v1", "ecommerceshoes"),
  "fashion@v1": buildEcommerceProfile("fashion@v1", "fashionecommerce"),
  "furniture@v1": buildEcommerceProfile("furniture@v1", "furnitureecommerce"),
  "ecommerce-fashion@v1": buildEcommerceProfile("ecommerce-fashion@v1", "fashionecommerce"),
  "ecommerce-agrovet@v1": buildEcommerceProfile("ecommerce-agrovet@v1", "agrovetecommerce"),
  "ecommerce-automotive@v1": buildEcommerceProfile("ecommerce-automotive@v1", "automotiveecommerce", "automotive"),
  "ecommerce-accessories@v1": buildEcommerceProfile("ecommerce-accessories@v1", "automotiveecommerce", "automotive"),
  "ecommerce-baby@v1": buildEcommerceProfile("ecommerce-baby@v1", "babyecommerce"),
  "ecommerce-bike@v1": buildEcommerceProfile("ecommerce-bike@v1", "bikeecommerce"),
  "ecommerce-book@v1": buildEcommerceProfile("ecommerce-book@v1", "bookecommerce"),
  "ecommerce-cake@v1": buildEcommerceProfile("ecommerce-cake@v1", "cakeecommerce"),
  "ecommerce-earphones@v1": buildEcommerceProfile("ecommerce-earphones@v1", "earphonesecommerce"),
  "ecommerce-flowers@v1": buildEcommerceProfile("ecommerce-flowers@v1", "flowersecommerce"),
  "ecommerce-furniture@v1": buildEcommerceProfile("ecommerce-furniture@v1", "furnitureecommerce"),
  "ecommerce-gaming@v1": buildEcommerceProfile("ecommerce-gaming@v1", "gamingecommerce"),
  "ecommerce-glasses@v1": buildEcommerceProfile("ecommerce-glasses@v1", "glassesecommerce"),
  "ecommerce-groceries@v1": buildEcommerceProfile("ecommerce-groceries@v1", "groceriesecommerce"),
  "ecommerce-hardware@v1": buildEcommerceProfile("ecommerce-hardware@v1", "hardwareecommerce"),
  "ecommerce-honey@v1": buildEcommerceProfile("ecommerce-honey@v1", "honeyecommerce"),
  "ecommerce-meat@v1": buildEcommerceProfile("ecommerce-meat@v1", "meatecommerce"),
  "ecommerce-motorcycle@v1": buildEcommerceProfile("ecommerce-motorcycle@v1", "motorcycleecommerce"),
  "ecommerce-peanut@v1": buildEcommerceProfile("ecommerce-peanut@v1", "peanutecommerce"),
  "ecommerce-pets@v1": buildEcommerceProfile("ecommerce-pets@v1", "petsecommerce"),
  "ecommerce-watch@v1": buildEcommerceProfile("ecommerce-watch@v1", "watchecommerce"),

  // --- AUTOMOTIVE DEALERSHIP (2) ---
  "automotive@v1": {
    templateId: "automotive@v1",
    subfolder: "automotive",
    vertical: "automotive",
    supportedEntityTypes: ["VEHICLE", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE", "CATEGORY", "COLLECTION"],
    detailRoutes: {
      VEHICLE: {
        pageType: "VEHICLE_DETAIL",
        routePattern: "/automotive/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["VEHICLE", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/automotive/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/automotive/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["VEHICLE", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/automotive/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/automotive/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "VEHICLE", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/automotive/listings/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/automotive/listings",
      CATEGORY_LIST: "/automotive/products",
      ABOUT: "/automotive/about",
      CONTACT: "/automotive/contact",
    },
    fallbackDetailRoute: "/automotive/listings/[id]",
  },

  // --- PROPERTY & REAL ESTATE (2) ---
  "real-estate@v1": {
    templateId: "real-estate@v1",
    subfolder: "realestate",
    vertical: "property",
    supportedEntityTypes: ["PROPERTY", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE", "CATEGORY", "COLLECTION"],
    detailRoutes: {
      PROPERTY: {
        pageType: "PROPERTY_DETAIL",
        routePattern: "/realestate/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PROPERTY", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/realestate/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/realestate/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PROPERTY", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/realestate/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/realestate/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "PROPERTY", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/realestate/listings/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/realestate/products",
      CATEGORY_LIST: "/realestate/categories",
      ABOUT: "/realestate/about",
      CONTACT: "/realestate/contact",
    },
    fallbackDetailRoute: "/realestate/listings/[id]",
  },

  "property-management@v1": {
    templateId: "property-management@v1",
    subfolder: "propertymanagement",
    vertical: "property",
    supportedEntityTypes: ["PROPERTY", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE", "CATEGORY", "COLLECTION"],
    detailRoutes: {
      PROPERTY: {
        pageType: "PROPERTY_DETAIL",
        routePattern: "/propertymanagement/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PROPERTY", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/propertymanagement/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/propertymanagement/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PROPERTY", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/propertymanagement/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/propertymanagement/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "PROPERTY", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/propertymanagement/listings/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/propertymanagement/products",
      CATEGORY_LIST: "/propertymanagement/categories",
      ABOUT: "/propertymanagement/about",
      CONTACT: "/propertymanagement/contact",
    },
    fallbackDetailRoute: "/propertymanagement/listings/[id]",
  },

  // --- BOOKINGS & SERVICES (6) ---
  "bookings@v1": {
    templateId: "bookings@v1",
    subfolder: "bookings",
    vertical: "bookings",
    supportedEntityTypes: ["SERVICE", "BOOKING", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      SERVICE: {
        pageType: "SERVICE_DETAIL",
        routePattern: "/bookings/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "BOOKING", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/bookings/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      BOOKING: {
        pageType: "BOOKING_DETAIL",
        routePattern: "/bookings/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["BOOKING", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/bookings/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/bookings/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "BOOKING", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/bookings/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/bookings/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/bookings/services",
      CATEGORY_LIST: "/bookings/categories",
      ABOUT: "/bookings/about",
      CONTACT: "/bookings/contact",
    },
    fallbackDetailRoute: "/bookings/listings/[id]",
  },

  "services@v1": {
    templateId: "services@v1",
    subfolder: "service-provider",
    vertical: "services",
    supportedEntityTypes: ["SERVICE", "BOOKING", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      SERVICE: {
        pageType: "SERVICE_DETAIL",
        routePattern: "/service-provider/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "BOOKING", "MARKETPLACE_LISTING", "PRODUCT"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      BOOKING: {
        pageType: "BOOKING_DETAIL",
        routePattern: "/service-provider/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["BOOKING", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/service-provider/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "MARKETPLACE_LISTING", "PRODUCT"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/service-provider/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/service-provider/products",
      CATEGORY_LIST: "/service-provider/categories",
      ABOUT: "/service-provider/about",
      CONTACT: "/service-provider/contact",
    },
    fallbackDetailRoute: "/service-provider/products/[id]",
  },

  // --- PROFESSIONAL & PORTFOLIO ---
  "company-portfolio@v1": {
    templateId: "company-portfolio@v1",
    subfolder: "companyprofile",
    vertical: "professional",
    supportedEntityTypes: ["SERVICE", "BLOG", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE"],
    detailRoutes: {
      SERVICE: {
        pageType: "SERVICE_DETAIL",
        routePattern: "/companyprofile/services/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/companyprofile/services/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      BLOG: {
        pageType: "BLOG_DETAIL",
        routePattern: "/companyprofile/blog/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["BLOG"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "Blog",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/companyprofile/services",
      CATEGORY_LIST: "/companyprofile/services",
      ABOUT: "/companyprofile/about",
      CONTACT: "/companyprofile/contact",
    },
    fallbackDetailRoute: "/companyprofile/services/[id]",
  },

  "company-portfolio-light@v1": {
    templateId: "company-portfolio-light@v1",
    subfolder: "companyprofilelight",
    vertical: "professional",
    supportedEntityTypes: ["SERVICE", "BLOG", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE"],
    detailRoutes: {
      SERVICE: {
        pageType: "SERVICE_DETAIL",
        routePattern: "/companyprofilelight/services/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/companyprofilelight/services/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      BLOG: {
        pageType: "BLOG_DETAIL",
        routePattern: "/companyprofilelight/blog/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["BLOG"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "Blog",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/companyprofilelight/services",
      CATEGORY_LIST: "/companyprofilelight/services",
      ABOUT: "/companyprofilelight/about",
      CONTACT: "/companyprofilelight/contact",
    },
    fallbackDetailRoute: "/companyprofilelight/services/[id]",
  },

  "portfolio@v1": {
    templateId: "portfolio@v1",
    subfolder: "portfolio",
    vertical: "professional",
    supportedEntityTypes: ["PROJECT", "SERVICE", "PRODUCT", "MARKETPLACE_LISTING", "PACKAGE"],
    detailRoutes: {
      PROJECT: {
        pageType: "PROJECT_DETAIL",
        routePattern: "/portfolio/projects/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PROJECT"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      SERVICE: {
        pageType: "SERVICE_DETAIL",
        routePattern: "/portfolio/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/portfolio/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/portfolio/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MARKETPLACE_LISTING", "PRODUCT", "SERVICE"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/portfolio/products",
      CATEGORY_LIST: "/portfolio/projects",
      ABOUT: "/portfolio/about",
      CONTACT: "/portfolio/contact",
    },
    fallbackDetailRoute: "/portfolio/products/[id]",
  },

  // --- RESTAURANT & FOOD ---
  "restaurant@v1": {
    templateId: "restaurant@v1",
    subfolder: "restaurent",
    vertical: "restaurant",
    supportedEntityTypes: ["MENU_ITEM", "PRODUCT", "MARKETPLACE_LISTING", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      MENU_ITEM: {
        pageType: "MENU_ITEM_DETAIL",
        routePattern: "/restaurent/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MENU_ITEM", "PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/restaurent/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MENU_ITEM", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/restaurent/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MENU_ITEM", "PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/restaurent/products",
      CATEGORY_LIST: "/restaurent/categories",
      ABOUT: "/restaurent/about",
      CONTACT: "/restaurent/contact",
    },
    fallbackDetailRoute: "/restaurent/products/[id]",
  },

  // --- EVENTS & TICKETING ---
  "events@v1": {
    templateId: "events@v1",
    subfolder: "events",
    vertical: "events",
    supportedEntityTypes: ["EVENT", "PRODUCT", "MARKETPLACE_LISTING", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      EVENT: {
        pageType: "EVENT_DETAIL",
        routePattern: "/events/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["EVENT", "PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/events/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "EVENT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/events/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["EVENT", "PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/events/products",
      CATEGORY_LIST: "/events/categories",
      ABOUT: "/events/about",
      CONTACT: "/events/contact",
    },
    fallbackDetailRoute: "/events/products/[id]",
  },

  // --- EDUCATION & FITNESS ---
  "courses@v1": {
    templateId: "courses@v1",
    subfolder: "courses",
    vertical: "education",
    supportedEntityTypes: ["COURSE", "PRODUCT", "MARKETPLACE_LISTING", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      COURSE: {
        pageType: "COURSE_DETAIL",
        routePattern: "/courses/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["COURSE", "PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/courses/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "COURSE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/courses/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["COURSE", "PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/courses/products",
      CATEGORY_LIST: "/courses/products",
      ABOUT: "/courses/about",
      CONTACT: "/courses/contact",
    },
    fallbackDetailRoute: "/courses/products/[id]",
  },

  "fitness@v1": {
    templateId: "fitness@v1",
    subfolder: "fitness",
    vertical: "fitness",
    supportedEntityTypes: ["COURSE", "SERVICE", "BOOKING", "PRODUCT", "MARKETPLACE_LISTING", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      COURSE: {
        pageType: "PROGRAM_DETAIL",
        routePattern: "/fitness/programs/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["COURSE", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/fitness/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      SERVICE: {
        pageType: "LISTING_DETAIL",
        routePattern: "/fitness/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "BOOKING", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/fitness/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      BOOKING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/fitness/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["BOOKING", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/fitness/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MARKETPLACE_LISTING", "SERVICE", "PRODUCT"],
        enabled: true,
        fallbackRoutePattern: "/fitness/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/fitness/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/fitness/products",
      CATEGORY_LIST: "/fitness/categories",
      ABOUT: "/fitness/about",
      CONTACT: "/fitness/contact",
    },
    fallbackDetailRoute: "/fitness/products/[id]",
  },

  // --- TRAVEL & TOURISM ---
  "travel@v1": {
    templateId: "travel@v1",
    subfolder: "travel",
    vertical: "travel",
    supportedEntityTypes: ["DESTINATION", "SERVICE", "BOOKING", "PRODUCT", "MARKETPLACE_LISTING", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      DESTINATION: {
        pageType: "DESTINATION_DETAIL",
        routePattern: "/travel/destinations/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["DESTINATION"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "Destination",
      },
      SERVICE: {
        pageType: "LISTING_DETAIL",
        routePattern: "/travel/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "BOOKING", "MARKETPLACE_LISTING"],
        enabled: true,
        fallbackRoutePattern: "/travel/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      BOOKING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/travel/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["BOOKING", "SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/travel/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MARKETPLACE_LISTING", "SERVICE", "PRODUCT"],
        enabled: true,
        fallbackRoutePattern: "/travel/products/[id]",
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/travel/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/travel/products",
      CATEGORY_LIST: "/travel/categories",
      ABOUT: "/travel/about",
      CONTACT: "/travel/contact",
    },
    fallbackDetailRoute: "/travel/listings/[id]",
  },

  // --- BLOG & CONTENT ---
  "blog@v1": {
    templateId: "blog@v1",
    subfolder: "blog",
    vertical: "content",
    supportedEntityTypes: ["BLOG", "PODCAST", "MARKETPLACE_LISTING", "PRODUCT", "PACKAGE"],
    detailRoutes: {
      BLOG: {
        pageType: "BLOG_DETAIL",
        routePattern: "/blog/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["BLOG", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PODCAST: {
        pageType: "PODCAST_DETAIL",
        routePattern: "/blog/podcasts/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PODCAST"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/blog/listings/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MARKETPLACE_LISTING", "BLOG"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/blog/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/blog/products",
      CATEGORY_LIST: "/blog",
      ABOUT: "/blog/about",
      CONTACT: "/blog/contact",
    },
    fallbackDetailRoute: "/blog/listings/[id]",
  },

  // --- GHUBA MARKETPLACE ---
  "ghuba@v1": {
    templateId: "ghuba@v1",
    subfolder: "ghuba",
    vertical: "marketplace",
    supportedEntityTypes: ["MARKETPLACE_LISTING", "PRODUCT", "SERVICE", "PROPERTY", "VEHICLE", "PACKAGE", "CATEGORY"],
    detailRoutes: {
      MARKETPLACE_LISTING: {
        pageType: "LISTING_DETAIL",
        routePattern: "/ghuba/productlist/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MARKETPLACE_LISTING", "PRODUCT", "SERVICE", "PROPERTY", "VEHICLE"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/ghuba/productlist/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/ghuba/productlist",
      CATEGORY_LIST: "/ghuba/categories",
      ABOUT: "/ghuba/about",
      CONTACT: "/ghuba/contact",
    },
    fallbackDetailRoute: "/ghuba/productlist/[id]",
  },

  // --- DEFAULT / GENERIC ---
  "default-site@v1": {
    templateId: "default-site@v1",
    subfolder: "products",
    vertical: "general",
    supportedEntityTypes: ["MARKETPLACE_LISTING", "PRODUCT", "SERVICE", "PACKAGE", "CATEGORY", "COLLECTION"],
    detailRoutes: {
      MARKETPLACE_LISTING: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["MARKETPLACE_LISTING", "PRODUCT", "SERVICE"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PRODUCT: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PRODUCT", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      SERVICE: {
        pageType: "PRODUCT_DETAIL",
        routePattern: "/products/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["SERVICE", "MARKETPLACE_LISTING"],
        enabled: true,
        useTokenizedId: true,
        loaderModel: "marketplaceListings",
      },
      PACKAGE: {
        pageType: "PACKAGE_DETAIL",
        routePattern: "/packages/[id]",
        requiredParams: ["id"],
        acceptedEntityTypes: ["PACKAGE"],
        enabled: true,
        useTokenizedId: false,
        loaderModel: "StorePackage",
      },
    },
    listRoutes: {
      PRODUCT_LIST: "/products",
      CATEGORY_LIST: "/categories",
      ABOUT: "/about",
      CONTACT: "/contact",
    },
    fallbackDetailRoute: "/products/[id]",
  },
};

// Share identical route profiles for sibling templates that share the same disk routes
EXPLICIT_THEME_PROFILES["automotive-2@v1"] = {
  ...EXPLICIT_THEME_PROFILES["automotive@v1"],
  templateId: "automotive-2@v1",
};
EXPLICIT_THEME_PROFILES["barbershop@v1"] = {
  ...EXPLICIT_THEME_PROFILES["bookings@v1"],
  templateId: "barbershop@v1",
};
EXPLICIT_THEME_PROFILES["drycleaning@v1"] = {
  ...EXPLICIT_THEME_PROFILES["bookings@v1"],
  templateId: "drycleaning@v1",
};
EXPLICIT_THEME_PROFILES["salon-bookings@v1"] = {
  ...EXPLICIT_THEME_PROFILES["bookings@v1"],
  templateId: "salon-bookings@v1",
};
EXPLICIT_THEME_PROFILES["company-portfolio-premium@v1"] = {
  ...EXPLICIT_THEME_PROFILES["company-portfolio@v1"],
  templateId: "company-portfolio-premium@v1",
};
EXPLICIT_THEME_PROFILES["courses-2@v1"] = {
  ...EXPLICIT_THEME_PROFILES["courses@v1"],
  templateId: "courses-2@v1",
};
EXPLICIT_THEME_PROFILES["courses-3@v1"] = {
  ...EXPLICIT_THEME_PROFILES["courses@v1"],
  templateId: "courses-3@v1",
};
EXPLICIT_THEME_PROFILES["consultancy@v1"] = buildEcommerceProfile("consultancy@v1", "consultant", "services");
EXPLICIT_THEME_PROFILES["public-speaking@v1"] = buildEcommerceProfile("public-speaking@v1", "publicspeaking", "services");
EXPLICIT_THEME_PROFILES["finance@v1"] = buildEcommerceProfile("finance@v1", "finance", "services");
EXPLICIT_THEME_PROFILES["healthcare@v1"] = buildEcommerceProfile("healthcare@v1", "healthcare", "healthcare");
EXPLICIT_THEME_PROFILES["security@v1"] = buildEcommerceProfile("security@v1", "security", "security");
EXPLICIT_THEME_PROFILES["security-2@v1"] = buildEcommerceProfile("security-2@v1", "security2", "security");
EXPLICIT_THEME_PROFILES["saas@v1"] = buildEcommerceProfile("saas@v1", "saas", "saas");
EXPLICIT_THEME_PROFILES["media@v1"] = buildEcommerceProfile("media@v1", "media", "content");
EXPLICIT_THEME_PROFILES["nonprofit@v1"] = buildEcommerceProfile("nonprofit@v1", "nonprofit", "nonprofit");
EXPLICIT_THEME_PROFILES["directory@v1"] = buildEcommerceProfile("directory@v1", "directory", "directory");
EXPLICIT_THEME_PROFILES["directory-listings@v1"] = buildEcommerceProfile("directory-listings@v1", "directorylistings", "directory");
EXPLICIT_THEME_PROFILES["marketplace@v1"] = buildEcommerceProfile("marketplace@v1", "marketplace", "marketplace");
{
  // Lists open the services page. Baskets and categories have no place on a logistics website.
  const logistics = buildEcommerceProfile("delivery@v1", "logistics", "logistics");
  EXPLICIT_THEME_PROFILES["delivery@v1"] = { ...logistics, listRoutes: { ...logistics.listRoutes, PRODUCT_LIST: "/logistics/services", CATEGORY_LIST: "/logistics/services" } };
}

/**
 * Dynamically derives a fallback ThemeDestinationProfile from a TemplateDefinition's
 * defaultPages[].nativeSubpath if an explicit entry isn't listed above.
 */
function deriveProfileFromTemplate(template: TemplateDefinition): ThemeDestinationProfile {
  const firstSubpath =
    template.defaultPages.find((p) => p.nativeSubpath)?.nativeSubpath || "products";
  const subfolder = firstSubpath.split("/")[0] || "products";
  return buildEcommerceProfile(template.id, subfolder, template.category || "ecommerce");
}

/**
 * Returns the authoritative ThemeDestinationProfile for the given store/theme.
 */
export function getThemeDestinationProfile(
  category?: string | null,
  variant?: string | null,
  explicitTemplateId?: string | null
): ThemeDestinationProfile {
  const template = resolveCanonicalTemplate(category, variant, explicitTemplateId);
  return EXPLICIT_THEME_PROFILES[template.id] || deriveProfileFromTemplate(template);
}

/**
 * Returns all registered ThemeDestinationProfiles (for audits, diagnostics, and theme selectors).
 */
export function getAllThemeDestinationProfiles(): Record<string, ThemeDestinationProfile> {
  const result: Record<string, ThemeDestinationProfile> = {};
  for (const [id, tpl] of Object.entries(TEMPLATE_REGISTRY)) {
    result[id] = EXPLICIT_THEME_PROFILES[id] || deriveProfileFromTemplate(tpl);
  }
  return result;
}

/* =========================================================================
   4. URL SAFETY & DYNAMIC [id] ROUTE RESOLUTION
   ========================================================================= */

export function isSafeCustomUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("data:") || lower.startsWith("vbscript:")) {
    return false;
  }
  return (
    trimmed.startsWith("/") ||
    trimmed.startsWith("#") ||
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:")
  );
}

function buildEntityIdSegment(
  destination: ContentDestination,
  useTokenizedId: boolean
): string {
  const id = destination.entityId?.trim() || "";
  if (!id) return "";
  if (!useTokenizedId) {
    return destination.entitySlug?.trim() || id;
  }
  const titleSlug = slugifyTitle(destination.entityTitle || destination.entitySlug || "item");
  const token = encodeListingId(id);
  return `${titleSlug}--${token}`;
}

export interface ResolveDestinationOptions {
  destination?: ContentDestination | null;
  legacyCtaLink?: string | null;
  category?: string | null;
  variant?: string | null;
  explicitTemplateId?: string | null;
  tenantSlug?: string | null;
  storePages?: TemplatePageDefinition[];
  host?: string;
  isEditor?: boolean;
}

/**
 * Resolves a ContentDestination (or legacy ctaLink) into a verified, theme-aware,
 * tenant-scoped route & URL.
 */
export function resolveContentDestination(
  options: ResolveDestinationOptions
): ResolvedDestination {
  const {
    destination,
    legacyCtaLink,
    category,
    variant,
    explicitTemplateId,
    tenantSlug,
    storePages,
    host,
    isEditor = false,
  } = options;

  const profile = getThemeDestinationProfile(category, variant, explicitTemplateId);
  const warnings: string[] = [];

  const finalize = (
    relativePath: string,
    opts: { openInNewTab?: boolean; isFallback?: boolean; isLegacy?: boolean; matchedRoutePattern?: string } = {}
  ): ResolvedDestination => {
    const isExternal =
      /^https?:\/\//i.test(relativePath) ||
      /^mailto:/i.test(relativePath) ||
      /^tel:/i.test(relativePath) ||
      relativePath.startsWith("#");

    const url = isExternal
      ? relativePath
      : tenantSlug
        ? buildTenantUrl({
            slug: tenantSlug,
            path: relativePath,
            context: { host, isEditor },
          })
        : relativePath;

    return {
      relativePath,
      url,
      openInNewTab: Boolean(opts.openInNewTab),
      isFallback: Boolean(opts.isFallback),
      isLegacy: Boolean(opts.isLegacy),
      matchedRoutePattern: opts.matchedRoutePattern,
      warnings,
    };
  };

  // 1. Handle structured ContentDestination
  if (destination && destination.type) {
    // A. CUSTOM_URL
    if (destination.type === "CUSTOM_URL") {
      const rawUrl = destination.customUrl?.trim() || "";
      if (!isSafeCustomUrl(rawUrl)) {
        warnings.push("Custom URL is empty or unsafe; falling back to store catalog.");
        return finalize(profile.listRoutes.PRODUCT_LIST, { isFallback: true });
      }
      return finalize(rawUrl, { openInNewTab: destination.openInNewTab });
    }

    // B. STORE_PAGE
    if (destination.type === "STORE_PAGE") {
      const template = resolveCanonicalTemplate(category, variant, explicitTemplateId);
      const pages = storePages?.length ? storePages : template.defaultPages;
      const targetPage = pages.find(
        (p) =>
          (destination.pageId && p.id === destination.pageId) ||
          (destination.pageSlug && p.slug === destination.pageSlug) ||
          (destination.pageType && p.pageType === destination.pageType)
      );
      if (targetPage) {
        const sub = targetPage.isHomepage
          ? "/"
          : targetPage.nativeSubpath
            ? `/${targetPage.nativeSubpath.replace(/^\/+/, "")}`
            : `/${targetPage.slug.replace(/^\/+/, "")}`;
        return finalize(sub, { openInNewTab: destination.openInNewTab, matchedRoutePattern: sub });
      }
      const slugFallback = destination.pageSlug ? `/${destination.pageSlug.replace(/^\/+/, "")}` : profile.listRoutes.PRODUCT_LIST;
      warnings.push("Configured store page not found on active theme; using fallback path.");
      return finalize(slugFallback, { isFallback: true, openInNewTab: destination.openInNewTab });
    }

    // C. CATEGORY
    if (destination.type === "CATEGORY") {
      const catParam = destination.categorySlug || destination.categoryId || destination.entityId || "";
      const baseList = profile.listRoutes.PRODUCT_LIST;
      const pathWithCat = catParam
        ? `${baseList}?category=${encodeURIComponent(catParam)}`
        : profile.listRoutes.CATEGORY_LIST;
      return finalize(pathWithCat, { openInNewTab: destination.openInNewTab, matchedRoutePattern: baseList });
    }

    // D. COLLECTION
    if (destination.type === "COLLECTION") {
      const colParam = destination.collectionId || destination.entityId || "";
      const baseList = profile.listRoutes.PRODUCT_LIST;
      const pathWithCol = colParam
        ? `${baseList}?collection=${encodeURIComponent(colParam)}`
        : baseList;
      return finalize(pathWithCol, { openInNewTab: destination.openInNewTab, matchedRoutePattern: baseList });
    }

    // E. ENTITY DETAIL PAGES & MULTI-ITEM PROMOS (LISTING, PRODUCT, SERVICE, PROPERTY, VEHICLE, MENU_ITEM, EVENT, COURSE, BOOKING, PACKAGE, BLOG, PODCAST, PROJECT, DESTINATION)
    const entityType = destinationTypeToEntityType(destination.type, destination.entityType);

    if (Array.isArray(destination.entityIds) && destination.entityIds.length > 1) {
      const cleanIds = destination.entityIds.map((id) => id.trim()).filter(Boolean);
      if (cleanIds.length > 1) {
        const multiPath = `${profile.listRoutes.PRODUCT_LIST}?ids=${encodeURIComponent(cleanIds.join(","))}`;
        return finalize(multiPath, {
          openInNewTab: destination.openInNewTab,
          matchedRoutePattern: profile.listRoutes.PRODUCT_LIST,
        });
      }
    }

    const entityId = destination.entityId?.trim();

    if (!entityId) {
      warnings.push(`Missing entityId for ${entityType} destination; falling back to catalog list.`);
      return finalize(profile.listRoutes.PRODUCT_LIST, { isFallback: true });
    }

    const routeDecl =
      profile.detailRoutes[entityType] ||
      profile.detailRoutes.MARKETPLACE_LISTING ||
      profile.detailRoutes.PRODUCT;

    if (routeDecl && routeDecl.enabled) {
      const isExactEntitySupported = routeDecl.acceptedEntityTypes.includes(entityType);
      if (!isExactEntitySupported) {
        warnings.push(
          `Entity type "${entityType}" is not natively declared for theme "${profile.templateId}"; resolved via fallback route "${routeDecl.routePattern}".`
        );
      }
      const idSegment = buildEntityIdSegment(destination, routeDecl.useTokenizedId);
      const resolvedPath = routeDecl.routePattern.replace("[id]", idSegment);
      return finalize(resolvedPath, {
        openInNewTab: destination.openInNewTab,
        isFallback: !isExactEntitySupported,
        matchedRoutePattern: routeDecl.routePattern,
      });
    }

    // Ultimate theme fallback detail route
    const idSegment = buildEntityIdSegment(destination, true);
    const fallbackPath = profile.fallbackDetailRoute.replace("[id]", idSegment);
    warnings.push(`No explicit detail route for "${entityType}" in theme "${profile.templateId}"; used fallback "${profile.fallbackDetailRoute}".`);
    return finalize(fallbackPath, {
      openInNewTab: destination.openInNewTab,
      isFallback: true,
      matchedRoutePattern: profile.fallbackDetailRoute,
    });
  }

  // 2. Legacy ctaLink fallback (backward compatibility)
  if (legacyCtaLink && typeof legacyCtaLink === "string" && legacyCtaLink.trim()) {
    const trimmed = legacyCtaLink.trim();
    if (isSafeCustomUrl(trimmed)) {
      return finalize(trimmed, { isLegacy: true });
    }
  }

  // 3. Default unconfigured fallback -> active theme's catalog list
  return finalize(profile.listRoutes.PRODUCT_LIST, { isFallback: true, isLegacy: true });
}

/* =========================================================================
   5. THEME COMPATIBILITY & CLIENT-SIDE VALIDATION
   ========================================================================= */

/**
 * Checks whether an existing ContentDestination remains compatible when switching
 * from one theme to another, without deleting or mutating the destination object.
 */
export function checkThemeDestinationCompatibility(
  destination: ContentDestination | null | undefined,
  toTemplateIdOrCategory: string | null | undefined,
  toVariant?: string | null
): ThemeCompatibilityCheckResult {
  if (!destination) {
    return { compatible: true, status: "UNCONFIGURED", warnings: [] };
  }

  const targetProfile = getThemeDestinationProfile(
    toTemplateIdOrCategory,
    toVariant,
    toTemplateIdOrCategory?.includes("@") ? toTemplateIdOrCategory : undefined
  );

  if (destination.type === "CUSTOM_URL") {
    const validUrl = isSafeCustomUrl(destination.customUrl);
    return {
      compatible: validUrl,
      status: validUrl ? "VALID" : "INVALID_CUSTOM_URL",
      warnings: validUrl ? [] : ["Custom URL is empty or invalid."],
    };
  }

  if (destination.type === "STORE_PAGE" || destination.type === "CATEGORY" || destination.type === "COLLECTION") {
    return { compatible: true, status: "VALID", warnings: [] };
  }

  const entityType = destinationTypeToEntityType(destination.type, destination.entityType);
  if (!destination.entityId) {
    return {
      compatible: false,
      status: "MISSING_ENTITY_ID",
      warnings: ["No listing or item ID is attached to this destination."],
    };
  }

  const directRoute = targetProfile.detailRoutes[entityType];
  if (directRoute && directRoute.enabled) {
    return {
      compatible: true,
      status: "VALID",
      warnings: [],
      suggestedFallbackPath: directRoute.routePattern,
    };
  }

  // Check if fallback route exists on the target theme
  const fallbackDecl =
    targetProfile.detailRoutes.MARKETPLACE_LISTING || targetProfile.detailRoutes.PRODUCT;
  if (fallbackDecl && fallbackDecl.enabled) {
    return {
      compatible: false,
      status: "UNSUPPORTED_ENTITY_TYPE",
      warnings: [
        `Theme "${targetProfile.templateId}" does not have a dedicated "${entityType}" detail template; visitors will be routed via "${fallbackDecl.routePattern}" unless you select a compatible item.`,
      ],
      suggestedFallbackPath: fallbackDecl.routePattern,
    };
  }

  return {
    compatible: false,
    status: "MISSING_THEME_TEMPLATE",
    warnings: [`Theme "${targetProfile.templateId}" has no compatible detail page for "${entityType}".`],
    suggestedFallbackPath: targetProfile.listRoutes.PRODUCT_LIST,
  };
}

/**
 * Synchronous client-side validation for editor UI badges.
 */
export function validateDestinationClient(
  destination: ContentDestination | null | undefined,
  legacyCtaLink?: string | null,
  templateId?: string | null,
  category?: string | null,
  variant?: string | null
): {
  status: DestinationHealthStatus;
  valid: boolean;
  label: string;
  warnings: string[];
  resolvedPath: string;
} {
  if (!destination) {
    if (legacyCtaLink && legacyCtaLink.trim()) {
      const resolved = resolveContentDestination({ legacyCtaLink, category, variant, explicitTemplateId: templateId });
      return {
        status: "LEGACY_LINK_FALLBACK",
        valid: true,
        label: "Legacy URL Link",
        warnings: ["Using legacy URL string. Attach a structured destination for theme-aware routing."],
        resolvedPath: resolved.relativePath,
      };
    }
    const resolved = resolveContentDestination({ category, variant, explicitTemplateId: templateId });
    return {
      status: "UNCONFIGURED",
      valid: true,
      label: "Default Catalog Link",
      warnings: [],
      resolvedPath: resolved.relativePath,
    };
  }

  const compat = checkThemeDestinationCompatibility(
    destination,
    templateId || category,
    variant
  );
  const resolved = resolveContentDestination({
    destination,
    legacyCtaLink,
    category,
    variant,
    explicitTemplateId: templateId,
  });

  if (compat.status === "VALID") {
    return {
      status: "VALID",
      valid: true,
      label: "Destination Valid",
      warnings: [],
      resolvedPath: resolved.relativePath,
    };
  }

  return {
    status: compat.status,
    valid: compat.compatible,
    label:
      compat.status === "MISSING_ENTITY_ID"
        ? "Missing Selection"
        : compat.status === "INVALID_CUSTOM_URL"
          ? "Invalid URL"
          : compat.status === "UNSUPPORTED_ENTITY_TYPE"
            ? "Theme Fallback Active"
            : "Incompatible with Theme",
    warnings: compat.warnings,
    resolvedPath: resolved.relativePath,
  };
}
