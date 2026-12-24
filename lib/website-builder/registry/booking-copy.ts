/**
 * lib/website-builder/registry/booking-copy.ts
 *
 * Starting text for the two Booking & Appointments themes. The builder offers it, and the themes compare
 * against it: sample text never replaces something real about the business. No claims are made here
 * (ratings, awards, guarantees), because it is published on real businesses' websites.
 */
export const HUB_COPY = {
  hero: { headline: "Effortless Online Bookings & Appointments", subline: "Choose your service, pick who you see, and secure your time in under a minute.", buttonText: "Continue to booking" },
  features: { title: "Why Book With Us", description: "Everything you need to know before you arrive, and nothing to chase afterwards." },
  services: { title: "Featured Specialties", description: "Prices and lengths are what you pay and how long to set aside." },
  pricing: { title: "Transparent Pricing", subtitle: "Buy a package once and book your visits whenever they suit you." },
  team: { title: "Meet the Team", description: "Book the person you prefer, or let us find whoever is free." },
  benefits: { title: "Customer Advantages", buttonText: "More about us" },
  testimonials: { title: "What Clients Say", description: "Reviews from people who booked and came." },
  cta: { title: "Ready to Book Your Next Appointment?", description: "See what is free today.", buttonText: "Schedule Now" },
  faqs: { title: "Booking FAQs", description: "Can't find your answer? Send us a message." },
  visit: { title: "Visit Us", description: "Opening hours, directions and how to reach us." },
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
  features: { title: "How It Works", description: "No waiting to find out if we have time for you." },
  services: { title: "The Menu", description: "Cuts, shaves and care, with the price beside each." },
  team: { title: "The Barbers", description: "Ask for your regular, or take the next free chair." },
  pricing: { title: "Packages", subtitle: "Pay once, then book your visits as you need them." },
  gallery: { title: "Fresh From the Chair", description: "Recent work from the shop." },
  benefits: { title: "The Shop", buttonText: "More about us" },
  testimonials: { title: "Word of Mouth", description: "From people who sat in the chair." },
  faqs: { title: "Good to Know", description: "Quick answers before you come in." },
  visit: { title: "Find the Shop", description: "Hours, directions and how to reach us." },
  cta: { title: "Look Sharp. Reserve Your Chair.", description: "See which times are still free.", buttonText: "Book Appointment" },
} as const;

export const DRY_COPY = {
  hero: { headline: "Clean Clothes, Made Easy", subline: "Pick a service and a time. Drop off, or ask us to come to you.", buttonText: "Book this time" },
  features: { title: "From Drop-off to Wardrobe", description: "What happens after you book." },
  services: { title: "What We Clean", description: "The price and the time it takes, before you hand anything over." },
  team: { title: "Who Looks After Your Clothes", description: "The people behind the counter." },
  pricing: { title: "Bundles", subtitle: "For the clothes you wash every week." },
  gallery: { title: "The Finish", description: "Our work, close up." },
  benefits: { title: "About Us", buttonText: "More about us" },
  testimonials: { title: "What Customers Say", description: "From people who booked with us." },
  faqs: { title: "Common Questions", description: "Ask us anything else before you book." },
  visit: { title: "Visit or Call", description: "Hours, directions and how to reach us." },
  cta: { title: "Laundry Day, Sorted", description: "Choose a time that suits you.", buttonText: "Schedule a visit" },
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
