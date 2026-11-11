/**
 * lib/ai/mascot/taskPlanner.ts
 *
 * Natural Language Task Planner & Intent Parser for SalesmanPro AI Mascot.
 * Maps user queries into authorized business actions, prevents hallucinated APIs,
 * isolates tenant scope, and generates structured execution plans.
 */

import { MascotContext, MascotCapability, MascotActionCard } from "./types";
import { MascotCapabilityRegistry } from "./capabilityRegistry";
import { MascotConversationMemory } from "./conversationMemory";

export interface ParsedMascotIntent {
  intent: string;
  capabilityId: string;
  capability: MascotCapability;
  entities: Record<string, any>;
  actionType: "READ" | "PREPARE" | "EXECUTE";
  requiresApproval: boolean;
  creditCost: number;
  explanation: string;
  actionCard?: MascotActionCard;
}

export class MascotTaskPlanner {
  /**
   * Parses natural language query within the active user and tenant context.
   */
  public static async planTask(
    userPrompt: string,
    context: MascotContext,
    authorizedCaps: MascotCapability[],
  ): Promise<ParsedMascotIntent> {
    // 0. Layer A Conversational Memory: Resolve pronouns and contextual entity references
    const { resolvedPrompt, referencedEntity } = MascotConversationMemory.resolveContextualReferences({
      companyId: context.companyId,
      userId: context.userId,
      userPrompt: userPrompt || "",
    });

    const activePrompt = resolvedPrompt || userPrompt || "";
    const promptLower = activePrompt.trim().toLowerCase();

    // 1. Module Availability Guard:
    // If user asks for features that do not belong to their category (e.g. school asking for Ghuba)
    if (promptLower.includes("ghuba") || promptLower.includes("marketplace")) {
      const isMarketplacePermitted = authorizedCaps.some((c) => c.module === "marketplace");
      if (!isMarketplacePermitted) {
        throw new Error(
          `Marketplace integration is not enabled for '${context.storeCategory}'. Your current business profile does not support this module.`,
        );
      }
    }

    if (promptLower.includes("grade") || promptLower.includes("student") || promptLower.includes("exam")) {
      const isEducationPermitted = authorizedCaps.some((c) => c.module === "education");
      if (!isEducationPermitted) {
        throw new Error(
          `Academic and student records are only available for School & Educational institutions. Your store category is '${context.storeCategory}'.`,
        );
      }
    }

    // 2. Intent matching logic across registered capabilities
    // --- HIGHER-ORDER INTENT: Workforce Agent Delegation & Coordination ---
    if (
      promptLower.includes("delegate to") ||
      promptLower.includes("coordinate with") ||
      (promptLower.includes("delegate") && promptLower.includes("agent")) ||
      (promptLower.includes("ask the") && (promptLower.includes("agent") || promptLower.includes("manager") || promptLower.includes("specialist"))) ||
      (promptLower.includes("have the") && (promptLower.includes("agent") || promptLower.includes("specialist") || promptLower.includes("analyst")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "workforce:delegate_to_agent");
      let targetAgent = "INVENTORY_MANAGER";
      if (promptLower.includes("inventory")) targetAgent = "INVENTORY_MANAGER";
      else if (promptLower.includes("support")) targetAgent = "SUPPORT_AGENT";
      else if (promptLower.includes("sales")) targetAgent = "SALES_AGENT";
      else if (promptLower.includes("finance") || promptLower.includes("financial")) targetAgent = "FINANCIAL_ANALYST";
      else if (promptLower.includes("fulfilment") || promptLower.includes("dispatch")) targetAgent = "ORDER_FULFILMENT_AGENT";
      else if (promptLower.includes("creative") || promptLower.includes("art")) targetAgent = "ART_DIRECTOR";

      return {
        intent: "delegate_to_agent",
        capabilityId: cap.id,
        capability: cap,
        entities: { targetAgent, taskDescription: userPrompt },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Coordinate multi-agent task and delegate to specialized ${targetAgent}.`,
      };
    }

    // --- INTENT A: Check Inventory / Low Stock ---
    if (
      promptLower.includes("low stock") ||
      promptLower.includes("low in stock") ||
      /low\s+(?:in\s+)?stock/.test(promptLower) ||
      promptLower.includes("restock") ||
      promptLower.includes("stock level") ||
      promptLower.includes("out of stock") ||
      (promptLower.includes("inventory") && (promptLower.includes("what") || promptLower.includes("show") || promptLower.includes("check")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "inventory:check_stock_levels");
      return {
        intent: "check_stock_levels",
        capabilityId: cap.id,
        capability: cap,
        entities: { threshold: 5 },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Audit store inventory to find items below reorder threshold or out of stock.",
      };
    }

    // --- INTENT B: Business Performance / Sales Report ---
    if (
      promptLower.includes("perform") ||
      promptLower.includes("performance") ||
      promptLower.includes("sales report") ||
      promptLower.includes("gross sales") ||
      promptLower.includes("total sales") ||
      promptLower.includes("how much did we sell") ||
      promptLower.includes("revenue") ||
      promptLower.includes("profit") ||
      promptLower.includes("margin") ||
      (promptLower.includes("payment") && (promptLower.includes("collected") || promptLower.includes("pending") || promptLower.includes("calculate"))) ||
      (promptLower.includes("refund") && (promptLower.includes("total") || promptLower.includes("deductions") || promptLower.includes("month")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "finance:view_business_report");
      const isMonth = promptLower.includes("month");
      const isWeek = promptLower.includes("week");
      const isToday = promptLower.includes("today");
      const period = isMonth ? "month" : isWeek ? "week" : isToday ? "today" : "month";

      return {
        intent: "view_business_report",
        capabilityId: cap.id,
        capability: cap,
        entities: { period },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Analyze authoritative sales revenue, gross margin, and volume trends for this ${period}.`,
      };
    }

    // --- INTENT C: Today's Orders / Order Status ---
    if (
      (promptLower.includes("order") || promptLower.includes("deliver")) &&
      !promptLower.includes("create order") &&
      !promptLower.includes("draft order") &&
      !promptLower.includes("new order") &&
      (promptLower.includes("today") ||
        promptLower.includes("pending") ||
        promptLower.includes("delayed") ||
        promptLower.includes("dispatch") ||
        promptLower.includes("waiting") ||
        promptLower.includes("hours") ||
        promptLower.includes("show") ||
        promptLower.includes("retrieve") ||
        promptLower.includes("list") ||
        promptLower.includes("find") ||
        promptLower.includes("how many") ||
        promptLower.includes("status") ||
        promptLower.includes("count") ||
        promptLower.includes("recent") ||
        promptLower.includes("latest") ||
        promptLower.includes("week") ||
        promptLower.includes("month") ||
        promptLower.includes("unpaid") ||
        promptLower.includes("completed"))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "orders:view_orders");
      const isToday = promptLower.includes("today");
      const isWeek = promptLower.includes("week");
      const isPending = promptLower.includes("pending");
      const isDelayed = promptLower.includes("delayed");
      const isCount = promptLower.includes("how many") || promptLower.includes("count");

      return {
        intent: "view_orders",
        capabilityId: cap.id,
        capability: cap,
        entities: {
          status: isPending ? "PENDING" : isDelayed ? "DELAYED" : "ALL",
          period: isToday ? "today" : isWeek ? "week" : "all",
          isCountRequest: isCount,
        },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: isToday
          ? "Inspect today's store orders, fulfillment statuses, and dispatch progress."
          : "Inspect recent customer orders, fulfillment statuses, and dispatch progress.",
      };
    }

    // --- INTENT D: Bulk Price Adjustment (Strict Approval Required) ---
    if (
      (promptLower.includes("increase") || promptLower.includes("decrease") || promptLower.includes("discount") || promptLower.includes("change price")) &&
      (promptLower.includes("%") || promptLower.includes("percent"))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "pricing:bulk_price_adjustment");
      const pctMatch = promptLower.match(/(\d+(\.\d+)?)\s*%/);
      const percentage = pctMatch ? parseFloat(pctMatch[1]) : 5;
      const isIncrease = !promptLower.includes("decrease") && !promptLower.includes("discount");

      // Extract target category or products
      let categoryTarget = "all";
      const catMatch = promptLower.match(/(?:in|for)\s+(?:the\s+)?([a-z\s]+?)\s+(?:category|products)/i);
      if (catMatch && catMatch[1]) {
        categoryTarget = catMatch[1].trim();
      }

      const actionCard: MascotActionCard = {
        id: `card_${Date.now()}`,
        capabilityId: cap.id,
        title: `Bulk Price Adjustment: ${isIncrease ? "+" : "-"}${percentage}%`,
        description: `Apply a ${percentage}% ${isIncrease ? "increase" : "discount"} across ${categoryTarget} products.`,
        riskLevel: "FINANCIAL",
        requiresApproval: true,
        status: "pending_approval",
        payload: {
          percentage: isIncrease ? percentage : -percentage,
          categoryTarget,
        },
      };

      return {
        intent: "bulk_price_adjustment",
        capabilityId: cap.id,
        capability: cap,
        entities: { percentage, isIncrease, categoryTarget },
        actionType: "EXECUTE",
        requiresApproval: true,
        creditCost: cap.creditCost,
        explanation: `Calculate financial impact and prepare a ${percentage}% price change ticket requiring authorization.`,
        actionCard,
      };
    }

    // --- INTENT E: Create Product ---
    const isAskingAboutExistingOrNew =
      promptLower.includes("do we have") ||
      promptLower.includes("are there") ||
      promptLower.includes("what are") ||
      promptLower.includes("show") ||
      promptLower.includes("find") ||
      promptLower.includes("list") ||
      promptLower.includes("how many") ||
      promptLower.includes("any new");

    const isExplicitCreateCommand =
      promptLower.includes("add product") ||
      promptLower.includes("create product") ||
      promptLower.includes("add a product") ||
      promptLower.includes("create a product") ||
      promptLower.includes("add new product") ||
      promptLower.includes("create new product") ||
      promptLower.startsWith("new product");

    if (
      !isAskingAboutExistingOrNew &&
      (isExplicitCreateCommand ||
        ((promptLower.includes("add") || promptLower.includes("create")) && promptLower.includes("product")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "products:create_product");
      
      // Extract product name and price
      let productName = "New Product";
      let price = 0;

      const nameMatch = userPrompt.match(/(?:called|named|product)\s+([A-Za-z0-9\s\-]+?)(?:\s+for|\s+at|\s+costing|$)/i);
      if (nameMatch && nameMatch[1]) {
        productName = nameMatch[1].trim();
      }

      const priceMatch = userPrompt.match(/(?:for|at|kes|ksh|\$)\s*([\d,]+(?:\.\d+)?)/i);
      if (priceMatch && priceMatch[1]) {
        price = parseFloat(priceMatch[1].replace(/,/g, ""));
      }

      const actionCard: MascotActionCard = {
        id: `card_${Date.now()}`,
        capabilityId: cap.id,
        title: `Create Product: ${productName}`,
        description: `Add '${productName}' to store catalog at KES ${price.toLocaleString()}.`,
        riskLevel: "SAFE_WRITE",
        requiresApproval: false,
        status: "draft",
        payload: {
          name: productName,
          sellingPrice: price,
          quantity: 10,
        },
      };

      return {
        intent: "create_product",
        capabilityId: cap.id,
        capability: cap,
        entities: { productName, name: productName, price, sellingPrice: price },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Prepare product record '${productName}' for creation in store catalog.`,
        actionCard,
      };
    }

    // --- INTENT F: Adjust Stock Quantity ---
    if (
      ((promptLower.includes("add") || promptLower.includes("increase") || promptLower.includes("restock")) &&
        (promptLower.includes("unit") || promptLower.includes("pieces") || promptLower.includes("items"))) ||
      (referencedEntity?.type === "products" &&
        (promptLower.includes("restock") || promptLower.includes("reorder")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "inventory:adjust_stock_quantity");
      const qtyMatch = activePrompt.match(/(\d+)\s*(?:units|pieces|items)/i);
      const quantity = qtyMatch ? parseInt(qtyMatch[1], 10) : 10;

      let itemQuery = "";
      const itemMatch = activePrompt.match(/(?:units|pieces|items)\s+of\s+([A-Za-z0-9\s\-]+)/i);
      if (itemMatch && itemMatch[1]) {
        itemQuery = itemMatch[1].trim();
      }

      const actionCard: MascotActionCard = {
        id: `card_${Date.now()}`,
        capabilityId: cap.id,
        title: `Restock Inventory: +${quantity} units`,
        description: `Increase on-hand stock for '${itemQuery || "selected item"}' by ${quantity} units.`,
        riskLevel: "SAFE_WRITE",
        requiresApproval: false,
        status: "draft",
        payload: {
          itemQuery,
          quantity,
          referencedProductIds: referencedEntity?.type === "products" ? referencedEntity.ids : undefined,
        },
      };

      return {
        intent: "adjust_stock_quantity",
        capabilityId: cap.id,
        capability: cap,
        entities: {
          quantity,
          itemQuery,
          referencedProductIds: referencedEntity?.type === "products" ? referencedEntity.ids : undefined,
        },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Add ${quantity} units of stock to store inventory.`,
        actionCard,
      };
    }

    // --- INTENT G: Prepare Customer Invoice ---
    if (promptLower.includes("invoice") && (promptLower.includes("prepare") || promptLower.includes("create") || promptLower.includes("draft"))) {
      const cap = this.findAuthorizedCap(authorizedCaps, "finance:prepare_invoice");
      let customerName = "Customer";
      const custMatch = userPrompt.match(/for\s+([A-Za-z\s]+?)(?:\s+for|\s+with|$)/i);
      if (custMatch && custMatch[1]) {
        customerName = custMatch[1].trim();
      }

      return {
        intent: "prepare_invoice",
        capabilityId: cap.id,
        capability: cap,
        entities: { customerName },
        actionType: "PREPARE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Draft formal sales invoice for ${customerName}.`,
      };
    }

    // --- INTENT H: Record Expense ---
    if (promptLower.includes("expense") || (promptLower.includes("record") && (promptLower.includes("bill") || promptLower.includes("paid")))) {
      const cap = this.findAuthorizedCap(authorizedCaps, "finance:record_expense");
      const amountMatch = userPrompt.match(/(?:kes|ksh|\$)?\s*([\d,]+(?:\.\d+)?)/i);
      const amount = amountMatch ? parseFloat(amountMatch[1].replace(/,/g, "")) : 0;

      const actionCard: MascotActionCard = {
        id: `card_${Date.now()}`,
        capabilityId: cap.id,
        title: `Record Expense: KES ${amount.toLocaleString()}`,
        description: `Record operating expense entry of KES ${amount.toLocaleString()} into store accounting.`,
        riskLevel: "FINANCIAL",
        requiresApproval: true,
        status: "pending_approval",
        payload: { amount, description: userPrompt },
      };

      return {
        intent: "record_expense",
        capabilityId: cap.id,
        capability: cap,
        entities: { amount },
        actionType: "EXECUTE",
        requiresApproval: true,
        creditCost: cap.creditCost,
        explanation: `Record financial expense entry of KES ${amount.toLocaleString()}.`,
        actionCard,
      };
    }

    // --- INTENT: Active Agent Tasks Inquiry ---
    if (
      promptLower.includes("working on") ||
      promptLower.includes("what are you doing") ||
      promptLower.includes("what tasks are running") ||
      promptLower.includes("what tasks are you") ||
      promptLower.includes("active task") ||
      promptLower.includes("what is the agent") ||
      promptLower.includes("what is the current task") ||
      promptLower.includes("show current task") ||
      promptLower.includes("check current task") ||
      promptLower.includes("background job") ||
      (referencedEntity?.type === "tasks" &&
        (promptLower.includes("how is it") || promptLower.includes("status")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "tasks:query_active_tasks");
      return {
        intent: "query_active_tasks",
        capabilityId: cap.id,
        capability: cap,
        entities: { referencedEntity, query: activePrompt },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Inspect currently active background tasks and worker progress.",
      };
    }

    // --- INTENT: Pause Task ---
    if (
      promptLower.includes("pause the task") ||
      promptLower.includes("pause the report") ||
      promptLower.includes("pause task") ||
      promptLower.includes("pause current task") ||
      promptLower.includes("pause that task") ||
      (referencedEntity?.type === "tasks" && promptLower.includes("pause"))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "tasks:pause_task");
      const taskIdMatch = activePrompt.match(/Task ID:\s*([A-Za-z0-9_\-]+)/i);
      const taskId = referencedEntity?.ids?.[0] || (taskIdMatch ? taskIdMatch[1] : undefined);
      return {
        intent: "pause_task",
        capabilityId: cap.id,
        capability: cap,
        entities: { taskId, referencedEntity },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Pause active background agent task safely.",
      };
    }

    // --- INTENT: Resume Task ---
    if (
      promptLower.includes("resume the task") ||
      promptLower.includes("resume the previous task") ||
      promptLower.includes("resume report") ||
      promptLower.includes("resume task") ||
      promptLower.includes("continue the task") ||
      promptLower.includes("resume that task") ||
      (referencedEntity?.type === "tasks" &&
        (promptLower.includes("resume") || promptLower.includes("continue")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "tasks:resume_task");
      const taskIdMatch = activePrompt.match(/Task ID:\s*([A-Za-z0-9_\-]+)/i);
      const taskId = referencedEntity?.ids?.[0] || (taskIdMatch ? taskIdMatch[1] : undefined);
      return {
        intent: "resume_task",
        capabilityId: cap.id,
        capability: cap,
        entities: { taskId, referencedEntity },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Resume previously paused background agent task.",
      };
    }

    // --- INTENT: Cancel / Stop Task ---
    if (
      promptLower.includes("stop the current task") ||
      promptLower.includes("stop the task") ||
      promptLower.includes("cancel the task") ||
      promptLower.includes("stop task") ||
      promptLower.includes("cancel task") ||
      promptLower.includes("stop that task") ||
      promptLower.includes("cancel that task") ||
      (referencedEntity?.type === "tasks" &&
        (promptLower.includes("stop") || promptLower.includes("cancel")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "tasks:cancel_task");
      const taskIdMatch = activePrompt.match(/Task ID:\s*([A-Za-z0-9_\-]+)/i);
      const taskId = referencedEntity?.ids?.[0] || (taskIdMatch ? taskIdMatch[1] : undefined);
      return {
        intent: "cancel_task",
        capabilityId: cap.id,
        capability: cap,
        entities: { taskId, referencedEntity },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Cancel background task and refund unused credits.",
      };
    }

    // --- INTENT: Failed or Expired Tasks Inquiry ---
    if (
      promptLower.includes("why did the task fail") ||
      promptLower.includes("why did a task fail") ||
      promptLower.includes("which tasks failed") ||
      promptLower.includes("failed task") ||
      promptLower.includes("expired task")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "tasks:query_failed_tasks");
      return {
        intent: "query_failed_tasks",
        capabilityId: cap.id,
        capability: cap,
        entities: { referencedEntity },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Check failed or expired tasks and diagnose root causes.",
      };
    }

    // --- INTENT: Pending Approvals Inquiry ---
    if (
      promptLower.includes("waiting for my approval") ||
      promptLower.includes("pending approval") ||
      promptLower.includes("approvals waiting") ||
      promptLower.includes("tasks need approval") ||
      (promptLower.includes("approval") && (promptLower.includes("show") || promptLower.includes("what") || promptLower.includes("which")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "approvals:query_pending_approvals");
      return {
        intent: "query_pending_approvals",
        capabilityId: cap.id,
        capability: cap,
        entities: {},
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Check tasks awaiting human-in-the-loop review and authorization.",
      };
    }

    // --- INTENT: Integrations Overview & Missing Accounts ---
    if (
      promptLower.includes("need connecting") ||
      promptLower.includes("which accounts") ||
      promptLower.includes("connected accounts") ||
      promptLower.includes("integration status") ||
      promptLower.includes("show my integrations") ||
      (promptLower.includes("integration") && (promptLower.includes("what") || promptLower.includes("show") || promptLower.includes("status")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "integrations:list_connections");
      return {
        intent: "list_connections",
        capabilityId: cap.id,
        capability: cap,
        entities: {},
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Inspect active and available account integrations for this store.",
      };
    }

    // --- INTENT: Integration Troubleshooting & Health Check ---
    if (
      ((promptLower.includes("not working") || promptLower.includes("why is")) &&
        (promptLower.includes("facebook") || promptLower.includes("instagram") || promptLower.includes("whatsapp") || promptLower.includes("connection"))) ||
      promptLower.includes("test connection") ||
      promptLower.includes("verify connection") ||
      promptLower.includes("connection health")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "integrations:verify_health");
      const provider = promptLower.includes("facebook")
        ? "facebook"
        : promptLower.includes("instagram")
        ? "instagram"
        : promptLower.includes("whatsapp")
        ? "whatsapp"
        : promptLower.includes("google")
        ? "google"
        : "facebook";

      return {
        intent: "verify_health",
        capabilityId: cap.id,
        capability: cap,
        entities: { provider },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Execute health check probe to diagnose ${provider} connection.`,
      };
    }

    // --- INTENT: Connect Account / Guided Integration Onboarding ---
    if (
      promptLower.includes("connect") ||
      promptLower.includes("link my") ||
      promptLower.includes("set up whatsapp") ||
      promptLower.includes("setup whatsapp") ||
      promptLower.includes("configure payment") ||
      promptLower.includes("connect payment")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "integrations:connect_provider");
      let provider = "facebook";
      if (promptLower.includes("instagram")) provider = "instagram";
      else if (promptLower.includes("whatsapp")) provider = "whatsapp";
      else if (promptLower.includes("google")) provider = "google";
      else if (promptLower.includes("payment") || promptLower.includes("mpesa") || promptLower.includes("daraja")) provider = "mpesa";
      else if (promptLower.includes("stripe")) provider = "stripe";
      else if (promptLower.includes("email")) provider = "email_smtp";

      return {
        intent: "connect_provider",
        capabilityId: cap.id,
        capability: cap,
        entities: { provider },
        actionType: "PREPARE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Initiate guided onboarding workflow for ${provider}.`,
      };
    }

    // --- INTENT I: WhatsApp Customer Message ---
    if (
      promptLower.includes("whatsapp") ||
      (promptLower.includes("message") && promptLower.includes("customer")) ||
      (referencedEntity?.type === "orders" &&
        (promptLower.includes("notify") ||
          promptLower.includes("remind") ||
          promptLower.includes("message") ||
          promptLower.includes("contact")))
    ) {
      const isSend = promptLower.includes("send") || promptLower.includes("notify") || promptLower.includes("remind");
      const capId = isSend ? "messaging:send_whatsapp_message" : "messaging:draft_whatsapp_message";
      const cap = this.findAuthorizedCap(authorizedCaps, capId);

      return {
        intent: isSend ? "send_whatsapp_message" : "draft_whatsapp_message",
        capabilityId: cap.id,
        capability: cap,
        entities: {
          prompt: activePrompt,
          referencedOrderIds: referencedEntity?.type === "orders" ? referencedEntity.ids : undefined,
        },
        actionType: isSend ? "EXECUTE" : "PREPARE",
        requiresApproval: cap.requiresApproval,
        creditCost: cap.creditCost,
        explanation: isSend ? "Dispatch WhatsApp message to customer." : "Prepare draft WhatsApp communication.",
      };
    }

    // --- INTENT J: Marketing & Social Post ---
    if (promptLower.includes("social") || promptLower.includes("facebook") || promptLower.includes("instagram") || promptLower.includes("post")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "marketing:create_social_post");
      return {
        intent: "create_social_post",
        capabilityId: cap.id,
        capability: cap,
        entities: { topic: userPrompt },
        actionType: "PREPARE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Draft engaging social media post and copy for marketing channels.",
      };
    }

    // --- INTENT K: Marketplace / Ghuba ---
    if (promptLower.includes("ghuba") || promptLower.includes("marketplace")) {
      const isPublish = promptLower.includes("add") || promptLower.includes("publish") || promptLower.includes("list");
      const capId = isPublish ? "marketplace:publish_listings" : "marketplace:view_ghuba_sync_status";
      const cap = this.findAuthorizedCap(authorizedCaps, capId);

      return {
        intent: isPublish ? "publish_listings" : "view_ghuba_sync_status",
        capabilityId: cap.id,
        capability: cap,
        entities: { query: userPrompt },
        actionType: isPublish ? "EXECUTE" : "READ",
        requiresApproval: cap.requiresApproval,
        creditCost: cap.creditCost,
        explanation: isPublish ? "Sync and publish store products to Ghuba marketplace." : "Inspect Ghuba sync status.",
      };
    }

    // --- INTENT L: Education / School Mode ---
    if (promptLower.includes("student") || promptLower.includes("class") || promptLower.includes("grade") || promptLower.includes("report card")) {
      const isReport = promptLower.includes("report") || promptLower.includes("card");
      const capId = isReport ? "education:generate_student_report" : "education:view_student_records";
      const cap = this.findAuthorizedCap(authorizedCaps, capId);

      return {
        intent: isReport ? "generate_student_report" : "view_student_records",
        capabilityId: cap.id,
        capability: cap,
        entities: { query: userPrompt },
        actionType: isReport ? "PREPARE" : "READ",
        requiresApproval: cap.requiresApproval,
        creditCost: cap.creditCost,
        explanation: isReport ? "Generate student academic performance report card." : "Query student roster and academic records.",
      };
    }

    // --- INTENT M: Proactive Store Alerts & Exception Scanning ---
    if (
      promptLower.includes("alert") ||
      promptLower.includes("exception") ||
      promptLower.includes("what should i know") ||
      promptLower.includes("issues today") ||
      promptLower.includes("store health")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "system:query_store_alerts");
      return {
        intent: "query_store_alerts",
        capabilityId: cap.id,
        capability: cap,
        entities: {},
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Proactively audit store state for stockouts, order delays, grievances, and pending approvals.",
      };
    }

    // --- INTENT N: Commerce Order Draft Creation ---
    if (
      promptLower.includes("order draft") ||
      (promptLower.includes("create") && promptLower.includes("order") && (promptLower.includes("customer") || promptLower.includes("for")))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "commerce:create_order_draft");
      let customerName = "Customer";
      const custMatch = userPrompt.match(/for\s+(?:customer\s+)?([A-Za-z\s]+?)(?:\s+with|\s+at|$)/i);
      if (custMatch && custMatch[1]) {
        customerName = custMatch[1].trim();
      }

      return {
        intent: "create_order_draft",
        capabilityId: cap.id,
        capability: cap,
        entities: {
          customerName,
          customerEmail: "order@customer.com",
          items: [{ productName: "Requested Item", quantity: 1, unitPrice: 1000 }],
        },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Prepare durable draft customer order for ${customerName}.`,
      };
    }

    // --- INTENT O: Track Order Shipment ---
    if (
      promptLower.includes("track") ||
      promptLower.includes("where is") ||
      promptLower.includes("shipment") ||
      promptLower.includes("delivery status") ||
      promptLower.includes("ord-")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "commerce:track_fulfilment");
      const ordMatch = userPrompt.match(/ORD-[A-Za-z0-9]+/i) || userPrompt.match(/#?([0-9a-f]{24})/i);
      const orderId = ordMatch ? ordMatch[0] : "";

      return {
        intent: "track_fulfilment",
        capabilityId: cap.id,
        capability: cap,
        entities: { orderId },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Retrieve real-time tracking details for order ${orderId || "specified"}.`,
      };
    }

    // --- INTENT P: Register Customer Grievance / Complaint ---
    if (
      promptLower.includes("complaint") ||
      promptLower.includes("grievance") ||
      promptLower.includes("customer dispute") ||
      promptLower.includes("dissatisfied")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "customers:register_complaint");
      return {
        intent: "register_complaint",
        capabilityId: cap.id,
        capability: cap,
        entities: {
          customerName: "Customer Inquirer",
          issue: userPrompt,
          priority: promptLower.includes("urgent") ? "HIGH" : "MEDIUM",
        },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Record an authoritative customer complaint ticket in AIAgentEscalation.",
      };
    }

    // --- INTENT Q: Workforce Agent Delegation & Coordination ---
    if (
      promptLower.includes("delegate to") ||
      promptLower.includes("ask the") ||
      promptLower.includes("have the") ||
      promptLower.includes("coordinate with")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "workforce:delegate_to_agent");
      let targetAgent = "INVENTORY_MANAGER";
      if (promptLower.includes("inventory")) targetAgent = "INVENTORY_MANAGER";
      else if (promptLower.includes("support")) targetAgent = "SUPPORT_AGENT";
      else if (promptLower.includes("sales")) targetAgent = "SALES_AGENT";
      else if (promptLower.includes("finance") || promptLower.includes("financial")) targetAgent = "FINANCIAL_ANALYST";
      else if (promptLower.includes("fulfilment") || promptLower.includes("dispatch")) targetAgent = "ORDER_FULFILMENT_AGENT";
      else if (promptLower.includes("creative") || promptLower.includes("art")) targetAgent = "ART_DIRECTOR";

      return {
        intent: "delegate_to_agent",
        capabilityId: cap.id,
        capability: cap,
        entities: { targetAgent, taskDescription: userPrompt },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: `Coordinate multi-agent task and delegate to specialized ${targetAgent}.`,
      };
    }

    // --- INTENT R: Discover Workforce Directory ---
    if (
      promptLower.includes("which agents") ||
      promptLower.includes("store agents") ||
      promptLower.includes("workforce directory") ||
      promptLower.includes("show agents") ||
      promptLower.includes("available agents")
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "workforce:discover_agents");
      return {
        intent: "discover_agents",
        capabilityId: cap.id,
        capability: cap,
        entities: {},
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Query active specialized store agents in the AI Workforce catalog.",
      };
    }

    // --- INTENT S: Creative Production (Image, Video, Campaign) ---
    if (promptLower.includes("video") || promptLower.includes("reel") || promptLower.includes("tiktok")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "creative:generate_promotional_video");
      return {
        intent: "generate_promotional_video",
        capabilityId: cap.id,
        capability: cap,
        entities: { prompt: userPrompt },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Compose promotional video concept and storyboard scenes.",
      };
    }

    if (promptLower.includes("product photo") || promptLower.includes("product image") || promptLower.includes("graphic")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "creative:generate_product_image");
      return {
        intent: "generate_product_image",
        capabilityId: cap.id,
        capability: cap,
        entities: { prompt: userPrompt },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Generate commercial product photography banner.",
      };
    }

    if (promptLower.includes("campaign") && (promptLower.includes("create") || promptLower.includes("marketing") || promptLower.includes("plan"))) {
      const cap = this.findAuthorizedCap(authorizedCaps, "creative:create_marketing_campaign");
      return {
        intent: "create_marketing_campaign",
        capabilityId: cap.id,
        capability: cap,
        entities: { prompt: userPrompt },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Develop end-to-end promotional marketing campaign.",
      };
    }

    // --- INTENT T: Vertical Industry Specifics ---
    if (promptLower.includes("menu") || promptLower.includes("dish") || promptLower.includes("vegetarian")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "restaurant:search_menu");
      return {
        intent: "search_menu",
        capabilityId: cap.id,
        capability: cap,
        entities: { query: userPrompt },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Search restaurant menu items and dietary pricing.",
      };
    }

    if (promptLower.includes("curriculum") || promptLower.includes("term date") || promptLower.includes("tuition")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "education:search_programs");
      return {
        intent: "search_programs",
        capabilityId: cap.id,
        capability: cap,
        entities: { query: userPrompt },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Query academic programs, curricula, and fee schedules.",
      };
    }

    if (promptLower.includes("clinic") || promptLower.includes("doctor") || promptLower.includes("consultation")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "clinic:search_services");
      return {
        intent: "search_services",
        capabilityId: cap.id,
        capability: cap,
        entities: { query: userPrompt },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Search clinic services with medical safety fence.",
      };
    }

    if (
      !promptLower.includes("warehouse") &&
      (promptLower.includes("property") ||
        /\bhouses?\b/i.test(promptLower) ||
        promptLower.includes("apartment") ||
        promptLower.includes("realty"))
    ) {
      const cap = this.findAuthorizedCap(authorizedCaps, "property:search_properties");
      return {
        intent: "search_properties",
        capabilityId: cap.id,
        capability: cap,
        entities: { query: userPrompt },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Search real estate verified properties and MLS coordinates.",
      };
    }

    // --- INTENT U: Bookings & Appointments ---
    if (promptLower.includes("availability") || promptLower.includes("available slot")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "bookings:check_availability");
      return {
        intent: "check_availability",
        capabilityId: cap.id,
        capability: cap,
        entities: { date: new Date().toISOString().split("T")[0] },
        actionType: "READ",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Check appointment calendar availability.",
      };
    }

    if (promptLower.includes("book") || promptLower.includes("schedule appointment")) {
      const cap = this.findAuthorizedCap(authorizedCaps, "bookings:create_booking");
      return {
        intent: "create_booking",
        capabilityId: cap.id,
        capability: cap,
        entities: { serviceName: "Consultation", customerName: "Customer" },
        actionType: "EXECUTE",
        requiresApproval: false,
        creditCost: cap.creditCost,
        explanation: "Propose customer appointment booking.",
      };
    }

    // --- DEFAULT FALLBACK: Conversational AI vs Explicit Catalog Search ---
    const isExplicitCatalogSearch =
      promptLower.includes("find product") ||
      promptLower.includes("search catalog") ||
      promptLower.includes("do we have") ||
      promptLower.includes("search product") ||
      promptLower.includes("show product") ||
      promptLower.includes("look up product") ||
      promptLower.includes("browse catalog") ||
      promptLower.includes("what product") ||
      promptLower.includes("what products") ||
      promptLower.includes("my products") ||
      promptLower.includes("our products") ||
      promptLower.includes("show my product") ||
      promptLower.includes("list product") ||
      promptLower.includes("all products") ||
      promptLower.includes("view catalog") ||
      promptLower.includes("show catalog") ||
      promptLower.includes("browse product");

    const catalogCap = authorizedCaps.find((c) => c.id === "products:view_catalog");
    if (isExplicitCatalogSearch && catalogCap) {
      // Clean query: If user asked a generic inquiry ("what products do I have"), use empty string for full catalog list
      const isGenericCatalogListing =
        promptLower.includes("what products do i have") ||
        promptLower.includes("what products do we have") ||
        promptLower.includes("what products do we sell") ||
        promptLower.includes("show my products") ||
        promptLower.includes("list all products") ||
        promptLower.includes("show all products") ||
        promptLower.includes("show catalog") ||
        promptLower.includes("browse catalog") ||
        promptLower === "products" ||
        promptLower === "my products";

      let cleanSearchQuery = "";
      if (!isGenericCatalogListing) {
        // Strip common question boilerplate to leave the core product noun
        cleanSearchQuery = activePrompt
          .replace(/^(do we have|can you find|search for|look up|show me|find|search|is there any|do you have)\s+/i, "")
          .replace(/\s+(in stock|available|in the store|in our catalog)\??$/i, "")
          .replace(/[?!.]+$/, "")
          .trim();
      }

      return {
        intent: "general_inquiry",
        capabilityId: catalogCap.id,
        capability: catalogCap,
        entities: {
          query: cleanSearchQuery,
          originalPrompt: userPrompt,
          isConversational: false,
          isFullCatalogList: isGenericCatalogListing,
          referencedEntity,
        },
        actionType: "READ",
        requiresApproval: false,
        creditCost: catalogCap.creditCost || 0.5,
        explanation: isGenericCatalogListing
          ? "Browse store catalog and display active products."
          : `Search store catalog for '${cleanSearchQuery}'.`,
      };
    }

    const conversationalCap: MascotCapability = catalogCap || {
      id: "assistant:conversational_reply",
      module: "system",
      capability: "conversational_reply",
      name: "AI Conversational Assistant",
      description: "Contextual multi-turn AI business assistant response",
      actionType: "READ",
      riskLevel: "SAFE_READ",
      roles: ["*"],
      storeCategories: ["*"],
      requiredPermissions: [],
      requiresApproval: false,
      creditCost: 0.5,
      sensitive: false,
      suggestedPrompts: [],
    };

    return {
      intent: "conversational_ai",
      capabilityId: conversationalCap.id,
      capability: conversationalCap,
      entities: {
        query: activePrompt,
        originalPrompt: userPrompt,
        isConversational: true,
        referencedEntity,
      },
      actionType: "READ",
      requiresApproval: false,
      creditCost: 0.5,
      explanation: "Generate context-aware conversational AI response using store state and conversation memory.",
    };
  }

  private static findAuthorizedCap(
    authorizedCaps: MascotCapability[],
    capabilityId: string,
  ): MascotCapability {
    const found = authorizedCaps.find((c) => c.id === capabilityId);
    if (!found) {
      const capDef = MascotCapabilityRegistry.getCapability(capabilityId);
      const capName = capDef?.name || capabilityId;
      throw new Error(
        `Action '${capName}' is not permitted for your current role or store settings. Please consult your store administrator.`,
      );
    }
    return found;
  }
}
