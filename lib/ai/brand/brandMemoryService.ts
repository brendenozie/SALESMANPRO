/**
 * lib/ai/brand/brandMemoryService.ts
 *
 * Authorized Brand Memory Repository for SalesmanPro & Ghuba Merchants.
 * Maintains persistent brand guidelines (identity, colors, tone, logo, typography, key value props)
 * to guarantee aesthetic and thematic consistency across all AI generation pipelines.
 */

import prisma from "@/server/db/prismadb";

export interface BrandProfile {
  companyId: string;
  brandName: string;
  tagline?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  toneOfVoice: "luxurious" | "professional" | "energetic" | "friendly" | "authoritative" | "playful";
  targetAudience: string;
  uniqueSellingPoints: string[];
  logoUrl?: string;
  fontFamily?: string;
  industry: string;
  approvedKeywords: string[];
  restrictedClaims: string[];
  whatsappContact?: string;
}

export class BrandMemoryService {
  /**
   * Retrieves or derives the authorized brand profile for a tenant company.
   */
  public async getBrandProfile(companyId: string): Promise<BrandProfile> {
    if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
      return this.getDefaultBrandProfile("SalesmanPro Merchant");
    }

    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: {
          id: true,
          name: true,
          tagline: true,
          description: true,
          logoUrl: true,
          themeSettings: true,
          category: true,
          contactPhone: true,
        },
      });

      if (!company) {
        return this.getDefaultBrandProfile("My Store");
      }

      // Check if custom brand memory is stored in themeSettings
      const themeSettings = (company.themeSettings as any) || {};
      const storedBrand = themeSettings.brandMemory || {};

      return {
        companyId: company.id,
        brandName: company.name,
        tagline: company.tagline || storedBrand.tagline || "Quality & Reliability Assured",
        primaryColor: themeSettings.primaryColor || storedBrand.primaryColor || "#3B82F6",
        secondaryColor: themeSettings.secondaryColor || storedBrand.secondaryColor || "#1E40AF",
        accentColor: storedBrand.accentColor || "#F59E0B",
        toneOfVoice: storedBrand.toneOfVoice || "professional",
        targetAudience: storedBrand.targetAudience || "Quality-conscious shoppers seeking dependable value",
        uniqueSellingPoints: storedBrand.uniqueSellingPoints || [
          "Fast countrywide dispatch",
          "Verified quality guarantee",
          "Dedicated customer service",
        ],
        logoUrl: company.logoUrl || storedBrand.logoUrl,
        fontFamily: themeSettings.fontFamily || storedBrand.fontFamily || "Inter, sans-serif",
        industry: company.category || storedBrand.industry || "Retail Commerce",
        approvedKeywords: storedBrand.approvedKeywords || ["Authentic", "Premium", "Direct Delivery"],
        restrictedClaims: storedBrand.restrictedClaims || ["Lifetime guarantee unless verified", "Lowest price globally"],
        whatsappContact: company.contactPhone || undefined,
      };
    } catch (err) {
      console.warn("[BRAND_MEMORY_RETRIEVAL_WARN]", err);
      return this.getDefaultBrandProfile("SalesmanPro Merchant");
    }
  }

  /**
   * Updates or enriches brand memory for a company tenant.
   */
  public async updateBrandProfile(companyId: string, updates: Partial<BrandProfile>): Promise<BrandProfile> {
    const existing = await this.getBrandProfile(companyId);
    const updatedProfile: BrandProfile = {
      ...existing,
      ...updates,
      companyId,
    };

    if (companyId && /^[0-9a-fA-F]{24}$/.test(companyId)) {
      try {
        const current = await prisma.company.findUnique({
          where: { id: companyId },
          select: { themeSettings: true },
        });
        const currentTheme = (current?.themeSettings as any) || {};

        await prisma.company.update({
          where: { id: companyId },
          data: {
            tagline: updates.tagline ?? undefined,
            themeSettings: {
              ...currentTheme,
              primaryColor: updates.primaryColor || currentTheme.primaryColor,
              secondaryColor: updates.secondaryColor || currentTheme.secondaryColor,
              brandMemory: updatedProfile,
            },
          },
        });
      } catch (err) {
        console.warn("[BRAND_MEMORY_UPDATE_WARN]", err);
      }
    }

    return updatedProfile;
  }

  /**
   * Retrieves relevant brand guidelines using semantic Vector RAG.
   * Scales store brand memory for large multi-brand catalogs.
   */
  public async getRelevantBrandContext(companyId: string, query: string): Promise<string> {
    try {
      const { vectorStoreService } = await import("../rag/vectorStoreService");
      const results = await vectorStoreService.searchBrandGuidelines(companyId, query, 3);
      if (results.length > 0) {
        return results.map((r) => `- [${r.title}]: ${r.content}`).join("\n");
      }
    } catch {
      // Fallback to base brand profile
    }

    const brand = await this.getBrandProfile(companyId);
    return `Brand: ${brand.brandName}\nTone: ${brand.toneOfVoice}\nUSPs: ${brand.uniqueSellingPoints.join(", ")}\nApproved: ${brand.approvedKeywords.join(", ")}`;
  }

  private getDefaultBrandProfile(name: string): BrandProfile {
    return {
      companyId: "default",
      brandName: name,
      tagline: "Quality & Value Delivered Fast",
      primaryColor: "#2563EB",
      secondaryColor: "#1D4ED8",
      accentColor: "#F59E0B",
      toneOfVoice: "professional",
      targetAudience: "Value-seeking retail and commerce customers",
      uniqueSellingPoints: ["Reliable Service", "Fast Shipping", "Verified Authenticity"],
      industry: "Retail Commerce",
      approvedKeywords: ["Reliable", "Quality", "Swift Delivery"],
      restrictedClaims: ["Unsubstantiated clinical claims", "Fake discounts"],
    };
  }
}

export const brandMemoryService = new BrandMemoryService();
