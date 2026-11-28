"use client";

export type ExportFormat = "image/png" | "image/jpeg" | "image/webp";

export interface ImageExportOptions {
  format: ExportFormat;
  quality: number; // 0.1 to 1.0 (ignored for PNG)
  targetWidth?: number;
  targetHeight?: number;
  filename?: string;
}

export interface ImageExportResult {
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: ExportFormat;
  filename: string;
}

let cachedWebpSupport: boolean | null = null;

export function isWebpExportSupported(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    cachedWebpSupport = canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

/**
 * Exports an HTMLCanvasElement or ImageBitmap to a Blob + ObjectURL in PNG, JPEG, or WebP.
 */
export async function exportCanvasImage(
  sourceCanvas: HTMLCanvasElement,
  options: ImageExportOptions
): Promise<ImageExportResult> {
  const { format, quality = 0.92, targetWidth, targetHeight, filename } = options;
  const outW = Math.max(1, targetWidth || sourceCanvas.width);
  const outH = Math.max(1, targetHeight || sourceCanvas.height);

  let exportCanvas = sourceCanvas;
  let tempCanvas: HTMLCanvasElement | null = null;

  if (outW !== sourceCanvas.width || outH !== sourceCanvas.height || format === "image/jpeg") {
    tempCanvas = document.createElement("canvas");
    tempCanvas.width = outW;
    tempCanvas.height = outH;
    const ctx = tempCanvas.getContext("2d", { alpha: format !== "image/jpeg" });
    if (!ctx) throw new Error("Gagal menginisialisasi kanvas ekspor.");

    if (format === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sourceCanvas, 0, 0, outW, outH);
    exportCanvas = tempCanvas;
  }

  const resolvedFormat: ExportFormat =
    format === "image/webp" && !isWebpExportSupported() ? "image/png" : format;

  const blob = await new Promise<Blob>((resolve, reject) => {
    exportCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal meng-encode file ekspor."))),
      resolvedFormat,
      resolvedFormat === "image/png" ? undefined : Math.max(0.1, Math.min(1, quality))
    );
  });

  if (tempCanvas) {
    tempCanvas.width = 0;
    tempCanvas.height = 0;
  }

  const ext =
    resolvedFormat === "image/jpeg" ? "jpg" : resolvedFormat === "image/webp" ? "webp" : "png";
  const safeBase = (filename || "grainox-studio").replace(/\.[^/.]+$/, "");
  const finalName = `${safeBase}-${outW}x${outH}.${ext}`;

  return {
    blob,
    objectUrl: URL.createObjectURL(blob),
    width: outW,
    height: outH,
    sizeBytes: blob.size,
    format: resolvedFormat,
    filename: finalName,
  };
}

export function triggerBlobDownload(objectUrl: string, filename: string): void {
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
