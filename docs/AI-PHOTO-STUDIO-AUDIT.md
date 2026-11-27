# Grainox AI Photo Studio — Technical Audit

Audit date: 2026-11-27
Repository: Dhityavv/Grainox
Branch: feature/ai-photo-studio

## Scope reviewed

- `README.md`
- `package.json`
- `app/page.tsx`
- `app/tools/upscale/page.tsx`
- `app/layout.tsx`
- `app/client-layout.tsx`
- `app/globals.css`
- `lib/ai-upscaler.ts`
- Recent upscaler-related commits and model assets under `public/models/`

This is a source-level audit. A local production build, device benchmark, and browser GPU validation have not yet been run.

## Existing architecture

- Next.js App Router + React + TypeScript.
- Client-side image processing.
- ONNX Runtime Web is declared in package.json.
- UpscalerJS and ESRGAN-related dependencies are present.
- The current custom upscaler runs ONNX inference in tiles and uses Cache API for model downloads.
- The current upscaler page is `/tools/upscale`.
- Model assets confirmed in `public/models/`: `realesr-general-x4v3.onnx`, `realesr-anime-6b.onnx`, and `realesr-animevideov3.onnx`.

## Findings

### P1 — Mobile model routing ignores the selected model

In `lib/ai-upscaler.ts`, the mobile branch always selects `/models/realesr-animevideov3.onnx`. Consequently, a mobile user selecting the photo/general model is routed to the compact anime model instead.

Recommendation: model selection must be resolved first, then device capability should choose a compatible variant of that model. Never silently substitute an anime-specific model for a photo model.

### P1 — Input dimensions are aggressively reduced on mobile

The current mobile pipeline downsizes the longest input edge to 384 px before inference. This keeps the tile count low, but discards substantial source detail before enhancement.

Recommendation: use a device capability profile and a quality/speed policy. Keep a low-memory profile, but allow higher input dimensions on capable devices. Make any downscaling explicit in the UI and output metadata.

### P1 — The advertised ReMacri option has no dedicated model mapping

The inference URL mapping selects Anime 6B for digital art and General x4v3 for all other desktop selections. The checked `public/models/` assets do not include a ReMacri-specific ONNX model. The result label can nevertheless claim ReMacri.

Recommendation: do not label General x4v3 inference as ReMacri. Either add and validate a dedicated compatible model asset with its license, or rename/disable the option until then.

### P1 — Runtime version mismatch

`package.json` declares `onnxruntime-web ^1.31.1`, while `getOrt()` injects ONNX Runtime Web 1.20.1 from jsDelivr.

Recommendation: use one pinned runtime version and one loading path. Validate WebGPU and WASM providers against that exact version.

### P1 — The fallback is not neural super-resolution

If ONNX inference fails, `runFallbackShaderUpscale()` resizes the image with Canvas and applies a basic sharpening kernel. It is a useful graceful fallback, but it is not AI super-resolution. The UI currently receives a method label that can be mistaken for an AI model.

Recommendation: identify this path honestly as a non-AI resize/sharpen fallback and show a visible warning when it is used.

### P2 — Inference sessions are not explicitly released on model changes

The module keeps one global session. When a different model is selected, the cached reference is overwritten without explicitly releasing the previous session.

Recommendation: release the previous session before replacing it, and ensure errors/cancellation also clean up temporary tensors and canvases where supported.

### P2 — Full-resolution image memory is duplicated

The current path uses a Data URL for the original image, then creates both a PNG Data URL and a Blob for the output. Base64 Data URLs increase memory use, particularly on mobile and for large images.

Recommendation: use File/Blob + object URLs for previews and downloads. Revoke object URLs when the image is replaced or the page unmounts. Avoid creating a Data URL unless a specific consumer requires it.

### P2 — Processing work runs on the UI thread

Image decoding, pixel conversion, tile preparation, and result assembly are currently driven from the page thread. Yielding between tiles helps responsiveness but does not eliminate long synchronous sections.

Recommendation: move decode/preprocessing and inference orchestration into a dedicated worker where supported, using transferable ImageBitmap/ArrayBuffer and OffscreenCanvas where available. Keep a safe main-thread fallback.

### P2 — Device classification is based largely on user-agent and viewport width

The current mobile check combines user-agent matching with a 768 px viewport threshold. This does not reliably describe actual GPU/RAM capability.

Recommendation: select processing profiles using capability signals (WebGPU availability, deviceMemory where exposed, hardwareConcurrency, max texture/buffer limits, and measured warm-up inference), with conservative defaults and user override.

## Recommended target architecture

1. **Shared image document** — retain original File/Blob, dimensions, color profile/orientation metadata where available, and a non-destructive edit recipe.
2. **Processing scheduler** — serializes heavy model tasks, estimates memory, supports cancellation, and selects a device profile.
3. **Enhancement pipeline** — denoise, deblur, super-resolution, sharpening, and optional face restoration as independent stages.
4. **Creative pipeline** — color/light adjustments, masks/segmentation, atmosphere presets, and generative edits as separate capabilities.
5. **Model registry** — each model declares task, supported content, input constraints, runtime/provider compatibility, asset URL, checksum, and license.
6. **Worker runtime** — load/cache model once per session, process bounded tiles, report stage-level progress, and release resources.
7. **Non-destructive editor UI** — prompt + templates + editable controls + before/after + undo/redo + export.

## Implementation sequence

### Phase 0 — Stabilize current upscaler
- Align ONNX Runtime version.
- Fix model routing and ReMacri labeling.
- Introduce capability-based quality profiles.
- Make fallback status explicit.
- Improve Blob/object URL handling and session cleanup.
- Add regression tests for model selection, output dimensions, and fallback labeling.

### Phase 1 — Photo Studio foundation
- Add `/tools/photo-studio`.
- Build shared image import, preview, before/after, prompt panel, edit history, and export.
- Add local non-generative adjustments and scene-specific presets.
- Keep the original file untouched.

### Phase 2 — AI assistance
- Add object/face/sky segmentation and region masks.
- Add dedicated denoise/deblur/face enhancement models after validating model size, runtime compatibility, license, and device performance.
- Integrate the existing upscaler as one pipeline stage rather than duplicating its engine.

### Phase 3 — Generative editing
- Evaluate browser-local diffusion/inpainting models separately.
- Keep this optional and capability-gated; do not promise real-time generation on low-memory phones.
- Do not silently send user images to a remote service.

## Performance principles

- Prefer one model session reused across a processing job.
- Avoid duplicate full-resolution buffers and base64 conversions.
- Process in bounded tiles with overlap and edge-safe blending.
- Use preview-resolution processing for interactive controls; run full-resolution export only after confirmation.
- Cache model files with versioned keys and verify downloads.
- Benchmark cold start separately from warm inference.
- Report the actual backend and whether the result used neural inference or a fallback.

## Validation checklist

- Android mid-range and high-end Chrome.
- Desktop Chrome/Edge with WebGPU.
- Browsers without WebGPU (WASM fallback).
- Large camera photos and portrait/landscape aspect ratios.
- All model choices on both mobile and desktop.
- Repeated model switching and repeated exports.
- Low-memory behavior, tab backgrounding, cancellation, and failed model downloads.
- Build/type-check/lint and visual regression of existing tools.
