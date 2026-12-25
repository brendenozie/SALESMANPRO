// app/play/drawing/page.tsx
"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  HiArrowLeft,
  HiPaintBrush,
  HiSun,
  HiSparkles,
  HiPlay,
  HiStar,
  HiTrash,
  HiSwatch,
  HiCheck,
} from "react-icons/hi2";
import StickerAlbumModal from "@/components/school/StickerAlbumModal";
import { getEarnedStars } from "@/lib/school/rewardStore";

interface DrawingPromptItem {
  id: string;
  slug: string;
  title: string;
  emoji?: string;
  introAudio: string | null;
  description: string;
  theme: {
    wellBg: string;
    iconColor: string;
    borderBottom: string;
    hoverRing: string;
  };
}

const CARD_THEMES = [
  {
    wellBg: "bg-amber-100 dark:bg-amber-900/40",
    iconColor: "text-amber-500",
    borderBottom: "border-b-amber-200 dark:border-b-amber-900",
    hoverRing: "hover:ring-amber-200",
  },
  {
    wellBg: "bg-orange-100 dark:bg-orange-900/40",
    iconColor: "text-orange-500",
    borderBottom: "border-b-orange-200 dark:border-b-orange-900",
    hoverRing: "hover:ring-orange-200",
  },
  {
    wellBg: "bg-sky-100 dark:bg-sky-900/40",
    iconColor: "text-sky-600 dark:text-sky-400",
    borderBottom: "border-b-sky-200 dark:border-b-sky-900",
    hoverRing: "hover:ring-sky-200",
  },
  {
    wellBg: "bg-violet-100 dark:bg-violet-900/40",
    iconColor: "text-violet-600 dark:text-violet-400",
    borderBottom: "border-b-violet-200 dark:border-b-violet-900",
    hoverRing: "hover:ring-violet-200",
  },
];

const sampleDrawingPrompts: DrawingPromptItem[] = [
  {
    id: "sample-1",
    slug: "happy-sun",
    title: "Draw a Happy Sun",
    emoji: "☀️",
    introAudio: "/audio/sun-drawing-intro.mp3",
    description: "Start with a big bright circle and give it a warm smile!",
    theme: CARD_THEMES[0],
  },
  {
    id: "sample-2",
    slug: "favorite-animal",
    title: "Favorite Animal",
    emoji: "🦁",
    introAudio: "/audio/animal-drawing-intro.mp3",
    description: "Draw the animal you love most—a lion, puppy, or bird!",
    theme: CARD_THEMES[1],
  },
  {
    id: "sample-3",
    slug: "rainbow",
    title: "Colorful Rainbow",
    emoji: "🌈",
    introAudio: "/audio/rainbow-drawing-intro.mp3",
    description: "Paint arches of red, orange, yellow, green, and blue!",
    theme: CARD_THEMES[2],
  },
  {
    id: "sample-4",
    slug: "free-draw",
    title: "Free Imagination",
    emoji: "🎨",
    introAudio: "/audio/free-draw-intro.mp3",
    description: "Create anything your imagination can dream up today!",
    theme: CARD_THEMES[3],
  },
];

const CRAYON_COLORS = [
  { name: "Berry", hex: "#F43F5E" },
  { name: "Tangerine", hex: "#F97316" },
  { name: "Sunshine", hex: "#EAB308" },
  { name: "Meadow", hex: "#10B981" },
  { name: "Sky", hex: "#0EA5E9" },
  { name: "Grape", hex: "#7C3AED" },
  { name: "Charcoal", hex: "#1E293B" },
];

export default function DrawingPage() {
  const router = useRouter();
  const params = useParams();
  const slug = Array.isArray(params?.slug) ? params.slug[0] : (params?.slug as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [drawingPrompts, setDrawingPrompts] = useState<DrawingPromptItem[]>(sampleDrawingPrompts);
  const [isLoading, setIsLoading] = useState(true);
  const [stars, setStars] = useState<number>(6);

  // Interactive Mini-Canvas State
  const [activeColor, setActiveColor] = useState<string>(CRAYON_COLORS[0].hex);
  const [brushSize, setBrushSize] = useState<number>(8);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);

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

  useEffect(() => {
    const fetchDrawingPrompts = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(slug)}&type=drawing`
        );

        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];

          if (Array.isArray(liveActivities) && liveActivities.length > 0) {
            const mappedPrompts: DrawingPromptItem[] = liveActivities.map(
              (act: Record<string, unknown>, idx: number) => ({
                id: String(act.id),
                slug: String(act.id),
                title: String(act.title || "Creative Drawing"),
                emoji:
                  (act.activityType as { icon?: string } | undefined)?.icon || "🎨",
                introAudio:
                  (act.mediaAsset as { url?: string } | undefined)?.url || null,
                description: String(
                  act.description ||
                  act.instructions ||
                  "Express your imagination with bright colors!"
                ),
                theme: CARD_THEMES[idx % CARD_THEMES.length],
              })
            );
            setDrawingPrompts(mappedPrompts);
          } else {
            setDrawingPrompts(sampleDrawingPrompts);
          }
        } else {
          setDrawingPrompts(sampleDrawingPrompts);
        }
      } catch {
        setDrawingPrompts(sampleDrawingPrompts);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDrawingPrompts();
  }, [slug]);

  // Initialize high-DPI sketch canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
  }, []);

  const playChimeFallback = () => {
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
      osc.frequency.setValueAtTime(659.25, ctx.currentTime); // E5
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // Silently ignore
    }
  };

  const handleStartDrawing = (prompt: DrawingPromptItem) => {
    playChimeFallback();
    if (audioRef.current && prompt.introAudio) {
      audioRef.current.src = prompt.introAudio;
      audioRef.current.play().catch(() => { });
    }
    const basePath = slug ? `/admin/${slug}/play/drawing` : "/play/drawing";
    router.push(`${basePath}/${prompt.slug || prompt.id}`);
  };

  // Pointer drawing handlers for the quick-doodle pad
  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = brushSize;
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDrawing(false);
  };

  const clearSketchPad = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
      {/* Persistent Sticker Album Dock */}
      <StickerAlbumModal schoolSlug={effectiveSlug} />

      <div className="max-w-5xl mx-auto w-full space-y-6 sm:space-y-8">
        {/* Top Navigation Bar */}
        <nav className="flex items-center justify-between gap-4">
          <Link
            href={slug ? `/admin/${slug}/play` : "/play"}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 dark:border-slate-800 transition active:scale-95"
          >
            <HiArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Back to Play Hub</span>
          </Link>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold shadow-sm">
            <HiStar className="w-4 h-4 text-amber-400" />
            <span>{stars} Stars</span>
          </div>
        </nav>

        {/* Art Studio Hero Header */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-sky-100 dark:bg-sky-900/40 border-2 border-sky-200 dark:border-sky-900 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
              <HiPaintBrush className="w-9 h-9 sm:w-10 sm:h-10" />
            </div>

            <div>
              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                Art &amp; Drawing Studio
              </h1>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 font-medium mt-1">
                Choose a guided drawing adventure or test your crayons on the sketch pad
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#ECE8FF] text-[#5B46E8] text-xs font-extrabold shrink-0">
            <HiSparkles className="w-4 h-4" />
            <span>Earn +3 Stars per Drawing</span>
          </div>
        </header>

        {/* Guided Drawing Prompts Grid */}
        <section aria-labelledby="drawing-prompts-heading" className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2
              id="drawing-prompts-heading"
              className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
            >
              Guided Drawing Adventures
            </h2>
            <span className="text-xs font-bold text-slate-400">
              Tap a card to open full canvas
            </span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-56 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 animate-pulse flex flex-col justify-between"
                >
                  <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800" />
                  <div className="space-y-2">
                    <div className="h-5 w-3/4 rounded-lg bg-slate-100 dark:bg-slate-800" />
                    <div className="h-4 w-full rounded-lg bg-slate-100 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {drawingPrompts.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => handleStartDrawing(prompt)}
                  className={`group bg-white dark:bg-slate-900 rounded-3xl p-6 text-left border border-slate-200/80 dark:border-slate-800 border-b-4 ${prompt.theme.borderBottom} shadow-sm hover:shadow-md hover:-translate-y-1 active:translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col justify-between focus:outline-none focus:ring-4 ${prompt.theme.hoverRing}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-16 h-16 rounded-2xl ${prompt.theme.wellBg} flex items-center justify-center text-4xl group-hover:scale-105 transition-transform duration-200 select-none`}
                    >
                      {prompt.emoji || <HiSun className={`w-9 h-9 ${prompt.theme.iconColor}`} />}
                    </div>

                    <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-[#5B46E8] text-slate-400 group-hover:text-white flex items-center justify-center transition-colors">
                      <HiPlay className="w-5 h-5 translate-x-0.5" />
                    </div>
                  </div>

                  <div className="mt-6">
                    <h3 className="text-lg font-black text-slate-800 dark:text-slate-100 group-hover:text-[#5B46E8] transition-colors leading-snug">
                      {prompt.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1.5 leading-relaxed">
                      {prompt.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Interactive Quick Warm-Up Doodle Pad */}
        <section aria-labelledby="quick-doodle-heading" className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div>
              <h2
                id="quick-doodle-heading"
                className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100 tracking-tight"
              >
                Quick Crayon Warm-Up
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Try out your favorite colors right here with your finger or mouse
              </p>
            </div>

            {/* Crayon Palette & Brush Controls */}
            <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
              <HiSwatch className="w-4 h-4 text-slate-400 ml-1" />
              <div className="flex items-center gap-1.5">
                {CRAYON_COLORS.map((crayon) => {
                  const selected = activeColor === crayon.hex;
                  return (
                    <button
                      key={crayon.hex}
                      type="button"
                      onClick={() => setActiveColor(crayon.hex)}
                      style={{ backgroundColor: crayon.hex }}
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${selected ? "scale-115 ring-2 ring-offset-2 ring-slate-400" : "hover:scale-105"
                        }`}
                      title={crayon.name}
                      aria-label={`Select ${crayon.name} crayon`}
                    >
                      {selected && <HiCheck className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

              {/* Brush Sizes */}
              <div className="flex items-center gap-1">
                {[
                  { label: "Thin", size: 4 },
                  { label: "Medium", size: 8 },
                  { label: "Thick", size: 16 },
                ].map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => setBrushSize(b.size)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${brushSize === b.size
                        ? "bg-[#ECE8FF] text-[#5B46E8]"
                        : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {hasStrokes && (
                <>
                  <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                  <button
                    type="button"
                    onClick={clearSketchPad}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                  >
                    <HiTrash className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="relative bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-200/90 dark:border-slate-800 shadow-inner overflow-hidden h-56 sm:h-64">
            {!hasStrokes && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-slate-400">
                <HiPaintBrush className="w-7 h-7 text-slate-300 mb-1.5" />
                <span className="text-xs sm:text-sm font-bold">
                  Draw a doodle here to warm up your hand
                </span>
              </div>
            )}
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-full touch-none cursor-crosshair block"
            />
          </div>
        </section>
      </div>

      {/* Hidden Audio Element for Prompt Narration */}
      <audio ref={audioRef} className="hidden" />

      <footer className="max-w-5xl mx-auto w-full mt-10 pt-4 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Pick any drawing adventure above or doodle freely on the sketch pad
        </p>
      </footer>
    </div>
  );
}