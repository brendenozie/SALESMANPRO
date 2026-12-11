import assert from "node:assert";
import {
  bookingMatchesVariant,
  computeStayPricing,
  extractPropertyVariants,
  resolvePropertyVariant,
} from "../lib/properties/variantBooking";

const sampleListing = {
  bedrooms: [
    { type: "1 Bedroom", size: 650, price: 4500 },
    { type: "2 Bedroom", size: 1100, price: 7500 },
    { type: "3 Bedroom", size: 1500, price: 11000 },
  ],
  studios: [{ type: "Studio", size: 420, price: 3000 }],
};

// 1. Extraction
const variants = extractPropertyVariants(sampleListing);
assert.strictEqual(variants.length, 4);
assert.strictEqual(variants[0].key, "bedroom:0");
assert.strictEqual(variants[0].price, 4500);
assert.strictEqual(variants[3].key, "studio:0");
assert.strictEqual(variants[3].category, "Studio");
console.log("[PASS] extractPropertyVariants normalizes bedrooms and studios");

// 2. Resolution by key and name
const byKey = resolvePropertyVariant(sampleListing, "bedroom:0");
assert.strictEqual(byKey.variant?.type, "1 Bedroom");
assert.strictEqual(byKey.error, undefined);

const byName = resolvePropertyVariant(sampleListing, "studio");
assert.strictEqual(byName.variant?.key, "studio:0");
assert.strictEqual(byName.variant?.price, 3000);

const invalid = resolvePropertyVariant(sampleListing, "Penthouse");
assert.strictEqual(invalid.variant, null);
assert.ok(invalid.error);
console.log("[PASS] resolvePropertyVariant resolves by key/name and rejects unknown variants");

// 3. Per-variant pricing calculation
const pricing = computeStayPricing(
  byKey.variant!.price,
  new Date("2026-12-15"),
  new Date("2026-12-18")
);
assert.strictEqual(pricing.nights, 3);
assert.strictEqual(pricing.nightlyRate, 4500);
assert.strictEqual(pricing.subtotal, 13500);
assert.strictEqual(pricing.cleaningFee, 900);
assert.strictEqual(pricing.serviceFee, 675);
assert.strictEqual(pricing.taxes, Math.round((13500 + 900 + 675) * 0.16));
console.log("[PASS] computeStayPricing uses the selected variant rate");

// 4. Per-variant conflict isolation
const oneBrBooking = {
  notes: JSON.stringify({
    propertyId: "prop1",
    variantKey: "bedroom:0",
    variantType: "1 Bedroom",
  }),
};
const legacyWholePropertyBooking = {
  notes: JSON.stringify({ propertyId: "prop1" }),
};

const twoBr = resolvePropertyVariant(sampleListing, "2 Bedroom").variant!;
const studio = resolvePropertyVariant(sampleListing, "Studio").variant!;

assert.strictEqual(bookingMatchesVariant(oneBrBooking, byKey.variant!), true);
assert.strictEqual(bookingMatchesVariant(oneBrBooking, twoBr), false);
assert.strictEqual(bookingMatchesVariant(oneBrBooking, studio), false);
assert.strictEqual(bookingMatchesVariant(legacyWholePropertyBooking, twoBr), true);
console.log("[PASS] bookingMatchesVariant isolates conflicts per variant");
