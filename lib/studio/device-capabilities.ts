"use client";

export type DeviceTier = "low-memory" | "balanced" | "high-performance";
export type ProcessingProfile = "auto" | "quality" | "balanced" | "fast";

export interface DeviceCapabilities {
  hasWebGPU: boolean;
  hasWasm: boolean;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number;
  maxGpuBufferSize: number | null;
  isCoarsePointer: boolean;
  tier: DeviceTier;
  warmupMs: number | null;
}

export interface ResolvedProcessingConfig {
  maxInputDim: number;
  tileSize: number;
  pad: number;
  preferWebGPU: boolean;
  effectiveTier: DeviceTier;
}

let cachedCapabilities: DeviceCapabilities | null = null;

/**
 * Lightweight CPU/array warm-up micro-benchmark to gauge single-thread JS/WASM throughput.
 */
function runWarmupMicroBenchmark(): number {
  if (typeof performance === "undefined") return 10;
  const start = performance.now();
  const size = 64 * 64 * 3;
  const buf = new Float32Array(size);
  let acc = 0;
  for (let i = 0; i < size; i++) {
    buf[i] = (i & 255) / 255.0;
    acc += buf[i] * 0.5;
  }
  if (acc < 0) console.debug(acc);
  return Math.round((performance.now() - start) * 100) / 100;
}

/**
 * Detect actual hardware and browser runtime capabilities without relying solely on UA strings.
 */
export async function detectDeviceCapabilities(): Promise<DeviceCapabilities> {
  if (cachedCapabilities) return cachedCapabilities;

  const hasWasm = typeof WebAssembly === "object" && typeof WebAssembly.instantiate === "function";
  const deviceMemoryGb =
    typeof navigator !== "undefined" && typeof (navigator as any).deviceMemory === "number"
      ? ((navigator as any).deviceMemory as number)
      : null;
  const hardwareConcurrency =
    typeof navigator !== "undefined" && typeof navigator.hardwareConcurrency === "number"
      ? navigator.hardwareConcurrency
      : 2;
  const isCoarsePointer =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;

  let hasWebGPU = false;
  let maxGpuBufferSize: number | null = null;

  if (typeof navigator !== "undefined" && "gpu" in navigator && (navigator as any).gpu) {
    try {
      const adapter = await (navigator as any).gpu.requestAdapter();
      if (adapter) {
        hasWebGPU = true;
        maxGpuBufferSize =
          typeof adapter.limits?.maxBufferSize === "number"
            ? adapter.limits.maxBufferSize
            : null;
      }
    } catch {
      hasWebGPU = false;
    }
  }

  const warmupMs = runWarmupMicroBenchmark();

  let tier: DeviceTier = "balanced";
  if (
    (deviceMemoryGb !== null && deviceMemoryGb <= 2) ||
    (!hasWebGPU && hardwareConcurrency <= 2) ||
    (isCoarsePointer && !hasWebGPU && deviceMemoryGb !== null && deviceMemoryGb <= 3)
  ) {
    tier = "low-memory";
  } else if (
    hasWebGPU &&
    (deviceMemoryGb === null || deviceMemoryGb >= 6) &&
    hardwareConcurrency >= 4 &&
    (maxGpuBufferSize === null || maxGpuBufferSize >= 256 * 1024 * 1024)
  ) {
    tier = "high-performance";
  }

  cachedCapabilities = {
    hasWebGPU,
    hasWasm,
    deviceMemoryGb,
    hardwareConcurrency,
    maxGpuBufferSize,
    isCoarsePointer,
    tier,
    warmupMs,
  };

  return cachedCapabilities;
}

/**
 * Resolve tile size, padding, and safe max input dimension from device capabilities + user profile.
 */
export function resolveProcessingConfig(
  caps: DeviceCapabilities,
  profile: ProcessingProfile = "auto",
  modelSizeBytes: number = 5_000_000
): ResolvedProcessingConfig {
  const isHeavyModel = modelSizeBytes > 12_000_000;

  // Base config by detected hardware tier
  const baseByTier: Record<DeviceTier, { maxInputDim: number; tileSize: number; pad: number }> = {
    "low-memory": {
      maxInputDim: isHeavyModel ? 512 : 640,
      tileSize: isHeavyModel ? 128 : 160,
      pad: 12,
    },
    balanced: {
      maxInputDim: isHeavyModel ? 896 : 1080,
      tileSize: isHeavyModel ? 160 : 208,
      pad: 12,
    },
    "high-performance": {
      maxInputDim: isHeavyModel ? 1280 : 1600,
      tileSize: isHeavyModel ? 208 : 256,
      pad: 16,
    },
  };

  if (profile === "fast") {
    return {
      maxInputDim: caps.tier === "high-performance" ? 960 : 640,
      tileSize: 192,
      pad: 12,
      preferWebGPU: caps.hasWebGPU,
      effectiveTier: caps.tier,
    };
  }

  if (profile === "quality") {
    return {
      maxInputDim: isHeavyModel ? 1440 : 1920,
      tileSize: isHeavyModel ? 192 : 240,
      pad: 16,
      preferWebGPU: caps.hasWebGPU,
      effectiveTier: caps.tier,
    };
  }

  if (profile === "balanced") {
    return {
      ...baseByTier.balanced,
      preferWebGPU: caps.hasWebGPU,
      effectiveTier: caps.tier,
    };
  }

  return {
    ...baseByTier[caps.tier],
    preferWebGPU: caps.hasWebGPU,
    effectiveTier: caps.tier,
  };
}
