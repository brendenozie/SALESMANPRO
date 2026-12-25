// app/play/drawing/[promptId]/page.tsx
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HiArrowLeft,
  HiPaintBrush,
  HiPencil,
  HiArrowUturnLeft,
  HiTrash,
  HiArrowDownTray,
  HiAcademicCap,
  HiStar,
  HiSparkles,
  HiCheck,
  HiBackspace,
} from "react-icons/hi2";
import { addEarnedStars, getEarnedStars } from "@/lib/school/rewardStore";
import ReadAloudButton from "@/components/school/ReadAloudButton";
import PupilCertificateModal, {
  CertificateData,
} from "@/components/school/PupilCertificateModal";

interface PromptConfig {
  id?: string;
  title: string;
  emoji: string;
  guidance: string;
  audio: string | null;
  defaultGuide?: "sun" | "rainbow" | "none";
}

const sampleDrawingPromptsData: Record<string, PromptConfig> = {
  "happy-sun": {
    title: "Draw a Happy Sun",
    emoji: "☀️",
    guidance:
      "Start by tracing or drawing a big bright circle, then add warm sunbeams and a cheerful smile!",
    audio: "/audio/sun-drawing-guidance.mp3",
    defaultGuide: "sun",
  },
  "favorite-animal": {
    title: "Draw Your Favorite Animal",
    emoji: "🦁",
    guidance:
      "Think of an animal you love—a playful puppy, a roaring lion, or a little bird. Draw its head and body first, then add ears and a tail!",
    audio: "/audio/animal-drawing-guidance.mp3",
    defaultGuide: "none",
  },
  rainbow: {
    title: "Draw a Colorful Rainbow",
    emoji: "🌈",
    guidance:
      "Pick red, orange, yellow, green, and blue to sweep big colorful arches across the sky!",
    audio: "/audio/rainbow-drawing-guidance.mp3",
    defaultGuide: "rainbow",
  },
  "free-draw": {
    title: "Free Imagination Studio",
    emoji: "🎨",
    guidance:
      "There are no rules here—mix colors, draw shapes, and bring whatever you imagine to life!",
    audio: "/audio/free-draw-guidance.mp3",
    defaultGuide: "none",
  },
};

const PALETTE_COLORS = [
  { name: "Charcoal", hex: "#1E293B" },
  { name: "Berry Red", hex: "#F43F5E" },
  { name: "Tangerine", hex: "#F97316" },
  { name: "Sunshine", hex: "#FACC15" },
  { name: "Meadow Green", hex: "#10B981" },
  { name: "Teal", hex: "#14B8A6" },
  { name: "Sky Blue", hex: "#0EA5E9" },
  { name: "Royal Indigo", hex: "#5B46E8" },
  { name: "Bubblegum", hex: "#EC4899" },
  { name: "Cocoa Brown", hex: "#92400E" },
];

const BRUSH_SIZES = [
  { label: "Fine", size: 4, dotClass: "w-2 h-2" },
  { label: "Medium", size: 9, dotClass: "w-3 h-3" },
  { label: "Thick", size: 16, dotClass: "w-4 h-4" },
  { label: "Marker", size: 26, dotClass: "w-5 h-5" },
];

const TRACING_TEMPLATES = [
  "A",
  "B",
  "C",
  "L",
  "M",
  "S",
  "1",
  "2",
  "3",
  "⭐",
  "❤️",
  "🔺",
];

export default function DrawingCanvasPage() {
  const params = useParams();
  const slug = Array.isArray(params?.slug)
    ? params.slug[0]
    : (params?.slug as string) || "";
  const promptSlug = Array.isArray(params?.promptId)
    ? params.promptId[0]
    : (params?.promptId as string) || "";
  const effectiveSlug = slug || "educational-online-courses";

  const [currentPromptData, setCurrentPromptData] = useState<PromptConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(null);
  const [stars, setStars] = useState<number>(6);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<ImageData[]>([]);

  const [isDrawing, setIsDrawing] = useState(false);
  const [brushColor, setBrushColor] = useState("#F43F5E");
  const [brushSize, setBrushSize] = useState(9);
  const [isEraser, setIsEraser] = useState(false);
  const [isTracingMode, setIsTracingMode] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState("A");
  const [canUndo, setCanUndo] = useState(false);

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

  // Draw crisp dotted vector guides directly on the canvas (zero external image failures)
  const renderGuideLayer = useCallback(
    (mode: "trace" | "sun" | "rainbow" | "none", templateChar = "A") => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Fill solid white background so exported PNGs never have transparent black backgrounds
      ctx.save();
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (mode === "trace") {
        ctx.font = "bold 250px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 6;
        ctx.setLineDash([14, 12]);
        ctx.strokeText(templateChar, canvas.width / 2, canvas.height / 2 + 12);
      } else if (mode === "sun") {
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const radius = 95;
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 5;
        ctx.setLineDash([12, 10]);

        // Center circle
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Sun rays
        for (let i = 0; i < 12; i++) {
          const angle = (i * Math.PI) / 6;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * (radius + 20), cy + Math.sin(angle) * (radius + 20));
          ctx.lineTo(cx + Math.cos(angle) * (radius + 65), cy + Math.sin(angle) * (radius + 65));
          ctx.stroke();
        }

        // Smile arc
        ctx.beginPath();
        ctx.arc(cx, cy + 10, 42, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (mode === "rainbow") {
        const cx = canvas.width / 2;
        const cy = canvas.height - 65;
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 5;
        ctx.setLineDash([12, 10]);

        [240, 200, 160, 120].forEach((r) => {
          ctx.beginPath();
          ctx.arc(cx, cy, r, Math.PI, 0);
          ctx.stroke();
        });
      }

      ctx.restore();
      historyRef.current = [];
      setCanUndo(false);
    },
    []
  );

  // Fetch prompt metadata
  useEffect(() => {
    const fetchPrompt = async () => {
      setIsLoading(true);

      if (sampleDrawingPromptsData[promptSlug]) {
        const sample = sampleDrawingPromptsData[promptSlug];
        setCurrentPromptData(sample);
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/admin/activities?companySlug=${encodeURIComponent(slug)}&type=drawing`
        );
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const found = liveActivities.find(
            (a: Record<string, unknown>) =>
              a.id === promptSlug ||
              (a.content as { slug?: string } | undefined)?.slug === promptSlug
          );
          if (found) {
            setCurrentPromptData({
              id: String(found.id),
              title: String(found.title || "Creative Drawing"),
              emoji:
                (found.activityType as { icon?: string } | undefined)?.icon || "🎨",
              guidance: String(
                found.instructions ||
                  found.description ||
                  "Use bright colors to bring your imagination to life!"
              ),
              audio:
                (found.mediaAsset as { url?: string } | undefined)?.url || null,
              defaultGuide: "none",
            });
            setIsLoading(false);
            return;
          }
        }
      } catch {
        // Fallback below
      }

      setCurrentPromptData(sampleDrawingPromptsData["happy-sun"]);
      setIsLoading(false);
    };

    fetchPrompt();
  }, [promptSlug, slug]);

  // Initialize canvas once prompt data loads
  useEffect(() => {
    if (!currentPromptData || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
    renderGuideLayer(currentPromptData.defaultGuide || "none");
  }, [currentPromptData, renderGuideLayer]);

  // Optional audio guidance playback
  useEffect(() => {
    const audioEl = audioRef.current;
    if (audioEl && currentPromptData?.audio) {
      audioEl.src = currentPromptData.audio;
      audioEl.play().catch(() => {});
    }
    return () => {
      if (audioEl) {
        audioEl.pause();
        audioEl.currentTime = 0;
      }
    };
  }, [currentPromptData]);

  const saveSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current = [...historyRef.current.slice(-14), snapshot];
    setCanUndo(true);
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const previousState = historyRef.current.pop();
    if (previousState) {
      ctx.putImageData(previousState, 0, 0);
    }
    setCanUndo(historyRef.current.length > 0);
  };

  const getCanvasCoordinates = (
    event: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    saveSnapshot();

    const { x, y } = getCanvasCoordinates(event);
    setIsDrawing(true);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = isEraser ? "#FFFFFF" : brushColor;
    ctx.lineWidth = isEraser ? Math.max(brushSize * 2, 20) : brushSize;
  };

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCanvasCoordinates(event);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setIsDrawing(false);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    ctx?.closePath();
  };

  const clearCanvas = () => {
    if (isTracingMode) {
      renderGuideLayer("trace", activeTemplate);
    } else {
      renderGuideLayer(currentPromptData?.defaultGuide || "none");
    }
  };

  const handleSelectTracingTemplate = (tpl: string) => {
    setActiveTemplate(tpl);
    setIsTracingMode(true);
    setIsEraser(false);
    renderGuideLayer("trace", tpl);
  };

  const toggleTracingMode = (enable: boolean) => {
    setIsTracingMode(enable);
    setIsEraser(false);
    if (enable) {
      renderGuideLayer("trace", activeTemplate);
    } else {
      renderGuideLayer(currentPromptData?.defaultGuide || "none");
    }
  };

  const handleOpenCertificate = () => {
    const canvas = canvasRef.current;
    const image = canvas ? canvas.toDataURL("image/png") : undefined;
    setCertificateData({
      studentName: "Young Star Artist",
      activityTitle: currentPromptData?.title || "Drawing & Art Quest",
      category: "Drawing & Art",
      starsEarned: 5,
      artworkDataUrl: image,
    });
    setIsCertificateOpen(true);
  };

  const downloadDrawing = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const image = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = image;
    link.download = `${
      currentPromptData?.title.replace(/[^a-zA-Z0-9]/g, "_") || "my_drawing"
    }.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    addEarnedStars(effectiveSlug, 2);

    setSaveStatus("saving");
    try {
      await fetch("/api/admin/activity-attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companySlug: effectiveSlug,
          activityId: currentPromptData?.id || promptSlug,
          isCompleted: true,
          data: {
            drawingSaved: true,
            promptTitle: currentPromptData?.title,
            tracingMode: isTracingMode,
            template: activeTemplate,
            canvasSnapshot: image,
            starsEarned: 2,
            completedAt: new Date().toISOString(),
          },
        }),
      });
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 3000);
    } catch {
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 3000);
    }
  };

  if (isLoading || !currentPromptData) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-sm text-center space-y-3 max-w-sm w-full">
          <div className="w-14 h-14 rounded-2xl bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto animate-pulse">
            <HiPaintBrush className="w-7 h-7" />
          </div>
          <p className="text-base font-black text-slate-800 dark:text-slate-100">
            Setting up your art easel...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans px-4 py-5 sm:px-8 sm:py-6 flex flex-col justify-between">
      <div className="max-w-5xl mx-auto w-full space-y-5">
        {/* Top Studio Header Bar */}
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={slug ? `/admin/${slug}/play/drawing` : "/play/drawing"}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold shadow-sm border border-slate-200/80 dark:border-slate-800 transition active:scale-95"
          >
            <HiArrowLeft className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>All Drawing Ideas</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFFBEB] dark:bg-slate-950 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 text-xs sm:text-sm font-extrabold shadow-sm">
              <HiStar className="w-4 h-4 text-amber-400" />
              <span>{stars} Stars</span>
            </div>

            <button
              type="button"
              onClick={handleOpenCertificate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#ECE8FF] hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-[#5B46E8] text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer"
            >
              <HiAcademicCap className="w-4 h-4" />
              <span>Print Diploma</span>
            </button>
          </div>
        </nav>

        {/* Prompt Instruction Banner */}
        <header className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-100 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-900 flex items-center justify-center text-3xl sm:text-4xl shrink-0 select-none">
              {currentPromptData.emoji}
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                {currentPromptData.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1 leading-relaxed max-w-2xl">
                {currentPromptData.guidance}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <ReadAloudButton
              text={`${currentPromptData.title}. ${currentPromptData.guidance}`}
              label="Read Aloud"
            />
          </div>
        </header>

        {/* Studio Mode Switcher & Tracing Shelf */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-3.5 sm:p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleTracingMode(false)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                !isTracingMode
                  ? "bg-[#5B46E8] text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
              }`}
            >
              <HiPaintBrush className="w-4 h-4" />
              <span>Free Canvas</span>
            </button>

            <button
              type="button"
              onClick={() => toggleTracingMode(true)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                isTracingMode
                  ? "bg-[#5B46E8] text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
              }`}
            >
              <HiPencil className="w-4 h-4" />
              <span>Letter &amp; Shape Tracing</span>
            </button>
          </div>

          {isTracingMode && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-slate-400 mr-1">
                Trace Guide:
              </span>
              {TRACING_TEMPLATES.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => handleSelectTracingTemplate(tpl)}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl font-black text-sm flex items-center justify-center transition cursor-pointer ${
                    activeTemplate === tpl
                      ? "bg-amber-400 text-amber-950 shadow-xs scale-105"
                      : "bg-[#F8F9FA] dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {tpl}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Main Art Easel Canvas */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-3 sm:p-4 border border-slate-200/90 dark:border-slate-800 border-b-4 border-b-slate-200 dark:border-b-slate-800 shadow-sm">
          <div className="relative w-full aspect-[16/9] max-h-[520px] bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border-2 border-slate-200/80 dark:border-slate-800">
            <canvas
              ref={canvasRef}
              width={960}
              height={540}
              onPointerDown={startDrawing}
              onPointerMove={draw}
              onPointerUp={stopDrawing}
              onPointerCancel={stopDrawing}
              className="w-full h-full cursor-crosshair bg-white dark:bg-slate-900 touch-none block"
            />
          </div>

          {/* Tactile Crayon & Action Dock */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            {/* Crayon Swatches + Eraser */}
            <div className="flex flex-wrap items-center gap-2">
              {PALETTE_COLORS.map((c) => {
                const isSelected = !isEraser && brushColor === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      setIsEraser(false);
                      setBrushColor(c.hex);
                    }}
                    style={{ backgroundColor: c.hex }}
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-transform cursor-pointer shadow-2xs ${
                      isSelected
                        ? "scale-115 ring-2 ring-offset-2 ring-[#5B46E8]"
                        : "hover:scale-105"
                    }`}
                    title={c.name}
                    aria-label={`Select ${c.name}`}
                  >
                    {isSelected && <HiCheck className="w-4 h-4 text-white" />}
                  </button>
                );
              })}

              {/* Eraser Toggle */}
              <button
                type="button"
                onClick={() => setIsEraser((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-extrabold border transition cursor-pointer ml-1 ${
                  isEraser
                    ? "bg-rose-100 dark:bg-rose-900/40 border-rose-300 text-rose-700 dark:text-rose-300"
                    : "bg-[#F8F9FA] dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                title="Eraser"
              >
                <HiBackspace className="w-4 h-4" />
                <span>Eraser</span>
              </button>
            </div>

            {/* Visual Brush Size Picker */}
            <div className="flex items-center gap-1.5 bg-[#F8F9FA] dark:bg-slate-950 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
              {BRUSH_SIZES.map((b) => {
                const active = brushSize === b.size;
                return (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => setBrushSize(b.size)}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
                      active
                        ? "bg-white dark:bg-slate-900 text-[#5B46E8] shadow-xs border border-slate-200 dark:border-slate-800"
                        : "text-slate-500 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-900/60"
                    }`}
                    title={`${b.label} brush`}
                    aria-label={`${b.label} brush`}
                  >
                    <span
                      className={`${b.dotClass} rounded-full ${
                        active ? "bg-[#5B46E8]" : "bg-slate-500"
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Studio Actions: Undo, Clear, Save Art */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-bold transition active:scale-95 cursor-pointer disabled:cursor-not-allowed"
                title="Undo last stroke"
              >
                <HiArrowUturnLeft className="w-4 h-4" />
                <span>Undo</span>
              </button>

              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-bold transition active:scale-95 cursor-pointer"
              >
                <HiTrash className="w-4 h-4" />
                <span>Clear</span>
              </button>

              <button
                type="button"
                onClick={downloadDrawing}
                disabled={saveStatus === "saving"}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white border-b-4 border-b-emerald-700 text-xs sm:text-sm font-black shadow-sm transition active:translate-y-0.5 cursor-pointer"
              >
                {saveStatus === "saved" ? (
                  <>
                    <HiSparkles className="w-4 h-4" />
                    <span>Saved (+2 Stars)</span>
                  </>
                ) : (
                  <>
                    <HiArrowDownTray className="w-4 h-4" />
                    <span>{saveStatus === "saving" ? "Saving..." : "Save Artwork"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {certificateData && (
        <PupilCertificateModal
          isOpen={isCertificateOpen}
          onClose={() => setIsCertificateOpen(false)}
          data={certificateData}
        />
      )}

      <audio ref={audioRef} className="hidden" />

      <footer className="max-w-5xl mx-auto w-full mt-6 pt-2 text-center">
        <p className="text-xs font-semibold text-slate-400">
          Tap Save Artwork when you finish to earn golden stars and download your picture
        </p>
      </footer>
    </div>
  );
}