"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Wand2,
  ArrowLeft,
  Undo2,
  Redo2,
  RotateCcw,
  Upload,
  Cpu,
  XCircle,
  AlertTriangle,
  CheckCircle2,
  Send,
  ShieldCheck,
} from "lucide-react";
import CleanLink from "@/components/ui/CleanLink";
import Button from "@/components/ui/Button";
import StudioCanvas from "@/components/studio/StudioCanvas";
import StudioControls from "@/components/studio/StudioControls";
import {
  createImageDocument,
  createInitialSnapshot,
  DEFAULT_ADJUSTMENTS,
  disposeImageDocument,
  type ImageDocument,
  type RegionTarget,
  type StudioAdjustments,
  type StudioEditSnapshot,
} from "@/lib/studio/image-document";
import { runImagePipeline } from "@/lib/studio/pipeline";
import { studioScheduler, estimatePipelineMemoryMb } from "@/lib/studio/scheduler";
import { exportCanvasImage, triggerBlobDownload, type ExportFormat } from "@/lib/studio/image-export";
import {
  detectDeviceCapabilities,
  type DeviceCapabilities,
} from "@/lib/studio/device-capabilities";
import {
  interpretStudioPrompt,
  type PromptInterpretation,
} from "@/lib/studio/prompt-interpreter";
import type { StudioTemplate } from "@/lib/studio/templates";
import type { UpscaleModelId } from "@/lib/studio/model-registry";
import type { UpscaleProgress } from "@/lib/ai-upscaler";

export default function PhotoStudioPage() {
  const [doc, setDoc] = useState<ImageDocument | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<UpscaleProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deviceCaps, setDeviceCaps] = useState<DeviceCapabilities | null>(null);

  // Telemetry state
  const [activeModel, setActiveModel] = useState("Local Color & Tone Engine");
  const [backendLabel, setBackendLabel] = useState("Canvas 2D (Client-Side)");
  const [maskMethod, setMaskMethod] = useState("Full Frame");
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);

  // Prompt state
  const [promptInput, setPromptInput] = useState("");
  const [promptFeedback, setPromptFeedback] = useState<PromptInterpretation | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<ImageDocument | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    detectDeviceCapabilities().then(setDeviceCaps).catch(() => {});
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      studioScheduler.cancelActive();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      disposeImageDocument(docRef.current);
    };
  }, []);

  const currentSnapshot: StudioEditSnapshot =
    doc && doc.history[doc.historyIndex]
      ? doc.history[doc.historyIndex]
      : createInitialSnapshot();

  const canUndo = Boolean(doc && doc.historyIndex > 0);
  const canRedo = Boolean(doc && doc.historyIndex < doc.history.length - 1);

  const executePipelineForSnapshot = useCallback(
    async (targetDoc: ImageDocument, snap: StudioEditSnapshot) => {
      setIsProcessing(true);
      setErrorMsg(null);
      setProgress({ percent: 5, stage: "Menyiapkan pipeline..." });

      const job = studioScheduler.schedule("studio-preview", async (signal) => {
        return runImagePipeline({
          imageUrl: targetDoc.originalUrl,
          adjustments: snap.adjustments,
          atmospherePresetId: snap.atmospherePresetId,
          targetRegion: snap.targetRegion,
          upscaleFactor: snap.upscaleFactor,
          upscaleModelId: snap.upscaleModelId as UpscaleModelId | null,
          maxPreviewDim: 1280,
          signal,
          onProgress: (p) => setProgress(p),
        });
      });

      try {
        const res = await job.promise;
        res.canvas.width = 0;
        res.canvas.height = 0;

        if (previewUrlRef.current && previewUrlRef.current !== targetDoc.originalUrl) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
        previewUrlRef.current = res.previewObjectUrl;
        setPreviewUrl(res.previewObjectUrl);
        setActiveModel(res.activeModel);
        setBackendLabel(res.backend);
        setMaskMethod(res.maskMethod);
        setLastDurationMs(res.durationMs);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Studio pipeline error:", err);
          setErrorMsg(err?.message || "Gagal memproses foto di studio.");
        }
      } finally {
        setIsProcessing(false);
        setProgress(null);
      }
    },
    []
  );

  const schedulePreview = useCallback(
    (targetDoc: ImageDocument, snap: StudioEditSnapshot, immediate = false) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (immediate) {
        executePipelineForSnapshot(targetDoc, snap);
      } else {
        debounceTimerRef.current = setTimeout(() => {
          executePipelineForSnapshot(targetDoc, snap);
        }, 180);
      }
    },
    [executePipelineForSnapshot]
  );

  const pushSnapshot = useCallback(
    (
      label: string,
      updater: (prev: StudioEditSnapshot) => StudioEditSnapshot,
      immediate = false
    ) => {
      if (!docRef.current) return;
      const curDoc = docRef.current;
      const curSnap = curDoc.history[curDoc.historyIndex];
      const nextSnap: StudioEditSnapshot = {
        ...updater(curSnap),
        id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label,
        timestamp: Date.now(),
      };

      const nextHistory = curDoc.history.slice(0, curDoc.historyIndex + 1);
      nextHistory.push(nextSnap);
      // Cap history at 30 steps
      if (nextHistory.length > 30) nextHistory.shift();

      const updatedDoc: ImageDocument = {
        ...curDoc,
        history: nextHistory,
        historyIndex: nextHistory.length - 1,
      };
      docRef.current = updatedDoc;
      setDoc(updatedDoc);
      schedulePreview(updatedDoc, nextSnap, immediate);
    },
    [schedulePreview]
  );

  const handleFileSelected = async (file: File) => {
    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type) && !file.type.startsWith("image/")) {
      setErrorMsg("Format tidak didukung. Unggah file JPG, JPEG, PNG, atau WEBP.");
      return;
    }

    setErrorMsg(null);
    setPromptFeedback(null);
    studioScheduler.cancelActive();

    try {
      const newDoc = await createImageDocument(file);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
      disposeImageDocument(docRef.current);

      docRef.current = newDoc;
      setDoc(newDoc);
      setPreviewUrl(newDoc.originalUrl);
      setActiveModel("Local Color & Tone Engine");
      setMaskMethod("Full Frame");
      setLastDurationMs(null);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal membuka gambar.");
    }
  };

  const handleUndo = useCallback(() => {
    if (!docRef.current || docRef.current.historyIndex <= 0) return;
    const nextIdx = docRef.current.historyIndex - 1;
    const updated: ImageDocument = { ...docRef.current, historyIndex: nextIdx };
    docRef.current = updated;
    setDoc(updated);
    const snap = updated.history[nextIdx];
    if (nextIdx === 0) {
      if (previewUrlRef.current && previewUrlRef.current !== updated.originalUrl) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = null;
      setPreviewUrl(updated.originalUrl);
    } else {
      schedulePreview(updated, snap, true);
    }
  }, [schedulePreview]);

  const handleRedo = useCallback(() => {
    if (!docRef.current || docRef.current.historyIndex >= docRef.current.history.length - 1) return;
    const nextIdx = docRef.current.historyIndex + 1;
    const updated: ImageDocument = { ...docRef.current, historyIndex: nextIdx };
    docRef.current = updated;
    setDoc(updated);
    schedulePreview(updated, updated.history[nextIdx], true);
  }, [schedulePreview]);

  const handleResetAll = () => {
    if (!docRef.current) return;
    studioScheduler.cancelActive();
    const initial = createInitialSnapshot();
    const updated: ImageDocument = {
      ...docRef.current,
      history: [initial],
      historyIndex: 0,
    };
    docRef.current = updated;
    setDoc(updated);
    if (previewUrlRef.current && previewUrlRef.current !== updated.originalUrl) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = null;
    setPreviewUrl(updated.originalUrl);
    setPromptFeedback(null);
    setErrorMsg(null);
  };

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  const handleApplyPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim() || !docRef.current) return;

    const interpretation = interpretStudioPrompt(promptInput);
    setPromptFeedback(interpretation);

    if (interpretation.appliedOperations.length === 0) return;

    pushSnapshot(
      "Prompt Edit",
      (prev) => ({
        ...prev,
        adjustments: {
          ...prev.adjustments,
          ...interpretation.adjustments,
        },
        targetRegion: interpretation.targetRegion,
        atmospherePresetId:
          interpretation.atmospherePresetId !== null
            ? interpretation.atmospherePresetId
            : prev.atmospherePresetId,
        upscaleFactor:
          interpretation.upscaleFactor > 1 ? interpretation.upscaleFactor : prev.upscaleFactor,
        upscaleModelId:
          interpretation.upscaleModelId || prev.upscaleModelId,
        promptText: promptInput,
      }),
      true
    );
  };

  const handleApplyTemplate = (tpl: StudioTemplate) => {
    pushSnapshot(
      `Template: ${tpl.name}`,
      (prev) => ({
        ...prev,
        templateId: tpl.id,
        targetRegion: tpl.targetRegion,
        atmospherePresetId: tpl.atmospherePresetId,
        upscaleFactor: tpl.recommendedUpscale,
        upscaleModelId: tpl.recommendedModelId,
        adjustments: {
          ...DEFAULT_ADJUSTMENTS,
          ...tpl.adjustments,
        },
      }),
      true
    );
  };

  const handleExport = async (format: ExportFormat, quality: number) => {
    if (!docRef.current) return;
    const curDoc = docRef.current;
    const snap = curDoc.history[curDoc.historyIndex];

    setIsExporting(true);
    setErrorMsg(null);
    setProgress({ percent: 10, stage: "Merender ekspor resolusi penuh..." });

    const job = studioScheduler.schedule("studio-export", async (signal) => {
      const res = await runImagePipeline({
        imageUrl: curDoc.originalUrl,
        adjustments: snap.adjustments,
        atmospherePresetId: snap.atmospherePresetId,
        targetRegion: snap.targetRegion,
        upscaleFactor: snap.upscaleFactor,
        upscaleModelId: snap.upscaleModelId as UpscaleModelId | null,
        maxPreviewDim: 0, // Full resolution export
        signal,
        onProgress: (p) => setProgress(p),
      });

      try {
        const exported = await exportCanvasImage(res.canvas, {
          format,
          quality,
          filename: curDoc.metadata.name,
        });
        triggerBlobDownload(exported.objectUrl, exported.filename);
        setTimeout(() => URL.revokeObjectURL(exported.objectUrl), 10_000);
      } finally {
        res.canvas.width = 0;
        res.canvas.height = 0;
        URL.revokeObjectURL(res.previewObjectUrl);
      }
    });

    try {
      await job.promise;
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setErrorMsg(err?.message || "Ekspor gagal.");
      }
    } finally {
      setIsExporting(false);
      setProgress(null);
    }
  };

  const estimatedMemMb = doc
    ? estimatePipelineMemoryMb(
        doc.originalDimensions.width,
        doc.originalDimensions.height,
        currentSnapshot.upscaleFactor
      )
    : 0;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CleanLink
            href="/"
            className="gap-1.5 text-xs font-medium text-slate-400 hover:text-amber-400 transition-colors inline-flex items-center mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
          </CleanLink>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <Wand2 className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              AI Photo Studio
            </h1>
            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {deviceCaps?.hasWebGPU ? "WebGPU Ready" : "Local WASM + Canvas"}
            </span>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFileSelected(f);
            e.target.value = "";
          }}
        />

        {/* Workspace Toolbar Actions */}
        {doc && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={!canUndo || isProcessing}
              onClick={handleUndo}
              leftIcon={<Undo2 className="w-3.5 h-3.5" />}
              className="h-8 text-xs border-white/10"
            >
              Undo
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!canRedo || isProcessing}
              onClick={handleRedo}
              leftIcon={<Redo2 className="w-3.5 h-3.5" />}
              className="h-8 text-xs border-white/10"
            >
              Redo
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isProcessing || doc.historyIndex === 0}
              onClick={handleResetAll}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              className="h-8 text-xs border-white/10"
            >
              Reset
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Upload className="w-3.5 h-3.5 text-amber-400" />}
              className="h-8 text-xs border-white/10"
            >
              Change Photo
            </Button>
          </div>
        )}
      </div>

      {/* Prompt Editor Bar */}
      <form onSubmit={handleApplyPrompt} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            disabled={!doc || isProcessing}
            placeholder='Describe your edit (e.g. "Make the moon clearer but keep the original night atmosphere")'
            className="flex-1 h-10 px-3.5 rounded-xl bg-[#11151D] border border-white/[0.12] text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 disabled:opacity-50"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!doc || isProcessing || !promptInput.trim()}
            leftIcon={<Send className="w-3.5 h-3.5" />}
            className="h-10 px-4 text-xs font-bold shrink-0"
          >
            Apply Prompt
          </Button>
        </div>

        {/* Structured Prompt Interpretation Feedback */}
        {promptFeedback && (
          <div className="p-3 rounded-xl bg-[#11151D] border border-white/[0.1] text-xs space-y-1.5">
            {promptFeedback.appliedOperations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold">Applied:</span>
                {promptFeedback.appliedOperations.map((op) => (
                  <span
                    key={op}
                    className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-mono"
                  >
                    {op}
                  </span>
                ))}
              </div>
            )}
            {promptFeedback.preserveIdentityNotice && (
              <div className="flex items-center gap-1.5 text-sky-300 text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{promptFeedback.preserveIdentityNotice}</span>
              </div>
            )}
            {promptFeedback.unsupportedOperations.map((warn, i) => (
              <div key={i} className="flex items-start gap-1.5 text-amber-300 text-[11px]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{warn}</span>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Error & Progress Telemetry */}
      {errorMsg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {(isProcessing || isExporting) && progress && (
        <div className="p-3 rounded-xl bg-[#11151D] border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-mono">
            <span className="text-amber-400 font-bold flex items-center gap-2 truncate">
              <Cpu className="w-4 h-4 animate-spin shrink-0" />
              <span className="truncate">{progress.stage}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-white font-bold bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30">
                {progress.percent}%
              </span>
              <button
                type="button"
                onClick={() => studioScheduler.cancelActive()}
                className="text-red-300 hover:text-red-200 flex items-center gap-1 text-[11px]"
              >
                <XCircle className="w-3.5 h-3.5" /> Cancel
              </button>
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-150"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-2">
          <StudioCanvas
            originalUrl={doc?.originalUrl || null}
            previewUrl={previewUrl}
            aspectRatio={
              doc
                ? doc.originalDimensions.width / doc.originalDimensions.height
                : undefined
            }
            isDragging={isDragging}
            onPickFile={() => fileInputRef.current?.click()}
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
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileSelected(f);
            }}
          />

          {/* Processing Info Bar */}
          {doc && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#11151D] border border-white/[0.08] text-[11px] font-mono text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-white font-semibold truncate max-w-[180px]">
                  {doc.metadata.name}
                </span>
                <span>
                  {doc.originalDimensions.width}×{doc.originalDimensions.height} px
                </span>
                <span>• Est. ~{estimatedMemMb} MB RAM</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-amber-300">{activeModel}</span>
                <span>• {backendLabel}</span>
                <span>• Mask: {maskMethod}</span>
                {lastDurationMs !== null && <span>• {(lastDurationMs / 1000).toFixed(2)}s</span>}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4">
          <StudioControls
            adjustments={currentSnapshot.adjustments}
            atmospherePresetId={currentSnapshot.atmospherePresetId}
            activeTemplateId={currentSnapshot.templateId}
            targetRegion={currentSnapshot.targetRegion}
            upscaleFactor={currentSnapshot.upscaleFactor}
            upscaleModelId={currentSnapshot.upscaleModelId as UpscaleModelId | null}
            disabled={isProcessing || isExporting}
            hasImage={Boolean(doc)}
            isExporting={isExporting}
            onAdjustmentChange={(key, val) =>
              pushSnapshot(`Adjust ${key}`, (prev) => ({
                ...prev,
                adjustments: { ...prev.adjustments, [key]: val },
              }))
            }
            onApplyTemplate={handleApplyTemplate}
            onSelectAtmosphere={(id) =>
              pushSnapshot(
                id ? `Atmosphere: ${id}` : "Clear Atmosphere",
                (prev) => ({ ...prev, atmospherePresetId: id }),
                true
              )
            }
            onSelectRegion={(region: RegionTarget) =>
              pushSnapshot(
                `Region: ${region}`,
                (prev) => ({ ...prev, targetRegion: region }),
                true
              )
            }
            onSelectUpscale={(factor, modelId) =>
              pushSnapshot(
                factor === 1 ? "Upscale Off" : `Upscale ${factor}x`,
                (prev) => ({
                  ...prev,
                  upscaleFactor: factor,
                  upscaleModelId: modelId,
                }),
                true
              )
            }
            onExport={handleExport}
          />
        </div>
      </div>
    </div>
  );
}
