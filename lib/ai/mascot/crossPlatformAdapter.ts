/**
 * lib/ai/mascot/crossPlatformAdapter.ts
 *
 * Cross-Platform Runtime Adapter for SalesmanPro AI Mascot.
 * 
 * Supports:
 * 1. Web Dashboard (Next.js client with Web Speech API & SpeechSynthesis)
 * 2. Merchant Storefronts (Customer Shopping Assistant with restricted read-only catalog)
 * 3. Ghuba Marketplace (Buyer and Seller assistance)
 * 4. Android Application (Capacitor/WebView with AndroidBridge detection & fallback)
 * 5. Desktop Application (Windows WebView2 / Electron with global hotkey support)
 * 6. WhatsApp Cloud API (Voice note transcoding via GeminiLiveService)
 */

export type PlatformRuntime =
  | "WEB_DASHBOARD"
  | "STOREFRONT"
  | "GHUBA_MARKETPLACE"
  | "ANDROID_APP"
  | "DESKTOP_APP"
  | "WHATSAPP";

export interface PlatformCapabilities {
  runtime: PlatformRuntime;
  hasMicrophoneAccess: boolean;
  hasLocalWakeWord: boolean;
  hasNativeTTS: boolean;
  hasBackgroundListening: boolean;
  supportsShortcuts: boolean;
  restrictedShoppingMode: boolean;
}

export class MascotCrossPlatformAdapter {
  /**
   * Detects active client runtime environment.
   */
  public static detectRuntime(): PlatformRuntime {
    if (typeof window === "undefined") {
      return "WEB_DASHBOARD";
    }

    const nav = window.navigator as any;
    const userAgent = nav.userAgent || "";

    // Check Android Capacitor or Native Android WebView
    if (
      (window as any).AndroidBridge ||
      (window as any).Capacitor?.getPlatform() === "android" ||
      userAgent.includes("SalesmanProAndroid")
    ) {
      return "ANDROID_APP";
    }

    // Check Desktop Electron or Windows WebView2
    if (
      (window as any).electronAPI ||
      (window as any).chrome?.webview ||
      userAgent.includes("SalesmanProDesktop")
    ) {
      return "DESKTOP_APP";
    }

    // Check Public Storefront vs Internal Dashboard
    if (window.location.pathname.startsWith("/store/") || window.location.pathname.startsWith("/shop/")) {
      return "STOREFRONT";
    }

    if (window.location.pathname.startsWith("/ghuba")) {
      return "GHUBA_MARKETPLACE";
    }

    return "WEB_DASHBOARD";
  }

  /**
   * Returns hardware and voice capabilities available on this platform.
   */
  public static getPlatformCapabilities(): PlatformCapabilities {
    const runtime = this.detectRuntime();

    switch (runtime) {
      case "ANDROID_APP":
        return {
          runtime,
          hasMicrophoneAccess: true,
          hasLocalWakeWord: true,
          hasNativeTTS: true,
          hasBackgroundListening: false, // OS restricts continuous mic in background
          supportsShortcuts: false,
          restrictedShoppingMode: false,
        };

      case "DESKTOP_APP":
        return {
          runtime,
          hasMicrophoneAccess: true,
          hasLocalWakeWord: true,
          hasNativeTTS: true,
          hasBackgroundListening: true, // Desktop apps can register global shortcuts
          supportsShortcuts: true,
          restrictedShoppingMode: false,
        };

      case "STOREFRONT":
        return {
          runtime,
          hasMicrophoneAccess: typeof window !== "undefined" && Boolean((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition),
          hasLocalWakeWord: true,
          hasNativeTTS: typeof window !== "undefined" && "speechSynthesis" in window,
          hasBackgroundListening: false,
          supportsShortcuts: false,
          restrictedShoppingMode: true, // Only Level 1 catalog search permitted
        };

      case "GHUBA_MARKETPLACE":
        return {
          runtime,
          hasMicrophoneAccess: typeof window !== "undefined" && Boolean((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition),
          hasLocalWakeWord: true,
          hasNativeTTS: typeof window !== "undefined" && "speechSynthesis" in window,
          hasBackgroundListening: false,
          supportsShortcuts: false,
          restrictedShoppingMode: false,
        };

      case "WEB_DASHBOARD":
      default:
        return {
          runtime: "WEB_DASHBOARD",
          hasMicrophoneAccess: typeof window !== "undefined" && Boolean((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition),
          hasLocalWakeWord: true,
          hasNativeTTS: typeof window !== "undefined" && "speechSynthesis" in window,
          hasBackgroundListening: false, // Browsers sleep background tabs
          supportsShortcuts: true,
          restrictedShoppingMode: false,
        };
    }
  }
}

