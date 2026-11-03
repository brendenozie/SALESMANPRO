// app/admin/[slug]/play/puzzle-play/[puzzleId]/page.tsx
"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { speakWord, playNumberCount } from '@/lib/school/phonicsUtils';
import { addEarnedStars } from '@/lib/school/rewardStore';
import StickerAlbumModal from '@/components/school/StickerAlbumModal';
import ReadAloudButton from '@/components/school/ReadAloudButton';
import PupilCertificateModal, { CertificateData } from '@/components/school/PupilCertificateModal';

export interface MatchingPair {
  id: string;
  word: string;
  image: string; // Emoji or image URL
  imageUrl?: string | null;
  hint?: string;
}

// Built-in starter matching puzzles with child-friendly themes
const samplePuzzlesData: Record<
  string,
  {
    title: string;
    icon: string;
    description: string;
    pairs: MatchingPair[];
  }
> = {
  'shape-match': {
    title: 'Word & Picture Match Fun',
    icon: '🦁',
    description: 'Match words, spell letters, flip memory cards, or count animals!',
    pairs: [
      { id: '1', word: 'Lion', image: '🦁' },
      { id: '2', word: 'Elephant', image: '🐘' },
      { id: '3', word: 'Apple', image: '🍎' },
      { id: '4', word: 'Sun', image: '☀️' },
    ],
  },
  'animal-shadows': {
    title: 'Safari Animal Match',
    icon: '🦒',
    description: 'Explore wild savanna friends with matching and spelling puzzles!',
    pairs: [
      { id: '1', word: 'Lion', image: '🦁' },
      { id: '2', word: 'Giraffe', image: '🦒' },
      { id: '3', word: 'Monkey', image: '🐒' },
      { id: '4', word: 'Zebra', image: '🦓' },
    ],
  },
  'number-order': {
    title: 'Letter & Phonics Match',
    icon: '🔤',
    description: 'Hear beginning sounds and match phonics to bright pictures!',
    pairs: [
      { id: '1', word: 'Lion', image: '🦁' },
      { id: '2', word: 'Apple', image: '🍎' },
      { id: '3', word: 'Sun', image: '☀️' },
      { id: '4', word: 'Monkey', image: '🐒' },
    ],
  },
};

// Web Audio sound synthesizer for pure offline delight
function playChime(freqs: number[], duration = 0.25) {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
      gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + duration);
    });
  } catch {}
}

const playSuccessChime = () => playChime([523.25, 659.25, 783.99], 0.35); // C5 - E5 - G5
const playWrongBoop = () => playChime([329.63, 277.18], 0.25); // E4 - C#4
const playLetterSnap = () => playChime([587.33, 880], 0.18); // D5 - A5
const playFanfare = () => playChime([523.25, 659.25, 783.99, 1046.5], 0.55); // C5-E5-G5-C6
const playPopSound = () => playChime([440, 554.37], 0.15);

type GameMode = 'match' | 'scramble' | 'memory' | 'count';

interface MemoryCard {
  id: string;
  pairId: string;
  type: 'word' | 'image';
  content: string;
  imageUrl?: string | null;
  isFlipped: boolean;
  isMatched: boolean;
}

export default function PuzzleGamePage() {
  const params = useParams();
  const slug = Array.isArray(params.slug) ? params.slug[0] : (params.slug as string) || '';
  const puzzleSlug = Array.isArray(params.puzzleId) ? params.puzzleId[0] : (params.puzzleId as string) || '';

  const [currentPuzzle, setCurrentPuzzle] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeMode, setActiveMode] = useState<GameMode>('match');

  // Shared Pairs
  const [pairs, setPairs] = useState<MatchingPair[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [celebrationMessage, setCelebrationMessage] = useState<string | null>(null);

  // 1. Match Mode State
  const [shuffledWordIds, setShuffledWordIds] = useState<string[]>([]);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [wrongCardId, setWrongCardId] = useState<string | null>(null);
  const [successCardId, setSuccessCardId] = useState<string | null>(null);

  // 2. Letter Scramble ("Build the Word") State
  const [scrambleIndex, setScrambleIndex] = useState(0);
  const [currentSlots, setCurrentSlots] = useState<Array<string | null>>([]);
  const [availableLetters, setAvailableLetters] = useState<Array<{ id: string; char: string; isUsed: boolean }>>([]);

  // 3. Memory Card Flip State
  const [memoryCards, setMemoryCards] = useState<MemoryCard[]>([]);
  const [flippedCardIds, setFlippedCardIds] = useState<string[]>([]);
  const [isCheckingMemory, setIsCheckingMemory] = useState(false);

  // 4. Count the Animals State
  const [countTargetNumber, setCountTargetNumber] = useState(3);
  const [countAnimalEmoji, setCountAnimalEmoji] = useState('🐘');
  const [tappedAnimals, setTappedAnimals] = useState<number[]>([]);
  const [countSuccess, setCountSuccess] = useState(false);

  // Fetch puzzle configuration
  useEffect(() => {
    const fetchPuzzle = async () => {
      setIsLoading(true);

      // 1. Check sample puzzles data first
      if (samplePuzzlesData[puzzleSlug as keyof typeof samplePuzzlesData]) {
        const sample = samplePuzzlesData[puzzleSlug as keyof typeof samplePuzzlesData];
        setCurrentPuzzle(sample);
        setupGame(sample.pairs);
        setIsLoading(false);
        return;
      }

      // 2. Fetch from activities API
      try {
        const response = await fetch(`/api/admin/activities?companySlug=${encodeURIComponent(slug)}&type=puzzle-play`);
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const matched = liveActivities.find(
            (c: any) =>
              c.id === puzzleSlug ||
              c.content?.slug === puzzleSlug ||
              (c.title && c.title.toLowerCase().includes(String(puzzleSlug).toLowerCase()))
          );

          if (matched) {
            const rawContent = matched.content || {};
            const rawPairs: MatchingPair[] = Array.isArray(rawContent.pairs) && rawContent.pairs.length > 0
              ? rawContent.pairs
              : samplePuzzlesData['shape-match'].pairs;

            const puzzleData = {
              title: matched.title,
              icon: matched.activityType?.icon || '🧩',
              description: matched.description || matched.instructions || 'Match, spell, flip, and count!',
              pairs: rawPairs,
            };

            setCurrentPuzzle(puzzleData);
            setupGame(rawPairs);
            setIsLoading(false);
            return;
          }
        }
      } catch (e: any) {
        console.error("Failed to fetch puzzle from API:", e);
      }

      // 3. Fallback to default sample
      const fallback = samplePuzzlesData['shape-match'];
      setCurrentPuzzle(fallback);
      setupGame(fallback.pairs);
      setIsLoading(false);
    };

    fetchPuzzle();
  }, [puzzleSlug, slug]);

  // Setup / Reset the game boards
  const setupGame = (gamePairs: MatchingPair[]) => {
    setPairs(gamePairs);
    setIsCompleted(false);
    setCelebrationMessage(null);

    // Setup Match Mode
    setMatches({});
    setSelectedWordId(null);
    setWrongCardId(null);
    setSuccessCardId(null);
    const ids = gamePairs.map((p) => p.id);
    setShuffledWordIds([...ids].sort(() => Math.random() - 0.5));

    // Setup Scramble Mode
    initScrambleWord(gamePairs, 0);

    // Setup Memory Cards
    initMemoryGame(gamePairs);

    // Setup Count Animals
    initCountRound();
  };

  // Switch game mode
  const handleSwitchMode = (mode: GameMode) => {
    setActiveMode(mode);
    setIsCompleted(false);
    setCelebrationMessage(null);
    if (mode === 'scramble') {
      initScrambleWord(pairs, 0);
    } else if (mode === 'memory') {
      initMemoryGame(pairs);
    } else if (mode === 'count') {
      initCountRound();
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

    // Phonics Pronunciation on Tap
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
      setTimeout(() => setWrongCardId(null), 900);
      return;
    }

    const selectedPair = pairs.find((p) => p.id === selectedWordId);
    if (!selectedPair) return;

    if (selectedPair.id === cardPair.id || selectedPair.word.toLowerCase() === cardPair.word.toLowerCase()) {
      // CORRECT MATCH!
      playSuccessChime();
      speakWord(cardPair.word);
      const nextMatches = { ...matches, [cardPair.id]: selectedPair.word };
      setMatches(nextMatches);
      setSelectedWordId(null);
      setSuccessCardId(cardPair.id);
      setTimeout(() => setSuccessCardId(null), 1200);

      if (Object.keys(nextMatches).length === pairs.length) {
        setIsCompleted(true);
        playFanfare();
        addEarnedStars(slug, 3);
        setCelebrationMessage(`🎉 Super Star! You matched all ${pairs.length} cards! ⭐⭐⭐`);
        recordAttempt('puzzle-match', { pairsMatched: pairs.length });
      }
    } else {
      // WRONG MATCH
      playWrongBoop();
      setWrongCardId(cardPair.id);
      setTimeout(() => setWrongCardId(null), 900);
    }
  };

  /* -------------------------------------------------------------------------- */
  /* 2. "BUILD THE WORD" LETTER SCRAMBLE HANDLERS                              */
  /* -------------------------------------------------------------------------- */
  const currentScramblePair = pairs[scrambleIndex] || pairs[0];

  const initScrambleWord = (allPairs: MatchingPair[], index: number) => {
    const pair = allPairs[index] || allPairs[0];
    if (!pair) return;

    const letters = pair.word.toUpperCase().split('');
    setCurrentSlots(new Array(letters.length).fill(null));

    // Scramble letters
    const letterObjs = letters.map((char, i) => ({
      id: `${char}-${i}-${Math.random()}`,
      char,
      isUsed: false,
    }));
    setAvailableLetters([...letterObjs].sort(() => Math.random() - 0.5));
    setScrambleIndex(index);
  };

  const handleLetterBubbleClick = (letterObj: { id: string; char: string; isUsed: boolean }) => {
    if (letterObj.isUsed) return;
    const targetWord = currentScramblePair.word.toUpperCase();
    const nextSlotIdx = currentSlots.findIndex((s) => s === null);
    if (nextSlotIdx === -1) return;

    // Check if letter matches the exact expected character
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

      // Check if word completed
      if (nextSlotIdx === targetWord.length - 1) {
        playSuccessChime();
        addEarnedStars(slug, 3);
        speakWord(`Awesome! You spelled ${currentScramblePair.word}!`);

        setTimeout(() => {
          if (scrambleIndex + 1 < pairs.length) {
            initScrambleWord(pairs, scrambleIndex + 1);
          } else {
            setIsCompleted(true);
            playFanfare();
            setCelebrationMessage(`🎉 Champion Speller! You spelled all ${pairs.length} words! 🔤⭐⭐⭐`);
            recordAttempt('letter-scramble', { wordsSpelled: pairs.length });
          }
        }, 1500);
      }
    } else {
      playWrongBoop();
      speakWord(letterObj.char);
    }
  };

  const handleRemoveSlotLetter = (slotIdx: number) => {
    const char = currentSlots[slotIdx];
    if (!char) return;

    // Put letter back
    const updatedSlots = [...currentSlots];
    updatedSlots[slotIdx] = null;
    setCurrentSlots(updatedSlots);

    // Mark one matching used letter as unused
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
  const initMemoryGame = (gamePairs: MatchingPair[]) => {
    const activeSlice = gamePairs.slice(0, 4);
    const cards: MemoryCard[] = [];

    activeSlice.forEach((pair) => {
      // Image Card
      cards.push({
        id: `img-${pair.id}`,
        pairId: pair.id,
        type: 'image',
        content: pair.image,
        imageUrl: pair.imageUrl,
        isFlipped: false,
        isMatched: false,
      });
      // Word Card
      cards.push({
        id: `word-${pair.id}`,
        pairId: pair.id,
        type: 'word',
        content: pair.word,
        isFlipped: false,
        isMatched: false,
      });
    });

    setMemoryCards(cards.sort(() => Math.random() - 0.5));
    setFlippedCardIds([]);
    setIsCheckingMemory(false);
  };

  const handleFlipCard = (card: MemoryCard) => {
    if (isCheckingMemory || card.isFlipped || card.isMatched) return;

    playPopSound();
    const nextFlipped = [...flippedCardIds, card.id];
    setFlippedCardIds(nextFlipped);

    // Flip the tapped card
    setMemoryCards((prev) =>
      prev.map((c) => (c.id === card.id ? { ...c, isFlipped: true } : c))
    );

    if (card.type === 'word') {
      speakWord(card.content);
    }

    if (nextFlipped.length === 2) {
      setIsCheckingMemory(true);
      const firstCard = memoryCards.find((c) => c.id === nextFlipped[0]);
      const secondCard = card;

      if (firstCard && firstCard.pairId === secondCard.pairId) {
        // MATCH!
        playSuccessChime();
        const matchedPair = pairs.find((p) => p.id === firstCard.pairId);
        if (matchedPair) speakWord(matchedPair.word);

        setTimeout(() => {
          setMemoryCards((prev) =>
            prev.map((c) =>
              c.pairId === firstCard.pairId ? { ...c, isMatched: true, isFlipped: true } : c
            )
          );
          setFlippedCardIds([]);
          setIsCheckingMemory(false);

          // Check if all memory cards matched
          const remaining = memoryCards.filter(
            (c) => !c.isMatched && c.pairId !== firstCard.pairId
          );
          if (remaining.length === 0) {
            setIsCompleted(true);
            playFanfare();
            addEarnedStars(slug, 3);
            setCelebrationMessage(`🎉 Memory Master! You matched all pairs! 🃏⭐⭐⭐`);
            recordAttempt('memory-flip', { matchedPairs: 4 });
          }
        }, 600);
      } else {
        // MISMATCH - Flip back
        playWrongBoop();
        setTimeout(() => {
          setMemoryCards((prev) =>
            prev.map((c) =>
              nextFlipped.includes(c.id) ? { ...c, isFlipped: false } : c
            )
          );
          setFlippedCardIds([]);
          setIsCheckingMemory(false);
        }, 900);
      }
    }
  };

  /* -------------------------------------------------------------------------- */
  /* 4. "COUNT THE ANIMALS" HANDLERS                                           */
  /* -------------------------------------------------------------------------- */
  const animalsList = [
    { emoji: '🐘', name: 'Elephants' },
    { emoji: '🦁', name: 'Lions' },
    { emoji: '🦒', name: 'Giraffes' },
    { emoji: '🐒', name: 'Monkeys' },
    { emoji: '🍎', name: 'Apples' },
    { emoji: '⭐', name: 'Stars' },
  ];

  const initCountRound = () => {
    const randomCount = Math.floor(Math.random() * 5) + 1; // 1 to 5
    const randomAnimal = animalsList[Math.floor(Math.random() * animalsList.length)];
    setCountTargetNumber(randomCount);
    setCountAnimalEmoji(randomAnimal.emoji);
    setTappedAnimals([]);
    setCountSuccess(false);

    speakWord(`Count the ${randomAnimal.name}! Tap them to count.`);
  };

  const handleTapCountAnimal = (index: number) => {
    if (tappedAnimals.includes(index)) return;
    playPopSound();
    const nextTapped = [...tappedAnimals, index];
    setTappedAnimals(nextTapped);
    playNumberCount(nextTapped.length);
  };

  const handlePickNumber = (num: number) => {
    if (num === countTargetNumber) {
      // CORRECT COUNT!
      playSuccessChime();
      addEarnedStars(slug, 3);
      setCountSuccess(true);
      speakWord(`Yes! There are ${num} ${countAnimalEmoji}! Super counting!`);

      setTimeout(() => {
        setIsCompleted(true);
        playFanfare();
        setCelebrationMessage(`🎉 Great Counter! You counted ${countTargetNumber} ${countAnimalEmoji} perfectly! 🔢⭐⭐⭐`);
        recordAttempt('count-animals', { counted: countTargetNumber });
      }, 1200);
    } else {
      playWrongBoop();
      speakWord(`Try again! Tap each one to count.`);
    }
  };

  /* -------------------------------------------------------------------------- */
  /* Shared Attempt Recorder                                                    */
  /* -------------------------------------------------------------------------- */
  const recordAttempt = (mode: string, data: any) => {
    try {
      addEarnedStars(slug, 3);
      fetch('/api/admin/activity-attempts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companySlug: slug,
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
    } catch {}
  };

  if (isLoading || !currentPuzzle) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-400 to-green-500 text-white text-3xl font-black">
        Loading fun activities... 🧩
      </div>
    );
  }

  const selectedPairObj = pairs.find((p) => p.id === selectedWordId);

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-300 via-emerald-300 to-cyan-400 p-4 sm:p-6 flex flex-col items-center justify-center relative overflow-hidden">
      {/* Floating Bubbles */}
      <div className="absolute top-10 left-10 w-44 h-44 bg-yellow-300 rounded-full mix-blend-overlay filter blur-xl opacity-60 animate-blob-slow pointer-events-none"></div>
      <div className="absolute bottom-10 right-10 w-52 h-52 bg-pink-300 rounded-full mix-blend-overlay filter blur-xl opacity-60 animate-blob-slow animation-delay-1000 pointer-events-none"></div>

      {/* Gamification Star Jar & Sticker Album Trigger */}
      <StickerAlbumModal schoolSlug={slug} />

      {/* Back to Puzzles Hub */}
      <Link
        href={slug ? `/admin/${slug}/play/puzzle-play` : '/play'}
        className="absolute top-6 left-6 text-5xl sm:text-6xl animate-bounce z-20"
        aria-label="Go back to puzzles"
      >
        🏡
      </Link>

      {/* Title & Instructions Banner */}
      <div className="text-center z-10 mb-4 max-w-3xl px-4">
        <h1 className="text-4xl sm:text-6xl font-black text-white drop-shadow-md">
          {currentPuzzle.title} {currentPuzzle.icon}
        </h1>
        <p className="text-xl sm:text-2xl font-bold text-emerald-950/80 mt-2">
          {currentPuzzle.description}
        </p>

        {/* 4 Multi-Sensory Game Mode Selectors */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button
            onClick={() => handleSwitchMode('match')}
            className={`px-4 py-2 rounded-2xl font-black text-sm sm:text-base transition-all shadow-md flex items-center gap-2 ${
              activeMode === 'match'
                ? 'bg-amber-400 text-amber-950 scale-105 ring-4 ring-white'
                : 'bg-white/80 text-emerald-900 hover:bg-white'
            }`}
          >
            <span>🧩 Picture Match</span>
          </button>

          <button
            onClick={() => handleSwitchMode('scramble')}
            className={`px-4 py-2 rounded-2xl font-black text-sm sm:text-base transition-all shadow-md flex items-center gap-2 ${
              activeMode === 'scramble'
                ? 'bg-amber-400 text-amber-950 scale-105 ring-4 ring-white'
                : 'bg-white/80 text-emerald-900 hover:bg-white'
            }`}
          >
            <span>🔤 Build the Word</span>
          </button>

          <button
            onClick={() => handleSwitchMode('memory')}
            className={`px-4 py-2 rounded-2xl font-black text-sm sm:text-base transition-all shadow-md flex items-center gap-2 ${
              activeMode === 'memory'
                ? 'bg-amber-400 text-amber-950 scale-105 ring-4 ring-white'
                : 'bg-white/80 text-emerald-900 hover:bg-white'
            }`}
          >
            <span>🃏 Memory Flip</span>
          </button>

          <button
            onClick={() => handleSwitchMode('count')}
            className={`px-4 py-2 rounded-2xl font-black text-sm sm:text-base transition-all shadow-md flex items-center gap-2 ${
              activeMode === 'count'
                ? 'bg-amber-400 text-amber-950 scale-105 ring-4 ring-white'
                : 'bg-white/80 text-emerald-900 hover:bg-white'
            }`}
          >
            <span>🔢 Count Animals</span>
          </button>
        </div>
      </div>

      {/* Main Interactive Game Board Container */}
      <div className="relative bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-3xl shadow-2xl p-6 sm:p-8 max-w-5xl w-full flex flex-col items-center z-10 border-4 border-white/60 min-h-[460px]">
        {/* ==================================================================== */}
        {/* MODE 1: PICTURE MATCH WITH PHONICS AUDIO SPEECH                      */}
        {/* ==================================================================== */}
        {activeMode === 'match' && (
          <div className="w-full">
            {/* Header Status Bar */}
            <div className="w-full flex items-center justify-between mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-2xl">⭐</span>
                <span className="text-base sm:text-lg font-black text-emerald-700 dark:text-emerald-400">
                  Matched: {Object.keys(matches).length} of {pairs.length}
                </span>
              </div>
              <button
                onClick={() => setupGame(pairs)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
              >
                <span>🔄 Shuffle & Restart</span>
              </button>
            </div>

            {/* Selected Word Helper Banner */}
            {selectedPairObj && !isCompleted && (
              <div className="w-full mb-6 p-4 rounded-2xl bg-gradient-to-r from-blue-500 to-indigo-600 text-white flex items-center justify-between shadow-lg animate-pulse">
                <div className="flex items-center gap-3">
                  <span className="text-3xl font-black">👉</span>
                  <span className="text-lg sm:text-2xl font-extrabold tracking-wide">
                    Selected: <strong className="underline decoration-yellow-300">"{selectedPairObj.word}"</strong> — Tap its matching picture!
                  </span>
                </div>
                <button
                  onClick={(e) => handleHearCardPhonics(e, selectedPairObj.word)}
                  className="px-3 py-1.5 rounded-xl bg-white text-indigo-700 font-black text-sm flex items-center gap-1 shadow hover:scale-105"
                  title="Hear pronunciation aloud"
                >
                  <span>🔊 Listen</span>
                </button>
              </div>
            )}

            {/* Cards Grid & Word Chips */}
            <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* LEFT: Target Image Cards */}
              <div className="lg:col-span-7 grid grid-cols-2 gap-4">
                {pairs.map((pair) => {
                  const isMatched = Boolean(matches[pair.id]);
                  const isWrong = wrongCardId === pair.id;
                  const isSuccess = successCardId === pair.id;

                  return (
                    <div
                      key={pair.id}
                      onClick={() => handleCardClick(pair)}
                      className={`relative p-5 rounded-3xl flex flex-col items-center justify-between min-h-[190px] border-4 transition-all duration-300 cursor-pointer select-none ${
                        isMatched
                          ? 'bg-gradient-to-br from-emerald-50 to-green-100 dark:bg-emerald-950/40 border-emerald-500 shadow-md scale-98'
                          : isWrong
                          ? 'bg-rose-50 border-rose-500 shadow-lg animate-shake'
                          : isSuccess
                          ? 'bg-amber-50 border-amber-400 shadow-xl scale-105'
                          : selectedWordId
                          ? 'bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50/80 border-dashed border-indigo-400 shadow-sm hover:scale-102'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 shadow-sm hover:shadow'
                      }`}
                    >
                      {/* Hear Pronunciation Button */}
                      <button
                        type="button"
                        onClick={(e) => handleHearCardPhonics(e, pair.word)}
                        className="absolute top-3 left-3 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-700 hover:bg-yellow-300 text-slate-700 hover:text-amber-950 text-sm flex items-center justify-center shadow-md transition"
                        title="Hear Phonics"
                      >
                        🔊
                      </button>

                      {/* Image / Emoji */}
                      {pair.imageUrl ? (
                        <img
                          src={pair.imageUrl}
                          alt={pair.word}
                          className="w-24 h-24 object-contain rounded-xl mb-2"
                        />
                      ) : (
                        <div className="text-7xl sm:text-8xl mb-2 drop-shadow-sm transition-transform hover:scale-110">
                          {pair.image}
                        </div>
                      )}

                      {/* Matching Slot / Matched Word Badge */}
                      {isMatched ? (
                        <div className="w-full py-2 px-3 rounded-2xl bg-emerald-600 text-white font-black text-xl sm:text-2xl text-center shadow-md flex items-center justify-center gap-1.5 animate-pop">
                          <span>✓</span>
                          <span>{matches[pair.id]}</span>
                        </div>
                      ) : (
                        <div className="w-full py-2 px-3 rounded-2xl bg-white dark:bg-slate-700 border-2 border-dashed border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 text-xs sm:text-sm font-bold text-center">
                          {selectedWordId ? '👉 Tap here to match!' : 'Empty Slot'}
                        </div>
                      )}

                      {isMatched && <div className="absolute top-2 right-2 text-xl">🌟</div>}
                    </div>
                  );
                })}
              </div>

              {/* RIGHT: Word Chips Pool with Phonics Audio */}
              <div className="lg:col-span-5 bg-gradient-to-br from-indigo-50 to-purple-50 dark:bg-slate-800/80 p-5 rounded-3xl border-2 border-indigo-200 dark:border-slate-700 flex flex-col justify-between min-h-[380px]">
                <div>
                  <h3 className="text-lg font-black text-indigo-950 dark:text-indigo-200 mb-2 flex items-center gap-2">
                    <span>🔤</span>
                    <span>Word & Letter Chips (Tap to Hear!)</span>
                  </h3>
                  <p className="text-xs text-indigo-800/80 dark:text-indigo-300/80 mb-4">
                    Tap a word chip to hear its phonics pronunciation, then tap its picture!
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {shuffledWordIds.map((id) => {
                      const pair = pairs.find((p) => p.id === id);
                      if (!pair) return null;
                      const isMatched = Object.values(matches).includes(pair.word);
                      const isSelected = selectedWordId === id;

                      return (
                        <button
                          key={id}
                          disabled={isMatched}
                          onClick={() => handleSelectWord(id)}
                          className={`py-3.5 px-4 rounded-2xl font-black text-xl sm:text-2xl transition-all duration-200 flex items-center justify-center gap-2 shadow-sm ${
                            isMatched
                              ? 'bg-emerald-100 text-emerald-800/40 border border-emerald-200 cursor-not-allowed opacity-40 line-through'
                              : isSelected
                              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xl scale-105 border-4 border-yellow-300 animate-bounce-subtle'
                              : 'bg-white dark:bg-slate-700 hover:bg-indigo-600 hover:text-white text-slate-900 dark:text-white border-2 border-indigo-300 dark:border-indigo-600 active:scale-95'
                          }`}
                        >
                          <span>{pair.word}</span>
                          <span className="text-base">🔊</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-indigo-200/60 text-center text-xs font-bold text-indigo-900/80 dark:text-indigo-300">
                  💡 {pairs.length - Object.keys(matches).length} words remaining to solve!
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODE 2: "BUILD THE WORD" LETTER SCRAMBLE                             */}
        {/* ==================================================================== */}
        {activeMode === 'scramble' && (
          <div className="w-full flex flex-col items-center py-4">
            {/* Word Progress Indicator */}
            <div className="w-full flex items-center justify-between mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-extrabold text-indigo-800 dark:text-indigo-300">
                Word {scrambleIndex + 1} of {pairs.length}
              </span>
              <button
                onClick={() => initScrambleWord(pairs, scrambleIndex)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200"
              >
                🔄 Reset Letters
              </button>
            </div>

            {/* Target Big Picture */}
            <div className="flex flex-col items-center mb-6">
              <div className="text-8xl sm:text-9xl mb-3 drop-shadow-md animate-pop">
                {currentScramblePair.image}
              </div>
              <button
                onClick={() => speakWord(currentScramblePair.word, { phonicsPrefix: true })}
                className="px-4 py-2 rounded-full bg-amber-100 text-amber-900 font-extrabold text-sm flex items-center gap-2 shadow hover:bg-amber-200"
              >
                <span>🔊 Hear Phonics</span>
                <span className="text-xs text-amber-700 font-semibold">({currentScramblePair.word})</span>
              </button>
            </div>

            {/* Empty Slots */}
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 mb-8">
              {currentSlots.map((char, idx) => (
                <button
                  key={idx}
                  onClick={() => handleRemoveSlotLetter(idx)}
                  className={`w-14 h-16 sm:w-16 sm:h-20 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl font-black transition-all shadow-md ${
                    char
                      ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white border-2 border-indigo-400 scale-105'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-4 border-dashed border-indigo-300'
                  }`}
                  title={char ? 'Tap to remove letter' : 'Letter slot'}
                >
                  {char || '_'}
                </button>
              ))}
            </div>

            {/* Scrambled Letter Bubbles */}
            <div className="w-full max-w-lg bg-indigo-50/80 dark:bg-slate-800/80 p-5 rounded-3xl border-2 border-indigo-200 dark:border-slate-700 flex flex-col items-center">
              <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200 mb-4">
                👇 Tap the letter bubbles below in order to spell the word!
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {availableLetters.map((letter) => (
                  <button
                    key={letter.id}
                    disabled={letter.isUsed}
                    onClick={() => handleLetterBubbleClick(letter)}
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full font-black text-2xl sm:text-3xl flex items-center justify-center transition-all shadow-lg active:scale-90 ${
                      letter.isUsed
                        ? 'bg-slate-200 text-slate-400 opacity-30 cursor-not-allowed shadow-none'
                        : 'bg-gradient-to-tr from-yellow-400 to-amber-400 text-amber-950 border-4 border-white hover:scale-110 animate-bounce-subtle'
                    }`}
                  >
                    {letter.char}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODE 3: MEMORY CARD FLIP CONCENTRATION                               */}
        {/* ==================================================================== */}
        {activeMode === 'memory' && (
          <div className="w-full flex flex-col items-center py-4">
            <div className="w-full flex items-center justify-between mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-extrabold text-indigo-800 dark:text-indigo-300">
                🃏 Concentration: Find matching Picture & Word pairs!
              </span>
              <button
                onClick={() => initMemoryGame(pairs)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200"
              >
                🔄 Re-shuffle Cards
              </button>
            </div>

            {/* 8 Card Memory Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full max-w-3xl">
              {memoryCards.map((card) => {
                const isRevealed = card.isFlipped || card.isMatched;

                return (
                  <div
                    key={card.id}
                    onClick={() => handleFlipCard(card)}
                    className={`h-36 sm:h-44 rounded-3xl flex flex-col items-center justify-center p-4 border-4 transition-all duration-300 cursor-pointer select-none shadow-lg ${
                      card.isMatched
                        ? 'bg-gradient-to-br from-emerald-100 to-green-200 border-emerald-500 scale-98 opacity-90'
                        : isRevealed
                        ? 'bg-white dark:bg-slate-800 border-indigo-400 scale-102 ring-4 ring-indigo-200'
                        : 'bg-gradient-to-tr from-indigo-500 to-purple-600 border-white hover:scale-105 active:scale-95'
                    }`}
                  >
                    {isRevealed ? (
                      card.type === 'image' ? (
                        <div className="text-6xl sm:text-7xl animate-pop">{card.content}</div>
                      ) : (
                        <div className="text-xl sm:text-2xl font-black text-indigo-900 dark:text-indigo-200 text-center animate-pop">
                          {card.content}
                          <span className="block text-xs mt-1 text-indigo-500 font-bold">🔊 Word</span>
                        </div>
                      )
                    ) : (
                      <div className="text-center text-white">
                        <span className="text-4xl block mb-1">⭐</span>
                        <span className="text-xs font-black uppercase tracking-widest opacity-80">
                          Flip Me
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MODE 4: "COUNT THE ANIMALS" INTERACTIVE NUMERACY                     */}
        {/* ==================================================================== */}
        {activeMode === 'count' && (
          <div className="w-full flex flex-col items-center py-4">
            <div className="w-full flex items-center justify-between mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-extrabold text-indigo-800 dark:text-indigo-300">
                🔢 How many do you see? Tap each one to count aloud!
              </span>
              <button
                onClick={initCountRound}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200"
              >
                🔄 Next Count Round
              </button>
            </div>

            {/* Bouncing Animals Arena */}
            <div className="w-full min-h-[180px] bg-emerald-50/60 dark:bg-slate-800/60 border-2 border-dashed border-emerald-300 dark:border-slate-700 rounded-3xl p-6 flex flex-wrap items-center justify-center gap-6 mb-8">
              {Array.from({ length: countTargetNumber }).map((_, idx) => {
                const isTapped = tappedAnimals.includes(idx);

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleTapCountAnimal(idx)}
                    className={`text-7xl sm:text-8xl transition-all cursor-pointer transform ${
                      isTapped
                        ? 'scale-125 rotate-6 filter drop-shadow-xl animate-bounce'
                        : 'hover:scale-110 active:scale-95 animate-blob-slow'
                    }`}
                    title="Tap to count!"
                  >
                    {countAnimalEmoji}
                    {isTapped && (
                      <span className="block text-sm font-black text-emerald-800 dark:text-emerald-300 text-center -mt-2">
                        #{tappedAnimals.indexOf(idx) + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Number Choices */}
            <div className="flex flex-col items-center">
              <p className="text-sm font-black text-emerald-950 dark:text-emerald-200 mb-3">
                Tap the matching number:
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    onClick={() => handlePickNumber(num)}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-400 text-amber-950 font-black text-3xl sm:text-4xl shadow-xl hover:scale-110 active:scale-90 border-4 border-white transition flex items-center justify-center"
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VICTORY CELEBRATION MODAL */}
        {isCompleted && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-lg w-full text-center shadow-2xl border-4 border-emerald-400 animate-pop">
              <div className="text-8xl mb-4 animate-bounce">🎉</div>
              <h2 className="text-3xl sm:text-4xl font-black text-emerald-600 dark:text-emerald-400 mb-2">
                SUPER EXPLORER!
              </h2>
              <p className="text-xl font-bold text-slate-700 dark:text-slate-200 mb-6">
                {celebrationMessage}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <button
                  onClick={() => {
                    setIsCompleted(false);
                    if (activeMode === 'match') setupGame(pairs);
                    else if (activeMode === 'scramble') initScrambleWord(pairs, 0);
                    else if (activeMode === 'memory') initMemoryGame(pairs);
                    else if (activeMode === 'count') initCountRound();
                  }}
                  className="w-full sm:w-auto px-6 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-extrabold text-lg rounded-2xl shadow-lg transition active:scale-95"
                >
                  🔄 Play Again
                </button>
                <Link
                  href={slug ? `/admin/${slug}/play` : '/play'}
                  className="w-full sm:w-auto px-6 py-3.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-extrabold text-lg rounded-2xl shadow-md transition"
                >
                  🏡 Back to Play Hub
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Animation helpers */}
      <style jsx>{`
        @keyframes blob-slow {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(20px, -15px) scale(1.06); }
        }
        .animate-blob-slow {
          animation: blob-slow 8s infinite ease-in-out;
        }
        @keyframes pop {
          0% { transform: scale(0.8); opacity: 0; }
          70% { transform: scale(1.05); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-pop {
          animation: pop 0.4s ease-out forwards;
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-8px); }
          40%, 80% { transform: translateX(8px); }
        }
        .animate-shake {
          animation: shake 0.4s ease-in-out;
        }
        @keyframes bounce-subtle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        .animate-bounce-subtle {
          animation: bounce-subtle 1.5s infinite ease-in-out;
        }
      `}</style>
    </div>
  );
}
