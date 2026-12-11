import assert from "assert";
import {
  getHeroImageRoleDescriptors,
  normalizeHeroVisualConfig,
} from "@/lib/website-builder/hero-visual-config";

const legacy = normalizeHeroVisualConfig(undefined, {
  showProductImage: false,
  showSecondaryImage: true,
  imagePosition: "top right",
  productImagePosition: "left",
  secondaryImagePosition: "bottom",
  productImageFit: "contain",
  secondaryImageFit: "cover",
});

assert.strictEqual(legacy.background?.visible, true);
assert.strictEqual(legacy.background?.position, "top right");
assert.strictEqual(legacy.product?.visible, false);
assert.strictEqual(legacy.product?.position, "left");
assert.strictEqual(legacy.product?.fit, "contain");
assert.strictEqual(legacy.supporting?.visible, true);
assert.strictEqual(legacy.supporting?.placement, "bottom-right");

const custom = normalizeHeroVisualConfig({
  background: { visible: false, renderAsLayer: true, opacity: 1.4 },
  product: { visible: true, size: "large" },
  supporting: { visible: false, placement: "top-left", size: "medium" },
});

assert.strictEqual(custom.background?.visible, false);
assert.strictEqual(custom.background?.renderAsLayer, true);
assert.strictEqual(custom.background?.opacity, 1);
assert.strictEqual(custom.product?.size, "large");
assert.strictEqual(custom.supporting?.visible, false);
assert.strictEqual(custom.supporting?.placement, "top-left");

const roleDescriptors = getHeroImageRoleDescriptors([
  {
    imageUrl: "https://cdn.example.com/background.jpg",
    productImageUrl: "https://cdn.example.com/product.jpg",
    secondaryImageUrl: "https://cdn.example.com/supporting.jpg",
    heroVisualConfig: {
      background: {
        visible: false,
        fit: "contain",
        position: "top left",
        renderAsLayer: true,
      },
      product: { visible: true, fit: "contain", position: "right", size: "large" },
      supporting: { visible: false, placement: "top-left" },
    },
  },
]);

assert.deepStrictEqual(
  roleDescriptors.map(({ role, src }) => ({ role, src })),
  [
    { role: "product", src: "https://cdn.example.com/product.jpg" },
    { role: "supporting", src: "https://cdn.example.com/supporting.jpg" },
    { role: "background", src: "https://cdn.example.com/background.jpg" },
  ]
);
assert.strictEqual(roleDescriptors[0].size, "large");
assert.strictEqual(roleDescriptors[1].visible, false);
assert.strictEqual(roleDescriptors[1].placement, "top-left");
assert.strictEqual(roleDescriptors[2].fit, "contain");
assert.strictEqual(roleDescriptors[2].renderAsLayer, true);

const defaultSupportingRole = getHeroImageRoleDescriptors([
  { secondaryImageUrl: "https://cdn.example.com/supporting-default.jpg" },
]);
assert.deepStrictEqual(defaultSupportingRole, [
  {
    role: "supporting",
    src: "https://cdn.example.com/supporting-default.jpg",
  },
]);

console.log("Hero visual config normalization: PASS");
