"use client";

import type { RegionTarget } from "@/lib/studio/image-document";

export interface RegionMaskResult {
  target: RegionTarget;
  width: number;
  height: number;
  /** Feather alpha mask in [0, 1] per pixel (length = width * height) */
  mask: Float32Array;
  coveragePercent: number;
  method: string;
}

/**
 * Fast separable box blur (3 passes approximate Gaussian) for smooth mask edges.
 */
function featherMask(mask: Float32Array, w: number, h: number, radius: number): Float32Array {
  if (radius <= 0) return mask;
  const src = new Float32Array(mask);
  const tmp = new Float32Array(w * h);
  const r = Math.max(1, Math.min(24, Math.round(radius)));

  for (let pass = 0; pass < 2; pass++) {
    // Horizontal
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      let count = 0;
      for (let x = 0; x <= r && x < w; x++) {
        sum += src[row + x];
        count++;
      }
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum / count;
        const addX = x + r + 1;
        const remX = x - r;
        if (addX < w) {
          sum += src[row + addX];
          count++;
        }
        if (remX >= 0) {
          sum -= src[row + remX];
          count--;
        }
      }
    }
    // Vertical
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let count = 0;
      for (let y = 0; y <= r && y < h; y++) {
        sum += tmp[y * w + x];
        count++;
      }
      for (let y = 0; y < h; y++) {
        src[y * w + x] = sum / count;
        const addY = y + r + 1;
        const remY = y - r;
        if (addY < h) {
          sum += tmp[addY * w + x];
          count++;
        }
        if (remY >= 0) {
          sum -= tmp[remY * w + x];
          count--;
        }
      }
    }
  }

  return src;
}

/**
 * Lightweight local heuristic segmentation for Sky, Moon/Highlights, Skin/Face, Subject, and Background.
 * Runs 100% locally in milliseconds with feathered mask edges to prevent harsh seams.
 */
export function computeRegionMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  target: RegionTarget
): RegionMaskResult {
  const numPix = width * height;
  const raw = new Float32Array(numPix);

  if (target === "full") {
    raw.fill(1.0);
    return {
      target,
      width,
      height,
      mask: raw,
      coveragePercent: 100,
      method: "Full Frame",
    };
  }

  for (let y = 0; y < height; y++) {
    const ny = y / height; // 0 top .. 1 bottom
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const idx = y * width + x;
      const p = idx * 4;
      const r = rgba[p] / 255;
      const g = rgba[p + 1] / 255;
      const b = rgba[p + 2] / 255;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      if (target === "sky") {
        // Upper region bias + low-texture blue/cyan/twilight/bright-overcast hues
        const verticalWeight = Math.max(0, Math.min(1, (0.72 - ny) / 0.45));
        const isSkyHue = b >= r * 0.85 || lum > 0.55 || (lum < 0.25 && b >= g * 0.9);
        raw[idx] = isSkyHue ? verticalWeight : verticalWeight * 0.2;
      } else if (target === "moon") {
        // Compact bright celestial region in upper 75% of frame
        const upperWeight = ny < 0.78 ? 1.0 : 0.15;
        const brightScore = lum > 0.62 ? Math.min(1, (lum - 0.62) / 0.25) : 0;
        const lowSatScore = sat < 0.35 ? 1.0 : 0.4;
        raw[idx] = brightScore * upperWeight * lowSatScore;
      } else if (target === "face") {
        // Skin-tone chromaticity (YCbCr-like bounds) + center/upper-center portrait prior
        const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
        const cb = 0.5 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 0.5 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkin =
          yVal > 0.12 &&
          cb >= 0.30 &&
          cb <= 0.52 &&
          cr >= 0.52 &&
          cr <= 0.72 &&
          r > g * 0.95 &&
          r > b;
        const dx = (nx - 0.5) * 1.4;
        const dy = (ny - 0.42) * 1.4;
        const centerPrior = Math.max(0.25, 1.0 - Math.sqrt(dx * dx + dy * dy) * 0.6);
        raw[idx] = isSkin ? centerPrior : 0;
      } else if (target === "subject" || target === "background") {
        // Center-weighted subject salience vs background
        const dx = (nx - 0.5) * 1.8;
        const dy = (ny - 0.5) * 1.6;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const subjectWeight = Math.max(0, Math.min(1, 1.15 - dist * 0.75));
        raw[idx] = target === "subject" ? subjectWeight : 1.0 - subjectWeight;
      }
    }
  }

  const featherRadius = Math.max(3, Math.round(Math.min(width, height) * 0.025));
  const feathered = featherMask(raw, width, height, featherRadius);

  let activeSum = 0;
  for (let i = 0; i < numPix; i++) {
    activeSum += feathered[i];
  }

  return {
    target,
    width,
    height,
    mask: feathered,
    coveragePercent: Math.round((activeSum / numPix) * 100),
    method: `Local Heuristic Mask (${target}, feathered ${featherRadius}px)`,
  };
}
