/**
 * lib/marketplace/listingAccess.ts
 *
 * Products, services and properties share one listing table. A staff member may change
 * the kind their permission covers.
 */
import type { PermissionId } from "@/lib/rbac/permissions";

export const LISTING_EDITORS: PermissionId[] = ["products.edit", "products.publish", "services.manage", "property.manage"];

export function mayManageListing(
  permissions: string[] | undefined,
  listing: { itemType?: string | null; propertyTypeId?: string | null },
  action: "edit" | "delete" = "edit",
): boolean {
  const needed: PermissionId[] = listing.propertyTypeId
    ? ["property.manage"]
    : listing.itemType === "SERVICE"
      ? ["services.manage"]
      : action === "delete"
        ? ["products.delete"]
        : ["products.edit", "products.publish"];
  return needed.some((id) => permissions?.includes(id));
}
