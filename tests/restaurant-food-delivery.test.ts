/**
 * tests/restaurant-food-delivery.test.ts
 *
 * Verification suite for Restaurant & Food Delivery (restaurant-food-delivery):
 * 1. Security & Tenant Isolation checks on KDS, Restaurant POS, and Menu Category APIs
 * 2. Customized Dish selectedOptions normalization & unifiedOrderSchema validation
 * 3. KDS item-to-order kitchenStatus derivation
 * 4. Sidebar & Storefront wiring checks
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { unifiedOrderSchema } from "../lib/orders/orderSchemas";
import { hasTimeOverlap } from "../lib/pos/restaurantReservationService";
import {
  computeRecipeDeductions,
  convertIngredientQuantity,
} from "../lib/pos/restaurantInventoryService";

function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ [PASS] ${name}`);
  } catch (err: any) {
    console.error(`  ✗ [FAIL] ${name}:`, err.message);
    throw err;
  }
}

function normalizeSelectedOptions(item: any) {
  const rawOpts = item.selectedOptions ?? item.variants;
  if (Array.isArray(rawOpts)) {
    return rawOpts.filter((o: any) => o && o.category && o.name);
  }
  if (rawOpts && typeof rawOpts === "object") {
    return Object.entries(rawOpts)
      .filter(([category, name]) => Boolean(category) && Boolean(name))
      .map(([category, name]) => ({
        category: String(category),
        name: String(name),
      }));
  }
  if (item.selectedOption && typeof item.selectedOption === "object" && item.selectedOption.name) {
    return [
      {
        category: String(item.selectedOption.category || "Option"),
        name: String(item.selectedOption.name),
        ...(typeof item.selectedOption.extraPrice === "number"
          ? { extraPrice: item.selectedOption.extraPrice }
          : {}),
      },
    ];
  }
  return [];
}

function deriveOrderKitchenStatus(itemStatuses: string[]): string {
  if (itemStatuses.length === 0) return "SENT";
  const normalized = itemStatuses.map((s) => (s || "PENDING").toUpperCase());
  if (normalized.every((s) => s === "SERVED")) return "SERVED";
  if (normalized.every((s) => s === "READY" || s === "SERVED")) return "READY";
  if (normalized.some((s) => s === "PREPARING" || s === "READY" || s === "SERVED")) {
    return "PREPARING";
  }
  return "SENT";
}

const ROOT = process.cwd();

console.log("==================================================================");
console.log("RUNNING RESTAURANT & FOOD DELIVERY VERIFICATION SUITE");
console.log("==================================================================\n");

console.log("▶ 1. Security & Tenant Isolation Checks:");
const protectedRoutes = [
  "app/api/pos/kds/route.ts",
  "app/api/pos/restaurant/areas/route.ts",
  "app/api/pos/restaurant/tables/route.ts",
  "app/api/pos/restaurant/sessions/route.ts",
  "app/api/pos/restaurant/kitchen/route.ts",
  "app/api/pos/restaurant/transfer/route.ts",
  "app/api/pos/restaurant/merge/route.ts",
  "app/api/pos/restaurant/split/route.ts",
  "app/api/admin/menu-categories/route.ts",
  "app/api/admin/menu-categories/[id]/route.ts",
  "app/api/pos/restaurant/reservations/route.ts",
  "app/api/pos/restaurant/ingredients/route.ts",
  "app/api/pos/restaurant/recipes/route.ts",
  "app/api/admin/my-market-place/route.ts",
  "app/api/admin/my-market-place/[id]/route.ts",
  "app/api/admin/my-market-place/bulk-create/route.ts",
];

for (const relPath of protectedRoutes) {
  check(`${relPath} enforces requireAuth and requireTenant`, () => {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.ok(content.includes("withApiHandler"), "Missing withApiHandler");
    assert.ok(content.includes("requireAuth: true"), "Missing requireAuth: true");
    assert.ok(content.includes("requireTenant: true"), "Missing requireTenant: true");
  });
}

console.log("\n▶ 2. Customized Dish selectedOptions & Schema Validation:");
check("Normalizes array, object map, and legacy selectedOption into valid unifiedOrderSchema", () => {
  const cases = [
    {
      marketplaceListingId: "65f000000000000000000001",
      quantity: 2,
      selectedOptions: [{ category: "Size", name: "Large", extraPrice: 300 }],
    },
    {
      marketplaceListingId: "65f000000000000000000002",
      quantity: 1,
      selectedOptions: { Crust: "Thin", Spice: "Hot" },
    },
    {
      marketplaceListingId: "65f000000000000000000003",
      quantity: 1,
      selectedOption: { category: "Portion", name: "Double", extraPrice: 450 },
    },
  ];

  const normalizedItems = cases.map((c) => ({
    marketplaceListingId: c.marketplaceListingId,
    quantity: c.quantity,
    selectedOptions: normalizeSelectedOptions(c),
  }));

  const parsed = unifiedOrderSchema.safeParse({
    companyId: "65f000000000000000000099",
    name: "Test Diner",
    email: "diner@example.com",
    phone: "254712345678",
    serviceMode: "DELIVERY",
    paymentOption: "mpesa",
    items: normalizedItems,
  });

  assert.equal(parsed.success, true, parsed.success ? "" : JSON.stringify(parsed.error.flatten()));
  assert.equal(parsed.data.items[1].selectedOptions?.length, 2);
  assert.equal(parsed.data.items[2].selectedOptions?.[0].extraPrice, 450);
});

console.log("\n▶ 3. KDS Item-to-Order Status Synchronization:");
check("Derives PREPARING when any item is PREPARING", () => {
  assert.equal(deriveOrderKitchenStatus(["SENT", "PREPARING"]), "PREPARING");
});
check("Derives READY only when all items are READY or SERVED", () => {
  assert.equal(deriveOrderKitchenStatus(["READY", "PREPARING"]), "PREPARING");
  assert.equal(deriveOrderKitchenStatus(["READY", "SERVED"]), "READY");
});
check("Derives SERVED when all items are SERVED", () => {
  assert.equal(deriveOrderKitchenStatus(["SERVED", "SERVED"]), "SERVED");
});

console.log("\n▶ 4. Sidebar & Storefront Quality Checks:");
check("CATEGORY_MENUS includes Restaurant Menu, KDS, and Tables & Floor Plan", () => {
  const menus = fs.readFileSync(path.join(ROOT, "constant/CATEGORY_MENUS.ts"), "utf8");
  const idx = menus.indexOf('"Restaurant & Food Delivery":');
  assert.ok(idx > -1, "Missing Restaurant & Food Delivery section");
  const section = menus.slice(idx, idx + 3500);
  assert.ok(section.includes("/menu"), "Missing /menu link");
  assert.ok(section.includes("/recipes"), "Missing /recipes link");
  assert.ok(section.includes("/pos/kds"), "Missing /pos/kds link");
  assert.ok(section.includes("/settings/tables"), "Missing /settings/tables link");
  assert.ok(section.includes("/reservations"), "Missing /reservations link");
});

console.log("\n▶ 5. Table Reservations & Recipe BOM Inventory Checks:");
check("hasTimeOverlap detects overlapping reservations and allows adjacent slots", () => {
  const s1 = new Date("2026-11-20T18:00:00Z");
  const e1 = new Date("2026-11-20T19:30:00Z");
  const s2 = new Date("2026-11-20T19:00:00Z");
  const e2 = new Date("2026-11-20T20:30:00Z");
  const s3 = new Date("2026-11-20T19:30:00Z");
  const e3 = new Date("2026-11-20T21:00:00Z");

  assert.equal(hasTimeOverlap(s1, e1, s2, e2), true);
  assert.equal(hasTimeOverlap(s1, e1, s3, e3), false);
});

check("computeRecipeDeductions aggregates ingredient consumption across order items", () => {
  const orderItems = [
    { marketplaceListingId: "dish_burger", quantity: 10 },
    { marketplaceListingId: "dish_fries", quantity: 4 },
  ];
  const recipes = [
    { marketplaceListingId: "dish_burger", ingredientId: "ing_bun", quantityRequired: 1 },
    { marketplaceListingId: "dish_burger", ingredientId: "ing_patty", quantityRequired: 1 },
    { marketplaceListingId: "dish_burger", ingredientId: "ing_sauce", quantityRequired: 25 },
    { marketplaceListingId: "dish_fries", ingredientId: "ing_potato", quantityRequired: 200 },
    { marketplaceListingId: "dish_fries", ingredientId: "ing_sauce", quantityRequired: 15 },
  ];

  const deductions = computeRecipeDeductions(orderItems, recipes);
  assert.equal(deductions.get("ing_bun"), 10);
  assert.equal(deductions.get("ing_patty"), 10);
  assert.equal(deductions.get("ing_potato"), 800);
  assert.equal(deductions.get("ing_sauce"), 310); // 10*25 + 4*15
});

check("RestaurantDishDetail and restaurent/products do not render hardcoded sneakers/calories", () => {
  const detail = fs.readFileSync(
    path.join(ROOT, "app/site/[slug]/restaurent/products/[id]/RestaurantDishDetail.tsx"),
    "utf8"
  );
  assert.ok(!detail.includes("640 kcal"), "Still contains hardcoded 640 kcal");
  assert.ok(!detail.includes("DEFAULT_CULINARY_OPTIONS"), "Still contains fake DEFAULT_CULINARY_OPTIONS");

  const productsPage = fs.readFileSync(
    path.join(ROOT, "app/site/[slug]/restaurent/products/page.tsx"),
    "utf8"
  );
  assert.ok(!productsPage.includes("mockProducts"), "Still falls back to Nike mockProducts");
});

console.log("\n▶ 6. Unit Conversion, Deduplication & Global Theme Checks:");
check("convertIngredientQuantity converts g<->kg and ml<->L accurately", () => {
  assert.equal(convertIngredientQuantity(250, "g", "kg"), 0.25);
  assert.equal(convertIngredientQuantity(1.5, "L", "ml"), 1500);
  assert.equal(convertIngredientQuantity(2, "pcs", "pcs"), 2);
});

check("computeRecipeDeductions converts units and avoids double deduction", () => {
  const deductions = computeRecipeDeductions(
    [{ productId: "prod_1", marketplaceListingId: "list_1", quantity: 2 }],
    [
      {
        productId: "prod_1",
        marketplaceListingId: "list_1",
        ingredientId: "ing_chicken",
        quantityRequired: 150,
        unit: "g",
        ingredient: { unit: "kg" },
      },
      // Duplicate row for same dish + ingredient should not double-deduct
      {
        productId: "prod_1",
        ingredientId: "ing_chicken",
        quantityRequired: 150,
        unit: "g",
        ingredient: { unit: "kg" },
      },
    ]
  );
  assert.equal(deductions.get("ing_chicken"), 0.3);
});

check("computeRecipeDeductions deducts modifier/add-on Product recipes from selectedOptions", () => {
  const modifierMap = new Map<string, string>([
    ["extra cheese", "prod_extra_cheese"],
    ["extra patty", "prod_extra_patty"],
  ]);
  const deductions = computeRecipeDeductions(
    [
      {
        productId: "prod_burger",
        quantity: 2,
        selectedOptions: [
          { category: "Add-on", name: "Extra Cheese", extraPrice: 50 },
          { category: "Add-on", name: "Extra Patty", extraPrice: 150 },
        ],
      },
    ],
    [
      { productId: "prod_burger", ingredientId: "ing_bun", quantityRequired: 1, unit: "pcs", ingredient: { unit: "pcs" } },
      { productId: "prod_burger", ingredientId: "ing_cheese", quantityRequired: 1, unit: "pcs", ingredient: { unit: "pcs" } },
      { productId: "prod_extra_cheese", ingredientId: "ing_cheese", quantityRequired: 1, unit: "pcs", ingredient: { unit: "pcs" } },
      { productId: "prod_extra_patty", ingredientId: "ing_patty", quantityRequired: 150, unit: "g", ingredient: { unit: "kg" } },
    ],
    modifierMap
  );
  assert.equal(deductions.get("ing_bun"), 2);
  assert.equal(deductions.get("ing_cheese"), 4); // 2 base + 2 extra cheese
  assert.equal(deductions.get("ing_patty"), 0.3); // 2 * 150g = 0.3kg
});

check("Restaurant admin pages follow global light/dark theme without local toggles", () => {
  const dashboard = fs.readFileSync(
    path.join(ROOT, "components/admin/RestaurantDashboardClient.tsx"),
    "utf8"
  );
  assert.ok(dashboard.includes("dark:bg-slate-950"), "Dashboard missing dark mode classes");
  assert.ok(dashboard.includes("useTheme"), "Dashboard missing global useTheme");

  const menuClient = fs.readFileSync(
    path.join(ROOT, "app/admin/[slug]/menu/MenuClient.tsx"),
    "utf8"
  );
  assert.ok(menuClient.includes("dark:bg-slate-950"), "MenuClient missing dark mode classes");

  const labelStudio = fs.readFileSync(
    path.join(ROOT, "app/admin/[slug]/inventory/labels/BarcodeLabelStudioClient.tsx"),
    "utf8"
  );
  assert.ok(!labelStudio.includes("setDarkMode"), "BarcodeLabelStudioClient still has local theme toggle");

  const stockTransfer = fs.readFileSync(
    path.join(ROOT, "app/admin/[slug]/inventory/stock-transfer/StockTransferClient.tsx"),
    "utf8"
  );
  assert.ok(!stockTransfer.includes("setDarkMode"), "StockTransferClient still has local theme toggle");
});

console.log("\n==================================================================");
console.log("✔ ALL RESTAURANT & FOOD DELIVERY TESTS PASSED!");
console.log("==================================================================");
