"use client";

import type { RegionTarget, StudioAdjustments } from "@/lib/studio/image-document";
import type { UpscaleModelId } from "@/lib/studio/model-registry";

export interface PromptInterpretation {
  summary: string;
  targetRegion: RegionTarget;
  adjustments: Partial<StudioAdjustments>;
  atmospherePresetId: string | null;
  upscaleFactor: 1 | 2 | 4;
  upscaleModelId: UpscaleModelId | null;
  appliedOperations: string[];
  unsupportedOperations: string[];
  preserveIdentityNotice?: string;
}

const GENERATIVE_KEYWORDS = [
  "add ",
  "remove ",
  "delete ",
  "erase ",
  "replace ",
  "swap ",
  "generate ",
  "outpaint",
  "extend background",
  "change clothes",
  "change outfit",
  "tambah ",
  "hapus ",
  "hilangkan ",
  "ganti objek",
  "ubah baju",
];

/**
 * Deterministic, safe natural-language prompt interpreter (EN + ID).
 * Maps user intent to supported non-generative & local AI operations,
 * and explicitly flags unsupported generative requests.
 */
export function interpretStudioPrompt(prompt: string): PromptInterpretation {
  const lower = prompt.toLowerCase().trim();
  const adjustments: Partial<StudioAdjustments> = {};
  const appliedOperations: string[] = [];
  const unsupportedOperations: string[] = [];

  let targetRegion: RegionTarget = "full";
  let atmospherePresetId: string | null = null;
  let upscaleFactor: 1 | 2 | 4 = 1;
  let upscaleModelId: UpscaleModelId | null = null;
  let preserveIdentityNotice: string | undefined;

  if (!lower) {
    return {
      summary: "Masukkan instruksi editing untuk diterjemahkan ke pipeline.",
      targetRegion: "full",
      adjustments: {},
      atmospherePresetId: null,
      upscaleFactor: 1,
      upscaleModelId: null,
      appliedOperations: [],
      unsupportedOperations: [],
    };
  }

  // Detect unsupported generative requests
  for (const kw of GENERATIVE_KEYWORDS) {
    if (lower.includes(kw)) {
      unsupportedOperations.push(
        `Generative object addition/removal/replacement ("${kw.trim()}") requires a local diffusion/inpainting model which is not enabled in this lightweight browser pipeline.`
      );
      break;
    }
  }

  // Region detection
  if (/\b(moon|bulan)\b/.test(lower)) {
    targetRegion = "moon";
    appliedOperations.push("Localized Moon/Celestial Mask");
  } else if (/\b(sky|langit|cloud|awan)\b/.test(lower)) {
    targetRegion = "sky";
    appliedOperations.push("Localized Sky Mask");
  } else if (/\b(face|wajah|portrait|potret|skin|kulit)\b/.test(lower)) {
    targetRegion = "face";
    appliedOperations.push("Face/Skin-Aware Region Mask");
    if (/without changing|preserve|jangan ubah|pertahankan/.test(lower)) {
      preserveIdentityNotice =
        "Facial identity strictly preserved (non-generative tone & detail adjustments only).";
    }
  } else if (/\b(background|latar)\b/.test(lower)) {
    targetRegion = "background";
    appliedOperations.push("Background Region Mask");
  }

  // Noise reduction
  if (/noise|grainy|bintik|halus|denoise|bersih/.test(lower)) {
    adjustments.denoiseStrength = 32;
    appliedOperations.push("Edge-Preserving Denoise (32%)");
  }

  // General enhancement / clarity / sharpness
  if (/enhance|clear|clearer|sharp|crisp|detail|jernih|tajam|perjelas|hd/.test(lower)) {
    adjustments.enhanceStrength = 35;
    adjustments.sharpness = 26;
    appliedOperations.push("Detail Clarity & Micro-Sharpen");
  }

  // Upscaling
  if (/upscale|4x|4k|super.?resolution|resolusi/.test(lower)) {
    upscaleFactor = /4x|4k/.test(lower) ? 4 : 2;
    upscaleModelId = /anime|2d|illustration|ilustrasi/.test(lower)
      ? "realesr-anime-6b"
      : "realesr-general-x4v3";
    appliedOperations.push(`${upscaleFactor}x Neural Super-Resolution (${upscaleModelId})`);
  }

  // Brightness / Exposure / Lighting
  if (/bright|brighter|terang|cerah|lift|exposure/.test(lower)) {
    adjustments.exposure = 12;
    adjustments.shadows = 16;
    appliedOperations.push("Exposure & Shadow Lift");
  } else if (/dark|darker|gelap|moody/.test(lower)) {
    adjustments.exposure = -10;
    adjustments.blacks = -8;
    appliedOperations.push("Moody Exposure & Deeper Blacks");
  }

  // Highlight glow / moon glare
  if (/glow|glare|highlight|silau|overexposed/.test(lower) || targetRegion === "moon") {
    adjustments.highlights = -26;
    adjustments.contrast = (adjustments.contrast || 0) + 16;
    appliedOperations.push("Highlight Recovery & Local Contrast");
  }

  // Atmosphere presets
  if (/cinematic|sinematik|film/.test(lower)) {
    atmospherePresetId = /night|malam/.test(lower) ? "cinematic-night" : "soft-film";
    adjustments.atmosphereIntensity = 55;
    appliedOperations.push(`Atmosphere: ${atmospherePresetId}`);
  } else if (/night|malam/.test(lower)) {
    atmospherePresetId = /cool|dingin|moon/.test(lower) ? "cool-moonlight" : "natural-night";
    adjustments.atmosphereIntensity = 50;
    appliedOperations.push(`Atmosphere: ${atmospherePresetId} (preserves night darkness)`);
  } else if (/sunset|senja|warm|hangat|golden/.test(lower)) {
    atmospherePresetId = /golden/.test(lower) ? "golden-hour" : "warm-sunset";
    adjustments.atmosphereIntensity = 55;
    appliedOperations.push(`Atmosphere: ${atmospherePresetId}`);
  } else if (/mist|fog|kabut/.test(lower)) {
    atmospherePresetId = "misty-morning";
    adjustments.atmosphereIntensity = 55;
    appliedOperations.push("Atmosphere: misty-morning");
  }

  // Default fallback if prompt was very generic
  if (appliedOperations.length === 0 && unsupportedOperations.length === 0) {
    adjustments.enhanceStrength = 25;
    adjustments.contrast = 8;
    adjustments.sharpness = 14;
    appliedOperations.push("Balanced Natural Enhancement (Clarity + Contrast)");
  }

  return {
    summary:
      appliedOperations.length > 0
        ? `Mapped to ${appliedOperations.length} supported operation(s).`
        : "No supported non-generative operations matched.",
    targetRegion,
    adjustments,
    atmospherePresetId,
    upscaleFactor,
    upscaleModelId,
    appliedOperations,
    unsupportedOperations,
    preserveIdentityNotice,
  };
}
