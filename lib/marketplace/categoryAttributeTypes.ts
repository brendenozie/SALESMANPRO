/**
 * lib/marketplace/categoryAttributeTypes.ts
 *
 * Canonical type contracts for the Ghuba & SalesmanPro Category Attribute Engine.
 * Client-safe and shared across backend APIs, Web seller forms, and Flutter schema DTOs.
 */

export type AttributeDataType =
  | "text"
  | "number"
  | "decimal"
  | "boolean"
  | "select"
  | "multiselect"
  | "date"
  | "measurement"
  | "currency"
  | "range";

export type AttributeStorageTarget = "column" | "categoryAttributes";

export interface AttributeValidationRules {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}

export interface CategoryAttributeDefinition {
  key: string;
  label: string;
  type: AttributeDataType;
  description?: string;
  placeholder?: string;
  required?: boolean;
  /** True if shown immediately in Quick Add; false if shown in Full Add / expandable Advanced Specs */
  quickAdd?: boolean;
  defaultValue?: string | number | boolean | string[];
  options?: string[];
  /** Key of parent attribute this field depends on (e.g. "model" depends on "make" or "brand") */
  dependentOn?: string;
  /** Default unit label (e.g. "km", "cc", "GB", "sqft") */
  unit?: string;
  /** Allowed units when type === "measurement" */
  units?: string[];
  validation?: AttributeValidationRules;
  searchable?: boolean;
  filterable?: boolean;
  showOnListingCard?: boolean;
  showOnDetailPage?: boolean;
  sortOrder: number;
  /** Optional subcategory whitelist for conditional visibility (case-insensitive substring match) */
  subcategories?: string[];
  /** Optional subcategory blacklist */
  excludeSubcategories?: string[];
  /** Whether this attribute is stored on a first-class Prisma column or inside categoryAttributes JSON */
  storageTarget: AttributeStorageTarget;
  /** Exact Prisma column name when storageTarget === "column" (defaults to key) */
  columnName?: string;
  /** Whether the attribute is active */
  active?: boolean;
  /** Allow custom user-entered values when options are provided */
  allowCustom?: boolean;
  /** Privacy flag (e.g., VIN/chassis number masked on public listing cards) */
  isPrivate?: boolean;
}

export interface CategorySchemaDefinition {
  key: string;
  name: string;
  parentKey?: string;
  aliases: string[];
  supportsBrand?: boolean;
  supportsCondition?: boolean;
  supportsVariants?: boolean;
  supportsLocation?: boolean;
  supportsDelivery?: boolean;
  attributes: CategoryAttributeDefinition[];
}

export interface ListingCompletenessSection {
  key: "basic" | "specifications" | "pricing" | "media" | "marketplace";
  label: string;
  percent: number;
  complete: boolean;
  missingFields: string[];
}

export interface ListingCompletenessResult {
  overallPercent: number;
  readyToPublish: boolean;
  sections: ListingCompletenessSection[];
  missingRequired: string[];
}
