// components/school/StickerAlbumModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  REWARD_STICKERS,
  getEarnedStars,
  addEarnedStars,
  syncEarnedStarsFromBackend,
  StickerItem,
} from "@/lib/school/rewardStore";

interface StickerAlbumModalProps {
  schoolSlug: string;
}

export default function StickerAlbumModal({ schoolSlug }: StickerAlbumModalProps) {
  const [stars, setStars] = useState(6);
  const [isOpen, setIsOpen] = useState(false);
  const [stampedStickers, setStampedStickers] = useState<Array<{ id: string; emoji: string; x: number; y: number }>>([]);
  const [selectedSticker, setSelectedSticker] = useState<StickerItem | null>(null);

  useEffect(() => {
    setStars(getEarnedStars(schoolSlug));
    syncEarnedStarsFromBackend(schoolSlug).catch(() => {});

    const handleUpdate = (e: any) => {
      if (e.detail?.stars !== undefined) {
        setStars(e.detail.stars);
      }
    };

    window.addEventListener("stars-updated", handleUpdate);
    return () => window.removeEventListener("stars-updated", handleUpdate);
  }, [schoolSlug]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!selectedSticker) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    setStampedStickers((prev) => [
      ...prev,
      { id: `${selectedSticker.id}-${Date.now()}`, emoji: selectedSticker.emoji, x, y },
    ]);
  };

  return (
    <>
      {/* Floating Star Jar Trigger Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed top-6 right-6 z-40 flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 text-amber-950 font-black text-sm sm:text-base shadow-xl hover:scale-105 active:scale-95 transition border-2 border-white/80 animate-bounce-subtle"
        title="Open My Star Jar & Sticker Album!"
      >
        <span className="text-2xl">⭐</span>
        <span>Star Jar:</span>
        <span className="px-2 py-0.5 rounded-full bg-white text-orange-600 font-extrabold text-sm shadow-inner">
          {stars}
        </span>
        <span className="hidden sm:inline text-xs font-bold text-amber-900/80">📖 Sticker Album</span>
      </button>

      {/* Sticker Album Modal */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-gradient-to-br from-amber-100 via-orange-50 to-pink-100 dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-4xl w-full shadow-2xl border-4 border-yellow-300 max-h-[90vh] overflow-y-auto flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-amber-200">
                <div className="flex items-center gap-3">
                  <span className="text-4xl">🌟</span>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-amber-950 dark:text-white">
                      My Star Jar & Sticker Album
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-amber-800/80 dark:text-amber-300">
                      You have earned {stars} Golden Stars! Tap an unlocked sticker to stamp it in your book.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 text-slate-700 font-black text-lg flex items-center justify-center shadow-md hover:bg-slate-100"
                >
                  ✕
                </button>
              </div>

              {/* STICKER SHELF */}
              <div className="my-5">
                <h3 className="text-xs font-black uppercase text-amber-900/70 tracking-wider mb-2.5">
                  Available Stickers (Unlock every 3 stars)
                </h3>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {REWARD_STICKERS.map((sticker) => {
                    const isUnlocked = stars >= sticker.starsRequired;
                    const isSelected = selectedSticker?.id === sticker.id;

                    return (
                      <button
                        key={sticker.id}
                        disabled={!isUnlocked}
                        onClick={() => setSelectedSticker(isSelected ? null : sticker)}
                        className={`p-3 rounded-2xl flex flex-col items-center justify-between min-h-[100px] border-2 transition-all ${
                          isSelected
                            ? "bg-amber-300 border-amber-500 shadow-lg scale-105"
                            : isUnlocked
                            ? "bg-white dark:bg-slate-800 border-amber-200 hover:border-amber-400 shadow-sm hover:scale-102"
                            : "bg-slate-200/60 dark:bg-slate-800/40 border-slate-300 opacity-50 cursor-not-allowed"
                        }`}
                      >
                        <div className="text-4xl mb-1">{isUnlocked ? sticker.emoji : "🔒"}</div>
                        <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 text-center line-clamp-1">
                          {sticker.name}
                        </span>
                        <span className="text-[10px] font-bold text-amber-600 mt-1">
                          {isUnlocked ? "Unlocked!" : `${sticker.starsRequired} ⭐`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* INTERACTIVE STAMP BOOK CANVAS */}
              <div className="mt-2">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-black uppercase text-amber-900/70 tracking-wider">
                    {selectedSticker
                      ? `👉 Click anywhere in the book to stamp ${selectedSticker.emoji}!`
                      : "Tap a sticker above, then click in your book to decorate it!"}
                  </h3>
                  {stampedStickers.length > 0 && (
                    <button
                      onClick={() => setStampedStickers([])}
                      className="text-xs text-rose-600 hover:underline font-bold"
                    >
                      Clear Album Page
                    </button>
                  )}
                </div>

                <div
                  onClick={handleCanvasClick}
                  className="relative w-full h-56 sm:h-64 rounded-3xl bg-white dark:bg-slate-800 border-4 border-dashed border-amber-300 shadow-inner overflow-hidden cursor-crosshair select-none flex items-center justify-center"
                >
                  {stampedStickers.length === 0 && (
                    <div className="text-center text-slate-400 text-sm font-bold pointer-events-none">
                      ✨ Your album page is empty! Tap an unlocked sticker above and stamp it here! ✨
                    </div>
                  )}

                  {stampedStickers.map((item) => (
                    <span
                      key={item.id}
                      style={{ left: `${item.x}%`, top: `${item.y}%` }}
                      className="absolute text-5xl transform -translate-x-1/2 -translate-y-1/2 animate-pop pointer-events-none select-none drop-shadow-md"
                    >
                      {item.emoji}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-6 pt-4 border-t border-amber-200 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900/80">
                Complete puzzles, stories, drawings, and songs to earn more stars!
              </span>
              <button
                onClick={() => setIsOpen(false)}
                className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-sm shadow-md transition"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

