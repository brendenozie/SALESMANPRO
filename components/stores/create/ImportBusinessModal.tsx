"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDownTrayIcon,
  GlobeAltIcon,
  DocumentTextIcon,
  MicrophoneIcon,
  StopIcon,
  XMarkIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import {
  ExtractedBusinessProfile,
  extractBusinessFromText,
} from "@/lib/stores/business-import-extractor";

interface ImportBusinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (selectedFields: Partial<ExtractedBusinessProfile>) => void;
}

export default function ImportBusinessModal({
  isOpen,
  onClose,
  onApply,
}: ImportBusinessModalProps) {
  const [mode, setMode] = useState<"url" | "text">("text");
  const [urlInput, setUrlInput] = useState("");
  const [bioInput, setBioInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [extracted, setExtracted] = useState<ExtractedBusinessProfile | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({
    name: true,
    tagline: true,
    description: true,
    contactEmail: true,
    contactPhone: true,
    logoUrl: true,
    suggestedCategory: true,
    socialLinks: true,
  });
  const recognitionRef = useRef<any>(null);

  if (!isOpen) return null;

  const handleVoiceToggle = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      typeof window !== "undefined" &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

    if (!SpeechRecognition) {
      toast.error("Voice input is not supported in this browser. You can type or paste your bio instead.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => {
      setIsListening(false);
      toast.error("Could not capture audio. Please check microphone permissions.");
    };
    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        const combined = bioInput ? `${bioInput}\n${transcript}` : transcript;
        setBioInput(combined);
        setMode("text");
        const localProfile = extractBusinessFromText(combined);
        setExtracted(localProfile);
        toast.success("Voice captured! Review the extracted details below.");
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleExtract = async () => {
    if (mode === "url" && !urlInput.trim()) {
      toast.error("Please enter a website URL.");
      return;
    }
    if (mode === "text" && !bioInput.trim()) {
      toast.error("Please paste your business bio or speak your business details.");
      return;
    }

    // Fast local extraction for pasted text (works 100% offline with zero latency)
    if (mode === "text") {
      const profile = extractBusinessFromText(bioInput);
      setExtracted(profile);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/stores/import-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        toast.error(json?.message || "Could not extract website details.");
        return;
      }
      setExtracted(json.data);
      toast.success("Details extracted! Choose which fields to apply.");
    } catch {
      toast.error("Network error while fetching URL. Try pasting your bio text instead.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmApply = () => {
    if (!extracted) return;
    const payload: Partial<ExtractedBusinessProfile> = {};
    if (selected.name && extracted.name) payload.name = extracted.name;
    if (selected.tagline && extracted.tagline) payload.tagline = extracted.tagline;
    if (selected.description && extracted.description) payload.description = extracted.description;
    if (selected.contactEmail && extracted.contactEmail) payload.contactEmail = extracted.contactEmail;
    if (selected.contactPhone && extracted.contactPhone) payload.contactPhone = extracted.contactPhone;
    if (selected.logoUrl && extracted.logoUrl) payload.logoUrl = extracted.logoUrl;
    if (selected.suggestedCategory && extracted.suggestedCategory) {
      payload.suggestedCategory = extracted.suggestedCategory;
    }
    if (selected.socialLinks && extracted.socialLinks?.length) {
      payload.socialLinks = extracted.socialLinks;
    }
    onApply(payload);
    onClose();
  };

  const toggleField = (key: string) =>
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ArrowDownTrayIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-zinc-900 dark:text-white">
                Import Existing Business
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Paste a bio, speak your business details, or import from a website URL (works without AI).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode("text")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                mode === "text"
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
              }`}
            >
              <DocumentTextIcon className="w-4 h-4" />
              <span>Bio / Voice</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("url")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition ${
                mode === "url"
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
              }`}
            >
              <GlobeAltIcon className="w-4 h-4" />
              <span>Website URL</span>
            </button>
            <button
              type="button"
              onClick={handleVoiceToggle}
              className={`inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl text-xs font-bold border transition ${
                isListening
                  ? "bg-rose-600 text-white border-rose-600 animate-pulse"
                  : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100"
              }`}
              title="Speak your business details"
            >
              {isListening ? (
                <>
                  <StopIcon className="w-4 h-4" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <MicrophoneIcon className="w-4 h-4" />
                  <span>Speak</span>
                </>
              )}
            </button>
          </div>

          {mode === "text" ? (
            <textarea
              rows={4}
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value)}
              placeholder={`Paste your Instagram / WhatsApp bio or describe your business:\n\nKilimani Coffee Roasters\nSmall-batch Kenyan specialty coffee & pastries.\nCall/WhatsApp: 0712 345 678\nhello@kilimanicoffee.co.ke\nhttps://instagram.com/kilimanicoffee`}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          ) : (
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://your-existing-website.com"
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          )}

          <button
            type="button"
            disabled={isLoading}
            onClick={handleExtract}
            className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 dark:bg-zinc-50 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-bold text-xs transition disabled:opacity-50"
          >
            {isLoading ? "Extracting Details..." : "Extract Business Details"}
          </button>

          {/* Extracted Field-Level Proposal */}
          {extracted && (
            <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Review Extracted Fields (Select What to Apply)
              </div>

              {(
                [
                  ["name", "Business Name", extracted.name],
                  ["suggestedCategory", "Suggested Category", extracted.suggestedCategory],
                  ["tagline", "Tagline", extracted.tagline],
                  ["description", "Description", extracted.description],
                  ["contactEmail", "Email", extracted.contactEmail],
                  ["contactPhone", "Phone / WhatsApp", extracted.contactPhone],
                  [
                    "socialLinks",
                    "Social Channels",
                    extracted.socialLinks?.length
                      ? extracted.socialLinks.map((s) => `${s.platform}: ${s.url}`).join(", ")
                      : undefined,
                  ],
                ] as Array<[string, string, string | undefined]>
              )
                .filter(([, , val]) => Boolean(val))
                .map(([key, label, val]) => (
                  <label
                    key={key}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(selected[key])}
                      onChange={() => toggleField(key)}
                      className="mt-0.5 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="min-w-0">
                      <span className="font-bold text-zinc-700 dark:text-zinc-200 block">
                        {label}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 break-words">
                        {val}
                      </span>
                    </div>
                  </label>
                ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50/70 dark:bg-zinc-900/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!extracted}
            onClick={handleConfirmApply}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition disabled:opacity-40"
          >
            <CheckIcon className="w-4 h-4" />
            <span>Apply Selected Fields</span>
          </button>
        </div>
      </div>
    </div>
  );
}
