"use client";

import {
  getUpscaleModelById,
  type AIModelDefinition,
  type UpscaleModelId,
} from "@/lib/studio/model-registry";
import {
  detectDeviceCapabilities,
  resolveProcessingConfig,
  type DeviceCapabilities,
  type ProcessingProfile,
} from "@/lib/studio/device-capabilities";

export type { UpscaleModelId, ProcessingProfile };

export interface UpscaleProgress {
  percent: number;
  stage: string;
  currentTile?: number;
  totalTiles?: number;
}

export interface UpscaleOptions {
  scale?: 2 | 4;
  modelId?: UpscaleModelId;
  profile?: ProcessingProfile;
  signal?: AbortSignal;
  allowFallback?: boolean;
  onProgress?: (progress: UpscaleProgress) => void;
}

export interface UpscaleResult {
  objectUrl: string;
  blob: Blob;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  processedInputWidth: number;
  processedInputHeight: number;
  wasInputResized: boolean;
  sizeBytes: number;
  method: string;
  backend: string;
  modelId: UpscaleModelId;
  modelDisplayName: string;
  isFallback: boolean;
  fallbackReason?: string;
  durationMs: number;
}

const MODEL_CACHE_NAME = "grainox-ai-models-v2";

let cachedOrt: any = null;
let cachedSession: any = null;
let cachedModelUrl = "";
let cachedBackend = "";

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException("Upscale dibatalkan oleh pengguna.", "AbortError");
  }
}

/**
 * Loads the single bundled ONNX Runtime Web version (matching package.json)
 * and points WASM assets to self-hosted /ort/ files for offline & version consistency.
 */
async function getOrt(): Promise<any> {
  if (cachedOrt) return cachedOrt;

  const ort = await import("onnxruntime-web");
  if (ort?.env?.wasm) {
    ort.env.wasm.wasmPaths = "/ort/";
    // Single-threaded WASM avoids COOP/COEP header restrictions across browsers
    ort.env.wasm.numThreads = 1;
  }
  cachedOrt = ort;
  return ort;
}

/**
 * Explicitly release the active ONNX InferenceSession to free GPU/WASM memory.
 */
export async function releaseUpscalerSession(): Promise<void> {
  if (cachedSession) {
    try {
      if (typeof cachedSession.release === "function") {
        await cachedSession.release();
      }
    } catch (err) {
      console.warn("Failed to release ONNX session:", err);
    } finally {
      cachedSession = null;
      cachedModelUrl = "";
      cachedBackend = "";
    }
  }
}

/**
 * Fetch model weights with persistent Cache API support and size validation.
 */
async function fetchModelWithCache(
  model: AIModelDefinition,
  signal?: AbortSignal,
  onProgress?: (progress: UpscaleProgress) => void
): Promise<ArrayBuffer> {
  throwIfAborted(signal);

  if (typeof window !== "undefined" && "caches" in window) {
    try {
      const cache = await window.caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(model.url);
      if (cached) {
        const buf = await cached.arrayBuffer();
        if (buf.byteLength > 100_000) {
          onProgress?.({
            percent: 12,
            stage: `Memuat ${model.shortName} dari cache perangkat...`,
          });
          return buf;
        }
        await cache.delete(model.url);
      }
    } catch {
      // Safe fallback when Cache API is unavailable (e.g. private browsing)
    }
  }

  onProgress?.({
    percent: 5,
    stage: `Mengunduh model ${model.shortName} (${(model.modelSizeBytes / (1024 * 1024)).toFixed(1)} MB)...`,
  });

  const res = await fetch(model.url, { signal });
  if (!res.ok) {
    throw new Error(`Gagal mengunduh model ${model.displayName}: HTTP ${res.status}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  if (arrayBuffer.byteLength < 100_000) {
    throw new Error(`File model ${model.displayName} tidak valid atau terpotong.`);
  }

  if (typeof window !== "undefined" && "caches" in window) {
    try {
      const cache = await window.caches.open(MODEL_CACHE_NAME);
      await cache.put(
        model.url,
        new Response(arrayBuffer.slice(0), {
          headers: { "Content-Type": "application/octet-stream" },
        })
      );
    } catch {
      // Ignore quota errors
    }
  }

  return arrayBuffer;
}

/**
 * Initialize or reuse an ONNX InferenceSession, releasing any superseded session.
 */
async function getInferenceSession(
  model: AIModelDefinition,
  caps: DeviceCapabilities,
  preferWebGPU: boolean,
  signal?: AbortSignal,
  onProgress?: (progress: UpscaleProgress) => void
): Promise<{ session: any; ort: any; backend: string }> {
  throwIfAborted(signal);
  const ort = await getOrt();

  if (cachedSession && cachedModelUrl === model.url) {
    return { session: cachedSession, ort, backend: cachedBackend || "WASM SIMD" };
  }

  // Release previous session before allocating a new model
  await releaseUpscalerSession();

  const modelBuffer = await fetchModelWithCache(model, signal, onProgress);
  throwIfAborted(signal);

  onProgress?.({ percent: 16, stage: `Menginisialisasi ${model.shortName}...` });

  let session: any = null;
  let backend = "WASM SIMD";

  if (preferWebGPU && caps.hasWebGPU) {
    try {
      onProgress?.({ percent: 18, stage: "Mengaktifkan akselerasi WebGPU..." });
      session = await ort.InferenceSession.create(modelBuffer.slice(0), {
        executionProviders: ["webgpu"],
        graphOptimizationLevel: "all",
      });
      backend = "WebGPU";
    } catch (gpuErr) {
      console.warn("WebGPU session creation failed, falling back to WASM SIMD:", gpuErr);
      session = null;
    }
  }

  if (!session) {
    if (!caps.hasWasm) {
      throw new Error("WebAssembly tidak didukung oleh browser ini.");
    }
    throwIfAborted(signal);
    onProgress?.({ percent: 20, stage: "Mengaktifkan WASM SIMD Neural Engine..." });
    session = await ort.InferenceSession.create(modelBuffer, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    backend = "WASM SIMD";
  }

  cachedSession = session;
  cachedModelUrl = model.url;
  cachedBackend = backend;

  return { session, ort, backend };
}

/**
 * Replicate tile borders to avoid boundary edge artifacts in neural upscaling.
 */
function replicateTileBorders(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  dstX: number,
  dstY: number,
  srcW: number,
  srcH: number
) {
  if (dstX === 0 && dstY === 0 && srcW === w && srcH === h) return;

  for (let y = dstY; y < dstY + srcH; y++) {
    const rowOffset = y * w;
    if (dstX > 0) {
      const srcIdx = (rowOffset + dstX) * 4;
      const r = data[srcIdx],
        g = data[srcIdx + 1],
        b = data[srcIdx + 2],
        a = data[srcIdx + 3];
      for (let x = 0; x < dstX; x++) {
        const idx = (rowOffset + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }
    const rightEdge = dstX + srcW;
    if (rightEdge < w) {
      const srcIdx = (rowOffset + rightEdge - 1) * 4;
      const r = data[srcIdx],
        g = data[srcIdx + 1],
        b = data[srcIdx + 2],
        a = data[srcIdx + 3];
      for (let x = rightEdge; x < w; x++) {
        const idx = (rowOffset + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }
  }

  if (dstY > 0) {
    const srcRowOffset = dstY * w * 4;
    for (let y = 0; y < dstY; y++) {
      data.set(data.subarray(srcRowOffset, srcRowOffset + w * 4), y * w * 4);
    }
  }

  const bottomEdge = dstY + srcH;
  if (bottomEdge < h) {
    const srcRowOffset = (bottomEdge - 1) * w * 4;
    for (let y = bottomEdge; y < h; y++) {
      data.set(data.subarray(srcRowOffset, srcRowOffset + w * 4), y * w * 4);
    }
  }
}

function rgbaToNchw(rgba: Uint8ClampedArray, w: number, h: number): Float32Array {
  const numPix = w * h;
  const out = new Float32Array(3 * numPix);
  for (let i = 0; i < numPix; i++) {
    out[i] = rgba[i * 4] / 255.0;
    out[numPix + i] = rgba[i * 4 + 1] / 255.0;
    out[2 * numPix + i] = rgba[i * 4 + 2] / 255.0;
  }
  return out;
}

function nchwToRgba(nchw: Float32Array, w: number, h: number): Uint8ClampedArray {
  const numPix = w * h;
  const out = new Uint8ClampedArray(numPix * 4);
  const chG = numPix;
  const chB = 2 * numPix;

  for (let i = 0; i < numPix; i++) {
    const r = nchw[i];
    const g = nchw[chG + i];
    const b = nchw[chB + i];

    out[i * 4] = Number.isNaN(r) ? 128 : Math.max(0, Math.min(255, Math.round(r * 255)));
    out[i * 4 + 1] = Number.isNaN(g) ? 128 : Math.max(0, Math.min(255, Math.round(g * 255)));
    out[i * 4 + 2] = Number.isNaN(b) ? 128 : Math.max(0, Math.min(255, Math.round(b * 255)));
    out[i * 4 + 3] = 255;
  }
  return out;
}

async function runClientOnnxUpscale(
  img: HTMLImageElement,
  scale: 2 | 4,
  model: AIModelDefinition,
  profile: ProcessingProfile,
  signal?: AbortSignal,
  onProgress?: (progress: UpscaleProgress) => void
): Promise<{
  canvas: HTMLCanvasElement;
  backend: string;
  inputW: number;
  inputH: number;
  origW: number;
  origH: number;
  wasInputResized: boolean;
}> {
  const caps = await detectDeviceCapabilities();
  const config = resolveProcessingConfig(caps, profile, model.modelSizeBytes);

  const { session, ort, backend } = await getInferenceSession(
    model,
    caps,
    config.preferWebGPU,
    signal,
    onProgress
  );

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  let inputW = origW;
  let inputH = origH;
  let wasInputResized = false;

  if (origW > config.maxInputDim || origH > config.maxInputDim) {
    const downscale = Math.min(config.maxInputDim / origW, config.maxInputDim / origH);
    inputW = Math.max(64, Math.round(origW * downscale));
    inputH = Math.max(64, Math.round(origH * downscale));
    wasInputResized = true;
  }

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = inputW;
  srcCanvas.height = inputH;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true })!;
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = "high";
  srcCtx.drawImage(img, 0, 0, inputW, inputH);

  const outW = inputW * model.outputScale;
  const outH = inputH * model.outputScale;
  const destCanvas = document.createElement("canvas");
  destCanvas.width = outW;
  destCanvas.height = outH;
  const destCtx = destCanvas.getContext("2d")!;

  const { tileSize, pad } = config;
  const cols = Math.ceil(inputW / tileSize);
  const rows = Math.ceil(inputH / tileSize);
  const totalTiles = cols * rows;
  let processedTiles = 0;

  onProgress?.({
    percent: 22,
    stage: `Memulai ${model.shortName} (${backend}) — 0/${totalTiles} tile...`,
    currentTile: 0,
    totalTiles,
  });

  const tileCanvas = document.createElement("canvas");
  const tempPaddedCanvas = document.createElement("canvas");

  try {
    for (let tileY = 0; tileY < inputH; tileY += tileSize) {
      for (let tileX = 0; tileX < inputW; tileX += tileSize) {
        throwIfAborted(signal);

        const curW = Math.min(tileSize, inputW - tileX);
        const curH = Math.min(tileSize, inputH - tileY);

        const x0 = tileX - pad;
        const y0 = tileY - pad;
        const x1 = tileX + curW + pad;
        const y1 = tileY + curH + pad;

        const paddedW = x1 - x0;
        const paddedH = y1 - y0;

        tileCanvas.width = paddedW;
        tileCanvas.height = paddedH;
        const tileCtx = tileCanvas.getContext("2d", { willReadFrequently: true })!;

        const validSrcX = Math.max(0, x0);
        const validSrcY = Math.max(0, y0);
        const validSrcW = Math.min(inputW, x1) - validSrcX;
        const validSrcH = Math.min(inputH, y1) - validSrcY;

        const dstX = validSrcX - x0;
        const dstY = validSrcY - y0;

        tileCtx.drawImage(
          srcCanvas,
          validSrcX,
          validSrcY,
          validSrcW,
          validSrcH,
          dstX,
          dstY,
          validSrcW,
          validSrcH
        );

        const tileImgData = tileCtx.getImageData(0, 0, paddedW, paddedH);
        replicateTileBorders(tileImgData.data, paddedW, paddedH, dstX, dstY, validSrcW, validSrcH);

        const floatData = rgbaToNchw(tileImgData.data, paddedW, paddedH);
        let inputTensor: any = null;
        let outputTensor: any = null;

        try {
          inputTensor = new ort.Tensor("float32", floatData, [1, 3, paddedH, paddedW]);
          const inputName = session.inputNames?.[0] || "input";
          const outputName = session.outputNames?.[0] || "output";
          const results = await session.run({ [inputName]: inputTensor });
          outputTensor =
            results[outputName] || results.output || results[Object.keys(results)[0]];

          let outputData: Float32Array;
          if (typeof outputTensor.getData === "function") {
            outputData = (await outputTensor.getData()) as Float32Array;
          } else if (outputTensor.data) {
            outputData = outputTensor.data as Float32Array;
          } else {
            throw new Error("Buffer tensor output tidak tersedia.");
          }

          const tensorDims = outputTensor.dims || [
            1,
            3,
            paddedH * model.outputScale,
            paddedW * model.outputScale,
          ];
          const actualOutH = tensorDims[2] || paddedH * model.outputScale;
          const actualOutW = tensorDims[3] || paddedW * model.outputScale;
          const outRgba = nchwToRgba(outputData, actualOutW, actualOutH);

          tempPaddedCanvas.width = actualOutW;
          tempPaddedCanvas.height = actualOutH;
          const tempPaddedCtx = tempPaddedCanvas.getContext("2d")!;
          const tempPaddedImgData = tempPaddedCtx.createImageData(actualOutW, actualOutH);
          tempPaddedImgData.data.set(outRgba);
          tempPaddedCtx.putImageData(tempPaddedImgData, 0, 0);

          const cropStartX = (tileX - x0) * model.outputScale;
          const cropStartY = (tileY - y0) * model.outputScale;
          const cropW = curW * model.outputScale;
          const cropH = curH * model.outputScale;

          destCtx.drawImage(
            tempPaddedCanvas,
            cropStartX,
            cropStartY,
            cropW,
            cropH,
            tileX * model.outputScale,
            tileY * model.outputScale,
            cropW,
            cropH
          );
        } finally {
          inputTensor?.dispose?.();
          outputTensor?.dispose?.();
        }

        processedTiles++;
        const percent = Math.min(94, Math.round(22 + (processedTiles / totalTiles) * 72));
        onProgress?.({
          percent,
          stage: `${model.shortName} (${backend}): Tile ${processedTiles}/${totalTiles}`,
          currentTile: processedTiles,
          totalTiles,
        });

        await new Promise((r) => setTimeout(r, 8));
      }
    }
  } finally {
    // Release scratch canvas allocations
    srcCanvas.width = 0;
    srcCanvas.height = 0;
    tileCanvas.width = 0;
    tileCanvas.height = 0;
    tempPaddedCanvas.width = 0;
    tempPaddedCanvas.height = 0;
  }

  let finalCanvas = destCanvas;
  if (scale === 2) {
    throwIfAborted(signal);
    onProgress?.({ percent: 96, stage: "Menghasilkan output supersampled 2x HD..." });
    const scale2Canvas = document.createElement("canvas");
    scale2Canvas.width = inputW * 2;
    scale2Canvas.height = inputH * 2;
    const scale2Ctx = scale2Canvas.getContext("2d")!;
    scale2Ctx.imageSmoothingEnabled = true;
    scale2Ctx.imageSmoothingQuality = "high";
    scale2Ctx.drawImage(destCanvas, 0, 0, inputW * 2, inputH * 2);
    destCanvas.width = 0;
    destCanvas.height = 0;
    finalCanvas = scale2Canvas;
  }

  return {
    canvas: finalCanvas,
    backend,
    inputW,
    inputH,
    origW,
    origH,
    wasInputResized,
  };
}

/**
 * Non-AI fallback when ONNX/WASM/WebGPU fails.
 * Explicitly labeled as non-neural Canvas Bicubic + Unsharp Mask.
 */
function runNonAiCanvasFallback(
  img: HTMLImageElement,
  scale: 2 | 4,
  maxDim: number
): { canvas: HTMLCanvasElement; inputW: number; inputH: number; wasInputResized: boolean } {
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  let inputW = origW;
  let inputH = origH;
  let wasInputResized = false;

  if (origW > maxDim || origH > maxDim) {
    const ratio = Math.min(maxDim / origW, maxDim / origH);
    inputW = Math.round(origW * ratio);
    inputH = Math.round(origH * ratio);
    wasInputResized = true;
  }

  const targetW = inputW * scale;
  const targetH = inputH * scale;

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const data = imgData.data;
  const copy = new Uint8ClampedArray(data);
  const kernelWeight = 0.35;

  for (let y = 1; y < targetH - 1; y++) {
    for (let x = 1; x < targetW - 1; x++) {
      const idx = (y * targetW + x) * 4;
      const up = ((y - 1) * targetW + x) * 4;
      const down = ((y + 1) * targetW + x) * 4;
      const left = (y * targetW + (x - 1)) * 4;
      const right = (y * targetW + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const centerVal = copy[idx + c];
        const neighborAvg =
          (copy[up + c] + copy[down + c] + copy[left + c] + copy[right + c]) * 0.25;
        const diff = centerVal - neighborAvg;
        data[idx + c] = Math.min(255, Math.max(0, centerVal + diff * kernelWeight));
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return { canvas, inputW, inputH, wasInputResized };
}

/**
 * Main AI Image Upscaler entrypoint.
 */
export async function runAiUpscale(
  imageSrc: string,
  options: UpscaleOptions = {}
): Promise<UpscaleResult> {
  const {
    scale = 4,
    modelId = "realesr-general-x4v3",
    profile = "auto",
    signal,
    allowFallback = true,
    onProgress,
  } = options;

  const startTime = typeof performance !== "undefined" ? performance.now() : Date.now();
  const model = getUpscaleModelById(modelId);

  throwIfAborted(signal);
  onProgress?.({ percent: 2, stage: "Memuat gambar & memeriksa kemampuan perangkat..." });

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = imageSrc;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Gagal membaca file gambar."));
  });

  throwIfAborted(signal);

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  let processedCanvas: HTMLCanvasElement;
  let engineMethod: string;
  let backend: string;
  let inputW = origW;
  let inputH = origH;
  let wasInputResized = false;
  let isFallback = false;
  let fallbackReason: string | undefined;

  try {
    const res = await runClientOnnxUpscale(img, scale, model, profile, signal, onProgress);
    processedCanvas = res.canvas;
    backend = res.backend;
    inputW = res.inputW;
    inputH = res.inputH;
    wasInputResized = res.wasInputResized;
    engineMethod = `${model.displayName} (${backend})`;
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw err;
    }
    if (!allowFallback) {
      throw err;
    }

    const reason = err?.message || "Inference neural gagal dijalankan di perangkat ini.";
    console.warn("Neural ONNX inference failed, using non-AI canvas fallback:", err);
    onProgress?.({
      percent: 70,
      stage: "Neural engine gagal — menjalankan fallback Non-AI (Bicubic + Sharpen)...",
    });

    const fallback = runNonAiCanvasFallback(img, scale, 1024);
    processedCanvas = fallback.canvas;
    inputW = fallback.inputW;
    inputH = fallback.inputH;
    wasInputResized = fallback.wasInputResized;
    backend = "Canvas 2D (Non-AI)";
    engineMethod = "Non-AI Fallback (Canvas Bicubic + Unsharp Mask)";
    isFallback = true;
    fallbackReason = reason;
  }

  throwIfAborted(signal);
  onProgress?.({ percent: 98, stage: "Meng-encode hasil akhir PNG..." });

  const finalBlob = await new Promise<Blob>((resolve, reject) => {
    processedCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal meng-encode output PNG."))),
      "image/png",
      1.0
    );
  });

  const outW = processedCanvas.width;
  const outH = processedCanvas.height;
  processedCanvas.width = 0;
  processedCanvas.height = 0;

  const objectUrl = URL.createObjectURL(finalBlob);
  const durationMs = Math.round(
    (typeof performance !== "undefined" ? performance.now() : Date.now()) - startTime
  );

  onProgress?.({ percent: 100, stage: "Selesai!" });

  return {
    objectUrl,
    blob: finalBlob,
    width: outW,
    height: outH,
    originalWidth: origW,
    originalHeight: origH,
    processedInputWidth: inputW,
    processedInputHeight: inputH,
    wasInputResized,
    sizeBytes: finalBlob.size,
    method: engineMethod,
    backend,
    modelId: model.id,
    modelDisplayName: model.displayName,
    isFallback,
    fallbackReason,
    durationMs,
  };
}
