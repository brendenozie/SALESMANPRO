import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  validateJournalLines,
  computeTrialBalance,
  roundMoney,
} from "@/lib/finance/accountingEngine";
import { checkSegregationAndThreshold } from "@/lib/finance/governance";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const [accounts, journals] = await Promise.all([
        prisma.chartOfAccount.findMany({
          where: { companyId },
          orderBy: { code: "asc" },
          take: 500,
        }),
        prisma.journalEntry.findMany({
          where: { companyId },
          include: {
            lines: {
              include: {
                account: { select: { id: true, code: true, name: true, type: true } },
              },
            },
          },
          orderBy: { date: "desc" },
          take: 100,
        }),
      ]);

      const postedLines = journals
        .filter((j) => j.status === "POSTED")
        .flatMap((j) => j.lines.map((l) => ({ accountId: l.accountId, debit: l.debit, credit: l.credit })));

      const trialBalance = computeTrialBalance(accounts, postedLines);

      return formatResponse(true, { journals, trialBalance }, "Journals and Trial Balance retrieved", 200);
    } catch (error) {
      console.error("Journals GET error:", error);
      return formatResponse(false, null, "Failed to load journals", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"], companyRecords: { journalEntryId: "journalEntry" } }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;

      // Controlled Reversal of a Posted Journal Entry (never overwrite posted history)
      const mayApprove = context.permissions?.includes("finance.approve") ?? false;
      if (body?.action === "REVERSE" && !mayApprove) {
        return formatResponse(false, null, "Reversing a posted journal needs the approval permission", 403);
      }
      if (body?.action === "REVERSE") {
        const targetId = body.journalEntryId;
        if (!targetId || !isValidObjectId(targetId)) {
          return formatResponse(false, null, "Valid journalEntryId is required for reversal", 400);
        }

        const original = await prisma.journalEntry.findFirst({
          where: { id: targetId, companyId },
          include: { lines: true },
        });

        if (!original) {
          return formatResponse(false, null, "Journal entry not found", 404);
        }
        if (original.status !== "POSTED") {
          return formatResponse(false, null, "Only POSTED journal entries can be reversed", 400);
        }

        const reversalNumber = `REV-${original.entryNumber}-${Date.now().toString().slice(-4)}`;
        const reversal = await prisma.journalEntry.create({
          data: {
            companyId,
            entryNumber: reversalNumber,
            date: new Date(),
            description: `Reversal of ${original.entryNumber}: ${original.description}`,
            reference: original.entryNumber,
            sourceType: "REVERSAL",
            sourceId: original.id,
            status: "POSTED",
            reversedEntryId: original.id,
            createdById: context.user?.id,
            approvedById: context.user?.id,
            postedAt: new Date(),
            lines: {
              create: original.lines.map((l) => ({
                accountId: l.accountId,
                description: `Reversal: ${l.description || ""}`,
                debit: roundMoney(l.credit),
                credit: roundMoney(l.debit),
              })),
            },
          },
          include: { lines: { include: { account: true } } },
        });

        await prisma.journalEntry.update({
          where: { id: original.id },
          data: { status: "REVERSED" },
        });

        try {
          await prisma.auditLog.create({
            data: {
              action: "JOURNAL_REVERSED",
              userId: context.user?.id,
              details: JSON.stringify({ companyId, originalEntry: original.entryNumber, reversalEntry: reversalNumber }),
            },
          });
        } catch { }

        return formatResponse(true, { journal: reversal }, "Journal entry reversed", 201);
      }

      // Standard Journal Entry Creation
      const { date, description, reference, sourceType, lines } = body || {};
      // Without the approval permission a journal is saved as a draft for someone else to post.
      const postImmediately = Boolean(body?.postImmediately) && mayApprove;
      if (!description) {
        return formatResponse(false, null, "Journal description is required", 400);
      }

      const validation = validateJournalLines(lines);
      if (!validation.valid) {
        return formatResponse(false, null, validation.error || "Invalid journal lines", 400);
      }

      // Verify all referenced accounts belong to this tenant
      const accountIds: string[] = Array.from(new Set(lines.map((l: any) => String(l.accountId))));
      const validAccounts = await prisma.chartOfAccount.findMany({
        where: { companyId, id: { in: accountIds }, isActive: true },
        select: { id: true },
        take: 500,
      });
      if (validAccounts.length !== accountIds.length) {
        return formatResponse(
          false,
          null,
          "One or more accounts are invalid, inactive, or outside this organization",
          400
        );
      }

      const entryNumber = body.entryNumber?.trim() || `JE-${Date.now().toString().slice(-8)}`;
      const status = postImmediately ? "POSTED" : "DRAFT";

      const journal = await prisma.journalEntry.create({
        data: {
          companyId,
          entryNumber,
          date: date ? new Date(date) : new Date(),
          description: String(description).trim(),
          reference: reference ? String(reference).trim() : null,
          sourceType: sourceType || "MANUAL",
          status,
          createdById: context.user?.id,
          ...(postImmediately && { approvedById: context.user?.id, postedAt: new Date() }),
          lines: {
            create: lines.map((l: any) => ({
              accountId: l.accountId,
              description: l.description ? String(l.description).trim() : null,
              debit: roundMoney(Number(l.debit || 0)),
              credit: roundMoney(Number(l.credit || 0)),
            })),
          },
        },
        include: {
          lines: {
            include: { account: { select: { id: true, code: true, name: true, type: true } } },
          },
        },
      });

      try {
        await prisma.auditLog.create({
          data: {
            action: postImmediately ? "JOURNAL_POSTED" : "JOURNAL_DRAFT_CREATED",
            userId: context.user?.id,
            details: JSON.stringify({
              companyId,
              entryNumber: journal.entryNumber,
              totalDebit: validation.totalDebit,
              totalCredit: validation.totalCredit,
            }),
          },
        });
      } catch { }

      return formatResponse(true, { journal }, "Journal entry saved", 201);
    } catch (error) {
      console.error("Journals POST error:", error);
      return formatResponse(false, null, "Failed to save journal entry", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { journalEntryId: "journalEntry" } }
);

export const PATCH = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed_body = await parseJsonBody(req, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const { id, action } = body || {};
      if (!id || !isValidObjectId(id)) {
        return formatResponse(false, null, "Valid journal id is required", 400);
      }

      const existing = await prisma.journalEntry.findFirst({
        where: { id, companyId },
        include: { lines: true },
      });
      if (!existing) {
        return formatResponse(false, null, "Journal entry not found", 404);
      }

      if (action === "POST") {
        if (existing.status !== "DRAFT") {
          return formatResponse(false, null, "Only DRAFT journals can be posted", 400);
        }
        const sod = await checkSegregationAndThreshold({
          companyId,
          actorUserId: context.user?.id,
          actorRole: context.user?.role,
          actorPermissions: context.permissions,
          createdById: existing.createdById,
          kind: "JOURNAL",
        });
        if (!sod.allowed) {
          return formatResponse(false, null, sod.message, sod.status);
        }
        const validation = validateJournalLines(
          existing.lines.map((l) => ({ accountId: l.accountId, debit: l.debit, credit: l.credit }))
        );
        if (!validation.valid) {
          return formatResponse(false, null, validation.error || "Cannot post unbalanced journal", 400);
        }
        const updated = await prisma.journalEntry.update({
          where: { id },
          data: { status: "POSTED", approvedById: context.user?.id, postedAt: new Date() },
        });
        return formatResponse(true, { journal: updated }, "Journal posted", 200);
      }

      return formatResponse(false, null, "Unsupported action", 400);
    } catch (error) {
      console.error("Journals PATCH error:", error);
      return formatResponse(false, null, "Failed to update journal", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.transactions"], companyRecords: { journalEntryId: "journalEntry" } }
);
