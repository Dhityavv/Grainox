export interface ToolItem {
  id: string;
  name: string;
  description: string;
  path: string;
  category: "ai" | "media" | "convert" | "pdf";
  icon: string;
  badge?: string;
  keywords: string[];
}

export const TOOLS_DATA: ToolItem[] = [
  {
    id: "photo-studio",
    name: "AI Photo Studio",
    description: "Non-destructive AI photo studio with templates, localized region masks, color grading, and prompt editing.",
    path: "/tools/photo-studio",
    category: "ai",
    icon: "Wand2",
    badge: "Studio",
    keywords: ["photo studio", "color grading", "portrait", "night", "denoise", "enhance", "templates"],
  },
  {
    id: "upscale",
    name: "AI Image Upscaler",
    description: "Jernihkan foto anime & foto buram dengan Real-ESRGAN on-device hingga 4x.",
    path: "/tools/upscale",
    category: "ai",
    icon: "Sparkles",
    badge: "Real-ESRGAN",
    keywords: ["hd foto", "upscale", "ai enhance", "gambar blur", "perjelas foto", "anime"],
  },
  {
    id: "downloader",
    name: "Universal Media Downloader",
    description: "Unduh video TikTok no watermark, IG Reels (MP4 & MP3), dan YouTube instan.",
    path: "/tools/downloader",
    category: "media",
    icon: "Download",
    badge: "MP4 & MP3",
    keywords: ["tiktok", "instagram", "youtube", "reels", "shorts", "download video", "mp3"],
  },
  {
    id: "pdf-tools",
    name: "PDF Tools Suite",
    description: "Kompres PDF, Image to PDF (batch), PDF to Image, Protect PDF, Unlock PDF, dan Text to PDF.",
    path: "/tools/pdf",
    category: "pdf",
    icon: "FileText",
    badge: "6 Tools",
    keywords: ["pdf", "compress pdf", "kompres pdf", "image to pdf", "pdf to image", "protect pdf", "unlock pdf", "text to pdf", "password pdf"],
  },
  {
    id: "converter",
    name: "Universal File & Data Converter",
    description: "Konversi gambar (WebP/PNG/JPG/ICO/BMP), vektor SVG, Base64, audio/video WAV & frame, Markdown/HTML, data JSON/CSV/YAML/XML/TSV, dan arsip ZIP.",
    path: "/tools/converter",
    category: "convert",
    icon: "ArrowRightLeft",
    badge: "8 Converters",
    keywords: ["convert", "svg to png", "base64", "markdown", "html", "xml", "tsv", "video frame", "png ke webp", "video to wav", "json to csv", "zip", "konversi"],
  },
];
