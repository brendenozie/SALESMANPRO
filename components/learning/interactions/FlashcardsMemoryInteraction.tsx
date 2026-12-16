"use client";

import React, { useMemo, useState } from "react";
import { FlashcardsPayload } from "@/lib/learning-engine/activityEngine";
import { CheckCircleIcon } from "@heroicons/react/24/outline";

interface FlashcardsMemoryInteractionProps {
  payload: FlashcardsPayload;
  masteredIds: string[];
  onChangeMastered: (next: string[]) => void;
  onSubmit: () => void;
  disabled?: boolean;
}

export default function FlashcardsMemoryInteraction({
  payload,
  masteredIds,
  onChangeMastered,
  onSubmit,
  disabled,
}: FlashcardsMemoryInteractionProps) {
  const [mode, setMode] = useState<"flip" | "memory">(
    payload.mode === "memory" ? "memory" : "flip"
  );
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);
  const [memorySelected, setMemorySelected] = useState<string[]>([]);
  const [memoryMatched, setMemoryMatched] = useState<string[]>([]);

  const memoryTiles = useMemo(() => {
    const tiles: Array<{ key: string; cardId: string; text: string; side: "front" | "back" }> = [];
    for (const c of payload.cards) {
      tiles.push({ key: `${c.id}-f`, cardId: c.id, text: c.front, side: "front" });
      tiles.push({ key: `${c.id}-b`, cardId: c.id, text: c.back, side: "back" });
    }
    return tiles.sort((a, b) => a.text.localeCompare(b.text));
  }, [payload.cards]);

  const handleMemoryTileClick = (tileKey: string, cardId: string) => {
    if (disabled || memoryMatched.includes(cardId) || memorySelected.includes(tileKey)) return;
    const nextSel = [...memorySelected, tileKey];
    setMemorySelected(nextSel);

    if (nextSel.length === 2) {
      const first = memoryTiles.find((t) => t.key === nextSel[0]);
      const second = memoryTiles.find((t) => t.key === nextSel[1]);
      if (first && second && first.cardId === second.cardId && first.side !== second.side) {
        const nextMatched = [...memoryMatched, cardId];
        setMemoryMatched(nextMatched);
        if (!masteredIds.includes(cardId)) {
          onChangeMastered([...masteredIds, cardId]);
        }
        setMemorySelected([]);
      } else {
        setTimeout(() => setMemorySelected([]), 650);
      }
    }
  };

  return (
    <div className="space-y-4">
      {payload.mode !== "flip" && payload.cards.length >= 2 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("flip")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              mode === "flip"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            Flip Cards
          </button>
          <button
            type="button"
            onClick={() => setMode("memory")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              mode === "memory"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            Memory Pair Match
          </button>
        </div>
      )}

      {mode === "flip" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {payload.cards.map((card) => {
            const isFlipped = flippedCardId === card.id;
            const isMastered = masteredIds.includes(card.id);
            return (
              <div
                key={card.id}
                className={`rounded-2xl border-2 p-4 space-y-3 transition ${
                  isMastered
                    ? "border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setFlippedCardId(isFlipped ? null : card.id)}
                  className="w-full text-left space-y-1.5 focus:outline-none"
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {isFlipped ? "Answer / Takeaway" : "Prompt (Tap to Flip)"}
                  </span>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isFlipped ? card.back : card.front}
                  </p>
                </button>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onChangeMastered(
                        isMastered
                          ? masteredIds.filter((id) => id !== card.id)
                          : [...masteredIds, card.id]
                      )
                    }
                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                      isMastered ? "text-emerald-600" : "text-slate-500 hover:text-indigo-600"
                    }`}
                  >
                    <CheckCircleIcon className="w-4 h-4" />
                    {isMastered ? "Mastered" : "Mark Mastered"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {memoryTiles.map((tile) => {
            const isMatched = memoryMatched.includes(tile.cardId);
            const isRevealed = isMatched || memorySelected.includes(tile.key);
            return (
              <button
                key={tile.key}
                type="button"
                disabled={disabled || isMatched}
                onClick={() => handleMemoryTileClick(tile.key, tile.cardId)}
                className={`min-h-[84px] p-3 rounded-2xl border-2 text-xs font-bold transition ${
                  isMatched
                    ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-100"
                    : isRevealed
                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:border-indigo-400"
                }`}
              >
                {isRevealed ? tile.text : "?"}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={onSubmit}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
      >
        Complete Flashcards ({masteredIds.length}/{payload.cards.length} Mastered)
      </button>
    </div>
  );
}
