import { notFound, redirect } from 'next/navigation';
import { buildTenantUrl } from '@/lib/tenant/tenant-router';
import { BOOKING_TEMPLATE_IDS, bookingInsteadOfShopPage, serviceBaseForTemplate } from '@/lib/services/serviceBase';
import { logisticsInsteadOfShopPage, LOGISTICS_TEMPLATE_ID } from '@/lib/logistics/sitePages';
import { headers } from 'next/headers';
import { resolveCanonicalHost } from '@/lib/seo/canonical-builder';
import { ReactNode, Suspense } from 'react';
import type { Metadata, ResolvingMetadata } from 'next';

import { StoreContextProvider } from '@/contexts/StoreContext';
import { EditableContentProvider } from '@/contexts/EditableContentContext';
import categoryHeaderFooterLayoutMap from '@/components/site/layouts/categoryHeaderFooterLayoutMap';
import { transformCompanyToStoreForm } from '@/utils/transformPrismaToStoreForm';
import LoadingSpinner from '@/components/site/LoadingSpinner';
import { SITE_CATEGORIES } from '@/utils/sitedata';
import { findCompanyCached } from '@/lib/company-fetcher';
import { getBookingSiteInfo } from '@/lib/services/bookingSite';
import WhatsAppBubble from '@/components/WhatsAppBubble';

import siteMetadata from '@/data/siteMetadata';
import AnalyticsProvider from '@/components/analytics/AnalyticsProvider';
import { SubscriptionGraceBanner, SubscriptionInactiveView } from './SubscriptionGraceBanner';
import { resolveCanonicalTemplate } from '@/lib/website-builder/template-registry';
import { isGhubaMarketplace } from '@/lib/ghuba-helpers';
import { SEOService } from '@/lib/seo';
import TenantStoreBottomNav from '@/components/search/TenantStoreBottomNav';
import StorePackagesDiscoveryPill from '@/components/site/shared/StorePackagesDiscoveryPill';
import { applyWebsiteConfigToStoreData } from '@/lib/website-builder/applyWebsiteConfigToStoreData';
import { getAuthSession } from '@/lib/auth';
import { enforcePageRouteAccess } from '@/lib/route-access/enforcement';

export const revalidate = 300;

type Props = {
  params: Promise<{ slug: string }>;
};

// --- HELPER FUNCTIONS ---

function normalize(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9&() ]/g, '')
    .replace(/\s+/g, ' ');
}

function extractSEO(company: any) {
  return company?.SEO ?? company?.sEO ?? {};
}

function getCleanSiteUrl() {
  return siteMetadata.siteUrl.replace(/\/$/, '');
}

// --- METADATA ---

export async function generateMetadata(
  { params }: Props,
  parent: ResolvingMetadata
): Promise<Metadata> {
  const { slug } = await params;
  const company = await findCompanyCached(slug, 'lean');

  // 🛑 1. If company strictly does NOT exist in DB, show 404 metadata
  if (!company) {
    return {
      title: 'Store Not Found',
      description: 'The requested store could not be found.',
    };
  }

  const subStatus = company.subscription?.status?.toLowerCase() || 'inactive';
  const isSubscriptionActive = company.subscription?.isActive || subStatus === 'active' || subStatus === 'past_due';

  // 🛑 2. If subscription is fully expired, return temporary offline metadata + noindex
  let requestHost: string | null = null;
  try {
    const h = await headers();
    requestHost = h.get("host");
  } catch { }

  if (!isSubscriptionActive) {
    const offlineHost = resolveCanonicalHost("TENANT_STORE", { slug: company.slug || slug, domain: company.domain }, requestHost);
    const offlineCanonical = `https://${offlineHost}`;
    return {
      title: `${company.name} | Temporarily Offline`,
      description: 'This store is currently undergoing brief maintenance. Please check back soon.',
      alternates: {
        canonical: offlineCanonical,
      },
      robots: {
        index: false,
        follow: false,
      },
      openGraph: {
        title: `${company.name} | Temporarily Offline`,
        description: 'This store is currently undergoing brief maintenance. Please check back soon.',
        url: offlineCanonical,
        siteName: company.name,
      },
    };
  }

  const seo = extractSEO(company);
  const isGhuba = isGhubaMarketplace(slug, company);

  const publishedConfig = (company as any)?.website?.publishedConfig as any;
  const overrides: Record<string, any> = publishedConfig?.componentOverrides || {};
  const headerLogo =
    overrides["Header.logoUrl"] ||
    overrides["header.logoUrl"] ||
    overrides["global.global.header.Header.main.logoUrl"];
  const storeLogo = String(headerLogo || company.logoUrl || "").trim();

  const seoResult = SEOService.generate({
    siteType: isGhuba ? "GHUBA" : "TENANT_STORE",
    pageType: "HOME",
    tenant: {
      id: company.id,
      slug: company.slug || slug,
      domain: company.domain,
      name: company.name,
      description: seo.description || company.description,
      tagline: company.tagline,
      logoUrl: storeLogo || company.logoUrl,
      bannerUrl: company.bannerUrl,
      address: company.address,
      city: company.city,
      country: company.country,
      currency: company.currency,
      contactPhone: company.contactPhone,
      contactEmail: company.contactEmail,
    },
    currentPath: "/",
    customSEO: {
      title: seo.title,
      description: seo.description,
      keywords: Array.isArray(seo.keywords) ? seo.keywords : undefined,
      canonicalUrl: seo.canonicalUrl,
    },
  });

  if (storeLogo) {
    seoResult.metadata.icons = {
      icon: [
        { url: storeLogo },
      ],
      shortcut: [storeLogo],
      apple: [
        { url: storeLogo },
      ],
    };
  }

  return seoResult.metadata;
}

// --- LAYOUT ---

interface StoreLayoutProps {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}

export default async function StoreLayout({ params, children }: StoreLayoutProps) {
  const { slug } = await params;
  const raw = await findCompanyCached(slug, 'lean');

  // 🛑 1. ONLY trigger true 404 if the company record does not exist in the database
  if (!raw) {
    notFound();
  }

  // Server-side Route & Feature Access enforcement (covers custom domains, subdomains, and /site/[slug]/*)
  let currentPathname = `/site/${slug}`;
  let requestedHost: string | null = null;
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
    requestedHost = h.get("x-requested-host") || h.get("host");
  } catch { }
  const session = await getAuthSession().catch(() => null);
  const sessionUser = session?.user as any;

  await enforcePageRouteAccess({
    pathname: currentPathname,
    host: requestedHost,
    user: sessionUser?.id
      ? {
        id: sessionUser.id,
        email: sessionUser.email,
        role: sessionUser.role,
        companyId: sessionUser.companyId,
        emailVerified: sessionUser.emailVerified,
        isActive: sessionUser.isActive,
      }
      : null,
    authoritativeCompanyId: raw.id,
    authoritativeCompanySlug: raw.slug || slug,
    companyOwnerId: raw.userId,
  });

  const subStatus = raw.subscription?.status?.toLowerCase() || 'inactive';
  const renewalDate = raw.subscription?.renewalDate || null;
  const isActiveFlag = raw.subscription?.isActive ?? false;

  // Categorize subscription state
  const isFullyActive = isActiveFlag && subStatus === 'active';

  // 7-day grace period after payment becomes past due
  const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;
  const gracePeriodEnd = renewalDate
    ? new Date(new Date(renewalDate).getTime() + GRACE_PERIOD_MS)
    : null;
  const isWithinGrace = gracePeriodEnd ? gracePeriodEnd.getTime() > Date.now() : false;
  const graceDaysLeft = gracePeriodEnd
    ? Math.max(1, Math.ceil((gracePeriodEnd.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    : 3;

  const isPastDueGracePeriod = subStatus === 'past_due' && isWithinGrace;
  const isSubscriptionValid = isFullyActive || isPastDueGracePeriod;

  // 🛑 2. Soft Stop: If subscription is EXPIRED or INACTIVE, render a polite maintenance view
  if (!isSubscriptionValid) {
    return (
      <SubscriptionInactiveView
        storeName={raw.name}
        logoUrl={raw.logoUrl || raw.bannerUrl}
        contactEmail={raw.contactEmail}
        contactPhone={raw.contactPhone}
      />
    );
  }

  let storeFormData = transformCompanyToStoreForm(raw);

  // Blend published website component overrides if available
  const publishedConfig = raw?.website?.publishedConfig as any;
  if (publishedConfig) {
    storeFormData = applyWebsiteConfigToStoreData(storeFormData, publishedConfig, 'home');
  }
  const overrides: Record<string, any> = (storeFormData as any).componentOverrides || publishedConfig?.componentOverrides || {};

  const headerBrand =
    overrides["Header.brandName"] ||
    overrides["Header.storeName"] ||
    overrides["header.brandName"] ||
    overrides["header.storeName"] ||
    overrides["header.title"] ||
    overrides["global.global.header.Header.main.storeName"];
  if (headerBrand) storeFormData.name = String(headerBrand);

  const headerLogo = overrides["Header.logoUrl"] || overrides["header.logoUrl"] || overrides["global.global.header.Header.main.logoUrl"];
  if (headerLogo) storeFormData.logoUrl = String(headerLogo);

  const footerBio = overrides["Footer.bio"] || overrides["footer.bio"] || overrides["footer.description"] || overrides["global.global.footer.Footer.main.description"];
  if (footerBio) storeFormData.description = String(footerBio);

  const footerPhone = overrides["Footer.contactPhone"] || overrides["footer.contactPhone"] || overrides["footer.phone"];
  if (footerPhone) (storeFormData as any).contactPhone = String(footerPhone);

  const footerEmail = overrides["Footer.contactEmail"] || overrides["footer.contactEmail"] || overrides["footer.email"];
  if (footerEmail) (storeFormData as any).contactEmail = String(footerEmail);

  const footerAddr = overrides["Footer.address"] || overrides["footer.address"];
  if (footerAddr) (storeFormData as any).address = String(footerAddr);

  const announcement = overrides["Header.announcementText"] || overrides["header.announcementText"];
  if (announcement) (storeFormData as any).tagline = String(announcement);

  (storeFormData as any).componentOverrides = overrides;

  const category = normalize(storeFormData.category || 'other');
  const variant = normalize(storeFormData.variant || '');
  const isGhuba = isGhubaMarketplace(slug, raw);

  // Ghuba renders its categories/catalog from ghubaData; avoid serializing 400+ nested
  // subcategories into StoreContextProvider initialData on every ghuba.shop page load.
  if (isGhuba && Array.isArray(storeFormData.StoreCategory)) {
    storeFormData.StoreCategory = storeFormData.StoreCategory.slice(0, 16).map((sc: any) => ({
      ...sc,
      subcategories: [],
    }));
  }

  // Resolve canonical template identity deterministically
  const canonicalTemplate = isGhuba
    ? resolveCanonicalTemplate("portal", "ghuba", "ghuba@v1")
    : resolveCanonicalTemplate(
      raw.category,
      raw.variant,
      raw.website?.templateKey
    );

  const LayoutComponent = isGhuba
    ? (categoryHeaderFooterLayoutMap["GhubaLayout"] ?? categoryHeaderFooterLayoutMap["default"])
    : (
      categoryHeaderFooterLayoutMap[canonicalTemplate.shellLayout]
      ?? categoryHeaderFooterLayoutMap[canonicalTemplate.variant]
      ?? categoryHeaderFooterLayoutMap[canonicalTemplate.category]
      ?? categoryHeaderFooterLayoutMap[variant]
      ?? categoryHeaderFooterLayoutMap[category]
      ?? categoryHeaderFooterLayoutMap["default"]
    );

  if (serviceBaseForTemplate(canonicalTemplate.id) === "/bookings") {
    const page = bookingInsteadOfShopPage(currentPathname, raw.slug || slug);
    if (page) redirect(buildTenantUrl({ slug: raw.slug || slug, path: page, context: { host: requestedHost || undefined } }));
  }

  if (canonicalTemplate.id === LOGISTICS_TEMPLATE_ID) {
    const page = logisticsInsteadOfShopPage(currentPathname, raw.slug || slug);
    if (page) redirect(buildTenantUrl({ slug: raw.slug || slug, path: page, context: { host: requestedHost || undefined } }));
  }

  // Booking pages use it to stay in the theme's own folder and style.
  (storeFormData as any).templateId = canonicalTemplate.id;
  // Hours, people and terms come with the page, so sections do not jump about when they arrive later.
  if (BOOKING_TEMPLATE_IDS.includes(canonicalTemplate.id)) {
    (storeFormData as any).bookingInfo = await getBookingSiteInfo(raw.id).catch(() => null);
  }

  const isCoursesLogin = /(?:^|\/)courses\/login(?:\/|$)/i.test(currentPathname || "");

  const isCompanyPortfolio =
    canonicalTemplate.shellLayout === "CompanyPortfolioLayout" ||
    canonicalTemplate.shellLayout === "CompanyPortfolioPremiumLayout" ||
    canonicalTemplate.bodyComponent === "CompanyPortfolioSite" ||
    canonicalTemplate.bodyComponent === "CompanyPortfolioPremiumSite" ||
    raw.website?.templateKey === "company-portfolio@v1" ||
    raw.website?.templateKey === "company-portfolio-premium@v1" ||
    (raw.category?.toLowerCase() === "corporate" && raw.variant?.toLowerCase() === "dark") ||
    raw.category?.toLowerCase() === "companyportfolio" ||
    raw.variant?.toLowerCase() === "companyportfolio" ||
    raw.category?.toLowerCase() === "companyprofile" ||
    raw.variant?.toLowerCase() === "companyprofile" ||
    storeFormData.category?.toLowerCase() === "companyportfolio" ||
    storeFormData.variant?.toLowerCase() === "companyportfolio" ||
    storeFormData.category?.toLowerCase() === "companyprofile" ||
    storeFormData.variant?.toLowerCase() === "companyprofile";

  const userId = '';

  const seo = extractSEO(raw);
  const layoutSeo = SEOService.generate({
    siteType: isGhuba ? "GHUBA" : "TENANT_STORE",
    pageType: "HOME",
    tenant: {
      id: raw.id,
      slug: raw.slug || slug,
      domain: raw.domain,
      name: raw.name,
      description: seo.description || raw.description,
      tagline: raw.tagline,
      logoUrl: raw.logoUrl,
      bannerUrl: raw.bannerUrl,
      address: raw.address,
      city: raw.city,
      country: raw.country,
      currency: raw.currency,
      contactPhone: raw.contactPhone,
      contactEmail: raw.contactEmail,
    },
    currentPath: "/",
  });

  return (
    <EditableContentProvider
      componentOverrides={overrides}
      tenantSlug={slug}
      isEditorMode={false}
      isPreviewMode={false}
    >
      <StoreContextProvider initialStore={storeFormData} userRole="ADMIN" userId={userId}>
        <div className={`w-full mx-auto min-h-screen ${!isGhuba ? "overflow-x-clip" : ""} ${isCompanyPortfolio
            ? "bg-zinc-950 text-zinc-100"
            : isGhuba
              ? "bg-white dark:bg-[#080808] text-zinc-900 dark:text-zinc-100"
              : "bg-slate-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100"
          }`}>

          {/* ⚠️ Render Grace Period Banner if payment is past due but store remains accessible */}
          {isPastDueGracePeriod && (
            <SubscriptionGraceBanner storeName={raw.name} daysLeft={graceDaysLeft} />
          )}

          {isCoursesLogin ? (
            <>
              {storeFormData.logoUrl && (
                <>
                  <link rel="icon" href={storeFormData.logoUrl} key="tenant-store-favicon" />
                  <link rel="shortcut icon" href={storeFormData.logoUrl} key="tenant-store-shortcut" />
                  <link rel="apple-touch-icon" href={storeFormData.logoUrl} key="tenant-store-apple" />
                </>
              )}
              <Suspense fallback={null}>
                {children}
              </Suspense>
              <AnalyticsProvider config={raw.AnalyticsConfig} />
            </>
          ) : (
            <>
              <LayoutComponent params={{ storeFormData }}>
                {storeFormData.logoUrl && (
                  <>
                    <link rel="icon" href={storeFormData.logoUrl} key="tenant-store-favicon" />
                    <link rel="shortcut icon" href={storeFormData.logoUrl} key="tenant-store-shortcut" />
                    <link rel="apple-touch-icon" href={storeFormData.logoUrl} key="tenant-store-apple" />
                  </>
                )}
                <script
                  type="application/ld+json"
                  dangerouslySetInnerHTML={{ __html: JSON.stringify(layoutSeo.jsonLd) }}
                />
                <Suspense fallback={null}>
                  {children}
                </Suspense>
                <WhatsAppBubble productName={''} />
                {!isGhuba && <StorePackagesDiscoveryPill slug={raw.slug || slug} />}
                <AnalyticsProvider config={raw.AnalyticsConfig} />
              </LayoutComponent>

              {/* 📱 Mobile Discovery & Search Bar for all Tenant Storefronts (suppressed on Ghuba and Company Portfolio sites) */}
              {!isGhuba && !isCompanyPortfolio && <TenantStoreBottomNav />}
            </>
          )}
        </div>
      </StoreContextProvider>
    </EditableContentProvider>
  );
}
