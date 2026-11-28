"use client";

/**
 * Lightweight client-side Markdown to HTML converter.
 */
export function markdownToHtml(md: string): string {
  let html = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Fenced code blocks
  html = html.replace(/```([\s\S]*?)```/g, (_m, code) => {
    return `<pre><code>${code.trim()}</code></pre>`;
  });

  // Headings
  html = html
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>");

  // Horizontal rule
  html = html.replace(/^---$/gm, "<hr />");

  // Blockquote
  html = html.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");

  // Bold, italic, inline code, links
  html = html
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Unordered list items
  html = html.replace(/^- (.+)$/gm, "<li>$1</li>");
  html = html.replace(/(<li>[\s\S]*?<\/li>)/g, "<ul>$1</ul>");
  html = html.replace(/<\/ul>\s*<ul>/g, "\n");

  // Wrap loose lines in <p>
  const lines = html.split(/\r?\n/);
  const out = lines.map((line) => {
    const t = line.trim();
    if (!t) return "";
    if (/^<(h[1-6]|ul|li|pre|blockquote|hr)/.test(t)) return t;
    return `<p>${t}</p>`;
  });

  return out.filter(Boolean).join("\n");
}

/**
 * Converts HTML string to clean Markdown using browser DOMParser.
 */
export function htmlToMarkdown(htmlStr: string): string {
  if (typeof DOMParser === "undefined") {
    throw new Error("DOMParser tidak tersedia.");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlStr, "text/html");

  function walk(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent || "";
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(walk).join("");

    switch (tag) {
      case "h1":
        return `# ${inner.trim()}\n\n`;
      case "h2":
        return `## ${inner.trim()}\n\n`;
      case "h3":
        return `### ${inner.trim()}\n\n`;
      case "p":
        return `${inner.trim()}\n\n`;
      case "strong":
      case "b":
        return `**${inner}**`;
      case "em":
      case "i":
        return `*${inner}*`;
      case "code":
        return el.parentElement?.tagName.toLowerCase() === "pre" ? inner : `\`${inner}\``;
      case "pre":
        return `\`\`\`\n${inner.trim()}\n\`\`\`\n\n`;
      case "blockquote":
        return `> ${inner.trim()}\n\n`;
      case "li":
        return `- ${inner.trim()}\n`;
      case "ul":
      case "ol":
        return `${inner}\n`;
      case "a":
        return `[${inner}](${el.getAttribute("href") || "#"})`;
      case "hr":
        return `---\n\n`;
      case "br":
        return `\n`;
      default:
        return inner;
    }
  }

  return walk(doc.body).trim();
}

export function htmlToPlainText(htmlStr: string): string {
  if (typeof DOMParser === "undefined") {
    return htmlStr.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlStr, "text/html");
  return (doc.body.textContent || "").trim();
}

/**
 * Rasterizes an SVG string or File to PNG, JPEG, or WebP at 1x/2x/4x scale.
 */
export async function svgToRaster(
  svgSource: string | File,
  format: "image/png" | "image/jpeg" | "image/webp" = "image/png",
  scale: 1 | 2 | 4 = 2
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const svgText = typeof svgSource === "string" ? svgSource : await svgSource.text();
  const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.src = svgUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Gagal merender file SVG."));
    });

    const baseW = img.naturalWidth || 512;
    const baseH = img.naturalHeight || 512;
    const outW = Math.max(1, Math.round(baseW * scale));
    const outH = Math.max(1, Math.round(baseH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d", { alpha: format !== "image/jpeg" });
    if (!ctx) throw new Error("Kanvas tidak tersedia.");

    if (format === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(img, 0, 0, outW, outH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal meng-encode SVG."))),
        format,
        0.95
      );
    });

    canvas.width = 0;
    canvas.height = 0;

    return {
      blob,
      url: URL.createObjectURL(blob),
      width: outW,
      height: outH,
    };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file sebagai Base64."));
    reader.readAsDataURL(file);
  });
}

export async function extractVideoFrame(
  videoFile: File,
  timeSeconds: number,
  format: "image/png" | "image/jpeg" | "image/webp" = "image/png"
): Promise<{ blob: Blob; url: string; width: number; height: number; duration: number }> {
  const videoUrl = URL.createObjectURL(videoFile);
  try {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = videoUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Gagal memuat metadata video."));
    });

    const clampedTime = Math.max(0, Math.min(timeSeconds, Math.max(0, video.duration - 0.05)));
    video.currentTime = clampedTime;

    await new Promise<void>((resolve, reject) => {
      video.onseeked = () => resolve();
      video.onerror = () => reject(new Error("Gagal melakukan seek pada video."));
    });

    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0, w, h);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal mengekstrak frame video."))),
        format,
        0.94
      );
    });
    canvas.width = 0;
    canvas.height = 0;

    return {
      blob,
      url: URL.createObjectURL(blob),
      width: w,
      height: h,
      duration: video.duration,
    };
  } finally {
    URL.revokeObjectURL(videoUrl);
  }
}
