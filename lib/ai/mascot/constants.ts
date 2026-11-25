/**
 * lib/ai/mascot/constants.ts
 *
 * Client-safe default configuration for the SalesmanPro AI Mascot.
 * Kept separate from settingsService.ts so Client Components can import
 * DEFAULT_MASCOT_SETTINGS without pulling in server-only database modules.
 */

import type { MascotSettings } from "./types";

export const DEFAULT_MASCOT_SETTINGS: MascotSettings = {
  enabled: true,
  name: "Selly",
  character: "alex",
  size: "normal",
  defaultPosition: "bottom-right",
  animationLevel: "dynamic",
  voiceEnabled: true,
  voiceMode: "NORMAL", // Phase 14: NORMAL (Push-to-Talk) default; HEY_SELLY (Local Standby) & CONTINUOUS opt-in
  wakeWordEnabled: false, // Phase 14: Opt-in only (battery & privacy friendly default)
  wakeWordSensitivity: 0.6, // 0.1 (strict) - 1.0 (high sensitivity)
  wakePhrases: [
    "hey selly",
    "hi selly",
    "okay selly",
    "selly",
    "hey mascot",
    "hey sally",
    "hi sally",
    "okay sally",
    "sally",
    "hey celly",
    "celly",
    "hey sellie",
    "sellie",
  ],
  language: "en-US",
  continuousListening: false, // Phase 14: Off by default — mic starts OFF/IDLE
  backgroundListeningEnabled: false, // Phase 14: Never forced; gated by OS capability
  autoListenFollowUp: true,
  followUpTimeoutSec: 20, // 15-30s post-response follow-up window
  activeInactivityTimeoutSec: 45, // Phase 14: 45s default active inactivity timeout (30/45/60/120s)
  autoSleepSec: 60, // 60s overall auto-sleep timeout
  maxVoiceSessionSec: 300, // 5 min max single active voice session
  wakeWordForegroundOnly: true,
  interruptionEnabled: true,
  voiceType: "friendly",
  voiceSpeed: 1.0,
  autoSpeak: true,
  moduleToggles: {
    products: true,
    inventory: true,
    orders: true,
    pricing: true,
    finance: true,
    marketing: true,
    messaging: true,
    marketplace: true,
    staff: true,
    education: true,
    lms: true,
    property: true,
    restaurant: true,
    service: true,
    website: true,
    integrations: true,
    creative: true,
    commerce: true,
    customers: true,
    bookings: true,
    workforce: true,
    reporting: true,
    logistics: true,
    events: true,
    nonprofit: true,
    onboarding: true,
    navigation: true,
    system: true,
  },
  roleRestrictions: {},
  approvalOverrides: {
    "pricing:bulk_price_adjustment": true,
    "pricing:update_single_price": true,
    "messaging:send_whatsapp_message": true,
    "messaging:send_email_broadcast": true,
    "marketing:launch_ad_campaign": true,
    "marketplace:publish_listings": true,
    "education:send_parent_report": true,
    "finance:record_expense": true,
    "products:delete_product": true,
  },
};
