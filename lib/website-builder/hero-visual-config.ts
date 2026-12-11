import type { HeroVisualConfig } from "@/types/website-builder";

type SettingsRecord = Record<string, unknown>;
type HeroImagePlacement = NonNullable<
  NonNullable<HeroVisualConfig["supporting"]>["placement"]
>;
type ImageFit = NonNullable<NonNullable<HeroVisualConfig["product"]>["fit"]>;
type ImageSize = NonNullable<NonNullable<HeroVisualConfig["product"]>["size"]>;

export interface NormalizedHeroVisualConfig {
  background: {
    visible: boolean;
    fit: ImageFit;
    position: string;
    renderAsLayer: boolean;
    opacity: number | undefined;
  };
  product: {
    visible: boolean;
    fit: ImageFit;
    position: string;
    size: ImageSize;
    opacity: number | undefined;
  };
  supporting: {
    visible: boolean;
    fit: ImageFit;
    position: string;
    size: ImageSize;
    placement: HeroImagePlacement;
    opacity: number | undefined;
  };
}

export interface HeroImageRoleDescriptor {
  role: "background" | "product" | "supporting";
  src: string;
  visible?: boolean;
  fit?: "cover" | "contain";
  position?: string;
  size?: "small" | "medium" | "large";
  placement?: HeroImagePlacement;
  renderAsLayer?: boolean;
  opacity?: number;
}

const HERO_IMAGE_PLACEMENTS: readonly HeroImagePlacement[] = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

const isSettingsRecord = (value: unknown): value is SettingsRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function normalizeHeroVisualConfig(
  value: unknown,
  legacy?: {
    showProductImage?: boolean;
    showSecondaryImage?: boolean;
    imagePosition?: string;
    productImagePosition?: string;
    secondaryImagePosition?: string;
    productImageFit?: "cover" | "contain";
    secondaryImageFit?: "cover" | "contain";
  }
): NormalizedHeroVisualConfig {
  const config = isSettingsRecord(value) ? value : {};
  const background = isSettingsRecord(config.background) ? config.background : {};
  const product = isSettingsRecord(config.product) ? config.product : {};
  const supporting = isSettingsRecord(config.supporting) ? config.supporting : {};
  const position = (candidate: unknown, fallback?: string) =>
    typeof candidate === "string" ? candidate : fallback || "center";
  const fit = (candidate: unknown, fallback?: "cover" | "contain") =>
    candidate === "contain" || candidate === "cover" ? candidate : fallback || "cover";
  const size = (candidate: unknown, fallback: "small" | "medium" | "large") =>
    candidate === "small" || candidate === "medium" || candidate === "large"
      ? candidate
      : fallback;
  const opacity = (candidate: unknown) =>
    typeof candidate === "number" && Number.isFinite(candidate)
      ? Math.min(1, Math.max(0, candidate))
      : undefined;
  const placement = (candidate: unknown): HeroImagePlacement =>
    typeof candidate === "string" &&
    (HERO_IMAGE_PLACEMENTS as readonly string[]).includes(candidate)
      ? candidate as HeroImagePlacement
      : "bottom-right";

  return {
    background: {
      visible: typeof background.visible === "boolean" ? background.visible : true,
      fit: fit(background.fit),
      position: position(background.position, legacy?.imagePosition),
      renderAsLayer: background.renderAsLayer === true,
      opacity: opacity(background.opacity),
    },
    product: {
      visible:
        typeof product.visible === "boolean"
          ? product.visible
          : legacy?.showProductImage !== false,
      fit: fit(product.fit, legacy?.productImageFit),
      position: position(product.position, legacy?.productImagePosition),
      size: size(product.size, "medium"),
      opacity: opacity(product.opacity),
    },
    supporting: {
      visible:
        typeof supporting.visible === "boolean"
          ? supporting.visible
          : legacy?.showSecondaryImage !== false,
      fit: fit(supporting.fit, legacy?.secondaryImageFit),
      position: position(supporting.position, legacy?.secondaryImagePosition),
      size: size(supporting.size, "small"),
      placement: placement(supporting.placement),
      opacity: opacity(supporting.opacity),
    },
  };
}

export function getHeroImageRoleDescriptors(
  slides: readonly unknown[]
): HeroImageRoleDescriptor[] {
  const descriptors: HeroImageRoleDescriptor[] = [];

  for (const value of slides) {
    if (!isSettingsRecord(value)) continue;
    const slide = value;
    const config = isSettingsRecord(slide.heroVisualConfig)
      ? slide.heroVisualConfig
      : {};
    const roleSettings = {
      background: isSettingsRecord(config.background) ? config.background : {},
      product: isSettingsRecord(config.product) ? config.product : {},
      supporting: isSettingsRecord(config.supporting) ? config.supporting : {},
    };
    const addRole = (
      role: HeroImageRoleDescriptor["role"],
      srcValue: unknown
    ) => {
      if (typeof srcValue !== "string" || !srcValue) return;
      const settings = roleSettings[role];
      const legacySettings = role === "background"
        ? { fit: undefined, position: slide.imagePosition, visible: undefined }
        : role === "product"
          ? {
            fit: slide.productImageFit,
            position: slide.productImagePosition,
            visible: slide.showProductImage,
          }
          : {
            fit: slide.secondaryImageFit,
            position: slide.secondaryImagePosition,
            visible: slide.showSecondaryImage,
          };
      const descriptor: HeroImageRoleDescriptor = { role, src: srcValue };
      const visible = settings.visible ?? legacySettings.visible;
      const fit = settings.fit ?? legacySettings.fit;
      const position = settings.position ?? legacySettings.position;
      if (typeof visible === "boolean") descriptor.visible = visible;
      if (fit === "cover" || fit === "contain") descriptor.fit = fit;
      if (typeof position === "string") descriptor.position = position;
      if (settings.size === "small" || settings.size === "medium" || settings.size === "large") {
        descriptor.size = settings.size;
      }
      if (
        role === "supporting" &&
        typeof settings.placement === "string" &&
        (HERO_IMAGE_PLACEMENTS as readonly string[]).includes(settings.placement)
      ) {
        descriptor.placement = settings.placement as HeroImagePlacement;
      }
      if (role === "background" && typeof settings.renderAsLayer === "boolean") {
        descriptor.renderAsLayer = settings.renderAsLayer;
      }
      if (typeof settings.opacity === "number" && Number.isFinite(settings.opacity)) {
        descriptor.opacity = Math.min(1, Math.max(0, settings.opacity));
      }
      if (
        role === "supporting" ||
        descriptor.visible !== undefined ||
        descriptor.fit !== undefined ||
        descriptor.position !== undefined ||
        descriptor.size !== undefined ||
        descriptor.placement !== undefined ||
        descriptor.renderAsLayer !== undefined ||
        descriptor.opacity !== undefined
      ) {
        descriptors.push(descriptor);
      }
    };

    const destination = isSettingsRecord(slide.destination)
      ? slide.destination
      : {};
    addRole("product", slide.productImageUrl || destination.entityImage);
    addRole("supporting", slide.secondaryImageUrl || slide.supportingImageUrl);
    addRole("background", slide.backgroundImageUrl || slide.imageUrl);
  }

  return descriptors;
}

export const HERO_VISUAL_ROLE_POSITIONS = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top left",
  "top right",
  "bottom left",
  "bottom right",
] as const;
