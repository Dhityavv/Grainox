"use client";

import type {
  RegionTarget,
  StudioAdjustments,
} from "@/lib/studio/image-document";
import {
  applyColorAndToneEngine,
  getAtmospherePresetById,
} from "@/lib/studio/color-engine";
import { computeRegionMask } from "@/lib/studio/segmentation";
import { runAiUpscale, type UpscaleProgress } from "@/lib/ai-upscaler";
import type { UpscaleModelId } from "@/lib/studio/model-registry";
import type { ProcessingProfile } from "@/lib/studio/device-capabilities";

export interface PipelineRunOptions {
  imageUrl: string;
  adjustments: StudioAdjustments;
  atmospherePresetId: string | null;
  targetRegion: RegionTarget;
  upscaleFactor: 1 | 2 | 4;
  upscaleModelId: UpscaleModelId | null;
  profile?: ProcessingProfile;
  /** Cap working resolution for fast interactive preview (omit or 0 for full resolution) */
  maxPreviewDim?: number;
  signal?: AbortSignal;
  onProgress?: (progress: UpscaleProgress) => void;
}

export interface PipelineRunResult {
  canvas: HTMLCanvasElement;
  previewObjectUrl: string;
  width: number;
  height: number;
  activeModel: string;
  backend: string;
  isFallback: boolean;
  maskMethod: string;
  durationMs: number;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException("Proses studio dibatalkan.", "AbortError");
  }
}

/**
 * Unified ImagePipeline:
 * 1. Optional Neural Super-Resolution (reusing runAiUpscale)
 * 2. Decode to Canvas (capped to maxPreviewDim for interactive preview or full-res for export)
 * 3. Local Region Segmentation Mask (when targetRegion !== "full")
 * 4. Color Grading, Tone, Denoise, Sharpening & Atmosphere Engine
 */
export async function runImagePipeline(
  options: PipelineRunOptions
): Promise<PipelineRunResult> {
  const {
    imageUrl,
    adjustments,
    atmospherePresetId,
    targetRegion,
    upscaleFactor,
    upscaleModelId,
    profile = "auto",
    maxPreviewDim = 1280,
    signal,
    onProgress,
  } = options;

  const startTime = typeof performance !== "undefined" ? performance.now() : Date.now();
  throwIfAborted(signal);

  let sourceUrl = imageUrl;
  let tempUpscaleUrl: string | null = null;
  let activeModel = "Local Color & Tone Engine";
  let backend = "Canvas 2D (Client-Side)";
  let isFallback = false;

  try {
    // Stage 1: Neural Upscale if requested
    if ((upscaleFactor === 2 || upscaleFactor === 4) && upscaleModelId) {
      const upRes = await runAiUpscale(imageUrl, {
        scale: upscaleFactor,
        modelId: upscaleModelId,
        profile,
        signal,
        allowFallback: true,
        onProgress,
      });
      sourceUrl = upRes.objectUrl;
      tempUpscaleUrl = upRes.objectUrl;
      activeModel = upRes.modelDisplayName;
      backend = upRes.backend;
      isFallback = upRes.isFallback;
    }

    throwIfAborted(signal);
    onProgress?.({ percent: 90, stage: "Memuat buffer gambar untuk grading..." });

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = sourceUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Gagal memuat gambar pada pipeline."));
    });

    throwIfAborted(signal);

    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;
    let workW = origW;
    let workH = origH;

    if (maxPreviewDim > 0 && (origW > maxPreviewDim || origH > maxPreviewDim)) {
      const ratio = Math.min(maxPreviewDim / origW, maxPreviewDim / origH);
      workW = Math.max(1, Math.round(origW * ratio));
      workH = Math.max(1, Math.round(origH * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = workW;
    canvas.height = workH;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Kanvas 2D tidak tersedia.");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, workW, workH);

    // Yield briefly so UI remains responsive
    await new Promise((r) => setTimeout(r, 0));
    throwIfAborted(signal);

    onProgress?.({ percent: 94, stage: "Menerapkan segmentasi lokal & color grading..." });
    const imgData = ctx.getImageData(0, 0, workW, workH);

    let regionMask: Float32Array | undefined;
    let maskMethod = "Full Frame";
    if (targetRegion !== "full") {
      const seg = computeRegionMask(imgData.data, workW, workH, targetRegion);
      regionMask = seg.mask;
      maskMethod = seg.method;
    }

    const preset = getAtmospherePresetById(atmospherePresetId);
    applyColorAndToneEngine(imgData.data, workW, workH, adjustments, preset, regionMask);
    ctx.putImageData(imgData, 0, 0);

    throwIfAborted(signal);
    onProgress?.({ percent: 98, stage: "Menyusun pratinjau studio..." });

    const previewBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal membuat pratinjau."))),
        "image/png"
      );
    });

    const previewObjectUrl = URL.createObjectURL(previewBlob);
    const durationMs = Math.round(
      (typeof performance !== "undefined" ? performance.now() : Date.now()) - startTime
    );

    onProgress?.({ percent: 100, stage: "Selesai!" });

    return {
      canvas,
      previewObjectUrl,
      width: workW,
      height: workH,
      activeModel,
      backend,
      isFallback,
      maskMethod,
      durationMs,
    };
  } finally {
    if (tempUpscaleUrl) {
      URL.revokeObjectURL(tempUpscaleUrl);
    }
  }
}
