"use client";

export type AIModelType = "upscale" | "denoise" | "face-restore" | "segmentation";

export type UpscaleModelId =
  | "realesr-general-x4v3"
  | "realesr-anime-6b"
  | "realesr-animevideov3";

export type SupportedContent =
  | "general-photo"
  | "anime-illustration"
  | "anime-video-compact";

export type RuntimeBackend = "webgpu" | "wasm";

export interface AIModelDefinition {
  id: UpscaleModelId;
  displayName: string;
  shortName: string;
  url: string;
  type: AIModelType;
  supportedContent: SupportedContent;
  inputShape: {
    channels: 3;
    layout: "NCHW";
    valueRange: [number, number];
    dynamicSpatial: boolean;
  };
  outputScale: 4;
  runtimeCompatibility: RuntimeBackend[];
  modelSizeBytes: number;
  minMemoryMb: number;
  license: string;
  characteristics: string;
  recommendedForMobile: boolean;
}

export const MODEL_REGISTRY: Record<UpscaleModelId, AIModelDefinition> = {
  "realesr-general-x4v3": {
    id: "realesr-general-x4v3",
    displayName: "Real-ESRGAN General x4v3",
    shortName: "General x4v3",
    url: "/models/realesr-general-x4v3.onnx",
    type: "upscale",
    supportedContent: "general-photo",
    inputShape: {
      channels: 3,
      layout: "NCHW",
      valueRange: [0, 1],
      dynamicSpatial: true,
    },
    outputScale: 4,
    runtimeCompatibility: ["webgpu", "wasm"],
    modelSizeBytes: 4_866_417,
    minMemoryMb: 256,
    license: "BSD-3-Clause (xinntao/Real-ESRGAN)",
    characteristics:
      "Compact SRVGGNetCompact architecture for real-world photos, landscapes, architecture, and general textures.",
    recommendedForMobile: true,
  },
  "realesr-anime-6b": {
    id: "realesr-anime-6b",
    displayName: "Real-ESRGAN Anime 6B",
    shortName: "Anime 6B",
    url: "/models/realesr-anime-6b.onnx",
    type: "upscale",
    supportedContent: "anime-illustration",
    inputShape: {
      channels: 3,
      layout: "NCHW",
      valueRange: [0, 1],
      dynamicSpatial: true,
    },
    outputScale: 4,
    runtimeCompatibility: ["webgpu", "wasm"],
    modelSizeBytes: 17_906_556,
    minMemoryMb: 512,
    license: "BSD-3-Clause (xinntao/Real-ESRGAN)",
    characteristics:
      "6-block RRDBNet architecture tuned for clean 2D line art, anime frames, and digital illustrations.",
    recommendedForMobile: false,
  },
  "realesr-animevideov3": {
    id: "realesr-animevideov3",
    displayName: "Real-ESRGAN AnimeVideo v3",
    shortName: "Compact Fast v3",
    url: "/models/realesr-animevideov3.onnx",
    type: "upscale",
    supportedContent: "anime-video-compact",
    inputShape: {
      channels: 3,
      layout: "NCHW",
      valueRange: [0, 1],
      dynamicSpatial: true,
    },
    outputScale: 4,
    runtimeCompatibility: ["webgpu", "wasm"],
    modelSizeBytes: 2_495_473,
    minMemoryMb: 128,
    license: "BSD-3-Clause (xinntao/Real-ESRGAN)",
    characteristics:
      "Ultra-lightweight compact network (2.4 MB) for fast 4x upscaling of anime, video frames, and low-memory devices.",
    recommendedForMobile: true,
  },
};

export const UPSCALE_MODELS: AIModelDefinition[] = Object.values(MODEL_REGISTRY);

export function getUpscaleModelById(id: string): AIModelDefinition {
  if (id in MODEL_REGISTRY) {
    return MODEL_REGISTRY[id as UpscaleModelId];
  }
  return MODEL_REGISTRY["realesr-general-x4v3"];
}

export function formatModelSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
