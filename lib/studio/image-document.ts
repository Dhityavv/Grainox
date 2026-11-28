"use client";

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ImageFileMetadata {
  name: string;
  sizeBytes: number;
  mimeType: string;
  lastModified: number;
}

export interface StudioAdjustments {
  enhanceStrength: number; // 0 to 100
  denoiseStrength: number; // 0 to 100
  sharpness: number; // 0 to 100
  exposure: number; // -100 to 100
  gamma: number; // -50 to 50
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  vibrance: number; // -100 to 100
  temperature: number; // -100 (cool) to 100 (warm)
  tint: number; // -100 (green) to 100 (magenta)
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  blacks: number; // -100 to 100
  whites: number; // -100 to 100
  atmosphereIntensity: number; // 0 to 100
  vignette: number; // 0 to 100
  bloom: number; // 0 to 100
  filmGrain: number; // 0 to 100
}

export const DEFAULT_ADJUSTMENTS: StudioAdjustments = {
  enhanceStrength: 0,
  denoiseStrength: 0,
  sharpness: 0,
  exposure: 0,
  gamma: 0,
  contrast: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  blacks: 0,
  whites: 0,
  atmosphereIntensity: 50,
  vignette: 0,
  bloom: 0,
  filmGrain: 0,
};

export type RegionTarget = "full" | "sky" | "moon" | "face" | "subject" | "background";

export interface StudioEditSnapshot {
  id: string;
  label: string;
  timestamp: number;
  adjustments: StudioAdjustments;
  atmospherePresetId: string | null;
  templateId: string | null;
  targetRegion: RegionTarget;
  upscaleFactor: 1 | 2 | 4;
  upscaleModelId: string | null;
  promptText: string;
}

export interface ImageDocument {
  id: string;
  originalFile: File;
  originalUrl: string;
  originalDimensions: ImageDimensions;
  metadata: ImageFileMetadata;
  workingPreviewUrl: string | null;
  upscaledBlob: Blob | null;
  upscaledUrl: string | null;
  upscaledDimensions: ImageDimensions | null;
  history: StudioEditSnapshot[];
  historyIndex: number;
}

export function createInitialSnapshot(): StudioEditSnapshot {
  return {
    id: `snap_${Date.now()}`,
    label: "Original",
    timestamp: Date.now(),
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    atmospherePresetId: null,
    templateId: null,
    targetRegion: "full",
    upscaleFactor: 1,
    upscaleModelId: null,
    promptText: "",
  };
}

/**
 * Decodes an image File and returns its natural dimensions without keeping base64 strings in memory.
 */
export async function createImageDocument(file: File): Promise<ImageDocument> {
  const originalUrl = URL.createObjectURL(file);

  try {
    const dims = await new Promise<ImageDimensions>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        resolve({
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
        });
      };
      img.onerror = () => reject(new Error(`Gagal mendekode gambar: ${file.name}`));
      img.src = originalUrl;
    });

    return {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      originalFile: file,
      originalUrl,
      originalDimensions: dims,
      metadata: {
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type || "image/png",
        lastModified: file.lastModified,
      },
      workingPreviewUrl: null,
      upscaledBlob: null,
      upscaledUrl: null,
      upscaledDimensions: null,
      history: [createInitialSnapshot()],
      historyIndex: 0,
    };
  } catch (err) {
    URL.revokeObjectURL(originalUrl);
    throw err;
  }
}

/**
 * Revokes all Object URLs associated with an ImageDocument to prevent memory leaks.
 */
export function disposeImageDocument(doc: ImageDocument | null): void {
  if (!doc) return;
  if (doc.originalUrl) URL.revokeObjectURL(doc.originalUrl);
  if (doc.workingPreviewUrl && doc.workingPreviewUrl !== doc.originalUrl) {
    URL.revokeObjectURL(doc.workingPreviewUrl);
  }
  if (doc.upscaledUrl && doc.upscaledUrl !== doc.originalUrl) {
    URL.revokeObjectURL(doc.upscaledUrl);
  }
}
