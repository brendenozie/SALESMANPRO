import { StoreForm, HeroSlide } from '@/types/typings';
import { CompiledWebsiteConfig, ContentDestination } from '@/types/website-builder';
import {
  findOverrideValue,
  findHeroSlideOverride,
  getMaxOverrideSlideIndex,
  isGenericPlaceholderHeadline,
  isGenericPlaceholderSubline,
} from './override-resolvers';
import { resolveContentDestination } from './destination-registry';

function getFirstListingImage(listing: any): string | undefined {
  const firstImage = Array.isArray(listing?.images) ? listing.images[0] : undefined;
  if (typeof firstImage === 'string') return firstImage;
  if (firstImage && typeof firstImage === 'object') {
    const url = firstImage.url || firstImage.imageUrl || firstImage.src || firstImage.path;
    return typeof url === 'string' ? url : undefined;
  }
  return undefined;
}

function getAttachedListing(slide: any, data: StoreForm): any | undefined {
  const destination = Object.prototype.hasOwnProperty.call(slide || {}, "destination")
    ? slide.destination
    : slide?.stats?.__destination;
  const listingId = destination?.entityId;
  if (!listingId) return undefined;

  const listingMap = (data as any).heroListingMap;
  if (listingMap && Object.prototype.hasOwnProperty.call(listingMap, listingId)) {
    return listingMap[listingId] || undefined;
  }

  return (data as any).marketplaceListings?.find((listing: any) => listing.id === listingId);
}

function wasAttachedListingResolved(slide: any, data: StoreForm): boolean {
  const destination = Object.prototype.hasOwnProperty.call(slide || {}, "destination")
    ? slide.destination
    : slide?.stats?.__destination;
  const listingId = destination?.entityId;
  const listingMap = (data as any).heroListingMap;
  return Boolean(
    listingId &&
      listingMap &&
      Object.prototype.hasOwnProperty.call(listingMap, listingId)
  );
}

function getHeroSlideStats(slide: any, dbSlide: any, destination: ContentDestination | null): any {
  const source =
    slide?.stats && typeof slide.stats === "object"
      ? slide.stats
      : dbSlide?.stats && typeof dbSlide.stats === "object"
        ? dbSlide.stats
        : {};
  const stats = { ...source };
  if (destination) {
    stats.__destination = destination;
  } else if (Object.prototype.hasOwnProperty.call(slide || {}, "destination")) {
    delete stats.__destination;
  }
  return Object.keys(stats).length ? stats : null;
}

/**
 * Bridges website builder configuration and section edits into StoreForm.
 * This guarantees that all 56 themes—whether they read from StoreContext,
 * direct pageData props, or section-specific props—seamlessly reflect live
 * user edits, Mascot AI updates, and published store configurations.
 */
export function applyWebsiteConfigToStoreData(
  baseStoreData: StoreForm,
  config?: CompiledWebsiteConfig | any | null,
  pageSlug: string = 'home'
): StoreForm {
  if (!config) return baseStoreData;

  // Deep clone base structure to prevent mutating original references
  const data: StoreForm = {
    ...baseStoreData,
    themeSettings: { ...(baseStoreData.themeSettings || {}) },
    heroSlides: baseStoreData.heroSlides
      ? baseStoreData.heroSlides.map((s) => ({ ...s }))
      : [],
    CoreValues: baseStoreData.CoreValues
      ? baseStoreData.CoreValues.map((v) => ({ ...v }))
      : [],
    testimonials: baseStoreData.testimonials
      ? baseStoreData.testimonials.map((t) => ({ ...t }))
      : [],
    faqs: baseStoreData.faqs
      ? baseStoreData.faqs.map((f) => ({ ...f }))
      : [],
    promotions: baseStoreData.promotions
      ? baseStoreData.promotions.map((p) => ({ ...p }))
      : [],
  };

  // 1. Theme & styling overrides
  if (config.theme) {
    data.themeSettings = {
      ...(data.themeSettings || {}),
      primaryColor: config.theme.primaryColor || data.themeSettings?.primaryColor,
      secondaryColor: config.theme.secondaryColor || data.themeSettings?.secondaryColor,
      fontFamily: config.theme.headingFont || data.themeSettings?.fontFamily,
    };
  }

  // 2. Component overrides (Header, Footer, Brand, Hero) — unified canonical & legacy resolution
  const ov = config.componentOverrides || {};
  const headerBrand = findOverrideValue(
    ov,
    [
      'Header.brandName',
      'Header.storeName',
      'header.brandName',
      'header.storeName',
      'header.title',
      'global.global.header.Header.main.storeName',
      'global.global.header.Header.main.brandName',
    ],
    [/\.header\.[^.]+\.[^.]+\.(?:storeName|brandName)$/i]
  );
  if (headerBrand) data.name = headerBrand;

  const headerLogo = findOverrideValue(
    ov,
    [
      'Header.logoUrl',
      'header.logoUrl',
      'global.global.header.Header.main.logoUrl',
    ],
    [/\.header\.[^.]+\.[^.]+\.logoUrl$/i, /(?:^|\.)logoUrl$/i]
  );
  if (headerLogo) data.logoUrl = headerLogo;

  const footerBio = findOverrideValue(
    ov,
    [
      'Footer.bio',
      'footer.bio',
      'footer.description',
      'Footer.description',
      'global.global.footer.Footer.main.description',
      'global.global.footer.Footer.main.bio',
    ],
    [/\.footer\.[^.]+\.[^.]+\.(?:bio|description)$/i]
  );
  if (footerBio) data.description = footerBio;

  const footerPhone = findOverrideValue(
    ov,
    [
      'Footer.contactPhone',
      'footer.contactPhone',
      'footer.phone',
      'Footer.phone',
      'global.global.footer.Footer.main.contactPhone',
      'global.global.footer.Footer.main.phone',
    ],
    [/\.footer\.[^.]+\.[^.]+\.(?:contactPhone|phone)$/i]
  );
  if (footerPhone) (data as any).contactPhone = footerPhone;

  const footerEmail = findOverrideValue(
    ov,
    [
      'Footer.contactEmail',
      'footer.contactEmail',
      'footer.email',
      'Footer.email',
      'global.global.footer.Footer.main.contactEmail',
      'global.global.footer.Footer.main.email',
    ],
    [/\.footer\.[^.]+\.[^.]+\.(?:contactEmail|email)$/i]
  );
  if (footerEmail) (data as any).contactEmail = footerEmail;

  const footerAddr = findOverrideValue(
    ov,
    [
      'Footer.address',
      'footer.address',
      'global.global.footer.Footer.main.address',
    ],
    [/\.footer\.[^.]+\.[^.]+\.address$/i]
  );
  if (footerAddr) (data as any).address = footerAddr;

  const announcement = findOverrideValue(
    ov,
    [
      'Header.announcementText',
      'header.announcementText',
      'global.global.header.Header.main.announcementText',
    ],
    [/\.announcementText$/i]
  );
  if (announcement) (data as any).tagline = announcement;

  // Ensure at least one hero slide exists IF neither data nor baseStoreData has slides
  const hasBaseHeroSlides = Array.isArray(baseStoreData.heroSlides) && baseStoreData.heroSlides.length > 0;
  if (!data.heroSlides || data.heroSlides.length === 0) {
    if (hasBaseHeroSlides) {
      data.heroSlides = baseStoreData.heroSlides.map((s) => ({ ...s }));
    } else {
      data.heroSlides = [
        {
          id: 'slide-1',
          imageUrl: data.bannerUrl || '',
          headline: data.name ? `Welcome to ${data.name}` : 'Experience Excellence',
          subline: data.description || 'Discover premium products and exceptional service.',
          type: null,
          companyId: (data as any).companyId || '',
          productImageUrl: null,
          ctaText: 'Explore Now',
          ctaLink: '/products',
          videoLink: null,
          badgeText: 'Featured',
          price: null,
          endsAt: null,
          order: 0,
          iconKey: null,
          backgroundColor: null,
          textColor: null,
          stats: null,
          destination: null,
        } as any,
      ];
    }
  }

  // Expand heroSlides array if overrides reference a higher slide index
  const maxOverrideSlideIdx = getMaxOverrideSlideIndex(ov);
  while (data.heroSlides.length <= maxOverrideSlideIdx) {
    const nextIdx = data.heroSlides.length;
    data.heroSlides.push({
      id: `slide-${nextIdx + 1}`,
      imageUrl: data.bannerUrl || '',
      headline: '',
      subline: '',
      type: 'image',
      companyId: (data as any).companyId || '',
      productImageUrl: null,
      ctaText: 'Explore',
      ctaLink: '/products',
      videoLink: null,
      badgeText: '',
      price: null,
      endsAt: null,
      order: nextIdx,
      iconKey: null,
      backgroundColor: null,
      textColor: null,
      stats: null,
      destination: null,
    } as any);
  }

  // Apply hero overrides from componentOverrides across all slides using unified pattern resolver
  for (let idx = 0; idx < data.heroSlides.length; idx++) {
    const s = data.heroSlides[idx];
    const headline = findHeroSlideOverride(ov, idx, ['headline', 'title']);
    if (headline) s.headline = headline;

    const subline = findHeroSlideOverride(ov, idx, ['subline', 'eyebrow', 'description', 'subtitle']);
    if (subline) s.subline = subline;

    const badgeText = findHeroSlideOverride(ov, idx, ['badgeText', 'badge']);
    if (badgeText) s.badgeText = badgeText;

    const price = findHeroSlideOverride(ov, idx, ['price']);
    if (price) s.price = price;

    const productImageUrl = findHeroSlideOverride(ov, idx, ['productImageUrl']);
    if (productImageUrl) s.productImageUrl = productImageUrl;

    const ctaText = findHeroSlideOverride(ov, idx, ['ctaText', 'primaryButtonText', 'buttonText']);
    if (ctaText) s.ctaText = ctaText;

    const ctaLink = findHeroSlideOverride(ov, idx, ['ctaLink', 'primaryButtonUrl', 'buttonUrl']);
    if (ctaLink) s.ctaLink = ctaLink;

    const imageUrl = findHeroSlideOverride(ov, idx, ['imageUrl', 'image', 'bgImage']);
    if (imageUrl) s.imageUrl = imageUrl;
  }

  // 3. Find active page sections
  const activePage = (config.pages || []).find(
    (p: any) => (p.isHomepage && (pageSlug === 'home' || pageSlug === '' || !pageSlug)) || p.slug === pageSlug
  );
  const sections = activePage?.sections || (config as any).sections || [];
  (data as any).sections = sections;
  (data as any).websiteConfig = config;
  (data as any).componentOverrides = ov;

  // 4. Map structured section contents into theme-expected store data properties
  for (const sec of sections) {
    if (!sec || !sec.content || typeof sec.content !== 'object') continue;
    const key = `${sec.type || ''} ${sec.id || ''} ${sec.component || ''}`.toLowerCase();
    const c = sec.content;

    // --- HERO SECTION ---
    if (key.includes('hero')) {
      (data as any).heroConfig = c;

      const hasAuthenticDbSlides = Array.isArray(baseStoreData.heroSlides) && baseStoreData.heroSlides.length > 0;

      if (Array.isArray(c.slides) && c.slides.length > 0) {
        data.heroSlides = c.slides.map((s: any, idx: number) => {
          const dbSlide = hasAuthenticDbSlides ? baseStoreData.heroSlides[idx] : undefined;
          const destination = Object.prototype.hasOwnProperty.call(s, "destination")
            ? s.destination || null
            : (dbSlide as any)?.destination || (dbSlide?.stats as any)?.__destination || null;
          const listing = getAttachedListing({ ...s, destination }, data);
          const listingLookupComplete = wasAttachedListingResolved({ ...s, destination }, data);
          const hasConfiguredProductImage = Object.prototype.hasOwnProperty.call(s, "productImageUrl");
          return {
            id: s.id || dbSlide?.id || `slide-${idx + 1}`,
            companyId: s.companyId || dbSlide?.companyId || (data as any).companyId || '',
            imageUrl: s.imageUrl || dbSlide?.imageUrl || data.bannerUrl || data.heroSlides[0]?.imageUrl,
            backgroundImageUrl: s.backgroundImageUrl ?? s.imageUrl ?? dbSlide?.imageUrl ?? data.bannerUrl ?? '',
            productImageUrl: getFirstListingImage(listing) ||
              (listingLookupComplete
                ? null
                : hasConfiguredProductImage
                  ? s.productImageUrl || null
                  : dbSlide?.productImageUrl || null),
            secondaryImageUrl: s.secondaryImageUrl ?? dbSlide?.secondaryImageUrl ?? null,
            heroVisualConfig:
              s.heroVisualConfig ?? dbSlide?.heroVisualConfig ?? null,
            listingTitle: listing?.name || (listingLookupComplete ? null : destination?.entityTitle) || s.listingTitle || null,
            listingDescription: listing?.description || s.listingDescription || null,
            listingPrice: listing?.finalPrice ?? listing?.sellingPrice ?? null,
            titleMode: listingLookupComplete && !listing ? "custom" : s.titleMode,
            descriptionMode: listingLookupComplete && !listing ? "custom" : s.descriptionMode,
            showProductImage: s.showProductImage ?? true,
            showSecondaryImage: s.showSecondaryImage ?? true,
            imagePosition: s.imagePosition || 'center',
            productImagePosition: s.productImagePosition || 'center',
            secondaryImagePosition: s.secondaryImagePosition || 'center',
            productImageFit: s.productImageFit || 'cover',
            secondaryImageFit: s.secondaryImageFit || 'cover',
            headline: s.titleMode === 'listing'
              ? listing?.name || s.title || s.headline || dbSlide?.headline || ''
              : s.headline || s.title || dbSlide?.headline || data.heroSlides[0]?.headline || 'Welcome',
            subline: s.descriptionMode === 'listing'
              ? listing?.description || s.description || s.subline || dbSlide?.subline || ''
              : s.subline || s.eyebrow || s.description || dbSlide?.subline || '',
            badgeText: s.badgeText || dbSlide?.badgeText || '',
            ctaText: s.ctaText || s.primaryButtonText || dbSlide?.ctaText || 'Shop Now',
            ctaLink: s.ctaLink || s.primaryButtonUrl || dbSlide?.ctaLink || '/products',
            price: s.price || dbSlide?.price || null,
            videoLink: s.videoLink || dbSlide?.videoLink || null,
            type: s.type || dbSlide?.type || 'image',
            endsAt: s.endsAt || dbSlide?.endsAt || null,
            order: s.order !== undefined ? s.order : (dbSlide?.order ?? idx),
            iconKey: s.iconKey || dbSlide?.iconKey || null,
            backgroundColor: s.backgroundColor || dbSlide?.backgroundColor || null,
            textColor: s.textColor || dbSlide?.textColor || null,
            stats: getHeroSlideStats(s, dbSlide, destination),
            destination,
          };
        });
      } else if (Array.isArray(c.heroSlides) && c.heroSlides.length > 0) {
        data.heroSlides = c.heroSlides.map((s: any, idx: number) => {
          const dbSlide = hasAuthenticDbSlides ? baseStoreData.heroSlides[idx] : undefined;
          const destination = Object.prototype.hasOwnProperty.call(s, "destination")
            ? s.destination || null
            : (dbSlide as any)?.destination || (dbSlide?.stats as any)?.__destination || null;
          const listing = getAttachedListing({ ...s, destination }, data);
          const listingLookupComplete = wasAttachedListingResolved({ ...s, destination }, data);
          const hasConfiguredProductImage = Object.prototype.hasOwnProperty.call(s, "productImageUrl");
          return {
            id: s.id || dbSlide?.id || `slide-${idx + 1}`,
            companyId: s.companyId || dbSlide?.companyId || (data as any).companyId || '',
            imageUrl: s.imageUrl || dbSlide?.imageUrl || data.bannerUrl || data.heroSlides[0]?.imageUrl,
            backgroundImageUrl: s.backgroundImageUrl ?? s.imageUrl ?? dbSlide?.imageUrl ?? data.bannerUrl ?? '',
            productImageUrl: getFirstListingImage(listing) ||
              (listingLookupComplete
                ? null
                : hasConfiguredProductImage
                  ? s.productImageUrl || null
                  : dbSlide?.productImageUrl || null),
            secondaryImageUrl: s.secondaryImageUrl ?? dbSlide?.secondaryImageUrl ?? null,
            heroVisualConfig:
              s.heroVisualConfig ?? dbSlide?.heroVisualConfig ?? null,
            listingTitle: listing?.name || (listingLookupComplete ? null : destination?.entityTitle) || s.listingTitle || null,
            listingDescription: listing?.description || s.listingDescription || null,
            listingPrice: listing?.finalPrice ?? listing?.sellingPrice ?? null,
            titleMode: listingLookupComplete && !listing ? "custom" : s.titleMode,
            descriptionMode: listingLookupComplete && !listing ? "custom" : s.descriptionMode,
            showProductImage: s.showProductImage ?? true,
            showSecondaryImage: s.showSecondaryImage ?? true,
            imagePosition: s.imagePosition || 'center',
            productImagePosition: s.productImagePosition || 'center',
            secondaryImagePosition: s.secondaryImagePosition || 'center',
            productImageFit: s.productImageFit || 'cover',
            secondaryImageFit: s.secondaryImageFit || 'cover',
            headline: s.titleMode === 'listing'
              ? listing?.name || s.title || s.headline || dbSlide?.headline || ''
              : s.headline || s.title || dbSlide?.headline || 'Welcome',
            subline: s.descriptionMode === 'listing'
              ? listing?.description || s.description || s.subline || dbSlide?.subline || ''
              : s.subline || s.eyebrow || s.description || dbSlide?.subline || '',
            badgeText: s.badgeText || dbSlide?.badgeText || '',
            ctaText: s.ctaText || s.primaryButtonText || dbSlide?.ctaText || 'Shop Now',
            ctaLink: s.ctaLink || s.primaryButtonUrl || dbSlide?.ctaLink || '/products',
            price: s.price || dbSlide?.price || null,
            videoLink: s.videoLink || dbSlide?.videoLink || null,
            type: s.type || dbSlide?.type || 'image',
            endsAt: s.endsAt || dbSlide?.endsAt || null,
            order: s.order !== undefined ? s.order : (dbSlide?.order ?? idx),
            iconKey: s.iconKey || dbSlide?.iconKey || null,
            backgroundColor: s.backgroundColor || dbSlide?.backgroundColor || null,
            textColor: s.textColor || dbSlide?.textColor || null,
            stats: getHeroSlideStats(s, dbSlide, destination),
            destination,
          };
        });
      } else if (c.headline || c.title || c.subline || c.description || c.ctaText || c.imageUrl) {
        // Direct hero properties on section content — apply non-generic user edits even when DB slides exist
        if (!data.heroSlides || data.heroSlides.length === 0) {
          data.heroSlides = [{} as any];
        }
        const rawHeadline = c.headline || c.title;
        const rawSubline = c.subline || c.eyebrow || c.description;
        const useDirectHeadline = rawHeadline && !isGenericPlaceholderHeadline(rawHeadline);
        const useDirectSubline = rawSubline && !isGenericPlaceholderSubline(rawSubline);

        data.heroSlides[0] = {
          ...data.heroSlides[0],
          id: data.heroSlides[0].id || 'slide-1',
          headline:
            findHeroSlideOverride(ov, 0, ['headline', 'title']) ||
            (useDirectHeadline ? rawHeadline : undefined) ||
            data.heroSlides[0].headline ||
            (data as any).tagline ||
            data.name ||
            'Corporate Excellence',
          subline:
            findHeroSlideOverride(ov, 0, ['subline', 'eyebrow', 'description', 'subtitle']) ||
            (useDirectSubline ? rawSubline : undefined) ||
            data.heroSlides[0].subline ||
            data.description ||
            '',
          ctaText:
            findHeroSlideOverride(ov, 0, ['ctaText', 'primaryButtonText', 'buttonText']) ||
            c.ctaText ||
            c.primaryButtonText ||
            data.heroSlides[0].ctaText ||
            'Review Portfolio',
          ctaLink:
            findHeroSlideOverride(ov, 0, ['ctaLink', 'primaryButtonUrl', 'buttonUrl']) ||
            c.ctaLink ||
            c.primaryButtonUrl ||
            data.heroSlides[0].ctaLink ||
            '/products',
          imageUrl:
            findHeroSlideOverride(ov, 0, ['imageUrl', 'image', 'bgImage']) ||
            c.imageUrl ||
            data.heroSlides[0].imageUrl ||
            data.bannerUrl,
          badgeText:
            findHeroSlideOverride(ov, 0, ['badgeText', 'badge']) ||
            c.badgeText ||
            data.heroSlides[0].badgeText ||
            data.name,
          productImageUrl:
            findHeroSlideOverride(ov, 0, ['productImageUrl']) ||
            c.productImageUrl ||
            data.heroSlides[0].productImageUrl ||
            null,
          secondaryImageUrl:
            c.secondaryImageUrl ?? data.heroSlides[0].secondaryImageUrl ?? null,
          heroVisualConfig:
            c.heroVisualConfig ?? data.heroSlides[0].heroVisualConfig ?? null,
          destination:
            c.destination ||
            (data.heroSlides[0] as any).destination ||
            (data.heroSlides[0] as any).stats?.__destination ||
            null,
          price:
            findHeroSlideOverride(ov, 0, ['price']) ||
            c.price ||
            data.heroSlides[0].price ||
            null,
        };
      }

      // Re-apply explicit slide-level componentOverrides so they always take precedence over section slides
      for (let idx = 0; idx < data.heroSlides.length; idx++) {
        const s = data.heroSlides[idx];
        const hOv = findHeroSlideOverride(ov, idx, ['headline', 'title']);
        if (hOv) s.headline = hOv;
        const subOv = findHeroSlideOverride(ov, idx, ['subline', 'eyebrow', 'description', 'subtitle']);
        if (subOv) s.subline = subOv;
        const badgeOv = findHeroSlideOverride(ov, idx, ['badgeText', 'badge']);
        if (badgeOv) s.badgeText = badgeOv;
        const ctaTextOv = findHeroSlideOverride(ov, idx, ['ctaText', 'primaryButtonText', 'buttonText']);
        if (ctaTextOv) s.ctaText = ctaTextOv;
        const ctaLinkOv = findHeroSlideOverride(ov, idx, ['ctaLink', 'primaryButtonUrl', 'buttonUrl']);
        if (ctaLinkOv) s.ctaLink = ctaLinkOv;
        const imgOv = findHeroSlideOverride(ov, idx, ['imageUrl', 'image', 'bgImage']);
        if (imgOv) s.imageUrl = imgOv;
        const prodImgOv = findHeroSlideOverride(ov, idx, ['productImageUrl']);
        if (prodImgOv) s.productImageUrl = prodImgOv;
        const priceOv = findHeroSlideOverride(ov, idx, ['price']);
        if (priceOv) s.price = priceOv;
      }

      // Propagate heroSlides onto section.content so direct child reads find it
      c.heroSlides = data.heroSlides;
    }

    // --- FEATURES / CORE VALUES / WHY US / METRICS ---
    else if (
      key.includes('feature') ||
      key.includes('value') ||
      key.includes('why') ||
      key.includes('metric')
    ) {
      const rawItems = c.items || c.features || c.values || c.coreValues;
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        const normalized = rawItems.map((item: any, idx: number) => {
          const titleOv =
            ov[`home.features.items.${idx}.title`] ||
            ov[`features.items.${idx}.title`] ||
            ov[`FeaturesSection.items.${idx}.title`] ||
            ov[`CoreValues.${idx}.title`];
          const descOv =
            ov[`home.features.items.${idx}.description`] ||
            ov[`features.items.${idx}.description`] ||
            ov[`FeaturesSection.items.${idx}.description`] ||
            ov[`CoreValues.${idx}.description`];

          return {
            id: item.id || `val-${idx + 1}`,
            title: titleOv || item.title || item.headline || item.name || `Feature ${idx + 1}`,
            description: descOv || item.description || item.subline || item.text || '',
            icon: item.icon,
          };
        });
        data.CoreValues = normalized;
        (data as any).features = normalized;
        (data as any).values = normalized;
        c.features = normalized;
        c.values = normalized;
        c.items = normalized;
      }
    }

    // --- TESTIMONIALS / REVIEWS ---
    else if (key.includes('testimonial') || key.includes('review')) {
      const rawItems = c.items || c.testimonials || c.reviews;
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        const normalized = rawItems.map((t: any, idx: number) => {
          const quoteOv =
            ov[`home.testimonials.items.${idx}.quote`] ||
            ov[`testimonials.${idx}.quote`] ||
            ov[`testimonials.${idx}.content`];
          const nameOv =
            ov[`home.testimonials.items.${idx}.name`] ||
            ov[`testimonials.${idx}.name`] ||
            ov[`testimonials.${idx}.author`];
          const roleOv =
            ov[`home.testimonials.items.${idx}.role`] ||
            ov[`testimonials.${idx}.role`];

          return {
            id: t.id || `test-${idx + 1}`,
            name: nameOv || t.name || t.author || `Customer ${idx + 1}`,
            quote: quoteOv || t.quote || t.content || t.text || t.description || '',
            role: roleOv || t.role || t.title || 'Verified Customer',
            avatar: t.avatar || t.imageUrl || t.image || null,
            rating: t.rating || 5,
          };
        });
        data.testimonials = normalized;
        (data as any).reviews = normalized;
        c.testimonials = normalized;
        c.reviews = normalized;
        c.items = normalized;
      }
    }

    // --- FAQS ---
    else if (key.includes('faq')) {
      const rawItems = c.items || c.faqs || c.questions;
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        const normalized = rawItems.map((f: any, idx: number) => {
          const qOv =
            ov[`home.faqs.items.${idx}.question`] ||
            ov[`faqs.${idx}.question`] ||
            ov[`faqs.${idx}.q`];
          const aOv =
            ov[`home.faqs.items.${idx}.answer`] ||
            ov[`faqs.${idx}.answer`] ||
            ov[`faqs.${idx}.a`];

          return {
            id: f.id || `faq-${idx + 1}`,
            question: qOv || f.question || f.title || f.q || '',
            answer: aOv || f.answer || f.description || f.content || f.a || '',
          };
        });
        data.faqs = normalized;
        c.faqs = normalized;
        c.items = normalized;
      }
    }

    // --- ABOUT / STORY / FOUNDER ---
    else if (key.includes('about') || key.includes('story') || key.includes('founder')) {
      if (c.description || c.story || c.bio) {
        data.description = c.description || c.story || c.bio;
      }
      if (c.aboutImageUrl || c.imageUrl) {
        (data as any).aboutImageUrl = c.aboutImageUrl || c.imageUrl;
      }
      if (c.founderName || c.ownerName) {
        (data as any).founderName = c.founderName || c.ownerName;
      }
      if (c.founderQuote) {
        (data as any).founderQuote = c.founderQuote;
      }
      if (c.founderImage) {
        (data as any).founderImage = c.founderImage;
      }
    }

    // --- PROMOTIONS / BANNER / DEALS ---
    else if (key.includes('promo') || key.includes('banner') || key.includes('deal')) {
      const rawItems = c.items || c.promotions || c.deals || data.promotions || [];
      const basePromos = Array.isArray(rawItems) && rawItems.length > 0 ? rawItems : (data.promotions || []);
      if (basePromos.length > 0) {
        const reconciled = basePromos.map((p: any, idx: number) => {
          const titleOv =
            ov[`home.promo-section.promotions.${idx}.title`] ||
            ov[`promotions.${idx}.title`] ||
            ov[`PromoSection.promotions.${idx}.title`];
          const descOv =
            ov[`home.promo-section.promotions.${idx}.description`] ||
            ov[`promotions.${idx}.description`] ||
            ov[`PromoSection.promotions.${idx}.description`];
          const bannerOv =
            ov[`home.promo-section.promotions.${idx}.bannerUrl`] ||
            ov[`promotions.${idx}.bannerUrl`] ||
            ov[`PromoSection.promotions.${idx}.bannerUrl`];
          const ctaTextOv =
            ov[`home.promo-section.promotions.${idx}.ctaText`] ||
            ov[`promotions.${idx}.ctaText`] ||
            ov[`PromoSection.promotions.${idx}.ctaText`];
          const ctaLinkOv =
            ov[`home.promo-section.promotions.${idx}.ctaLink`] ||
            ov[`promotions.${idx}.ctaLink`] ||
            ov[`PromoSection.promotions.${idx}.ctaLink`];
          const destOv =
            ov[`home.promo-section.promotions.${idx}.destination`] ||
            ov[`promotions.${idx}.destination`] ||
            ov[`PromoSection.promotions.${idx}.destination`];

          return {
            ...p,
            ...(titleOv ? { title: titleOv } : {}),
            ...(descOv ? { description: descOv } : {}),
            ...(bannerOv ? { bannerUrl: bannerOv } : {}),
            ...(ctaTextOv ? { ctaText: ctaTextOv } : {}),
            ...(ctaLinkOv ? { ctaLink: ctaLinkOv } : {}),
            ...(destOv ? { destination: destOv } : {}),
          };
        });
        data.promotions = reconciled;
        c.promotions = reconciled;
      }
      if (c.imageUrl) data.bannerUrl = c.imageUrl;
      if (c.title || c.headline) {
        (data as any).promoHeadline = c.title || c.headline;
      }
    }

    // --- CONTACT / LOCATION ---
    else if (key.includes('contact') || key.includes('location')) {
      if (c.phone) (data as any).contactPhone = c.phone;
      if (c.email) (data as any).contactEmail = c.email;
      if (c.address) (data as any).address = c.address;
    }
  }

  // 5. Final Theme-Aware Destination Resolution for Hero Slides & Promotions
  const tplId = config.templateKey || undefined;
  if (Array.isArray(data.heroSlides)) {
    data.heroSlides = data.heroSlides.map((slide: any, idx: number) => {
      const destOv = findHeroSlideOverride(ov, idx, ['destination']);
      const dest: ContentDestination | null =
        (destOv && typeof destOv === 'object' ? destOv : null) ||
        slide.destination ||
        slide.stats?.__destination ||
        null;
      if (!dest) return slide;
      const resolved = resolveContentDestination({
        destination: dest,
        legacyCtaLink: slide.ctaLink,
        category: data.category,
        variant: data.variant,
        explicitTemplateId: tplId,
      });
      return {
        ...slide,
        destination: dest,
        ctaLink: resolved.relativePath,
      };
    });
  }

  if (Array.isArray(data.promotions)) {
    data.promotions = data.promotions.map((promo: any, idx: number) => {
      const destOv =
        ov[`home.promo-section.promotions.${idx}.destination`] ||
        ov[`promotions.${idx}.destination`] ||
        ov[`PromoSection.promotions.${idx}.destination`];
      const dest: ContentDestination | null =
        (destOv && typeof destOv === 'object' ? destOv : null) ||
        promo.destination ||
        null;
      if (!dest) return promo;
      const resolved = resolveContentDestination({
        destination: dest,
        legacyCtaLink: promo.ctaLink,
        category: data.category,
        variant: data.variant,
        explicitTemplateId: tplId,
      });
      return {
        ...promo,
        destination: dest,
        ctaLink: resolved.relativePath,
      };
    });
  }

  return data;
}
