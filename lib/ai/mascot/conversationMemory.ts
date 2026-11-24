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
import {
  MascotActionCard,
  MascotConversation,
  MascotMessage,
  MascotReferencedEntity,
} from "./types";

const isValidObjectId = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-fA-F]{24}$/.test(id));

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
  voiceVolume?: number;
  voiceType?: "friendly" | "professional" | "executive";
  chimesEnabled?: boolean;
  listeningTimeoutSec?: number;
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
// Write-through cache for persistent conversation threads keyed by conversationId
const persistentConversationCache = new Map<string, MascotConversation>();
// Maps `${companyId || "platform"}:${userId}:${agentKey}` -> active conversationId
const activeConversationByScope = new Map<string, string>();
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
      } else if (Array.isArray(resultData.products) || Array.isArray(resultData.lowStockProducts) || Array.isArray(resultData.lowStock)) {
        const prodArr = Array.isArray(resultData.products)
          ? resultData.products
          : Array.isArray(resultData.lowStockProducts)
            ? resultData.lowStockProducts
            : resultData.lowStock;
        session.lastReferencedEntity = {
          type: "products",
          ids: prodArr.map((p: any) => p.id || p._id).filter(Boolean),
          count: prodArr.length,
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
      } else if (
        resultData.grossOrderValue !== undefined ||
        resultData.netRevenue !== undefined ||
        resultData.collectedRevenue !== undefined
      ) {
        session.lastReferencedEntity = {
          type: "financial_report",
          ids: [],
          count: resultData.orderCount || 0,
          details: resultData,
          timestamp: Date.now(),
        };
      } else if (Array.isArray(resultData.customers) || resultData.customerCount !== undefined) {
        const custArr = Array.isArray(resultData.customers) ? resultData.customers : [];
        session.lastReferencedEntity = {
          type: "customers",
          ids: custArr.map((c: any) => c.id || c._id).filter(Boolean),
          count: custArr.length || resultData.customerCount || 0,
          details: resultData,
          timestamp: Date.now(),
        };
      } else if (resultData.campaignId || resultData.campaign) {
        session.lastReferencedEntity = {
          type: "campaign",
          ids: [resultData.campaignId || resultData.campaign?.id].filter(Boolean),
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

    // Reference Pattern 4: Sales / financial report follow-ups ("How does that compare with yesterday?", "What about yesterday?", "Show me more")
    if (
      lastEntity.type === "financial_report" &&
      (/\b(compare\s+(?:that\s+)?with|how\s+does\s+(?:that|it|this)\s+compare|what\s+about\s+(?:yesterday|last\s+week|this\s+week|last\s+month)|vs\s+yesterday|show\s+me\s+more|open\s+that)\b/i.test(
        promptLower,
      ))
    ) {
      const prevSales = lastEntity.details?.grossOrderValue ?? lastEntity.details?.netRevenue ?? 0;
      const prevOrders = lastEntity.details?.orderCount ?? lastEntity.count ?? 0;
      return {
        resolvedPrompt: `${userPrompt} (Sales Report Context: previous period had KES ${Number(prevSales).toLocaleString()} across ${prevOrders} orders)`,
        referencedEntity: lastEntity,
        contextNotes: `Resolved follow-up against previous financial report (KES ${Number(prevSales).toLocaleString()}, ${prevOrders} orders).`,
      };
    }

    // Reference Pattern 5: Orders period follow-up ("What about yesterday?", "How about this week?")
    if (
      lastEntity.type === "orders" &&
      /\b(what\s+about\s+(?:yesterday|today|this\s+week|last\s+week)|compare\s+with\s+yesterday|show\s+me\s+more|open\s+that)\b/i.test(
        promptLower,
      )
    ) {
      return {
        resolvedPrompt: `Check orders: ${userPrompt} (Context: follow-up to previous orders query with ${lastEntity.count || 0} orders)`,
        referencedEntity: lastEntity,
        contextNotes: `Resolved follow-up period query against previous orders context.`,
      };
    }

    // Reference Pattern 6: Generic "open that" / "show me more" / "cancel it"
    if (/^(open that|show me more|cancel it|stop it|do the same)$/i.test(promptLower)) {
      return {
        resolvedPrompt: `${userPrompt} (Context: referring to recent ${lastEntity.type}${lastEntity.count ? ` — ${lastEntity.count} item(s)` : ""})`,
        referencedEntity: lastEntity,
        contextNotes: `Resolved generic reference "${userPrompt}" to ${lastEntity.type}.`,
      };
    }

    return { resolvedPrompt: userPrompt };
  }

  /**
   * Layer B: Updates & persists User Preference Memory (in-memory write-through + MongoDB AIAgentMemory).
   * Enables cross-device sync of voice volume, profile, speed, chimes, and language across Web/Desktop/Android.
   */
  public static updateUserPreferences(
    userId: string,
    patch: Partial<Omit<UserPreferenceMemory, "userId" | "updatedAt">>,
  ): UserPreferenceMemory {
    const key = userId || "anon";
    const existing = userPreferenceCache.get(key) || {
      userId: key,
      preferredLanguage: "en-KE",
      voiceSpeed: 1.0,
      voiceVolume: 1.0,
      voiceType: "friendly" as const,
      chimesEnabled: true,
      listeningTimeoutSec: 45,
      conciseResponses: false,
      updatedAt: Date.now(),
    };
    const updated: UserPreferenceMemory = {
      ...existing,
      ...patch,
      userId: key,
      updatedAt: Date.now(),
    };
    userPreferenceCache.set(key, updated);
    return updated;
  }

  /**
   * Async DB-backed persistence for User Preference Memory via `prisma.aIAgentMemory`.
   */
  public static async saveUserPreferencesToDb(
    userId: string,
    patch: Partial<Omit<UserPreferenceMemory, "userId" | "updatedAt">>,
    companyId?: string | null,
  ): Promise<UserPreferenceMemory> {
    const updated = this.updateUserPreferences(userId, patch);
    if (!userId || userId === "anon") return updated;

    const memKey = `mascot_user_prefs:${userId}`;
    const validCompanyId = isValidObjectId(companyId) ? companyId : null;
    try {
      const existing = await prisma.aIAgentMemory.findFirst({
        where: { key: memKey, scope: "CONVERSATION" },
        select: { id: true },
      });
      if (existing) {
        await prisma.aIAgentMemory.update({
          where: { id: existing.id },
          data: {
            content: JSON.stringify(updated),
            metadata: { kind: "USER_VOICE_PREFERENCES", userId } as any,
          },
        });
      } else {
        await prisma.aIAgentMemory.create({
          data: {
            companyId: validCompanyId,
            scope: "CONVERSATION",
            key: memKey,
            content: JSON.stringify(updated),
            metadata: { kind: "USER_VOICE_PREFERENCES", userId } as any,
          },
        });
      }
    } catch (err) {
      console.warn("[MascotConversationMemory] Failed to persist user preferences to DB:", err);
    }
    return updated;
  }

  /**
   * Layer B: Retrieves User Preference Memory (write-through cache backed by MongoDB AIAgentMemory).
   */
  public static async getUserPreferences(userId: string): Promise<UserPreferenceMemory> {
    if (!userId) {
      return { userId: "anon", updatedAt: Date.now() };
    }

    const cached = userPreferenceCache.get(userId);
    if (cached) return cached;

    const defaults: UserPreferenceMemory = {
      userId,
      preferredLanguage: "en-KE",
      voiceSpeed: 1.0,
      voiceVolume: 1.0,
      voiceType: "friendly",
      chimesEnabled: true,
      listeningTimeoutSec: 45,
      conciseResponses: false,
      updatedAt: Date.now(),
    };

    try {
        const record = await prisma.aIAgentMemory.findFirst({
          where: { key: `mascot_user_prefs:${userId}`, scope: "CONVERSATION" },
          select: { content: true, updatedAt: true },
        });
        if(record?.content) {
          const parsed = JSON.parse(record.content);
          const merged: UserPreferenceMemory = {
            ...defaults,
            ...parsed,
            userId,
            updatedAt: record.updatedAt ? new Date(record.updatedAt).getTime() : Date.now(),
          };
          userPreferenceCache.set(userId, merged);
          return merged;
        }
      } catch {
        // fallback to defaults
      }

      userPreferenceCache.set(userId, defaults);
      return defaults;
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
          category: true,
          currency: true,
        },
      });

      // Quick count of pending fulfillment orders
      const pendingOrdersCount = await (prisma as any).customerOrder?.count({
        where: {
          companyId,
          status: { in: ["PENDING", "PROCESSING"] },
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
        storeCategory: company?.category || "E-commerce",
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

  // =========================================================================
  // PERSISTENT CONVERSATION ENGINE (DB-Backed via prisma.aIAgentMemory)
  // =========================================================================

  private static getScopeKey(
    companyId?: string | null,
    userId?: string,
    agentKey = "SALESMANPRO_MASCOT",
  ): string {
    return `${companyId || "platform"}:${userId || "anon"}:${agentKey || "SALESMANPRO_MASCOT"}`;
  }

  /**
   * Synchronizes the in-memory Layer A session store from a loaded MascotConversation
   * so pronoun/entity resolution works seamlessly across server restarts and thread switches.
   */
  private static hydrateSessionFromConversation(conv: MascotConversation): void {
    const sessionKey = this.getSessionKey(conv.companyId || "platform", conv.userId);
    const turns: MemoryTurn[] = (conv.messages || []).slice(-20).map((m) => ({
      id: m.id,
      role: m.sender === "user" ? "user" : "mascot",
      text: m.text,
      timestamp: m.createdAt ? new Date(m.createdAt).getTime() : Date.now(),
      intent: m.intent,
      entities: m.entities,
    }));

    sessionMemoryStore.set(sessionKey, {
      sessionId: sessionKey,
      companyId: conv.companyId || "platform",
      userId: conv.userId,
      turns,
      lastReferencedEntity: conv.referencedEntity as any,
      lastActive: Date.now(),
    });
  }

  /**
   * Persists a MascotConversation record into `prisma.aIAgentMemory` (`scope: "CONVERSATION"`).
   */
  private static async persistConversationToDatabase(conv: MascotConversation): Promise<void> {
    persistentConversationCache.set(conv.conversationId, conv);
    const scopeKey = this.getScopeKey(conv.companyId, conv.userId, conv.agentKey);
    if (conv.status === "ACTIVE") {
      activeConversationByScope.set(scopeKey, conv.conversationId);
    }

    const dbCompanyId = isValidObjectId(conv.companyId) ? conv.companyId : null;
    const memoryKey = `mascot_conv:${conv.conversationId}`;
    const lastMsg = conv.messages[conv.messages.length - 1];
    const contentSnippet = lastMsg?.text
      ? lastMsg.text.slice(0, 280)
      : conv.title || "Mascot Conversation";

    try {
      const existing = await prisma.aIAgentMemory.findFirst({
        where: {
          scope: "CONVERSATION",
          key: memoryKey,
        },
        select: { id: true },
      });

      if (existing?.id) {
        await prisma.aIAgentMemory.update({
          where: { id: existing.id },
          data: {
            companyId: dbCompanyId,
            content: contentSnippet,
            metadata: conv as any,
          },
        });
      } else {
        await prisma.aIAgentMemory.create({
          data: {
            scope: "CONVERSATION",
            companyId: dbCompanyId,
            key: memoryKey,
            content: contentSnippet,
            metadata: conv as any,
          },
        });
      }
    } catch (err) {
      // In unit tests or read-only environments, keep write-through cache authoritative
      console.warn("[MascotConversationMemory] Persist warning (using write-through cache):", err);
    }
  }

  /**
   * Creates a brand-new conversation thread and persists it.
   */
  public static async createNewConversation(params: {
    companyId?: string | null;
    userId: string;
    storeSlug?: string | null;
    agentKey?: string;
    title?: string;
  }): Promise<MascotConversation> {
    const companyId = params.companyId || null;
    const userId = params.userId || "anon";
    const storeSlug = params.storeSlug || null;
    const agentKey = params.agentKey || "SALESMANPRO_MASCOT";
    const nowIso = new Date().toISOString();
    const conversationId = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const conv: MascotConversation = {
      conversationId,
      userId,
      companyId,
      storeSlug,
      agentKey,
      title: params.title?.trim() || "New Conversation",
      status: "ACTIVE",
      createdAt: nowIso,
      updatedAt: nowIso,
      lastActivityAt: nowIso,
      activeTaskIds: [],
      messages: [],
    };

    // Reset Layer A session memory for fresh thread
    const sessionKey = this.getSessionKey(companyId || "platform", userId);
    sessionMemoryStore.set(sessionKey, {
      sessionId: sessionKey,
      companyId: companyId || "platform",
      userId,
      turns: [],
      lastActive: Date.now(),
    });

    await this.persistConversationToDatabase(conv);
    return conv;
  }

  /**
   * Loads an existing active conversation by ID or scope, or creates a new one if none exists.
   * Enforces strict tenant (`companyId`) and user (`userId`) isolation.
   */
  public static async getOrCreateActiveConversation(params: {
    companyId?: string | null;
    userId: string;
    storeSlug?: string | null;
    agentKey?: string;
    conversationId?: string;
  }): Promise<MascotConversation> {
    const companyId = params.companyId || null;
    const userId = params.userId || "anon";
    const storeSlug = params.storeSlug || null;
    const agentKey = params.agentKey || "SALESMANPRO_MASCOT";
    const normalizedCompany = companyId || "platform";

    const matchesScope = (conv: MascotConversation): boolean => {
      const convCompany = conv.companyId || "platform";
      return conv.userId === userId && convCompany === normalizedCompany;
    };

    // 1. If explicit conversationId was requested
    if (params.conversationId) {
      const cached = persistentConversationCache.get(params.conversationId);
      if (cached && matchesScope(cached)) {
        this.hydrateSessionFromConversation(cached);
        activeConversationByScope.set(this.getScopeKey(companyId, userId, agentKey), cached.conversationId);
        return cached;
      }

      try {
        const record = await prisma.aIAgentMemory.findFirst({
          where: {
            scope: "CONVERSATION",
            key: `mascot_conv:${params.conversationId}`,
          },
        });
        const meta = record?.metadata as unknown as MascotConversation | undefined;
        if (meta && meta.conversationId && matchesScope(meta)) {
          const hydrated: MascotConversation = {
            ...meta,
            messages: Array.isArray(meta.messages) ? meta.messages : [],
            activeTaskIds: Array.isArray(meta.activeTaskIds) ? meta.activeTaskIds : [],
          };
          persistentConversationCache.set(hydrated.conversationId, hydrated);
          activeConversationByScope.set(this.getScopeKey(companyId, userId, agentKey), hydrated.conversationId);
          this.hydrateSessionFromConversation(hydrated);
          return hydrated;
        }
      } catch {
        // Fallback below
      }
    }

    // 2. Check active conversation pointer in cache
    const scopeKey = this.getScopeKey(companyId, userId, agentKey);
    const activeId = activeConversationByScope.get(scopeKey);
    if (activeId) {
      const cachedActive = persistentConversationCache.get(activeId);
      if (cachedActive && cachedActive.status === "ACTIVE" && matchesScope(cachedActive)) {
        this.hydrateSessionFromConversation(cachedActive);
        return cachedActive;
      }
    }

    // 3. Query database for most recent ACTIVE conversation for this tenant + user + agentKey
    try {
      const dbCompanyId = isValidObjectId(companyId) ? companyId : null;
      const records = await prisma.aIAgentMemory.findMany({
        where: {
          scope: "CONVERSATION",
          companyId: dbCompanyId,
        },
        orderBy: { updatedAt: "desc" },
        take: 25,
      });

      for (const rec of records) {
        if (!rec.key?.startsWith("mascot_conv:")) continue;
        const meta = rec.metadata as unknown as MascotConversation | undefined;
        if (
          meta &&
          meta.conversationId &&
          meta.status === "ACTIVE" &&
          matchesScope(meta) &&
          (meta.agentKey || "SALESMANPRO_MASCOT") === agentKey
        ) {
          const hydrated: MascotConversation = {
            ...meta,
            messages: Array.isArray(meta.messages) ? meta.messages : [],
            activeTaskIds: Array.isArray(meta.activeTaskIds) ? meta.activeTaskIds : [],
          };
          persistentConversationCache.set(hydrated.conversationId, hydrated);
          activeConversationByScope.set(scopeKey, hydrated.conversationId);
          this.hydrateSessionFromConversation(hydrated);
          return hydrated;
        }
      }
    } catch {
      // Fallback to creating a new conversation
    }

    // 4. Create a new active conversation
    return this.createNewConversation({
      companyId,
      userId,
      storeSlug,
      agentKey,
    });
  }

  /**
   * Lists conversation threads for the given user and company scope.
   */
  public static async listConversations(params: {
    companyId?: string | null;
    userId: string;
    agentKey?: string;
    limit?: number;
  }): Promise<MascotConversation[]> {
    const companyId = params.companyId || null;
    const userId = params.userId || "anon";
    const limit = params.limit || 20;
    const normalizedCompany = companyId || "platform";

    const byId = new Map<string, MascotConversation>();

    // Include cached conversations for this user & company
    for (const conv of persistentConversationCache.values()) {
      const convCompany = conv.companyId || "platform";
      if (
        conv.userId === userId &&
        convCompany === normalizedCompany &&
        conv.status !== "ARCHIVED" &&
        (!params.agentKey || conv.agentKey === params.agentKey)
      ) {
        byId.set(conv.conversationId, conv);
      }
    }

    // Load persisted conversations from DB
    try {
      const dbCompanyId = isValidObjectId(companyId) ? companyId : null;
      const records = await prisma.aIAgentMemory.findMany({
        where: {
          scope: "CONVERSATION",
          companyId: dbCompanyId,
        },
        orderBy: { updatedAt: "desc" },
        take: limit * 2,
      });

      for (const rec of records) {
        if (!rec.key?.startsWith("mascot_conv:")) continue;
        const meta = rec.metadata as unknown as MascotConversation | undefined;
        if (!meta || !meta.conversationId) continue;
        const convCompany = meta.companyId || "platform";
        if (
          meta.userId === userId &&
          convCompany === normalizedCompany &&
          meta.status !== "ARCHIVED" &&
          (!params.agentKey || (meta.agentKey || "SALESMANPRO_MASCOT") === params.agentKey)
        ) {
          const hydrated: MascotConversation = {
            ...meta,
            messages: Array.isArray(meta.messages) ? meta.messages : [],
            activeTaskIds: Array.isArray(meta.activeTaskIds) ? meta.activeTaskIds : [],
          };
          if (!byId.has(hydrated.conversationId)) {
            byId.set(hydrated.conversationId, hydrated);
            persistentConversationCache.set(hydrated.conversationId, hydrated);
          }
        }
      }
    } catch {
      // Return cached items
    }

    return Array.from(byId.values())
      .sort(
        (a, b) =>
          new Date(b.lastActivityAt || b.updatedAt).getTime() -
          new Date(a.lastActivityAt || a.updatedAt).getTime(),
      )
      .slice(0, limit);
  }

  /**
   * Archives/clears a conversation and removes it from active pointer.
   */
  public static async archiveConversation(params: {
    companyId?: string | null;
    userId: string;
    conversationId: string;
  }): Promise<boolean> {
    const companyId = params.companyId || null;
    const userId = params.userId || "anon";
    const conv = await this.getOrCreateActiveConversation({
      companyId,
      userId,
      conversationId: params.conversationId,
    });

    if (!conv || conv.conversationId !== params.conversationId) {
      return false;
    }

    conv.status = "ARCHIVED";
    conv.updatedAt = new Date().toISOString();

    const scopeKey = this.getScopeKey(companyId, userId, conv.agentKey);
    if (activeConversationByScope.get(scopeKey) === conv.conversationId) {
      activeConversationByScope.delete(scopeKey);
    }

    // Clear Layer A session turns
    sessionMemoryStore.delete(this.getSessionKey(companyId || "platform", userId));

    await this.persistConversationToDatabase(conv);
    return true;
  }

  /**
   * Clears all messages inside the given conversation in-place without spawning a new thread.
   */
  public static async clearConversationMessages(params: {
    companyId?: string | null;
    userId: string;
    storeSlug?: string | null;
    agentKey?: string;
    conversationId: string;
  }): Promise<MascotConversation> {
    const companyId = params.companyId || null;
    const userId = params.userId || "anon";
    const conv = await this.getOrCreateActiveConversation({
      companyId,
      userId,
      storeSlug: params.storeSlug,
      agentKey: params.agentKey,
      conversationId: params.conversationId,
    });

    conv.messages = [];
    conv.title = "New Conversation";
    conv.updatedAt = new Date().toISOString();
    conv.lastActivityAt = conv.updatedAt;

    sessionMemoryStore.delete(this.getSessionKey(companyId || "platform", userId));
    await this.persistConversationToDatabase(conv);
    return conv;
  }

  /**
   * Appends a user or mascot message turn to the conversation, updates Layer A memory,
   * auto-titles the thread from the first user prompt, and persists to database.
   */
  public static async appendTurnAndPersist(params: {
    conversationId?: string;
    companyId?: string | null;
    userId: string;
    storeSlug?: string | null;
    agentKey?: string;
    turn?: Partial<MemoryTurn>;
    messageItem: MascotMessage;
    resultData?: any;
  }): Promise<MascotConversation> {
    const companyId = params.companyId || null;
    const userId = params.userId || "anon";
    const conv = await this.getOrCreateActiveConversation({
      companyId,
      userId,
      storeSlug: params.storeSlug,
      agentKey: params.agentKey,
      conversationId: params.conversationId,
    });

    const nowIso = new Date().toISOString();
    const role: "user" | "mascot" = params.messageItem.sender === "user" ? "user" : "mascot";

    // Also record in Layer A in-memory store for entity extraction & pronoun resolution
    this.recordTurn({
      companyId: companyId || "platform",
      userId,
      role,
      text: params.messageItem.text,
      intent: params.messageItem.intent || params.turn?.intent,
      entities: params.messageItem.entities || params.turn?.entities,
      resultData: params.resultData ?? params.turn?.resultData,
    });

    // Pull updated entity reference from Layer A session
    const session = sessionMemoryStore.get(this.getSessionKey(companyId || "platform", userId));
    if (session?.lastReferencedEntity) {
      conv.referencedEntity = session.lastReferencedEntity as MascotReferencedEntity;
    }

    const enrichedMessage: MascotMessage = {
      ...params.messageItem,
      conversationId: conv.conversationId,
      role,
      createdAt: params.messageItem.createdAt || nowIso,
    };

    conv.messages.push(enrichedMessage);
    if (conv.messages.length > 100) {
      conv.messages = conv.messages.slice(-100);
    }

    // Auto-derive conversation title from first user message
    if (
      role === "user" &&
      (!conv.title || conv.title === "New Conversation") &&
      params.messageItem.text?.trim()
    ) {
      const cleanText = params.messageItem.text.trim();
      conv.title = cleanText.length > 48 ? `${cleanText.slice(0, 48)}...` : cleanText;
    }

    const taskId =
      params.messageItem.taskId ||
      params.resultData?.taskId ||
      params.resultData?.task?.id;
    if (taskId && !conv.activeTaskIds.includes(taskId)) {
      conv.activeTaskIds.push(taskId);
    }

    conv.updatedAt = nowIso;
    conv.lastActivityAt = nowIso;

    await this.persistConversationToDatabase(conv);
    return conv;
  }

  /**
   * Updates an actionCard's status inside a persisted conversation (e.g. after approval/rejection/execution)
   * and optionally appends a follow-up mascot confirmation message.
   */
  public static async updateMessageActionCard(params: {
    conversationId?: string;
    companyId?: string | null;
    userId: string;
    approvalId?: string;
    capabilityId?: string;
    newStatus: NonNullable<MascotActionCard["status"]>;
    replyMessage?: MascotMessage;
  }): Promise<MascotConversation | null> {
    try {
      const conv = await this.getOrCreateActiveConversation({
        companyId: params.companyId,
        userId: params.userId,
        conversationId: params.conversationId,
      });

      let updated = false;
      for (let i = conv.messages.length - 1; i >= 0; i--) {
        const msg = conv.messages[i];
        if (!msg.actionCard) continue;
        const matchesApproval =
          params.approvalId && msg.actionCard.approvalId === params.approvalId;
        const matchesCapability =
          !params.approvalId &&
          params.capabilityId &&
          msg.actionCard.capabilityId === params.capabilityId;

        if (matchesApproval || matchesCapability) {
          msg.actionCard = {
            ...msg.actionCard,
            status: params.newStatus,
          };
          updated = true;
          break;
        }
      }

      if (params.replyMessage) {
        conv.messages.push({
          ...params.replyMessage,
          conversationId: conv.conversationId,
          role: "mascot",
          createdAt: params.replyMessage.createdAt || new Date().toISOString(),
        });
        updated = true;
      }

      if (updated) {
        conv.updatedAt = new Date().toISOString();
        conv.lastActivityAt = conv.updatedAt;
        await this.persistConversationToDatabase(conv);
      }

      return conv;
    } catch {
      return null;
    }
  }

  /**
   * Builds a rolling model context window (`summary`, `recentHistory`, `lastReferencedEntity`)
   * for LLM conversational generation.
   */
  public static async buildModelContextWindow(params: {
    conversationId?: string;
    companyId?: string | null;
    userId: string;
    maxTurns?: number;
    excludeLatestUserPrompt?: string;
  }): Promise<{
    summary: string;
    recentHistory: Array<{ role: "user" | "assistant"; content: string }>;
    lastReferencedEntity?: MascotReferencedEntity;
  }> {
    const maxTurns = params.maxTurns || 12;
    const conv = await this.getOrCreateActiveConversation({
      companyId: params.companyId,
      userId: params.userId,
      conversationId: params.conversationId,
    });

    const allMessages = conv.messages || [];
    const recentSlice = allMessages.slice(-maxTurns);

    // Fallback to Layer A session turns if conv.messages is empty (e.g. direct unit test calling recordTurn)
    let recentHistory: Array<{ role: "user" | "assistant"; content: string }> =
      recentSlice.map((m) => ({
        role: m.sender === "user" ? "user" : "assistant",
        content: m.text,
      }));

    if (recentHistory.length === 0) {
      const session = sessionMemoryStore.get(
        this.getSessionKey(params.companyId || "platform", params.userId),
      );
      if (session?.turns?.length) {
        recentHistory = session.turns.slice(-maxTurns).map((t) => ({
          role: t.role === "user" ? "user" : "assistant",
          content: t.text,
        }));
      }
    }

    // Prevent duplicating the current user message when chat/route.ts already persisted it before LLM synthesis
    if (params.excludeLatestUserPrompt && recentHistory.length > 0) {
      const last = recentHistory[recentHistory.length - 1];
      if (
        last.role === "user" &&
        last.content.trim().toLowerCase() === params.excludeLatestUserPrompt.trim().toLowerCase()
      ) {
        recentHistory = recentHistory.slice(0, -1);
      }
    }

    let summary = `Conversation "${conv.title}" (${allMessages.length} messages).`;
    if (allMessages.length > maxTurns) {
      const olderCount = allMessages.length - maxTurns;
      const firstUserMsg = allMessages.find((m) => m.sender === "user")?.text || "";
      summary += ` Earlier ${olderCount} turn(s) started with: "${firstUserMsg.slice(0, 100)}".`;
    }
    if (conv.referencedEntity) {
      summary += ` Last referenced entity: ${conv.referencedEntity.type} (${conv.referencedEntity.count ?? conv.referencedEntity.ids?.length ?? 0} item(s), IDs: ${(conv.referencedEntity.ids || []).slice(0, 5).join(", ")}).`;
    }

    return {
      summary,
      recentHistory,
      lastReferencedEntity: conv.referencedEntity,
    };
  }
}

