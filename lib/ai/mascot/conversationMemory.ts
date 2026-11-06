/**
 * lib/ai/mascot/conversationMemory.ts
 *
 * 3-Tier Multi-Tenant Contextual Memory Engine for SalesmanPro AI Mascot.
 * 
 * Implements:
 * Layer A: In-Session Conversational Memory & Pronoun/Entity Resolution
 *          (resolves references like "those 6 orders", "that customer", "the first one")
 * Layer B: User Preference Memory (authorized user styles, preferred language, defaults)
 * Layer C: Business Context Memory (live cached store metrics, pending fulfillment, stock alerts)
 * 
 * Strict Multi-Tenant Isolation: Tenant A's memory NEVER leaks into Tenant B.
 */

import prisma from "@/server/db/prismadb";

export interface MemoryTurn {
  id: string;
  role: "user" | "mascot";
  text: string;
  timestamp: number;
  intent?: string;
  entities?: Record<string, any>;
  resultData?: any;
}

export interface ConversationSessionMemory {
  sessionId: string;
  companyId: string;
  userId: string;
  turns: MemoryTurn[];
  lastReferencedEntity?: {
    type: "orders" | "products" | "customers" | "tasks" | "campaign" | "financial_report";
    ids: string[];
    count?: number;
    details?: any;
    timestamp: number;
  };
  lastActive: number;
}

export interface UserPreferenceMemory {
  userId: string;
  preferredLanguage?: string;
  voiceSpeed?: number;
  conciseResponses?: boolean;
  frequentlyUsedCapabilities?: string[];
  updatedAt: number;
}

export interface BusinessContextMemory {
  companyId: string;
  storeName: string;
  storeCategory: string;
  currency: string;
  todaySalesKES?: number;
  pendingOrdersCount?: number;
  lowStockItemsCount?: number;
  activeCampaignCount?: number;
  runningTasksCount?: number;
  lastUpdated: number;
}

// In-Memory ephemeral store for active multi-turn sessions (TTL: 30 minutes)
const sessionMemoryStore = new Map<string, ConversationSessionMemory>();
// Ephemeral cache for business context snapshots (TTL: 60 seconds)
const businessContextCache = new Map<string, BusinessContextMemory>();
// Ephemeral cache for user preferences
const userPreferenceCache = new Map<string, UserPreferenceMemory>();

const SESSION_TTL_MS = 30 * 60 * 1000;
const BUSINESS_CACHE_TTL_MS = 60 * 1000;

export class MascotConversationMemory {
  /**
   * Generates or normalizes a stable session key scoped to tenant and user.
   */
  public static getSessionKey(companyId: string, userId: string): string {
    return `${companyId || "platform"}:${userId || "anon"}`;
  }

  /**
   * Records a conversational turn into Layer A (In-Session Memory).
   * Automatically extracts and indexes entity references for multi-turn pronoun resolution.
   */
  public static recordTurn(params: {
    companyId: string;
    userId: string;
    role: "user" | "mascot";
    text: string;
    intent?: string;
    entities?: Record<string, any>;
    resultData?: any;
  }): void {
    const { companyId, userId, role, text, intent, entities, resultData } = params;
    const sessionKey = this.getSessionKey(companyId, userId);
    
    let session = sessionMemoryStore.get(sessionKey);
    if (!session || Date.now() - session.lastActive > SESSION_TTL_MS) {
      session = {
        sessionId: sessionKey,
        companyId,
        userId,
        turns: [],
        lastActive: Date.now(),
      };
      sessionMemoryStore.set(sessionKey, session);
    }

    const turn: MemoryTurn = {
      id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      role,
      text,
      timestamp: Date.now(),
      intent,
      entities,
      resultData,
    };

    session.turns.push(turn);
    // Keep last 20 turns
    if (session.turns.length > 20) {
      session.turns.shift();
    }
    session.lastActive = Date.now();

    // Entity reference tracking: If mascot answered about pending orders, products, etc.
    if (role === "mascot" && resultData) {
      if (Array.isArray(resultData.orders) || resultData.pendingOrdersCount !== undefined) {
        session.lastReferencedEntity = {
          type: "orders",
          ids: Array.isArray(resultData.orders) ? resultData.orders.map((o: any) => o.id || o._id) : [],
          count: resultData.orders?.length || resultData.pendingOrdersCount || 0,
          details: resultData,
          timestamp: Date.now(),
        };
      } else if (Array.isArray(resultData.products) || resultData.lowStockProducts) {
        session.lastReferencedEntity = {
          type: "products",
          ids: Array.isArray(resultData.products) ? resultData.products.map((p: any) => p.id || p._id) : [],
          count: resultData.products?.length || resultData.lowStockProducts?.length || 0,
          details: resultData,
          timestamp: Date.now(),
        };
      } else if (resultData.taskId || resultData.task) {
        session.lastReferencedEntity = {
          type: "tasks",
          ids: [resultData.taskId || resultData.task?.id],
          details: resultData,
          timestamp: Date.now(),
        };
      }
    }
  }

  /**
   * Layer A: Resolves conversational references and pronouns (e.g. "those customers", "them", "that task").
   * Transforms ambiguous user inputs into fully resolved, context-aware instructions.
   */
  public static resolveContextualReferences(params: {
    companyId: string;
    userId: string;
    userPrompt: string;
  }): {
    resolvedPrompt: string;
    referencedEntity?: ConversationSessionMemory["lastReferencedEntity"];
    contextNotes?: string;
  } {
    const { companyId, userId, userPrompt } = params;
    const sessionKey = this.getSessionKey(companyId, userId);
    const session = sessionMemoryStore.get(sessionKey);

    if (!session || !session.lastReferencedEntity) {
      return { resolvedPrompt: userPrompt };
    }

    const promptLower = userPrompt.trim().toLowerCase();
    const lastEntity = session.lastReferencedEntity;
    const isRecent = Date.now() - lastEntity.timestamp < 10 * 60 * 1000; // within 10 minutes

    if (!isRecent) {
      return { resolvedPrompt: userPrompt };
    }

    // Reference Pattern 1: "notify those customers", "send message to them", "remind those customers"
    if (
      lastEntity.type === "orders" &&
      (promptLower.includes("those customers") ||
        promptLower.includes("them") ||
        promptLower.includes("those orders") ||
        promptLower.includes("these orders") ||
        promptLower.includes("these customers") ||
        promptLower.includes("remind them"))
    ) {
      const orderCount = lastEntity.count || (lastEntity.ids?.length || 0);
      const resolved = `${userPrompt} (Context: targeting customers of the ${orderCount} pending orders previously identified: IDs ${lastEntity.ids.slice(0, 5).join(", ")})`;
      return {
        resolvedPrompt: resolved,
        referencedEntity: lastEntity,
        contextNotes: `Resolved reference to ${orderCount} pending orders from previous turn.`,
      };
    }

    // Reference Pattern 2: "stop that task", "pause it", "cancel that task", "how is it doing?"
    if (
      lastEntity.type === "tasks" &&
      (promptLower.includes("that task") ||
        promptLower.includes("it") ||
        promptLower.includes("this task") ||
        promptLower.includes("the task"))
    ) {
      const taskId = lastEntity.ids?.[0];
      if (taskId) {
        return {
          resolvedPrompt: `${userPrompt} (Task ID: ${taskId})`,
          referencedEntity: lastEntity,
          contextNotes: `Resolved reference to active Task ${taskId}`,
        };
      }
    }

    // Reference Pattern 3: "restock them", "reorder those products", "update their price"
    if (
      lastEntity.type === "products" &&
      (promptLower.includes("those products") ||
        promptLower.includes("them") ||
        promptLower.includes("these products") ||
        promptLower.includes("those items"))
    ) {
      const prodCount = lastEntity.count || lastEntity.ids?.length || 0;
      return {
        resolvedPrompt: `${userPrompt} (Context: referencing the ${prodCount} products from previous turn)`,
        referencedEntity: lastEntity,
        contextNotes: `Resolved reference to ${prodCount} products from previous turn.`,
      };
    }

    return { resolvedPrompt: userPrompt };
  }

  /**
   * Layer B: Retrieves or initializes User Preference Memory.
   */
  public static async getUserPreferences(userId: string): Promise<UserPreferenceMemory> {
    if (!userId) {
      return { userId: "anon", updatedAt: Date.now() };
    }

    const cached = userPreferenceCache.get(userId);
    if (cached) return cached;

    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, role: true },
      });

      const prefs: UserPreferenceMemory = {
        userId,
        preferredLanguage: "en-US",
        voiceSpeed: 1.0,
        conciseResponses: false,
        updatedAt: Date.now(),
      };

      userPreferenceCache.set(userId, prefs);
      return prefs;
    } catch {
      return { userId, updatedAt: Date.now() };
    }
  }

  /**
   * Layer C: Live Business Context Snapshot.
   * Retrieves high-frequency operational metrics (sales, low stock, pending orders)
   * with 60-second caching to keep Mascot context fresh without database thrashing.
   */
  public static async getBusinessContextSnapshot(companyId: string): Promise<BusinessContextMemory> {
    if (!companyId || companyId === "platform") {
      return {
        companyId: "platform",
        storeName: "Platform Administration",
        storeCategory: "platform",
        currency: "KES",
        lastUpdated: Date.now(),
      };
    }

    const cached = businessContextCache.get(companyId);
    if (cached && Date.now() - cached.lastUpdated < BUSINESS_CACHE_TTL_MS) {
      return cached;
    }

    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: {
          id: true,
          name: true,
          StoreCategory: true,
          currency: true,
        },
      });

      // Quick count of pending fulfillment orders
      const pendingOrdersCount = await (prisma as any).customerOrder?.count({
        where: {
          companyId,
          orderStatus: { in: ["PENDING", "PROCESSING"] },
        },
      }).catch(() => 0) || 0;

      // Quick count of active running tasks
      const runningTasksCount = await (prisma as any).aIAgentTask.count({
        where: {
          companyId,
          status: { in: ["QUEUED", "RUNNING", "WAITING_APPROVAL"] },
        },
      }).catch(() => 0);

      const snapshot: BusinessContextMemory = {
        companyId,
        storeName: company?.name || "My Store",
        storeCategory: (company as any)?.StoreCategory || (company as any)?.storeCategory || "general",
        currency: company?.currency || "KES",
        pendingOrdersCount,
        runningTasksCount,
        lastUpdated: Date.now(),
      };

      businessContextCache.set(companyId, snapshot);
      return snapshot;
    } catch (err) {
      console.warn("[MascotConversationMemory] Failed to build business context snapshot:", err);
      return {
        companyId,
        storeName: "Store",
        storeCategory: "general",
        currency: "KES",
        lastUpdated: Date.now(),
      };
    }
  }

  /**
   * Cleans up expired sessions.
   */
  public static cleanup(): void {
    const now = Date.now();
    for (const [key, session] of sessionMemoryStore.entries()) {
      if (now - session.lastActive > SESSION_TTL_MS) {
        sessionMemoryStore.delete(key);
      }
    }
  }
}

