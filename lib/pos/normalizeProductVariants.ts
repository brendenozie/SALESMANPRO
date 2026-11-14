export interface NormalizedVariantOption {
  category: string;
  name: string;
  extraPrice: number;
}

/**
 * Normalizes `product.option` from any supported storage shape (flat
 * `VariantOptionItem[]`, grouped `{ name, values }[]`, plain `string[]`, or
 * JSON-encoded string) into a category-keyed map of selectable options.
 */
export function groupProductVariants(
  rawOption: unknown
): Record<string, NormalizedVariantOption[]> {
  let parsed: unknown = rawOption;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return {};
    }
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return {};
  }

  const grouped: Record<string, NormalizedVariantOption[]> = {};

  const pushOption = (categoryRaw: unknown, nameRaw: unknown, extraPriceRaw: unknown) => {
    const name = typeof nameRaw === "string" ? nameRaw.trim() : String(nameRaw ?? "").trim();
    if (!name) return;
    const category =
      typeof categoryRaw === "string" && categoryRaw.trim().length > 0
        ? categoryRaw.trim()
        : "Options";
    const extraPrice = Number(extraPriceRaw) || 0;

    if (!grouped[category]) {
      grouped[category] = [];
    }
    // Avoid duplicate option names within the same category
    if (!grouped[category].some((existing) => existing.name === name)) {
      grouped[category].push({ category, name, extraPrice });
    }
  };

  for (const entry of parsed) {
    if (typeof entry === "string") {
      pushOption("Options", entry, 0);
      continue;
    }

    if (!entry || typeof entry !== "object") {
      continue;
    }

    const record = entry as Record<string, unknown>;

    // Grouped modifier shape: { name: "Size", values: ["S", { name: "L", extraPrice: 100 }] }
    if (Array.isArray(record.values)) {
      const groupName = record.name ?? record.category ?? "Options";
      for (const val of record.values) {
        if (typeof val === "string") {
          pushOption(groupName, val, 0);
        } else if (val && typeof val === "object") {
          const valRec = val as Record<string, unknown>;
          pushOption(groupName, valRec.name ?? valRec.label ?? valRec.value, valRec.extraPrice ?? valRec.price ?? 0);
        }
      }
      continue;
    }

    // Flat VariantOptionItem shape: { category: "color", name: "Red", extraPrice: 200 }
    if (record.name !== undefined || record.label !== undefined || record.value !== undefined) {
      pushOption(
        record.category ?? record.group ?? "Options",
        record.name ?? record.label ?? record.value,
        record.extraPrice ?? record.price ?? 0
      );
    }
  }

  return grouped;
}

