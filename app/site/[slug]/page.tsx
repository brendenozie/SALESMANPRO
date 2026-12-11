import { loadStore } from '@/lib/loadStore';
import { getEnabledPaymentMethods } from '@/utils/payment-utils';
import { BodyComponentMap } from '@/components/site/BodyComponentMap';
import { StoreDataSync } from '@/contexts/StoreContext';
import { isGhubaMarketplace } from '@/lib/ghuba-helpers';
import DiagnosticHudLoader from '@/components/website-builder/DiagnosticHudLoader';
import { applyWebsiteConfigToStoreData } from '@/lib/website-builder/applyWebsiteConfigToStoreData';
import { resolveCanonicalTemplate } from '@/lib/website-builder/template-registry';
import { getHeroImageRoleDescriptors } from '@/lib/website-builder/hero-visual-config';
import { getSecondaryImageRenderMode } from '@/lib/website-builder/theme-hero-capability-data';
import ThemeHeroImageRoleAdapter from '@/components/website-builder/ThemeHeroImageRoleAdapter';
import { redirect } from 'next/navigation';

export const revalidate = 300;

interface StorePageProps {
  params: Promise<{
    slug: string;
  }>;
  searchParams?: Promise<{
    from?: string;
    [key: string]: string | string[] | undefined;
  }>;
}

export default async function StorePage({ params, searchParams }: StorePageProps) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  if (resolvedSearchParams.from === 'ghuba') {
    redirect(`/ghuba/store/${slug}`);
  }

  // Extract pre-resolved store data & canonical template memoized in loadStore
  const loaded = await loadStore(slug);
  const { componentName, raw, ghubaData, canonicalTemplate } = loaded;
  let pageData = loaded.pageData;

  const isGhuba = isGhubaMarketplace(slug, raw) || componentName === 'GhubaSite';

  const resolvedComponentName = isGhuba
    ? 'GhubaSite'
    : (canonicalTemplate?.bodyComponent || componentName || 'DefaultSite');
  const BodyComponent =
    BodyComponentMap[resolvedComponentName] || BodyComponentMap['DefaultSite'];
  (pageData as any).templateId = canonicalTemplate?.id;
  const enabledPaymentMethods = getEnabledPaymentMethods(raw?.PaymentSettings);

  // Blend published config overrides into pageData if present (without destroying template structure)
  const publishedConfig = raw?.website?.publishedConfig as any;
  const normalizedPublishedTemplateId = publishedConfig?.templateKey
    ? resolveCanonicalTemplate(undefined, undefined, publishedConfig.templateKey)?.id
    : undefined;
  const configTemplateMismatch = Boolean(
    !isGhuba &&
    publishedConfig?.templateKey &&
    canonicalTemplate?.id &&
    normalizedPublishedTemplateId !== canonicalTemplate.id
  );
  if (publishedConfig && !configTemplateMismatch) {
    pageData = applyWebsiteConfigToStoreData(pageData, publishedConfig, 'home');

    const heroSection = publishedConfig.pages?.[0]?.sections?.find((s: any) => s.type === "hero");
    if (heroSection?.content) {
      pageData.heroConfig = heroSection.content;
    }

    // Guard: For Ghuba, ensure activeSections contains authentic Ghuba marketplace sections.
    // If activeSections only contains generic store sections (e.g. sec-hero, sec-features),
    // re-seed pageData.sections from canonicalTemplate.authenticSections
    const activeSections = pageData.sections || [];
    if (isGhuba) {
      const hasGhubaSections = activeSections.some((s: any) => {
        const id = (s.id || '').toLowerCase();
        const comp = (s.component || '').toLowerCase();
        return (
          id.includes('ghuba') ||
          id.includes('bannerslider') ||
          id.includes('flashdeals') ||
          id.includes('topcate') ||
          id.includes('newarrivals') ||
          comp === 'bannerslider' ||
          comp === 'flashdeals' ||
          comp === 'topcate' ||
          comp === 'newarrivals' ||
          comp === 'discount' ||
          comp === 'shop' ||
          comp === 'annocument' ||
          comp === 'wrapper'
        );
      });

      if (!hasGhubaSections && canonicalTemplate?.authenticSections?.length) {
        pageData.sections = canonicalTemplate.authenticSections.map((sec) => ({
          id: sec.id,
          type: sec.type,
          component: sec.component,
          title: sec.label,
          visible: true,
          order: sec.defaultOrder,
          content: sec.defaultContent ? JSON.parse(JSON.stringify(sec.defaultContent)) : {},
        }));
      } else if (hasGhubaSections && canonicalTemplate?.authenticSections?.length) {
        // Prune deprecated duplicate TopCate if still present in stored sections
        pageData.sections = (pageData.sections || []).filter((s: any) => {
          const id = (s.id || '').toLowerCase();
          const comp = (s.component || '').toLowerCase();
          return id !== 'ghuba-topcate' && comp !== 'topcate';
        });

        // Ensure newly added authentic sections (reels, stores, recently-viewed) are dynamically injected
        const existingIds = new Set(pageData.sections.map((s: any) => (s.id || '').toLowerCase()));
        canonicalTemplate.authenticSections.forEach((sec) => {
          const secId = (sec.id || '').toLowerCase();
          if (!existingIds.has(secId) && secId !== 'ghuba-topcate') {
            pageData.sections.push({
              id: sec.id,
              type: sec.type,
              component: sec.component,
              title: sec.label,
              visible: true,
              order: sec.defaultOrder,
              content: sec.defaultContent ? JSON.parse(JSON.stringify(sec.defaultContent)) : {},
            });
          }
        });
      }
    }
  } else {
    // When no publishedConfig exists yet, seed authentic sections from canonicalTemplate
    if (!pageData.sections && canonicalTemplate?.authenticSections?.length) {
      pageData.sections = canonicalTemplate.authenticSections.map((sec) => ({
        id: sec.id,
        type: sec.type,
        component: sec.component,
        title: sec.label,
        visible: true,
        order: sec.defaultOrder,
        content: sec.defaultContent ? JSON.parse(JSON.stringify(sec.defaultContent)) : {},
      }));
    }
  }

  const heroImageRoleDescriptors = getHeroImageRoleDescriptors(
    Array.isArray(pageData.heroSlides) ? pageData.heroSlides : []
  );
  const storefront = (
    <BodyComponent
      pageData={pageData}
      companyId={raw.id}
      paymentMethods={enabledPaymentMethods}
      ghubaData={ghubaData}
    />
  );

  return (
    <main className="text-gray-900 dark:text-gray-100 min-h-screen w-full mx-auto">
      <StoreDataSync data={pageData} />
      {heroImageRoleDescriptors.length > 0 ? (
        <ThemeHeroImageRoleAdapter
          descriptors={heroImageRoleDescriptors}
          templateId={canonicalTemplate?.id}
          supportingMode={getSecondaryImageRenderMode(canonicalTemplate?.id)}
        >
          {storefront}
        </ThemeHeroImageRoleAdapter>
      ) : (
        storefront
      )}
      {process.env.NODE_ENV !== 'production' && (
        <DiagnosticHudLoader
          slug={slug}
          template={canonicalTemplate}
          pageSlug="home"
          hasPublishedConfig={!!publishedConfig}
          sectionsCount={canonicalTemplate.authenticSections.length}
          category={raw?.category}
          variant={raw?.variant}
        />
      )}
    </main>
  );
}

