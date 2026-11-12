/**
 * lib/ai/mascot/proactiveIntelligence.ts
 *
 * Proactive Business Intelligence Engine for SalesmanPro AI Mascot.
 * Inspects live, authoritative store data to detect critical operational events:
 * - Low-stock products & replenishment needs
 * - Pending unfulfilled customer orders
 * - Unresolved customer grievance tickets
 * - Tasks awaiting human-in-the-loop authorization
 *
 * Principles:
 * - Distinguishes an observation from a recommendation, and a recommendation from an execution.
 * - Deduplicates alerts and avoids notification fatigue.
 * - Strict multi-tenant isolation (companyId-scoped).
 */

import prisma from "@/server/db/prismadb";
import { ProactiveAlert } from "./types";

export class ProactiveIntelligenceService {
  /**
   * Scans authoritative store database and generates prioritized operational alerts.
   */
  public static async scanStoreAlerts(params: {
    companyId: string;
    storeSlug?: string;
    lowStockThreshold?: number;
  }): Promise<{
    alerts: ProactiveAlert[];
    criticalCount: number;
    summary: string;
  }> {
    const { companyId, storeSlug = "store", lowStockThreshold = 5 } = params;

    if (!companyId || companyId === "platform") {
      return {
        alerts: [],
        criticalCount: 0,
        summary: "No store-scoped alerts for platform session.",
      };
    }

    const alerts: ProactiveAlert[] = [];

    try {
      // 1. Scan Low Stock & Out of Stock Products
      const [outOfStock, lowStock] = await Promise.all([
        prisma.product.findMany({
          where: { companyId, quantity: { lte: 0 } },
          select: { id: true, name: true, quantity: true, sellingPrice: true },
          take: 5,
        }),
        prisma.product.findMany({
          where: { companyId, quantity: { gt: 0, lte: lowStockThreshold } },
          select: { id: true, name: true, quantity: true, sellingPrice: true },
          take: 5,
        }),
      ]);

      if (outOfStock.length > 0) {
        alerts.push({
          id: `alert_stock_out_${Date.now()}`,
          category: "INVENTORY",
          severity: "CRITICAL",
          title: `${outOfStock.length} Product(s) Completely Out of Stock`,
          message: `Items including "${outOfStock[0].name}" have zero on-hand inventory, blocking potential customer orders.`,
          observation: `Found ${outOfStock.length} out-of-stock SKUs in store catalog.`,
          recommendation: `Prepare an inventory restock order or mark items as back-order in the catalog.`,
          expectedBenefit: `Restores purchase flow and prevents checkout abandonments on popular catalog SKUs.`,
          potentialRisk: `Capital commitment for supplier purchase order.`,
          lifecycleState: "RECOMMENDED",
          actionableCapabilityId: "inventory:prepare_restock_order",
          actionPayload: { productIds: outOfStock.map((p) => p.id) },
          deepLink: { label: "View Out of Stock Items", href: `/admin/${storeSlug}/inventory` },
          createdAt: new Date().toISOString(),
        });
      } else if (lowStock.length > 0) {
        alerts.push({
          id: `alert_stock_low_${Date.now()}`,
          category: "INVENTORY",
          severity: "HIGH",
          title: `${lowStock.length} Product(s) Reaching Reorder Threshold`,
          message: `Items like "${lowStock[0].name}" have ${lowStock[0].quantity} units remaining (below reorder point of ${lowStockThreshold}).`,
          observation: `${lowStock.length} SKUs have $\\le ${lowStockThreshold}$ units remaining in inventory.`,
          recommendation: `Initiate a purchase order or inventory restock to prevent stockouts.`,
          expectedBenefit: `Ensures uninterrupted fulfillment and prevents back-orders.`,
          potentialRisk: `None (early replenishment warning).`,
          lifecycleState: "RECOMMENDED",
          actionableCapabilityId: "inventory:check_stock_levels",
          actionPayload: { threshold: lowStockThreshold },
          deepLink: { label: "Manage Inventory", href: `/admin/${storeSlug}/inventory` },
          createdAt: new Date().toISOString(),
        });
      }

      // 2. Scan Pending Unfulfilled Customer Orders
      const pendingOrders = await prisma.customerOrder.findMany({
        where: {
          companyId,
          status: "PENDING",
        },
        select: {
          id: true,
          totalPrice: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
        take: 5,
      });

      if (pendingOrders.length > 0) {
        const oldestOrder = pendingOrders[0];
        const ageHours = Math.round((Date.now() - new Date(oldestOrder.createdAt).getTime()) / (1000 * 60 * 60));

        alerts.push({
          id: `alert_orders_pending_${Date.now()}`,
          category: "ORDERS",
          severity: ageHours > 24 ? "CRITICAL" : "HIGH",
          title: `${pendingOrders.length} Order(s) Awaiting Fulfillment`,
          message: `Oldest pending order ORD-${oldestOrder.id.slice(-6).toUpperCase()} was placed ${ageHours} hour(s) ago and has not been dispatched.`,
          observation: `Customer orders are queued without active dispatch or courier booking.`,
          recommendation: `Assign an order fulfillment agent or dispatch courier to meet delivery SLAs.`,
          expectedBenefit: `Avoids delivery SLA breach and preserves high store trust score on Ghuba & Web.`,
          potentialRisk: `Requires dispatch staff or courier availability.`,
          lifecycleState: "RECOMMENDED",
          actionableCapabilityId: "commerce:track_fulfilment",
          actionPayload: { orderId: oldestOrder.id },
          deepLink: { label: "Fulfill Orders", href: `/admin/${storeSlug}/orders` },
          createdAt: new Date().toISOString(),
        });
      }

      // 3. Scan Open Customer Grievance / Escalation Tickets
      const openGrievances = await prisma.aIAgentEscalation.findMany({
        where: {
          company: { id: companyId },
          status: "OPEN",
        },
        select: {
          id: true,
          reason: true,
          createdAt: true,
        },
        take: 3,
      });

      if (openGrievances.length > 0) {
        const ticketCode = `TKT-${openGrievances[0].id.slice(-6).toUpperCase()}`;
        alerts.push({
          id: `alert_grievance_${Date.now()}`,
          category: "GRIEVANCE",
          severity: "HIGH",
          title: `${openGrievances.length} Unresolved Customer Grievance Ticket(s)`,
          message: `Ticket ${ticketCode} requires staff resolution: "${openGrievances[0].reason}".`,
          observation: `Customer service complaints logged in AIAgentEscalation are awaiting staff response.`,
          recommendation: `Review customer ticket and dispatch a resolution message via support agent.`,
          expectedBenefit: `Prevents customer churn and resolves dispute before negative store review.`,
          potentialRisk: `Requires staff time or compensation grant.`,
          lifecycleState: "RECOMMENDED",
          actionableCapabilityId: "customers:register_complaint",
          deepLink: { label: "Review Support Tickets", href: `/admin/${storeSlug}/support` },
          createdAt: new Date().toISOString(),
        });
      }

      // 4. Scan Human Approvals Waiting in AIAgentApproval
      const pendingApprovals = await (prisma as any).aIAgentApproval.findMany({
        where: {
          companyId,
          status: "PENDING",
        },
        select: {
          id: true,
          title: true,
          actionType: true,
        },
        take: 3,
      });

      if (pendingApprovals.length > 0) {
        alerts.push({
          id: `alert_approvals_${Date.now()}`,
          category: "APPROVALS",
          severity: "MEDIUM",
          title: `${pendingApprovals.length} AI Operation(s) Awaiting Your Authorization`,
          message: `Sensitive task "${pendingApprovals[0].title}" requires administrator approval before proceeding.`,
          observation: `Background actions gated by Human-in-the-loop policies are paused.`,
          recommendation: `Open Approvals Center to review and authorize or reject pending actions.`,
          expectedBenefit: `Unblocks automated workforce pipelines while retaining executive control.`,
          potentialRisk: `None (gated authorization).`,
          lifecycleState: "AWAITING_APPROVAL",
          actionableCapabilityId: "approvals:query_pending_approvals",
          deepLink: { label: "Review Approvals", href: `/admin/${storeSlug}/mascot/approvals` },
          createdAt: new Date().toISOString(),
        });
      }

      const criticalCount = alerts.filter((a) => a.severity === "CRITICAL").length;
      let summary = "";
      if (alerts.length === 0) {
        summary = "✨ All store systems are running smoothly! No stockouts, pending delays, or open grievances.";
      } else {
        summary = `⚠️ Detected **${alerts.length} operational item(s)** (${criticalCount} critical) requiring store attention:\n\n` +
          alerts.map((a) => `• **${a.title}**: ${a.message}`).join("\n\n");
      }

      return {
        alerts,
        criticalCount,
        summary,
      };
    } catch (err: any) {
      console.error("[PROACTIVE_INTELLIGENCE_SCAN_ERROR]", err);
      return {
        alerts: [],
        criticalCount: 0,
        summary: `Could not retrieve proactive alerts: ${err.message}`,
      };
    }
  }
}
