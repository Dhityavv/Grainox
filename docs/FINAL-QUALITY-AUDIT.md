# Grainox — Final Quality Audit Report (Checkpoints 0–10)

> **Date:** 2026-11-28  
> **Branch:** `feature/ai-photo-studio` (`main` untouched)  
> **Build Status:** `npx tsc --noEmit` PASS (`TSC_OK`), `npm run build` PASS (13/13 routes)

---

## 1. Final Architecture

Grainox now shares a modular, local-first client-side image processing architecture under `lib/studio/` powering both the stabilized **AI Image Upscaler** (`/tools/upscale`) and the new **AI Photo Studio** (`/tools/photo-studio`):

- `lib/studio/model-registry.ts` — Single source of truth for ONNX model definitions (`realesr-general-x4v3`, `realesr-anime-6b`, `realesr-animevideov3`), input/output shapes, memory requirements, licenses (`BSD-3-Clause`), and runtime compatibility.
- `lib/studio/device-capabilities.ts` — Hardware capability detection (WebGPU adapter & `maxBufferSize`, WebAssembly, `navigator.deviceMemory`, `hardwareConcurrency`, coarse pointer, warm-up micro-benchmark) and adaptive `ProcessingProfile` resolution (`auto`, `quality`, `balanced`, `fast`).
- `lib/studio/image-document.ts` — Non-destructive `ImageDocument` model retaining original `File`/`ObjectURL`, natural dimensions, edit history stack (up to 30 snapshots), undo/redo, and explicit `disposeImageDocument` URL revocation.
- `lib/studio/image-export.ts` — Unified PNG, JPEG, and WebP export with `isWebpExportSupported()` check, quality control, and `Blob`/`ObjectURL` download.
- `lib/studio/scheduler.ts` — `ProcessingScheduler` with `AbortController` cancellation and `estimatePipelineMemoryMb`.
- `lib/studio/segmentation.ts` — Fast local heuristic region masking (`full`, `sky`, `moon`, `face`, `subject`, `background`) with separable 2-pass feathered edges.
- `lib/studio/color-engine.ts` — Non-generative pixel engine (edge-preserving bilateral denoise, unsharp-mask sharpening, exposure, gamma, contrast, temperature, tint, highlights, shadows, blacks, whites, saturation, vibrance, split-toning, bloom, vignette, deterministic film grain) + 10 Atmosphere Presets.
- `lib/studio/templates.ts` — 34 editing templates across 5 categories (`portrait`, `landscape`, `product`, `architecture`, `general`).
- `lib/studio/prompt-interpreter.ts` — Deterministic EN/ID natural-language prompt parser mapping instructions to structured operations and explicitly flagging unsupported generative requests.
- `lib/studio/pipeline.ts` — Composable pipeline (`runImagePipeline`) integrating optional neural upscaling (`runAiUpscale`), local segmentation, and color/atmosphere grading.
- `lib/ai-upscaler.ts` — Stabilized ONNX Runtime Web (`1.31.1`) upscaler with self-hosted `/ort/` WASM assets, session release on switch/unmount, per-tile tensor disposal, `AbortSignal` cancellation, and honest non-AI fallback labeling.

---

## 2. Modified & Created Files

### Created
- `docs/AI-PHOTO-STUDIO-AUDIT.md`
- `docs/FINAL-QUALITY-AUDIT.md`
- `lib/studio/model-registry.ts`
- `lib/studio/device-capabilities.ts`
- `lib/studio/image-document.ts`
- `lib/studio/image-export.ts`
- `lib/studio/scheduler.ts`
- `lib/studio/segmentation.ts`
- `lib/studio/color-engine.ts`
- `lib/studio/templates.ts`
- `lib/studio/prompt-interpreter.ts`
- `lib/studio/pipeline.ts`
- `components/studio/StudioCanvas.tsx`
- `components/studio/StudioControls.tsx`
- `app/tools/photo-studio/page.tsx`
- `public/ort/*` (`ort-wasm-simd-threaded*.mjs` and `.wasm` for `onnxruntime-web@1.31.1`)

### Modified
- `lib/ai-upscaler.ts`
- `app/tools/upscale/page.tsx`
- `lib/i18n.tsx`
- `lib/tools-data.ts`
- `components/Navbar.tsx`
- `app/page.tsx`
- `public/sw.js`

---

## 3. Implemented Features & Bug Fixes

1. **Eliminated Silent Model Substitution & Mislabeled Models:** Removed unbacked `remacri-4x` alias and mobile-forced `realesr-animevideov3.onnx` override; all 3 UI models map 1:1 to their real `.onnx` weights.
2. **Unified ONNX Runtime Version:** Replaced mismatched `1.20.1` jsDelivr CDN script injection with bundled `onnxruntime-web@1.31.1` + self-hosted `/ort/` WASM files.
3. **Fixed Memory & Resource Leaks:** Added `releaseUpscalerSession()` on model switch/unmount, per-tile `inputTensor.dispose()` / `outputTensor.dispose()`, scratch canvas zeroing, and `URL.createObjectURL` / `URL.revokeObjectURL` lifecycle management.
4. **Adaptive Device Profiles & Honest Fallbacks:** Replaced hardcoded 384px/680px clamping with capability-based profiles + user-selectable `auto`/`quality`/`balanced`/`fast` modes, Cancel button, error banners, and explicit `"Non-AI Fallback (Canvas Bicubic + Unsharp Mask)"` disclosure.
5. **AI Photo Studio (`/tools/photo-studio`):** Drag-and-drop upload, zoom/fit/compare canvas, undo/redo/reset (`Ctrl+Z`/`Ctrl+Y`), 34 templates, 10 atmosphere presets, 6 localized region masks, 18 adjustment sliders with progressive disclosure, EN/ID prompt interpreter, telemetry bar, and full-res PNG/JPEG/WEBP export.

---

## 4. Verification & Build Results

- **TypeScript (`npx tsc --noEmit`):** PASS (`TSC_OK`, exit code `0`).
- **Production Build (`npm run build`):** PASS (Next.js 16.4.6 Turbopack compiled and generated all 13 static/dynamic routes cleanly, exit code `0`).
  - Static routes verified: `/`, `/_not-found`, `/icon.png`, `/tools/converter`, `/tools/downloader`, `/tools/pdf`, `/tools/photo-studio`, `/tools/upscale`.
  - Dynamic API routes verified: `/api/download`, `/api/download/stream`, `/api/stats`, `/api/upscale`.

---

## 5. Remaining Limitations & Known Risks

1. **Live Browser / Physical Device Benchmarks:** TypeScript and production build checks passed; interactive browser testing on physical mobile/desktop GPUs (WebGPU vs WASM SIMD timing, memory under 4K+ exports) should be run on the Vercel preview or local `next start` server before merging to `main`.
2. **Generative Inpainting / Object Removal:** Intentionally not bundled in the default client pipeline due to multi-hundred-MB diffusion model sizes and mobile VRAM constraints; the prompt interpreter explicitly warns users when generative object addition/removal is requested.
3. **Heuristic Region Segmentation:** Localized masks (`sky`, `moon`, `face`, `subject`, `background`) use fast local color/spatial heuristics with feathered edges rather than a dedicated neural segmentation model.
4. **Unused Legacy Packages:** `@tensorflow/tfjs`, `upscaler`, `@upscalerjs/esrgan-slim` remain in `package.json` (unimported by application code) and can be pruned in a dedicated dependency cleanup if desired.

---

## 6. Deployment Instructions

1. Test the `feature/ai-photo-studio` branch locally (`npm run start`) or via Vercel Preview Deployment.
2. Verify `/tools/photo-studio` and `/tools/upscale` in desktop and mobile browsers.
3. Only after user approval, merge `feature/ai-photo-studio` into `main` for production release.
