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

export type WakeWordEngineType =
  | "NONE"
  | "LOCAL_VAD_HYBRID"
  | "NATIVE_BRIDGE";

export interface PlatformCapabilities {
  runtime: PlatformRuntime;
  hasMicrophoneAccess: boolean;
  hasLocalWakeWord: boolean;
  hasNativeTTS: boolean;
  hasBackgroundListening: boolean;
  supportsShortcuts: boolean;
  restrictedShoppingMode: boolean;
  /** Phase 14 honest platform voice capability matrix */
  wakeWordEngine: WakeWordEngineType;
  supportsTrueLocalOnDeviceWakeWord: boolean;
  supportsBackgroundWakeWord: boolean;
  requiresForegroundForMic: boolean;
  defaultVoiceMode: "NORMAL";
  platformVoiceNotice: string;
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

    const hasNativeWakeBridge =
      typeof window !== "undefined" &&
      Boolean((window as any).AndroidBridge?.startLocalWakeWord || (window as any).electronAPI?.startLocalWakeWord);

    switch (runtime) {
      case "ANDROID_APP":
        return {
          runtime,
          hasMicrophoneAccess: true,
          hasLocalWakeWord: true,
          hasNativeTTS: true,
          hasBackgroundListening: false, // Android 14-16 (targetSdk 36) restricts background mic foreground services
          supportsShortcuts: false,
          restrictedShoppingMode: false,
          wakeWordEngine: hasNativeWakeBridge ? "NATIVE_BRIDGE" : "LOCAL_VAD_HYBRID",
          supportsTrueLocalOnDeviceWakeWord: true,
          supportsBackgroundWakeWord: false,
          requiresForegroundForMic: true,
          defaultVoiceMode: "NORMAL",
          platformVoiceNotice:
            "Android restricts background microphone capture (targetSdk 36). Normal (Push-to-Talk) is default; Hey Selly local wake-word standby runs in foreground and pauses automatically when backgrounded, locked, or in Battery Saver.",
        };

      case "DESKTOP_APP":
        return {
          runtime,
          hasMicrophoneAccess: true,
          hasLocalWakeWord: true,
          hasNativeTTS: true,
          hasBackgroundListening: hasNativeWakeBridge,
          supportsShortcuts: true,
          restrictedShoppingMode: false,
          wakeWordEngine: hasNativeWakeBridge ? "NATIVE_BRIDGE" : "LOCAL_VAD_HYBRID",
          supportsTrueLocalOnDeviceWakeWord: true,
          supportsBackgroundWakeWord: hasNativeWakeBridge,
          requiresForegroundForMic: !hasNativeWakeBridge,
          defaultVoiceMode: "NORMAL",
          platformVoiceNotice:
            "Desktop supports Push-to-Talk and low-power local Hey Selly wake-word standby with automatic inactivity return to standby and guaranteed microphone cleanup on exit.",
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
          wakeWordEngine: "LOCAL_VAD_HYBRID",
          supportsTrueLocalOnDeviceWakeWord: true,
          supportsBackgroundWakeWord: false,
          requiresForegroundForMic: true,
          defaultVoiceMode: "NORMAL",
          platformVoiceNotice:
            "Storefronts default to Push-to-Talk and automatically release the microphone when idle or hidden.",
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
          wakeWordEngine: "LOCAL_VAD_HYBRID",
          supportsTrueLocalOnDeviceWakeWord: true,
          supportsBackgroundWakeWord: false,
          requiresForegroundForMic: true,
          defaultVoiceMode: "NORMAL",
          platformVoiceNotice:
            "Browser microphone access requires foreground tab focus. Push-to-Talk is default; Hey Selly local standby pauses automatically when the tab is hidden.",
        };

      case "WEB_DASHBOARD":
      default:
        return {
          runtime: "WEB_DASHBOARD",
          hasMicrophoneAccess: typeof window !== "undefined" && Boolean((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition),
          hasLocalWakeWord: true,
          hasNativeTTS: typeof window !== "undefined" && "speechSynthesis" in window,
          hasBackgroundListening: false, // Browsers sleep background tabs and cannot reliably run background wake-word
          supportsShortcuts: true,
          restrictedShoppingMode: false,
          wakeWordEngine: "LOCAL_VAD_HYBRID",
          supportsTrueLocalOnDeviceWakeWord: true,
          supportsBackgroundWakeWord: false,
          requiresForegroundForMic: true,
          defaultVoiceMode: "NORMAL",
          platformVoiceNotice:
            "Browsers pause background tabs. Push-to-Talk is default; Hey Selly uses zero-cloud local VAD standby while this tab is visible and releases the microphone immediately when hidden.",
        };
    }
  }
}

