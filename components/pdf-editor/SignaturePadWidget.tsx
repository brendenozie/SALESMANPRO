"use client";

import React, { useRef, useState } from "react";

export interface SignaturePadWidgetProps {
  onApplySignature: (dataUrl: string) => void;
  buttonLabel?: string;
}

const INK_COLORS = [
  { id: "black", label: "Black", hex: "#0f172a" },
  { id: "navy", label: "Navy", hex: "#1e3a8a" },
  { id: "blue", label: "Blue", hex: "#1d4ed8" },
];

export const SignaturePadWidget: React.FC<SignaturePadWidgetProps> = ({
  onApplySignature,
  buttonLabel = "Place Drawn Signature",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [inkHex, setInkHex] = useState("#0f172a");

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = inkHex;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    setIsDrawing(true);
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    const dataUrl = canvas.toDataURL("image/png");
    onApplySignature(dataUrl);
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/90 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
          Draw Signature (Transparent PNG)
        </span>
        <div className="flex items-center gap-1">
          {INK_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setInkHex(c.hex)}
              title={c.label}
              className={`h-3.5 w-3.5 rounded-full border ${
                inkHex === c.hex ? "border-cyan-400 scale-110" : "border-slate-600"
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={420}
        height={130}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="h-24 w-full cursor-crosshair touch-none rounded border border-dashed border-slate-700 bg-white"
      />

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleClear}
          className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-800"
        >
          Clear
        </button>
        <button
          type="button"
          disabled={!hasStroke}
          onClick={handleSave}
          className="flex-1 rounded bg-cyan-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-cyan-500 disabled:opacity-40"
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
};
