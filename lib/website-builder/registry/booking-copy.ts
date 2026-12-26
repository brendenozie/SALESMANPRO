/**
 * lib/website-builder/registry/booking-copy.ts
 *
 * Starting text for the two Booking & Appointments themes. The builder offers it, and the themes compare
 * against it: sample text never replaces something real about the business. No claims are made here
 * (ratings, awards, guarantees), because it is published on real businesses' websites.
 */
export const HUB_COPY = {
  hero: { headline: "Effortless Online Bookings & Appointments", subline: "Choose your service, pick who you see, and secure your time in under a minute.", buttonText: "Continue to booking" },
  services: { title: "Find the Right Service", description: "Prices and lengths are what you pay and how long to set aside." },
  features: { title: "Booked in Three Steps", description: "No calls and no waiting for a reply." },
  team: { title: "Meet the Professionals", description: "Book the person you prefer, or let us find whoever is free." },
  pricing: { title: "Packages & Plans", subtitle: "Buy once and book your visits whenever they suit you." },
  benefits: { title: "Why Book With Us", buttonText: "More about us" },
  testimonials: { title: "What Clients Say", description: "Reviews from people who booked and came." },
  faqs: { title: "Got Questions? We Have Answers.", description: "Can't find yours? Send us a message." },
  visit: { title: "Visit Us", description: "Opening hours, directions and how to reach us." },
  cta: { title: "Let's Talk", description: "Not sure which service you need? Ask us and we will point you to it.", buttonText: "Send message" },
} as const;

export const SALON_COPY = {
  hero: { headline: "Time Set Aside for You", subline: "Reserve your treatment and your therapist in a few taps.", buttonText: "Reserve" },
  features: { title: "The Experience", description: "How a visit works, from choosing a treatment to your next one." },
  services: { title: "Our Treatments", description: "Choose a treatment to see what is free." },
  pricing: { title: "Treatment Menu", subtitle: "Every price, in one place." },
  team: { title: "Your Therapists", description: "Ask for someone by name, or leave it to us." },
  benefits: { title: "About the House", buttonText: "Read our story" },
  testimonials: { title: "Guest Book", description: "Kind words from guests after their visits." },
  cta: { title: "Your Chair Is Waiting", description: "Pick a time that suits you, or ask us anything first.", buttonText: "Book an appointment" },
  faqs: { title: "Before You Visit", description: "The questions guests ask most." },
  visit: { title: "Find Us", description: "Opening hours, directions and how to get in touch." },
} as const;

export const BARBER_COPY = {
  hero: { headline: "Take a Seat", subline: "Choose your cut, your barber and your time.", buttonText: "Book the chair" },
  services: { title: "Cuts & Treatments", description: "Every service with its price and its time in the chair." },
  team: { title: "Meet the Barbers", description: "Ask for your regular, or try a new pair of hands." },
  gallery: { title: "The Portfolio", description: "Recent work from the shop." },
  pricing: { title: "Choose Your Package", subtitle: "Pay once, then book your visits as you need them." },
  features: { title: "Why Choose Us?", description: "" },
  benefits: { title: "More Than a Haircut", buttonText: "Step inside" },
  testimonials: { title: "Voices From the Chair", description: "From people who sat in it." },
  visit: { title: "Find the Shop", description: "Hours, directions and how to reach us." },
  faqs: { title: "Often Asked", description: "Quick answers before you come in." },
  cta: { title: "Got a Style in Mind?", description: "Send a message and we will tell you what suits you, or how long it takes.", buttonText: "Send message" },
} as const;

export const DRY_COPY = {
  hero: { headline: "Your Clothes, Cared for Properly", subline: "Add your garments, see the price, and choose a time. Follow every order until it is ready.", buttonText: "Continue" },
  features: { title: "From Counter to Wardrobe", description: "How an order works, from the first shirt to the last hanger." },
  services: { title: "Prices for Every Garment", description: "Add what you have. You see the total before you send anything." },
  tracking: { title: "Where Are My Clothes?", description: "Enter your order reference and phone number to see how far your order is." },
  pricing: { title: "Care for Every Wardrobe", subtitle: "Bundles for the clothes you wash every week." },
  gallery: { title: "A Finish Worth Wearing", description: "Our work, close up." },
  benefits: { title: "Reviving the Soul of Cloth", buttonText: "More about us" },
  testimonials: { title: "Notes From Our Customers", description: "From people who trusted us with their clothes." },
  team: { title: "The Hands Behind the Press", description: "The people who look after your order." },
  cta: { title: "Ask Us About a Garment", description: "A stain, a delicate fabric or a large order. Tell us about it first.", buttonText: "Send message" },
  faqs: { title: "Good to Know", description: "What people ask before their first order." },
  visit: { title: "Visit the Counter", description: "Hours, directions and how to reach us." },
} as const;

/**
 * Text these two themes used to be filled with. Published sites may have it stored as if the owner had
 * typed it, so it counts as empty and the business's own words, or the text above, take its place.
 */
const OLD_SAMPLES = new Set([
  "Classic Grooming Lounge", "Master fades, beard sculpting & hot towel treatments.", "The Grooming Experience", "Style Lookbook",
  "Precision cuts crafted by master barbers", "Club Membership Perks", "Menu of Services", "Therapeutic Grooming", "Client Reviews", "Common Questions",
  "Premium Dry Cleaning & Garment Care", "Premium Dry Cleaning", "Professional laundry services delivered to your doorstep. We treat your garments like the investment they are.",
  "Premium Service", "Elevating the Service of the Craft", "The Gold Standard", "IMPECCABLE Solutions.", "The Collection", "CARE FOR EVERY Wardrobe.", "Flexible Plans",
  "Fabric Excellence", "The Finish Line", "REVIVING THE Soul of Cloth.", "The Fabric Philosophy", "NOTES ON Pristine Care.", "The Guest Registry",
  "REACH OUT TO The Atelier.", "The Concierge Desk", "CLARITY ON The Ritual.", "Common Queries",
]);
export const withoutOldSamples = (content: any): any =>
  content && typeof content === "object" ? Object.fromEntries(Object.entries(content).filter(([, v]) => !(typeof v === "string" && OLD_SAMPLES.has(v.trim())))) : content;
