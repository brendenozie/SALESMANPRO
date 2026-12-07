/**
 * lib/stores/specialty-retail-defaults.ts
 *
 * Distinct, modern, placeholder-free, markdown-free default onboarding data
 * for SalesmanPro's 13 specialty retail & e-commerce categories.
 *
 * Replaces 2,400+ lines of duplicated generic "E-commerce" boilerplate in
 * lib/defaultStoreData.ts with category-specific copy, SEO, FAQs, policies,
 * and curated palettes. Zero placehold.co URLs, zero fake social URLs.
 */

import { PolicyType, StoreForm } from "@/types/typings";

interface SpecialtyRetailSpec {
  key: string;
  tagline: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  primaryColor: string;
  secondaryColor: string;
  shippingPolicy: string;
  returnsPolicy: string;
  faqs: Array<{ question: string; answer: string }>;
  promotions: Array<{ title: string; description: string }>;
  sectionTitle: string;
  sectionSubtitle: string;
  sectionDescription: string;
}

const SPECIALTY_SPECS: SpecialtyRetailSpec[] = [
  {
    key: "E-commerce",
    tagline: "Curated Everyday Essentials Delivered Fast",
    description:
      "Discover quality products across lifestyle, home, and personal essentials with transparent pricing, secure checkout, and dependable delivery.",
    seoTitle: "Online Store | Curated Essentials & Fast Delivery",
    seoDescription:
      "Browse quality everyday products with secure checkout, transparent pricing, and reliable nationwide delivery.",
    keywords: ["online store", "fast delivery", "everyday essentials", "secure checkout"],
    primaryColor: "#0F172A",
    secondaryColor: "#2563EB",
    shippingPolicy:
      "Orders are processed within [1-2] business days with standard and express delivery options available at checkout.",
    returnsPolicy:
      "Eligible unused items in original packaging may be returned or exchanged within [14] days of delivery.",
    faqs: [
      {
        question: "How long does delivery take?",
        answer: "Same-day dispatch is available for local orders placed before 2 PM; nationwide delivery typically takes 1 to 3 business days.",
      },
      {
        question: "What payment methods do you accept?",
        answer: "We accept mobile money (M-Pesa), debit/credit cards, and instant checkout options shown at checkout.",
      },
    ],
    promotions: [
      { title: "Welcome Offer", description: "Enjoy introductory savings on your first online order." },
    ],
    sectionTitle: "Why Shop With Us",
    sectionSubtitle: "Built for Everyday Convenience",
    sectionDescription: "Quality-checked products, transparent pricing, and responsive customer support from checkout to doorstep.",
  },
  {
    key: "Agrovet Store",
    tagline: "Trusted Farm Inputs, Seeds & Veterinary Supplies",
    description:
      "Quality certified seeds, animal feeds, livestock supplements, crop protection inputs, and veterinary products backed by dependable agronomy guidance.",
    seoTitle: "Agrovet Store | Certified Seeds, Feeds & Farm Supplies",
    seoDescription:
      "Shop certified seeds, livestock feeds, veterinary medicines, and crop protection supplies with reliable farm delivery.",
    keywords: ["agrovet", "certified seeds", "animal feeds", "veterinary supplies", "farm inputs"],
    primaryColor: "#15803D",
    secondaryColor: "#65A30D",
    shippingPolicy:
      "Farm inputs and bulk feed orders are dispatched within [1-2] business days via regional parcel or dedicated farm delivery.",
    returnsPolicy:
      "Unopened, sealed agricultural inputs and non-perishable equipment may be returned within [7] days with proof of purchase.",
    faqs: [
      {
        question: "Are your seeds and veterinary products certified?",
        answer: "Yes, we source strictly from licensed manufacturers and approved agricultural distributors with verifiable batch numbers.",
      },
      {
        question: "Do you supply bulk orders for farms and cooperatives?",
        answer: "Yes, contact us directly for wholesale pricing and scheduled bulk deliveries for farms and SACCOs.",
      },
    ],
    promotions: [
      { title: "Planting Season Bundles", description: "Save when bundling certified seeds with starter fertilizers." },
    ],
    sectionTitle: "Supporting Productive Farms",
    sectionSubtitle: "Quality Inputs, Better Yields",
    sectionDescription: "Dependable agricultural and veterinary supplies tailored for smallholder and commercial farmers.",
  },
  {
    key: "Gaming Store",
    tagline: "Consoles, PC Gear & Pro Gaming Accessories",
    description:
      "Level up your setup with gaming consoles, high-refresh monitors, mechanical keyboards, headsets, and authentic game titles with warranty protection.",
    seoTitle: "Gaming Store | Consoles, PC Hardware & Accessories",
    seoDescription:
      "Shop authentic gaming consoles, controllers, headsets, and custom PC peripherals with fast dispatch and warranty support.",
    keywords: ["gaming store", "consoles", "gaming accessories", "pc hardware", "headsets"],
    primaryColor: "#6D28D9",
    secondaryColor: "#06B6D4",
    shippingPolicy:
      "In-stock consoles and peripherals ship in shock-protected packaging within [24] hours with tracked delivery.",
    returnsPolicy:
      "Unopened hardware and defective accessories qualify for replacement or return within [14] days under manufacturer warranty.",
    faqs: [
      {
        question: "Do consoles and accessories include a warranty?",
        answer: "Yes, all brand-new consoles, controllers, and PC components carry manufacturer or store warranty coverage.",
      },
      {
        question: "Can you help recommend a compatible PC build or accessory?",
        answer: "Message us with your current setup and budget, and our team will suggest compatible gear.",
      },
    ],
    promotions: [
      { title: "Pro Setup Bundle", description: "Pair a headset and mechanical keyboard for instant bundle savings." },
    ],
    sectionTitle: "Built for Every Gamer",
    sectionSubtitle: "Authentic Hardware & Zero Lag",
    sectionDescription: "Genuine consoles, precision peripherals, and fast fulfillment so you spend more time playing.",
  },
  {
    key: "Earphones Store",
    tagline: "Crisp Sound, Active Noise Cancellation & Wireless Audio",
    description:
      "Explore wireless earbuds, studio headphones, Bluetooth speakers, and durable audio accessories engineered for clear calls, deep bass, and all-day comfort.",
    seoTitle: "Earphones & Audio Store | Wireless Earbuds & Headphones",
    seoDescription:
      "Shop wireless earbuds, noise-canceling headphones, and portable speakers with verified authenticity and warranty.",
    keywords: ["wireless earbuds", "headphones", "audio store", "noise canceling", "bluetooth speakers"],
    primaryColor: "#111827",
    secondaryColor: "#3B82F6",
    shippingPolicy:
      "Audio gear is carefully sealed and dispatched within [24] hours with tracked courier delivery.",
    returnsPolicy:
      "Unopened audio products or verified factory defects may be exchanged within [14] days of delivery.",
    faqs: [
      {
        question: "Are your earbuds and headphones original?",
        answer: "Yes, every audio product is sourced from authorized distributors and includes serial verification where applicable.",
      },
      {
        question: "How long does battery life last on your wireless earbuds?",
        answer: "Each product listing specifies exact playback hours, charging case capacity, and fast-charge support.",
      },
    ],
    promotions: [
      { title: "Audio Upgrade Week", description: "Complimentary protective case on select wireless earbuds." },
    ],
    sectionTitle: "Sound Without Compromise",
    sectionSubtitle: "Engineered for Daily Listening",
    sectionDescription: "From commuter noise cancellation to studio clarity, discover audio gear tested for comfort and durability.",
  },
  {
    key: "Glasses Store",
    tagline: "Modern Eyewear, Blue-Light Frames & UV Sunglasses",
    description:
      "Stylish optical frames, blue-light blocking computer glasses, and polarized UV400 sunglasses crafted for clarity, comfort, and everyday confidence.",
    seoTitle: "Eyewear & Glasses Store | Optical Frames & Sunglasses",
    seoDescription:
      "Discover contemporary optical frames, polarized sunglasses, and blue-light glasses with protective cases and fast delivery.",
    keywords: ["eyewear", "glasses store", "sunglasses", "blue light glasses", "optical frames"],
    primaryColor: "#1E293B",
    secondaryColor: "#D97706",
    shippingPolicy:
      "Every pair ships in a hard protective case with microfiber cloth within [1-2] business days.",
    returnsPolicy:
      "Non-prescription frames in unworn condition may be exchanged or returned within [14] days.",
    faqs: [
      {
        question: "Can I order frames fitted with prescription lenses?",
        answer: "Yes, share your optical prescription details after selecting your frame or visit our partner optician for fitting.",
      },
      {
        question: "Do your sunglasses provide full UV protection?",
        answer: "All sunglasses feature UV400 protection to shield your eyes from UVA and UVB rays.",
      },
    ],
    promotions: [
      { title: "Second Pair Savings", description: "Save when pairing optical frames with polarized sunglasses." },
    ],
    sectionTitle: "Clarity Meets Style",
    sectionSubtitle: "Frames Tailored to Every Face",
    sectionDescription: "Lightweight materials, durable hinges, and protective lenses designed for work and outdoors.",
  },
  {
    key: "Flowers Store",
    tagline: "Fresh Hand-Tied Bouquets & Same-Day Floral Gifting",
    description:
      "Farm-fresh roses, seasonal floral arrangements, sympathy wreaths, and curated gift hampers handcrafted daily for birthdays, anniversaries, and corporate events.",
    seoTitle: "Fresh Flowers & Bouquets | Same-Day Floral Delivery",
    seoDescription:
      "Order hand-tied rose bouquets, seasonal arrangements, and gift hampers with reliable same-day local delivery.",
    keywords: ["flower delivery", "fresh bouquets", "roses", "gift hampers", "florist"],
    primaryColor: "#BE185D",
    secondaryColor: "#10B981",
    shippingPolicy:
      "Same-day hand delivery is available for local orders placed before [2:00 PM]; scheduled date delivery can be chosen at checkout.",
    returnsPolicy:
      "Because flowers are fresh perishables, report any freshness or transit issue with a photo within [24] hours for a prompt replacement.",
    faqs: [
      {
        question: "Can I include a personalized gift note?",
        answer: "Yes, every bouquet includes a complimentary printed message card that you can customize during checkout.",
      },
      {
        question: "Do you handle corporate and wedding floral arrangements?",
        answer: "Yes, reach out to our florists with your event date and palette for bespoke event floristry.",
      },
    ],
    promotions: [
      { title: "Bouquet + Chocolates", description: "Add artisan treats or a handwritten card to any floral arrangement." },
    ],
    sectionTitle: "Fresh From Farm to Vase",
    sectionSubtitle: "Handcrafted Floral Moments",
    sectionDescription: "Carefully conditioned blooms arranged to stay vibrant and memorable from the moment they arrive.",
  },
  {
    key: "Honey Store",
    tagline: "Pure Raw Organic Honey & Natural Hive Products",
    description:
      "Unprocessed, single-origin raw honey, comb honey, beeswax, and natural propolis harvested ethically from trusted apiaries with zero added sugars.",
    seoTitle: "Pure Raw Honey Store | Natural Organic Honey & Hive Goods",
    seoDescription:
      "Shop pure, unfiltered raw honey, honeycomb, and natural beeswax products sourced directly from ethical beekeepers.",
    keywords: ["raw honey", "organic honey", "natural honey", "honeycomb", "beeswax"],
    primaryColor: "#B45309",
    secondaryColor: "#F59E0B",
    shippingPolicy:
      "Glass and food-grade jars are cushioned and dispatched within [1-2] business days for safe doorstep delivery.",
    returnsPolicy:
      "If any jar arrives damaged or unsealed, contact us within [48] hours with a photo for an immediate replacement.",
    faqs: [
      {
        question: "Is your honey 100% pure and unheated?",
        answer: "Yes, our honey is cold-extracted and unfiltered to preserve natural enzymes, pollen, and authentic floral flavor.",
      },
      {
        question: "Why does raw honey sometimes crystallize?",
        answer: "Natural crystallization is a sign of pure, unprocessed honey. Simply place the jar in warm water to restore smoothness.",
      },
    ],
    promotions: [
      { title: "Family Pantry Pack", description: "Value savings on multi-jar bundles for everyday kitchen use." },
    ],
    sectionTitle: "Pure From the Hive",
    sectionSubtitle: "Ethically Harvested & Lab-Checked",
    sectionDescription: "Supporting local apiaries while delivering authentic, unadulterated honey straight to your table.",
  },
  {
    key: "Peanuts Store",
    tagline: "Freshly Roasted Peanuts, Nut Butters & Healthy Snacks",
    description:
      "Small-batch roasted groundnuts, creamy and crunchy natural peanut butter, spiced nut mixes, and wholesome snacks crafted without artificial preservatives.",
    seoTitle: "Peanuts & Nut Butter Store | Fresh Roasted Nuts & Snacks",
    seoDescription:
      "Order freshly roasted peanuts, stone-ground natural peanut butter, and wholesome nut snacks delivered fresh.",
    keywords: ["peanut butter", "roasted peanuts", "natural snacks", "groundnuts", "healthy pantry"],
    primaryColor: "#92400E",
    secondaryColor: "#D97706",
    shippingPolicy:
      "Freshly roasted batches are sealed for crispness and shipped within [1-2] business days.",
    returnsPolicy:
      "For food safety, unopened or transit-damaged packs reported within [48] hours are replaced promptly.",
    faqs: [
      {
        question: "Does your peanut butter contain added palm oil or sugar?",
        answer: "Our classic natural peanut butter is made from 100% roasted peanuts with zero palm oil or artificial stabilizers.",
      },
      {
        question: "Do you offer wholesale tubs for cafes and bakeries?",
        answer: "Yes, we supply bulk roasted peanuts and foodservice peanut butter tubs on order.",
      },
    ],
    promotions: [
      { title: "Tasting Trio", description: "Try smooth, crunchy, and honey-roasted jars together at a bundle price." },
    ],
    sectionTitle: "Small-Batch Crunch",
    sectionSubtitle: "Roasted Fresh for Rich Flavor",
    sectionDescription: "Carefully sorted groundnuts roasted in small batches for superior taste and nutrition.",
  },
  {
    key: "Watch Store",
    tagline: "Precision Timepieces, Smartwatches & Leather Straps",
    description:
      "Curated classic dress watches, rugged chronographs, modern smartwatches, and interchangeable straps backed by authenticity assurance and warranty care.",
    seoTitle: "Watch Store | Classic Timepieces & Smartwatches",
    seoDescription:
      "Explore classic wristwatches, chronographs, smartwatches, and premium straps with warranty protection and gift packaging.",
    keywords: ["watches", "timepieces", "smartwatches", "chronograph", "watch straps"],
    primaryColor: "#0F172A",
    secondaryColor: "#B45309",
    shippingPolicy:
      "Timepieces ship in presentation boxes with insured, tracked delivery within [1-2] business days.",
    returnsPolicy:
      "Unworn watches with protective seals and tags intact may be returned or exchanged within [14] days.",
    faqs: [
      {
        question: "Do your watches come with gift boxes and warranty cards?",
        answer: "Yes, every watch is delivered in a presentation box along with care instructions and warranty coverage.",
      },
      {
        question: "Can I buy replacement straps or battery servicing?",
        answer: "Yes, we stock genuine leather, stainless steel, and silicone straps in standard lug widths.",
      },
    ],
    promotions: [
      { title: "Complimentary Gift Wrap", description: "Request gift wrapping and a personalized note at checkout." },
    ],
    sectionTitle: "Crafted for Every Moment",
    sectionSubtitle: "Timeless Design & Everyday Precision",
    sectionDescription: "From boardroom elegance to daily fitness tracking, discover watches built to endure.",
  },
  {
    key: "Baby Store",
    tagline: "Gentle Baby Essentials, Clothing & Nursery Gear",
    description:
      "Soft organic cotton babywear, feeding essentials, strollers, educational toys, and nursery necessities carefully selected for safety and comfort.",
    seoTitle: "Baby Store | Gentle Baby Clothing, Gear & Nursery Essentials",
    seoDescription:
      "Shop safe, comfortable baby clothing, feeding gear, toys, and nursery essentials with fast doorstep delivery.",
    keywords: ["baby store", "baby clothes", "nursery gear", "feeding essentials", "baby gifts"],
    primaryColor: "#0284C7",
    secondaryColor: "#F472B6",
    shippingPolicy:
      "Baby essentials are packed hygienically and dispatched within [24-48] hours with reliable delivery.",
    returnsPolicy:
      "Unwashed, unused apparel and sealed gear may be exchanged or returned within [14] days.",
    faqs: [
      {
        question: "Are your baby fabrics safe for newborn sensitive skin?",
        answer: "Yes, we prioritize breathable, soft cotton and BPA-free materials designed for newborns and toddlers.",
      },
      {
        question: "Do you offer baby shower gift hampers?",
        answer: "Yes, choose from curated newborn gift sets or build a custom hamper with a personalized card.",
      },
    ],
    promotions: [
      { title: "Newborn Starter Kit", description: "Save when bundling essential onesies, blankets, and feeding bottles." },
    ],
    sectionTitle: "Carefully Chosen for Little Ones",
    sectionSubtitle: "Safe, Soft & Parent-Approved",
    sectionDescription: "Thoughtful everyday essentials that make parenting simpler from day one.",
  },
  {
    key: "Cake Store",
    tagline: "Handcrafted Celebration Cakes, Cupcakes & Artisan Bakes",
    description:
      "Freshly baked birthday cakes, wedding tiers, gourmet cupcakes, and custom dessert boxes crafted to order with quality ingredients and reliable delivery.",
    seoTitle: "Artisan Bakery & Cake Store | Custom Celebration Cakes",
    seoDescription:
      "Order freshly baked birthday cakes, custom celebration cakes, and cupcakes online for pickup or doorstep delivery.",
    keywords: ["custom cakes", "birthday cakes", "bakery", "cupcakes", "cake delivery"],
    primaryColor: "#9D174D",
    secondaryColor: "#F59E0B",
    shippingPolicy:
      "Freshly baked cakes are available for scheduled store pickup or careful temperature-safe local delivery.",
    returnsPolicy:
      "Custom cake orders may be rescheduled up to [48] hours before pickup. Report any quality concern upon delivery for immediate resolution.",
    faqs: [
      {
        question: "How far in advance should I order a custom cake?",
        answer: "Ready-to-go celebration cakes are available same day; custom themed cakes require 24 to 72 hours notice.",
      },
      {
        question: "Do you bake eggless or allergen-friendly options?",
        answer: "Yes, select eggless, nut-free, or reduced-sugar options when placing your custom cake inquiry.",
      },
    ],
    promotions: [
      { title: "Celebration Combo", description: "Pair any 2kg celebration cake with a box of 6 matching cupcakes." },
    ],
    sectionTitle: "Baked Fresh for Every Celebration",
    sectionSubtitle: "Artisan Flavors & Custom Designs",
    sectionDescription: "Moist sponges, rich frostings, and handcrafted finishes tailored to your special occasion.",
  },
  {
    key: "Pets Store",
    tagline: "Nutritious Pet Food, Grooming & Playful Accessories",
    description:
      "Balanced dog and cat nutrition, durable leashes, cozy beds, grooming supplies, and enrichment toys to keep your pets healthy, active, and happy.",
    seoTitle: "Pet Store | Quality Pet Food, Toys & Grooming Supplies",
    seoDescription:
      "Shop nutritious pet food, treats, beds, leashes, and grooming essentials with convenient doorstep delivery.",
    keywords: ["pet store", "dog food", "cat food", "pet accessories", "pet grooming"],
    primaryColor: "#0D9488",
    secondaryColor: "#F97316",
    shippingPolicy:
      "Pet food bags and accessories ship within [1-2] business days, with scheduled repeat delivery available.",
    returnsPolicy:
      "Unopened food bags and unused accessories may be returned or exchanged within [14] days.",
    faqs: [
      {
        question: "How do I choose the right food for my pet's age and breed?",
        answer: "Check our puppy, adult, and senior feeding guides on each product page or message us for recommendations.",
      },
      {
        question: "Do you deliver heavy pet food bags to my doorstep?",
        answer: "Yes, we deliver bulk kibble and litter bags straight to your door.",
      },
    ],
    promotions: [
      { title: "Happy Pet Bundle", description: "Add a chew toy or grooming brush at a discount with any large food bag." },
    ],
    sectionTitle: "Everything Pets Love",
    sectionSubtitle: "Nutrition, Comfort & Care",
    sectionDescription: "Trusted pet supplies curated for wagging tails and happy purrs.",
  },
  {
    key: "Groceries Store",
    tagline: "Farm-Fresh Produce, Pantry Staples & Express Delivery",
    description:
      "Fresh fruits, crisp vegetables, dairy, grains, household essentials, and quality pantry staples hand-picked daily for convenient doorstep delivery.",
    seoTitle: "Online Grocery Store | Fresh Produce & Pantry Delivery",
    seoDescription:
      "Order farm-fresh fruits, vegetables, dairy, and everyday pantry staples online with fast, reliable home delivery.",
    keywords: ["online groceries", "fresh produce", "pantry staples", "grocery delivery", "supermarket"],
    primaryColor: "#16A34A",
    secondaryColor: "#EA580C",
    shippingPolicy:
      "Fresh grocery baskets are hand-packed and delivered within your selected same-day or next-day delivery window.",
    returnsPolicy:
      "If any fresh produce item does not meet your freshness expectations, notify us within [24] hours for a credit or replacement.",
    faqs: [
      {
        question: "How do you keep fresh produce crisp during delivery?",
        answer: "We source daily from trusted farms and pack temperature-sensitive items right before dispatch.",
      },
      {
        question: "Can I schedule recurring weekly grocery deliveries?",
        answer: "Yes, save your favorite basket items for quick one-tap weekly reordering.",
      },
    ],
    promotions: [
      { title: "Fresh Market Basket", description: "Weekly seasonal fruit and vegetable bundles at everyday value." },
    ],
    sectionTitle: "Freshness You Can Taste",
    sectionSubtitle: "Hand-Picked Daily Essentials",
    sectionDescription: "Skip the supermarket queues with fresh produce and household staples delivered straight to your kitchen.",
  },
];

export function buildSpecialtyRetailDefaults(
  withOverrides: (overrides: Partial<StoreForm>) => Partial<StoreForm>
): Record<string, Partial<StoreForm>> {
  const map: Record<string, Partial<StoreForm>> = {};

  for (const spec of SPECIALTY_SPECS) {
    map[spec.key] = withOverrides({
      tagline: spec.tagline,
      description: spec.description,
      socialLinks: [],
      seo: {
        id: "",
        title: spec.seoTitle,
        description: spec.seoDescription,
        keywords: spec.keywords,
      },
      policies: [
        { type: PolicyType.SHIPPING, content: spec.shippingPolicy },
        { type: PolicyType.RETURNS, content: spec.returnsPolicy },
        {
          type: PolicyType.PRIVACY,
          content:
            "We collect only the information needed to fulfill your orders and support inquiries, and never sell customer data.",
        },
      ],
      faqs: spec.faqs,
      promotions: spec.promotions,
      heroSlides: [],
      themeSettings: {
        primaryColor: spec.primaryColor,
        secondaryColor: spec.secondaryColor,
        fontFamily: "Inter, sans-serif",
        layoutStyle: "default",
      },
      sectionTitle: spec.sectionTitle,
      sectionSubtitle: spec.sectionSubtitle,
      sectionDescription: spec.sectionDescription,
      partnerLogos: [],
    });
  }

  return map;
}
