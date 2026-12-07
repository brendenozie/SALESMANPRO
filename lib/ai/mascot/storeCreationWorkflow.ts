/**
 * lib/ai/mascot/storeCreationWorkflow.ts
 *
 * State-aware, Progressive Store Creation & Onboarding Workflow for SalesmanPro AI Mascot.
 * Reuses canonical SalesmanPro store creation logic (/api/stores + /api/ai/store-setup + getCategoryDefaultData):
 * - Maps natural language business goals to verified CATEGORY_MENUS verticals
 * - Progressively collects required slots (name, category, slug, contactEmail/phone, currency)
 * - Checks slug collisions & prevents duplicate store creation via idempotency
 * - Enforces explicit user confirmation before committing prisma.company.create
 * - Grants welcome AI credits & returns verified live storefront + admin URLs
 */

import prisma from "@/server/db/prismadb";
import { creditLedger } from "@/lib/ai/creditLedger";
import { getCategoryDefaultData } from "@/lib/defaultStoreData";
import { MascotActionCard, MascotContext, MascotExecutionResult } from "./types";

export interface StoreCreationDraft {
  name?: string;
  slug?: string;
  category: string;
  verticalFamily: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  currency: string;
  location?: string;
  features: string[];
}

interface VerticalMapping {
  keywords: RegExp;
  category: string;
  family: string;
  features: string[];
}

const VERTICAL_MAPPINGS: VerticalMapping[] = [
  {
    keywords: /\b(shoe|shoes|sneaker|sneakers|footwear|boots|sandals)\b/i,
    category: "Shoes Store",
    family: "Retail & Ecommerce",
    features: ["Product catalog with sizes/variants", "POS & online checkout", "M-Pesa & Card payments", "Delivery & order tracking", "Ghuba marketplace sync"],
  },
  {
    keywords: /\b(book|books|bookstore|bookshop|novels|stationery)\b/i,
    category: "Book Store",
    family: "Retail & Ecommerce",
    features: ["Book catalog & ISBN/author tracking", "Inventory & POS", "Online storefront & delivery", "Ghuba marketplace sync"],
  },
  {
    keywords: /\b(electronic|electronics|phone|phones|laptop|computer|gadget|gadgets|tech)\b/i,
    category: "E-commerce",
    family: "Retail & Ecommerce",
    features: ["Electronics catalog & serial/stock tracking", "POS & online checkout", "Warranty/invoicing", "M-Pesa & Card payments", "Ghuba marketplace sync"],
  },
  {
    keywords: /\b(fashion|cloth|clothes|clothing|boutique|apparel|dress|dresses)\b/i,
    category: "Fashion Shop",
    family: "Retail & Ecommerce",
    features: ["Apparel variants & collections", "Lookbook storefront", "POS & online orders", "Instagram/WhatsApp selling"],
  },
  {
    keywords: /\b(furniture|sofa|chair|table|decor|mattress)\b/i,
    category: "Furniture Shop",
    family: "Retail & Ecommerce",
    features: ["Furniture catalog & custom quotes", "Delivery scheduling", "Invoices & M-Pesa payments"],
  },
  {
    keywords: /\b(grocer|groceries|supermarket|minimart|fresh produce|veg|fruits)\b/i,
    category: "Groceries Store",
    family: "Retail & Ecommerce",
    features: ["Fast barcode POS", "Stock & reorder alerts", "Same-day delivery orders", "Customer loyalty"],
  },
  {
    keywords: /\b(hardware|cement|paint|tools|building materials|plumbing supplies)\b/i,
    category: "Hardware Shop",
    family: "Retail & Ecommerce",
    features: ["Bulk inventory & unit pricing", "Quotations & invoices", "POS & credit accounts"],
  },
  {
    keywords: /\b(agrovet|farm|seeds|fertilizer|animal feed|livestock)\b/i,
    category: "Agrovet Store",
    family: "Retail & Ecommerce",
    features: ["Agrovet inventory & batch tracking", "POS & farmer credit accounts", "M-Pesa payments"],
  },
  {
    keywords: /\b(barber|barbershop|kinyozi)\b/i,
    category: "Barbershop",
    family: "Service Businesses",
    features: ["Service menu & durations", "Barber schedules & appointment bookings", "Service POS & client history"],
  },
  {
    keywords: /\b(salon|spa|beauty|hair|nail|makeup|massage)\b/i,
    category: "Booking & Appointments",
    family: "Service Businesses",
    features: ["Online appointment booking", "Staff calendar & availability", "Service packages & POS", "Client reminders"],
  },
  {
    keywords: /\b(dry\s*clean|laundry|wash and fold)\b/i,
    category: "Dry Cleaning",
    family: "Service Businesses",
    features: ["Garment order tracking", "Pickup & drop-off scheduling", "Delivery dispatch", "Service POS"],
  },
  {
    keywords: /\b(restaurant|cafe|coffee|bakery|cake|catering|food|kitchen|hotel|bar)\b/i,
    category: "Restaurant & Food Delivery",
    family: "Restaurants & Hospitality",
    features: ["Digital menu & modifiers", "Kitchen Display (KDS) & Table POS", "Reservations", "Food delivery dispatch"],
  },
  {
    keywords: /\b(clinic|hospital|medical|dental|dentist|doctor|pharmacy|wellness|health)\b/i,
    category: "Healthcare & Clinics",
    family: "Booking & Healthcare",
    features: ["Doctor schedules & patient bookings", "Consultation billing", "Privacy-scoped patient records"],
  },
  {
    keywords: /\b(real estate|property|properties|apartments|rentals|houses|land|broker)\b/i,
    category: "Real Estate",
    family: "Real Estate & Property",
    features: ["Property & rental listings", "Viewing appointments & leads", "Agent management & contracts"],
  },
  {
    keywords: /\b(logistics|transport|courier|freight|shipping|delivery company|fleet)\b/i,
    category: "Delivery & Logistics",
    family: "Logistics & Transport",
    features: ["Shipment tracking & dispatch", "Drivers & fleet management", "Route billing & incident logs"],
  },
  {
    keywords: /\b(school|academy|college|kindergarten|primary|secondary)\b/i,
    category: "School Management",
    family: "Education & Training",
    features: ["Student & teacher management", "Attendance, exams & report cards", "Fee invoicing & parent alerts"],
  },
  {
    keywords: /\b(online course|courses|lms|training institute|coaching|bootcamp|tutor)\b/i,
    category: "Online Courses",
    family: "Education & Training",
    features: ["Course builder & lessons", "Learner enrolment & progress", "Certificates & payments"],
  },
  {
    keywords: /\b(mechanic|garage|auto repair|car wash|car dealer|automotive|motorcycle)\b/i,
    category: "Automotive",
    family: "Service Businesses",
    features: ["Job cards & repair tracking", "Parts inventory", "Quotations & invoicing"],
  },
  {
    keywords: /\b(consult|consultant|agency|freelance|contractor|repair|cleaning|plumber|electrician|photography|service)\b/i,
    category: "Service Provider",
    family: "Service Businesses",
    features: ["Service catalog & pricing", "Bookings & job cards", "Quotations, invoices & M-Pesa"],
  },
  {
    keywords: /\b(event|events|concert|ticketing|conference|venue)\b/i,
    category: "Event & Ticketing",
    family: "Events & Hospitality",
    features: ["Event pages & ticket tiers", "QR check-in", "Attendee management & POS"],
  },
  {
    keywords: /\b(nonprofit|charity|ngo|foundation|church|community)\b/i,
    category: "Nonprofit & Community",
    family: "Nonprofit & Community",
    features: ["Donation campaigns", "Community members & events", "Impact reporting"],
  },
];

export class StoreCreationWorkflow {
  /**
   * Infers the best SalesmanPro vertical from a natural-language user goal.
   */
  public static inferVertical(prompt: string): { category: string; family: string; features: string[] } {
    for (const mapping of VERTICAL_MAPPINGS) {
      if (mapping.keywords.test(prompt)) {
        return {
          category: mapping.category,
          family: mapping.family,
          features: mapping.features,
        };
      }
    }
    return {
      category: "E-commerce",
      family: "Retail & Ecommerce",
      features: ["Online storefront & website builder", "Product catalog & inventory", "POS & M-Pesa/Card checkout", "Order & delivery management"],
    };
  }

  /**
   * Generates a clean URL-safe slug from a store name.
   */
  public static slugify(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);
  }

  /**
   * Extracts store details (name, category, contact, currency, location) from natural language.
   */
  public static parseDraftFromPrompt(prompt: string, context: MascotContext): StoreCreationDraft {
    const vertical = this.inferVertical(prompt);
    const nameMatch = prompt.match(/(?:called|named|store name(?:\s+is)?)\s+["']?([A-Za-z0-9\s&'\-]{2,45})["']?(?:\s+(?:in|selling|for|with|at)|[.!?]|$)/i);
    const emailMatch = prompt.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const phoneMatch = prompt.match(/(?:\+?254|0)\d{9}/);
    const currencyMatch = prompt.match(/\b(KES|USD|UGX|TZS|EUR|GBP)\b/i);

    const name = nameMatch?.[1]?.trim();
    return {
      name,
      slug: name ? this.slugify(name) : undefined,
      category: vertical.category,
      verticalFamily: vertical.family,
      description: prompt.trim(),
      contactEmail: emailMatch?.[0] || context.userEmail || undefined,
      contactPhone: phoneMatch?.[0] || undefined,
      currency: currencyMatch ? currencyMatch[1].toUpperCase() : "KES",
      features: vertical.features,
    };
  }

  /**
   * Step 1 (Guided / Progressive Collection or Confirmation Card):
   * If store name is missing, asks only for the missing name & confirms vertical.
   * If name is provided, checks slug collision and returns an explicit confirmation ActionCard.
   */
  public static async prepareStoreCreation(params: {
    prompt: string;
    entities: Record<string, any>;
    context: MascotContext;
  }): Promise<MascotExecutionResult> {
    const { prompt, entities, context } = params;
    const draft = this.parseDraftFromPrompt(prompt, context);
    const resolvedName = (entities.storeName || entities.name || draft.name || "").trim();
    const resolvedCategory = entities.category || draft.category;
    const resolvedCurrency = entities.currency || draft.currency || "KES";
    const resolvedEmail = entities.contactEmail || draft.contactEmail || context.userEmail;

    const sampleDefaults = getCategoryDefaultData(resolvedCategory);

    // Progressive slot-filling: if we don't have a store name yet, ask concisely without dumping forms
    if (!resolvedName) {
      const existingNote =
        context.companyId && context.companyId !== "onboarding" && context.companyId !== "platform"
          ? `I see you currently manage **${context.companyName}**. `
          : "";

      const summary =
        `${existingNote}Let's set up your **${resolvedCategory}** (${draft.verticalFamily}) on SalesmanPro.\n\n` +
        `This setup includes:\n` +
        draft.features.map((f) => `- ${f}`).join("\n") +
        `\n\n**What would you like to name your store?** (You can also include your city or phone number if you'd like.)`;

      return {
        success: true,
        summary,
        data: {
          stage: "AWAITING_STORE_NAME",
          draft: { ...draft, category: resolvedCategory, currency: resolvedCurrency },
          blueprintPreview: {
            suggestedTagline: sampleDefaults?.tagline,
            currency: resolvedCurrency,
          },
        },
        deepLinks: [
          { label: "Open Store Setup Wizard", href: "/stores/create" },
        ],
      };
    }

    // Check slug availability & avoid collisions
    let candidateSlug = this.slugify(entities.slug || resolvedName) || `store-${Date.now().toString().slice(-5)}`;
    try {
      const existing = await prisma.company.findUnique({
        where: { slug: candidateSlug },
        select: { id: true, name: true },
      });
      if (existing) {
        candidateSlug = `${candidateSlug}-${Math.random().toString(36).slice(2, 5)}`;
      }
    } catch {
      // Proceed with candidateSlug if lookup unavailable in test mock
    }

    const payload = {
      name: resolvedName,
      slug: candidateSlug,
      category: resolvedCategory,
      description: sampleDefaults?.description || draft.description || `${resolvedName} — ${resolvedCategory} on SalesmanPro.`,
      contactEmail: resolvedEmail,
      contactPhone: entities.contactPhone || draft.contactPhone || "",
      currency: resolvedCurrency,
      hasWebsite: true,
    };

    const actionCard: MascotActionCard = {
      id: `card_create_store_${Date.now()}`,
      capabilityId: "onboarding:create_store",
      title: `Create Store: ${resolvedName}`,
      description: `Category: ${resolvedCategory} | URL: /site/${candidateSlug} | Currency: ${resolvedCurrency}`,
      riskLevel: "SENSITIVE_WRITE",
      requiresApproval: true,
      status: "pending_approval",
      payload,
      primaryActionLabel: "Confirm & Create Store",
      cancelActionLabel: "Cancel",
    };

    return {
      success: true,
      requiresApproval: true,
      actionCard,
      summary:
        `I've prepared your **${resolvedCategory}** setup:\n\n` +
        `- **Store Name:** ${resolvedName}\n` +
        `- **Category:** ${resolvedCategory}\n` +
        `- **Storefront URL:** \`/site/${candidateSlug}\`\n` +
        `- **Currency:** ${resolvedCurrency}\n` +
        `- **Contact Email:** ${resolvedEmail}\n\n` +
        `Review the details below and click **Confirm & Create Store** to launch it.`,
      data: { stage: "AWAITING_CONFIRMATION", payload },
    };
  }

  /**
   * Step 2 (Verified Execution after explicit user confirmation):
   * Idempotently creates the company in Prisma, promotes user to ADMIN, grants welcome AI credits,
   * and returns the verified storefront & admin URLs + next onboarding steps.
   */
  public static async executeStoreCreation(params: {
    entities: Record<string, any>;
    context: MascotContext;
  }): Promise<MascotExecutionResult> {
    const { entities, context } = params;
    const name = String(entities.name || entities.storeName || "").trim();
    if (!name) {
      return {
        success: false,
        summary: "Please provide a store name before creating the store.",
        error: "Missing store name",
      };
    }

    const category = String(entities.category || "E-commerce");
    let slug = this.slugify(entities.slug || name) || `store-${Date.now().toString().slice(-5)}`;

    // Duplicate prevention: check if user already created a store with the exact same name/slug
    const duplicate = await prisma.company
      .findFirst({
        where: {
          userId: context.userId,
          OR: [{ slug }, { name: { equals: name, mode: "insensitive" } }],
        },
        select: { id: true, name: true, slug: true, category: true },
      })
      .catch(() => null);

    if (duplicate) {
      return {
        success: true,
        summary:
          `Your store **${duplicate.name}** already exists (no duplicate was created).\n\n` +
          `- **Storefront URL:** \`/site/${duplicate.slug}\`\n` +
          `- **Admin Dashboard:** \`/admin/${duplicate.slug}\`\n\n` +
          `Would you like to add your first products, configure M-Pesa/Card payments, or customize the website?`,
        deepLinks: [
          { label: "Open Store Dashboard", href: `/admin/${duplicate.slug}` },
          { label: "View Storefront", href: `/site/${duplicate.slug}` },
        ],
        data: { company: duplicate, deduplicated: true },
      };
    }

    // Slug collision guard across platform
    const slugTaken = await prisma.company
      .findUnique({ where: { slug }, select: { id: true } })
      .catch(() => null);
    if (slugTaken) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const newCompany = await prisma.company.create({
      data: {
        name,
        slug,
        category,
        description: entities.description || `${name} — ${category} powered by SalesmanPro.`,
        contactEmail: entities.contactEmail || context.userEmail,
        contactPhone: entities.contactPhone || "",
        currency: entities.currency || "KES",
        hasWebsite: true,
        storeOrigin: category.toLowerCase().includes("ghuba") ? "GHUBA" : "SALESMANPRO",
        user: { connect: { id: context.userId } },
      } as any,
    });

    // Safely promote standard users to ADMIN while preserving SUPER_ADMIN / GHUBA_ADMIN
    try {
      const { resolvePostStoreCreationRole } = await import("@/lib/stores/store-domain");
      const existingUser = await prisma.user.findUnique({
        where: { id: context.userId },
        select: { role: true, companyId: true },
      });
      const promotedRole = resolvePostStoreCreationRole(existingUser?.role);
      const userUpdateData: Record<string, any> = {};
      if (promotedRole) {
        userUpdateData.role = promotedRole;
      }
      if (context.companyId === "onboarding" && !existingUser?.companyId) {
        userUpdateData.companyId = newCompany.id;
      }
      if (Object.keys(userUpdateData).length > 0) {
        await prisma.user.update({
          where: { id: context.userId },
          data: userUpdateData,
        });
      }
    } catch {
      // Non-fatal
    }

    // Grant introductory AI credits
    const welcome = await creditLedger
      .grantWelcomeCredits({ companyId: newCompany.id, userId: context.userId })
      .catch(() => ({ granted: false, amount: 0, balance: 0 }));

    const nextSteps = [
      "Add your first products or services",
      "Configure M-Pesa / Card payment methods",
      "Set up delivery zones & fees",
      "Customize and publish your website",
    ];

    return {
      success: true,
      summary:
        `### Store Created: ${newCompany.name}\n\n` +
        `- **Category:** ${newCompany.category}\n` +
        `- **Storefront URL:** \`/site/${newCompany.slug}\`\n` +
        `- **Admin Dashboard:** \`/admin/${newCompany.slug}\`\n` +
        (welcome.granted ? `- **Welcome AI Credits:** ${welcome.amount} credits added\n` : "") +
        `\n**Suggested Next Steps:**\n` +
        nextSteps.map((s, i) => `${i + 1}. ${s}`).join("\n") +
        `\n\nWhich of these would you like to start with?`,
      deepLinks: [
        { label: "Open Store Dashboard", href: `/admin/${newCompany.slug}` },
        { label: "Preview Storefront", href: `/site/${newCompany.slug}` },
        { label: "Customize Website", href: `/admin/${newCompany.slug}/website-builder` },
      ],
      data: { company: newCompany, welcomeCredits: welcome },
    };
  }
}
