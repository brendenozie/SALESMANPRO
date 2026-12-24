/**
 * lib/services/serviceBase.ts
 *
 * Businesses that take appointments have two storefront folders over one booking engine:
 * `/bookings` for the Booking & Appointments themes and `/service-provider` for the Services theme.
 * Links must stay in the folder that belongs to the business's own theme. Safe to use in the browser;
 * from a company record on the server, use `serviceBaseForCompany` in storefrontBase.ts.
 */
export type ServiceBase = "/bookings" | "/service-provider";

/** Themes whose pages live under /bookings. */
export const BOOKING_TEMPLATE_IDS: readonly string[] = ["bookings@v1", "salon-bookings@v1", "barbershop@v1", "drycleaning@v1"];

export function serviceBaseForTemplate(templateId?: string | null): ServiceBase {
  return templateId && BOOKING_TEMPLATE_IDS.includes(templateId) ? "/bookings" : "/service-provider";
}

const BOOKING_PAGES: Record<string, string> = {
  services: "services", treatments: "services", products: "services", shop: "services", gallery: "services", catalog: "services",
  book: "services", booking: "services", "book-appointment": "services", "book-now": "services", appointment: "services", appointments: "services",
  about: "about", "about-us": "about", "our-story": "about", team: "about",
  contact: "contact", "contact-us": "contact", support: "contact",
  track: "trackorder", trackorder: "trackorder", "track-order": "trackorder", "my-booking": "trackorder",
  profile: "profile", account: "profile", "my-bookings": "profile",
  cart: "services", checkout: "checkout", categories: "categories",
  faq: "helpcenter", faqs: "helpcenter", help: "helpcenter",
  "privacy-policy": "privacypolicy", privacy: "privacypolicy", terms: "termsofservice", "terms-of-service": "termsofservice", returns: "returns", cancellation: "returns",
};

/** The real page behind a short address such as /services or /book on a booking website. */
export function bookingPageFor(pageSlug: string): string | null {
  const page = Object.prototype.hasOwnProperty.call(BOOKING_PAGES, pageSlug) ? BOOKING_PAGES[pageSlug] : null;
  return page ? `/bookings/${page}` : null;
}

/**
 * Shop pages that exist for every store at its root. On a booking website they would show a product
 * grid, a shopping checkout and parcel tracking, so visitors go to the booking page instead.
 */
export function bookingInsteadOfShopPage(pathname: string, slug: string): string | null {
  const path = pathname.replace(new RegExp(`^/site/${slug.replace(/[^\w-]/g, "")}(?=/|$)`, "i"), "").replace(/\/+$/, "");
  const [, page, id] = /^\/(products|checkout|track|trackorder|cart)(?:\/([\w-]+))?$/.exec(path) || [];
  if (!page) return null;
  if (id) return page === "products" ? `/bookings/products/${id}` : null;
  return bookingPageFor(page);
}
