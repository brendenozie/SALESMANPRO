"use client";

import React, { useEffect, useState } from "react";
import { ArrowDownTrayIcon, XMarkIcon, SparklesIcon } from "@heroicons/react/24/solid";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export default function GhubaMarketplaceInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // 1. Hostname Verification: ONLY show for ghuba.shop and ghuba local/preview hosts
    const host = window.location.hostname.toLowerCase();
    const isGhubaHost =
      host.includes("ghuba.shop") ||
      host.includes("ghuba") ||
      (host === "localhost" && window.location.pathname.startsWith("/ghuba"));

    if (!isGhubaHost) {
      // NEVER show on salesmanpro.store or non-ghuba domains
      return;
    }

    // 2. Check if already installed (standalone display mode)
    const isInStandaloneMode =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;

    if (isInStandaloneMode) {
      setIsStandalone(true);
      return;
    }

    // 3. Check dismissal cool-down (7 days)
    try {
      const dismissedUntil = localStorage.getItem("ghuba_install_dismissed_until");
      if (dismissedUntil && Number(dismissedUntil) > Date.now()) {
        return;
      }
    } catch {
      // Ignore localStorage errors
    }

    // 4. Detect iOS Safari
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isAppleDevice = /iphone|ipad|ipod/.test(userAgent);
    const isSafari = isAppleDevice && !/crios|fxios|opios/.test(userAgent);

    if (isAppleDevice && isSafari && !isInStandaloneMode) {
      setIsIOS(true);
      // Wait 3 seconds on iOS before showing banner
      const timer = setTimeout(() => setShowBanner(true), 3000);
      return () => clearTimeout(timer);
    }

    // 5. Standard Chromium / Android beforeinstallprompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowBanner(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    try {
      await deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult.outcome === "accepted") {
        setShowBanner(false);
      }
      setDeferredPrompt(null);
    } catch (err) {
      console.warn("[GhubaInstallBanner] Installation error:", err);
    }
  };

  const handleDismiss = () => {
    setShowBanner(false);
    try {
      // Suppress for 7 days
      const sevenDays = Date.now() + 7 * 24 * 60 * 60 * 1000;
      localStorage.setItem("ghuba_install_dismissed_until", sevenDays.toString());
    } catch {
      // Ignore localStorage errors
    }
  };

  if (!showBanner || isStandalone) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-[9999] animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div className="bg-neutral-950/95 dark:bg-black/95 text-white p-4 sm:p-5 rounded-2xl border border-amber-500/40 shadow-2xl backdrop-blur-xl flex items-start gap-3.5 relative overflow-hidden">
        {/* Ambient Top Glow */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-400" />

        {/* App Icon */}
        <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/20 border border-amber-400/30">
          <span className="text-xl font-black text-black tracking-tight">G</span>
        </div>

        {/* Copy & Action */}
        <div className="flex-1 pr-6 space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Ghuba Marketplace App
            </span>
            <SparklesIcon className="w-3.5 h-3.5 text-amber-400" />
          </div>

          <h4 className="text-sm font-extrabold text-white leading-tight">
            Install Ghuba on Your Device
          </h4>

          <p className="text-xs text-neutral-300 leading-relaxed font-normal">
            {isIOS ? (
              <span>
                Tap the <strong className="text-amber-400">Share</strong> icon ⎋ in Safari and select{" "}
                <strong className="text-amber-400">Add to Home Screen</strong>.
              </span>
            ) : (
              <span>Instant shopping reels, offline tracking & fast counter checkout.</span>
            )}
          </p>

          {!isIOS && deferredPrompt && (
            <div className="pt-2.5">
              <button
                onClick={handleInstallClick}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black text-xs font-extrabold transition-all transform hover:scale-[1.02] active:scale-[0.98] shadow-md shadow-amber-500/20"
              >
                <ArrowDownTrayIcon className="w-4 h-4 stroke-[2.5]" />
                <span>Install App</span>
              </button>
            </div>
          )}
        </div>

        {/* Dismiss Button */}
        <button
          onClick={handleDismiss}
          className="absolute top-3.5 right-3.5 p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800/80 transition-colors"
          aria-label="Dismiss install banner"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

