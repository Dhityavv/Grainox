"use client";

import type { StudioAdjustments } from "@/lib/studio/image-document";

export interface AtmospherePreset {
  id: string;
  name: string;
  description: string;
  category: "night" | "warm" | "cool" | "cinematic";
  previewGradient: string;
  adjustments: Partial<StudioAdjustments>;
  splitTone?: {
    shadowRgb: [number, number, number];
    highlightRgb: [number, number, number];
    balance: number; // 0 to 1
  };
}

export const ATMOSPHERE_PRESETS: AtmospherePreset[] = [
  {
    id: "natural-night",
    name: "Natural Night",
    description: "Preserves natural night darkness while lifting shadow clarity gently.",
    category: "night",
    previewGradient: "linear-gradient(135deg, #0b1020 0%, #1d2d44 100%)",
    adjustments: {
      exposure: 4,
      contrast: 8,
      shadows: 14,
      highlights: -10,
      saturation: -4,
      temperature: -6,
      vignette: 12,
    },
  },
  {
    id: "cinematic-night",
    name: "Cinematic Night",
    description: "Teal shadows with subtle warm highlights for moody night scenes.",
    category: "night",
    previewGradient: "linear-gradient(135deg, #071924 0%, #1f404d 60%, #d99b52 100%)",
    adjustments: {
      exposure: 2,
      contrast: 14,
      shadows: 10,
      highlights: -14,
      blacks: -8,
      vibrance: 10,
      vignette: 20,
    },
    splitTone: {
      shadowRgb: [14, 48, 62],
      highlightRgb: [255, 214, 165],
      balance: 0.35,
    },
  },
  {
    id: "cool-moonlight",
    name: "Cool Moonlight",
    description: "Crisp silver-blue moonlight tone with controlled highlight glow.",
    category: "cool",
    previewGradient: "linear-gradient(135deg, #0c1428 0%, #3b5998 65%, #cbd5e1 100%)",
    adjustments: {
      temperature: -18,
      tint: -4,
      highlights: -18,
      contrast: 12,
      saturation: -8,
      bloom: 8,
    },
    splitTone: {
      shadowRgb: [18, 32, 68],
      highlightRgb: [215, 232, 255],
      balance: 0.4,
    },
  },
  {
    id: "warm-sunset",
    name: "Warm Sunset",
    description: "Rich amber-gold warmth with soft shadow depth.",
    category: "warm",
    previewGradient: "linear-gradient(135deg, #451a03 0%, #c2410c 55%, #fbbf24 100%)",
    adjustments: {
      temperature: 22,
      tint: 6,
      vibrance: 16,
      highlights: -10,
      shadows: 10,
      bloom: 10,
    },
    splitTone: {
      shadowRgb: [58, 28, 38],
      highlightRgb: [255, 198, 120],
      balance: 0.45,
    },
  },
  {
    id: "golden-hour",
    name: "Golden Hour",
    description: "Soft honey sunlight glow with natural skin and foliage tones.",
    category: "warm",
    previewGradient: "linear-gradient(135deg, #78350f 0%, #d97706 60%, #fde68a 100%)",
    adjustments: {
      exposure: 6,
      temperature: 16,
      highlights: -8,
      shadows: 14,
      vibrance: 12,
      bloom: 14,
    },
  },
  {
    id: "blue-hour",
    name: "Blue Hour",
    description: "Deep twilight cobalt atmosphere with balanced midtones.",
    category: "cool",
    previewGradient: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #60a5fa 100%)",
    adjustments: {
      temperature: -20,
      exposure: 4,
      contrast: 10,
      shadows: 12,
      vibrance: 12,
    },
  },
  {
    id: "misty-morning",
    name: "Misty Morning",
    description: "Lifted blacks and gentle cool haze for calm morning light.",
    category: "cool",
    previewGradient: "linear-gradient(135deg, #334155 0%, #94a3b8 60%, #e2e8f0 100%)",
    adjustments: {
      blacks: 16,
      contrast: -8,
      temperature: -8,
      saturation: -12,
      shadows: 16,
      bloom: 12,
    },
  },
  {
    id: "overcast",
    name: "Overcast",
    description: "Balanced neutral contrast for cloudy daylight scenes.",
    category: "cool",
    previewGradient: "linear-gradient(135deg, #1e293b 0%, #64748b 100%)",
    adjustments: {
      contrast: 10,
      temperature: -4,
      shadows: 12,
      highlights: -8,
      saturation: -6,
    },
  },
  {
    id: "dramatic-clouds",
    name: "Dramatic Clouds",
    description: "Strong highlight recovery and midtone micro-contrast for skies.",
    category: "cinematic",
    previewGradient: "linear-gradient(135deg, #18181b 0%, #3f3f46 50%, #a1a1aa 100%)",
    adjustments: {
      highlights: -26,
      contrast: 18,
      whites: 10,
      blacks: -10,
      sharpness: 18,
      vibrance: 10,
    },
  },
  {
    id: "soft-film",
    name: "Soft Film",
    description: "Analog film tonal roll-off with subtle organic grain.",
    category: "cinematic",
    previewGradient: "linear-gradient(135deg, #27272a 0%, #78716c 60%, #e7e5e4 100%)",
    adjustments: {
      contrast: -6,
      blacks: 12,
      highlights: -12,
      saturation: -10,
      temperature: 6,
      filmGrain: 18,
      vignette: 14,
    },
  },
];

export function getAtmospherePresetById(id: string | null): AtmospherePreset | null {
  if (!id) return null;
  return ATMOSPHERE_PRESETS.find((p) => p.id === id) || null;
}

/**
 * Combines base user adjustments with an optional atmosphere preset scaled by atmosphereIntensity.
 */
export function resolveEffectiveAdjustments(
  base: StudioAdjustments,
  preset: AtmospherePreset | null
): StudioAdjustments {
  if (!preset) return base;
  const factor = Math.max(0, Math.min(1, base.atmosphereIntensity / 100));
  const out = { ...base };

  (Object.keys(preset.adjustments) as Array<keyof StudioAdjustments>).forEach((key) => {
    const val = preset.adjustments[key];
    if (typeof val === "number") {
      out[key] = Math.max(-100, Math.min(100, out[key] + val * factor));
    }
  });

  return out;
}

/**
 * Edge-preserving fast 3x3 bilateral-like denoise on RGBA buffer.
 */
function applyEdgePreservingDenoise(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number
): void {
  if (strength <= 0) return;
  const copy = new Uint8ClampedArray(data);
  const amount = Math.min(1, strength / 100);
  const threshold = 12 + amount * 38;
  const invThreshSq = 1 / (2 * threshold * threshold);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const cIdx = (y * w + x) * 4;
      const cr = copy[cIdx];
      const cg = copy[cIdx + 1];
      const cb = copy[cIdx + 2];

      let sumR = cr;
      let sumG = cg;
      let sumB = cb;
      let wSum = 1.0;

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nIdx = ((y + dy) * w + (x + dx)) * 4;
          const dr = copy[nIdx] - cr;
          const dg = copy[nIdx + 1] - cg;
          const db = copy[nIdx + 2] - cb;
          const distSq = dr * dr + dg * dg + db * db;
          const weight = Math.exp(-distSq * invThreshSq) * amount;
          sumR += copy[nIdx] * weight;
          sumG += copy[nIdx + 1] * weight;
          sumB += copy[nIdx + 2] * weight;
          wSum += weight;
        }
      }

      data[cIdx] = Math.round(sumR / wSum);
      data[cIdx + 1] = Math.round(sumG / wSum);
      data[cIdx + 2] = Math.round(sumB / wSum);
    }
  }
}

/**
 * Fast unsharp-mask / clarity pass.
 */
function applySharpening(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number
): void {
  if (strength <= 0) return;
  const copy = new Uint8ClampedArray(data);
  const amount = (strength / 100) * 0.9;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      const up = ((y - 1) * w + x) * 4;
      const down = ((y + 1) * w + x) * 4;
      const left = (y * w + (x - 1)) * 4;
      const right = (y * w + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c];
        const avg = (copy[up + c] + copy[down + c] + copy[left + c] + copy[right + c]) * 0.25;
        const detail = center - avg;
        // Soft threshold to avoid amplifying flat noise
        if (Math.abs(detail) > 2) {
          data[idx + c] = Math.max(0, Math.min(255, Math.round(center + detail * amount)));
        }
      }
    }
  }
}

/**
 * Applies full non-generative color grading, tone curve, atmosphere, denoise, and sharpening
 * to an RGBA buffer, optionally blended with a localized region mask.
 */
export function applyColorAndToneEngine(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  adjustments: StudioAdjustments,
  preset: AtmospherePreset | null = null,
  regionMask?: Float32Array
): void {
  const eff = resolveEffectiveAdjustments(adjustments, preset);
  const orig = regionMask ? new Uint8ClampedArray(rgba) : null;

  // 1. Edge-preserving denoise
  if (eff.denoiseStrength > 0) {
    applyEdgePreservingDenoise(rgba, width, height, eff.denoiseStrength);
  }

  // Precompute tone scalars
  const exposureMult = Math.pow(2, eff.exposure / 50);
  const gammaVal = Math.max(0.4, Math.min(2.2, 1 - eff.gamma / 100));
  const contrastFactor =
    eff.contrast !== 0
      ? (259 * (eff.contrast * 1.25 + 255)) / (255 * (259 - eff.contrast * 1.25))
      : 1;
  const satMult = 1 + eff.saturation / 100;
  const vibMult = eff.vibrance / 100;
  const tempShift = eff.temperature * 0.45;
  const tintShift = eff.tint * 0.35;
  const shadowLift = eff.shadows * 0.35;
  const highlightPull = eff.highlights * 0.35;
  const blackLift = eff.blacks * 0.25;
  const whitePush = eff.whites * 0.25;
  const enhanceBoost = eff.enhanceStrength / 100;
  const vignetteStrength = (eff.vignette / 100) * 0.65;
  const bloomStrength = (eff.bloom / 100) * 0.25;
  const grainStrength = (eff.filmGrain / 100) * 18;
  const atmosphereFactor = Math.max(0, Math.min(1, eff.atmosphereIntensity / 100));
  const splitTone = preset?.splitTone;

  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const maxDistSq = halfW * halfW + halfH * halfH;

  for (let y = 0; y < height; y++) {
    const dy = y - halfH;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;

      let r = rgba[p];
      let g = rgba[p + 1];
      let b = rgba[p + 2];

      // Exposure
      if (eff.exposure !== 0) {
        r *= exposureMult;
        g *= exposureMult;
        b *= exposureMult;
      }

      // White balance (temperature & tint)
      if (eff.temperature !== 0 || eff.tint !== 0) {
        r += tempShift + tintShift * 0.5;
        g -= tintShift;
        b -= tempShift - tintShift * 0.5;
      }

      // Blacks / Whites / Shadows / Highlights
      const lumNorm = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (eff.shadows !== 0) {
        const wShadow = Math.pow(Math.max(0, 1 - lumNorm), 2);
        r += shadowLift * wShadow;
        g += shadowLift * wShadow;
        b += shadowLift * wShadow;
      }
      if (eff.highlights !== 0) {
        const wHigh = Math.pow(Math.max(0, lumNorm), 2);
        r += highlightPull * wHigh;
        g += highlightPull * wHigh;
        b += highlightPull * wHigh;
      }
      if (eff.blacks !== 0 && lumNorm < 0.25) {
        const wBlack = (0.25 - lumNorm) / 0.25;
        r += blackLift * wBlack;
        g += blackLift * wBlack;
        b += blackLift * wBlack;
      }
      if (eff.whites !== 0 && lumNorm > 0.75) {
        const wWhite = (lumNorm - 0.75) / 0.25;
        r += whitePush * wWhite;
        g += whitePush * wWhite;
        b += whitePush * wWhite;
      }

      // Gamma
      if (eff.gamma !== 0) {
        r = 255 * Math.pow(Math.max(0, Math.min(1, r / 255)), gammaVal);
        g = 255 * Math.pow(Math.max(0, Math.min(1, g / 255)), gammaVal);
        b = 255 * Math.pow(Math.max(0, Math.min(1, b / 255)), gammaVal);
      }

      // Contrast + subtle enhance clarity curve
      const totalContrast = contrastFactor + enhanceBoost * 0.12;
      if (totalContrast !== 1) {
        r = totalContrast * (r - 128) + 128;
        g = totalContrast * (g - 128) + 128;
        b = totalContrast * (b - 128) + 128;
      }

      // Saturation & Vibrance
      if (eff.saturation !== 0 || eff.vibrance !== 0 || enhanceBoost > 0) {
        const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const curSat = maxC > 0 ? (maxC - minC) / 255 : 0;
        const vibAdjust = (vibMult + enhanceBoost * 0.1) * (1 - curSat);
        const totalSat = Math.max(0, satMult + vibAdjust);
        r = gray + (r - gray) * totalSat;
        g = gray + (g - gray) * totalSat;
        b = gray + (b - gray) * totalSat;
      }

      // Split toning from atmosphere preset
      if (splitTone && atmosphereFactor > 0) {
        const tLum = Math.max(0, Math.min(1, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255));
        const mixWeight = 0.18 * atmosphereFactor;
        if (tLum < splitTone.balance) {
          const w = (1 - tLum / Math.max(0.01, splitTone.balance)) * mixWeight;
          r = r * (1 - w) + splitTone.shadowRgb[0] * w;
          g = g * (1 - w) + splitTone.shadowRgb[1] * w;
          b = b * (1 - w) + splitTone.shadowRgb[2] * w;
        } else {
          const w = ((tLum - splitTone.balance) / Math.max(0.01, 1 - splitTone.balance)) * mixWeight;
          r = r * (1 - w) + splitTone.highlightRgb[0] * w;
          g = g * (1 - w) + splitTone.highlightRgb[1] * w;
          b = b * (1 - w) + splitTone.highlightRgb[2] * w;
        }
      }

      // Bloom (soft highlight lift)
      if (bloomStrength > 0 && lumNorm > 0.65) {
        const glow = ((lumNorm - 0.65) / 0.35) * bloomStrength * 65;
        r += glow;
        g += glow;
        b += glow;
      }

      // Vignette
      if (vignetteStrength > 0) {
        const dx = x - halfW;
        const distRatio = (dx * dx + dy * dy) / maxDistSq;
        const vig = 1 - Math.pow(distRatio, 1.35) * vignetteStrength;
        r *= vig;
        g *= vig;
        b *= vig;
      }

      // Film grain (deterministic hash per pixel for stable preview)
      if (grainStrength > 0) {
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const noise = (hash - Math.floor(hash) - 0.5) * 2 * grainStrength;
        r += noise;
        g += noise;
        b += noise;
      }

      rgba[p] = Math.max(0, Math.min(255, Math.round(r)));
      rgba[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
      rgba[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  // 2. Sharpening (including subtle detail boost from enhanceStrength)
  const totalSharpness = Math.min(100, eff.sharpness + eff.enhanceStrength * 0.25);
  if (totalSharpness > 0) {
    applySharpening(rgba, width, height, totalSharpness);
  }

  // 3. Localized mask blending
  if (orig && regionMask) {
    const numPix = width * height;
    for (let i = 0; i < numPix; i++) {
      const m = regionMask[i];
      if (m >= 0.999) continue;
      const p = i * 4;
      if (m <= 0.001) {
        rgba[p] = orig[p];
        rgba[p + 1] = orig[p + 1];
        rgba[p + 2] = orig[p + 2];
      } else {
        const inv = 1 - m;
        rgba[p] = Math.round(orig[p] * inv + rgba[p] * m);
        rgba[p + 1] = Math.round(orig[p + 1] * inv + rgba[p + 1] * m);
        rgba[p + 2] = Math.round(orig[p + 2] * inv + rgba[p + 2] * m);
      }
    }
  }
}
