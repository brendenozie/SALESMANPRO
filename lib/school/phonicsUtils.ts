/**
 * Phonics and Text-to-Speech Utilities for Early Learning
 */

export function speakWord(text: string, options?: { rate?: number; pitch?: number; phonicsPrefix?: boolean }) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return;
  }

  try {
    window.speechSynthesis.cancel(); // Stop any pending speech

    const cleanText = text.replace(/[^a-zA-Z0-9\s]/g, "").trim();
    if (!cleanText) return;

    let speechPrompt = cleanText;
    if (options?.phonicsPrefix && cleanText.length > 1) {
      const firstLetter = cleanText[0].toUpperCase();
      speechPrompt = `${firstLetter}... ${cleanText}!`;
    }

    const utterance = new SpeechSynthesisUtterance(speechPrompt);
    utterance.rate = options?.rate ?? 0.85; // Slightly slower for children
    utterance.pitch = options?.pitch ?? 1.15; // Cheerful friendly pitch

    // Try to pick an English voice
    const voices = window.speechSynthesis.getVoices();
    const friendlyVoice = voices.find(
      (v) =>
        (v.lang.startsWith("en") && (v.name.includes("Natural") || v.name.includes("Google") || v.name.includes("Samantha")))
    ) || voices.find((v) => v.lang.startsWith("en"));

    if (friendlyVoice) {
      utterance.voice = friendlyVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.warn("[phonicsUtils] Speech error:", err);
  }
}

export function playNumberCount(number: number) {
  speakWord(String(number), { rate: 0.9, pitch: 1.2 });
}

