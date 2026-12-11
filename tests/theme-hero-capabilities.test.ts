import assert from "assert";
import { getAllTemplates } from "@/lib/website-builder/template-registry";
import {
  getThemeHeroCapabilities,
  usesAuthenticHeroLayout,
} from "@/lib/website-builder/hero-capabilities";

const templates = getAllTemplates();
assert.strictEqual(templates.length, 58, "Expected all canonical themes to be covered");

for (const template of templates) {
  const capabilities = getThemeHeroCapabilities(template.id);
  assert.strictEqual(capabilities.supportsBackgroundImage, true);
  assert.strictEqual(typeof capabilities.supportsPrimaryImage, "boolean");
  assert.strictEqual(capabilities.supportsPrimaryImage, true);
  assert.strictEqual(capabilities.supportsSecondaryImage, true);
  assert.ok(["native", "overlay", "unsupported"].includes(capabilities.secondaryImageMode));
}

const secondaryImageThemes = templates
  .filter((template) => getThemeHeroCapabilities(template.id).hasNativeSecondaryImage)
  .map((template) => template.id)
  .sort();

assert.deepStrictEqual(secondaryImageThemes, [
  "delivery@v1",
  "directory@v1",
  "ecommerce-agrovet@v1",
  "ecommerce-flowers@v1",
  "ecommerce-glasses@v1",
  "ecommerce-pets@v1",
  "ecommerce-watch@v1",
  "ghuba@v1",
  "public-speaking@v1",
  "saas@v1",
]);
assert.strictEqual(getThemeHeroCapabilities("ecommerce-shoes@v1").supportsPrimaryImage, true);
assert.strictEqual(getThemeHeroCapabilities("default-site@v1").supportsPrimaryImage, true);
assert.strictEqual(getThemeHeroCapabilities("default-site@v1").secondaryImageMode, "overlay");
assert.strictEqual(getThemeHeroCapabilities("unknown@v1").supportsSecondaryImage, false);
assert.strictEqual(getThemeHeroCapabilities("unknown@v1").supportsPrimaryImage, false);
assert.strictEqual(getThemeHeroCapabilities(undefined).supportsPrimaryImage, false);
assert.strictEqual(usesAuthenticHeroLayout("home"), true);
assert.strictEqual(usesAuthenticHeroLayout("/"), true);
assert.strictEqual(usesAuthenticHeroLayout("about"), false);

console.log("Theme hero capabilities: PASS (58 templates)");
