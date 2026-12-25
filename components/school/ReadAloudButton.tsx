"use client";

import React, { useState, useEffect, useRef } from "react";
import { HiSpeakerWave, HiStop } from "react-icons/hi2";

interface ReadAloudButtonProps {
  text: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

export default function ReadAloudButton({
  text,
  label = "Read to Me",
  compact = false,
  className = "",
}: ReadAloudButtonProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      setIsSupported(true);
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleSpeak = () => {
    if (!isSupported || !text) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel(); // Clear any ongoing speech

    const cleanText = text.replace(/[*_#`~[\]]/g, "").trim();
    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 0.88; // Gentle, clear speed for early learners
    utterance.pitch = 1.05; // Friendly, warm tone

    // Try to pick a natural English voice if available
    const voices = window.speechSynthesis.getVoices();
    const naturalVoice = voices.find(
      (v) =>
        v.lang.startsWith("en") &&
        (v.name.includes("Natural") ||
          v.name.includes("Google") ||
          v.name.includes("Samantha") ||
          v.name.includes("Karen") ||
          v.name.includes("Victoria"))
    );
    if (naturalVoice) {
      utterance.voice = naturalVoice;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  if (!isSupported) return null;

  return (
    <button
      type="button"
      onClick={toggleSpeak}
      title={isSpeaking ? "Stop reading" : `Read aloud: "${label}"`}
      className={`inline-flex items-center gap-2 rounded-2xl transition-all shadow-md active:scale-95 font-bold ${
        isSpeaking
          ? "bg-rose-500 hover:bg-rose-600 text-white animate-pulse ring-4 ring-rose-300/40"
          : "bg-amber-400 hover:bg-amber-500 text-amber-950 hover:shadow-lg ring-2 ring-amber-300/50"
      } ${
        compact
          ? "px-3 py-2 text-xs"
          : "px-4 py-2.5 text-sm md:text-base"
      } ${className}`}
    >
      {isSpeaking ? (
        <>
          <HiStop className="w-5 h-5 shrink-0 animate-spin" />
          {!compact && <span>Stop Audio ⏹️</span>}
        </>
      ) : (
        <>
          <HiSpeakerWave className="w-5 h-5 shrink-0" />
          {!compact && <span>{label} 🔊</span>}
        </>
      )}

      {/* Mini Animated Equalizer bars when speaking */}
      {isSpeaking && (
        <span className="flex items-center gap-0.5 h-3 ml-1">
          <span className="w-1 bg-white dark:bg-slate-900 rounded-full animate-bounce h-2" style={{ animationDelay: "0ms" }} />
          <span className="w-1 bg-white dark:bg-slate-900 rounded-full animate-bounce h-3" style={{ animationDelay: "150ms" }} />
          <span className="w-1 bg-white dark:bg-slate-900 rounded-full animate-bounce h-1.5" style={{ animationDelay: "300ms" }} />
        </span>
      )}
    </button>
  );
}

