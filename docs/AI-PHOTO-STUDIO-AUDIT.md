# Grainox — AI Photo Studio Technical Audit & Architecture Plan

> **Audit Date:** 2026-11-28  
> **Branch:** `feature/ai-photo-studio` (branched from `main` at `b20b9f2`)  
> **Status:** Checkpoint 0 — Repository Reconnaissance

---

## 1. Existing Architecture

Grainox is a Next.js 16 (App Router) + React 18 + TypeScript + Tailwind CSS web application deployed as a PWA with client-side-first processing and supporting Next.js API routes.

### Tech Stack & Configuration
- **Framework:** `next@^16.4.6`, `react@^18.3.1`, `react-dom@^18.3.1`
- **Language:** TypeScript (`typescript@^5.6.3`), `tsconfig.json` has `"strict": false` and `@/*` path alias to `./*`.
- **Styling & Animation:** Tailwind CSS 3 (`tailwindcss@^3.4.15`), custom `grain.*` dark palette (`#080A0E` bg, `#11151D` card, `#F59E0B` amber accent), `framer-motion@^11.11.17`, `gsap@^3.15.1`, `lucide-react@^0.460.0`.
- **Next.js Config (`next.config.mjs`):** Configures `serverExternalPackages` for `@coflyn/scrapr`, `social-dl`, `btch-downloader`, `instagram-url-direct`.
- **PWA (`public/sw.js`, `public/manifest.json`, `components/pwa/PwaManager.tsx`):** Cache-first service worker (`grainox-cache-v1`) precaching `/`, `/tools/upscale`, `/tools/downloader`, `/tools/converter`, `/tools/pdf`, `/manifest.json`, `/grainox-icon.png`, `/favicon.ico`.

### Directory Structure
- `app/`
  - `layout.tsx`, `client-layout.tsx`, `globals.css`, `page.tsx` (Bento-grid landing page)
  - `tools/upscale/page.tsx` (AI Image Upscaler)
  - `tools/downloader/page.tsx` (Universal Media Downloader)
  - `tools/converter/page.tsx` (Universal File & Data Converter)
  - `tools/pdf/page.tsx` (PDF Tools Suite)
  - `api/upscale/route.ts`, `api/download/route.ts`, `api/download/stream/route.ts`, `api/stats/route.ts`
- `components/`
  - `Navbar.tsx`, `Footer.tsx`, `InfoModal.tsx`, `CommandPalette.tsx`, `BeforeAfterSlider.tsx`
  - `ui/` (`BorderBeam`, `Button`, `CleanLink`, `DropZone`, `GrainoxLogo`, `MagneticButton`, `NumberTicker`, `RetroGrid`, `ShimmerButton`, `SpotlightCard`)
  - `analytics/` (`GlobalAnalyticsDashboard`, `ToolAnalyticsBar`)
  - `pwa/` (`PwaManager`)
- `lib/`
  - `ai-upscaler.ts`, `image-compressor.ts`, `media-converter.ts`, `data-converter.ts`, `pdf-tools.ts`, `downloader-engine.ts`, `stats-service.ts`, `server-stats.ts`, `tools-data.ts`, `i18n.tsx`, `utils.ts`
- `public/models/`
  - `realesr-general-x4v3.onnx` (4,866,417 bytes / ~4.64 MB)
  - `realesr-anime-6b.onnx` (17,906,556 bytes / ~17.08 MB)
  - `realesr-animevideov3.onnx` (2,495,473 bytes / ~2.38 MB)

---

## 2. Current Feature Inventory

| Module | Route | Processing Mode | Core Capabilities |
| :--- | :--- | :--- | :--- |
| **AI Image Upscaler** | `/tools/upscale` | Client-side ONNX Runtime Web (WebGPU / WASM SIMD) + Canvas fallback | 2x/4x upscaling, 3 UI model options (`ultrasharp-4x`, `digital-art-4x`, `remacri-4x`), drag-and-drop upload, before/after comparison slider, PNG download |
| **Universal Media Downloader** | `/tools/downloader` | Server-side API (`/api/download`, `/api/download/stream`) | TikTok, Instagram Reels, YouTube video/audio extraction |
| **Universal File & Data Converter** | `/tools/converter` | Client-side (`Canvas`, `JSZip`, `AudioContext`) | Image compression/conversion (JPG/PNG/WEBP), video-to-WAV audio extraction, JSON/CSV conversion, ZIP archiving |
| **PDF Tools Suite** | `/tools/pdf` | Client-side (`pdf-lib`, `pdf-lib-encrypt`) | Compress PDF, Image to PDF, PDF to Image, Protect PDF, Unlock PDF, Text to PDF |
| **Platform Telemetry & i18n** | Global | Client + `/api/stats` + Vercel Blob | EN/ID bilingual support (`lib/i18n.tsx`), usage counters (`lib/stats-service.ts`) |

---

## 3. Model Inventory

### Assets Present in `public/models/`

| File | Size | Actual Architecture | Current UI Mapping (`lib/ai-upscaler.ts`) | Status / Issue |
| :--- | :--- | :--- | :--- | :--- |
| `realesr-general-x4v3.onnx` | 4.64 MB | Real-ESRGAN General x4 v3 (SRVGGNetCompact) | Desktop `ultrasharp-4x` AND Desktop `remacri-4x` | **Mislabeled:** `remacri-4x` silently runs `realesr-general-x4v3.onnx` while reporting `"Real-ESRGAN ReMacri"`. |
| `realesr-anime-6b.onnx` | 17.08 MB | Real-ESRGAN Anime 6B (RRDBNet 6 blocks) | Desktop `digital-art-4x` | Valid mapping for anime/illustration on desktop. |
| `realesr-animevideov3.onnx` | 2.38 MB | Real-ESRGAN AnimeVideo v3 (compact) | **All** mobile selections (`ultrasharp-4x`, `digital-art-4x`, `remacri-4x`) | **Silent Substitution:** Mobile users selecting photographic models (`ultrasharp-4x` / `remacri-4x`) are silently given an anime/video model. |

### Unused AI Packages in `package.json`
- `@tensorflow/tfjs` (`^4.11.0`) — **0 imports** across `app/`, `components/`, `lib/`.
- `@upscalerjs/esrgan-slim` (`^1.0.0`) — **0 imports**.
- `upscaler` (`^1.0.0`) — **0 imports**.

### Unused Server Upscale Endpoint (`app/api/upscale/route.ts`)
- **0 client callers** in the codebase.
- Hardcodes Windows path `C:\Program Files\Upscayl\resources\bin\upscayl-bin.exe` and falls back to `https://api-inference.huggingface.co/models/caidas/swin2SR-realworld-sr-x4-64-bsrgan-psnr` (external upload of user image).

---

## 4. Identified Bugs

1. **Silent Model Misrepresentation (`lib/ai-upscaler.ts:293-297`, `471-477`):**
   - Selecting `remacri-4x` on desktop runs `realesr-general-x4v3.onnx` yet returns `engine: "Real-ESRGAN ReMacri (...)"`.
   - Selecting any model on mobile forces `realesr-animevideov3.onnx`, even for photographic inputs.
2. **ONNX Runtime Version Mismatch (`package.json` vs `lib/ai-upscaler.ts:46, 52, 64`):**
   - `package.json` specifies `onnxruntime-web@^1.31.1`, while `getOrt()` injects `onnxruntime-web@1.20.1` from jsDelivr CDN.
   - If CDN fails, the catch block imports `onnxruntime-web` (1.31.1) from npm, but still points `wasmPaths` to `1.20.1` on jsDelivr — causing potential WASM/JS ABI mismatch.
3. **ONNX Session & Tensor Memory Leaks (`lib/ai-upscaler.ts:135-174`, `396-413`):**
   - Switching models overwrites `cachedSession` without calling `cachedSession.release()`.
   - `inputTensor` and `outputTensor` created inside the tile loop are never `.dispose()`d.
   - Errors during tile inference leave tensors and temporary canvases allocated.
4. **Silent Failure in UI (`app/tools/upscale/page.tsx:152-157`):**
   - `handleStartUpscale` catches errors with `console.error("Upscale failed:", err)` and resets `isProcessing` / `progress` without displaying any error banner or retry action to the user.
5. **Non-Descriptive Fallback Labeling (`lib/ai-upscaler.ts:578-583`):**
   - When ONNX fails, `runFallbackShaderUpscale` (a 2D canvas resize + 4-neighbor unsharp mask) reports `"Grainox CAS Super-Resolution"` or `"Grainox Anime Line Refiner"`, which can mislead users into thinking neural super-resolution ran.
6. **Object URL / DataURL Duplication (`app/tools/upscale/page.tsx:93-108`, `lib/ai-upscaler.ts:588-591`):**
   - Both `dataUrl` (`canvas.toDataURL("image/png")`) and `blob` (`canvas.toBlob(...)`) are generated at the end of every upscale, doubling memory for large PNGs.
7. **Service Worker Cache Staleness (`public/sw.js`):**
   - Uses cache-first for all GET requests without versioned invalidation for updated app chunks or `.onnx` models; `grainox-ai-models-v1` in `fetchModelWithCache` also lacks cache versioning/integrity validation.

---

## 5. Performance Issues

1. **Destructive Input Downscaling (`lib/ai-upscaler.ts:309-317`):**
   - Mobile inputs are clamped to `maxInputDim = 384` (and desktop to `680`) solely based on `navigator.userAgent` and `window.innerWidth < 768`, discarding detail on capable devices (e.g., modern phones or high-RAM tablets) and ignoring `navigator.deviceMemory`, `hardwareConcurrency`, or WebGPU capabilities.
2. **Main-Thread Blocking:**
   - `rgbaToNchw`, `nchwToRgba`, `canvas.toDataURL`, and single-threaded WASM inference (`numThreads = 1`) run on the main UI thread.
3. **No Cancellation Support:**
   - Users cannot abort an in-progress tiled inference job; switching pages or resetting while processing does not cancel the loop.
4. **No Tile Overlap / Feathering:**
   - Tiles use `pad = 8` (mobile) / `10` (desktop) with border replication and hard center cropping (`destCtx.drawImage`), which is much better than zero padding, but lacks alpha-blended overlap if subtle boundary shifts occur across models.
5. **Image Upload & Preview Memory:**
   - `app/tools/upscale/page.tsx` reads uploaded files via `FileReader.readAsDataURL()` instead of `URL.createObjectURL()`, keeping large base64 strings in React state.
6. **Global Stats Polling (`lib/stats-service.ts:61-63`):**
   - Polls `/api/stats` every 8 seconds unconditionally in the background.

---

## 6. Security and Privacy Considerations

1. **Local-First Privacy:**
   - Client-side upscaling (`lib/ai-upscaler.ts`) keeps user images in the browser.
   - However, `app/api/upscale/route.ts` contains a fallback that sends raw image bytes to HuggingFace's public Inference API (`api-inference.huggingface.co`) without user consent if Upscayl local binary is absent. This route is currently unused and should not be wired up without explicit user opt-in.
2. **No Remote Prompt Execution:**
   - Future prompt-based editing must parse natural language into structured, allow-listed pipeline operations—never `eval` or arbitrary code execution.
3. **File Validation:**
   - `app/tools/upscale/page.tsx` only checks `file.type.startsWith("image/")` without file size/dimension guards or magic-byte/decode validation.
4. **TypeScript Strictness:**
   - `tsconfig.json` has `"strict": false`, allowing implicit `any` and unchecked nulls across the codebase.

---

## 7. Proposed Architecture

To support both the existing AI Upscaler and the new **AI Photo Studio** (`/tools/photo-studio`) without duplicating image loading, model management, or export logic, we will introduce a modular client-side processing core under `lib/studio/` (reused by `/tools/upscale` and `/tools/photo-studio`):

1. **`ModelRegistry` (`lib/studio/model-registry.ts`):**
   - Single source of truth for all ONNX/neural models: `id`, `displayName`, `url`, `type` (`upscale` | `denoise` | `face-restore` | `segmentation`), `supportedContent`, `scale`, `runtimeCompatibility`, `minMemoryMb`, `license`, and `characteristics`.
   - Eliminates silent model substitution and advertises only genuinely backed models.
2. **`DeviceCapabilities` & `ProcessingScheduler` (`lib/studio/device-capabilities.ts`, `lib/studio/scheduler.ts`):**
   - Probes WebGPU adapter/limits, WASM SIMD, `navigator.deviceMemory`, `hardwareConcurrency`, and short warm-up timing to assign a conservative device profile (`low-mobile`, `mid-mobile`, `high-mobile`, `desktop`, `high-desktop`).
   - Manages job queuing, `AbortSignal` cancellation, session lifecycle (`release()` on switch/error), and tensor disposal.
3. **`ImageDocument` (`lib/studio/image-document.ts`):**
   - Non-destructive document model retaining the original `File`/`Blob` + `ObjectURL`, original dimensions, EXIF orientation, working preview `ImageBitmap`, undo/redo edit history stack, and processing state.
4. **`ImagePipeline` & `ColorEngine` (`lib/studio/pipeline.ts`, `lib/studio/color-engine.ts`):**
   - Composable stages: decode → denoise → upscale → localized/mask adjustments → color grading & atmosphere → export.
   - Interactive non-generative adjustments (exposure, contrast, temperature, highlights/shadows, vibrance, curves, vignette, bloom, grain, sharpening) executed on `OffscreenCanvas` / `ImageData` / WebGL2 where supported.
5. **`ImageExport` (`lib/studio/image-export.ts`):**
   - Unified PNG, JPEG, and WebP export with resolution and quality selection, using `Blob` + `URL.createObjectURL` with proper revocation.
6. **`PromptInterpreter` (`lib/studio/prompt-interpreter.ts`):**
   - Deterministic, structured natural-language-to-pipeline mapper that translates user instructions into supported operations and explicitly flags unsupported generative requests.

---

## 8. Refactoring Recommendations

1. **Unify ONNX Runtime Loading:** Align `lib/ai-upscaler.ts` to a single consistent ONNX Runtime Web version (matching `package.json` or pinned local/CDN assets) and remove the version mismatch.
2. **Fix Model Registry & Truthful Labeling:** Remove or clearly mark `remacri-4x` if no ReMacri ONNX asset is present; stop silently substituting `realesr-animevideov3.onnx` for photographic models on mobile without user selection/disclosure.
3. **Remove Unused Dependencies (after verification):** `@tensorflow/tfjs`, `@upscalerjs/esrgan-slim`, and `upscaler` are unused and bloat `node_modules`.
4. **Fix Resource Leaks & Add Cancellation:** Dispose ONNX tensors per tile, release superseded `InferenceSession` instances, replace `FileReader.readAsDataURL` with `URL.createObjectURL` + `revokeObjectURL`, and add `AbortController` support.
5. **Surface Errors & Honest Fallbacks:** Display actionable error states in `/tools/upscale` and label canvas-based fallback clearly as non-AI bicubic/sharpening fallback.

---

## 9. Implementation Roadmap

- **Checkpoint 1 — Stabilize the Existing AI Upscaler:** Model registry, truthful model mapping, consistent ONNX Runtime version, capability-based device profiles, tiled inference with proper tensor/session disposal, cancellation, and honest fallback UI.
- **Checkpoint 2 — Shared Image Processing Architecture:** `ImageDocument`, `ProcessingScheduler`, `ModelRegistry`, `ImagePipeline`, `ImageExport`, Blob/ObjectURL/ImageBitmap optimization, and worker offloading.
- **Checkpoint 3 — AI Photo Studio Foundation (`/tools/photo-studio`):** Upload, workspace with zoom/fit/before-after slider, undo/redo/reset, manual adjustment controls, prompt input, live backend/stage telemetry, and export.
- **Checkpoint 4 — Template System:** Portrait, Landscape/Nature, Object/Product, Architecture/Interior, and General templates wired to real pipeline configurations.
- **Checkpoint 5 — Dedicated Local AI Enhancement Models:** Evaluate, license-check, and integrate local denoising, face restoration, and segmentation models alongside the unified upscaler.
- **Checkpoint 6 — Color Grading & Atmosphere Engine:** Fast interactive grading, atmosphere presets, and mask-blended localized adjustments.
- **Checkpoint 7 — Prompt-Based Editing:** Structured prompt interpreter + optional browser-based generative evaluation with clear capability boundaries.
- **Checkpoint 8 — Performance & GPU Optimization:** Measured WebGPU vs WASM benchmarks, worker execution, cache versioning, and device-profile tuning.
- **Checkpoint 9 — UI/UX & Responsiveness:** Mobile/tablet/desktop polish, progressive disclosure, accessibility, and touch support.
- **Checkpoint 10 — Full Application Regression Audit:** End-to-end audit of all 5 tools, typecheck, lint, production build, and `docs/FINAL-QUALITY-AUDIT.md`.
