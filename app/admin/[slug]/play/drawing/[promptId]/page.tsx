// app/play/drawing/[promptId]/page.tsx
"use client";

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { addEarnedStars } from '@/lib/school/rewardStore';
import ReadAloudButton from '@/components/school/ReadAloudButton';
import PupilCertificateModal, { CertificateData } from '@/components/school/PupilCertificateModal';
// import { getAuthSession } from '@/lib/auth';
// import { findCompanyCached } from '@/lib/company-fetcher';


const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";;//process.env.NEXT_PUBLIC_API_URL || "/api";


// --- Sample Data (Used if API fails or prompt not found) ---
const sampleDrawingPromptsData = {
  'happy-sun': {
    title: 'Draw a Happy Sun! (Sample)',
    icon: '☀️',
    guidance: "Let's draw a bright, happy sun! Start with a big circle, then add some wavy rays and a big smile! (Sample Guidance)",
    audio: '/audio/sun-drawing-guidance.mp3',
    backgroundGradient: 'from-yellow-200 to-orange-300',
    promptImage: 'https://placehold.co/800x450/FFFFFF/000000?text=Sun+Outline', // Placeholder outline image
  },
  'favorite-animal': {
    title: 'Draw Your Favorite Animal! (Sample)',
    icon: '🦁',
    guidance: "Think of your favorite animal! Is it a fluffy cat, a mighty lion, or a playful dolphin? Draw its shape first, then add details! (Sample Guidance)",
    audio: '/audio/animal-drawing-guidance.mp3',
    backgroundGradient: 'from-green-200 to-teal-300',
    promptImage: null,
  },
  'rainbow': {
    title: 'Draw a Rainbow! (Sample)',
    icon: '🌈',
    guidance: "A rainbow has many colors! Red, orange, yellow, green, blue, indigo, violet. Draw big arcs across the sky! (Sample Guidance)",
    audio: '/audio/rainbow-drawing-guidance.mp3',
    backgroundGradient: 'from-purple-200 to-pink-300',
    promptImage: 'https://placehold.co/800x450/FFFFFF/000000?text=Rainbow+Outline', // Placeholder outline image
  },
  'free-draw': {
    title: 'Free Draw! (Sample)',
    icon: '🖍️',
    guidance: "Let your imagination soar! Draw anything you want. There are no rules, just fun! (Sample Guidance)",
    audio: '/audio/free-draw-guidance.mp3',
    backgroundGradient: 'from-gray-200 to-white-300',
    promptImage: null,
  },
};


interface PageProps {
  params: Promise<{ slug: string; promptId: string }>;
}

export default function DrawingCanvasPage() {
  const params = useParams();
  const router = useRouter();
  const slug = Array.isArray(params.slug) ? params.slug[0] : (params.slug as string) || '';
  const promptSlug = Array.isArray(params.promptId) ? params.promptId[0] : (params.promptId as string) || '';

  const [currentPromptData, setCurrentPromptData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushColor, setBrushColor] = useState('#000000'); // Default to black
  const [brushSize, setBrushSize] = useState(5); // Default brush size
  const [isTracingMode, setIsTracingMode] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState('A');

  const drawTracingTemplate = (char: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.font = 'bold 220px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 5;
    ctx.setLineDash([14, 12]);
    ctx.strokeText(char, canvas.width / 2, canvas.height / 2 + 10);
    ctx.restore();
  };

  // Fetch prompt data based on promptSlug
  useEffect(() => {
    const fetchPrompt = async () => {
      setIsLoading(true);
      setError(null);
      setCurrentPromptData(null);

      // 1. Check sample data first
      if (sampleDrawingPromptsData[promptSlug as keyof typeof sampleDrawingPromptsData]) {
        setCurrentPromptData(sampleDrawingPromptsData[promptSlug as keyof typeof sampleDrawingPromptsData]);
        setIsLoading(false);
        return;
      }

      // 2. Fetch from activities API
      try {
        const response = await fetch(`/api/admin/activities?companySlug=${encodeURIComponent(slug)}&type=drawing`);
        if (response.ok) {
          const resData = await response.json();
          const liveActivities = resData?.data?.activities || [];
          const found = liveActivities.find((a: any) => a.id === promptSlug || a.content?.slug === promptSlug);
          if (found) {
            setCurrentPromptData({
              title: found.title,
              icon: found.activityType?.icon || '🎨',
              guidance: found.instructions || found.description || "Let's draw and create!",
              audio: found.mediaAsset?.url || null,
              backgroundGradient: 'from-blue-200 to-cyan-300',
              promptImage: null,
            });
            setIsLoading(false);
            return;
          }
        }
      } catch (e: any) {
        console.error("Failed to fetch drawing prompt from API:", e);
      }

      // 3. Fallback to default sample prompt
      setCurrentPromptData(sampleDrawingPromptsData['happy-sun']);
      setIsLoading(false);
    };

    fetchPrompt();
  }, [promptSlug, slug]);

  // Play prompt-specific guidance audio when page loads or promptData changes
  useEffect(() => {
    if (audioRef.current && currentPromptData?.audio) {
      audioRef.current.src = currentPromptData.audio;
      audioRef.current.play().catch(e => console.error("Error playing drawing guidance audio:", e));
    }
    // Cleanup on unmount
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, [currentPromptData]);

  // Canvas drawing logic
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Set canvas dimensions dynamically based on its container or a fixed ratio
    const resizeCanvas = () => {
      // For responsiveness, set internal resolution and then scale with CSS
      // Or, set canvas.width/height to match clientWidth/clientHeight of its parent
      // For simplicity, keeping fixed internal resolution for drawing quality
      // and letting CSS handle display size.
      // If you want pixel-perfect responsiveness, you'd adjust width/height here
      // and then clear/redraw content.
    };

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas(); // Initial resize

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Optional: Load prompt image if available
    if (currentPromptData?.promptImage) {
      const img = new Image();
      img.src = currentPromptData.promptImage;
      img.onload = () => {
        // Clear canvas before drawing new image
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        // Draw image stretched to fit canvas
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.onerror = (e) => {
        // console.error("Error loading prompt image:", e);
        // Optionally display a fallback or error message on canvas
      };
    } else {
      // If no prompt image, ensure canvas is clear
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    return () => {
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [currentPromptData]); // Depend on currentPromptData to redraw if prompt changes

  const getCanvasCoordinates = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in event) { // Handle touch events
      clientX = event.touches[0].clientX;
      clientY = event.touches[0].clientY;
    } else { // Handle mouse events
      clientX = event.clientX;
      clientY = event.clientY;
    }

    // Scale coordinates from display size to internal canvas resolution
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);
    return { x, y };
  };

  const startDrawing = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    event.preventDefault(); // Prevent scrolling on touch devices
    const { x, y } = getCanvasCoordinates(event);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
  };

  const draw = (event: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    event.preventDefault(); // Prevent scrolling on touch devices
    const { x, y } = getCanvasCoordinates(event);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.closePath();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (isTracingMode) {
      drawTracingTemplate(activeTemplate);
    } else if (currentPromptData?.promptImage) {
      const img = new Image();
      img.src = currentPromptData.promptImage;
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
    }
  };

  const handleSelectTracingTemplate = (tpl: string) => {
    setActiveTemplate(tpl);
    setIsTracingMode(true);
    drawTracingTemplate(tpl);
  };

  const toggleTracingMode = (enable: boolean) => {
    setIsTracingMode(enable);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (enable) {
      drawTracingTemplate(activeTemplate);
    } else if (currentPromptData?.promptImage) {
      const img = new Image();
      img.src = currentPromptData.promptImage;
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
    }
  };

    const handleOpenCertificate = () => {
    const canvas = canvasRef.current;
    const image = canvas ? canvas.toDataURL('image/png') : undefined;
    setCertificateData({
      studentName: 'Young Star Artist',
      activityTitle: currentPromptData?.title || 'Drawing & Art Quest',
      category: 'Drawing & Art',
      starsEarned: 5,
      artworkDataUrl: image,
    });
    setIsCertificateOpen(true);
  };

  const downloadDrawing = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const image = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = image;
    link.download = `${currentPromptData?.title.replace(/[^a-zA-Z0-9]/g, '_') || 'my_drawing'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Award 2 Stars for completing or saving artwork
    addEarnedStars(slug, 2);

    setSaveStatus('saving');
    try {
      await fetch('/api/admin/activity-attempts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companySlug: slug,
          activityId: currentPromptData.id || promptSlug,
          isCompleted: true,
          data: {
            drawingSaved: true,
            promptTitle: currentPromptData.title,
            tracingMode: isTracingMode,
            template: activeTemplate,
            canvasSnapshot: image,
            starsEarned: 2,
            completedAt: new Date().toISOString(),
          },
        }),
      });
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 3000);
    } catch {
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  if (isLoading || !currentPromptData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-200 to-red-300 text-white text-3xl font-bold">
        {isLoading ? "Loading drawing prompt..." : "Oops! Drawing prompt not found... heading back!"}
      </div>
    );
  }

  const colors = ['#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FFA500', '#800080', '#FFC0CB', '#A52A2A', '#FFFFFF'];

  return (
    <div className={`min-h-screen bg-gradient-to-br ${currentPromptData.backgroundGradient} p-6 flex flex-col items-center justify-center relative overflow-hidden`}>
      {/* Background Shapes */}
      <div className="absolute top-1/4 left-1/4 w-40 h-40 bg-white rounded-full mix-blend-overlay opacity-30 animate-blob-slow animation-delay-500"></div>
      <div className="absolute bottom-1/4 right-1/4 w-52 h-52 bg-white rounded-full mix-blend-overlay opacity-30 animate-blob-slow animation-delay-1500"></div>

      {/* Back to Drawing Selection Button */}
      <Link href={slug ? `/admin/${slug}/play/drawing` : '/play/drawing'} className="absolute top-6 left-6 text-6xl animate-bounce z-20" aria-label="Go back to drawing ideas">
        🎨
      </Link>

      <h1 className="text-6xl font-extrabold text-white mb-6 drop-shadow-lg animate-fadeInDown text-center px-4 z-10">
        {currentPromptData.title} {currentPromptData.icon}
      </h1>

      <div className="relative bg-white rounded-3xl shadow-2xl p-6 md:p-8 max-w-6xl w-full flex flex-col items-center justify-center min-h-[70vh] z-10">
        <div className="flex flex-col items-center justify-center gap-3 mb-6 animate-fadeInUp">
          <p className="text-3xl md:text-4xl font-semibold text-gray-700 text-center leading-relaxed">
            {currentPromptData.guidance}
          </p>
          <ReadAloudButton text={`${currentPromptData.title}. ${currentPromptData.guidance}`} label="Listen to Instructions" />
        </div>

        {/* Mode Switcher: Free Draw vs Tracing Mode */}
        <div className="w-full flex flex-wrap items-center justify-between gap-3 mb-4 bg-purple-50 p-3 rounded-2xl border-2 border-purple-200">
          <div className="flex items-center gap-2">
            <button
              onClick={() => toggleTracingMode(false)}
              className={`px-4 py-2 rounded-xl font-bold text-lg transition-all ${
                !isTracingMode
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-white text-purple-700 hover:bg-purple-100'
              }`}
            >
              🎨 Free Drawing
            </button>
            <button
              onClick={() => toggleTracingMode(true)}
              className={`px-4 py-2 rounded-xl font-bold text-lg transition-all ${
                isTracingMode
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-white text-purple-700 hover:bg-purple-100'
              }`}
            >
              ✏️ Letter & Shape Tracing
            </button>
          </div>

          {isTracingMode && (
            <div className="flex flex-wrap items-center gap-1.5 animate-fadeIn">
              <span className="text-sm font-bold text-purple-800 mr-1">Choose Trace:</span>
              {['A', 'B', 'C', 'L', 'M', 'S', '1', '2', '3', '⭐', '❤️', '🔺'].map((tpl) => (
                <button
                  key={tpl}
                  onClick={() => handleSelectTracingTemplate(tpl)}
                  className={`w-9 h-9 rounded-lg font-black text-base flex items-center justify-center transition-all ${
                    activeTemplate === tpl
                      ? 'bg-amber-400 text-amber-950 scale-110 shadow ring-2 ring-amber-500'
                      : 'bg-white text-purple-900 hover:bg-amber-100 border border-purple-200'
                  }`}
                >
                  {tpl}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Drawing Canvas */}
        <div className="relative w-full aspect-video bg-gray-100 rounded-lg overflow-hidden border-4 border-dashed border-gray-300 shadow-inner flex items-center justify-center">
          <canvas
            ref={canvasRef}
            width={800} // Set a fixed internal resolution for better quality
            height={450}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseOut={stopDrawing} // Stop drawing if mouse leaves canvas
            onTouchStart={startDrawing}
            onTouchMove={draw}
            onTouchEnd={stopDrawing}
            className="w-full h-full cursor-crosshair bg-white touch-none" // Actual display size controlled by Tailwind
          ></canvas>
        </div>

        {/* Drawing Tools */}
        <div className="mt-6 w-full flex flex-wrap justify-center items-center gap-4 p-4 bg-blue-50 rounded-2xl shadow-inner">
          {/* Color Palette */}
          <div className="flex flex-wrap gap-2 mr-4">
            {colors.map((color) => (
              <button
                key={color}
                onClick={() => setBrushColor(color)}
                className={`w-10 h-10 rounded-full border-2 border-gray-300 transform hover:scale-110 transition-transform ${brushColor === color ? 'ring-4 ring-blue-500 ring-offset-2' : ''}`}
                style={{ backgroundColor: color }}
                aria-label={`Select ${color} color`}
              ></button>
            ))}
          </div>

          {/* Brush Size Slider */}
          <div className="flex items-center gap-2">
            <span className="text-2xl text-gray-700">Brush Size:</span>
            <input
              type="range"
              min="1"
              max="20"
              value={brushSize}
              onChange={(e) => setBrushSize(parseInt(e.target.value))}
              className="w-32 h-2 bg-gray-300 rounded-lg appearance-none cursor-pointer range-lg"
            />
            <span className="text-2xl text-gray-700">{brushSize}</span>
          </div>

          {/* Action Buttons */}
          <button
            onClick={clearCanvas}
            className="px-6 py-3 bg-red-500 text-white rounded-full shadow-lg hover:bg-red-600 transition-colors text-3xl font-bold transform active:scale-95 flex items-center gap-2"
          >
            <span className="text-4xl">🗑️</span> Erase All
          </button>
          <button
            onClick={downloadDrawing}
            disabled={saveStatus === 'saving'}
            className="px-6 py-3 bg-green-500 text-white rounded-full shadow-lg hover:bg-green-600 transition-colors text-3xl font-bold transform active:scale-95 flex items-center gap-2"
          >
            <span className="text-4xl">{saveStatus === 'saved' ? '⭐' : '💾'}</span>
            <span>{saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved!' : 'Save Art'}</span>
          </button>
          <button
            onClick={handleOpenCertificate}
            className="px-6 py-3 bg-amber-500 text-white rounded-full shadow-lg hover:bg-amber-600 transition-colors text-2xl md:text-3xl font-bold transform active:scale-95 flex items-center gap-2"
          >
            <span className="text-4xl">📜</span>
            <span>Print Diploma & Art</span>
          </button>
        </div>

        {/* Encouraging Message */}
        <p className="mt-8 text-3xl font-bold text-cyan-700 animate-pop">
          Let your creativity shine! ✨
        </p>
      </div>

      {certificateData && (
        <PupilCertificateModal
          isOpen={isCertificateOpen}
          onClose={() => setIsCertificateOpen(false)}
          data={certificateData}
        />
      )}
      {/* Hidden Audio Player */}
      <audio ref={audioRef} className="hidden"></audio>

      {/* Custom Tailwind CSS animations */}
      <style jsx>{`
        @keyframes blob-slow {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(20px, -30px) scale(1.1); }
          50% { transform: translate(0, 20px) scale(0.9); }
          75% { transform: translate(-20px, -10px) scale(1.05); }
        }
        .animate-blob-slow {
          animation: blob-slow 10s infinite ease-in-out;
        }

        @keyframes fadeInDown {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeInDown {
          animation: fadeInDown 0.6s ease-out forwards;
        }

        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeInUp {
          animation: fadeInUp 0.6s ease-out forwards;
        }

        @keyframes pop {
          0% { transform: scale(0.8); opacity: 0; }
          70% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); }
        }
        .animate-pop {
          animation: pop 0.5s ease-out;
        }
      `}</style>
    </div>
  );
}
