"use client";

import { useState } from "react";
import {
  FileImage,
  Video,
  Music,
  Archive,
  Database,
  ArrowRightLeft,
  ArrowLeft,
  Download,
  Trash2,
  Sparkles,
  Copy,
  AlertCircle,
  FilePlus,
  FileCode2,
  FileText,
  Film,
  Code2,
  ArrowRight,
  Wand2,
} from "lucide-react";
import CleanLink from "@/components/ui/CleanLink";
import ShimmerButton from "@/components/ui/ShimmerButton";
import BorderBeam from "@/components/ui/BorderBeam";
import ToolAnalyticsBar from "@/components/analytics/ToolAnalyticsBar";
import DropZone from "@/components/ui/DropZone";
import { recordToolUsage } from "@/lib/stats-service";
import { useLanguage } from "@/lib/i18n";
import {
  jsonToCsv,
  csvToJson,
  jsonToYaml,
  jsonToXml,
  xmlToJson,
  csvToTsv,
  tsvToCsv,
  formatJson,
} from "@/lib/data-converter";
import {
  markdownToHtml,
  htmlToMarkdown,
  htmlToPlainText,
  svgToRaster,
  fileToBase64,
  extractVideoFrame,
} from "@/lib/document-converter";
import {
  extractAudioFromVideo,
  createZipArchive,
  extractZipArchive,
  type ZipEntryItem,
} from "@/lib/media-converter";

type CategoryId = "all" | "image" | "audio-video" | "document" | "data" | "archive";

type ToolId =
  | "image-converter"
  | "svg-converter"
  | "base64-studio"
  | "video-to-audio"
  | "video-frame"
  | "markdown-studio"
  | "data-studio"
  | "zip-studio";

export default function ConverterPage() {
  const { lang } = useLanguage();
  const isEn = lang === "en";

  const [activeCategory, setActiveCategory] = useState<CategoryId>("all");
  const [activeTool, setActiveTool] = useState<ToolId | null>("image-converter");
  const [searchQuery, setSearchQuery] = useState("");
  const [downloadedSet, setDownloadedSet] = useState<Set<string>>(new Set());

  // 1. Universal Image Converter
  const [imgFormat, setImgFormat] = useState<"webp" | "png" | "jpeg" | "ico" | "bmp">("webp");
  const [imgQuality, setImgQuality] = useState(90);
  const [imageBatch, setImageBatch] = useState<
    { id: string; file: File; preview: string; convertedUrl?: string; convertedSize?: string; status: string }[]
  >([]);
  const [isConvertingImages, setIsConvertingImages] = useState(false);

  // 2. SVG Vector to Raster
  const [svgFile, setSvgFile] = useState<File | null>(null);
  const [svgFormat, setSvgFormat] = useState<"image/png" | "image/webp" | "image/jpeg">("image/png");
  const [svgScale, setSvgScale] = useState<1 | 2 | 4>(2);
  const [svgResult, setSvgResult] = useState<{ url: string; width: number; height: number; size: number } | null>(null);
  const [isConvertingSvg, setIsConvertingSvg] = useState(false);

  // 3. Base64 / Data URI Studio
  const [base64Output, setBase64Output] = useState("");
  const [base64Filename, setBase64Filename] = useState("");
  const [copiedBase64, setCopiedBase64] = useState(false);

  // 4. Video / Audio to WAV Extractor
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [audioResultUrl, setAudioResultUrl] = useState<string | null>(null);
  const [isExtractingAudio, setIsExtractingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);

  // 5. Video Frame Extractor
  const [frameVideoFile, setFrameVideoFile] = useState<File | null>(null);
  const [frameTimestamp, setFrameTimestamp] = useState(1);
  const [frameFormat, setFrameFormat] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [frameResult, setFrameResult] = useState<{ url: string; width: number; height: number; duration: number } | null>(null);
  const [isExtractingFrame, setIsExtractingFrame] = useState(false);

  // 6. Document & Markup (Markdown <-> HTML / Plain Text)
  const [docMode, setDocMode] = useState<"md-to-html" | "html-to-md" | "html-to-txt">("md-to-html");
  const [docInput, setDocInput] = useState("");
  const [docOutput, setDocOutput] = useState("");
  const [docError, setDocError] = useState("");
  const [copiedDoc, setCopiedDoc] = useState(false);

  // 7. Data Studio
  const [dataMode, setDataMode] = useState<
    "json-to-csv" | "csv-to-json" | "json-to-yaml" | "json-to-xml" | "xml-to-json" | "csv-to-tsv" | "tsv-to-csv" | "json-format" | "json-minify"
  >("json-to-csv");
  const [dataInput, setDataInput] = useState("");
  const [dataOutput, setDataOutput] = useState("");
  const [dataError, setDataError] = useState("");
  const [copiedData, setCopiedData] = useState(false);

  // 8. ZIP Studio
  const [zipFiles, setZipFiles] = useState<File[]>([]);
  const [zipResultUrl, setZipResultUrl] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [zipEntries, setZipEntries] = useState<ZipEntryItem[]>([]);

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const categories: { id: CategoryId; label: string; icon: any }[] = [
    { id: "all", label: isEn ? "All Converters" : "Semua Converter", icon: Sparkles },
    { id: "image", label: isEn ? "Image & Vector" : "Gambar & Vektor", icon: FileImage },
    { id: "audio-video", label: "Audio & Video", icon: Video },
    { id: "document", label: isEn ? "Document & Markup" : "Dokumen & Markup", icon: FileText },
    { id: "data", label: isEn ? "Data & Code" : "Data & Kode", icon: Database },
    { id: "archive", label: isEn ? "Archive" : "Arsip ZIP", icon: Archive },
  ];

  const toolsList: {
    id: ToolId;
    category: CategoryId;
    name: string;
    badge: string;
    desc: string;
    icon: any;
    accent: string;
  }[] = [
    {
      id: "image-converter",
      category: "image",
      name: isEn ? "Image Format Converter" : "Konverter Format Gambar",
      badge: "WebP / PNG / JPG / ICO / BMP",
      desc: isEn
        ? "Batch convert images between WebP, PNG, JPG, ICO, and BMP with quality control."
        : "Konversi gambar batch ke WebP, PNG, JPG, ICO, atau BMP langsung di browser.",
      icon: ArrowRightLeft,
      accent: "text-amber-400 bg-amber-500/10 border-amber-500/25",
    },
    {
      id: "svg-converter",
      category: "image",
      name: isEn ? "SVG Vector to PNG / WebP / JPG" : "SVG Vektor ke PNG / WebP / JPG",
      badge: "1x / 2x / 4x HiDPI",
      desc: isEn
        ? "Rasterize scalable SVG vector graphics into crisp high-DPI PNG, WebP, or JPG."
        : "Render file vektor SVG menjadi gambar PNG, WebP, atau JPG beresolusi tinggi.",
      icon: FileCode2,
      accent: "text-sky-400 bg-sky-500/10 border-sky-500/25",
    },
    {
      id: "base64-studio",
      category: "image",
      name: isEn ? "File & Image to Base64" : "File & Gambar ke Base64",
      badge: "Data URI",
      desc: isEn
        ? "Encode images, icons, or small assets into ready-to-use Base64 Data URIs."
        : "Ubah gambar atau aset menjadi string Base64 Data URI untuk HTML/CSS.",
      icon: Code2,
      accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
    },
    {
      id: "video-to-audio",
      category: "audio-video",
      name: isEn ? "Video / Audio to WAV" : "Video / Audio ke WAV",
      badge: "Lossless WAV",
      desc: isEn
        ? "Extract audio from MP4/WebM/MOV videos or convert MP3/OGG/FLAC into lossless WAV."
        : "Ekstrak audio dari video MP4/WebM atau konversi MP3/OGG/FLAC ke WAV.",
      icon: Music,
      accent: "text-purple-400 bg-purple-500/10 border-purple-500/25",
    },
    {
      id: "video-frame",
      category: "audio-video",
      name: isEn ? "Video Frame Extractor" : "Ekstraktor Frame Video",
      badge: "MP4 / WebM → PNG/JPG",
      desc: isEn
        ? "Capture full-resolution still frames or thumbnails from any video timestamp."
        : "Ambil tangkapan frame resolusi penuh dari video pada detik tertentu.",
      icon: Film,
      accent: "text-pink-400 bg-pink-500/10 border-pink-500/25",
    },
    {
      id: "markdown-studio",
      category: "document",
      name: isEn ? "Markdown ↔ HTML / Text" : "Markdown ↔ HTML / Teks",
      badge: "MD / HTML / TXT",
      desc: isEn
        ? "Convert Markdown to clean HTML, HTML back to Markdown, or strip HTML to plain text."
        : "Konversi Markdown ke HTML, HTML ke Markdown, atau bersihkan tag HTML ke teks polos.",
      icon: FileText,
      accent: "text-cyan-400 bg-cyan-500/10 border-cyan-500/25",
    },
    {
      id: "data-studio",
      category: "data",
      name: isEn ? "Data Format Converter" : "Konverter Data Terstruktur",
      badge: "JSON / CSV / YAML / XML / TSV",
      desc: isEn
        ? "Bidirectional conversion between JSON, CSV, TSV, YAML, and XML plus JSON formatter."
        : "Konversi dua arah antara JSON, CSV, TSV, YAML, dan XML beserta formatter JSON.",
      icon: Database,
      accent: "text-indigo-400 bg-indigo-500/10 border-indigo-500/25",
    },
    {
      id: "zip-studio",
      category: "archive",
      name: isEn ? "ZIP Archive Studio" : "Studio Arsip ZIP",
      badge: "ZIP / Unzip",
      desc: isEn
        ? "Bundle multiple files into a ZIP archive or inspect and extract ZIP contents locally."
        : "Gabungkan beberapa file ke arsip ZIP atau periksa isi file ZIP tanpa server.",
      icon: Archive,
      accent: "text-orange-400 bg-orange-500/10 border-orange-500/25",
    },
  ];

  const filteredTools = toolsList.filter((tool) => {
    const matchesCategory = activeCategory === "all" || tool.category === activeCategory;
    const matchesSearch =
      !searchQuery ||
      tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tool.desc.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tool.badge.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const triggerDownload = (url: string, filename: string, downloadId: string) => {
    setDownloadedSet((prev) => new Set(prev).add(downloadId));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    recordToolUsage("convert");
  };

  // --- Handlers ---
  const handleConvertImages = async () => {
    if (imageBatch.length === 0) return;
    setIsConvertingImages(true);
    const updated = [...imageBatch];
    for (let i = 0; i < updated.length; i++) {
      const item = updated[i];
      try {
        const img = new Image();
        img.src = item.preview;
        await new Promise((resolve) => {
          img.onload = resolve;
        });
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d")!;
        if (imgFormat === "jpeg" || imgFormat === "bmp") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);

        const mime =
          imgFormat === "png"
            ? "image/png"
            : imgFormat === "jpeg"
            ? "image/jpeg"
            : imgFormat === "ico"
            ? "image/x-icon"
            : imgFormat === "bmp"
            ? "image/bmp"
            : "image/webp";

        const blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b || new Blob()), mime, imgQuality / 100);
        });
        canvas.width = 0;
        canvas.height = 0;

        item.convertedUrl = URL.createObjectURL(blob);
        item.convertedSize = (blob.size / 1024).toFixed(1);
        item.status = "done";
      } catch {
        item.status = "error";
      }
    }
    setImageBatch(updated);
    setIsConvertingImages(false);
    recordToolUsage("convert");
  };

  const handleConvertSvg = async () => {
    if (!svgFile) return;
    setIsConvertingSvg(true);
    try {
      const res = await svgToRaster(svgFile, svgFormat, svgScale);
      setSvgResult({
        url: res.url,
        width: res.width,
        height: res.height,
        size: res.blob.size,
      });
      recordToolUsage("convert");
    } catch (err: any) {
      alert(err?.message || "Gagal mengonversi SVG.");
    } finally {
      setIsConvertingSvg(false);
    }
  };

  const handleExtractAudio = async () => {
    if (!mediaFile) return;
    setIsExtractingAudio(true);
    setAudioProgress(10);
    try {
      const wavBlob = await extractAudioFromVideo(mediaFile, (p) => setAudioProgress(p));
      setAudioResultUrl(URL.createObjectURL(wavBlob));
      recordToolUsage("convert");
    } catch (err: any) {
      alert((isEn ? "Failed to decode audio: " : "Gagal memproses audio: ") + (err?.message || ""));
    } finally {
      setIsExtractingAudio(false);
    }
  };

  const handleExtractFrame = async () => {
    if (!frameVideoFile) return;
    setIsExtractingFrame(true);
    try {
      const res = await extractVideoFrame(frameVideoFile, frameTimestamp, frameFormat);
      setFrameResult({
        url: res.url,
        width: res.width,
        height: res.height,
        duration: res.duration,
      });
      recordToolUsage("convert");
    } catch (err: any) {
      alert(err?.message || "Gagal mengekstrak frame video.");
    } finally {
      setIsExtractingFrame(false);
    }
  };

  const handleTransformDocument = () => {
    setDocError("");
    try {
      if (docMode === "md-to-html") setDocOutput(markdownToHtml(docInput));
      else if (docMode === "html-to-md") setDocOutput(htmlToMarkdown(docInput));
      else setDocOutput(htmlToPlainText(docInput));
      recordToolUsage("convert");
    } catch (err: any) {
      setDocError(err?.message || "Format input tidak valid.");
    }
  };

  const handleTransformData = () => {
    setDataError("");
    try {
      switch (dataMode) {
        case "json-to-csv":
          setDataOutput(jsonToCsv(dataInput));
          break;
        case "csv-to-json":
          setDataOutput(csvToJson(dataInput));
          break;
        case "json-to-yaml":
          setDataOutput(jsonToYaml(dataInput));
          break;
        case "json-to-xml":
          setDataOutput(jsonToXml(dataInput));
          break;
        case "xml-to-json":
          setDataOutput(xmlToJson(dataInput));
          break;
        case "csv-to-tsv":
          setDataOutput(csvToTsv(dataInput));
          break;
        case "tsv-to-csv":
          setDataOutput(tsvToCsv(dataInput));
          break;
        case "json-format":
          setDataOutput(formatJson(dataInput, false));
          break;
        case "json-minify":
          setDataOutput(formatJson(dataInput, true));
          break;
      }
      recordToolUsage("convert");
    } catch (err: any) {
      setDataError((isEn ? "Invalid input data format: " : "Format data input tidak valid: ") + err.message);
    }
  };

  const handleCreateZip = async () => {
    if (zipFiles.length === 0) return;
    setIsZipping(true);
    try {
      const fileData = await Promise.all(
        zipFiles.map(async (f) => ({
          name: f.name,
          data: new Uint8Array(await f.arrayBuffer()),
        }))
      );
      const blob = await createZipArchive(fileData);
      setZipResultUrl(URL.createObjectURL(blob));
      recordToolUsage("convert");
    } catch (err: any) {
      alert((isEn ? "Failed to create ZIP archive: " : "Gagal membuat arsip ZIP: ") + err.message);
    } finally {
      setIsZipping(false);
    }
  };

  const handleInspectZip = async (file: File) => {
    try {
      const entries = await extractZipArchive(file);
      setZipEntries(entries);
    } catch (err: any) {
      alert((isEn ? "Failed to inspect ZIP file: " : "Gagal membaca file ZIP: ") + err.message);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <CleanLink
        href="/"
        className="gap-2 text-xs font-medium text-slate-400 hover:text-amber-400 transition-colors rounded-md p-1 inline-flex items-center"
      >
        <ArrowLeft className="w-4 h-4" /> {isEn ? "Back to Home" : "Kembali ke Beranda"}
      </CleanLink>

      <div className="space-y-1">
        <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2.5 flex-wrap">
          <ArrowRightLeft className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0" />
          <span>{isEn ? "Universal File Converter" : "Konverter File Universal"}</span>
          <span className="text-[10px] sm:text-xs font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/25">
            100% Client-Side
          </span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal max-w-3xl">
          {isEn
            ? "CloudConvert-style multi-format converter running locally in your browser: Images, SVG vectors, Base64, Audio/Video extraction, Markdown/HTML documents, JSON/CSV/YAML/XML/TSV data, and ZIP archives."
            : "Konverter multi-format lengkap di browser Anda: Gambar, vektor SVG, Base64, ekstraksi Audio/Video, dokumen Markdown/HTML, data JSON/CSV/YAML/XML/TSV, dan arsip ZIP."}
        </p>
      </div>

      {/* Unified Category Bar */}
      <div className="flex items-center gap-1.5 bg-[#0B0E14] p-1.5 rounded-xl border border-white/[0.08] overflow-x-auto scrollbar-none shadow-inner">
        {categories.map((cat) => {
          const Icon = cat.icon;
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setActiveCategory(cat.id);
                if (cat.id !== "all") {
                  const firstOfCat = toolsList.find((t) => t.category === cat.id);
                  if (firstOfCat) setActiveTool(firstOfCat.id);
                }
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                active
                  ? "bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20 border border-amber-400"
                  : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* ACTIVE WORKSPACE */}
      {activeTool && (
        <div className="rounded-2xl bg-[#11151D] border border-amber-500/30 p-4 sm:p-6 shadow-2xl relative overflow-hidden">
          <BorderBeam size={320} duration={12} colorFrom="#F59E0B" colorTo="#34D399" />

          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                {toolsList.find((t) => t.id === activeTool)?.name}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 transition-colors"
            >
              {isEn ? "Close Studio ✕" : "Tutup Studio ✕"}
            </button>
          </div>

          {/* 1. IMAGE FORMAT CONVERTER */}
          {activeTool === "image-converter" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#161B26] border border-white/10">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    {isEn ? "Target Output Format:" : "Format Output Tujuan:"}
                  </label>
                  <select
                    value={imgFormat}
                    onChange={(e) => setImgFormat(e.target.value as any)}
                    className="w-full bg-[#0D1017] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="webp">WebP (Modern & Compact)</option>
                    <option value="png">PNG (Lossless Transparency)</option>
                    <option value="jpeg">JPG / JPEG (Universal Standard)</option>
                    <option value="bmp">BMP (Uncompressed Bitmap)</option>
                    <option value="ico">ICO (Website Favicon)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-slate-400">{isEn ? "Quality:" : "Kualitas:"}</span>
                    <span className="text-amber-400 font-bold">{imgQuality}%</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="100"
                    value={imgQuality}
                    onChange={(e) => setImgQuality(Number(e.target.value))}
                    className="w-full accent-amber-500 h-1.5 bg-black/40 rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              <DropZone
                id="img-batch-input"
                accept="image/*"
                multiple
                icon={FilePlus}
                title={isEn ? "Click or Drag & Drop Images for Batch Conversion" : "Klik atau Drag & Drop Gambar untuk Konversi Batch"}
                subtitle="PNG, JPG, WebP, GIF, SVG, BMP, AVIF"
                onFilesSelected={(files) => {
                  const newItems = files.map((f) => ({
                    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    file: f,
                    preview: URL.createObjectURL(f),
                    status: "pending",
                  }));
                  setImageBatch((prev) => [...prev, ...newItems]);
                }}
              />

              {imageBatch.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>{imageBatch.length} {isEn ? "files in queue" : "file dalam antrean"}</span>
                    <button
                      onClick={() => setImageBatch([])}
                      className="text-rose-400 hover:text-rose-300 text-xs flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {isEn ? "Clear All" : "Hapus Semua"}
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <ShimmerButton
                      onClick={handleConvertImages}
                      disabled={isConvertingImages}
                      className="h-10 px-5 text-xs font-bold"
                    >
                      {isConvertingImages
                        ? isEn ? "Converting..." : "Mengonversi..."
                        : isEn ? `Convert All to ${imgFormat.toUpperCase()}` : `Konversi Semua ke ${imgFormat.toUpperCase()}`}
                    </ShimmerButton>
                  </div>

                  {imageBatch.some((b) => b.status === "done") && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                      {imageBatch
                        .filter((b) => b.status === "done")
                        .map((b) => {
                          const newFilename = `${b.file.name.replace(/\.[^/.]+$/, "")}.${imgFormat}`;
                          return (
                            <div
                              key={b.id}
                              className="flex items-center justify-between p-2.5 rounded-lg bg-[#141A24] border border-white/10 text-xs"
                            >
                              <span className="truncate flex-1 font-mono text-slate-300 pr-2">
                                {newFilename} ({b.convertedSize} KB)
                              </span>
                              <button
                                onClick={() => triggerDownload(b.convertedUrl!, newFilename, b.id)}
                                className="px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                {downloadedSet.has(b.id) ? "✓" : isEn ? "Download" : "Unduh"}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. SVG TO RASTER */}
          {activeTool === "svg-converter" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#161B26] border border-white/10">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Output Format</label>
                  <select
                    value={svgFormat}
                    onChange={(e) => setSvgFormat(e.target.value as any)}
                    className="w-full bg-[#0D1017] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="image/png">PNG (Transparent)</option>
                    <option value="image/webp">WebP</option>
                    <option value="image/jpeg">JPEG (White Background)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Render Scale</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([1, 2, 4] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSvgScale(s)}
                        className={`py-2 rounded-lg text-xs font-mono font-bold border ${
                          svgScale === s
                            ? "border-amber-400 bg-amber-500/20 text-amber-300"
                            : "border-white/10 bg-[#0D1017] text-slate-400"
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <DropZone
                id="svg-input"
                accept=".svg,image/svg+xml"
                icon={FileCode2}
                title={svgFile ? svgFile.name : "Drop an SVG file here"}
                subtitle="Vector SVG → High-DPI PNG / WebP / JPG"
                onFilesSelected={(files) => {
                  if (files[0]) {
                    setSvgFile(files[0]);
                    setSvgResult(null);
                  }
                }}
              />

              {svgFile && (
                <div className="flex flex-wrap items-center gap-3">
                  <ShimmerButton onClick={handleConvertSvg} disabled={isConvertingSvg} className="h-10 px-5 text-xs font-bold">
                    {isConvertingSvg ? "Rendering SVG..." : `Render ${svgScale}x Raster`}
                  </ShimmerButton>
                  {svgResult && (
                    <button
                      onClick={() => {
                        const ext = svgFormat.split("/")[1];
                        triggerDownload(svgResult.url, `${svgFile.name.replace(/\.svg$/i, "")}-${svgScale}x.${ext}`, "svg-out");
                      }}
                      className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Download ({svgResult.width}×{svgResult.height} • {formatBytes(svgResult.size)})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3. BASE64 STUDIO */}
          {activeTool === "base64-studio" && (
            <div className="space-y-4">
              <DropZone
                id="base64-input"
                icon={Code2}
                title={base64Filename || "Drop any image or small file to encode as Base64 Data URI"}
                subtitle="Instant client-side Base64 encoding for CSS, HTML, or JSON"
                onFilesSelected={async (files) => {
                  if (files[0]) {
                    setBase64Filename(files[0].name);
                    const b64 = await fileToBase64(files[0]);
                    setBase64Output(b64);
                    recordToolUsage("convert");
                  }
                }}
              />
              {base64Output && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-300 font-semibold">Base64 Data URI ({formatBytes(base64Output.length)})</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(base64Output);
                        setCopiedBase64(true);
                        setTimeout(() => setCopiedBase64(false), 2000);
                      }}
                      className="text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedBase64 ? "Copied ✓" : "Copy Base64"}
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    readOnly
                    value={base64Output}
                    className="w-full bg-[#0D1017] border border-white/10 rounded-lg p-3 text-xs text-emerald-400 font-mono"
                  />
                </div>
              )}
            </div>
          )}

          {/* 4. VIDEO / AUDIO TO WAV */}
          {activeTool === "video-to-audio" && (
            <div className="space-y-4">
              <DropZone
                id="video-to-audio-input"
                accept="video/*,audio/*"
                icon={Music}
                title={mediaFile ? mediaFile.name : "Drop Video (MP4, WebM, MOV) or Audio (MP3, OGG, FLAC)"}
                subtitle={mediaFile ? formatBytes(mediaFile.size) : "Extracts or converts audio to lossless WAV in your browser"}
                onFilesSelected={(files) => {
                  if (files[0]) {
                    setMediaFile(files[0]);
                    setAudioResultUrl(null);
                  }
                }}
              />
              {mediaFile && (
                <div className="flex items-center gap-3">
                  <ShimmerButton onClick={handleExtractAudio} disabled={isExtractingAudio} className="h-10 px-5 text-xs font-bold">
                    {isExtractingAudio ? `Processing (${audioProgress}%)...` : "Convert to WAV"}
                  </ShimmerButton>
                  {audioResultUrl && (
                    <button
                      onClick={() => triggerDownload(audioResultUrl, `${mediaFile.name.replace(/\.[^/.]+$/, "")}.wav`, "audio-wav")}
                      className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" /> Download WAV
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 5. VIDEO FRAME EXTRACTOR */}
          {activeTool === "video-frame" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#161B26] border border-white/10">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Timestamp (seconds)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={frameTimestamp}
                    onChange={(e) => setFrameTimestamp(Math.max(0, Number(e.target.value)))}
                    className="w-full bg-[#0D1017] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">Frame Format</label>
                  <select
                    value={frameFormat}
                    onChange={(e) => setFrameFormat(e.target.value as any)}
                    className="w-full bg-[#0D1017] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="image/png">PNG (Lossless)</option>
                    <option value="image/jpeg">JPEG</option>
                    <option value="image/webp">WebP</option>
                  </select>
                </div>
              </div>

              <DropZone
                id="video-frame-input"
                accept="video/*"
                icon={Film}
                title={frameVideoFile ? frameVideoFile.name : "Drop a video file (MP4, WebM, MOV)"}
                subtitle="Extract full-resolution still frame at exact timestamp"
                onFilesSelected={(files) => {
                  if (files[0]) {
                    setFrameVideoFile(files[0]);
                    setFrameResult(null);
                  }
                }}
              />

              {frameVideoFile && (
                <div className="flex flex-wrap items-center gap-3">
                  <ShimmerButton onClick={handleExtractFrame} disabled={isExtractingFrame} className="h-10 px-5 text-xs font-bold">
                    {isExtractingFrame ? "Extracting Frame..." : `Capture Frame at ${frameTimestamp}s`}
                  </ShimmerButton>
                  {frameResult && (
                    <button
                      onClick={() => {
                        const ext = frameFormat.split("/")[1];
                        triggerDownload(frameResult.url, `${frameVideoFile.name.replace(/\.[^/.]+$/, "")}-frame-${frameTimestamp}s.${ext}`, "vid-frame");
                      }}
                      className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" /> Download ({frameResult.width}×{frameResult.height})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 6. MARKDOWN / HTML / TEXT */}
          {activeTool === "markdown-studio" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "md-to-html", label: "Markdown → HTML" },
                  { id: "html-to-md", label: "HTML → Markdown" },
                  { id: "html-to-txt", label: "HTML → Plain Text" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDocMode(m.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border ${
                      docMode === m.id
                        ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/50"
                        : "bg-[#161B26] text-slate-400 border-white/10 hover:text-white"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <textarea
                  rows={8}
                  placeholder={docMode === "md-to-html" ? "# Hello Grainox\n\nWrite **Markdown** here..." : "<h1>Hello Grainox</h1><p>Paste <strong>HTML</strong> here...</p>"}
                  value={docInput}
                  onChange={(e) => setDocInput(e.target.value)}
                  className="w-full bg-[#141A24] border border-white/10 rounded-lg p-3 text-xs text-white font-mono"
                />
                <div className="space-y-1.5">
                  <div className="flex justify-end">
                    {docOutput && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(docOutput);
                          setCopiedDoc(true);
                          setTimeout(() => setCopiedDoc(false), 2000);
                        }}
                        className="text-[11px] text-amber-400 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> {copiedDoc ? "Copied ✓" : "Copy"}
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={8}
                    readOnly
                    value={docOutput}
                    placeholder="Converted output..."
                    className="w-full bg-[#0D1017] border border-white/10 rounded-lg p-3 text-xs text-emerald-400 font-mono"
                  />
                </div>
              </div>
              {docError && <div className="text-xs text-rose-400">{docError}</div>}
              <div className="flex items-center gap-3">
                <ShimmerButton onClick={handleTransformDocument} disabled={!docInput.trim()} className="h-10 px-5 text-xs font-bold">
                  Convert Document
                </ShimmerButton>
                {docOutput && (
                  <button
                    onClick={() => {
                      const ext = docMode === "md-to-html" ? "html" : docMode === "html-to-md" ? "md" : "txt";
                      const blob = new Blob([docOutput], { type: "text/plain" });
                      triggerDownload(URL.createObjectURL(blob), `converted.${ext}`, "doc-out");
                    }}
                    className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download .{docMode === "md-to-html" ? "html" : docMode === "html-to-md" ? "md" : "txt"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 7. DATA STUDIO */}
          {activeTool === "data-studio" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "json-to-csv", label: "JSON → CSV" },
                  { id: "csv-to-json", label: "CSV → JSON" },
                  { id: "json-to-yaml", label: "JSON → YAML" },
                  { id: "json-to-xml", label: "JSON → XML" },
                  { id: "xml-to-json", label: "XML → JSON" },
                  { id: "csv-to-tsv", label: "CSV → TSV" },
                  { id: "tsv-to-csv", label: "TSV → CSV" },
                  { id: "json-format", label: "Format JSON" },
                  { id: "json-minify", label: "Minify JSON" },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setDataMode(mode.id as any)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold transition-all border ${
                      dataMode === mode.id
                        ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/50"
                        : "bg-[#161B26] text-slate-400 border-white/10 hover:text-white"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <textarea
                  rows={8}
                  placeholder="Paste JSON, CSV, TSV, or XML here..."
                  value={dataInput}
                  onChange={(e) => setDataInput(e.target.value)}
                  className="w-full bg-[#141A24] border border-white/10 rounded-lg p-3 text-xs text-white placeholder-slate-500 font-mono"
                />
                <div className="space-y-1.5">
                  <div className="flex justify-end">
                    {dataOutput && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(dataOutput);
                          setCopiedData(true);
                          setTimeout(() => setCopiedData(false), 2000);
                        }}
                        className="text-[11px] text-amber-400 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> {copiedData ? "Copied ✓" : "Copy"}
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={8}
                    readOnly
                    value={dataOutput}
                    placeholder="Converted output..."
                    className="w-full bg-[#0D1017] border border-white/10 rounded-lg p-3 text-xs text-emerald-400 font-mono"
                  />
                </div>
              </div>

              {dataError && (
                <div className="text-xs text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" /> {dataError}
                </div>
              )}

              <div className="flex items-center gap-3">
                <ShimmerButton onClick={handleTransformData} disabled={!dataInput.trim()} className="h-10 px-5 text-xs font-bold">
                  {isEn ? "Convert Data Now" : "Konversi Data"}
                </ShimmerButton>
                {dataOutput && (
                  <button
                    onClick={() => {
                      const ext =
                        dataMode.endsWith("csv") ? "csv" :
                        dataMode.endsWith("tsv") ? "tsv" :
                        dataMode.endsWith("yaml") ? "yaml" :
                        dataMode.endsWith("xml") ? "xml" : "json";
                      const blob = new Blob([dataOutput], { type: "text/plain" });
                      triggerDownload(URL.createObjectURL(blob), `converted-data.${ext}`, "data-output");
                    }}
                    className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 8. ZIP STUDIO */}
          {activeTool === "zip-studio" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl bg-[#141A24] border border-white/10 space-y-3">
                <div className="font-bold text-white text-xs">{isEn ? "Create ZIP Archive" : "Buat Arsip ZIP"}</div>
                <DropZone
                  id="create-zip-input"
                  multiple
                  compact
                  title={zipFiles.length > 0 ? `${zipFiles.length} files selected` : "Drop files to archive"}
                  onFilesSelected={(files) => {
                    setZipFiles(files);
                    setZipResultUrl(null);
                  }}
                />
                {zipFiles.length > 0 && (
                  <div className="flex items-center gap-2">
                    <ShimmerButton onClick={handleCreateZip} disabled={isZipping} className="h-9 px-4 text-xs font-bold">
                      {isZipping ? "Zipping..." : "Build ZIP"}
                    </ShimmerButton>
                    {zipResultUrl && (
                      <button
                        onClick={() => triggerDownload(zipResultUrl, `grainox-archive-${Date.now()}.zip`, "zip-created")}
                        className="h-9 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" /> Download ZIP
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#141A24] border border-white/10 space-y-3">
                <div className="font-bold text-white text-xs">{isEn ? "Inspect ZIP Archive" : "Periksa File ZIP"}</div>
                <DropZone
                  id="inspect-zip-input"
                  accept=".zip,application/zip"
                  compact
                  title="Drop .ZIP Archive"
                  onFilesSelected={(files) => {
                    if (files[0]) handleInspectZip(files[0]);
                  }}
                />
                {zipEntries.length > 0 && (
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {zipEntries.map((entry, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[11px] font-mono text-slate-300 p-1.5 rounded bg-black/40">
                        <span className="truncate pr-2">{entry.name}</span>
                        <span className="text-slate-500 shrink-0">{formatBytes(entry.size)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* FULL CONVERTER CATALOG GRID */}
      <div className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-white/10">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {isEn ? "Complete Converter Tools Suite" : "Katalog Lengkap Converter"}{" "}
              <span className="text-xs font-normal text-amber-400 font-mono">({toolsList.length} Tools)</span>
            </h2>
          </div>
          <input
            type="text"
            placeholder={isEn ? "Search converters (svg, xml, wav, webp)..." : "Cari converter (svg, xml, wav, webp)..."}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full sm:w-72 bg-[#12151E] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {filteredTools.map((tool) => {
            const Icon = tool.icon;
            const isSelected = activeTool === tool.id;
            return (
              <div
                key={tool.id}
                onClick={() => setActiveTool(tool.id)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                  isSelected
                    ? "bg-[#161B26] border-amber-500/60 shadow-lg shadow-amber-500/10"
                    : "bg-[#11151D] hover:bg-[#151922] border-white/10 hover:border-amber-500/40"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3 gap-1">
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${tool.accent}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.04] text-slate-300 border border-white/10 truncate">
                      {tool.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">{tool.name}</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{tool.desc}</p>
                </div>
                <div className="pt-3 flex items-center justify-between border-t border-white/[0.06] mt-3">
                  <span className="text-[11px] font-semibold text-amber-400">
                    {isSelected ? (isEn ? "Active •" : "Aktif •") : isEn ? "Open →" : "Buka →"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Moved Tools Notice (Photo Optimization -> AI Photo Studio, PDF -> PDF Studio) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        <CleanLink
          href="/tools/photo-studio"
          className="p-4 rounded-2xl bg-[#11151D] border border-white/10 hover:border-amber-500/40 flex items-center justify-between gap-3 transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
              <Wand2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">
                {isEn ? "Photo Compression & Enhancement?" : "Kompres & Edit Foto?"}
              </div>
              <div className="text-[11px] text-slate-400">
                {isEn
                  ? "Moved to AI Photo Studio (quality export, resize, grading & AI upscale)."
                  : "Dipindahkan ke AI Photo Studio (ekspor kualitas, resize, grading & AI upscale)."}
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />
        </CleanLink>

        <CleanLink
          href="/tools/pdf"
          className="p-4 rounded-2xl bg-[#11151D] border border-white/10 hover:border-amber-500/40 flex items-center justify-between gap-3 transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">
                {isEn ? "PDF Conversion & Compression?" : "Konversi & Kompres PDF?"}
              </div>
              <div className="text-[11px] text-slate-400">
                {isEn
                  ? "Available in PDF Tools Suite (Image to PDF, PDF to Image, Compress, Protect)."
                  : "Tersedia di PDF Tools Suite (Image to PDF, PDF to Image, Kompres, Protect)."}
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />
        </CleanLink>
      </div>

      <ToolAnalyticsBar tool="convert" />
    </div>
  );
}
