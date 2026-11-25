/**
 * lib/ai/mascot/stagedCatalogManipulator.ts
 *
 * Client- and server-safe helper for interpreting natural-language catalog
 * instructions and manipulating staged inventory/marketplace items.
 */

import { DocumentActionType, StagedCatalogItem } from "./documentTypes";

export type CatalogImportMode = "PRODUCTS_ONLY" | "MARKETPLACE_ONLY" | "PRODUCTS_AND_PUBLISH";

export function actionTypeToImportMode(actionType: DocumentActionType): CatalogImportMode {
  if (actionType === "IMPORT_MARKETPLACE") return "MARKETPLACE_ONLY";
  if (actionType === "IMPORT_INVENTORY_AND_PUBLISH") return "PRODUCTS_AND_PUBLISH";
  return "PRODUCTS_ONLY";
}

export function importModeToActionType(
  mode: CatalogImportMode
): "IMPORT_INVENTORY" | "IMPORT_MARKETPLACE" | "IMPORT_INVENTORY_AND_PUBLISH" {
  if (mode === "MARKETPLACE_ONLY") return "IMPORT_MARKETPLACE";
  if (mode === "PRODUCTS_AND_PUBLISH") return "IMPORT_INVENTORY_AND_PUBLISH";
  return "IMPORT_INVENTORY";
}

/**
 * Infers whether the user wants inventory only, marketplace only, or both.
 */
export function inferImportTargetFromInstruction(instruction?: string): {
  mode: CatalogImportMode;
  actionType: "IMPORT_INVENTORY" | "IMPORT_MARKETPLACE" | "IMPORT_INVENTORY_AND_PUBLISH";
} {
  const text = (instruction || "").toLowerCase();
  const wantsInventory =
    text.includes("inventory") ||
    text.includes("stock") ||
    text.includes("catalog") ||
    text.includes("warehouse") ||
    text.includes("store");
  const wantsMarketplace =
    text.includes("marketplace") ||
    text.includes("ghuba") ||
    text.includes("listing") ||
    text.includes("publish");

  if (wantsInventory && wantsMarketplace) {
    return { mode: "PRODUCTS_AND_PUBLISH", actionType: "IMPORT_INVENTORY_AND_PUBLISH" };
  }
  if (wantsMarketplace) {
    return { mode: "MARKETPLACE_ONLY", actionType: "IMPORT_MARKETPLACE" };
  }
  return { mode: "PRODUCTS_ONLY", actionType: "IMPORT_INVENTORY" };
}

/**
 * Applies natural-language manipulation commands to staged catalog items
 * and/or target destination.
 */
export function manipulateStagedCatalog(params: {
  items: StagedCatalogItem[];
  actionType: DocumentActionType;
  instruction: string;
}): {
  items: StagedCatalogItem[];
  actionType: DocumentActionType;
  changesSummary: string[];
} {
  const raw = (params.instruction || "").trim();
  const text = raw.toLowerCase();
  let items = params.items.map((item) => ({ ...item }));
  let actionType = params.actionType;
  const changesSummary: string[] = [];

  if (!text) {
    return { items, actionType, changesSummary };
  }

  // 1. Target destination switches
  const mentionsBoth =
    (text.includes("inventory") || text.includes("stock")) &&
    (text.includes("ghuba") || text.includes("marketplace") || text.includes("publish"));
  const mentionsMarketplaceOnly =
    (text.includes("marketplace only") || text.includes("ghuba only") || text.includes("only to ghuba") || text.includes("only to marketplace")) ||
    ((text.includes("marketplace") || text.includes("ghuba") || text.includes("listing")) && !text.includes("inventory") && !text.includes("stock") && !text.includes("and publish"));
  const mentionsInventoryOnly =
    text.includes("inventory only") || text.includes("stock only") || text.includes("only to inventory");

  if (mentionsBoth || text.includes("and publish")) {
    actionType = "IMPORT_INVENTORY_AND_PUBLISH";
    changesSummary.push("Target set to Inventory + Publish to Ghuba Marketplace");
  } else if (mentionsMarketplaceOnly) {
    actionType = "IMPORT_MARKETPLACE";
    changesSummary.push("Target set to Ghuba Marketplace Listings only");
  } else if (mentionsInventoryOnly) {
    actionType = "IMPORT_INVENTORY";
    changesSummary.push("Target set to Store Inventory only");
  }

  // 2. Percentage price adjustment (e.g., "increase prices by 10%", "reduce price by 15%", "add 20% markup")
  const pctMatch = text.match(
    /(increase|raise|markup|add|boost|decrease|reduce|discount|lower|drop)\s+(?:all\s+)?(?:selling\s+)?(?:prices?|markup)?\s*(?:by\s+)?(\d+(?:\.\d+)?)\s*%/i
  ) || text.match(/(\d+(?:\.\d+)?)\s*%\s*(markup|increase|discount|off|reduction)/i);

  if (pctMatch) {
    const isPercentFirst = /^\d/.test(pctMatch[1]);
    const verb = (isPercentFirst ? pctMatch[2] : pctMatch[1]).toLowerCase();
    const pct = parseFloat(isPercentFirst ? pctMatch[1] : pctMatch[2]);
    if (!isNaN(pct) && pct > 0) {
      const isDecrease = ["decrease", "reduce", "discount", "lower", "drop", "off", "reduction"].includes(verb);
      const multiplier = isDecrease ? Math.max(0, 1 - pct / 100) : 1 + pct / 100;
      items = items.map((item) => ({
        ...item,
        sellingPrice: Math.max(1, Math.round(item.sellingPrice * multiplier)),
      }));
      changesSummary.push(
        `${isDecrease ? "Decreased" : "Increased"} selling prices by ${pct}%`
      );
    }
  }

  // 3. Set category (e.g., "set category to Electronics", "category: Footwear")
  const categoryMatch = raw.match(/(?:set\s+)?category\s*(?:to|:|=)\s*([A-Za-z0-9 &_-]{2,40})/i);
  if (categoryMatch) {
    const newCat = categoryMatch[1].trim();
    items = items.map((item) => ({ ...item, category: newCat }));
    changesSummary.push(`Set category to "${newCat}" for all items`);
  }

  // 4. Set brand (e.g., "set brand to Nike")
  const brandMatch = raw.match(/(?:set\s+)?brand\s*(?:to|:|=)\s*([A-Za-z0-9 &_-]{2,40})/i);
  if (brandMatch) {
    const newBrand = brandMatch[1].trim();
    items = items.map((item) => ({ ...item, brand: newBrand }));
    changesSummary.push(`Set brand to "${newBrand}" for all items`);
  }

  // 5. Set quantity (e.g., "set quantity to 25", "set stock to 10")
  const qtyMatch = text.match(/(?:set\s+)?(?:all\s+)?(?:quantity|qty|stock)\s*(?:to|:|=)\s*(\d+)/i);
  if (qtyMatch) {
    const newQty = Math.max(0, parseInt(qtyMatch[1], 10));
    items = items.map((item) => ({ ...item, quantity: newQty }));
    changesSummary.push(`Set quantity to ${newQty} for all items`);
  }

  // 6. Set fixed price (e.g., "set price to 1500")
  const priceMatch = text.match(/(?:set\s+)?(?:all\s+)?(?:selling\s+)?price\s*(?:to|:|=)\s*(?:kes|ksh|usd)?\s*(\d+(?:\.\d+)?)/i);
  if (priceMatch) {
    const newPrice = Math.max(0, Math.round(parseFloat(priceMatch[1])));
    items = items.map((item) => ({ ...item, sellingPrice: newPrice }));
    changesSummary.push(`Set selling price to KES ${newPrice.toLocaleString()} for all items`);
  }

  // 7. Remove / exclude specific item by 1-based index (e.g., "remove item 2", "exclude #3")
  const removeIdxMatch = text.match(/(?:remove|exclude|drop|delete|skip)\s+(?:item|row|#)\s*(\d+)/i);
  if (removeIdxMatch) {
    const idx = parseInt(removeIdxMatch[1], 10) - 1;
    if (idx >= 0 && idx < items.length) {
      const targetName = items[idx].name;
      items[idx].include = false;
      changesSummary.push(`Excluded item #${idx + 1} (${targetName})`);
    }
  } else {
    // Remove/exclude by name substring (e.g., "remove Charger", "exclude Milk")
    const removeNameMatch = raw.match(/(?:remove|exclude|drop|delete|skip)\s+["']?([A-Za-z0-9 _-]{2,50})["']?$/i);
    if (removeNameMatch) {
      const needle = removeNameMatch[1].trim().toLowerCase();
      let matched = 0;
      items = items.map((item) => {
        if (item.name.toLowerCase().includes(needle)) {
          matched++;
          return { ...item, include: false };
        }
        return item;
      });
      if (matched > 0) {
        changesSummary.push(`Excluded ${matched} item(s) matching "${removeNameMatch[1].trim()}"`);
      }
    }
  }

  // 8. Re-include all items
  if (text.includes("include all") || text.includes("select all")) {
    items = items.map((item) => ({ ...item, include: true }));
    changesSummary.push("Included all items");
  }

  return { items, actionType, changesSummary };
}
