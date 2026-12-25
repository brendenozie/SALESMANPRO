// components/school/StickerAlbumModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  HiStar,
  HiBookOpen,
  HiXMark,
  HiLockClosed,
  HiArrowUturnLeft,
  HiTrash,
  HiCheck,
  HiSwatch,
  HiSparkles,
} from "react-icons/hi2";
import {
  REWARD_STICKERS,
  getEarnedStars,
  syncEarnedStarsFromBackend,
  StickerItem,
} from "@/lib/school/rewardStore";

interface StickerAlbumModalProps {
  schoolSlug: string;
  /** Optional external control if triggered from a custom header button */
  externalOpen?: boolean;
  onExternalClose?: () => void;
  /** Hide the built-in floating/docked trigger if rendered inline elsewhere */
  hideTrigger?: boolean;
}

interface StampedSticker {
  uid: string;
  emoji: string;
  name: string;
  x: number;
  y: number;
  rotate: number;
  scale: number;
}

type SceneId = "meadow" | "sky" | "ocean";

const SCENES: Record<
  SceneId,
  { label: string; bgClass: string; borderClass: string; accentClass: string }
> = {
  meadow: {
    label: "Sunny Meadow",
    bgClass: "bg-gradient-to-b from-sky-100 dark:from-sky-950/40 via-sky-50 dark:via-slate-900 to-emerald-100 dark:to-emerald-950/40",
    borderClass: "border-emerald-200 dark:border-emerald-900",
    accentClass: "bg-emerald-500",
  },
  sky: {
    label: "Dream Clouds",
    bgClass: "bg-gradient-to-b from-indigo-100 dark:from-indigo-950/40 via-purple-50 dark:via-slate-900 to-amber-50 dark:to-amber-950/40",
    borderClass: "border-indigo-200 dark:border-indigo-900",
    accentClass: "bg-indigo-500",
  },
  ocean: {
    label: "Coral Cove",
    bgClass: "bg-gradient-to-b from-cyan-100 dark:from-cyan-950/40 via-teal-50 dark:via-slate-900 to-amber-100 dark:to-amber-950/40",
    borderClass: "border-cyan-200 dark:border-cyan-900",
    accentClass: "bg-cyan-500",
  },
};

export default function StickerAlbumModal({
  schoolSlug,
  externalOpen,
  onExternalClose,
  hideTrigger = false,
}: StickerAlbumModalProps) {
  const [stars, setStars] = useState<number>(6);
  const [internalOpen, setInternalOpen] = useState(false);
  const [stampedStickers, setStampedStickers] = useState<StampedSticker[]>([]);
  const [selectedSticker, setSelectedSticker] = useState<StickerItem | null>(null);
  const [activeScene, setActiveScene] = useState<SceneId>("meadow");
  const [stickerSize, setStickerSize] = useState<number>(1);

  const isOpen = externalOpen !== undefined ? externalOpen : internalOpen;

  const handleClose = () => {
    if (onExternalClose) {
      onExternalClose();
    } else {
      setInternalOpen(false);
    }
  };

  useEffect(() => {
    setStars(getEarnedStars(schoolSlug));
    syncEarnedStarsFromBackend(schoolSlug).catch(() => {});

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ stars?: number }>;
      if (customEvent.detail?.stars !== undefined) {
        setStars(customEvent.detail.stars);
      }
    };

    window.addEventListener("stars-updated", handleUpdate);
    return () => window.removeEventListener("stars-updated", handleUpdate);
  }, [schoolSlug]);

  // Subtle Web Audio tactile pop & chime
  const playPopSound = (pitch = 520) => {
    try {
      if (typeof window === "undefined") return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(pitch, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, ctx.currentTime + 0.12);

      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {
      // Ignore audio errors on restricted devices
    }
  };

  const handleSelectSticker = (sticker: StickerItem) => {
    if (selectedSticker?.id === sticker.id) {
      setSelectedSticker(null);
    } else {
      setSelectedSticker(sticker);
      playPopSound(620);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!selectedSticker) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(92, Math.max(8, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(88, Math.max(12, ((e.clientY - rect.top) / rect.height) * 100));

    // Gentle organic rotation between -12deg and +12deg
    const rotate = Math.floor(Math.random() * 25) - 12;

    playPopSound(480);
    setStampedStickers((prev) => [
      ...prev,
      {
        uid: `${selectedSticker.id}-${Date.now()}`,
        emoji: selectedSticker.emoji,
        name: selectedSticker.name,
        x,
        y,
        rotate,
        scale: stickerSize,
      },
    ]);
  };

  const handleUndo = () => {
    setStampedStickers((prev) => prev.slice(0, -1));
    playPopSound(340);
  };

  const unlockedCount = REWARD_STICKERS.filter((s) => stars >= s.starsRequired).length;
  const currentScene = SCENES[activeScene];

  return (
    <>
      {/* Tactile Bottom-Right Floating Album Dock (avoids top header collisions) */}
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => {
            playPopSound(580);
            setInternalOpen(true);
          }}
          className="fixed bottom-5 right-5 z-40 group flex items-center gap-3 pl-3.5 pr-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 border-b-4 border-b-amber-300 shadow-lg hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer"
          aria-label="Open My Sticker Album"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center text-amber-500 group-hover:scale-105 transition-transform">
            <HiBookOpen className="w-6 h-6" />
          </div>

          <div className="text-left">
            <div className="text-xs font-black text-slate-800 dark:text-slate-100 leading-tight">
              Sticker Book
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
              <HiStar className="w-3.5 h-3.5 text-amber-400" />
              <span>{stars} Stars</span>
              <span className="text-slate-300 mx-0.5">•</span>
              <span className="text-slate-500 dark:text-slate-400">
                {unlockedCount}/{REWARD_STICKERS.length}
              </span>
            </div>
          </div>
        </button>
      )}

      {/* Daylight Tactile Sticker Album Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sticker-album-title"
        >
          <div className="bg-[#F8F9FA] dark:bg-slate-950 rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="bg-white dark:bg-slate-900 px-5 py-4 sm:px-7 sm:py-5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-900 flex items-center justify-center text-amber-500 shrink-0">
                  <HiBookOpen className="w-7 h-7" />
                </div>
                <div>
                  <h2
                    id="sticker-album-title"
                    className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight"
                  >
                    My Sticker Album
                  </h2>
                  <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
                    Pick an unlocked sticker and tap your page to decorate
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {/* Earned Stars Counter */}
                <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold">
                  <HiStar className="w-4 h-4 text-amber-400" />
                  <span>{stars}</span>
                </div>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition active:scale-95 cursor-pointer"
                  aria-label="Close Sticker Album"
                >
                  <HiXMark className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Workspace */}
            <div className="p-5 sm:p-7 overflow-y-auto space-y-6 flex-1">
              {/* Step 1: Sticker Tray */}
              <section aria-labelledby="sticker-tray-heading" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3
                    id="sticker-tray-heading"
                    className="text-sm font-extrabold text-slate-800 dark:text-slate-100"
                  >
                    1. Choose a Sticker ({unlockedCount} of {REWARD_STICKERS.length} unlocked)
                  </h3>
                  {selectedSticker && (
                    <span className="text-xs font-bold text-[#5B46E8] bg-[#ECE8FF] px-3 py-1 rounded-xl">
                      Selected: {selectedSticker.name}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {REWARD_STICKERS.map((sticker) => {
                    const isUnlocked = stars >= sticker.starsRequired;
                    const isSelected = selectedSticker?.id === sticker.id;

                    return (
                      <button
                        key={sticker.id}
                        type="button"
                        disabled={!isUnlocked}
                        onClick={() => handleSelectSticker(sticker)}
                        className={`relative p-3 rounded-2xl flex flex-col items-center justify-between min-h-[104px] border transition-all duration-150 ${
                          isSelected
                            ? "bg-[#ECE8FF] border-[#7C5DFA] border-b-4 border-b-[#5B46E8] -translate-y-0.5 shadow-md cursor-pointer"
                            : isUnlocked
                            ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 hover:border-amber-300 hover:border-b-amber-300 hover:-translate-y-0.5 shadow-sm cursor-pointer"
                            : "bg-slate-100/80 dark:bg-slate-800/80 border-slate-200/70 dark:border-slate-800 opacity-65 cursor-not-allowed"
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#5B46E8] text-white flex items-center justify-center">
                            <HiCheck className="w-3.5 h-3.5" />
                          </span>
                        )}

                        <div className="h-11 flex items-center justify-center mt-1">
                          {isUnlocked ? (
                            <span className="text-4xl select-none drop-shadow-sm">
                              {sticker.emoji}
                            </span>
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-slate-200/80 dark:bg-slate-700/80 flex items-center justify-center text-slate-400">
                              <HiLockClosed className="w-5 h-5" />
                            </div>
                          )}
                        </div>

                        <div className="w-full text-center mt-2">
                          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                            {sticker.name}
                          </div>
                          {!isUnlocked ? (
                            <div className="inline-flex items-center justify-center gap-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                              <span>{sticker.starsRequired}</span>
                              <HiStar className="w-3 h-3 text-amber-400" />
                            </div>
                          ) : (
                            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                              Ready
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Step 2: Interactive Scrapbook Page */}
              <section aria-labelledby="album-canvas-heading" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3
                    id="album-canvas-heading"
                    className="text-sm font-extrabold text-slate-800 dark:text-slate-100"
                  >
                    {selectedSticker
                      ? `2. Tap anywhere on the page to place ${selectedSticker.name}`
                      : "2. My Scrapbook Page"}
                  </h3>

                  {/* Scene & Size Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Background Scene Switcher */}
                    <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <HiSwatch className="w-4 h-4 text-slate-400 ml-1.5 mr-0.5" />
                      {(Object.keys(SCENES) as SceneId[]).map((sceneKey) => (
                        <button
                          key={sceneKey}
                          type="button"
                          onClick={() => setActiveScene(sceneKey)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                            activeScene === sceneKey
                              ? "bg-slate-800 text-white"
                              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          {SCENES[sceneKey].label}
                        </button>
                      ))}
                    </div>

                    {/* Sticker Size Toggle */}
                    <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      {[
                        { label: "S", val: 0.8 },
                        { label: "M", val: 1 },
                        { label: "L", val: 1.3 },
                      ].map((sz) => (
                        <button
                          key={sz.label}
                          type="button"
                          onClick={() => setStickerSize(sz.val)}
                          className={`w-7 h-7 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                            stickerSize === sz.val
                              ? "bg-[#ECE8FF] text-[#5B46E8]"
                              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                          title={`Sticker size: ${sz.label}`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>

                    {/* Undo & Clear Actions */}
                    {stampedStickers.length > 0 && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleUndo}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 text-xs font-bold transition cursor-pointer"
                          title="Undo last sticker"
                        >
                          <HiArrowUturnLeft className="w-3.5 h-3.5" />
                          <span>Undo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setStampedStickers([])}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-800 text-xs font-bold transition cursor-pointer"
                          title="Clear all stickers"
                        >
                          <HiTrash className="w-3.5 h-3.5" />
                          <span>Clear</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Scrapbook Canvas */}
                <div
                  onClick={handleCanvasClick}
                  className={`relative w-full h-64 sm:h-72 rounded-3xl ${currentScene.bgClass} border-2 ${currentScene.borderClass} shadow-inner overflow-hidden select-none flex items-center justify-center transition-colors duration-300 ${
                    selectedSticker ? "cursor-crosshair ring-4 ring-[#7C5DFA]/20" : "cursor-default"
                  }`}
                >
                  {/* Subtle decorative ground horizon for meadow/ocean */}
                  {activeScene === "meadow" && (
                    <div className="absolute bottom-0 inset-x-0 h-14 bg-emerald-200/70 dark:bg-emerald-900/60 rounded-t-[100%] pointer-events-none" />
                  )}
                  {activeScene === "ocean" && (
                    <div className="absolute bottom-0 inset-x-0 h-12 bg-amber-200/70 dark:bg-amber-900/60 rounded-t-[100%] pointer-events-none" />
                  )}

                  {stampedStickers.length === 0 && (
                    <div className="text-center px-6 py-4 rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xs border border-white max-w-xs pointer-events-none shadow-2xs">
                      <HiSparkles className="w-6 h-6 text-amber-400 mx-auto mb-1.5" />
                      <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                        {selectedSticker
                          ? `Tap anywhere here to stamp ${selectedSticker.name}`
                          : "Select a sticker above to start decorating your page"}
                      </p>
                    </div>
                  )}

                  {stampedStickers.map((item) => (
                    <span
                      key={item.uid}
                      style={{
                        left: `${item.x}%`,
                        top: `${item.y}%`,
                        transform: `translate(-50%, -50%) rotate(${item.rotate}deg) scale(${item.scale})`,
                      }}
                      className="absolute text-5xl pointer-events-none select-none drop-shadow-md transition-transform duration-150"
                    >
                      {item.emoji}
                    </span>
                  ))}
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="bg-white dark:bg-slate-900 px-5 py-4 sm:px-7 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Play stories, songs, and puzzles to earn more stars and unlock new stickers
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="w-full sm:w-auto px-6 py-2.5 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white font-extrabold text-sm shadow-sm active:scale-95 transition cursor-pointer"
              >
                Done Decorating
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}