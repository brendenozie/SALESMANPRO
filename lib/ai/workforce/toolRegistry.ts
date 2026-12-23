/**
 * lib/ai/workforce/toolRegistry.ts
 *
 * Central Authoritative Tool Registry for the 3-Tier AI Workforce.
 * Bounded by strict Zod schema validation, multi-tenant access checks,
 * explicit permission tiers, and human-approval gates.
 *
 * Architecture Rule: AI NEVER writes raw database queries directly.
 * All tools call authoritative domain services and return sanitized summaries.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import {
  WorkforceTool,
  WorkforceToolResult,
  WorkforceExecutionContext,
  AgentWorkforceLevel,
  AgentPermissionLevel,
} from "./types";
import { PromptDefense } from "./promptDefense";
import { isUnset } from "@/lib/isUnset";

/**
 * Lightweight Redis cache wrapper for read-heavy store audit tools (default 60s TTL).
 * Lazy-imports Redis so importing toolRegistry never opens sockets during unit tests or builds,
 * and gracefully bypasses cache if Redis is unavailable.
 */
async function withToolCache<T>(
  cacheKey: string,
  ttlSeconds: number,
  compute: () => Promise<T>,
): Promise<T> {
  let redisClient: any = null;
  try {
    const mod = await import("@/lib/redis");
    redisClient = mod.default;
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as T;
    }
  } catch {
    // Non-fatal: fall through to live DB query
  }

  const fresh = await compute();

  if (redisClient) {
    try {
      await redisClient.set(cacheKey, JSON.stringify(fresh), "EX", ttlSeconds);
    } catch {
      // Non-fatal: cache write failure does not affect tool result
    }
  }

  return fresh;
}

function isPermissionSufficient(
  agentPerm: AgentPermissionLevel,
  toolRequired: AgentPermissionLevel,
): boolean {
  if (agentPerm === AgentPermissionLevel.EXECUTE) return true;
  if (agentPerm === AgentPermissionLevel.READ) {
    return toolRequired === AgentPermissionLevel.READ;
  }
  // RECOMMEND and HUMAN_APPROVAL_REQUIRED may invoke READ, RECOMMEND, and HITL-gated tools
  // (which cannot mutate live state without human approval), but NOT unapproved EXECUTE tools.
  return (
    toolRequired === AgentPermissionLevel.READ ||
    toolRequired === AgentPermissionLevel.RECOMMEND ||
    toolRequired === AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED
  );
}

export class WorkforceToolRegistry {
  private static tools: Map<string, WorkforceTool> = new Map();

  public static registerTool(tool: WorkforceTool) {
    this.tools.set(tool.name, tool);
  }

  public static getTool(name: string): WorkforceTool | undefined {
    return this.tools.get(name);
  }

  public static listToolsForAgent(
    level: AgentWorkforceLevel,
    permission: AgentPermissionLevel,
    allowedToolNames: string[],
  ): WorkforceTool[] {
    return Array.from(this.tools.values()).filter((t) => {
      // Must match level scope
      if (!t.levelScope.includes(level)) return false;
      // Must satisfy agent permission hierarchy
      if (!isPermissionSufficient(permission, t.permissionRequired)) return false;
      // Must be within allowed tool list
      if (!allowedToolNames.includes(t.name) && !allowedToolNames.includes("*")) return false;
      return true;
    });
  }

  public static async executeTool(
    toolName: string,
    rawArgs: any,
    context: WorkforceExecutionContext,
  ): Promise<WorkforceToolResult> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      return { success: false, error: `Tool '${toolName}' not found in workforce registry.` };
    }

    // 1. Level scope authorization
    if (!tool.levelScope.includes(context.level)) {
      return {
        success: false,
        error: `Tool '${toolName}' is not authorized for workforce level ${context.level}.`,
      };
    }

    // 1b. Agent allowedTools whitelist enforcement (P0)
    if (
      Array.isArray(context.allowedTools) &&
      !context.allowedTools.includes("*") &&
      !context.allowedTools.includes(toolName)
    ) {
      return {
        success: false,
        error: `Tool '${toolName}' is not allowed for agent '${context.agentKey || "unknown"}'.`,
      };
    }

    // 1c. Agent permissionLevel hierarchy enforcement (P0)
    if (context.permissionLevel && !isPermissionSufficient(context.permissionLevel, tool.permissionRequired)) {
      return {
        success: false,
        error: `Agent permission level '${context.permissionLevel}' is not permitted to invoke tool '${toolName}' (requires '${tool.permissionRequired}').`,
      };
    }

    // 2. Tenant isolation assertion for Store level tools
    if (tool.levelScope.includes(AgentWorkforceLevel.STORE) && !context.companyId) {
      return {
        success: false,
        error: `Tool '${toolName}' requires a valid store companyId context.`,
      };
    }

    // 2b. Role-based access check if tool defines allowedRoles (P1.1)
    if (
      Array.isArray(tool.allowedRoles) &&
      tool.allowedRoles.length > 0 &&
      context.userRole &&
      !context.isSuperAdmin
    ) {
      const normalizedRole = String(context.userRole).toUpperCase();
      if (!tool.allowedRoles.map((r) => r.toUpperCase()).includes(normalizedRole)) {
        return {
          success: false,
          error: `Role '${context.userRole}' is not permitted to invoke tool '${toolName}'. Allowed roles: ${tool.allowedRoles.join(", ")}`,
        };
      }
    }

    // 2c. Zod runtime input schema validation if tool defines inputSchema (P1.1)
    let validatedArgs = rawArgs || {};
    if (tool.inputSchema && typeof tool.inputSchema.safeParse === "function") {
      const parsed = tool.inputSchema.safeParse(validatedArgs);
      if (!parsed.success) {
        return {
          success: false,
          error: `Invalid input arguments for tool '${toolName}': ${parsed.error.issues
            .map((i: any) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")}`,
        };
      }
      validatedArgs = parsed.data;
    }

    // 3. Safe execution (approval-gated tools prepare draft + rich approvalPayload without live dispatch)
    try {
      const result = await tool.execute(validatedArgs, context);

      // Fail-safe HITL enforcement: if tool mandates approval, ensure requiresApproval is always set
      if (tool.requiresApproval && result.success && !result.requiresApproval) {
        return {
          ...result,
          requiresApproval: true,
          approvalPayload: result.approvalPayload || {
            actionType: tool.name,
            title: `Approval Required: ${tool.description}`,
            description: `Agent requested execution of ${tool.name}`,
            proposedAction: { ...validatedArgs, companyId: context.companyId },
          },
          summaryForAgent:
            result.summaryForAgent ||
            `Action '${toolName}' requires human authorization before executing. An approval ticket has been submitted to the inbox.`,
        };
      }

      return result;
    } catch (err: any) {
      console.error(`[WORKFORCE_TOOL_ERROR: ${toolName}]`, err);
      return {
        success: false,
        error: err.message || `Execution of tool '${toolName}' failed.`,
      };
    }
  }
}

// ============================================================================
// REGISTER STORE LEVEL TOOLS
// ============================================================================

// 1. searchCatalog
WorkforceToolRegistry.registerTool({
  name: "searchCatalog",
  description: "Search products in the store's authoritative catalog with inventory and pricing.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    query: z.string().optional(),
    category: z.string().optional(),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  parameters: {
    query: "string (optional search keyword, title or brand)",
    category: "string (optional category filter)",
    limit: "number (optional, default 6, max 20)",
  },
  execute: async (args, context) => {
    const { query = "", category, limit = 6 } = args;
    const products = await prisma.product.findMany({
      where: {
        companyId: context.companyId!,
        ...(query
          ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { description: { contains: query, mode: "insensitive" } },
              { brand: { contains: query, mode: "insensitive" } },
            ],
          }
          : {}),
        ...(category ? { category: { contains: category, mode: "insensitive" } } : {}),
      },
      take: Math.min(limit, 20),
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        finalPrice: true,
        quantity: true,
        isAvailable: true,
        category: true,
        brand: true,
        description: true,
      },
    });

    return {
      success: true,
      data: { count: products.length, products },
      summaryForAgent: `Found ${products.length} matching products in catalog: ${products
        .map((p) => `${p.name} (KES ${p.finalPrice || p.sellingPrice}, Stock: ${p.quantity})`)
        .join("; ")}`,
    };
  },
});

// 2. checkInventoryLevels
WorkforceToolRegistry.registerTool({
  name: "checkInventoryLevels",
  description: "Identify low-stock, out-of-stock, and excess products across the store.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    lowStockThreshold: z.number().int().min(0).max(1000).optional(),
  }),
  parameters: {
    lowStockThreshold: "number (optional, default 5)",
  },
  execute: async (args, context) => {
    const threshold = args.lowStockThreshold || 5;
    const lowStockProducts = await prisma.product.findMany({
      where: {
        companyId: context.companyId!,
        quantity: { lte: threshold, gt: 0 },
      },
      select: { id: true, name: true, quantity: true, sellingPrice: true },
      take: 15,
    });

    const outOfStockProducts = await prisma.product.findMany({
      where: {
        companyId: context.companyId!,
        quantity: { lte: 0 },
      },
      select: { id: true, name: true, quantity: true, sellingPrice: true },
      take: 10,
    });

    return {
      success: true,
      data: {
        lowStockCount: lowStockProducts.length,
        outOfStockCount: outOfStockProducts.length,
        lowStockProducts,
        outOfStockProducts,
      },
      summaryForAgent: `Store Inventory Audit: ${lowStockProducts.length} items low in stock (<= ${threshold}), ${outOfStockProducts.length} items completely out of stock.`,
    };
  },
});

// 3. getStoreOperationalSummary
WorkforceToolRegistry.registerTool({
  name: "getStoreOperationalSummary",
  description: "Authoritative business summary: today's sales, pending orders, low stock, and open inquiries.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async (_, context) => {
    return withToolCache(`wf:store_summary:${context.companyId!}`, 60, async () => {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const [todayOrders, pendingOrders, lowStockCount, company] = await Promise.all([
        prisma.customerOrder.findMany({
          where: {
            companyId: context.companyId!,
            createdAt: { gte: todayStart },
          },
          select: { id: true, totalPrice: true, totalFinalPrice: true, status: true, paymentStatus: true },
        }),
        prisma.customerOrder.count({
          where: {
            companyId: context.companyId!,
            status: { in: ["PENDING", "PROCESSING"] },
          },
        }),
        prisma.product.count({
          where: {
            companyId: context.companyId!,
            quantity: { lte: 5 },
          },
        }),
        prisma.company.findUnique({
          where: { id: context.companyId! },
          select: { name: true, currency: true, aiCreditBalance: true },
        }),
      ]);

      const totalSalesToday = todayOrders.reduce(
        (sum, o) => sum + (o.totalFinalPrice || o.totalPrice || 0),
        0,
      );

      return {
        success: true,
        data: {
          storeName: company?.name,
          currency: company?.currency || "KES",
          aiCreditBalance: company?.aiCreditBalance || 0,
          todayOrderCount: todayOrders.length,
          todaySalesTotal: totalSalesToday,
          pendingOrdersCount: pendingOrders,
          lowStockItemsCount: lowStockCount,
        },
        summaryForAgent: `Today's Business Summary for ${company?.name}: Sales Total ${company?.currency || "KES"} ${totalSalesToday.toLocaleString()} across ${todayOrders.length} orders. Pending orders: ${pendingOrders}. Low stock products: ${lowStockCount}.`,
      };
    });
  },
});

// 4. lookupOrders
WorkforceToolRegistry.registerTool({
  name: "lookupOrders",
  description: "Lookup customer orders by order ID, phone number, or status.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    orderId: z.string().optional(),
    phone: z.string().optional(),
    status: z.string().optional(),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  parameters: {
    orderId: "optional string",
    phone: "optional string",
    status: "optional string (PENDING, DELIVERED, etc.)",
    limit: "optional number (default 5)",
  },
  execute: async (args, context) => {
    const { orderId, phone, status, limit = 5 } = args;
    const orders = await prisma.customerOrder.findMany({
      where: {
        companyId: context.companyId!,
        ...(orderId ? { id: orderId } : {}),
        ...(phone ? { phone: { contains: phone } } : {}),
        ...(status ? { status: status as any } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 10),
      include: {
        items: {
          select: { quantity: true, price: true, totalPrice: true, product: { select: { name: true } } },
        },
      },
    });

    return {
      success: true,
      data: { count: orders.length, orders },
      summaryForAgent: `Found ${orders.length} order(s): ${orders
        .map(
          (o) =>
            `Order #${o.id.slice(-6)} - Status: ${o.status}, Total: KES ${o.totalFinalPrice || o.totalPrice}, Items: ${o.items.length}`,
        )
        .join("; ")}`,
    };
  },
});

// 5. getCustomerInsights
WorkforceToolRegistry.registerTool({
  name: "getCustomerInsights",
  description: "Analyze customer repeat purchases, VIP buyers, and dormant accounts.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    dormantDays: z.number().int().min(1).max(365).optional(),
  }),
  parameters: {
    dormantDays: "optional number (default 45)",
  },
  execute: async (args, context) => {
    const dormantDays = args.dormantDays || 45;
    const cutoffDate = new Date(Date.now() - dormantDays * 24 * 60 * 60 * 1000);

    const repeatOrders = await prisma.customerOrder.groupBy({
      by: ["phone"],
      where: {
        companyId: context.companyId!,
        phone: { not: null },
      },
      _count: { id: true },
      _sum: { totalPrice: true },
      having: { id: { _count: { gt: 1 } } },
      orderBy: { _count: { id: "desc" } },
      take: 10,
    });

    const dormantOrders = await prisma.customerOrder.findMany({
      where: {
        companyId: context.companyId!,
        createdAt: { lte: cutoffDate },
      },
      select: { phone: true, name: true, createdAt: true, totalPrice: true },
      distinct: ["phone"],
      take: 10,
    });

    return {
      success: true,
      data: {
        repeatCustomerCount: repeatOrders.length,
        sampleRepeatCustomers: repeatOrders.map((r) => ({
          phone: r.phone ? `${r.phone.slice(0, 4)}***${r.phone.slice(-3)}` : "Unknown",
          ordersCount: r._count.id,
          totalSpent: r._sum.totalPrice,
        })),
        dormantCustomerCount: dormantOrders.length,
      },
      summaryForAgent: `Customer Retention Analysis: ${repeatOrders.length} high-frequency repeat customers found. ${dormantOrders.length} dormant accounts have not placed an order in over ${dormantDays} days.`,
    };
  },
});

// 6. draftMarketingCampaign
WorkforceToolRegistry.registerTool({
  name: "draftMarketingCampaign",
  description: "Draft a coordinated multi-channel marketing campaign for store promotion.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 1.0,
  inputSchema: z.object({
    campaignName: z.string().min(2),
    primaryTheme: z.string().min(2),
    channels: z.array(z.string()).optional(),
    featuredProductIds: z.array(z.string()).optional(),
  }),
  parameters: {
    campaignName: "string",
    primaryTheme: "string",
    channels: "array of strings (WHATSAPP, SOCIAL, EMAIL)",
    featuredProductIds: "optional array of product IDs",
  },
  execute: async (args, context) => {
    const { campaignName, primaryTheme, channels = ["WHATSAPP", "SOCIAL"], featuredProductIds } = args;

    // Check products
    let products: any[] = [];
    if (featuredProductIds && featuredProductIds.length > 0) {
      products = await prisma.product.findMany({
        where: { id: { in: featuredProductIds }, companyId: context.companyId! },
        select: { id: true, name: true, sellingPrice: true },
      });
    }

    const campaign = await prisma.aIAgentCampaign.create({
      data: {
        companyId: context.companyId!,
        level: AgentWorkforceLevel.STORE,
        name: campaignName,
        targetAudience: "Existing and potential store shoppers",
        goalDescription: primaryTheme,
        channel: channels.join(","),
        automationMode: "ASSISTED",
        status: "DRAFT",
        metrics: {
          featuredProducts: products.map((p) => ({ id: p.id, name: p.name, price: p.sellingPrice })),
        },
      },
    });

    return {
      success: true,
      data: { campaignId: campaign.id, name: campaign.name, status: campaign.status },
      summaryForAgent: `Campaign draft '${campaign.name}' created with ID ${campaign.id}. It is ready for merchant review in Marketing Station.`,
    };
  },
});

// 7. optimizeMarketplaceListing
WorkforceToolRegistry.registerTool({
  name: "optimizeMarketplaceListing",
  description: "Audit a store product for Ghuba marketplace listing readiness and generate SEO tags.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 1.0,
  inputSchema: z.object({
    productId: z.string().min(1),
  }),
  parameters: {
    productId: "string",
  },
  execute: async (args, context) => {
    const product = await prisma.product.findFirst({
      where: { id: args.productId, companyId: context.companyId! },
    });

    if (!product) {
      return { success: false, error: "Product not found in store catalog." };
    }

    const recommendations = [];
    if (!product.images || product.images.length === 0) {
      recommendations.push("Add high-resolution product photos with clean backgrounds.");
    }
    if (!product.description || product.description.length < 50) {
      recommendations.push("Expand product description to include specifications, materials, and warranty.");
    }
    if (!product.category) {
      recommendations.push("Assign a precise category for marketplace discoverability.");
    }

    return {
      success: true,
      data: {
        productId: product.id,
        name: product.name,
        isEligible: product.isAvailable && (product.quantity || 0) > 0,
        recommendations,
      },
      summaryForAgent: `Marketplace Listing Audit for '${product.name}': Eligibility: ${product.isAvailable ? "Eligible" : "Needs Update"}. Recommendations: ${recommendations.join(" ")}`,
    };
  },
});

// 8. escalateToHuman
WorkforceToolRegistry.registerTool({
  name: "escalateToHuman",
  description: "Escalate an urgent customer inquiry, dispute, or unsupported request to human staff.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.EXECUTE,
  costCredits: 0,
  inputSchema: z.object({
    customerPhone: z.string().optional(),
    customerEmail: z.string().optional(),
    reason: z.string().min(3),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  }),
  parameters: {
    customerPhone: "optional string",
    customerEmail: "optional string",
    reason: "string (explanation of why human intervention is required)",
    priority: "optional string (CRITICAL, HIGH, MEDIUM)",
  },
  execute: async (args, context) => {
    const { customerPhone, customerEmail, reason, priority = "HIGH" } = args;

    const escalation = await prisma.aIAgentEscalation.create({
      data: {
        companyId: context.companyId!,
        customerPhone,
        customerEmail,
        reason,
        priority,
        status: "OPEN",
      },
    });

    return {
      success: true,
      data: { escalationId: escalation.id, status: escalation.status },
      summaryForAgent: `Customer issue successfully escalated to human staff (Escalation ID: ${escalation.id}, Priority: ${priority}). Advise customer that an agent will follow up.`,
    };
  },
});

// 8b. searchStoreServices
WorkforceToolRegistry.registerTool({
  name: "searchStoreServices",
  description: "Search authoritative store service offerings, duration, and pricing.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    query: z.string().optional(),
  }),
  parameters: {
    query: "optional string (service name or description)",
  },
  execute: async (args, context) => {
    const { query } = args;
    const services = await prisma.service.findMany({
      where: {
        companyId: context.companyId!,
        status: "ACTIVE",
        ...(query
          ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { description: { contains: query, mode: "insensitive" } },
            ],
          }
          : {}),
      },
      select: {
        id: true,
        name: true,
        price: true,
        duration: true,
        description: true,
        status: true,
      },
      take: 20,
    });

    return {
      success: true,
      data: { count: services.length, services },
      summaryForAgent: `Found ${services.length} active service(s): ${services
        .map((s) => `${s.name} (${s.duration || "Standard"}, KES ${s.price})`)
        .join("; ")}`,
    };
  },
});

// 8c. checkAppointmentAvailability
WorkforceToolRegistry.registerTool({
  name: "checkAppointmentAvailability",
  description: "Inspect appointment schedule and bookings to check availability for dates/times.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    date: z.string().optional(),
  }),
  parameters: {
    date: "string (ISO or YYYY-MM-DD)",
  },
  execute: async (args, context) => {
    const targetDate = args.date ? new Date(args.date) : new Date();
    const dayStart = new Date(targetDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(targetDate);
    dayEnd.setHours(23, 59, 59, 999);

    const [appointments, bookings] = await Promise.all([
      prisma.appointment.findMany({
        where: {
          companyId: context.companyId!,
          date: { gte: dayStart, lte: dayEnd },
          status: { in: ["SCHEDULED", "CONFIRMED", "PENDING"] },
        },
        select: {
          id: true,
          service: true,
          date: true,
          status: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          companyId: context.companyId!,
          startTime: { gte: dayStart, lte: dayEnd },
          status: { in: ["CONFIRMED", "PENDING"] },
        },
        select: {
          id: true,
          title: true,
          startTime: true,
          endTime: true,
          status: true,
        },
      }),
    ]);

    const totalBusySlots = appointments.length + bookings.length;

    return {
      success: true,
      data: {
        date: dayStart.toISOString().split("T")[0],
        totalBusySlots,
        appointments,
        bookings,
      },
      summaryForAgent: `Availability for ${dayStart.toISOString().split("T")[0]}: ${totalBusySlots} slots currently reserved (${appointments.length} appointments, ${bookings.length} bookings).`,
    };
  },
});

// 8d. listStoreAppointments
WorkforceToolRegistry.registerTool({
  name: "listStoreAppointments",
  description: "List scheduled upcoming appointments and client bookings for the store.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    limit: z.number().int().min(1).max(50).optional(),
  }),
  parameters: {
    limit: "optional number (default 10)",
  },
  execute: async (args, context) => {
    const limit = args.limit || 10;
    const now = new Date();

    const [appointments, bookings] = await Promise.all([
      prisma.appointment.findMany({
        where: {
          companyId: context.companyId!,
          date: { gte: now },
        },
        orderBy: { date: "asc" },
        take: limit,
        select: {
          id: true,
          service: true,
          date: true,
          status: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          companyId: context.companyId!,
          startTime: { gte: now },
        },
        orderBy: { startTime: "asc" },
        take: limit,
        select: {
          id: true,
          title: true,
          startTime: true,
          endTime: true,
          status: true,
          price: true,
        },
      }),
    ]);

    return {
      success: true,
      data: {
        upcomingAppointmentsCount: appointments.length,
        upcomingBookingsCount: bookings.length,
        appointments,
        bookings,
      },
      summaryForAgent: `Upcoming Schedule: ${appointments.length} appointment(s) and ${bookings.length} booking(s) found on calendar.`,
    };
  },
});

// 8e. proposeAppointmentBooking
WorkforceToolRegistry.registerTool({
  name: "proposeAppointmentBooking",
  description: "Propose a booking or appointment reservation for merchant or client confirmation.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  requiresApproval: true,
  costCredits: 1.0,
  inputSchema: z.object({
    serviceName: z.string().min(2),
    scheduledDateTime: z.string().min(2),
    customerName: z.string().optional(),
    customerPhone: z.string().optional(),
    notes: z.string().optional(),
  }),
  parameters: {
    serviceName: "string (service requested)",
    scheduledDateTime: "string (ISO date or human readable date time)",
    customerName: "optional string",
    customerPhone: "optional string",
    notes: "optional string",
  },
  execute: async (args, context) => {
    const reservationRef = `res_${Date.now()}`;
    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "PROPOSE_APPOINTMENT_BOOKING",
        title: `Confirm Booking: ${args.serviceName}`,
        description: `Appointment request for ${args.customerName || "Customer"} at ${args.scheduledDateTime}.`,
        proposedAction: {
          companyId: context.companyId,
          reservationRef,
          serviceName: args.serviceName,
          scheduledDateTime: args.scheduledDateTime,
          customerName: args.customerName,
          customerPhone: args.customerPhone,
          notes: args.notes,
        },
      },
      data: {
        bookingId: reservationRef,
        serviceName: args.serviceName,
        scheduledDateTime: args.scheduledDateTime,
        customerName: args.customerName,
        customerPhone: args.customerPhone,
        notes: args.notes,
        status: "PENDING_CONFIRMATION",
      },
      summaryForAgent: `Booking proposal [${reservationRef}] for '${args.serviceName}' at ${args.scheduledDateTime} has been submitted for confirmation.`,
    };
  },
});

// ============================================================================
// REGISTER PLATFORM LEVEL TOOLS (SalesmanPro Super Admin SaaS Growth)
// ============================================================================

// 9. searchPublicBusinesses
WorkforceToolRegistry.registerTool({
  name: "searchPublicBusinesses",
  description: "Search live public business directories or web sources (via SerpApi/Google Custom Search) for prospective retail/service merchants in Kenya.",
  levelScope: [AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({
    category: z.string().min(1),
    location: z.string().min(1),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  parameters: {
    category: "string (e.g. Electronics, Agrovet, Salons, Hardware)",
    location: "string (e.g. Nairobi, Kisumu, Eldoret)",
    limit: "optional number (default 5)",
  },
  execute: async (args) => {
    const { category, location, limit = 5 } = args;

    // 1. Check if commercial search API keys are present (DB encrypted or .env fallback)
    let serpApiKey = process.env.SERPAPI_API_KEY;
    let googleApiKey = process.env.GOOGLE_SEARCH_API_KEY;
    let googleEngineId = process.env.GOOGLE_SEARCH_ENGINE_ID;

    try {
      const { superAdminAIService } = await import("../superAdminService");
      const dbSerp = await superAdminAIService.getDecryptedApiKey("SERPAPI");
      if (dbSerp) serpApiKey = dbSerp;

      const googleDetails = await superAdminAIService.getProviderDetails("GOOGLE_SEARCH");
      if (googleDetails.apiKey) googleApiKey = googleDetails.apiKey;
      if (googleDetails.metadata?.searchEngineId) googleEngineId = googleDetails.metadata.searchEngineId;
    } catch {
      // Graceful fallback to process.env
    }

    let liveResults: Array<{
      businessName: string;
      category: string;
      location: string;
      phone?: string;
      website?: string;
      rating?: number;
      sourceUrl?: string;
      sourceProvider: string;
    }> = [];

    // Attempt 1: SerpApi Google Maps search for high-fidelity local merchants
    if (serpApiKey) {
      try {
        const serpUrl = `https://serpapi.com/search.json?engine=google_maps&q=${encodeURIComponent(`${category} in ${location} Kenya`)}&api_key=${serpApiKey}`;
        const timeoutSignal = (AbortSignal as any).timeout ? (AbortSignal as any).timeout(7000) : undefined;
        const resp = await fetch(serpUrl, { signal: timeoutSignal });
        if (resp.ok) {
          const data = await resp.json();
          const localPlaces = data.local_results || [];
          liveResults = localPlaces.slice(0, limit).map((p: any) => ({
            businessName: p.title || "Business",
            category,
            location: p.address || location,
            phone: p.phone,
            website: p.website,
            rating: p.rating,
            sourceUrl: p.link || `https://www.google.com/maps/place/?q=place_id:${p.place_id}`,
            sourceProvider: "SERPAPI_GOOGLE_MAPS",
          }));
        }
      } catch (err: any) {
        console.warn("[SERPAPI_SEARCH_WARN] Failed SerpApi search:", err?.message || err);
      }
    }

    // Attempt 2: Google Custom Search API
    if (liveResults.length === 0 && googleApiKey && googleEngineId) {
      try {
        const searchUrl = `https://www.googleapis.com/customsearch/v1?key=${googleApiKey}&cx=${googleEngineId}&q=${encodeURIComponent(`${category} ${location} Kenya business contact website`)}&num=${limit}`;
        const timeoutSignal = (AbortSignal as any).timeout ? (AbortSignal as any).timeout(7000) : undefined;
        const resp = await fetch(searchUrl, { signal: timeoutSignal });
        if (resp.ok) {
          const data = await resp.json();
          const items = data.items || [];
          liveResults = items.slice(0, limit).map((item: any) => ({
            businessName: item.title.split("-")[0]?.split("|")[0]?.trim() || item.title,
            category,
            location,
            website: item.link,
            sourceUrl: item.link,
            sourceProvider: "GOOGLE_CUSTOM_SEARCH",
          }));
        }
      } catch (err: any) {
        console.warn("[GOOGLE_CUSTOM_SEARCH_WARN] Failed Google Search:", err?.message || err);
      }
    }

    // 2. Query existing database prospects for deduplication & verification
    const existing = await prisma.growthProspect.findMany({
      where: {
        category: { contains: category, mode: "insensitive" },
        location: { contains: location, mode: "insensitive" },
      },
      take: limit,
      select: {
        id: true,
        businessName: true,
        category: true,
        location: true,
        status: true,
        overallLeadScore: true,
        website: true,
        phone: true,
      },
    });

    const existingNames = new Set(existing.map((e) => e.businessName.toLowerCase()));

    // Deduplicate and combine
    const mergedProspects = [
      ...existing.map((e) => ({ ...e, sourceProvider: "INTERNAL_DATABASE", isExistingLead: true })),
      ...liveResults
        .filter((r) => !existingNames.has(r.businessName.toLowerCase()))
        .map((r) => ({ ...r, isExistingLead: false })),
    ].slice(0, limit);

    const providerLabel = serpApiKey
      ? "Live SerpApi Google Maps & Platform CRM"
      : googleApiKey
        ? "Google Custom Search & Platform CRM"
        : "Verified Platform CRM Directory (SerpApi/Google Search key unconfigured)";

    return {
      success: true,
      data: {
        totalDiscovered: mergedProspects.length,
        liveProvider: serpApiKey ? "SerpApi" : googleApiKey ? "GoogleSearch" : "InternalCRM",
        prospects: mergedProspects,
      },
      summaryForAgent: `Business Discovery for ${category} in ${location} (${providerLabel}): ${mergedProspects.length} merchants identified (${liveResults.length} live web results, ${existing.length} verified CRM records).`,
    };
  },
});

// 10. createProspectRecord
WorkforceToolRegistry.registerTool({
  name: "createProspectRecord",
  description: "Record a newly qualified business prospect with digital maturity and lead scores.",
  levelScope: [AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.EXECUTE,
  costCredits: 0,
  inputSchema: z.object({
    businessName: z.string().min(2),
    category: z.string().min(2),
    location: z.string().min(2),
    phone: z.string().optional(),
    email: z.string().optional(),
    website: z.string().optional(),
    sourceUrl: z.string().optional(),
    digitalMaturityScore: z.number().min(0).max(100),
    ecommerceOpportunityScore: z.number().min(0).max(100),
    recommendedPlan: z.string().optional(),
    evidence: z.string().min(2),
  }),
  parameters: {
    businessName: "string",
    category: "string",
    location: "string",
    phone: "optional string",
    email: "optional string",
    website: "optional string",
    sourceUrl: "optional string",
    digitalMaturityScore: "number (0-100)",
    ecommerceOpportunityScore: "number (0-100)",
    recommendedPlan: "optional string",
    evidence: "string (summary of publicly observed business attributes)",
  },
  execute: async (args) => {
    const overallLeadScore = Math.round(
      (args.digitalMaturityScore * 0.4) + (args.ecommerceOpportunityScore * 0.6),
    );

    const prospect = await prisma.growthProspect.create({
      data: {
        businessName: args.businessName,
        category: args.category,
        location: args.location,
        phone: args.phone,
        email: args.email,
        website: args.website,
        sourceUrl: args.sourceUrl,
        evidence: args.evidence,
        digitalMaturityScore: args.digitalMaturityScore,
        ecommerceOpportunityScore: args.ecommerceOpportunityScore,
        overallLeadScore,
        recommendedPlan: args.recommendedPlan || "Starter eCommerce + WhatsApp Commerce",
        status: "QUALIFIED",
      },
    });

    return {
      success: true,
      data: { prospectId: prospect.id, businessName: prospect.businessName, leadScore: overallLeadScore },
      summaryForAgent: `Prospect '${prospect.businessName}' (${prospect.category} in ${prospect.location}) recorded with Lead Score ${overallLeadScore}/100.`,
    };
  },
});

// 11. draftOutboundOutreach
WorkforceToolRegistry.registerTool({
  name: "draftOutboundOutreach",
  description: "Draft high-converting, personalized outreach for a qualified prospect (Mandates Human Approval).",
  levelScope: [AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  requiresApproval: true,
  costCredits: 0,
  inputSchema: z.object({
    prospectId: z.string().min(1),
    channel: z.enum(["EMAIL", "WHATSAPP"]),
    customAngle: z.string().min(2),
    message: z.string().optional(),
  }),
  parameters: {
    prospectId: "string",
    channel: "string (EMAIL or WHATSAPP)",
    customAngle: "string (e.g. WhatsApp checkout, catalog sync, POS)",
    message: "optional string (custom outreach message body)",
  },
  execute: async (args) => {
    const isValidOid = /^[0-9a-fA-F]{24}$/.test(String(args.prospectId || ""));
    const prospect = isValidOid
      ? await prisma.growthProspect.findUnique({
        where: { id: args.prospectId },
      })
      : null;

    if (isValidOid && !prospect) {
      return { success: false, error: "Prospect record not found." };
    }

    const businessName = prospect?.businessName || args.prospectId || "Prospective Merchant";
    const pContact = (prospect as any)?.contactName;
    const pLocation = (prospect as any)?.city || prospect?.location || "Kenya";
    const contactGreeting = pContact ? `Hi ${pContact}` : `Hello ${businessName} Team`;
    const draftedBody =
      args.message ||
      `${contactGreeting},\n\nWe noticed ${businessName}'s presence in ${pLocation} and wanted to share how SalesmanPro is helping similar merchants accelerate sales. With our platform, you get an instant mobile-first storefront, automated WhatsApp ordering with conversational AI, and direct M-Pesa integrated checkout tailored for ${args.customAngle || "rapid growth"}.\n\nWould you be open to a quick 3-minute demo this week to see how it works for your business?\n\nBest regards,\nSalesmanPro Merchant Growth Team`;

    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "OUTBOUND_PROSPECT_MESSAGE",
        title: `Outbound Outreach to ${businessName}`,
        description: draftedBody,
        proposedAction: {
          prospectId: prospect?.id || args.prospectId,
          businessName,
          contactName: pContact,
          channel: args.channel,
          recipient: args.channel === "EMAIL" ? prospect?.email : prospect?.phone,
          email: prospect?.email,
          phone: prospect?.phone,
          angle: args.customAngle,
          message: draftedBody,
        },
      },
      summaryForAgent: `Outbound message for '${businessName}' has been queued for Super Admin approval before dispatch.`,
    };
  },
});

// 12. getPlatformGrowthPipeline
WorkforceToolRegistry.registerTool({
  name: "getPlatformGrowthPipeline",
  description: "Retrieve comprehensive metrics on SalesmanPro prospect acquisition pipeline.",
  levelScope: [AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async () => {
    const counts = await prisma.growthProspect.groupBy({
      by: ["status"],
      _count: { id: true },
    });

    const statusMap: Record<string, number> = {};
    counts.forEach((c) => {
      statusMap[c.status] = c._count.id;
    });

    const totalStores = await prisma.company.count({ where: { AND: isUnset("deletedAt") } });

    return {
      success: true,
      data: {
        totalActiveStoresOnPlatform: totalStores,
        prospectPipeline: statusMap,
      },
      summaryForAgent: `SaaS Growth Pipeline: ${totalStores} active stores on SalesmanPro. Prospects: ${statusMap["DISCOVERED"] || 0} discovered, ${statusMap["QUALIFIED"] || 0} qualified, ${statusMap["CONTACTED"] || 0} contacted, ${statusMap["ONBOARDED"] || 0} converted.`,
    };
  },
});

// ============================================================================
// REGISTER MARKETPLACE LEVEL TOOLS (Ghuba Marketplace Super Admin Growth)
// ============================================================================

// 13. detectSupplyGaps
WorkforceToolRegistry.registerTool({
  name: "detectSupplyGaps",
  description: "Identify categories and locations with high buyer interest but low active listings on Ghuba.",
  levelScope: [AgentWorkforceLevel.MARKETPLACE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({
    location: z.string().optional(),
  }),
  parameters: {
    location: "optional string",
  },
  execute: async (args) => {
    const gaps = await prisma.marketplaceSupplyGap.findMany({
      where: {
        status: "OPEN",
        ...(args.location ? { location: { contains: args.location, mode: "insensitive" } } : {}),
      },
      orderBy: { unmetSearchVolume: "desc" },
      take: 10,
    });

    return {
      success: true,
      data: { gapCount: gaps.length, supplyGaps: gaps },
      summaryForAgent: `Ghuba Marketplace Supply Analysis: Found ${gaps.length} critical supply gaps: ${gaps
        .map(
          (g) =>
            `${g.category} in ${g.location} (Search Volume: ${g.unmetSearchVolume}, Active Listings: ${g.activeListingCount})`,
        )
        .join("; ")}`,
    };
  },
});

// 14. recruitSellerForGap
WorkforceToolRegistry.registerTool({
  name: "recruitSellerForGap",
  description: "Match a verified Ghuba supply gap with prospective merchants for targeted onboarding.",
  levelScope: [AgentWorkforceLevel.MARKETPLACE],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 0,
  inputSchema: z.object({
    gapId: z.string().min(1),
    sellerType: z.string().min(1),
  }),
  parameters: {
    gapId: "string",
    sellerType: "string (e.g. Retailer, Wholesaler, Dealership)",
  },
  execute: async (args) => {
    const gap = await prisma.marketplaceSupplyGap.findUnique({
      where: { id: args.gapId },
    });

    if (!gap) {
      return { success: false, error: "Supply gap record not found." };
    }

    return {
      success: true,
      data: {
        gapId: gap.id,
        category: gap.category,
        location: gap.location,
        recommendedOutreach: `Contact ${args.sellerType} merchants in ${gap.location} to supply ${gap.category} listings.`,
      },
      summaryForAgent: `Recruitment action plan created for ${gap.category} in ${gap.location}. Recommended outreach: target local ${args.sellerType} sellers.`,
    };
  },
});

// 15. getConnectedSocialAccounts
WorkforceToolRegistry.registerTool({
  name: "getConnectedSocialAccounts",
  description: "Inspect active connected social media accounts (Facebook, Instagram, TikTok, YouTube) for the store.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async (_args, context) => {
    const { socialService } = await import("@/lib/social/socialService");
    const accounts = await socialService.getConnectedAccounts(context.companyId!);

    return {
      success: true,
      data: { connectedCount: accounts.length, accounts },
      summaryForAgent: `Store has ${accounts.length} connected social account(s): ${accounts.map((a: any) => `${a.platform} (${a.accountName})`).join(", ") || "None connected"}.`,
    };
  },
});

// 16. publishSocialPost
WorkforceToolRegistry.registerTool({
  name: "publishSocialPost",
  description: "Create and publish or queue a social media post across connected Facebook and Instagram accounts (Mandates Human Approval).",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  requiresApproval: true,
  costCredits: 0.5,
  inputSchema: z.object({
    content: z.string().min(1),
    platforms: z.array(z.string()).optional(),
    mediaUrls: z.array(z.string()).optional(),
    hashtags: z.array(z.string()).optional(),
    title: z.string().optional(),
  }),
  parameters: {
    content: "string (post text/caption)",
    platforms: "array of strings (e.g. ['FACEBOOK', 'INSTAGRAM'])",
    mediaUrls: "optional array of image/video URLs",
    hashtags: "optional array of hashtags",
    title: "optional string title",
  },
  execute: async (args, context) => {
    const post = await prisma.socialMediaPost.create({
      data: {
        companyId: context.companyId!,
        title: args.title || "AI Workforce Post",
        content: args.content,
        targetPlatforms: args.platforms || ["FACEBOOK"],
        mediaUrls: args.mediaUrls || [],
        hashtags: args.hashtags || [],
        status: "DRAFT",
        approvalMode: "MANUAL",
        isApproved: false,
      },
    });

    const targetPlatforms = args.platforms || ["FACEBOOK"];

    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "PUBLISH_SOCIAL_POST",
        title: `Social Post for ${context.companyName || "Store"} (${targetPlatforms.join(", ")})`,
        description: args.content,
        proposedAction: {
          postId: post.id,
          companyId: context.companyId,
          content: args.content,
          platforms: targetPlatforms,
          mediaUrls: args.mediaUrls || [],
        },
      },
      summaryForAgent: `Social post drafted (ID: ${post.id}) for ${targetPlatforms.join(", ")}. Submitted for merchant approval before publishing to live feeds.`,
    };
  },
});

// ============================================================================
// REGISTER ADVERTISING PLATFORM TOOLS (Store, Ghuba & SalesmanPro Ads)
// ============================================================================

// 17. recommendAdCampaign
WorkforceToolRegistry.registerTool({
  name: "recommendAdCampaign",
  description: "Analyze store catalog or marketplace demand to recommend high-ROI advertising campaigns.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.MARKETPLACE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 0.5,
  inputSchema: z.object({
    productId: z.string().optional(),
    goal: z.string().optional(),
  }),
  parameters: {
    productId: "optional string",
    goal: "optional string (e.g. Clearance, New Arrivals, Best Sellers)",
  },
  execute: async (args, context) => {
    let candidateProduct: any = null;

    if (context.companyId) {
      if (args.productId) {
        candidateProduct = await prisma.product.findFirst({
          where: { id: args.productId, companyId: context.companyId },
          select: { id: true, name: true, sellingPrice: true, quantity: true, images: true },
        });
      } else {
        candidateProduct = await prisma.product.findFirst({
          where: { companyId: context.companyId, isAvailable: true, quantity: { gt: 0 } },
          orderBy: { quantity: "desc" },
          select: { id: true, name: true, sellingPrice: true, quantity: true, images: true },
        });
      }
    }

    if (!candidateProduct && context.level === AgentWorkforceLevel.STORE) {
      return {
        success: false,
        error: "No eligible products with active inventory found for advertising.",
      };
    }

    const recommendedBudgetKES = 2000;
    const durationDays = 7;
    const estDailyKES = Math.round(recommendedBudgetKES / durationDays);

    return {
      success: true,
      data: {
        product: candidateProduct,
        recommendedObjective: "PRODUCT_SALES",
        recommendedTotalBudgetKES: recommendedBudgetKES,
        recommendedDailyBudgetKES: estDailyKES,
        durationDays,
        recommendedPlacements: ["GHUBA_SEARCH_SPONSORED", "GHUBA_CATEGORY_TOP", "STOREFRONT_HERO"],
        rationale: candidateProduct
          ? `Product '${candidateProduct.name}' has ${candidateProduct.quantity} units in stock priced at KES ${candidateProduct.sellingPrice.toLocaleString()}. Advertising will accelerate inventory turnover.`
          : "Marketplace demand analysis indicates high conversion potential for sponsored placements.",
      },
      summaryForAgent: candidateProduct
        ? `Ad Recommendation for '${candidateProduct.name}': Budget KES ${recommendedBudgetKES} for 7 days (KES ${estDailyKES}/day) across Ghuba & Storefront. Rationale: Strong stock availability (${candidateProduct.quantity} units).`
        : "Marketplace sponsored campaign recommendation prepared.",
    };
  },
});

// 18. createAdCampaignDraft
WorkforceToolRegistry.registerTool({
  name: "createAdCampaignDraft",
  description: "Draft an authoritative AdCampaign with multi-variant creatives (Mandates Human Approval).",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.MARKETPLACE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  requiresApproval: true,
  costCredits: 1.0,
  inputSchema: z.object({
    productId: z.string().optional(),
    listingId: z.string().optional(),
    campaignName: z.string().min(2),
    totalBudgetKES: z.number().positive(),
    durationDays: z.number().int().min(1).max(90).optional(),
    primaryHeadline: z.string().optional(),
  }),
  parameters: {
    productId: "optional string",
    listingId: "optional string",
    campaignName: "string",
    totalBudgetKES: "number",
    durationDays: "optional number (default 7)",
    primaryHeadline: "optional string",
  },
  execute: async (args, context) => {
    const { AIAdManager } = await import("@/lib/ads/aiAdManager");

    const result = await AIAdManager.generateCampaignFromProduct({
      companyId: context.companyId,
      productId: args.productId,
      listingId: args.listingId,
      goal: args.primaryHeadline || "Drive customer sales",
      totalBudgetKES: args.totalBudgetKES,
      durationDays: args.durationDays || 7,
      userId: context.agentId,
    });

    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "LAUNCH_AD_CAMPAIGN",
        title: `Launch Ad Campaign: ${result.name}`,
        description: `Authorize spending KES ${result.totalBudgetKES.toLocaleString()} for ad delivery across ${result.creativesCount} creative variants.`,
        proposedAction: {
          campaignId: result.campaignId,
          companyId: context.companyId,
          totalBudgetKES: result.totalBudgetKES,
          dailyBudgetKES: result.dailyBudgetKES,
        },
      },
      summaryForAgent: `Ad campaign draft '${result.name}' (ID: ${result.campaignId}) created with ${result.creativesCount} creatives. Submitted for merchant authorization before launch.`,
    };
  },
});

// 19. getAdPerformance
WorkforceToolRegistry.registerTool({
  name: "getAdPerformance",
  description: "Inspect performance metrics, spend, clicks, conversions, and ROAS of active ad campaigns.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.MARKETPLACE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({
    campaignId: z.string().optional(),
  }),
  parameters: {
    campaignId: "optional string",
  },
  execute: async (args, context) => {
    const where: any = {};
    if (args.campaignId) {
      where.id = args.campaignId;
    }
    if (context.companyId) {
      where.companyId = context.companyId;
    }

    const campaigns = await prisma.adCampaign.findMany({
      where,
      select: {
        id: true,
        name: true,
        status: true,
        totalBudgetKES: true,
        spentAmountKES: true,
        metrics: true,
        createdAt: true,
      },
      take: 10,
      orderBy: { createdAt: "desc" },
    });

    let totalSpend = 0;
    let totalImpressions = 0;
    let totalClicks = 0;
    let totalConversions = 0;
    let totalRevenue = 0;

    campaigns.forEach((c) => {
      totalSpend += c.spentAmountKES || 0;
      const m = (c.metrics as any) || {};
      totalImpressions += m.impressions || 0;
      totalClicks += m.clicks || 0;
      totalConversions += m.conversions || 0;
      totalRevenue += m.attributedRevenueKES || 0;
    });

    const overallCTR = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
    const overallROAS = totalSpend > 0 ? totalRevenue / totalSpend : 0;

    return {
      success: true,
      data: {
        campaignCount: campaigns.length,
        totalSpendKES: totalSpend,
        totalImpressions,
        totalClicks,
        overallCTR: Math.round(overallCTR * 100) / 100,
        totalConversions,
        attributedRevenueKES: totalRevenue,
        overallROAS: Math.round(overallROAS * 100) / 100,
        campaigns,
      },
      summaryForAgent: `Advertising Analytics: ${campaigns.length} campaigns. Total Spend: KES ${totalSpend.toLocaleString()}. Impressions: ${totalImpressions.toLocaleString()}, Clicks: ${totalClicks} (CTR: ${overallCTR.toFixed(2)}%), Conversions: ${totalConversions}, ROAS: ${overallROAS.toFixed(2)}x.`,
    };
  },
});

// 20. boostMarketplaceListing
WorkforceToolRegistry.registerTool({
  name: "boostMarketplaceListing",
  description: "Boost a Ghuba marketplace listing to sponsored top-tier rankings (Mandates Human Approval).",
  levelScope: [AgentWorkforceLevel.MARKETPLACE, AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  requiresApproval: true,
  costCredits: 0.5,
  inputSchema: z.object({
    listingId: z.string().min(1),
    budgetKES: z.number().positive(),
    durationDays: z.number().int().min(1).max(90).optional(),
  }),
  parameters: {
    listingId: "string",
    budgetKES: "number (e.g. 1000 to 10000)",
    durationDays: "optional number (default 7)",
  },
  execute: async (args, context) => {
    const listing = await prisma.marketplaceListings.findUnique({
      where: { id: args.listingId },
      select: { id: true, name: true, sellingPrice: true, images: true, category: true, companyId: true },
    });

    if (!listing || (context.level === AgentWorkforceLevel.STORE && listing.companyId !== context.companyId)) {
      return { success: false, error: "Marketplace listing not found or unauthorized." };
    }

    const { AIAdManager } = await import("@/lib/ads/aiAdManager");
    const result = await AIAdManager.generateCampaignFromProduct({
      companyId: context.companyId || listing.companyId || undefined,
      listingId: args.listingId,
      goal: "Promote listing in Ghuba Search and Category Top results",
      totalBudgetKES: args.budgetKES,
      durationDays: args.durationDays || 7,
      userId: context.agentId,
    });

    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "BOOST_MARKETPLACE_LISTING",
        title: `Boost Listing: ${listing.name}`,
        description: `Sponsor listing in Ghuba search and category pages with KES ${args.budgetKES.toLocaleString()} budget.`,
        proposedAction: {
          campaignId: result.campaignId,
          listingId: listing.id,
          budgetKES: args.budgetKES,
        },
      },
      summaryForAgent: `Listing '${listing.name}' boost proposal created (Campaign ID: ${result.campaignId}). Awaiting authorization before spending KES ${args.budgetKES.toLocaleString()}.`,
    };
  },
});

// 21. optimizeAdCampaign
WorkforceToolRegistry.registerTool({
  name: "optimizeAdCampaign",
  description: "Analyze campaign metrics and recommend bid adjustments, creative refreshes, or budget shifts.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.MARKETPLACE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 0.5,
  inputSchema: z.object({
    campaignId: z.string().min(1),
  }),
  parameters: {
    campaignId: "string",
  },
  execute: async (args, context) => {
    const campaign = await prisma.adCampaign.findUnique({
      where: { id: args.campaignId },
      include: { creatives: true },
    });

    if (!campaign || (context.level === AgentWorkforceLevel.STORE && campaign.companyId !== context.companyId)) {
      return { success: false, error: "Campaign not found or unauthorized." };
    }

    const metrics = (campaign.metrics as any) || {};
    const ctr = metrics.ctr || 0;
    const impressions = metrics.impressions || 0;
    const conversions = metrics.conversions || 0;

    const recommendations = [];
    if (impressions > 500 && ctr < 1.0) {
      recommendations.push("Low CTR: Refresh Creative A/B headlines with stronger urgency or clear pricing callouts.");
    }
    if (impressions > 1000 && conversions === 0) {
      recommendations.push("Clicks without conversions: Review landing page stock and ensure fast WhatsApp checkout CTA.");
    }
    if (ctr > 3.0 && conversions > 5) {
      recommendations.push("High-performing campaign: Consider increasing daily budget to scale sales velocity.");
    }
    if (recommendations.length === 0) {
      recommendations.push("Campaign metrics are operating within normal baseline benchmarks.");
    }

    return {
      success: true,
      data: {
        campaignId: campaign.id,
        name: campaign.name,
        currentCTR: ctr,
        impressions,
        conversions,
        recommendations,
      },
      summaryForAgent: `Optimization Analysis for '${campaign.name}' (CTR: ${ctr}%, Impressions: ${impressions}): ${recommendations.join(" ")}`,
    };
  },
});

// ============================================================================
// REGISTER EXTERNAL MARKETING INTELLIGENCE TOOLS (Meta, Google Ads, GA4, Social)
// ============================================================================

// 22. getMarketingConnections
WorkforceToolRegistry.registerTool({
  name: "getMarketingConnections",
  description: "Inspect connected external advertising accounts (Meta Ads, Google Ads, GA4, Social).",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async (args, context) => {
    const connections = await prisma.marketingConnection.findMany({
      where: context.companyId ? { companyId: context.companyId } : undefined,
      select: {
        id: true,
        provider: true,
        accountId: true,
        accountName: true,
        status: true,
        lastSyncAt: true,
        syncStatus: true,
      },
    });

    return {
      success: true,
      data: { count: connections.length, connections },
      summaryForAgent: `Marketing Connections: ${connections.length} external provider accounts connected: ${connections.map((c) => `${c.provider} (${c.accountName} - ${c.status})`).join("; ") || "None connected"
        }.`,
    };
  },
});

// 23. getMarketingAnalytics
WorkforceToolRegistry.registerTool({
  name: "getMarketingAnalytics",
  description: "Query unified cross-platform marketing analytics (Meta, Google, GA4, Social, Internal Ads).",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({
    provider: z.string().optional(),
  }),
  parameters: {
    provider: "optional string (META_ADS, GOOGLE_ADS, GOOGLE_ANALYTICS_4, SOCIAL_ORGANIC)",
  },
  execute: async (args, context) => {
    const { MarketingIntelligenceService } = await import("@/lib/marketing/marketingIntelligenceService");
    const channels = await MarketingIntelligenceService.compareChannels(context.companyId);

    const filtered = args.provider
      ? channels.filter((c) => c.provider === args.provider)
      : channels;

    const totalSpend = filtered.reduce((s, c) => s + c.spendKES, 0);
    const totalRevenue = filtered.reduce((s, c) => s + c.revenueKES, 0);
    const totalConversions = filtered.reduce((s, c) => s + c.conversions, 0);
    const blendedROAS = totalSpend > 0 ? totalRevenue / totalSpend : 0;

    return {
      success: true,
      data: {
        totalSpendKES: totalSpend,
        totalRevenueKES: totalRevenue,
        totalConversions,
        blendedROAS: Math.round(blendedROAS * 100) / 100,
        channels: filtered,
      },
      summaryForAgent: `Unified Marketing Analytics: Total Spend KES ${totalSpend.toLocaleString()} yielding KES ${totalRevenue.toLocaleString()} across ${totalConversions} conversions (Blended ROAS: ${blendedROAS.toFixed(2)}x).`,
    };
  },
});

// 24. compareMarketingChannels
WorkforceToolRegistry.registerTool({
  name: "compareMarketingChannels",
  description: "Directly compare conversion efficiency and ROAS between Meta, Google, and Ghuba Ads.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async (args, context) => {
    const { MarketingIntelligenceService } = await import("@/lib/marketing/marketingIntelligenceService");
    const channels = await MarketingIntelligenceService.compareChannels(context.companyId);

    return {
      success: true,
      data: { channels },
      summaryForAgent: `Channel Comparison: ${channels
        .map(
          (c) =>
            `${c.channel}: Spend KES ${c.spendKES.toLocaleString()}, Conv: ${c.conversions}, Rev KES ${c.revenueKES.toLocaleString()} (${c.roas > 0 ? `${c.roas}x ROAS` : "Organic"})`,
        )
        .join(" | ")}`,
    };
  },
});

// 25. analyzeMarketingOpportunities
WorkforceToolRegistry.registerTool({
  name: "analyzeMarketingOpportunities",
  description: "Run Opportunity Engine to detect untapped growth patterns and efficiency leaks.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.MARKETPLACE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 0.5,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async (args, context) => {
    const { MarketingIntelligenceService } = await import("@/lib/marketing/marketingIntelligenceService");
    const opportunities = await MarketingIntelligenceService.detectOpportunities(context.companyId);

    return {
      success: true,
      data: { count: opportunities.length, opportunities },
      summaryForAgent: `Marketing Opportunity Analysis: Detected ${opportunities.length} strategic growth signals: ${opportunities
        .map((o) => `[${o.severity}] ${o.title}: ${o.recommendedAction}`)
        .join("; ")}`,
    };
  },
});

// 26. getMarketingHealthScore
WorkforceToolRegistry.registerTool({
  name: "getMarketingHealthScore",
  description: "Calculate explainable 0-100 Marketing Health Score across tracking, efficiency, and conversion.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async (args, context) => {
    const { MarketingIntelligenceService } = await import("@/lib/marketing/marketingIntelligenceService");
    const health = await MarketingIntelligenceService.computeHealthScore(context.companyId);

    return {
      success: true,
      data: health,
      summaryForAgent: `Marketing Health Score: ${health.score}/100 (${health.rating}). Diagnostic: Tracking: ${health.dimensions.trackingHealth.note}; Efficiency: ${health.dimensions.advertisingEfficiency.note}; Key Recommendations: ${health.keyRecommendations.join(" ")}`,
    };
  },
});

// 27. syncMarketingProvider
WorkforceToolRegistry.registerTool({
  name: "syncMarketingProvider",
  description: "Trigger live synchronization for an external marketing provider account.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 0.5,
  inputSchema: z.object({
    connectionId: z.string().min(1),
  }),
  parameters: {
    connectionId: "string",
  },
  execute: async (args, context) => {
    const connection = await prisma.marketingConnection.findUnique({
      where: { id: args.connectionId },
      select: { id: true, companyId: true },
    });

    if (!connection || (context.level === AgentWorkforceLevel.STORE && connection.companyId !== context.companyId)) {
      return { success: false, error: "Marketing connection not found or unauthorized." };
    }

    const { MarketingIntelligenceService } = await import("@/lib/marketing/marketingIntelligenceService");
    const result = await MarketingIntelligenceService.syncConnection(args.connectionId);

    return {
      success: true,
      data: result,
      summaryForAgent: `Live synchronization complete for connection ${args.connectionId}. ${result.campaignsSynced} campaigns updated.`,
    };
  },
});

// 28. sendAIEmailBroadcast
WorkforceToolRegistry.registerTool({
  name: "sendAIEmailBroadcast",
  description: "Dispatch an AI-coordinated marketing campaign or communication email to store customers or platform users (Requires Human Approval).",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  requiresApproval: true,
  costCredits: 2.0,
  inputSchema: z.object({
    campaignType: z.enum(["PROMOTIONAL", "COMMUNICATION"]).optional(),
    audience: z.string().optional(),
    subject: z.string().min(2),
    headline: z.string().optional(),
    badgeText: z.string().optional(),
    highlightText: z.string().optional(),
    bodyText: z.string().min(5),
    ctaLabel: z.string().optional(),
    ctaUrl: z.string().optional(),
  }),
  parameters: {
    campaignType: "string (PROMOTIONAL or COMMUNICATION)",
    audience: "string (ALL_CUSTOMERS, REPEAT_BUYERS, RECENT_BUYERS, or custom comma-separated list)",
    subject: "string",
    headline: "string",
    badgeText: "optional string",
    highlightText: "optional string",
    bodyText: "string (personalized body copy with {{name}})",
    ctaLabel: "optional string",
    ctaUrl: "optional string",
  },
  execute: async (args, context) => {
    const { EmailService } = await import("@/lib/email/emailService");
    const tenantType = context.level === AgentWorkforceLevel.PLATFORM ? "PLATFORM" : "STORE";
    const templateId = args.campaignType === "COMMUNICATION" ? "SYSTEM_COMMUNICATION" : "PROMOTIONAL_ANNOUNCEMENT";

    let targetEmails: string[] = [];

    if (tenantType === "STORE" && context.companyId) {
      const consumers = await prisma.consumer.findMany({
        where: { companyId: context.companyId },
        select: { user: { select: { email: true } } },
        take: 1000,
      });
      const orderCustomers = await prisma.customerOrder.findMany({
        where: { companyId: context.companyId, email: { not: null } },
        select: { email: true },
        take: 1000,
      });

      const uniqueSet = new Set<string>();
      consumers.forEach((c) => c.user?.email && uniqueSet.add(c.user.email.toLowerCase()));
      orderCustomers.forEach((o) => o.email && uniqueSet.add(o.email.toLowerCase()));
      targetEmails = Array.from(uniqueSet);
    } else {
      const users = await prisma.user.findMany({
        where: { email: { not: "" }, AND: isUnset("deletedAt"), status: { not: "SUSPENDED" } },
        select: { email: true },
        take: 500,
      });
      targetEmails = users.map((u) => u.email).filter(Boolean);
    }

    if (targetEmails.length === 0) {
      return { success: false, error: "No matching recipients found to receive campaign email." };
    }

    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "SEND_AI_EMAIL_BROADCAST",
        title: `Email Broadcast: ${args.subject} (${targetEmails.length} recipients)`,
        description: args.bodyText,
        proposedAction: {
          companyId: context.companyId,
          campaignType: args.campaignType,
          audience: args.audience,
          subject: args.subject,
          headline: args.headline || args.subject,
          badgeText: args.badgeText,
          highlightText: args.highlightText,
          bodyText: args.bodyText,
          ctaLabel: args.ctaLabel,
          ctaUrl: args.ctaUrl,
          recipients: targetEmails.slice(0, 500),
          recipientsCount: targetEmails.length,
        },
      },
      data: {
        recipientsCount: targetEmails.length,
        campaignType: args.campaignType,
        subject: args.subject,
        status: "PENDING_APPROVAL",
      },
      summaryForAgent: `AI Email Broadcast '${args.subject}' staged for ${targetEmails.length} recipients and submitted for human approval before dispatch.`,
    };
  },
});

// ============================================================================
// STORE DOMAIN TOOLS: REAL-WORLD BUSINESS EXECUTION & INDUSTRY SPECIALIZATION
// ============================================================================

WorkforceToolRegistry.registerTool({
  name: "createOrderDraft",
  description: "Creates an authoritative draft customer order in the store catalog with selected product items and customer details.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.EXECUTE,
  costCredits: 1.0,
  inputSchema: z.object({
    customerName: z.string().min(1),
    customerPhone: z.string().optional(),
    customerEmail: z.string().optional(),
    deliveryAddress: z.string().optional(),
    items: z
      .array(
        z.object({
          productId: z.string().min(1),
          quantity: z.number().int().positive(),
          notes: z.string().optional(),
        }),
      )
      .min(1),
  }),
  parameters: {
    customerName: "string (customer full name)",
    customerPhone: "optional string (phone number)",
    customerEmail: "optional string (email address)",
    deliveryAddress: "optional string (delivery destination)",
    items: "array of { productId: string, quantity: number, notes?: string }",
  },
  execute: async (rawArgs, context) => {
    if (!context.companyId) {
      return { success: false, error: "Store companyId context required to create order draft." };
    }

    const args = rawArgs as {
      customerName: string;
      customerPhone?: string;
      customerEmail?: string;
      deliveryAddress?: string;
      items: Array<{ productId: string; quantity: number; notes?: string }>;
    };

    if (!args.items || !Array.isArray(args.items) || args.items.length === 0) {
      return { success: false, error: "At least one item is required to create an order draft." };
    }

    // Verify products belong to store and fetch pricing
    const productIds = args.items.map((i) => i.productId);
    const validProductIds = productIds.filter((id) => /^[0-9a-fA-F]{24}$/.test(id));

    const products = await prisma.product.findMany({
      where: {
        id: { in: validProductIds },
        companyId: context.companyId,
      },
      select: { id: true, name: true, sellingPrice: true, isAvailable: true },
    });

    if (products.length === 0) {
      return { success: false, error: "No matching in-stock products found for this store to create order." };
    }

    let calculatedTotal = 0;
    const orderItemsPayload = [];

    for (const item of args.items) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod) {
        const itemPrice = prod.sellingPrice || 0;
        calculatedTotal += itemPrice * item.quantity;
        orderItemsPayload.push({
          productId: prod.id,
          quantity: item.quantity,
          price: itemPrice,
          productName: prod.name,
        });
      }
    }

    // Create durable CustomerOrder draft
    const draftOrder = await prisma.customerOrder.create({
      data: {
        companyId: context.companyId,
        name: args.customerName,
        phone: args.customerPhone || null,
        email: args.customerEmail || null,
        shippingAddress: args.deliveryAddress || null,
        status: "PENDING",
        totalPrice: calculatedTotal,
        totalFinalPrice: calculatedTotal,
        paymentOption: "AT SHOP",
        items: {
          create: orderItemsPayload.map((it) => ({
            product: { connect: { id: it.productId } },
            quantity: it.quantity,
            price: it.price,
            totalPrice: it.price * it.quantity,
          })),
        },
      },
    });

    const displayOrderNum = `ORD-${draftOrder.id.slice(-6).toUpperCase()}`;

    return {
      success: true,
      data: {
        orderId: draftOrder.id,
        orderNumber: displayOrderNum,
        totalKES: calculatedTotal,
        itemCount: orderItemsPayload.length,
        status: "PENDING",
        customerName: args.customerName,
      },
      summaryForAgent: `Draft order #${displayOrderNum} (ID: ${draftOrder.id}) created successfully for ${args.customerName}. Total: KES ${calculatedTotal.toLocaleString()} across ${orderItemsPayload.length} items. Status: PENDING payment confirmation.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "trackOrderShipment",
  description: "Retrieves live delivery, packaging, and rider dispatch tracking information for an order.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    orderNumberOrId: z.string().min(1),
  }),
  parameters: {
    orderNumberOrId: "string (order ID or customer phone)",
  },
  execute: async (rawArgs, context) => {
    if (!context.companyId) {
      return { success: false, error: "Store companyId context required to track shipment." };
    }

    const { orderNumberOrId } = rawArgs as { orderNumberOrId: string };

    const order = await prisma.customerOrder.findFirst({
      where: {
        companyId: context.companyId,
        ...(orderNumberOrId && /^[0-9a-fA-F]{24}$/.test(orderNumberOrId)
          ? { id: orderNumberOrId }
          : { phone: { contains: orderNumberOrId } }),
      },
      include: {
        items: true,
      },
    });

    if (!order) {
      return { success: false, error: `Order '${orderNumberOrId}' not found in this store's records.` };
    }

    const displayOrderNum = `ORD-${order.id.slice(-6).toUpperCase()}`;

    return {
      success: true,
      data: {
        orderId: order.id,
        orderNumber: displayOrderNum,
        status: order.status,
        paymentOption: order.paymentOption || "AT SHOP",
        shippingAddress: order.shippingAddress || "Store Pickup",
        estimatedDelivery: "1-2 business days",
        itemCount: order.items?.length || 0,
      },
      summaryForAgent: `Order #${displayOrderNum} is currently '${order.status}'. Delivery destination: ${order.shippingAddress || "Store Pickup"}. Payment option: ${order.paymentOption || "AT SHOP"}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "registerCustomerComplaint",
  description: "Authoritatively logs a customer grievance, return request, or service issue with an official ticket number and staff alert.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.EXECUTE,
  costCredits: 0.5,
  inputSchema: z.object({
    customerName: z.string().min(1),
    customerContact: z.string().optional(),
    orderReference: z.string().optional(),
    issueDescription: z.string().min(3).optional(),
    issue: z.string().min(3).optional(),
    urgency: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  }),
  parameters: {
    customerName: "string",
    customerContact: "optional string",
    orderReference: "optional string",
    issueDescription: "string",
    urgency: "optional string (LOW, MEDIUM, HIGH, CRITICAL)",
  },
  execute: async (rawArgs, context) => {
    if (!context.companyId) {
      return { success: false, error: "Store companyId context required to log complaint." };
    }

    const args = rawArgs as {
      customerName: string;
      customerContact?: string;
      orderReference?: string;
      issueDescription?: string;
      issue?: string;
      urgency?: string;
      priority?: string;
    };

    const urgencyLevel = args.urgency || args.priority || "MEDIUM";
    const description = (args.issueDescription || args.issue || "Customer service issue").slice(0, 120);

    const escalation = await prisma.aIAgentEscalation.create({
      data: {
        company: { connect: { id: context.companyId } },
        ...((context as any).agentId ? { agent: { connect: { id: (context as any).agentId } } } : {}),
        reason: `Customer Grievance (${urgencyLevel}): ${description}`,
        customerPhone: args.customerContact || null,
        status: "OPEN",
        priority: urgencyLevel,
      },
    });

    const ticketNumber = `TICK-${escalation.id.slice(-6).toUpperCase()}`;

    return {
      success: true,
      data: {
        ticketId: escalation.id,
        ticketNumber,
        urgency: urgencyLevel,
        status: "OPEN",
      },
      summaryForAgent: `Customer complaint logged authoritatively under Ticket #${ticketNumber} (Urgency: ${urgencyLevel}). Store management has been notified. Inform the customer their issue is officially recorded and being prioritized.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "searchRestaurantMenu",
  description: "Searches dining menu items, daily specials, ingredients, and allergen/dietary options (vegan, halal, gluten-free).",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    query: z.string().optional(),
    dietaryFilter: z.string().optional(),
    maxPrice: z.number().positive().optional(),
  }),
  parameters: {
    query: "optional string",
    dietaryFilter: "optional string (e.g. vegan, halal, gluten-free)",
    maxPrice: "optional number",
  },
  execute: async (rawArgs, context) => {
    if (!context.companyId) {
      return { success: false, error: "Store companyId context required to query restaurant menu." };
    }

    const { query, dietaryFilter, maxPrice } = rawArgs as {
      query?: string;
      dietaryFilter?: string;
      maxPrice?: number;
    };

    const products = await prisma.product.findMany({
      where: {
        companyId: context.companyId,
        isAvailable: true,
        ...(maxPrice ? { sellingPrice: { lte: maxPrice } } : {}),
        ...(query ? { name: { contains: query, mode: "insensitive" } } : {}),
      },
      select: {
        id: true,
        name: true,
        description: true,
        sellingPrice: true,
        ingredients: true,
        tags: true,
        category: true,
      },
      take: 20,
    });

    const dietaryNeedle = dietaryFilter?.trim().toLowerCase();
    const filteredProducts = dietaryNeedle
      ? products.filter((p) => {
        const haystack = [
          p.name,
          p.description,
          p.category,
          ...(Array.isArray(p.ingredients) ? p.ingredients : [p.ingredients]),
          ...(Array.isArray(p.tags) ? p.tags : [p.tags]),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(dietaryNeedle);
      })
      : products;

    const formatted = filteredProducts.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      priceKES: p.sellingPrice,
      ingredients: p.ingredients,
      tags: p.tags,
    }));

    return {
      success: true,
      data: {
        itemCount: formatted.length,
        menuItems: formatted,
      },
      summaryForAgent: `Found ${formatted.length} restaurant menu items matching criteria. Available items include: ${formatted.slice(0, 3).map((m) => `${m.name} (KES ${m.priceKES})`).join(", ")}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "searchSchoolPrograms",
  description: "Retrieves school curriculum courses, classes, fee structures, and admission requirements.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    programQuery: z.string().optional(),
    level: z.string().optional(),
  }),
  parameters: {
    programQuery: "optional string",
    level: "optional string (e.g. Primary, High School, Academy)",
  },
  execute: async (rawArgs, context) => {
    if (!context.companyId) {
      return { success: false, error: "Store companyId context required." };
    }

    const { programQuery, level } = rawArgs as {
      programQuery?: string;
      level?: string;
    };

    const queryNeedle = programQuery?.trim() || level?.trim();

    const [company, academicLevels, courses, feeStructures] = await Promise.all([
      prisma.company.findUnique({
        where: { id: context.companyId },
        select: { id: true, name: true, category: true, description: true, contactPhone: true, contactEmail: true },
      }),
      prisma.academicLevel
        .findMany({
          where: {
            companyId: context.companyId,
            ...(queryNeedle ? { name: { contains: queryNeedle, mode: "insensitive" } } : {}),
          },
          select: { id: true, name: true, description: true },
          take: 15,
        })
        .catch(() => []),
      prisma.course
        .findMany({
          where: {
            companyId: context.companyId,
            ...(queryNeedle
              ? {
                OR: [
                  { title: { contains: queryNeedle, mode: "insensitive" } },
                  { description: { contains: queryNeedle, mode: "insensitive" } },
                ],
              }
              : {}),
          },
          select: { id: true, title: true, description: true, price: true },
          take: 15,
        })
        .catch(() => []),
      prisma.feeStructure
        .findMany({
          where: {
            companyId: context.companyId,
          },
          select: { id: true, name: true, year: true, term: true, amount: true },
          take: 15,
        })
        .catch(() => []),
    ]);

    const programs = [
      ...academicLevels.map((al: any) => ({
        type: "ACADEMIC_LEVEL",
        name: al.name,
        details: al.description || "Academic grade/level",
        termFeeKES:
          feeStructures.find((f: any) => f.name?.toLowerCase().includes(String(al.name || "").toLowerCase()))?.amount ??
          null,
      })),
      ...courses.map((c: any) => ({
        type: "COURSE",
        name: c.title,
        details: c.description,
        termFeeKES: c.price ?? null,
      })),
    ];

    return {
      success: true,
      data: {
        institutionName: company?.name || "Academic Institution",
        contactEmail: company?.contactEmail,
        contactPhone: company?.contactPhone,
        programsCount: programs.length,
        feeStructuresCount: feeStructures.length,
        programs,
        feeStructures,
      },
      summaryForAgent: `Retrieved academic catalog for ${company?.name || "School"}: ${programs.length} academic levels/courses and ${feeStructures.length} fee structure(s) found. Programs include: ${programs
        .slice(0, 4)
        .map((p) => `${p.name}${p.termFeeKES ? ` (Fee: KES ${p.termFeeKES})` : ""}`)
        .join(", ") || "None matching filter"}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "searchClinicServices",
  description: "Searches available medical specialties, consultation fees, and doctor hours under strict medical privacy standards.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    specialtyQuery: z.string().optional(),
  }),
  parameters: {
    specialtyQuery: "optional string",
  },
  execute: async (rawArgs, context) => {
    if (!context.companyId) {
      return { success: false, error: "Store companyId context required." };
    }

    const { specialtyQuery } = rawArgs as { specialtyQuery?: string };

    const services = await prisma.service.findMany({
      where: {
        companyId: context.companyId,
        status: "ACTIVE",
        ...(specialtyQuery
          ? {
            OR: [
              { name: { contains: specialtyQuery, mode: "insensitive" } },
              { description: { contains: specialtyQuery, mode: "insensitive" } },
            ],
          }
          : {}),
      },
      select: { id: true, name: true, description: true, price: true, duration: true, status: true },
      take: 15,
    });

    return {
      success: true,
      data: {
        servicesCount: services.length,
        services: services.map((s) => ({
          specialty: s.name,
          description: s.description,
          consultationFeeKES: s.price,
          duration: s.duration,
          available: s.status === "ACTIVE",
        })),
      },
      summaryForAgent: `Clinic offers ${services.length} registered clinical services/consultations. Consultations include: ${services.slice(0, 3).map((s) => `${s.name} (Fee: KES ${s.price})`).join(", ")}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "searchRealEstateProperties",
  description: "Searches verified real estate listings including location, bedrooms, pricing, amenities, and viewing availability.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    location: z.string().optional(),
    propertyType: z.string().optional(),
    minBedrooms: z.number().int().min(0).max(50).optional(),
    maxPrice: z.number().positive().optional(),
  }),
  parameters: {
    location: "optional string",
    propertyType: "optional string (For Sale, For Rent)",
    minBedrooms: "optional number",
    maxPrice: "optional number",
  },
  execute: async (rawArgs, context) => {
    if (!context.companyId) {
      return { success: false, error: "Store companyId context required." };
    }

    const { location, propertyType, minBedrooms, maxPrice } = rawArgs as {
      location?: string;
      propertyType?: string;
      minBedrooms?: number;
      maxPrice?: number;
    };

    // Query Property model
    const properties = await prisma.property.findMany({
      where: {
        ...(context.companyId ? { companyId: context.companyId } : {}),
        status: "AVAILABLE",
        ...(location ? { address: { contains: location, mode: "insensitive" } } : {}),
        ...(propertyType ? { type: propertyType } : {}),
        ...(minBedrooms ? { bedrooms: { gte: minBedrooms } } : {}),
        ...(maxPrice ? { price: { lte: maxPrice } } : {}),
      },
      select: {
        id: true,
        title: true,
        description: true,
        price: true,
        currency: true,
        type: true,
        bedrooms: true,
        bathrooms: true,
        address: true,
      },
      take: 15,
    });

    return {
      success: true,
      data: {
        propertiesCount: properties.length,
        listings: properties.map((p) => ({
          id: p.id,
          title: p.title,
          type: p.type,
          price: `${p.currency} ${p.price.toLocaleString()}`,
          bedrooms: p.bedrooms,
          bathrooms: p.bathrooms,
          address: p.address,
        })),
      },
      summaryForAgent: `Found ${properties.length} verified real estate listings. Top matches: ${properties.slice(0, 3).map((p) => `${p.title} (${p.bedrooms || 0} bed, ${p.currency} ${p.price.toLocaleString()})`).join(", ")}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "delegateToAgent",
  description: "Controlled agent-to-agent delegation: Passes an explicit subtask to another specialized store agent with depth and cycle guards.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.EXECUTE,
  costCredits: 0.5,
  inputSchema: z.object({
    targetAgentKey: z.string().min(2),
    subtaskBrief: z.string().min(5),
  }),
  parameters: {
    targetAgentKey: "string (INVENTORY_MANAGER, SUPPORT_AGENT, ORDER_FULFILMENT_AGENT, FINANCE_ASSISTANT, APPOINTMENT_AGENT, MARKETING_MANAGER, BUSINESS_ANALYST, SALES_AGENT)",
    subtaskBrief: "string",
  },
  execute: async (rawArgs, context) => {
    const { targetAgentKey, subtaskBrief } = rawArgs as {
      targetAgentKey: string;
      subtaskBrief: string;
    };

    // Guard recursion depth
    const currentDepth = context.delegationDepth || 0;
    if (currentDepth >= 2) {
      return {
        success: false,
        error: "Maximum agent delegation depth reached (2). Operation must be handled directly.",
      };
    }

    // Guard cycles (A -> B -> A)
    const chain = Array.isArray(context.delegationChain) ? context.delegationChain : [];
    const currentAgent = context.agentKey ? String(context.agentKey) : "";
    if (targetAgentKey === currentAgent || chain.includes(targetAgentKey)) {
      return {
        success: false,
        error: `Circular delegation detected: '${targetAgentKey}' is already in the active delegation chain.`,
      };
    }

    // Validate target agent exists and is STORE-level (prevent cross-level privilege escalation)
    const { WorkforceAgentRegistry } = await import("./agentRegistry");
    const targetDef = WorkforceAgentRegistry.getAgent(targetAgentKey as any);
    if (!targetDef || targetDef.level !== AgentWorkforceLevel.STORE) {
      return {
        success: false,
        error: `Target agent '${targetAgentKey}' is not a valid Store-level specialist agent.`,
      };
    }

    // Execute real child agent task via WorkforceOrchestrator
    const { workforceOrchestrator } = await import("./orchestrator");
    const childResult = await workforceOrchestrator.execute(
      {
        agentKey: targetDef.key,
        prompt: subtaskBrief,
        maxSteps: 3,
      },
      {
        ...context,
        agentKey: targetDef.key,
        allowedTools: undefined, // Resolved authoritatively for target agent
        permissionLevel: undefined,
        taskId: undefined, // Create dedicated linked child task
        delegationDepth: currentDepth + 1,
        delegationChain: [...chain, currentAgent].filter(Boolean),
      },
    );

    return {
      success: childResult.status === "COMPLETED" || childResult.status === "WAITING_APPROVAL",
      data: {
        delegatedTo: targetAgentKey,
        childTaskId: childResult.taskId,
        childStatus: childResult.status,
        childReply: childResult.reply,
        childToolCalls: childResult.toolCallsExecuted,
        creditsUsed: childResult.creditsUsed,
        depth: currentDepth + 1,
      },
      summaryForAgent: `Specialist '${targetDef.name}' (${targetAgentKey}) completed subtask [Status: ${childResult.status}]:\n${childResult.reply}`,
    };
  },
});

// ============================================================================
// TRACK 1: HIGH-IMPACT STORE DOMAIN TOOLS (CRM, ONBOARDING, FINANCE, INVENTORY)
// ============================================================================

WorkforceToolRegistry.registerTool({
  name: "searchLeadsAndInquiries",
  description: "Search CRM sales leads and customer inquiries for the store by stage, keyword, or status.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    query: z.string().optional(),
    stage: z.string().optional(),
    limit: z.number().int().min(1).max(25).optional(),
  }),
  parameters: {
    query: "optional string (name, phone, email, or message keyword)",
    stage: "optional string (cold, warm, hot, qualified, negotiating, converted, lost)",
    limit: "optional number (default 10, max 25)",
  },
  execute: async (args, context) => {
    const limit = Math.min(args.limit || 10, 25);
    const query = args.query?.trim();
    const stage = args.stage?.trim();

    const [leads, inquiries] = await Promise.all([
      prisma.lead
        .findMany({
          where: {
            companyId: context.companyId!,
            ...(stage ? { stage: { equals: stage, mode: "insensitive" } } : {}),
            ...(query
              ? {
                OR: [
                  { name: { contains: query, mode: "insensitive" } },
                  { phone: { contains: query, mode: "insensitive" } },
                  { email: { contains: query, mode: "insensitive" } },
                  { notes: { contains: query, mode: "insensitive" } },
                ],
              }
              : {}),
          },
          orderBy: { createdAt: "desc" },
          take: limit,
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            stage: true,
            preferredChannel: true,
            notes: true,
            lastMessageAt: true,
            createdAt: true,
          },
        })
        .catch(() => []),
      prisma.inquiry
        .findMany({
          where: {
            companyId: context.companyId!,
            ...(query
              ? {
                OR: [
                  { clientName: { contains: query, mode: "insensitive" } },
                  { clientEmail: { contains: query, mode: "insensitive" } },
                  { message: { contains: query, mode: "insensitive" } },
                ],
              }
              : {}),
          },
          orderBy: { receivedAt: "desc" },
          take: limit,
          select: {
            id: true,
            clientName: true,
            clientEmail: true,
            clientPhone: true,
            message: true,
            status: true,
            receivedAt: true,
          },
        })
        .catch(() => []),
    ]);

    return {
      success: true,
      data: {
        leadsCount: leads.length,
        inquiriesCount: inquiries.length,
        leads,
        inquiries,
      },
      summaryForAgent: `CRM Lookup: Found ${leads.length} lead(s) and ${inquiries.length} customer inquiry(ies). ${leads.length > 0
          ? `Recent leads: ${leads.slice(0, 3).map((l) => `${l.name || l.phone} [${l.stage}]`).join(", ")}.`
          : ""
        }`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "updateLeadStage",
  description: "Update a CRM lead's pipeline stage and append follow-up notes within the store tenant.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.EXECUTE,
  costCredits: 0.5,
  inputSchema: z.object({
    leadId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Valid 24-hex leadId required"),
    stage: z.enum(["cold", "warm", "hot", "qualified", "negotiating", "converted", "lost"]),
    notes: z.string().max(1000).optional(),
  }),
  parameters: {
    leadId: "string (24-hex Lead ID)",
    stage: "string (cold, warm, hot, qualified, negotiating, converted, lost)",
    notes: "optional string (CRM follow-up notes)",
  },
  execute: async (args, context) => {
    const existing = await prisma.lead.findFirst({
      where: { id: args.leadId, companyId: context.companyId! },
      select: { id: true, name: true, phone: true, stage: true, notes: true },
    });

    if (!existing) {
      return { success: false, error: `Lead '${args.leadId}' not found in this store.` };
    }

    const updatedNotes = args.notes
      ? [existing.notes, `[${new Date().toISOString().split("T")[0]}] ${args.notes}`].filter(Boolean).join("\n")
      : existing.notes;

    const updated = await prisma.lead.update({
      where: { id: existing.id },
      data: {
        stage: args.stage,
        notes: updatedNotes,
      },
      select: { id: true, name: true, phone: true, stage: true },
    });

    return {
      success: true,
      data: {
        leadId: updated.id,
        previousStage: existing.stage,
        newStage: updated.stage,
      },
      summaryForAgent: `Lead '${updated.name || updated.phone}' stage updated from '${existing.stage}' to '${updated.stage}'.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "auditStoreLaunchReadiness",
  description: "Comprehensive store launch-readiness audit checking catalog, product photos/descriptions, payment gateways, WhatsApp, website publication, and store profile.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({}).passthrough(),
  parameters: {},
  execute: async (_args, context) => {
    const companyId = context.companyId!;
    return withToolCache(`wf:launch_audit:${companyId}`, 60, async () => {
      const [company, totalProducts, missingImageProducts, website, whatsapp] = await Promise.all([
        prisma.company.findUnique({
          where: { id: companyId },
          select: {
            id: true,
            name: true,
            slug: true,
            category: true,
            description: true,
            contactEmail: true,
            contactPhone: true,
            currency: true,
            PaymentSettings: {
              select: {
                isMpesaEnabled: true,
                mpesaShortcode: true,
                isStripeEnabled: true,
                stripePublishableKey: true,
              },
            },
          },
        }),
        prisma.product.count({ where: { companyId } }),
        prisma.product.count({ where: { companyId, images: { isEmpty: true } } }).catch(() => 0),
        prisma.website.findUnique({
          where: { companyId },
          select: { id: true, status: true, publishedAt: true, templateKey: true },
        }).catch(() => null),
        (prisma as any).whatsAppAccount
          .findFirst({ where: { companyId, status: "CONNECTED" }, select: { id: true } })
          .catch(() => null),
      ]);

      if (!company) {
        return { success: false, error: "Store company record not found." };
      }

      const checks = [
        {
          area: "Store Profile",
          passed: Boolean(company.name && company.contactPhone && company.description),
          detail: company.description ? "Store identity & contact configured" : "Missing store description or contact phone",
        },
        {
          area: "Product Catalog",
          passed: totalProducts > 0,
          detail: totalProducts > 0 ? `${totalProducts} product(s) in catalog (${missingImageProducts} missing photos)` : "No products added yet",
        },
        {
          area: "Payment Gateway",
          passed: Boolean(company.PaymentSettings?.isMpesaEnabled || company.PaymentSettings?.isStripeEnabled),
          detail:
            company.PaymentSettings?.isMpesaEnabled || company.PaymentSettings?.isStripeEnabled
              ? "M-Pesa / Card payments configured"
              : "No online payment gateway enabled (configure M-Pesa or Card in Payments)",
        },
        {
          area: "Website Storefront",
          passed: website?.status === "PUBLISHED",
          detail: website?.status === "PUBLISHED" ? "Website is published live" : "Website is still in DRAFT or not initialized",
        },
        {
          area: "WhatsApp Commerce",
          passed: Boolean(whatsapp),
          detail: whatsapp ? "WhatsApp Business connected" : "WhatsApp not connected (optional but recommended)",
        },
      ];

      const passedCount = checks.filter((c) => c.passed).length;
      const readinessScore = Math.round((passedCount / checks.length) * 100);
      const blockers = checks.filter((c) => !c.passed).map((c) => `${c.area}: ${c.detail}`);

      return {
        success: true,
        data: {
          storeName: company.name,
          storeSlug: company.slug,
          readinessScore,
          passedChecks: passedCount,
          totalChecks: checks.length,
          checks,
          blockers,
        },
        summaryForAgent: `Store Launch Readiness for '${company.name}': ${readinessScore}/100 (${passedCount}/${checks.length} checks passed). ${blockers.length > 0 ? `Action required: ${blockers.join("; ")}` : "All launch prerequisites are complete!"
          }`,
      };
    });
  },
});

WorkforceToolRegistry.registerTool({
  name: "getInvoiceAndExpenseSummary",
  description: "Read-only financial summary of store invoices (billed, paid, overdue) and recorded business expenses over a period.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    days: z.number().int().min(1).max(365).optional(),
  }),
  parameters: {
    days: "optional number of lookback days (default 30, max 365)",
  },
  execute: async (args, context) => {
    const days = Math.min(args.days || 30, 365);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const companyId = context.companyId!;

    const [invoices, expenses] = await Promise.all([
      prisma.invoice
        .findMany({
          where: { companyId, issueDate: { gte: since } },
          select: { id: true, invoiceNumber: true, amount: true, amountPaid: true, amountDue: true, status: true, dueDate: true },
          take: 100,
        })
        .catch(() => [] as any[]),
      prisma.expense
        .findMany({
          where: { companyId, date: { gte: since } },
          select: { id: true, category: true, amount: true, status: true, vendor: true },
          take: 100,
        })
        .catch(() => [] as any[]),
    ]);

    const totalInvoiced = (invoices as any[]).reduce((s: number, i: any) => s + (i.amount || 0), 0);
    const totalCollected = (invoices as any[]).reduce((s: number, i: any) => s + (i.amountPaid || 0), 0);
    const totalOutstanding = (invoices as any[]).reduce((s: number, i: any) => s + (i.amountDue || 0), 0);
    const overdueCount = (invoices as any[]).filter((i: any) => i.status === "OVERDUE" || (i.amountDue > 0 && i.dueDate < new Date())).length;

    const totalExpenses = (expenses as any[]).reduce((s: number, e: any) => s + (e.amount || 0), 0);
    const expensesByCategory: Record<string, number> = {};
    for (const exp of expenses) {
      expensesByCategory[exp.category] = (expensesByCategory[exp.category] || 0) + (exp.amount || 0);
    }

    return {
      success: true,
      data: {
        periodDays: days,
        invoiceCount: invoices.length,
        totalInvoiced,
        totalCollected,
        totalOutstanding,
        overdueCount,
        expenseCount: expenses.length,
        totalExpenses,
        netCashFlow: totalCollected - totalExpenses,
        expensesByCategory,
      },
      summaryForAgent: `Financial Summary (${days}d): ${invoices.length} invoice(s) totaling KES ${totalInvoiced.toLocaleString()} (Collected: KES ${totalCollected.toLocaleString()}, Outstanding: KES ${totalOutstanding.toLocaleString()}, Overdue: ${overdueCount}). Expenses: KES ${totalExpenses.toLocaleString()} across ${expenses.length} record(s). Net Cash Position: KES ${(totalCollected - totalExpenses).toLocaleString()}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "getPaymentReconciliationReport",
  description: "Read-only payment reconciliation audit identifying unpaid orders, payment discrepancies, and payment exceptions.",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0.5,
  inputSchema: z.object({
    days: z.number().int().min(1).max(90).optional(),
  }),
  parameters: {
    days: "optional number of lookback days (default 30, max 90)",
  },
  execute: async (args, context) => {
    const days = Math.min(args.days || 30, 90);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const companyId = context.companyId!;

    const [orders, exceptions] = await Promise.all([
      prisma.customerOrder.findMany({
        where: { companyId, createdAt: { gte: since } },
        select: { id: true, totalPrice: true, totalFinalPrice: true, status: true, paymentStatus: true, paymentOption: true },
        take: 150,
      }),
      (prisma as any).paymentException
        ?.findMany({
          where: { companyId, createdAt: { gte: since } },
          take: 25,
        })
        .catch(() => []) ?? [],
    ]);

    const paidOrders = orders.filter((o) => o.paymentStatus === "COMPLETED" || (o.paymentStatus as any) === "PAID");
    const unpaidOrders = orders.filter((o) => o.paymentStatus !== "COMPLETED" && (o.paymentStatus as any) !== "PAID" && o.status !== "CANCELLED");
    const paidTotal = paidOrders.reduce((s, o) => s + (o.totalFinalPrice || o.totalPrice || 0), 0);
    const unpaidTotal = unpaidOrders.reduce((s, o) => s + (o.totalFinalPrice || o.totalPrice || 0), 0);

    return {
      success: true,
      data: {
        periodDays: days,
        totalOrders: orders.length,
        paidOrdersCount: paidOrders.length,
        paidTotalKES: paidTotal,
        unpaidOrdersCount: unpaidOrders.length,
        unpaidTotalKES: unpaidTotal,
        paymentExceptionsCount: Array.isArray(exceptions) ? exceptions.length : 0,
      },
      summaryForAgent: `Payment Reconciliation (${days}d): ${paidOrders.length} paid orders (KES ${paidTotal.toLocaleString()}), ${unpaidOrders.length} unpaid/pending orders (KES ${unpaidTotal.toLocaleString()}), ${Array.isArray(exceptions) ? exceptions.length : 0} payment exception(s).`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "adjustInventoryStock",
  description: "Propose an auditable stock quantity adjustment for a store product (Mandates Human Approval before mutating inventory).",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  requiresApproval: true,
  costCredits: 0.5,
  inputSchema: z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Valid 24-hex productId required"),
    deltaQuantity: z.number().int().refine((n) => n !== 0, "deltaQuantity must be non-zero"),
    reason: z.string().min(3),
  }),
  parameters: {
    productId: "string (24-hex Product ID)",
    deltaQuantity: "integer (positive to restock, negative to deduct)",
    reason: "string (audit reason, e.g. 'Supplier delivery received' or 'Stock count correction')",
  },
  execute: async (args, context) => {
    const product = await prisma.product.findFirst({
      where: { id: args.productId, companyId: context.companyId! },
      select: { id: true, name: true, quantity: true },
    });

    if (!product) {
      return { success: false, error: `Product '${args.productId}' not found in store catalog.` };
    }

    const currentQty = product.quantity || 0;
    const proposedQty = Math.max(0, currentQty + args.deltaQuantity);

    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "ADJUST_INVENTORY_STOCK",
        title: `Adjust Stock: ${product.name} (${args.deltaQuantity > 0 ? "+" : ""}${args.deltaQuantity})`,
        description: `Change '${product.name}' stock from ${currentQty} to ${proposedQty}. Reason: ${args.reason}`,
        proposedAction: {
          companyId: context.companyId,
          productId: product.id,
          productName: product.name,
          previousQuantity: currentQty,
          deltaQuantity: args.deltaQuantity,
          newQuantity: proposedQty,
          reason: args.reason,
        },
      },
      data: {
        productId: product.id,
        productName: product.name,
        previousQuantity: currentQty,
        proposedQuantity: proposedQty,
        status: "PENDING_APPROVAL",
      },
      summaryForAgent: `Stock adjustment for '${product.name}' (${currentQty} -> ${proposedQty}) queued for manager approval.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "preparePurchaseOrder",
  description: "Prepare a draft supplier purchase order for low-stock products (Mandates Human Approval before creating PO).",
  levelScope: [AgentWorkforceLevel.STORE],
  permissionRequired: AgentPermissionLevel.HUMAN_APPROVAL_REQUIRED,
  requiresApproval: true,
  costCredits: 1.0,
  inputSchema: z.object({
    supplierId: z.string().optional(),
    lowStockThreshold: z.number().int().min(1).max(100).optional(),
    reorderTargetQuantity: z.number().int().min(1).max(500).optional(),
    notes: z.string().optional(),
  }),
  parameters: {
    supplierId: "optional string (24-hex Supplier ID)",
    lowStockThreshold: "optional integer (default 5)",
    reorderTargetQuantity: "optional integer (default 20 units per SKU)",
    notes: "optional string",
  },
  execute: async (args, context) => {
    const companyId = context.companyId!;
    const threshold = args.lowStockThreshold || 5;
    const targetQty = args.reorderTargetQuantity || 20;

    const [lowStock, supplier] = await Promise.all([
      prisma.product.findMany({
        where: { companyId, quantity: { lte: threshold } },
        select: { id: true, name: true, quantity: true, sellingPrice: true },
        take: 15,
      }),
      args.supplierId && /^[0-9a-fA-F]{24}$/.test(args.supplierId)
        ? prisma.supplier.findFirst({ where: { id: args.supplierId, companyId }, select: { id: true, name: true } }).catch(() => null)
        : prisma.supplier.findFirst({ where: { companyId }, select: { id: true, name: true } }).catch(() => null),
    ]);

    if (lowStock.length === 0) {
      return {
        success: true,
        requiresApproval: false,
        data: { itemsCount: 0 },
        summaryForAgent: `No products are currently at or below threshold (${threshold}). No purchase order needed.`,
      };
    }

    const lineItems = lowStock.map((p) => {
      const qtyToOrder = Math.max(1, targetQty - (p.quantity || 0));
      const unitCost = Math.round((p.sellingPrice || 0) * 0.65);
      return {
        productId: p.id,
        name: p.name,
        currentQty: p.quantity || 0,
        orderQty: qtyToOrder,
        unitCost,
        lineTotal: qtyToOrder * unitCost,
      };
    });

    const estimatedSubtotal = lineItems.reduce((s, it) => s + it.lineTotal, 0);

    return {
      success: true,
      requiresApproval: true,
      approvalPayload: {
        actionType: "CREATE_PURCHASE_ORDER",
        title: `Draft Purchase Order (${lineItems.length} SKUs — Est. KES ${estimatedSubtotal.toLocaleString()})`,
        description: `Replenish ${lineItems.length} low-stock SKU(s)${supplier ? ` via supplier ${supplier.name}` : ""}.`,
        proposedAction: {
          companyId,
          supplierId: supplier?.id || null,
          supplierName: supplier?.name || "Unassigned Supplier",
          items: lineItems,
          estimatedSubtotal,
          notes: args.notes || "AI Inventory Controller automated restock proposal",
        },
      },
      data: {
        supplierName: supplier?.name || "Unassigned Supplier",
        itemsCount: lineItems.length,
        estimatedSubtotal,
        status: "PENDING_APPROVAL",
      },
      summaryForAgent: `Purchase Order proposal prepared for ${lineItems.length} low-stock SKU(s) (Est. KES ${estimatedSubtotal.toLocaleString()}) and submitted for manager approval.`,
    };
  },
});

// ============================================================================
// TRACK 4: PLATFORM & MARKETPLACE TELEMETRY TOOLS (ACTIVATION, CHURN, LIQUIDITY)
// ============================================================================

WorkforceToolRegistry.registerTool({
  name: "getPlatformStoreActivationMetrics",
  description: "Identify recently registered SalesmanPro stores that have not added products or published their storefront.",
  levelScope: [AgentWorkforceLevel.PLATFORM, AgentWorkforceLevel.MARKETPLACE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({
    lookbackDays: z.number().int().min(1).max(90).optional(),
  }),
  parameters: {
    lookbackDays: "optional integer (default 14 days)",
  },
  execute: async (args) => {
    const days = Math.min(args.lookbackDays || 14, 90);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const recentStores = await prisma.company.findMany({
      where: { createdAt: { gte: since }, AND: isUnset("deletedAt") },
      select: {
        id: true,
        name: true,
        slug: true,
        category: true,
        createdAt: true,
        _count: { select: { Product: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const stalledStores = recentStores.filter((s) => s._count.Product === 0);
    const activatedStores = recentStores.filter((s) => s._count.Product > 0);
    const activationRatePct = recentStores.length > 0 ? Math.round((activatedStores.length / recentStores.length) * 100) : 100;

    return {
      success: true,
      data: {
        lookbackDays: days,
        totalNewStores: recentStores.length,
        activatedCount: activatedStores.length,
        stalledCount: stalledStores.length,
        activationRatePct,
        stalledSample: stalledStores.slice(0, 10).map((s) => ({
          id: s.id,
          name: s.name,
          category: s.category,
          createdAt: s.createdAt,
        })),
      },
      summaryForAgent: `Store Activation (${days}d): ${recentStores.length} new stores registered; ${activatedStores.length} activated (${activationRatePct}%), ${stalledStores.length} stalled with 0 products.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "getPlatformChurnSignals",
  description: "Detect active SalesmanPro stores showing declining or zero order activity over the past 30 days.",
  levelScope: [AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({
    inactiveDays: z.number().int().min(7).max(180).optional(),
  }),
  parameters: {
    inactiveDays: "optional integer (default 30 days)",
  },
  execute: async (args) => {
    const inactiveDays = Math.min(args.inactiveDays || 30, 180);
    const cutoff = new Date(Date.now() - inactiveDays * 24 * 60 * 60 * 1000);

    const [totalActiveStores, activeOrderingStores] = await Promise.all([
      prisma.company.count({ where: { AND: isUnset("deletedAt") } }),
      prisma.customerOrder
        .groupBy({
          by: ["companyId"],
          where: { createdAt: { gte: cutoff } },
          _count: { id: true },
        })
        .catch(() => []),
    ]);

    const activeStoreCount = activeOrderingStores.length;
    const atRiskCount = Math.max(0, totalActiveStores - activeStoreCount);

    return {
      success: true,
      data: {
        inactiveDays,
        totalActiveStores,
        storesWithRecentOrders: activeStoreCount,
        atRiskInactiveStores: atRiskCount,
        retentionRatePct: totalActiveStores > 0 ? Math.round((activeStoreCount / totalActiveStores) * 100) : 100,
      },
      summaryForAgent: `SaaS Churn Audit (${inactiveDays}d): ${activeStoreCount}/${totalActiveStores} stores recorded orders; ${atRiskCount} store(s) had zero orders and may require retention outreach.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "getMarketplaceLiquidityMetrics",
  description: "Analyze Ghuba marketplace supply vs demand balance, active listing counts, open supply gaps, and order volume.",
  levelScope: [AgentWorkforceLevel.MARKETPLACE],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({}),
  parameters: {},
  execute: async () => {
    const [activeListings, openGaps, recentOrders] = await Promise.all([
      prisma.marketplaceListings.count({ where: { isAvailable: true } }).catch(() => 0),
      prisma.marketplaceSupplyGap.findMany({
        where: { status: "OPEN" },
        orderBy: { unmetSearchVolume: "desc" },
        take: 10,
      }).catch(() => [] as any[]),
      prisma.customerOrder.count({
        where: { createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
      }).catch(() => 0),
    ]);

    const totalUnmetSearches = (openGaps as any[]).reduce((s: number, g: any) => s + (g.unmetSearchVolume || 0), 0);

    return {
      success: true,
      data: {
        activeListingsCount: activeListings,
        openSupplyGapsCount: openGaps.length,
        totalUnmetSearchVolume: totalUnmetSearches,
        ordersLast30Days: recentOrders,
        topGaps: openGaps.slice(0, 5).map((g) => ({
          category: g.category,
          location: g.location,
          unmetSearchVolume: g.unmetSearchVolume,
          activeListingCount: g.activeListingCount,
        })),
      },
      summaryForAgent: `Ghuba Liquidity Audit: ${activeListings} active listings, ${recentOrders} platform orders (30d), ${openGaps.length} open supply gaps totaling ${totalUnmetSearches} unmet buyer searches.`,
    };
  },
});

// ============================================================================
// CRM & LEAD MANAGEMENT WORKFORCE TOOLS (Phase 8 — Tenant & Scope Isolated)
// ============================================================================

WorkforceToolRegistry.registerTool({
  name: "searchCrmLeads",
  description: "Search CRM leads within the authorized tenant and scope (Platform Acquisition CRM for Super Admin, or Store CRM for store agents).",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({
    search: z.string().optional(),
    stage: z.string().optional(),
    view: z.string().optional(),
    limit: z.number().int().min(1).max(25).optional(),
  }),
  parameters: {
    search: "optional string",
    stage: "optional string",
    view: "optional string (all, new, uncontacted, engaged, qualified, follow_up_due, converted)",
    limit: "optional number (1-25)",
  },
  execute: async (args, context) => {
    const { LeadService } = await import("@/lib/crm/leadService");
    const { GHUBA_PLATFORM_COMPANY_ID } = await import("@/lib/crm/constants");
    const isPlatform = context.level === AgentWorkforceLevel.PLATFORM && context.isSuperAdmin;
    const companyId = isPlatform ? GHUBA_PLATFORM_COMPANY_ID : context.companyId!;
    const crmScope = isPlatform ? "PLATFORM" : "STORE";

    const res = await LeadService.listLeads({
      companyId,
      crmScope,
      search: args.search,
      stage: args.stage,
      view: args.view || "all",
      limit: args.limit || 10,
      page: 1,
    });

    return {
      success: true,
      data: {
        crmScope,
        total: res.pagination.total,
        leads: res.leads.map((l) => ({
          id: l.id,
          name: l.businessName || l.name,
          email: l.email,
          phone: l.phone,
          stage: l.stage,
          leadScore: l.leadScore,
          scoreTier: l.scoreTier,
          businessType: l.businessType,
        })),
      },
      summaryForAgent: `Found ${res.pagination.total} ${crmScope} CRM lead(s). Showing top ${res.leads.length}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "getCrmPipelineAnalytics",
  description: "Retrieve real CRM pipeline counts, conversion rate, data quality score, and outreach engagement metrics.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({}),
  parameters: {},
  execute: async (_args, context) => {
    const { LeadService } = await import("@/lib/crm/leadService");
    const { GHUBA_PLATFORM_COMPANY_ID } = await import("@/lib/crm/constants");
    const isPlatform = context.level === AgentWorkforceLevel.PLATFORM && context.isSuperAdmin;
    const companyId = isPlatform ? GHUBA_PLATFORM_COMPANY_ID : context.companyId!;
    const crmScope = isPlatform ? "PLATFORM" : "STORE";

    const analytics = await LeadService.getDashboardAnalytics(companyId, crmScope);
    return {
      success: true,
      data: { crmScope, overview: analytics.overview, dataQuality: analytics.dataQuality, engagement: analytics.engagement },
      summaryForAgent: `${crmScope} CRM Summary: ${analytics.overview.totalLeads} leads (${analytics.overview.eligibleForEmail} email-eligible, ${analytics.overview.convertedLeads} converted, ${analytics.overview.followUpDue} follow-ups due). Data Quality Score: ${analytics.dataQuality.score}/100.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "getCrmLeadsNeedingAttention",
  description: "Identify high-priority leads with overdue follow-ups, recent replies, or high intent scores awaiting action.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.READ,
  costCredits: 0,
  inputSchema: z.object({ limit: z.number().int().min(1).max(20).optional() }),
  parameters: { limit: "optional number (1-20)" },
  execute: async (args, context) => {
    const { LeadService } = await import("@/lib/crm/leadService");
    const { GHUBA_PLATFORM_COMPANY_ID } = await import("@/lib/crm/constants");
    const isPlatform = context.level === AgentWorkforceLevel.PLATFORM && context.isSuperAdmin;
    const companyId = isPlatform ? GHUBA_PLATFORM_COMPANY_ID : context.companyId!;
    const crmScope = isPlatform ? "PLATFORM" : "STORE";

    const [due, hot] = await Promise.all([
      LeadService.listLeads({ companyId, crmScope, view: "follow_up_due", limit: args.limit || 8 }),
      LeadService.listLeads({ companyId, crmScope, view: "conversion_pending", sortBy: "leadScore", sortOrder: "desc", limit: args.limit || 8 }),
    ]);

    return {
      success: true,
      data: {
        followUpDueCount: due.pagination.total,
        conversionPendingCount: hot.pagination.total,
        followUpDue: due.leads.map((l) => ({ id: l.id, name: l.businessName || l.name, stage: l.stage, nextFollowUpAt: l.nextFollowUpAt })),
        conversionPending: hot.leads.map((l) => ({ id: l.id, name: l.businessName || l.name, stage: l.stage, score: l.leadScore })),
      },
      summaryForAgent: `${due.pagination.total} lead(s) have follow-ups due and ${hot.pagination.total} high-intent lead(s) are pending conversion.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "createCrmLeadTask",
  description: "Schedule a follow-up task, call, or onboarding reminder on a CRM lead.",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.EXECUTE,
  costCredits: 0.2,
  inputSchema: z.object({
    leadId: z.string().min(12),
    title: z.string().min(2).max(200),
    type: z.enum(["FOLLOW_UP", "CALL", "MEETING", "DEMO", "EMAIL_FOLLOW_UP", "ONBOARDING"]).optional(),
    dueDaysFromNow: z.number().int().min(0).max(90).optional(),
  }),
  parameters: {
    leadId: "string (Lead ObjectId)",
    title: "string",
    type: "optional FOLLOW_UP | CALL | MEETING | DEMO | EMAIL_FOLLOW_UP | ONBOARDING",
    dueDaysFromNow: "optional number of days",
  },
  execute: async (args, context) => {
    const { GHUBA_PLATFORM_COMPANY_ID } = await import("@/lib/crm/constants");
    const isPlatform = context.level === AgentWorkforceLevel.PLATFORM && context.isSuperAdmin;
    const companyId = isPlatform ? GHUBA_PLATFORM_COMPANY_ID : context.companyId!;
    const crmScope = isPlatform ? "PLATFORM" : "STORE";

    const lead = await prisma.lead.findFirst({
      where: { id: args.leadId, companyId, ...(isPlatform ? { crmScope: "PLATFORM" } : { crmScope: { not: "PLATFORM" } }) },
    });
    if (!lead) return { success: false, error: "Lead not found in authorized workspace." };

    const dueAt = new Date(Date.now() + (args.dueDaysFromNow ?? 2) * 24 * 60 * 60 * 1000);
    const task = await prisma.leadTask.create({
      data: {
        companyId,
        leadId: lead.id,
        crmScope,
        title: args.title,
        type: args.type || "FOLLOW_UP",
        priority: "MEDIUM",
        dueAt,
        createdByUserId: context.userId || null,
      },
    });
    await prisma.lead.update({ where: { id: lead.id }, data: { nextFollowUpAt: dueAt, lastActivityAt: new Date() } });

    return {
      success: true,
      data: { taskId: task.id, title: task.title, dueAt },
      summaryForAgent: `Scheduled task "${task.title}" for lead "${lead.businessName || lead.name || lead.email}" due ${dueAt.toISOString().slice(0, 10)}.`,
    };
  },
});

WorkforceToolRegistry.registerTool({
  name: "draftCrmLeadOutreach",
  description: "Draft a personalized, verified-capability email for a specific CRM lead (never auto-sends; requires human review).",
  levelScope: [AgentWorkforceLevel.STORE, AgentWorkforceLevel.PLATFORM],
  permissionRequired: AgentPermissionLevel.RECOMMEND,
  costCredits: 0.5,
  inputSchema: z.object({
    leadId: z.string().min(12),
    purpose: z.string().optional(),
  }),
  parameters: { leadId: "string (Lead ObjectId)", purpose: "optional string" },
  execute: async (args, context) => {
    const { LeadAiService } = await import("@/lib/crm/leadAiService");
    const { GHUBA_PLATFORM_COMPANY_ID } = await import("@/lib/crm/constants");
    const isPlatform = context.level === AgentWorkforceLevel.PLATFORM && context.isSuperAdmin;
    const companyId = isPlatform ? GHUBA_PLATFORM_COMPANY_ID : context.companyId!;
    const crmScope = isPlatform ? "PLATFORM" : "STORE";

    const draft = await LeadAiService.draftLeadEmail({
      leadId: args.leadId,
      companyId,
      crmScope,
      userId: context.userId || "system",
      purpose: args.purpose,
    });

    return {
      success: true,
      data: draft,
      summaryForAgent: `Drafted personalized outreach email with subject "${draft.subject}". Ready for human review before sending.`,
    };
  },
});




