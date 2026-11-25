/**
 * lib/ai/mascot/settingsService.ts
 *
 * Store-Specific Mascot Configuration Management.
 * Controls enable/disable, appearance, voice, module toggles, role restrictions,
 * and approval policies per store/company tenant.
 */

import prisma from "@/server/db/prismadb";
import { MascotSettings, MascotModule } from "./types";
import { DEFAULT_MASCOT_SETTINGS } from "./constants";

export { DEFAULT_MASCOT_SETTINGS };

export class MascotSettingsService {
  /**
   * Retrieves active mascot settings for a company tenant.
   */
  public static async getSettings(companyId: string): Promise<MascotSettings> {
    if (!companyId) return DEFAULT_MASCOT_SETTINGS;

    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { themeSettings: true },
      });

      const themeSettings = (company?.themeSettings as any) || {};
      const storedMascot = themeSettings.mascotConfig;

      if (!storedMascot) {
        return DEFAULT_MASCOT_SETTINGS;
      }

      return {
        ...DEFAULT_MASCOT_SETTINGS,
        ...storedMascot,
        moduleToggles: {
          ...DEFAULT_MASCOT_SETTINGS.moduleToggles,
          ...(storedMascot.moduleToggles || {}),
        },
        roleRestrictions: {
          ...DEFAULT_MASCOT_SETTINGS.roleRestrictions,
          ...(storedMascot.roleRestrictions || {}),
        },
        approvalOverrides: {
          ...DEFAULT_MASCOT_SETTINGS.approvalOverrides,
          ...(storedMascot.approvalOverrides || {}),
        },
      };
    } catch (err) {
      console.error("[MASCOT_SETTINGS_GET_ERROR]", err);
      return DEFAULT_MASCOT_SETTINGS;
    }
  }

  /**
   * Updates mascot settings for a company tenant.
   * Only Company Admin or Super Admin can invoke.
   */
  public static async updateSettings(
    companyId: string,
    updates: Partial<MascotSettings>,
  ): Promise<MascotSettings> {
    if (!companyId) {
      throw new Error("Company ID is required to update mascot settings");
    }

    const current = await this.getSettings(companyId);

    // Dynamically derive wake phrases if mascot name is updated
    let derivedWakePhrases = updates.wakePhrases || current.wakePhrases;
    if (updates.name && (!updates.wakePhrases || updates.wakePhrases.length === 0)) {
      const cleanName = updates.name.trim().toLowerCase();
      derivedWakePhrases = [
        `hey ${cleanName}`,
        `hi ${cleanName}`,
        `okay ${cleanName}`,
        `ok ${cleanName}`,
        cleanName,
        "hey mascot",
      ];
    }

    const updated: MascotSettings = {
      ...current,
      ...updates,
      wakePhrases: derivedWakePhrases,
      moduleToggles: {
        ...current.moduleToggles,
        ...(updates.moduleToggles || {}),
      },
      roleRestrictions: {
        ...current.roleRestrictions,
        ...(updates.roleRestrictions || {}),
      },
      approvalOverrides: {
        ...current.approvalOverrides,
        ...(updates.approvalOverrides || {}),
      },
    };

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { themeSettings: true },
    });

    const currentTheme = (company?.themeSettings as any) || {};
    const newTheme = {
      ...currentTheme,
      mascotConfig: updated,
    };

    await prisma.company.update({
      where: { id: companyId },
      data: {
        themeSettings: newTheme,
      },
    });

    return updated;
  }
}
