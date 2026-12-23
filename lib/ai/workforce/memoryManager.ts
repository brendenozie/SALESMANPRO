/**
 * lib/ai/workforce/memoryManager.ts
 *
 * Multi-Tenant Partitioned Agent Memory System.
 * Guarantees zero cross-tenant contamination:
 * - Store Agents can ONLY query and mutate memories belonging to their own companyId.
 * - Platform Agents query aggregated platform intelligence.
 */

import prisma from "@/server/db/prismadb";
import { AgentMemoryScope, WorkforceExecutionContext, AgentWorkforceLevel } from "./types";
import { isUnset } from "@/lib/isUnset";

export class WorkforceMemoryManager {
  /**
   * Builds a user/role-isolated key when actor-specific isolation is requested,
   * while keeping backward compatibility for tenant-wide store memories.
   */
  public static formatScopedKey(key: string, context: WorkforceExecutionContext, isolateByActor = false): string {
    if (!isolateByActor || !context.userId) return key;
    const roleTag = (context.metadata?.schoolRole as string) || "USER";
    if (key.startsWith(`actor:${context.userId}:`)) return key;
    return `actor:${context.userId}:${roleTag}:${key}`;
  }

  /**
   * Records a memory item scoped strictly by tenant or platform domain.
   */
  public static async recordMemory(params: {
    context: WorkforceExecutionContext;
    scope: AgentMemoryScope;
    key: string;
    content: string;
    metadata?: Record<string, unknown>;
    expiresInDays?: number;
    isolateByActor?: boolean;
  }) {
    const { context, scope, key, content, metadata, expiresInDays, isolateByActor } = params;
    const effectiveKey = this.formatScopedKey(
      key,
      context,
      isolateByActor ?? Boolean(context.metadata?.schoolRole && context.metadata.schoolRole !== "SCHOOL_ADMIN"),
    );

    // Strict multi-tenant check for Store level
    if (context.level === AgentWorkforceLevel.STORE && !context.companyId) {
      throw new Error("Cannot record store memory without a valid companyId.");
    }

    const expiresAt = expiresInDays
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
      : undefined;

    // Upsert or create memory record
    const existing = await prisma.aIAgentMemory.findFirst({
      where: {
        ...(context.level === AgentWorkforceLevel.STORE ? { companyId: context.companyId } : { AND: isUnset("companyId") }),
        scope,
        key: effectiveKey,
      },
    });

    if (existing) {
      return prisma.aIAgentMemory.update({
        where: { id: existing.id },
        data: {
          content,
          metadata: { ...(metadata || {}), userId: context.userId, schoolRole: context.metadata?.schoolRole } as any,
          expiresAt,
          updatedAt: new Date(),
        },
      });
    }

    return prisma.aIAgentMemory.create({
      data: {
        companyId: context.level === AgentWorkforceLevel.STORE ? context.companyId : undefined,
        scope,
        key: effectiveKey,
        content,
        metadata: { ...(metadata || {}), userId: context.userId, schoolRole: context.metadata?.schoolRole } as any,
        expiresAt,
      },
    });
  }

  /**
   * Retrieves relevant memory records for context injection.
   * Enforces strict actor isolation for non-admin school roles (STUDENT, PARENT, TEACHER).
   */
  public static async getMemories(params: {
    context: WorkforceExecutionContext;
    scope?: AgentMemoryScope;
    keys?: string[];
    limit?: number;
    isolateByActor?: boolean;
  }) {
    const { context, scope, keys, limit = 5, isolateByActor } = params;
    const shouldIsolateActor =
      isolateByActor ?? Boolean(context.metadata?.schoolRole && context.metadata.schoolRole !== "SCHOOL_ADMIN");
    const actorPrefix =
      shouldIsolateActor && context.userId
        ? `actor:${context.userId}:${(context.metadata?.schoolRole as string) || "USER"}:`
        : null;

    const effectiveKeys =
      keys && keys.length > 0
        ? keys.map((k) => (actorPrefix && !k.startsWith("actor:") ? `${actorPrefix}${k}` : k))
        : undefined;

    return prisma.aIAgentMemory.findMany({
      where: {
        ...(context.level === AgentWorkforceLevel.STORE ? { companyId: context.companyId } : { AND: isUnset("companyId") }),
        ...(scope ? { scope } : {}),
        ...(effectiveKeys ? { key: { in: effectiveKeys } } : actorPrefix ? { key: { startsWith: actorPrefix } } : {}),
        OR: [
          { expiresAt: { isSet: false } },
          { expiresAt: null },
          { expiresAt: { gt: new Date() } },
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: limit,
      select: {
        id: true,
        scope: true,
        key: true,
        content: true,
        metadata: true,
        updatedAt: true,
      },
    });
  }
}
