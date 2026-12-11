const NATIVE_SECONDARY_IMAGE_TEMPLATES = new Set([
  "directory@v1",
  "ecommerce-agrovet@v1",
  "ecommerce-flowers@v1",
  "ecommerce-glasses@v1",
  "ecommerce-pets@v1",
  "ecommerce-watch@v1",
  "delivery@v1",
  "ghuba@v1",
  "public-speaking@v1",
  "saas@v1",
]);

export function getSecondaryImageRenderMode(
  templateId?: string | null
): "native" | "overlay" | "unsupported" {
  const canonicalId = templateId?.trim().toLowerCase() || "";
  if (!canonicalId) return "unsupported";
  if (canonicalId === "default-site@v1") return "overlay";
  return NATIVE_SECONDARY_IMAGE_TEMPLATES.has(canonicalId) ? "native" : "overlay";
}
