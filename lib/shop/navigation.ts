/**
 * lib/shop/navigation.ts
 *
 * Authoritative checkout and storefront navigation resolver.
 * Ensures that cart drawers, product cards, and navigation bars always route
 * to the proper tenant checkout route without dropping context, triggering 404s,
 * or forcing unwarranted authentication walls.
 */

export function resolveCheckoutHref(
  storeSlug?: string | null,
  targetTheme: string = 'ecommerce',
  shippingParam?: string
): string {
  let basePath = '';
  
  if (typeof window !== 'undefined') {
    const pathname = window.location.pathname;
    const siteMatch = pathname.match(/^\/site\/([^\/]+)/);
    const activeSlug = siteMatch ? siteMatch[1] : storeSlug;
    
    if (activeSlug) {
      basePath = `/site/${activeSlug}/${targetTheme}/checkout`;
    }
  }
  
  if (!basePath && storeSlug) {
    if (typeof window !== 'undefined') {
      const host = window.location.host;
      const isSubdomainOrCustom =
        !host.includes('localhost') &&
        !host.includes('127.0.0.1') &&
        !host.endsWith('salesmanpro.store');
        
      if (isSubdomainOrCustom) {
        basePath = `/${targetTheme}/checkout`;
      } else {
        basePath = `/site/${storeSlug}/${targetTheme}/checkout`;
      }
    } else {
      basePath = `/site/${storeSlug}/${targetTheme}/checkout`;
    }
  }
  
  if (!basePath) {
    basePath = `/${targetTheme}/checkout`;
  }

  if (shippingParam) {
    basePath += `?shipping=${encodeURIComponent(shippingParam)}`;
  }
  
  return basePath;
}

