/**
 * lib/ai/mascot/contextResolver.ts
 *
 * Context & Scope Resolver for the SalesmanPro AI Mascot.
 * Enforces strict multi-tenant boundaries, prevents unauthorized scope crossing,
 * derives enabled modules from CATEGORY_MENUS, and computes real-time credits.
 */

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { MascotContext, MascotCapability } from "./types";
import { MascotCapabilityRegistry } from "./capabilityRegistry";
import { MascotSettingsService } from "./settingsService";
import { creditLedger } from "@/lib/ai/creditLedger";
import { canAccessCompanyAdmin, isConsumerOnlyAccount, normalizeRole } from "@/lib/auth/authorization";
import { getCategoryMenus } from "@/constant/CATEGORY_MENUS";
import { isUnset } from "@/lib/isUnset";

export class MascotAccessDeniedError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 403
  ) {
    super(message);
    this.name = "MascotAccessDeniedError";
  }
}

export class MascotContextResolver {
  /**
   * Authoritatively resolves the full MascotContext for an active session.
   * Throws if unauthenticated, tenant-isolated, or consumer-only.
   */
  public static async resolveContext(params: {
    req?: Request;
    companyId?: string;
    currentPath?: string;
  }): Promise<{
    context: MascotContext;
    authorizedCapabilities: MascotCapability[];
    suggestedActions: string[];
  }> {
    const session = (await getServerSession(authOptions as any)) as {
      user?: {
        id?: string;
        email?: string | null;
        name?: string | null;
        role?: string | null;
      };
    } | null;

    if (!session?.user?.id || !session?.user?.email) {
      throw new Error("Authentication required to access SalesmanPro AI Mascot.");
    }

    // 1. Fetch user record with company relations
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        companyId: true,
        isActive: true,
        emailVerified: true,
      },
    });

    if (!user || user.isActive === false) {
      throw new Error("User account is inactive or disabled.");
    }

    const normUserRole = normalizeRole(user.role);

    // 2. Strict isolation: Consumer-only / marketplace public users are NEVER granted mascot access!
    if (isConsumerOnlyAccount({ id: user.id, role: user.role, companyId: user.companyId })) {
      throw new Error("Marketplace consumers and public buyers are not authorized to use the SalesmanPro business mascot.");
    }

    const isSuperAdmin = normUserRole === "SUPER_ADMIN";

    // 3. Resolve Company / Store Tenant Scope
    let targetCompanyId = params.companyId || user.companyId;

    // If companyId was explicitly requested via params or query, verify authorization
    if (params.companyId && params.companyId !== user.companyId && !isSuperAdmin) {
      const staff = await prisma.staffProfile.findUnique({
        where: { userId: user.id },
        select: { companyId: true },
      });

      const company = await prisma.company.findUnique({
        where: { id: params.companyId },
        select: { id: true, userId: true },
      });

      const hasAccess = company && canAccessCompanyAdmin({
        user: {
          id: user.id,
          role: user.role,
          companyId: user.companyId,
          emailVerified: user.emailVerified,
          isActive: user.isActive,
        },
        company: { id: company.id, userId: company.userId },
        staffCompanyId: staff?.companyId,
      });

      if (!hasAccess) {
        throw new Error("Access denied: You do not have permission to access the requested store's AI assistant.");
      }

      targetCompanyId = params.companyId;
    }

    // If still no companyId, find any company owned by user
    if (!targetCompanyId) {
      const ownedCompany = await prisma.company.findFirst({
        where: { userId: user.id, AND: isUnset("deletedAt") },
        select: { id: true },
      });
      if (ownedCompany) {
        targetCompanyId = ownedCompany.id;
      }
    }

    const isOnboardingScope = !targetCompanyId && !isSuperAdmin;

    if (params.req) {
      const { evaluateRouteAccess } = await import("@/lib/route-access/evaluator");
      const reqUrl = new URL(params.req.url);
      const decision = await evaluateRouteAccess({
        pathname: reqUrl.pathname,
        httpMethod: params.req.method || "POST",
        requiredFeatureFlag: "ai.mascot",
        user: {
          id: user.id,
          email: user.email,
          role: user.role || "USER",
          companyId: user.companyId,
          isActive: user.isActive,
          emailVerified: user.emailVerified,
        },
        authoritativeCompanyId: targetCompanyId || null,
        unverifiedCompanyId: params.companyId || null,
      });
      if (!decision.allowed) {
        throw new MascotAccessDeniedError(decision.code, decision.publicMessage, decision.httpStatus);
      }
    }

    // 4. Load Company Details, Category & Active Subscription Plan
    let company: {
      id: string;
      name: string;
      slug: string;
      category: string | null;
      variant: string | null;
      subscriptionCompanies?: Array<{ status: string; plan?: { name?: string } | null }>;
    } | null = null;

    if (targetCompanyId) {
      company = await prisma.company.findUnique({
        where: { id: targetCompanyId },
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
          variant: true,
          subscriptionCompanies: {
            where: { status: { in: ["ACTIVE", "TRIALING"] } },
            select: { status: true, plan: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      });
    }

    const storeCategory = isOnboardingScope
      ? "Onboarding"
      : company?.category || "E-commerce";
    const storeVariant = company?.variant || "Standard";
    const storeName = isOnboardingScope
      ? "New Store Setup"
      : company?.name || (isSuperAdmin ? "SalesmanPro Platform" : "Store");
    const storeSlug = isOnboardingScope
      ? "onboarding"
      : company?.slug || (isSuperAdmin ? "platform" : "store");
    const subscriptionTier =
      company?.subscriptionCompanies?.[0]?.plan?.name ||
      (isOnboardingScope ? "First Store Free Onboarding" : isSuperAdmin ? "Enterprise Platform" : "Ghuba Starter");

    // 5. Query Real-Time Credit Balance (with enterprise allocation for Super Admin platform scope)
    const aiCreditBalance = targetCompanyId
      ? await creditLedger.getBalance(targetCompanyId)
      : (isSuperAdmin ? 999999 : 0);

    // 6. Fetch Mascot Store Settings
    const settings = targetCompanyId
      ? await MascotSettingsService.getSettings(targetCompanyId)
      : { enabled: true, moduleToggles: {} as any, roleRestrictions: {} as any };

    // 7. Derive Enabled Modules
    const enabledModules = this.deriveEnabledModules(storeCategory);

    // 8. Build Authoritative MascotContext
    const context: MascotContext = {
      userId: user.id,
      userEmail: user.email,
      userName: user.name || "Authorized User",
      userRole: normUserRole,
      companyId: targetCompanyId || (isOnboardingScope ? "onboarding" : "platform"),
      companyName: storeName,
      storeSlug,
      storeCategory,
      storeVariant,
      currentPath: params.currentPath || (isOnboardingScope ? "/stores/create" : `/admin/${storeSlug}`),
      enabledModules,
      aiCreditBalance,
      mascotEnabled: settings.enabled,
      isSuperAdmin,
      isPlatformScope: isSuperAdmin && !targetCompanyId,
      isOnboardingScope,
      subscriptionTier,
    };

    // 9. Compute Authorized Capabilities for this user, category, and role
    const authorizedCapabilities = MascotCapabilityRegistry.getAuthorizedCapabilities({
      userRole: normUserRole,
      storeCategory,
      enabledModules,
      isSuperAdmin,
      moduleToggles: settings.moduleToggles,
      roleRestrictions: settings.roleRestrictions,
    });

    // 10. Generate Context-Aware Suggested Actions
    const suggestedActions = this.computeSuggestedActions(
      context.currentPath,
      storeCategory,
      authorizedCapabilities,
    );

    return {
      context,
      authorizedCapabilities,
      suggestedActions,
    };
  }

  /**
   * Maps store category across all 80 CATEGORY_MENUS verticals to enabled business modules.
   */
  public static deriveEnabledModules(category: string): string[] {
    const c = (category || "").toLowerCase();

    if (c === "onboarding") {
      return ["onboarding", "navigation", "website", "system"];
    }

    const sharedModules = ["onboarding", "navigation", "system"];

    const baseRetailModules = [
      "products",
      "inventory",
      "orders",
      "pricing",
      "finance",
      "messaging",
      "marketing",
      "staff",
      "website",
      "integrations",
      "commerce",
      "customers",
      "workforce",
      "creative",
      "bookings",
      "reporting",
      ...sharedModules,
    ];

    if (
      c.includes("school") ||
      c.includes("tutor") ||
      c.includes("education") ||
      c.includes("student") ||
      c.includes("course") ||
      c.includes("training") ||
      c.includes("lecturer") ||
      c.includes("teacher") ||
      c.includes("pupil")
    ) {
      return ["education", "lms", "finance", "messaging", "staff", "website", "workforce", "creative", ...sharedModules];
    }

    if (c.includes("restaurant") || c.includes("food") || c.includes("cake") || c.includes("cafe") || c.includes("bakery")) {
      return [...baseRetailModules, "restaurant"];
    }

    if (c.includes("property") || c.includes("real estate") || c.includes("realty")) {
      return ["property", "finance", "messaging", "marketing", "staff", "website", "workforce", "creative", "bookings", ...sharedModules];
    }

    if (c.includes("logistics") || c.includes("transport") || c.includes("delivery") || c.includes("driver") || c.includes("courier")) {
      return ["logistics", "orders", "commerce", "finance", "messaging", "staff", "website", "workforce", ...sharedModules];
    }

    if (c.includes("clinic") || c.includes("health") || c.includes("medical") || c.includes("dental")) {
      return ["service", "bookings", "finance", "messaging", "staff", "website", "workforce", ...sharedModules];
    }

    if (c.includes("event") || c.includes("ticket")) {
      return ["events", "orders", "finance", "messaging", "marketing", "staff", "website", "workforce", "creative", ...sharedModules];
    }

    if (c.includes("nonprofit") || c.includes("community") || c.includes("charity")) {
      return ["nonprofit", "events", "finance", "messaging", "marketing", "website", "workforce", ...sharedModules];
    }

    if (
      c.includes("service") ||
      c.includes("booking") ||
      c.includes("appointment") ||
      c.includes("salon") ||
      c.includes("barber") ||
      c.includes("spa") ||
      c.includes("dry clean") ||
      c.includes("dryclean") ||
      c.includes("cleaning") ||
      c.includes("automotive") ||
      c.includes("consult") ||
      c.includes("coach") ||
      c.includes("speaking") ||
      c.includes("fitness") ||
      c.includes("wellness") ||
      c.includes("security") ||
      c.includes("finance & legal")
    ) {
      return ["service", "bookings", "finance", "messaging", "marketing", "staff", "website", "workforce", "creative", ...sharedModules];
    }

    // Default retail / e-commerce / marketplace
    return [...baseRetailModules, "marketplace"];
  }

  /**
   * Resolves verified dashboard navigation routes directly from CATEGORY_MENUS for a store vertical.
   */
  public static resolveVerifiedNavigationRoutes(
    storeCategory: string,
    storeSlug: string,
    subscriptionTier = "Ghuba Enterprise",
  ): Array<{ label: string; href: string; minTier?: string }> {
    try {
      const menus = getCategoryMenus(storeSlug || "store", "ADMIN", subscriptionTier, true);
      const exactKey =
        Object.keys(menus).find((k) => k.toLowerCase() === (storeCategory || "").toLowerCase()) ||
        Object.keys(menus).find((k) => (storeCategory || "").toLowerCase().includes(k.toLowerCase())) ||
        "E-commerce";
      const items = menus[exactKey] || menus["E-commerce"] || [];
      const flat: Array<{ label: string; href: string; minTier?: string }> = [];
      for (const item of items) {
        if (item.href) flat.push({ label: item.label, href: item.href, minTier: item.minTier });
        if (Array.isArray(item.subItems)) {
          for (const sub of item.subItems) {
            if (sub.href) flat.push({ label: `${item.label} → ${sub.label}`, href: sub.href, minTier: sub.minTier });
          }
        }
      }
      return flat;
    } catch {
      return [
        { label: "Dashboard", href: `/admin/${storeSlug}` },
        { label: "Settings", href: `/admin/${storeSlug}/settings` },
      ];
    }
  }

  /**
   * Computes contextual suggested prompt cards based on user's current dashboard route.
   */
  private static computeSuggestedActions(
    currentPath: string,
    category: string,
    authorizedCaps: MascotCapability[],
  ): string[] {
    const path = (currentPath || "").toLowerCase();
    const suggestions: string[] = [];

    // Filter helper
    const hasCap = (id: string) => authorizedCaps.some((c) => c.id === id || c.capability === id);

    if (path.includes("website-builder") || path.includes("website") || path.includes("site-builder")) {
      if (hasCap("website:view_config")) {
        suggestions.push("What theme is currently active on my store?");
        suggestions.push("Show my website pages and sections");
      }
      if (hasCap("website:update_section")) {
        suggestions.push("Update my homepage hero headline");
      }
      if (hasCap("website:update_theme")) {
        suggestions.push("Suggest theme color palette for this store");
      }
      if (hasCap("website:publish_website")) {
        suggestions.push("Publish all website builder changes live");
      }
    } else if (path.includes("inventory") || path.includes("stock")) {
      if (hasCap("inventory:check_stock_levels")) {
        suggestions.push("Which products are low in stock?");
        suggestions.push("What items should I reorder today?");
      }
      if (hasCap("products:create_product")) {
        suggestions.push("Add a new product to inventory");
      }
    } else if (path.includes("product") || path.includes("catalog")) {
      if (hasCap("pricing:bulk_price_adjustment")) {
        suggestions.push("Adjust pricing for this category");
      }
      if (hasCap("marketplace:publish_listings")) {
        suggestions.push("Check products not yet listed on Ghuba");
      }
      if (hasCap("products:create_product")) {
        suggestions.push("Add new product with specifications");
      }
    } else if (path.includes("order") || path.includes("sales") || path.includes("pos")) {
      if (hasCap("orders:view_orders")) {
        suggestions.push("Show today's sales and order count");
        suggestions.push("Find unfulfilled or delayed orders");
      }
      if (hasCap("finance:prepare_invoice")) {
        suggestions.push("Prepare customer invoice");
      }
    } else if (path.includes("finance") || path.includes("revenue") || path.includes("report")) {
      if (hasCap("finance:view_business_report")) {
        suggestions.push("Explain this month's revenue performance");
        suggestions.push("Compare sales to previous period");
      }
      if (hasCap("finance:record_expense")) {
        suggestions.push("Log store operating expense");
      }
    } else if (path.includes("student") || path.includes("school") || path.includes("class")) {
      if (hasCap("education:view_student_records")) {
        suggestions.push("Show students needing academic follow up");
        suggestions.push("Check class attendance report");
      }
      if (hasCap("education:generate_student_report")) {
        suggestions.push("Generate term report cards for class");
      }
    } else if (path.includes("marketing") || path.includes("campaign") || path.includes("ad")) {
      if (hasCap("marketing:plan_ad_campaign")) {
        suggestions.push("Plan marketing campaign for new products");
      }
      if (hasCap("marketing:create_social_post")) {
        suggestions.push("Draft Facebook & Instagram posts");
      }
    } else {
      // General Dashboard Home suggestions
      if (hasCap("finance:view_business_report")) {
        suggestions.push("How did our store perform this month?");
      }
      if (hasCap("inventory:check_stock_levels")) {
        suggestions.push("Check low stock alerts");
      }
      if (hasCap("orders:view_orders")) {
        suggestions.push("Show today's order summary");
      }
      if (hasCap("marketing:create_social_post")) {
        suggestions.push("Draft today's promotional social post");
      }
    }

    return suggestions.slice(0, 4);
  }
}
