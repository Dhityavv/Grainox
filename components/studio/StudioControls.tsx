"use client";

import { useState } from "react";
import {
  LayoutGrid,
  Sliders,
  SunMedium,
  Download,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from "lucide-react";
import type { RegionTarget, StudioAdjustments } from "@/lib/studio/image-document";
import {
  STUDIO_TEMPLATES,
  TEMPLATE_CATEGORIES,
  type StudioTemplate,
  type TemplateCategory,
} from "@/lib/studio/templates";
import { ATMOSPHERE_PRESETS } from "@/lib/studio/color-engine";
import { UPSCALE_MODELS, type UpscaleModelId } from "@/lib/studio/model-registry";
import type { ExportFormat } from "@/lib/studio/image-export";
import Button from "@/components/ui/Button";

type StudioTab = "templates" | "adjust" | "atmosphere" | "export";

interface StudioControlsProps {
  adjustments: StudioAdjustments;
  atmospherePresetId: string | null;
  activeTemplateId: string | null;
  targetRegion: RegionTarget;
  upscaleFactor: 1 | 2 | 4;
  upscaleModelId: UpscaleModelId | null;
  disabled: boolean;
  hasImage: boolean;
  isExporting: boolean;
  onAdjustmentChange: (key: keyof StudioAdjustments, value: number) => void;
  onApplyTemplate: (template: StudioTemplate) => void;
  onSelectAtmosphere: (id: string | null) => void;
  onSelectRegion: (region: RegionTarget) => void;
  onSelectUpscale: (factor: 1 | 2 | 4, modelId: UpscaleModelId | null) => void;
  onExport: (format: ExportFormat, quality: number) => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (val: number) => void;
}

function SliderRow({ label, value, min, max, disabled, onChange }: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300 font-medium">{label}</span>
        <span className="font-mono text-amber-400 font-semibold">{Math.round(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500 disabled:opacity-50"
      />
    </div>
  );
}

export default function StudioControls({
  adjustments,
  atmospherePresetId,
  activeTemplateId,
  targetRegion,
  upscaleFactor,
  upscaleModelId,
  disabled,
  hasImage,
  isExporting,
  onAdjustmentChange,
  onApplyTemplate,
  onSelectAtmosphere,
  onSelectRegion,
  onSelectUpscale,
  onExport,
}: StudioControlsProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>("templates");
  const [templateCat, setTemplateCat] = useState<TemplateCategory | "all">("all");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("image/png");
  const [exportQuality, setExportQuality] = useState(92);

  const filteredTemplates =
    templateCat === "all"
      ? STUDIO_TEMPLATES
      : STUDIO_TEMPLATES.filter((tpl) => tpl.category === templateCat);

  const tabs: { id: StudioTab; label: string; icon: any }[] = [
    { id: "templates", label: "Templates", icon: LayoutGrid },
    { id: "adjust", label: "Adjust", icon: Sliders },
    { id: "atmosphere", label: "AI & Mood", icon: SunMedium },
    { id: "export", label: "Export", icon: Download },
  ];

  return (
    <div className="rounded-2xl bg-[#11151D] border border-white/[0.12] flex flex-col h-full overflow-hidden">
      {/* Tab Bar */}
      <div className="grid grid-cols-4 border-b border-white/[0.08] bg-[#0B0E14] p-1 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all ${
                active
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="p-3.5 overflow-y-auto max-h-[480px] lg:max-h-[520px] space-y-3.5">
        {activeTab === "templates" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {TEMPLATE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setTemplateCat(cat.id)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-medium transition-all ${
                    templateCat === cat.id
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      : "bg-[#0B0E14] text-slate-400 border border-white/5 hover:text-white"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {filteredTemplates.map((tpl) => {
                const isSelected = activeTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={disabled || !hasImage}
                    onClick={() => onApplyTemplate(tpl)}
                    className={`text-left p-2.5 rounded-xl border transition-all flex items-start gap-2.5 ${
                      isSelected
                        ? "border-amber-400 bg-amber-500/10 ring-1 ring-amber-400/30"
                        : "border-white/[0.08] bg-[#0B0E14] hover:border-white/20"
                    } ${disabled || !hasImage ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    <div
                      className="w-10 h-10 rounded-lg shrink-0 border border-white/15 shadow-inner"
                      style={{ background: tpl.previewGradient }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white truncate">{tpl.name}</span>
                        {tpl.recommendedUpscale > 1 && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                            {tpl.recommendedUpscale}x AI
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                        {tpl.description}
                      </p>
                      <div className="text-[9px] font-mono text-slate-500 mt-1 truncate">
                        {tpl.expectedStages.join(" • ")}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "adjust" && (
          <div className="space-y-3">
            <SliderRow
              label="Enhancement Strength"
              value={adjustments.enhanceStrength}
              min={0}
              max={100}
              disabled={disabled || !hasImage}
              onChange={(v) => onAdjustmentChange("enhanceStrength", v)}
            />
            <SliderRow
              label="Denoise Strength"
              value={adjustments.denoiseStrength}
              min={0}
              max={100}
              disabled={disabled || !hasImage}
              onChange={(v) => onAdjustmentChange("denoiseStrength", v)}
            />
            <SliderRow
              label="Sharpness"
              value={adjustments.sharpness}
              min={0}
              max={100}
              disabled={disabled || !hasImage}
              onChange={(v) => onAdjustmentChange("sharpness", v)}
            />
            <div className="border-t border-white/[0.08] pt-2.5 space-y-2.5">
              <SliderRow
                label="Exposure"
                value={adjustments.exposure}
                min={-100}
                max={100}
                disabled={disabled || !hasImage}
                onChange={(v) => onAdjustmentChange("exposure", v)}
              />
              <SliderRow
                label="Contrast"
                value={adjustments.contrast}
                min={-100}
                max={100}
                disabled={disabled || !hasImage}
                onChange={(v) => onAdjustmentChange("contrast", v)}
              />
              <SliderRow
                label="Highlights"
                value={adjustments.highlights}
                min={-100}
                max={100}
                disabled={disabled || !hasImage}
                onChange={(v) => onAdjustmentChange("highlights", v)}
              />
              <SliderRow
                label="Shadows"
                value={adjustments.shadows}
                min={-100}
                max={100}
                disabled={disabled || !hasImage}
                onChange={(v) => onAdjustmentChange("shadows", v)}
              />
              <SliderRow
                label="Saturation"
                value={adjustments.saturation}
                min={-100}
                max={100}
                disabled={disabled || !hasImage}
                onChange={(v) => onAdjustmentChange("saturation", v)}
              />
              <SliderRow
                label="Temperature"
                value={adjustments.temperature}
                min={-100}
                max={100}
                disabled={disabled || !hasImage}
                onChange={(v) => onAdjustmentChange("temperature", v)}
              />
            </div>

            {/* Progressive Disclosure for Advanced Tone & Effects */}
            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="w-full flex items-center justify-between py-2 px-2.5 rounded-lg bg-[#0B0E14] border border-white/[0.08] text-xs font-semibold text-slate-300 hover:text-white"
            >
              <span>Advanced Tone & Effects</span>
              {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showAdvanced && (
              <div className="space-y-2.5 pt-1">
                <SliderRow
                  label="Vibrance"
                  value={adjustments.vibrance}
                  min={-100}
                  max={100}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("vibrance", v)}
                />
                <SliderRow
                  label="Tint"
                  value={adjustments.tint}
                  min={-100}
                  max={100}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("tint", v)}
                />
                <SliderRow
                  label="Gamma"
                  value={adjustments.gamma}
                  min={-50}
                  max={50}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("gamma", v)}
                />
                <SliderRow
                  label="Whites"
                  value={adjustments.whites}
                  min={-100}
                  max={100}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("whites", v)}
                />
                <SliderRow
                  label="Blacks"
                  value={adjustments.blacks}
                  min={-100}
                  max={100}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("blacks", v)}
                />
                <SliderRow
                  label="Vignette"
                  value={adjustments.vignette}
                  min={0}
                  max={100}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("vignette", v)}
                />
                <SliderRow
                  label="Bloom"
                  value={adjustments.bloom}
                  min={0}
                  max={100}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("bloom", v)}
                />
                <SliderRow
                  label="Film Grain"
                  value={adjustments.filmGrain}
                  min={0}
                  max={100}
                  disabled={disabled || !hasImage}
                  onChange={(v) => onAdjustmentChange("filmGrain", v)}
                />
              </div>
            )}
          </div>
        )}

        {activeTab === "atmosphere" && (
          <div className="space-y-4">
            {/* Localized Region Target */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200 block">
                Localized Target Region
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["full", "sky", "moon", "face", "subject", "background"] as const).map((reg) => (
                  <button
                    key={reg}
                    type="button"
                    disabled={disabled || !hasImage}
                    onClick={() => onSelectRegion(reg)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium capitalize border transition-all ${
                      targetRegion === reg
                        ? "border-amber-400 bg-amber-500/15 text-amber-300"
                        : "border-white/[0.08] bg-[#0B0E14] text-slate-400 hover:text-white"
                    } ${disabled || !hasImage ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {reg}
                  </button>
                ))}
              </div>
            </div>

            {/* AI Super-Resolution Stage */}
            <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Neural Super-Resolution Stage
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 4] as const).map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    disabled={disabled || !hasImage}
                    onClick={() =>
                      onSelectUpscale(
                        factor,
                        factor === 1 ? null : upscaleModelId || "realesr-general-x4v3"
                      )
                    }
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-all ${
                      upscaleFactor === factor
                        ? "border-amber-400 bg-amber-500/15 text-amber-300"
                        : "border-white/[0.08] bg-[#0B0E14] text-slate-400 hover:text-white"
                    } ${disabled || !hasImage ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {factor === 1 ? "Off (1x)" : `${factor}x AI`}
                  </button>
                ))}
              </div>
              {upscaleFactor > 1 && (
                <div className="space-y-1 pt-1">
                  {UPSCALE_MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={disabled || !hasImage}
                      onClick={() => onSelectUpscale(upscaleFactor, m.id)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between ${
                        upscaleModelId === m.id
                          ? "border-amber-400/60 bg-amber-500/10 text-white"
                          : "border-white/5 bg-[#0B0E14] text-slate-400 hover:text-white"
                      }`}
                    >
                      <span className="font-semibold">{m.shortName}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {(m.modelSizeBytes / (1024 * 1024)).toFixed(1)} MB
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Atmosphere Presets */}
            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-200">
                  Atmosphere Presets
                </label>
                {atmospherePresetId && (
                  <button
                    type="button"
                    onClick={() => onSelectAtmosphere(null)}
                    className="text-[10px] text-amber-400 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              <SliderRow
                label="Atmosphere Intensity"
                value={adjustments.atmosphereIntensity}
                min={0}
                max={100}
                disabled={disabled || !hasImage}
                onChange={(v) => onAdjustmentChange("atmosphereIntensity", v)}
              />

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {ATMOSPHERE_PRESETS.map((preset) => {
                  const active = atmospherePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={disabled || !hasImage}
                      onClick={() => onSelectAtmosphere(active ? null : preset.id)}
                      className={`p-2 rounded-xl border text-left transition-all ${
                        active
                          ? "border-amber-400 bg-amber-500/15"
                          : "border-white/[0.08] bg-[#0B0E14] hover:border-white/20"
                      } ${disabled || !hasImage ? "opacity-50 cursor-not-allowed" : ""}`}
                    >
                      <div
                        className="w-full h-4 rounded mb-1.5 border border-white/10"
                        style={{ background: preset.previewGradient }}
                      />
                      <div className="text-[11px] font-semibold text-white truncate">
                        {preset.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === "export" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200 block">Format</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "image/png", label: "PNG" },
                    { id: "image/jpeg", label: "JPEG" },
                    { id: "image/webp", label: "WEBP" },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className={`py-2 rounded-lg text-xs font-mono font-bold border transition-all ${
                      exportFormat === fmt.id
                        ? "border-amber-400 bg-amber-500/15 text-amber-300"
                        : "border-white/[0.08] bg-[#0B0E14] text-slate-400 hover:text-white"
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            {exportFormat !== "image/png" && (
              <SliderRow
                label="Export Quality (%)"
                value={exportQuality}
                min={50}
                max={100}
                disabled={false}
                onChange={setExportQuality}
              />
            )}

            <Button
              variant="primary"
              size="md"
              disabled={!hasImage || disabled || isExporting}
              isLoading={isExporting}
              onClick={() => onExport(exportFormat, exportQuality / 100)}
              leftIcon={<Download className="w-4 h-4" />}
              className="w-full justify-center h-11 text-xs font-bold"
            >
              {isExporting ? "Rendering Full Resolution..." : "Export High-Resolution Image"}
            </Button>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Exports run at full source resolution (or {upscaleFactor}x upscaled resolution if AI
              Super-Resolution is enabled), processed 100% locally in your browser.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
