"use client";

import React from "react";
import type { HeroImageRoleSettings } from "@/types/website-builder";
import { HERO_VISUAL_ROLE_POSITIONS } from "@/lib/website-builder/hero-visual-config";

interface HeroImageRoleControlsProps {
  label: string;
  settings: HeroImageRoleSettings;
  showSize?: boolean;
  showPlacement?: boolean;
  showBackgroundLayer?: boolean;
  showOpacity?: boolean;
  onChange: (field: string, value: string | boolean | number) => void;
}

export default function HeroImageRoleControls({
  label,
  settings,
  showSize = true,
  showPlacement = false,
  showBackgroundLayer = false,
  showOpacity = true,
  onChange,
}: HeroImageRoleControlsProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="col-span-2 flex items-center gap-2 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
        <input
          type="checkbox"
          checked={settings.visible !== false}
          onChange={(event) => onChange("visible", event.target.checked)}
        />
        Show {label.toLowerCase()} image
      </label>
      {showBackgroundLayer && (
        <label className="col-span-2 flex items-center gap-2 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={settings.renderAsLayer === true}
            onChange={(event) => onChange("renderAsLayer", event.target.checked)}
          />
          Render as a separate background layer behind the theme hero
        </label>
      )}
      <label className="space-y-1">
        <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">
          Fit / crop
        </span>
        <select
          value={settings.fit || "cover"}
          onChange={(event) => onChange("fit", event.target.value)}
          className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-2 text-[10px]"
        >
          <option value="cover">Fill / crop</option>
          <option value="contain">Fit / contain</option>
        </select>
      </label>
      <label className="space-y-1">
        <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">
          Position
        </span>
        <select
          value={settings.position || "center"}
          onChange={(event) => onChange("position", event.target.value)}
          className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-2 text-[10px]"
        >
          {HERO_VISUAL_ROLE_POSITIONS.map((position) => (
            <option key={position} value={position}>{position}</option>
          ))}
        </select>
      </label>
      {showSize && (
        <label className="space-y-1">
          <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">
            Size
          </span>
          <select
            value={settings.size || "medium"}
            onChange={(event) => onChange("size", event.target.value)}
            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-2 text-[10px]"
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>
      )}
      {showPlacement && (
        <label className="space-y-1">
          <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">
            Layer placement
          </span>
          <select
            value={settings.placement || "bottom-right"}
            onChange={(event) => onChange("placement", event.target.value)}
            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-2 text-[10px]"
          >
            {[
              ["top-left", "Top left"],
              ["top-center", "Top center"],
              ["top-right", "Top right"],
              ["center-left", "Center left"],
              ["center", "Center"],
              ["center-right", "Center right"],
              ["bottom-left", "Bottom left"],
              ["bottom-center", "Bottom center"],
              ["bottom-right", "Bottom right"],
            ].map(([value, name]) => (
              <option key={value} value={value}>{name}</option>
            ))}
          </select>
        </label>
      )}
      {showOpacity && (
        <label className="space-y-1">
          <span className="block text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">
            Opacity
          </span>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round((settings.opacity ?? 1) * 100)}
            onChange={(event) => onChange("opacity", Number(event.target.value) / 100)}
            className="w-full"
            aria-label={`${label} image opacity`}
          />
        </label>
      )}
    </div>
  );
}
