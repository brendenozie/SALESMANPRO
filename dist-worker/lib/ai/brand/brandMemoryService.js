"use strict";
/**
 * lib/ai/brand/brandMemoryService.ts
 *
 * Authorized Brand Memory Repository for SalesmanPro & Ghuba Merchants.
 * Maintains persistent brand guidelines (identity, colors, tone, logo, typography, key value props)
 * to guarantee aesthetic and thematic consistency across all AI generation pipelines.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.brandMemoryService = exports.BrandMemoryService = void 0;
const prismadb_1 = __importDefault(require("@/server/db/prismadb"));
class BrandMemoryService {
    /**
     * Retrieves or derives the authorized brand profile for a tenant company.
     */
    async getBrandProfile(companyId) {
        if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
            return this.getDefaultBrandProfile("SalesmanPro Merchant");
        }
        try {
            const company = await prismadb_1.default.company.findUnique({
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
            const themeSettings = company.themeSettings || {};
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
        }
        catch (err) {
            console.warn("[BRAND_MEMORY_RETRIEVAL_WARN]", err);
            return this.getDefaultBrandProfile("SalesmanPro Merchant");
        }
    }
    /**
     * Updates or enriches brand memory for a company tenant.
     */
    async updateBrandProfile(companyId, updates) {
        const existing = await this.getBrandProfile(companyId);
        const updatedProfile = {
            ...existing,
            ...updates,
            companyId,
        };
        if (companyId && /^[0-9a-fA-F]{24}$/.test(companyId)) {
            try {
                const current = await prismadb_1.default.company.findUnique({
                    where: { id: companyId },
                    select: { themeSettings: true },
                });
                const currentTheme = current?.themeSettings || {};
                await prismadb_1.default.company.update({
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
            }
            catch (err) {
                console.warn("[BRAND_MEMORY_UPDATE_WARN]", err);
            }
        }
        return updatedProfile;
    }
    /**
     * Retrieves relevant brand guidelines using semantic Vector RAG.
     * Scales store brand memory for large multi-brand catalogs.
     */
    async getRelevantBrandContext(companyId, query) {
        try {
            const { vectorStoreService } = await Promise.resolve().then(() => __importStar(require("../rag/vectorStoreService")));
            const results = await vectorStoreService.searchBrandGuidelines(companyId, query, 3);
            if (results.length > 0) {
                return results.map((r) => `- [${r.title}]: ${r.content}`).join("\n");
            }
        }
        catch {
            // Fallback to base brand profile
        }
        const brand = await this.getBrandProfile(companyId);
        return `Brand: ${brand.brandName}\nTone: ${brand.toneOfVoice}\nUSPs: ${brand.uniqueSellingPoints.join(", ")}\nApproved: ${brand.approvedKeywords.join(", ")}`;
    }
    getDefaultBrandProfile(name) {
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
exports.BrandMemoryService = BrandMemoryService;
exports.brandMemoryService = new BrandMemoryService();
