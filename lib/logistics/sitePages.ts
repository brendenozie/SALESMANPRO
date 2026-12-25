/**
 * lib/logistics/sitePages.ts
 *
 * The real page behind a short or older address on a logistics website, such as /track, /services or /logistics/home.
 * Safe to import in the browser.
 */
export const LOGISTICS_TEMPLATE_ID = "delivery@v1";

const PAGES: Record<string, string> = {
  home: "/",
  services: "/logistics/services", service: "/logistics/services", products: "/logistics/services", shop: "/logistics/services", catalog: "/logistics/services", categories: "/logistics/services",
  pricing: "/logistics/services", prices: "/logistics/services", rates: "/logistics/services", network: "/logistics/services", coverage: "/logistics/services", zones: "/logistics/services", cart: "/logistics/services",
  book: "/logistics/book", booking: "/logistics/book", "book-now": "/logistics/book", quote: "/logistics/book", "get-a-quote": "/logistics/book",
  track: "/logistics/trackorder", tracking: "/logistics/trackorder", trackorder: "/logistics/trackorder", "track-order": "/logistics/trackorder", "track-shipment": "/logistics/trackorder", "order-tracking": "/logistics/trackorder",
  checkout: "/logistics/checkout", profile: "/logistics/profile", account: "/logistics/profile", "my-shipments": "/logistics/profile",
  about: "/logistics/about", "about-us": "/logistics/about", aboutus: "/logistics/about", contact: "/logistics/contact", "contact-us": "/logistics/contact", "contact us": "/logistics/contact", support: "/logistics/contact",
  faq: "/logistics/helpcenter", faqs: "/logistics/helpcenter", help: "/logistics/helpcenter", helpcenter: "/logistics/helpcenter",
  privacy: "/logistics/privacypolicy", "privacy-policy": "/logistics/privacypolicy", terms: "/logistics/termsofservice", "terms-of-service": "/logistics/termsofservice",
  returns: "/logistics/returns", cancellation: "/logistics/returns", shipping: "/logistics/shipping",
};

/** Takes "track", "logistics/track" or "delivery/services". Null when no page of this theme answers to it. */
export function logisticsPageFor(address: string): string | null {
  let page = address.replace(/^\/+|\/+$/g, "");
  try { page = decodeURIComponent(page); } catch { /* Keep it as it is. */ }
  page = page.toLowerCase().replace(/^(logistics|delivery)\//, "");
  return Object.prototype.hasOwnProperty.call(PAGES, page) ? PAGES[page] : null;
}

/** Shop pages every store has at its root. Here they would show a product grid and a basket. */
export function logisticsInsteadOfShopPage(pathname: string, slug: string): string | null {
  const path = pathname.replace(new RegExp(`^/site/${slug.replace(/[^\w-]/g, "")}(?=/|$)`, "i"), "").replace(/\/+$/, "");
  return /^\/(products|checkout|track|trackorder|cart)$/.test(path) || /^\/logistics\/(cart|categories)$/.test(path) ? logisticsPageFor(path) : null;
}
