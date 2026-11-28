"use client";

import { useState } from "react";
import { Upload, ZoomIn, ZoomOut, Maximize2, SplitSquareHorizontal, Eye } from "lucide-react";
import BeforeAfterSlider from "@/components/BeforeAfterSlider";
import Button from "@/components/ui/Button";

interface StudioCanvasProps {
  originalUrl: string | null;
  previewUrl: string | null;
  aspectRatio?: number;
  isDragging: boolean;
  onPickFile: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}

export default function StudioCanvas({
  originalUrl,
  previewUrl,
  aspectRatio,
  isDragging,
  onPickFile,
  onDragOver,
  onDragLeave,
  onDrop,
}: StudioCanvasProps) {
  const [compareMode, setCompareMode] = useState(true);
  const [zoom, setZoom] = useState<"fit" | 50 | 100 | 200>("fit");

  const zoomScale = zoom === "fit" ? 1 : zoom / 100;

  return (
    <div className="flex flex-col h-full space-y-2">
      {/* Viewport Toolbar */}
      {originalUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#0B0E14] border border-white/[0.08] text-xs">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCompareMode(true)}
              className={`px-2.5 py-1 rounded-lg font-medium flex items-center gap-1.5 transition-all ${
                compareMode
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" />
              Compare
            </button>
            <button
              type="button"
              onClick={() => setCompareMode(false)}
              className={`px-2.5 py-1 rounded-lg font-medium flex items-center gap-1.5 transition-all ${
                !compareMode
                  ? "bg-amber-500 text-slate-950 font-semibold"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom("fit")}
              className={`px-2 py-1 rounded-lg font-mono text-[11px] transition-all flex items-center gap-1 ${
                zoom === "fit"
                  ? "bg-white/15 text-white font-semibold"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
              title="Fit to screen"
            >
              <Maximize2 className="w-3 h-3" /> Fit
            </button>
            <button
              type="button"
              onClick={() => setZoom(50)}
              className={`px-2 py-1 rounded-lg font-mono text-[11px] transition-all flex items-center gap-1 ${
                zoom === 50
                  ? "bg-white/15 text-white font-semibold"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <ZoomOut className="w-3 h-3" /> 50%
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              className={`px-2 py-1 rounded-lg font-mono text-[11px] transition-all ${
                zoom === 100
                  ? "bg-white/15 text-white font-semibold"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              100%
            </button>
            <button
              type="button"
              onClick={() => setZoom(200)}
              className={`px-2 py-1 rounded-lg font-mono text-[11px] transition-all flex items-center gap-1 ${
                zoom === 200
                  ? "bg-white/15 text-white font-semibold"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <ZoomIn className="w-3 h-3" /> 200%
            </button>
          </div>
        </div>
      )}

      {/* Main Stage */}
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`relative w-full h-[320px] sm:h-[440px] lg:h-[520px] rounded-xl bg-[#080A0E] border flex items-center justify-center p-2 overflow-auto shadow-inner ${
          isDragging
            ? "border-amber-400 ring-2 ring-amber-500/25 bg-[#141A24]"
            : "border-white/[0.12]"
        }`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(#263142_1px,transparent_1px)] [background-size:18px_18px] opacity-35 pointer-events-none" />

        {!originalUrl ? (
          <div className="w-full h-full rounded-xl border-2 border-dashed border-white/20 hover:border-amber-500/50 bg-[#0B0E14]/80 flex flex-col items-center justify-center p-6 text-center transition-all">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center mb-3">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-base font-bold text-white">
              Drag & drop a photograph here
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              100% local browser processing. Your original photo is preserved non-destructively.
            </p>
            <div className="mt-4">
              <Button
                variant="primary"
                size="sm"
                onClick={onPickFile}
                leftIcon={<Upload className="w-3.5 h-3.5" />}
                className="font-bold text-xs h-9 px-4"
              >
                Choose Photo from Device
              </Button>
            </div>
            <div className="flex items-center gap-1.5 mt-3 text-[10px] font-mono text-slate-400">
              <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">JPG</span>
              <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">JPEG</span>
              <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">PNG</span>
              <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">WEBP</span>
            </div>
          </div>
        ) : compareMode ? (
          <div
            style={{
              transform: zoom === "fit" ? undefined : `scale(${zoomScale})`,
              transformOrigin: "center center",
            }}
            className="w-full h-full flex items-center justify-center transition-transform duration-150"
          >
            <BeforeAfterSlider
              beforeImage={originalUrl}
              afterImage={previewUrl || originalUrl}
              aspectRatioProp={aspectRatio}
              beforeLabel="Original"
              afterLabel="Studio Edit"
            />
          </div>
        ) : (
          <div
            style={{
              transform: zoom === "fit" ? undefined : `scale(${zoomScale})`,
              transformOrigin: "center center",
            }}
            className="w-full h-full flex items-center justify-center transition-transform duration-150"
          >
            <img
              src={previewUrl || originalUrl}
              alt="Studio Preview"
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl select-none"
            />
          </div>
        )}
      </div>
    </div>
  );
}
