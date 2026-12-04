export type MediaBusinessMode =
  | "HYBRID_STUDIO"
  | "PUBLISHER"
  | "OTT_STREAMING"
  | "MUSIC_AUDIO"
  | "EVENTS_CINEMA";

export type MediaModuleKey =
  | "videos"
  | "articles"
  | "galleries"
  | "podcasts"
  | "events"
  | "sponsors"
  | "subscriptions"
  | "aiStudio";

export type MediaEnabledModules = Record<MediaModuleKey, boolean>;

export interface MediaProfileConfig {
  mode: MediaBusinessMode;
  enabledModules: MediaEnabledModules;
}

export const MEDIA_MODE_PRESETS: Record<
  MediaBusinessMode,
  {
    label: string;
    description: string;
    modules: MediaEnabledModules;
  }
> = {
  HYBRID_STUDIO: {
    label: "Full Media & Entertainment Studio",
    description:
      "All capabilities active: video streaming, editorial publishing, galleries, audio/podcasts, events, and sponsorships.",
    modules: {
      videos: true,
      articles: true,
      galleries: true,
      podcasts: true,
      events: true,
      sponsors: true,
      subscriptions: true,
      aiStudio: true,
    },
  },
  PUBLISHER: {
    label: "Digital Publisher & Newsroom",
    description:
      "Focused on articles, magazines, editorial workflows, paywalled journalism, and sponsored placements.",
    modules: {
      videos: false,
      articles: true,
      galleries: true,
      podcasts: true,
      events: false,
      sponsors: true,
      subscriptions: true,
      aiStudio: true,
    },
  },
  OTT_STREAMING: {
    label: "Video Streaming & OTT",
    description:
      "Focused on video-on-demand, series, adaptive HLS streaming, premieres, and pay-per-view or subscription access.",
    modules: {
      videos: true,
      articles: false,
      galleries: false,
      podcasts: false,
      events: false,
      sponsors: true,
      subscriptions: true,
      aiStudio: true,
    },
  },
  MUSIC_AUDIO: {
    label: "Music, Radio & Podcasts",
    description:
      "Focused on audio catalogs, podcast episodes, artist showcases, and listener memberships.",
    modules: {
      videos: false,
      articles: true,
      galleries: true,
      podcasts: true,
      events: true,
      sponsors: true,
      subscriptions: true,
      aiStudio: false,
    },
  },
  EVENTS_CINEMA: {
    label: "Events, Concerts & Cinema",
    description:
      "Focused on live events, screenings, ticket inventory, QR verification, and promotional trailers.",
    modules: {
      videos: true,
      articles: false,
      galleries: true,
      podcasts: false,
      events: true,
      sponsors: true,
      subscriptions: false,
      aiStudio: false,
    },
  },
};

export function resolveMediaProfile(themeSettings: any): MediaProfileConfig {
  const raw =
    themeSettings && typeof themeSettings === "object"
      ? themeSettings.mediaProfile
      : null;

  const mode: MediaBusinessMode =
    raw?.mode && raw.mode in MEDIA_MODE_PRESETS
      ? raw.mode
      : "HYBRID_STUDIO";

  const preset = MEDIA_MODE_PRESETS[mode].modules;
  const customModules =
    raw?.enabledModules && typeof raw.enabledModules === "object"
      ? raw.enabledModules
      : {};

  return {
    mode,
    enabledModules: {
      ...preset,
      ...customModules,
    },
  };
}

const MEDIA_MENU_MODULE_MAP: Array<{ match: string; module: MediaModuleKey }> = [
  { match: "/media-gallery", module: "galleries" },
  { match: "/media-videos", module: "videos" },
  { match: "/podcast", module: "podcasts" },
  { match: "/blogs", module: "articles" },
  { match: "/media-sponsors", module: "sponsors" },
  { match: "/media-subscriptions", module: "subscriptions" },
  { match: "/ai-", module: "aiStudio" },
];

export function filterMediaMenuItems<
  T extends { label?: string; href?: string; subItems?: Array<{ href?: string }> }
>(items: T[], profile: MediaProfileConfig): T[] {
  return items.filter((item) => {
    const href = item.href || "";
    const subHrefs = (item.subItems || []).map((s) => s.href || "").join(" ");
    const combined = `${href} ${subHrefs}`;

    for (const rule of MEDIA_MENU_MODULE_MAP) {
      if (combined.includes(rule.match) && !profile.enabledModules[rule.module]) {
        return false;
      }
    }
    return true;
  });
}
