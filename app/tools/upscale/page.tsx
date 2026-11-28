"use client";

import { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Upload,
  Download,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Zap,
  RefreshCw,
  Sliders,
  AlertTriangle,
  XCircle,
  Gauge,
} from "lucide-react";
import BeforeAfterSlider from "@/components/BeforeAfterSlider";
import Button from "@/components/ui/Button";
import CleanLink from "@/components/ui/CleanLink";
import ShimmerButton from "@/components/ui/ShimmerButton";
import BorderBeam from "@/components/ui/BorderBeam";
import ToolAnalyticsBar from "@/components/analytics/ToolAnalyticsBar";
import {
  runAiUpscale,
  releaseUpscalerSession,
  type UpscaleProgress,
  type UpscaleModelId,
  type ProcessingProfile,
} from "@/lib/ai-upscaler";
import {
  detectDeviceCapabilities,
  type DeviceCapabilities,
} from "@/lib/studio/device-capabilities";
import { MODEL_REGISTRY } from "@/lib/studio/model-registry";
import { recordToolUsage } from "@/lib/stats-service";
import { useLanguage } from "@/lib/i18n";

export default function UpscalePage() {
  const { t, lang } = useLanguage();
  const [scale, setScale] = useState<2 | 4>(4);
  const [selectedModel, setSelectedModel] = useState<UpscaleModelId>("realesr-general-x4v3");
  const [profile, setProfile] = useState<ProcessingProfile>("auto");
  const [deviceCaps, setDeviceCaps] = useState<DeviceCapabilities | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<UpscaleProgress | null>(null);
  const [hasResult, setHasResult] = useState(false);
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Switch confirmation state (when upscale already completed)
  const [pendingSwitch, setPendingSwitch] = useState<{
    type: "model" | "scale";
    targetModel?: UpscaleModelId;
    targetScale?: 2 | 4;
  } | null>(null);

  // Image states (stored as Object URLs to avoid duplicating base64 strings)
  const [beforeImg, setBeforeImg] = useState<string | null>(null);
  const [afterImg, setAfterImg] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [imageSizeKb, setImageSizeKb] = useState<string | null>(null);
  const [origDimensions, setOrigDimensions] = useState<{ width: number; height: number } | null>(null);
  const [currentAspectRatio, setCurrentAspectRatio] = useState<number | undefined>(undefined);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [resultMeta, setResultMeta] = useState<{
    width: number;
    height: number;
    sizeMb: string;
    engine: string;
    isFallback: boolean;
    fallbackReason?: string;
    wasInputResized: boolean;
    processedInputWidth: number;
    processedInputHeight: number;
    durationMs: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const beforeUrlRef = useRef<string | null>(null);
  const afterUrlRef = useRef<string | null>(null);

  useEffect(() => {
    detectDeviceCapabilities().then(setDeviceCaps).catch(() => {});
    return () => {
      abortControllerRef.current?.abort();
      if (beforeUrlRef.current) URL.revokeObjectURL(beforeUrlRef.current);
      if (afterUrlRef.current) URL.revokeObjectURL(afterUrlRef.current);
      releaseUpscalerSession().catch(() => {});
    };
  }, []);

  const modelOptions = [
    {
      id: "realesr-general-x4v3" as const,
      name: t.tools.upscale.models.general.name,
      badge: t.tools.upscale.models.general.badge,
      tagline: t.tools.upscale.models.general.tagline,
      desc: t.tools.upscale.models.general.desc,
    },
    {
      id: "realesr-anime-6b" as const,
      name: t.tools.upscale.models.anime6b.name,
      badge: t.tools.upscale.models.anime6b.badge,
      tagline: t.tools.upscale.models.anime6b.tagline,
      desc: t.tools.upscale.models.anime6b.desc,
    },
    {
      id: "realesr-animevideov3" as const,
      name: t.tools.upscale.models.compact.name,
      badge: t.tools.upscale.models.compact.badge,
      tagline: t.tools.upscale.models.compact.tagline,
      desc: t.tools.upscale.models.compact.desc,
    },
  ];

  const revokeAfterUrl = () => {
    if (afterUrlRef.current && afterUrlRef.current !== beforeUrlRef.current) {
      URL.revokeObjectURL(afterUrlRef.current);
    }
    afterUrlRef.current = null;
  };

  const handleProcessFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMsg(
        lang === "id"
          ? "Format file tidak didukung. Pilih gambar JPG, PNG, atau WEBP."
          : "Unsupported file format. Please choose a JPG, PNG, or WEBP image."
      );
      return;
    }

    setErrorMsg(null);
    setImageName(file.name);
    setImageSizeKb((file.size / 1024).toFixed(1));
    setHasResult(false);
    setIsDownloaded(false);
    setDownloadUrl(null);
    setResultMeta(null);

    if (beforeUrlRef.current) URL.revokeObjectURL(beforeUrlRef.current);
    revokeAfterUrl();

    const objUrl = URL.createObjectURL(file);
    beforeUrlRef.current = objUrl;
    setBeforeImg(objUrl);
    setAfterImg(objUrl);

    const img = new Image();
    img.src = objUrl;
    img.onload = () => {
      if (img.naturalWidth && img.naturalHeight) {
        setOrigDimensions({ width: img.naturalWidth, height: img.naturalHeight });
        setCurrentAspectRatio(img.naturalWidth / img.naturalHeight);
      }
    };
    img.onerror = () => {
      setErrorMsg(
        lang === "id"
          ? "Gagal mendekode file gambar. Pastikan file tidak rusak."
          : "Failed to decode image file. Please verify the file is valid."
      );
    };
  };

  const handleCustomUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleProcessFile(file);
  };

  const handleResetImage = () => {
    abortControllerRef.current?.abort();
    if (beforeUrlRef.current) URL.revokeObjectURL(beforeUrlRef.current);
    beforeUrlRef.current = null;
    revokeAfterUrl();

    setBeforeImg(null);
    setAfterImg(null);
    setImageName(null);
    setImageSizeKb(null);
    setOrigDimensions(null);
    setCurrentAspectRatio(undefined);
    setHasResult(false);
    setIsDownloaded(false);
    setDownloadUrl(null);
    setResultMeta(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCancelUpscale = () => {
    abortControllerRef.current?.abort();
  };

  const handleStartUpscale = async (
    targetModel: UpscaleModelId = selectedModel,
    targetScale: 2 | 4 = scale
  ) => {
    if (!beforeImg) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setErrorMsg(null);
    setIsProcessing(true);
    setIsDownloaded(false);
    setResultMeta(null);
    setProgress({
      percent: 1,
      stage: `Initializing ${MODEL_REGISTRY[targetModel].shortName}...`,
    });

    try {
      const res = await runAiUpscale(beforeImg, {
        scale: targetScale,
        modelId: targetModel,
        profile,
        signal: controller.signal,
        allowFallback: true,
        onProgress: (p) => setProgress(p),
      });

      revokeAfterUrl();
      afterUrlRef.current = res.objectUrl;
      setAfterImg(res.objectUrl);
      setDownloadUrl(res.objectUrl);
      setResultMeta({
        width: res.width,
        height: res.height,
        sizeMb: (res.sizeBytes / (1024 * 1024)).toFixed(2),
        engine: res.method,
        isFallback: res.isFallback,
        fallbackReason: res.fallbackReason,
        wasInputResized: res.wasInputResized,
        processedInputWidth: res.processedInputWidth,
        processedInputHeight: res.processedInputHeight,
        durationMs: res.durationMs,
      });
      setHasResult(true);
      recordToolUsage("upscale");
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setErrorMsg(
          lang === "id"
            ? "Proses upscale dibatalkan."
            : "Upscale processing was cancelled."
        );
      } else {
        console.error("Upscale failed:", err);
        setErrorMsg(
          err?.message ||
            (lang === "id"
              ? "Gagal memproses gambar. Coba profil 'Fast' atau model Compact."
              : "Failed to process image. Try the 'Fast' profile or Compact model.")
        );
      }
    } finally {
      setIsProcessing(false);
      setProgress(null);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  const requestModelChange = (modelId: UpscaleModelId) => {
    if (isProcessing || modelId === selectedModel) return;

    if (hasResult) {
      setPendingSwitch({
        type: "model",
        targetModel: modelId,
      });
    } else {
      setSelectedModel(modelId);
    }
  };

  const requestScaleChange = (scaleVal: 2 | 4) => {
    if (isProcessing || scaleVal === scale) return;

    if (hasResult) {
      setPendingSwitch({
        type: "scale",
        targetScale: scaleVal,
      });
    } else {
      setScale(scaleVal);
    }
  };

  const confirmSwitch = () => {
    if (!pendingSwitch) return;
    if (pendingSwitch.type === "model" && pendingSwitch.targetModel) {
      const nextModel = pendingSwitch.targetModel;
      setSelectedModel(nextModel);
      setPendingSwitch(null);
      handleStartUpscale(nextModel, scale);
    } else if (pendingSwitch.type === "scale" && pendingSwitch.targetScale) {
      const nextScale = pendingSwitch.targetScale;
      setScale(nextScale);
      setPendingSwitch(null);
      handleStartUpscale(selectedModel, nextScale);
    }
  };

  const cancelSwitch = () => {
    setPendingSwitch(null);
  };

  const currentModelObj = modelOptions.find((m) => m.id === selectedModel) || modelOptions[0];

  return (
    <div className="max-w-[820px] mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-3.5">
      {/* Back Link */}
      <div>
        <CleanLink
          href="/"
          className="gap-2 text-xs font-medium text-slate-400 hover:text-amber-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-md py-1 px-2 -ml-2 inline-flex items-center"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {t.tools.backHome}
        </CleanLink>
      </div>

      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <span className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <Sparkles className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              {t.tools.upscale.title}
            </h1>
            <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {deviceCaps
                ? deviceCaps.hasWebGPU
                  ? "WebGPU Ready"
                  : "WASM SIMD"
                : t.tools.upscale.badge}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl font-normal">
            {t.tools.upscale.desc}
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={handleCustomUpload}
        />

        {beforeImg && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="w-full sm:w-auto justify-center h-8 text-xs shrink-0 border-white/10 hover:border-amber-400/50"
            leftIcon={<Upload className="w-3.5 h-3.5 text-amber-400" />}
          >
            {t.tools.upscale.changePhoto}
          </Button>
        )}
      </div>

      {/* Main Studio Card */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleProcessFile(file);
        }}
        className={`rounded-2xl bg-[#11151D] border p-3.5 sm:p-5 space-y-3.5 shadow-2xl relative overflow-hidden ${
          isDragging
            ? "border-amber-400 ring-2 ring-amber-500/25 bg-[#141A24]"
            : "border-white/[0.12]"
        }`}
      >
        <BorderBeam size={320} duration={10} colorFrom="#F59E0B" colorTo="#FEF08A" />

        {/* Model AI Selector, Scale & Processing Profile Controls */}
        <div className="space-y-2.5 pb-3 border-b border-white/[0.08]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-amber-400" /> {t.tools.upscale.modelSelect}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {/* Processing Profile Selector */}
              <div className="flex items-center gap-1 bg-[#0B0E14] p-1 rounded-xl border border-white/[0.12]">
                <Gauge className="w-3 h-3 text-slate-400 ml-1.5" />
                {(["auto", "quality", "balanced", "fast"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setProfile(p)}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-medium capitalize transition-all ${
                      profile === p
                        ? "bg-white/15 text-white"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    } ${isProcessing ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {/* Scale Target Toggle (2x vs 4x) */}
              <div className="flex items-center gap-1.5 bg-[#0B0E14] p-1 rounded-xl border border-white/[0.12]">
                <span className="text-xs text-slate-400 px-2 font-medium">{t.tools.upscale.scaleLabel}</span>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => requestScaleChange(2)}
                  className={`chip-pop px-2.5 py-0.5 rounded-lg text-xs font-semibold transition-all ${
                    scale === 2
                      ? "bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  } ${isProcessing ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  {t.tools.upscale.scale2x}
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => requestScaleChange(4)}
                  className={`chip-pop px-2.5 py-0.5 rounded-lg text-xs font-semibold transition-all ${
                    scale === 4
                      ? "bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  } ${isProcessing ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  {t.tools.upscale.scale4x}
                </button>
              </div>
            </div>
          </div>

          {/* 3 Real Model Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {modelOptions.map((m) => {
              const active = selectedModel === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => requestModelChange(m.id)}
                  className={`chip-pop text-left p-2.5 rounded-xl border transition-all relative ${
                    active
                      ? "border-amber-400 bg-amber-500/15 shadow-sm shadow-amber-500/20 ring-1 ring-amber-400/40 text-white"
                      : "border-white/[0.08] bg-[#0E1219] hover:border-white/20 hover:bg-[#141A24] text-slate-300"
                  } ${isProcessing ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span className={`text-xs font-mono font-bold ${active ? "text-amber-400" : "text-white"}`}>
                      {m.name}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/[0.08] text-slate-200 border border-white/10 shrink-0">
                      {m.badge}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-200">
                    {m.tagline}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            {beforeImg && !isProcessing && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleStartUpscale()}
                className="h-7 text-[11px] border-red-400/40 text-red-200 hover:bg-red-500/20 shrink-0"
              >
                {lang === "id" ? "Coba Lagi" : "Retry"}
              </Button>
            )}
          </div>
        )}

        {/* Honest Non-AI Fallback Notice */}
        {resultMeta?.isFallback && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-300">
                  {lang === "id"
                    ? "Mode Fallback Non-AI Digunakan (Bukan Neural Super-Resolution)"
                    : "Non-AI Fallback Used (Not Neural Super-Resolution)"}
                </p>
                <p className="text-[11px] text-amber-200/80">
                  {resultMeta.fallbackReason}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleStartUpscale()}
              className="h-7 text-[11px] border-amber-400/40 text-amber-200 hover:bg-amber-500/20 shrink-0"
            >
              {lang === "id" ? "Coba Neural Lagi" : "Retry Neural"}
            </Button>
          </div>
        )}

        {/* Current File Tag & Result Stats Bar */}
        {beforeImg && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-xl bg-[#0B0E14] border border-white/[0.08] text-xs font-mono">
            <div className="flex items-center gap-2 truncate">
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              <span className="text-slate-400 shrink-0">{t.tools.upscale.inputLabel}</span>
              <span className="text-white font-medium truncate max-w-[200px] sm:max-w-xs">{imageName}</span>
              {origDimensions && (
                <span className="text-slate-400 shrink-0">
                  ({origDimensions.width}×{origDimensions.height} px • {imageSizeKb} KB)
                </span>
              )}
            </div>

            {resultMeta && (
              <div
                className={`font-bold flex flex-wrap items-center gap-1.5 shrink-0 ${
                  resultMeta.isFallback ? "text-amber-300" : "text-emerald-400"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {t.tools.upscale.resultLabel} {resultMeta.width} × {resultMeta.height} px ({resultMeta.sizeMb} MB •{" "}
                  {(resultMeta.durationMs / 1000).toFixed(1)}s)
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] border ${
                    resultMeta.isFallback
                      ? "bg-amber-500/20 text-amber-200 border-amber-500/30"
                      : "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                  }`}
                >
                  {resultMeta.engine}
                </span>
              </div>
            )}
          </div>
        )}

        {resultMeta?.wasInputResized && (
          <p className="text-[11px] font-mono text-slate-400 px-1">
            {lang === "id"
              ? `Catatan: Input disesuaikan ke ${resultMeta.processedInputWidth}×${resultMeta.processedInputHeight} px agar aman untuk memori profil "${profile}". Pilih profil "quality" untuk batas resolusi lebih tinggi.`
              : `Note: Input was scaled to ${resultMeta.processedInputWidth}×${resultMeta.processedInputHeight} px for "${profile}" memory safety. Select "quality" profile for higher input limits.`}
          </p>
        )}

        {/* Real-time Progress Bar */}
        {isProcessing && progress && (
          <div className="p-3 rounded-xl bg-[#0E1219] border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono gap-2">
              <span className="text-amber-400 font-bold flex items-center gap-2 truncate">
                <Cpu className="w-4 h-4 animate-spin shrink-0" />
                <span className="truncate">{progress.stage}</span>
              </span>
              <span className="text-white font-bold bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30 shrink-0">
                {progress.percent}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden p-0.5 border border-white/5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-150"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Stage Viewport with Studio Grid */}
        <div className="w-full h-[260px] xs:h-[300px] sm:h-[360px] rounded-xl bg-[#080A0E] border border-white/[0.12] relative flex items-center justify-center p-2 overflow-hidden shadow-inner studio-grid">
          <div className="absolute inset-0 bg-[radial-gradient(#263142_1px,transparent_1px)] [background-size:18px_18px] opacity-40 pointer-events-none" />

          {!beforeImg ? (
            <div
              className={`w-full h-full rounded-xl border-2 border-dashed flex flex-col items-center justify-center p-4 text-center transition-all select-none ${
                isDragging
                  ? "border-amber-400 bg-amber-500/15 scale-[1.01]"
                  : "border-white/20 hover:border-amber-500/50 bg-[#0B0E14]/80"
              }`}
            >
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-2.5 transition-transform ${
                  isDragging
                    ? "bg-amber-500 text-slate-950 scale-110 shadow-lg shadow-amber-500/30"
                    : "bg-amber-500/10 border border-amber-500/25 text-amber-400"
                }`}
              >
                <Upload className="w-6 h-6" />
              </div>

              <p className="text-base font-bold text-white tracking-tight">
                {isDragging ? t.tools.upscale.dropDropNow : t.tools.upscale.dropTitle}
              </p>
              <p className="text-xs text-slate-300 mt-0.5 max-w-sm">
                {t.tools.upscale.dropSubtitle}
              </p>

              <div className="mt-3">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-bold text-xs h-9 px-4 shadow-md shadow-amber-500/20"
                  leftIcon={<Upload className="w-3.5 h-3.5" />}
                >
                  {t.tools.upscale.btnPickComputer}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3 text-[10px] font-mono text-slate-400">
                <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">JPG</span>
                <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">PNG</span>
                <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">WEBP</span>
                <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">{t.tools.upscale.scale4x}</span>
              </div>
            </div>
          ) : hasResult && afterImg ? (
            <BeforeAfterSlider
              beforeImage={beforeImg}
              afterImage={afterImg}
              aspectRatioProp={currentAspectRatio}
              beforeLabel={t.tools.upscale.compareOriginal}
              afterLabel={
                resultMeta?.isFallback
                  ? lang === "id"
                    ? "Fallback Non-AI"
                    : "Non-AI Fallback"
                  : `${t.tools.upscale.compareEnhanced} (${scale}x HD)`
              }
            />
          ) : (
            <div
              style={{
                aspectRatio: currentAspectRatio ? `${currentAspectRatio}` : undefined,
              }}
              className="relative select-none overflow-hidden rounded-xl border border-white/20 bg-[#0B0D10] h-full max-h-full max-w-full shadow-2xl mx-auto flex items-center justify-center"
            >
              <img
                src={beforeImg}
                alt="Original"
                className="w-full h-full object-contain select-none max-h-full"
              />
              <span className="absolute top-2.5 left-2.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-[#080A0E]/90 text-slate-200 border border-white/20 backdrop-blur-md shadow-sm">
                {t.tools.upscale.originalNotUpscaled}
              </span>
              <span className="absolute bottom-2.5 right-2.5 text-[10px] font-mono font-bold text-amber-400 px-2 py-0.5 rounded-md bg-[#080A0E]/90 border border-amber-500/30 backdrop-blur-md hidden sm:inline-block">
                ⚡ {t.tools.upscale.readyToUpscale} {scale}x HD ({currentModelObj.name})
              </span>
            </div>
          )}

          {beforeImg && isDragging && (
            <div className="absolute inset-0 z-30 bg-[#080A0E]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-2 border-2 border-dashed border-amber-400 rounded-xl m-2 pointer-events-none">
              <div className="w-12 h-12 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold animate-bounce shadow-xl">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-white tracking-wide">{t.tools.upscale.dropNewOverlayTitle}</p>
              <p className="text-xs text-amber-400 font-mono">{t.tools.upscale.dropNewOverlaySub}</p>
            </div>
          )}
        </div>

        {/* Action Controls Bar */}
        {beforeImg && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1 animate-in fade-in duration-200">
            {isProcessing ? (
              <>
                <Button
                  variant="primary"
                  size="md"
                  className="w-full sm:flex-1 justify-center h-11 text-xs sm:text-sm font-bold shadow-lg shadow-amber-500/20"
                  isLoading={true}
                  leftIcon={<Zap className="w-4 h-4" />}
                >
                  {t.tools.upscale.processing}
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  onClick={handleCancelUpscale}
                  className="w-full sm:w-auto justify-center h-11 text-xs text-red-300 border-red-500/30 hover:bg-red-500/15"
                  leftIcon={<XCircle className="w-4 h-4" />}
                >
                  {lang === "id" ? "Batal" : "Cancel"}
                </Button>
              </>
            ) : !hasResult ? (
              <ShimmerButton
                className="w-full sm:flex-1 h-11"
                onClick={() => handleStartUpscale()}
                leftIcon={<Zap className="w-4 h-4" />}
              >
                {t.tools.upscale.btnStartProcessing} ({scale}x HD)
              </ShimmerButton>
            ) : null}

            {hasResult && downloadUrl && resultMeta && (
              <Button
                variant="primary"
                size="md"
                className={`w-full sm:flex-1 font-bold h-11 text-xs sm:text-sm shadow-lg transition-all ${
                  isDownloaded
                    ? "bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-emerald-400/30 ring-2 ring-emerald-300"
                    : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20"
                }`}
                onClick={() => {
                  setIsDownloaded(true);
                  const a = document.createElement("a");
                  a.href = downloadUrl;
                  a.download = `grainox-upscaled-${scale}x-${resultMeta.width}x${resultMeta.height}.png`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                }}
                leftIcon={
                  isDownloaded ? (
                    <CheckCircle2 className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )
                }
              >
                {isDownloaded
                  ? lang === "id"
                    ? `Tersimpan! Unduh Ulang (${resultMeta.sizeMb} MB)`
                    : `Saved! Download Again (${resultMeta.sizeMb} MB)`
                  : `${t.tools.upscale.btnDownload} (${resultMeta.sizeMb} MB)`}
              </Button>
            )}

            <Button
              variant="secondary"
              size="md"
              disabled={isProcessing}
              className="w-full sm:w-auto justify-center h-11 text-xs text-slate-200 border-white/10 hover:border-amber-500/40"
              onClick={handleResetImage}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              {t.tools.upscale.changePhoto}
            </Button>
          </div>
        )}
      </div>

      {/* Confirmation Modal for Model/Scale Switch after Upscale */}
      {pendingSwitch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl bg-[#11151D] border border-amber-500/30 p-5 space-y-4 shadow-2xl relative text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  {lang === "id" ? "Proses Ulang Foto?" : "Reprocess Image?"}
                </h3>
                <p className="text-xs text-slate-400">
                  {lang === "id" ? "Pengaturan AI telah diubah" : "AI configuration changed"}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {pendingSwitch.type === "model"
                ? lang === "id"
                  ? `Mengganti ke model "${modelOptions.find((m) => m.id === pendingSwitch.targetModel)?.name}" akan memproses ulang foto ini. Lanjutkan?`
                  : `Switching to model "${modelOptions.find((m) => m.id === pendingSwitch.targetModel)?.name}" will reprocess this image. Continue?`
                : lang === "id"
                  ? `Mengubah skala ke ${pendingSwitch.targetScale}x HD akan memproses ulang foto ini. Lanjutkan?`
                  : `Changing scale to ${pendingSwitch.targetScale}x HD will reprocess this image. Continue?`}
            </p>

            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={cancelSwitch}
                className="flex-1 justify-center h-9 text-xs border-white/10 text-slate-300 hover:text-white"
              >
                {lang === "id" ? "Batal" : "Cancel"}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={confirmSwitch}
                className="flex-1 justify-center h-9 text-xs font-bold"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                {lang === "id" ? "Ya, Proses Ulang" : "Reprocess"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Real-time Tool Analytics Bar */}
      <ToolAnalyticsBar tool="upscale" />
    </div>
  );
}
