// app/admin/[slug]/play/puzzle-play/[puzzleId]/page.tsx
"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HiArrowLeft,
  HiPuzzlePiece,
  HiStar,
  HiSparkles,
  HiSpeakerWave,
  HiArrowPath,
  HiCheck,
  HiAcademicCap,
  HiSquares2X2,
  HiLanguage,
  HiRectangleStack,
  HiCalculator,
} from "react-icons/hi2";
import { speakWord, playNumberCount } from "@/lib/school/phonicsUtils";
import { addEarnedStars, getEarnedStars } from "@/lib/school/rewardStore";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import ReadAloudButton from "@/components/school/ReadAloudButton";
import PupilCertificateModal, {
  CertificateData,
} from "@/components/school/PupilCertificateModal";

export interface MatchingPair {
  id: string;
  word: string;
  image: string;
  imageUrl?: string | null;
  hint?: string;
}

interface PuzzleConfig {
  id?: string;
  title: string;
  icon: string;
  description: string;
  pairs: MatchingPair[];
}

const samplePuzzlesData: Record<string, PuzzleConfig> = {
  "shape-match": {
    title: "Word & Picture Match",
    icon: "🦁",
    description:
      "Match pictures to words, spell letter bubbles, flip memory cards, or count animals!",
    pairs: [
      { id: "1", word: "Lion", image: "🦁" },
      { id: "2", word: "Elephant", image: "🐘" },
      { id: "3", word: "Apple", image: "🍎" },
      { id: "4", word: "Sun", image: "☀️" },
    ],
  },
  "animal-shadows": {
    title: "Safari Animal Match",
    icon: "🦒",
    description:
      "Explore savanna friends with picture matching, spelling, and memory games!",
    pairs: [
      { id: "1", word: "Lion", image: "🦁" },
      { id: "2", word: "Giraffe", image: "🦒" },
      { id: "3", word: "Monkey", image: "🐒" },
      { id: "4", word: "Zebra", image: "🦓" },
    ],
  },
  "number-order": {
    title: "Letter & Phonics Match",
    icon: "🔤",
    description:
      "Listen to beginning sounds and match phonics to bright pictures!",
    pairs: [
      { id: "1", word: "Lion", image: "🦁" },
      { id: "2", word: "Apple", image: "🍎" },
      { id: "3", word: "Sun", image: "☀️" },
      { id: "4", word: "Monkey", image: "🐒" },
    ],
  },
};

function playChime(freqs: number[], duration = 0.25) {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
      gain.gain.setValueAtTime(0.16, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + idx * 0.08 + duration
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + duration);
    });
  } catch {
    // Ignore on restricted devices
  }
}

const playSuccessChime = () => playChime([523.25, 659.25, 783.99], 0.32);
const playWrongBoop = () => playChime([329.63, 277.18], 0.24);
const playLetterSnap = () => playChime([587.33, 880], 0.18);
const playFanfare = () =>
  playChime([523.25, 659.25, 783.99, 1046.5], 0.48);
const playPopSound = () => playChime([440, 554.37], 0.14);

type GameMode = "match" | "scramble" | "memory" | "count";

interface MemoryCard {
  id: string;
  pairId: string;
  type: "word" | "image";
  content: string;
  imageUrl?: string | null;
  isFlipped: boolean;
  isMatched: boolean;
}

const ANIMALS_LIST = [
  { emoji: "🐘", name: "Elephants" },
  { emoji: "🦁", name: "Lions" },
  { emoji: "🦒", name: "Giraffes" },
  { emoji: "🐒", name: "Monkeys" },
  { emoji: "🍎", name: "Apples" },
  { emoji: "⭐", name: "Stars" },
];

export default function PuzzleGamePage() {
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const puzzleSlug = Array.isArray(params?.puzzleId)
    ? params.puzzleId[0]
    : (params?.puzzleId as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const [currentPuzzle, setCurrentPuzzle] = useState<PuzzleConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeMode, setActiveMode] = useState<GameMode>("match");
  const [stars, setStars] = useState<number>(6);

  // Shared Pairs & Victory State
  const [pairs, setPairs] = useState<MatchingPair[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [celebrationMessage, setCelebrationMessage] = useState<string | null>(
    null
  );
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(
    null
  );

  // 1. Match Mode State
  const [shuffledWordIds, setShuffledWordIds] = useState<string[]>([]);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [wrongCardId, setWrongCardId] = useState<string | null>(null);
  const [successCardId, setSuccessCardId] = useState<string | null>(null);

  // 2. Letter Scramble ("Build the Word") State
  const [scrambleIndex, setScrambleIndex] = useState(0);
  const [currentSlots, setCurrentSlots] = useState<Array<string | null>>([]);
  const [availableLetters, setAvailableLetters] = useState<
    Array<{ id: string; char: string; isUsed: boolean }>
  >([]);

  // 3. Memory Card Flip State
  const [memoryCards, setMemoryCards] = useState<MemoryCard[]>([]);
  const [flippedCardIds, setFlippedCardIds] = useState<string[]>([]);
  const [isCheckingMemory, setIsCheckingMemory] = useState(false);

  // 4. Count the Animals State
  const [countTargetNumber, setCountTargetNumber] = useState(3);
  const [countAnimalEmoji, setCountAnimalEmoji] = useState("🐘");
  const [countAnimalName, setCountAnimalName] = useState("Elephants");
  const [tappedAnimals, setTappedAnimals] = useState<number[]>([]);
  const [wrongNumber, setWrongNumber] = useState<number | null>(null);

  useEffect(() => {
    setStars(getEarnedStars(effectiveSlug));
    const handleStarUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ stars?: number }>;
      if (customEvent.detail?.stars !== undefined) {
        setStars(customEvent.detail.stars);
      }
    };
    window.addEventListener("stars-updated", handleStarUpdate);
    return () => window.removeEventListener("stars-updated", handleStarUpdate);
  }, [effectiveSlug]);

  const initScrambleWord = useCallback(
    (allPairs: MatchingPair[], index: number) => {
      const pair = allPairs[index] || allPairs[0];
      if (!pair) return;

      const letters = pair.word.toUpperCase().split("");
      setCurrentSlots(new Array(letters.length).fill(null));

      const letterObjs = letters.map((char, i) => ({
        id: `${char}-${i}-${Math.random()}`,
        char,
        isUsed: false,
      }));
      setAvailableLetters([...letterObjs].sort(() => Math.random() - 0.5));
      setScrambleIndex(index);
    },
    []
  );

  const initMemoryGame = useCallback((gamePairs: MatchingPair[]) => {
    const activeSlice = gamePairs.slice(0, 4);
    const cards: MemoryCard[] = [];

    activeSlice.forEach((pair) => {
      cards.push({
        id: `img-${pair.id}`,
        pairId: pair.id,
        type: "image",
        content: pair.image,
        imageUrl: pair.imageUrl,
        isFlipped: false,
        isMatched: false,
      });
      cards.push({
        id: `word-${pair.id}`,
        pairId: pair.id,
        type: "word",
        content: pair.word,
        isFlipped: false,
        isMatched: false,
      });
    });

    setMemoryCards(cards.sort(() => Math.random() - 0.5));
    setFlippedCardIds([]);
    setIsCheckingMemory(false);
  }, []);

  const initCountRound = useCallback((announce = true) => {
    const randomCount = Math.floor(Math.random() * 5) + 1;
    const randomAnimal =
      ANIMALS_LIST[Math.floor(Math.random() * ANIMALS_LIST.length)];
    setCountTargetNumber(randomCount);
    setCountAnimalEmoji(randomAnimal.emoji);
    setCountAnimalName(randomAnimal.name);
    setTappedAnimals([]);
    setWrongNumber(null);

    if (announce) {
      speakWord(`Count the ${randomAnimal.name}! Tap each one to count.`);
    }
  }, []);

  const setupGame = useCallback(
    (gamePairs: MatchingPair[]) => {
      setPairs(gamePairs);
      setIsCompleted(false);
      setCelebrationMessage(null);

      setMatches({});
      setSelectedWordId(null);
      setWrongCardId(null);
      setSuccessCardId(null);
      const ids = gamePairs.map((p) => p.id);
      setShuffledWordIds([...ids].sort(() => Math.random() - 0.5));

      initScrambleWord(gamePairs, 0);
      initMemoryGame(gamePairs);
      initCountRound(false);
    },
    [initScrambleWord, initMemoryGame, initCountRound]
  );

  // Fetch puzzle configuration
  useEffect(() => {
    const fetchPuzzle = async () => {
      setIsLoading(true);

      if (samplePuzzlesData[puzzleSlug]) {
        const sample = samplePuzzlesData[puzzleSlug];
        setCurrentPuzzle(sample);
        setupGame(sample.pairs);
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(
            slug
          )}&type=puzzle-play`
        );
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const matched = liveActivities.find(
            (c: Record<string, unknown>) =>
              c.id === puzzleSlug ||
              (c.content as { slug?: string } | undefined)?.slug ===
                puzzleSlug ||
              (typeof c.title === "string" &&
                c.title
                  .toLowerCase()
                  .includes(String(puzzleSlug).toLowerCase()))
          );

          if (matched) {
            const rawContent =
              (matched.content as Record<string, unknown>) || {};
            const rawPairs: MatchingPair[] =
              Array.isArray(rawContent.pairs) && rawContent.pairs.length > 0
                ? (rawContent.pairs as MatchingPair[])
                : samplePuzzlesData["shape-match"].pairs;

            const puzzleData: PuzzleConfig = {
              id: String(matched.id),
              title: String(matched.title || "Puzzle Adventure"),
              icon:
                (matched.activityType as { icon?: string } | undefined)
                  ?.icon || "🧩",
              description: String(
                matched.description ||
                  matched.instructions ||
                  "Match, spell, flip, and count!"
              ),
              pairs: rawPairs,
            };

            setCurrentPuzzle(puzzleData);
            setupGame(rawPairs);
            setIsLoading(false);
            return;
          }
        }
      } catch {
        // Fallback below
      }

      const fallback = samplePuzzlesData["shape-match"];
      setCurrentPuzzle(fallback);
      setupGame(fallback.pairs);
      setIsLoading(false);
    };

    fetchPuzzle();
  }, [puzzleSlug, slug, setupGame]);

  const recordAttempt = (mode: string, data: Record<string, unknown>) => {
    addEarnedStars(effectiveSlug, 3);
    fetch("/api/admin/activity-attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companySlug: effectiveSlug,
        activityId: currentPuzzle?.id || puzzleSlug,
        data: {
          mode,
          puzzleTitle: currentPuzzle?.title,
          starsEarned: 3,
          completedAt: new Date().toISOString(),
          ...data,
        },
        isCompleted: true,
      }),
    }).catch(() => {});
  };

  const handleSwitchMode = (mode: GameMode) => {
    playPopSound();
    setActiveMode(mode);
    setIsCompleted(false);
    setCelebrationMessage(null);
    if (mode === "scramble") {
      initScrambleWord(pairs, 0);
    } else if (mode === "memory") {
      initMemoryGame(pairs);
    } else if (mode === "count") {
      initCountRound(true);
    }
  };

  /* -------------------------------------------------------------------------- */
  /* 1. MATCH MODE HANDLERS                                                     */
  /* -------------------------------------------------------------------------- */
  const handleSelectWord = (pairId: string) => {
    const pair = pairs.find((p) => p.id === pairId);
    if (!pair) return;
    if (Object.values(matches).includes(pair.word)) return;

    setSelectedWordId(selectedWordId === pairId ? null : pairId);
    setWrongCardId(null);
    speakWord(pair.word, { phonicsPrefix: true });
  };

  const handleHearCardPhonics = (e: React.MouseEvent, word: string) => {
    e.stopPropagation();
    speakWord(word, { phonicsPrefix: true });
  };

  const handleCardClick = (cardPair: MatchingPair) => {
    if (matches[cardPair.id]) {
      speakWord(cardPair.word);
      return;
    }

    if (!selectedWordId) {
      speakWord(cardPair.word);
      setWrongCardId(cardPair.id);
      setTimeout(() => setWrongCardId(null), 800);
      return;
    }

    const selectedPair = pairs.find((p) => p.id === selectedWordId);
    if (!selectedPair) return;

    if (
      selectedPair.id === cardPair.id ||
      selectedPair.word.toLowerCase() === cardPair.word.toLowerCase()
    ) {
      playSuccessChime();
      speakWord(cardPair.word);
      const nextMatches = { ...matches, [cardPair.id]: selectedPair.word };
      setMatches(nextMatches);
      setSelectedWordId(null);
      setSuccessCardId(cardPair.id);
      setTimeout(() => setSuccessCardId(null), 1000);

      if (Object.keys(nextMatches).length === pairs.length) {
        setIsCompleted(true);
        playFanfare();
        setCelebrationMessage(
          `You matched all ${pairs.length} picture and word cards!`
        );
        recordAttempt("puzzle-match", { pairsMatched: pairs.length });
      }
    } else {
      playWrongBoop();
      setWrongCardId(cardPair.id);
      setTimeout(() => setWrongCardId(null), 800);
    }
  };

  /* -------------------------------------------------------------------------- */
  /* 2. "BUILD THE WORD" LETTER SCRAMBLE HANDLERS                              */
  /* -------------------------------------------------------------------------- */
  const currentScramblePair = pairs[scrambleIndex] || pairs[0];

  const handleLetterBubbleClick = (letterObj: {
    id: string;
    char: string;
    isUsed: boolean;
  }) => {
    if (letterObj.isUsed || !currentScramblePair) return;
    const targetWord = currentScramblePair.word.toUpperCase();
    const nextSlotIdx = currentSlots.findIndex((s) => s === null);
    if (nextSlotIdx === -1) return;

    const expectedChar = targetWord[nextSlotIdx];
    if (letterObj.char === expectedChar) {
      playLetterSnap();
      speakWord(letterObj.char);

      const updatedSlots = [...currentSlots];
      updatedSlots[nextSlotIdx] = letterObj.char;
      setCurrentSlots(updatedSlots);

      setAvailableLetters((prev) =>
        prev.map((l) => (l.id === letterObj.id ? { ...l, isUsed: true } : l))
      );

      if (nextSlotIdx === targetWord.length - 1) {
        playSuccessChime();
        speakWord(`Awesome! You spelled ${currentScramblePair.word}!`);

        setTimeout(() => {
          if (scrambleIndex + 1 < pairs.length) {
            initScrambleWord(pairs, scrambleIndex + 1);
          } else {
            setIsCompleted(true);
            playFanfare();
            setCelebrationMessage(
              `Champion Speller! You spelled all ${pairs.length} words!`
            );
            recordAttempt("letter-scramble", { wordsSpelled: pairs.length });
          }
        }, 1200);
      }
    } else {
      playWrongBoop();
      speakWord(letterObj.char);
    }
  };

  const handleRemoveSlotLetter = (slotIdx: number) => {
    const char = currentSlots[slotIdx];
    if (!char) return;

    const updatedSlots = [...currentSlots];
    updatedSlots[slotIdx] = null;
    setCurrentSlots(updatedSlots);

    let restored = false;
    setAvailableLetters((prev) =>
      prev.map((l) => {
        if (!restored && l.char === char && l.isUsed) {
          restored = true;
          return { ...l, isUsed: false };
        }
        return l;
      })
    );
  };

  /* -------------------------------------------------------------------------- */
  /* 3. MEMORY CARD FLIP HANDLERS                                              */
  /* -------------------------------------------------------------------------- */
  const handleFlipCard = (card: MemoryCard) => {
    if (isCheckingMemory || card.isFlipped || card.isMatched) return;

    playPopSound();
    const nextFlipped = [...flippedCardIds, card.id];
    setFlippedCardIds(nextFlipped);

    setMemoryCards((prev) =>
      prev.map((c) => (c.id === card.id ? { ...c, isFlipped: true } : c))
    );

    if (card.type === "word") {
      speakWord(card.content);
    }

    if (nextFlipped.length === 2) {
      setIsCheckingMemory(true);
      const firstCard = memoryCards.find((c) => c.id === nextFlipped[0]);
      const secondCard = card;

      if (firstCard && firstCard.pairId === secondCard.pairId) {
        playSuccessChime();
        const matchedPair = pairs.find((p) => p.id === firstCard.pairId);
        if (matchedPair) speakWord(matchedPair.word);

        setTimeout(() => {
          setMemoryCards((prev) => {
            const updated = prev.map((c) =>
              c.pairId === firstCard.pairId
                ? { ...c, isMatched: true, isFlipped: true }
                : c
            );
            if (updated.every((c) => c.isMatched)) {
              setIsCompleted(true);
              playFanfare();
              setCelebrationMessage(
                "Memory Master! You found every matching picture and word pair!"
              );
              recordAttempt("memory-flip", {
                matchedPairs: updated.length / 2,
              });
            }
            return updated;
          });
          setFlippedCardIds([]);
          setIsCheckingMemory(false);
        }, 550);
      } else {
        playWrongBoop();
        setTimeout(() => {
          setMemoryCards((prev) =>
            prev.map((c) =>
              nextFlipped.includes(c.id) ? { ...c, isFlipped: false } : c
            )
          );
          setFlippedCardIds([]);
          setIsCheckingMemory(false);
        }, 850);
      }
    }
  };

  /* -------------------------------------------------------------------------- */
  /* 4. "COUNT THE ANIMALS" HANDLERS                                           */
  /* -------------------------------------------------------------------------- */
  const handleTapCountAnimal = (index: number) => {
    if (tappedAnimals.includes(index)) return;
    playPopSound();
    const nextTapped = [...tappedAnimals, index];
    setTappedAnimals(nextTapped);
    playNumberCount(nextTapped.length);
  };

  const handlePickNumber = (num: number) => {
    if (num === countTargetNumber) {
      playSuccessChime();
      setWrongNumber(null);
      speakWord(`Yes! There are ${num} ${countAnimalName}! Super counting!`);

      setTimeout(() => {
        setIsCompleted(true);
        playFanfare();
        setCelebrationMessage(
          `Great Counter! You counted ${countTargetNumber} ${countAnimalName} perfectly!`
        );
        recordAttempt("count-animals", { counted: countTargetNumber });
      }, 950);
    } else {
      playWrongBoop();
      setWrongNumber(num);
      speakWord("Try again! Tap each picture to count them one by one.");
      setTimeout(() => setWrongNumber(null), 800);
    }
  };

  const handleOpenCertificate = () => {
    setCertificateData({
      studentName: "Puzzle Explorer",
      activityTitle: currentPuzzle?.title || "Puzzle & Shapes Quest",
      category: "Logic & Early Numeracy",
      starsEarned: 3,
    });
    setIsCertificateOpen(true);
  };

  if (isLoading || !currentPuzzle) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm text-center space-y-3 max-w-sm w-full">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto animate-pulse">
            <HiPuzzlePiece className="w-7 h-7" />
          </div>
          <p className="text-base font-black text-slate-800 dark:text-slate-100">
            Setting up your puzzle board...
          </p>
        </div>
      </div>
    );
  }

  const selectedPairObj = pairs.find((p) => p.id === selectedWordId);

  const modeTabs: Array<{
    id: GameMode;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "match", label: "Picture Match", Icon: HiSquares2X2 },
    { id: "scramble", label: "Build the Word", Icon: HiLanguage },
    { id: "memory", label: "Memory Flip", Icon: HiRectangleStack },
    { id: "count", label: "Count Animals", Icon: HiCalculator },
  ];

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans px-4 py-6 sm:px-8 sm:py-8 flex flex-col justify-between">
      {/* Persistent Sticker Album Dock */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      <div className="max-w-5xl mx-auto w-full space-y-6">
        {/* Top Navigation Bar */}
        <nav className="flex items-center justify-between gap-4">
          <Link
            href={
              slug ? `/admin/${slug}/play/puzzle-play` : "/play/puzzle-play"
            }
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 dark:border-slate-800 transition active:scale-95"
          >
            <HiArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>All Puzzles</span>
          </Link>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold shadow-sm">
            <HiStar className="w-4 h-4 text-amber-400" />
            <span>{stars} Stars</span>
          </div>
        </nav>

        {/* Puzzle Quest Header & Mode Switcher */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-emerald-100 dark:bg-emerald-900/40 border-2 border-emerald-200 dark:border-emerald-900 flex items-center justify-center text-4xl sm:text-5xl shrink-0 select-none">
                {currentPuzzle.icon}
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  {currentPuzzle.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1 max-w-xl">
                  {currentPuzzle.description}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <ReadAloudButton
                text={`${currentPuzzle.title}. ${currentPuzzle.description}`}
                label="Listen"
              />
            </div>
          </div>

          {/* 4-Mode Tactile Selector Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {modeTabs.map((tab) => {
              const IconComp = tab.Icon;
              const isActive = activeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSwitchMode(tab.id)}
                  className={`flex items-center justify-center gap-2 px-3.5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#5B46E8] text-white border-b-4 border-b-[#3F2DB8] shadow-sm"
                      : "bg-[#F8F9FA] dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-[#ECE8FF] hover:text-[#5B46E8] border border-slate-200/80 dark:border-slate-800"
                  }`}
                >
                  <IconComp className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Interactive Game Stage */}
        <main className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-8 border border-slate-200/80 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 shadow-sm min-h-[440px] flex flex-col justify-between">
          {/* ================================================================ */}
          {/* MODE 1: PICTURE MATCH WITH PHONICS AUDIO                         */}
          {/* ================================================================ */}
          {activeMode === "match" && (
            <div className="w-full space-y-6">
              {/* Top Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-extrabold">
                    <HiCheck className="w-4 h-4 text-emerald-500" />
                    <span>
                      Matched: {Object.keys(matches).length} of {pairs.length}
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setupGame(pairs)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 text-xs font-bold transition cursor-pointer"
                >
                  <HiArrowPath className="w-4 h-4" />
                  <span>Shuffle Cards</span>
                </button>
              </div>

              {/* Selected Word Prompt Banner */}
              {selectedPairObj && !isCompleted && (
                <div className="p-4 rounded-2xl bg-[#ECE8FF] border border-indigo-200 dark:border-indigo-900 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm sm:text-base font-extrabold text-slate-800 dark:text-slate-100">
                    Selected word:{" "}
                    <span className="text-[#5B46E8] underline decoration-2">
                      {selectedPairObj.word}
                    </span>{" "}
                    — Now tap its matching picture!
                  </p>
                  <button
                    type="button"
                    onClick={(e) =>
                      handleHearCardPhonics(e, selectedPairObj.word)
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 text-[#5B46E8] border border-indigo-200 dark:border-indigo-900 text-xs font-extrabold shadow-2xs hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                  >
                    <HiSpeakerWave className="w-4 h-4" />
                    <span>Hear Word</span>
                  </button>
                </div>
              )}

              {/* Split Game Grid: Pictures Left, Word Tiles Right */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Target Image Cards */}
                <div className="lg:col-span-7 grid grid-cols-2 gap-4">
                  {pairs.map((pair) => {
                    const isMatched = Boolean(matches[pair.id]);
                    const isWrong = wrongCardId === pair.id;
                    const isSuccess = successCardId === pair.id;

                    return (
                      <div
                        key={pair.id}
                        onClick={() => handleCardClick(pair)}
                        className={`relative p-5 rounded-3xl flex flex-col items-center justify-between min-h-[185px] border-2 transition-all duration-200 cursor-pointer select-none ${
                          isMatched
                            ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-400 border-b-4 border-b-emerald-500"
                            : isWrong
                            ? "bg-rose-50 dark:bg-rose-950/40 border-rose-400 animate-shake"
                            : isSuccess
                            ? "bg-amber-50 dark:bg-amber-950/40 border-amber-400 scale-102"
                            : selectedWordId
                            ? "bg-[#F8F9FA] dark:bg-slate-950 hover:bg-[#ECE8FF]/40 border-dashed border-[#7C5DFA]"
                            : "bg-[#F8F9FA] dark:bg-slate-950 border-slate-200/90 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleHearCardPhonics(e, pair.word)}
                          className="absolute top-3 left-3 w-8 h-8 rounded-full bg-white dark:bg-slate-900 hover:bg-[#ECE8FF] text-slate-600 dark:text-slate-300 hover:text-[#5B46E8] border border-slate-200 dark:border-slate-800 flex items-center justify-center shadow-2xs transition cursor-pointer"
                          title="Hear Phonics"
                        >
                          <HiSpeakerWave className="w-4 h-4" />
                        </button>

                        {pair.imageUrl ? (
                          <img
                            src={pair.imageUrl}
                            alt={pair.word}
                            className="w-24 h-24 object-contain rounded-xl my-2"
                          />
                        ) : (
                          <div className="text-6xl sm:text-7xl my-2 select-none">
                            {pair.image}
                          </div>
                        )}

                        {isMatched ? (
                          <div className="w-full py-2 px-3 rounded-2xl bg-emerald-500 text-white font-black text-base sm:text-lg text-center flex items-center justify-center gap-1.5 shadow-2xs">
                            <HiCheck className="w-5 h-5" />
                            <span>{matches[pair.id]}</span>
                          </div>
                        ) : (
                          <div className="w-full py-2 px-3 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-xs font-bold text-center">
                            {selectedWordId ? "Tap to match here" : "Picture Card"}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Word Chips Pool */}
                <div className="lg:col-span-5 bg-[#F8F9FA] dark:bg-slate-950 p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between min-h-[370px]">
                  <div className="space-y-3">
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        Word Tiles
                      </h2>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                        Tap a word to hear it aloud, then tap its matching picture
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 pt-1">
                      {shuffledWordIds.map((id) => {
                        const pair = pairs.find((p) => p.id === id);
                        if (!pair) return null;
                        const isMatched = Object.values(matches).includes(
                          pair.word
                        );
                        const isSelected = selectedWordId === id;

                        return (
                          <button
                            key={id}
                            type="button"
                            disabled={isMatched}
                            onClick={() => handleSelectWord(id)}
                            className={`py-3.5 px-4 rounded-2xl font-black text-lg transition-all duration-150 flex items-center justify-between cursor-pointer ${
                              isMatched
                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700/50 border border-emerald-200 dark:border-emerald-900 cursor-not-allowed line-through"
                                : isSelected
                                ? "bg-[#5B46E8] text-white border-b-4 border-b-[#3F2DB8] shadow-md -translate-y-0.5"
                                : "bg-white dark:bg-slate-900 hover:bg-[#ECE8FF]/60 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 active:translate-y-0.5"
                            }`}
                          >
                            <span>{pair.word}</span>
                            <HiSpeakerWave
                              className={`w-5 h-5 ${
                                isSelected ? "text-white" : "text-slate-400"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 pt-3 border-t border-slate-200/80 dark:border-slate-800 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                    {pairs.length - Object.keys(matches).length} words remaining
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* MODE 2: "BUILD THE WORD" LETTER SCRAMBLE                         */}
          {/* ================================================================ */}
          {activeMode === "scramble" && currentScramblePair && (
            <div className="w-full flex flex-col items-center space-y-6">
              <div className="w-full flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs sm:text-sm font-extrabold text-[#5B46E8] bg-[#ECE8FF] px-3 py-1.5 rounded-xl">
                  Word {scrambleIndex + 1} of {pairs.length}
                </span>
                <button
                  type="button"
                  onClick={() => initScrambleWord(pairs, scrambleIndex)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 text-xs font-bold transition cursor-pointer"
                >
                  <HiArrowPath className="w-4 h-4" />
                  <span>Reset Letters</span>
                </button>
              </div>

              {/* Target Picture & Phonics Button */}
              <div className="flex flex-col items-center gap-3">
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-200 dark:border-amber-900 flex items-center justify-center text-7xl sm:text-8xl select-none shadow-2xs">
                  {currentScramblePair.image}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    speakWord(currentScramblePair.word, { phonicsPrefix: true })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-900 font-extrabold text-xs sm:text-sm transition cursor-pointer"
                >
                  <HiSpeakerWave className="w-4 h-4 text-amber-500" />
                  <span>Hear Word ({currentScramblePair.word})</span>
                </button>
              </div>

              {/* Letter Slots */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                {currentSlots.map((char, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleRemoveSlotLetter(idx)}
                    className={`w-13 h-15 sm:w-16 sm:h-18 rounded-2xl flex items-center justify-center text-2xl sm:text-3xl font-black transition-all cursor-pointer ${
                      char
                        ? "bg-[#5B46E8] text-white border-b-4 border-b-[#3F2DB8] shadow-sm"
                        : "bg-[#F8F9FA] dark:bg-slate-950 text-slate-300 border-2 border-dashed border-slate-300 dark:border-slate-700"
                    }`}
                    title={char ? "Tap to return letter" : "Empty letter slot"}
                  >
                    {char || ""}
                  </button>
                ))}
              </div>

              {/* Letter Bubbles Tray */}
              <div className="w-full max-w-xl bg-[#F8F9FA] dark:bg-slate-950 p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 text-center space-y-3">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Tap the letter tiles in order to spell the word
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {availableLetters.map((letter) => (
                    <button
                      key={letter.id}
                      type="button"
                      disabled={letter.isUsed}
                      onClick={() => handleLetterBubbleClick(letter)}
                      className={`w-13 h-13 sm:w-15 sm:h-15 rounded-2xl font-black text-2xl flex items-center justify-center transition-all cursor-pointer ${
                        letter.isUsed
                          ? "bg-slate-200/60 dark:bg-slate-700/60 text-slate-400 opacity-35 cursor-not-allowed"
                          : "bg-amber-300 hover:bg-amber-400 text-amber-950 border-b-4 border-b-amber-500 shadow-sm hover:-translate-y-0.5 active:translate-y-0.5"
                      }`}
                    >
                      {letter.char}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* MODE 3: MEMORY CARD FLIP CONCENTRATION                           */}
          {/* ================================================================ */}
          {activeMode === "memory" && (
            <div className="w-full space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-200">
                  Flip two cards to match each picture with its word
                </span>
                <button
                  type="button"
                  onClick={() => initMemoryGame(pairs)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 text-xs font-bold transition cursor-pointer"
                >
                  <HiArrowPath className="w-4 h-4" />
                  <span>Shuffle Cards</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto">
                {memoryCards.map((card) => {
                  const isRevealed = card.isFlipped || card.isMatched;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleFlipCard(card)}
                      className={`h-36 sm:h-40 rounded-3xl flex flex-col items-center justify-center p-4 border-2 transition-all duration-200 cursor-pointer select-none ${
                        card.isMatched
                          ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 border-b-4 border-b-emerald-500"
                          : isRevealed
                          ? "bg-white dark:bg-slate-900 border-[#5B46E8] border-b-4 border-b-[#5B46E8] shadow-md"
                          : "bg-[#5B46E8] hover:bg-[#4C38D6] border-[#4C38D6] border-b-4 border-b-[#3725A8] text-white shadow-sm hover:-translate-y-0.5 active:translate-y-0.5"
                      }`}
                    >
                      {isRevealed ? (
                        card.type === "image" ? (
                          <span className="text-5xl sm:text-6xl">
                            {card.content}
                          </span>
                        ) : (
                          <div className="text-center">
                            <span className="text-lg sm:text-xl font-black text-slate-900 dark:text-white block">
                              {card.content}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B46E8] mt-1">
                              <HiSpeakerWave className="w-3.5 h-3.5" />
                              <span>Word</span>
                            </span>
                          </div>
                        )
                      ) : (
                        <div className="flex flex-col items-center gap-1.5">
                          <HiStar className="w-8 h-8 text-amber-300" />
                          <span className="text-xs font-extrabold tracking-wide text-indigo-100">
                            Tap to Flip
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* MODE 4: "COUNT THE ANIMALS" NUMERACY                             */}
          {/* ================================================================ */}
          {activeMode === "count" && (
            <div className="w-full flex flex-col items-center space-y-6">
              <div className="w-full flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-200">
                  Tap each {countAnimalName.toLowerCase()} to count aloud, then
                  pick the number
                </span>
                <button
                  type="button"
                  onClick={() => initCountRound(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8F9FA] dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 text-xs font-bold transition cursor-pointer"
                >
                  <HiArrowPath className="w-4 h-4" />
                  <span>New Round</span>
                </button>
              </div>

              {/* Counting Arena */}
              <div className="w-full min-h-[190px] bg-emerald-50/60 dark:bg-emerald-950/40 border-2 border-dashed border-emerald-200 dark:border-emerald-900 rounded-3xl p-6 flex flex-wrap items-center justify-center gap-6">
                {Array.from({ length: countTargetNumber }).map((_, idx) => {
                  const isTapped = tappedAnimals.includes(idx);
                  const orderNum = tappedAnimals.indexOf(idx) + 1;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleTapCountAnimal(idx)}
                      className={`relative p-3 rounded-3xl transition-all cursor-pointer ${
                        isTapped
                          ? "bg-white dark:bg-slate-900 border-2 border-emerald-400 shadow-md scale-110"
                          : "hover:scale-105 active:scale-95"
                      }`}
                      title="Tap to count"
                    >
                      <span className="text-6xl sm:text-7xl block select-none">
                        {countAnimalEmoji}
                      </span>
                      {isTapped && (
                        <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shadow-xs">
                          {orderNum}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Number Selection Buttons */}
              <div className="text-center space-y-3">
                <p className="text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-200">
                  How many {countAnimalName.toLowerCase()} did you count?
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {[1, 2, 3, 4, 5].map((num) => {
                    const isWrong = wrongNumber === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => handlePickNumber(num)}
                        className={`w-15 h-15 sm:w-18 sm:h-18 rounded-2xl font-black text-2xl sm:text-3xl transition-all cursor-pointer flex items-center justify-center ${
                          isWrong
                            ? "bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border-2 border-rose-400 animate-shake"
                            : "bg-amber-300 hover:bg-amber-400 text-amber-950 border-b-4 border-b-amber-500 shadow-sm hover:-translate-y-0.5 active:translate-y-0.5"
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Victory Celebration Modal */}
      {isCompleted && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-7 sm:p-9 max-w-md w-full text-center shadow-2xl border border-slate-200 dark:border-slate-800 border-b-4 border-b-amber-300 space-y-5">
            <div className="w-20 h-20 rounded-3xl bg-[#FFFBEB] dark:bg-slate-950 border-2 border-amber-200 dark:border-amber-900 flex items-center justify-center mx-auto text-amber-400">
              <HiSparkles className="w-11 h-11" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-black">
                <HiStar className="w-4 h-4 text-amber-500" />
                <span>+3 Golden Stars Earned</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                Super Explorer!
              </h2>
              <p className="text-sm sm:text-base font-medium text-slate-500 dark:text-slate-400">
                {celebrationMessage}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsCompleted(false);
                  if (activeMode === "match") setupGame(pairs);
                  else if (activeMode === "scramble") initScrambleWord(pairs, 0);
                  else if (activeMode === "memory") initMemoryGame(pairs);
                  else if (activeMode === "count") initCountRound(true);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white border-b-4 border-b-[#3F2DB8] font-extrabold text-sm transition active:translate-y-0.5 cursor-pointer"
              >
                <HiArrowPath className="w-4 h-4" />
                <span>Play Again</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsCompleted(false);
                  handleOpenCertificate();
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-[#ECE8FF] hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#5B46E8] font-extrabold text-sm transition cursor-pointer"
              >
                <HiAcademicCap className="w-4 h-4" />
                <span>Diploma</span>
              </button>
            </div>

            <div>
              <Link
                href={
                  slug ? `/admin/${slug}/play/puzzle-play` : "/play/puzzle-play"
                }
                className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition"
              >
                Choose a different puzzle
              </Link>
            </div>
          </div>
        </div>
      )}

      {certificateData && (
        <PupilCertificateModal
          isOpen={isCertificateOpen}
          onClose={() => setIsCertificateOpen(false)}
          data={certificateData}
        />
      )}

      <footer className="max-w-5xl mx-auto w-full mt-8 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Switch between Picture Match, Spelling, Memory Flip, and Counting anytime
        </p>
      </footer>

      <style jsx>{`
        @keyframes shake {
          0%,
          100% {
            transform: translateX(0);
          }
          25% {
            transform: translateX(-6px);
          }
          75% {
            transform: translateX(6px);
          }
        }
        .animate-shake {
          animation: shake 0.35s ease-in-out;
        }
      `}</style>
    </div>
  );
}