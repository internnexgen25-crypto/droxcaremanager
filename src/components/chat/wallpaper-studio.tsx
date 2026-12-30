"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  Check,
  Loader2,
  Paintbrush,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { WallpaperConfig } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/input";

export interface WallpaperPreset {
  id: string;
  name: string;
  category: "Gradients" | "Abstract" | "Dark & Space" | "Nature" | "Glass" | "Animated" | "Minimal";
  gradientStart: string;
  gradientEnd: string;
  pattern: NonNullable<WallpaperConfig["pattern"]>;
  effect: NonNullable<WallpaperConfig["effect"]>;
}

export const MCHAT_WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: "whatsapp_classic",
    name: "MChat Signature",
    category: "Minimal",
    gradientStart: "#EFEAE2",
    gradientEnd: "#E6DFD3",
    pattern: "dots",
    effect: "none",
  },
  {
    id: "electric_horizon",
    name: "Electric Horizon",
    category: "Gradients",
    gradientStart: "#EEF2FF",
    gradientEnd: "#E0E7FF",
    pattern: "topo",
    effect: "drift",
  },
  {
    id: "droxcare_ember",
    name: "Droxcare Ember",
    category: "Gradients",
    gradientStart: "#FFF5EE",
    gradientEnd: "#FFE5D4",
    pattern: "diagonal",
    effect: "orbs",
  },
  {
    id: "midnight_nebula",
    name: "Midnight Nebula",
    category: "Dark & Space",
    gradientStart: "#070B14",
    gradientEnd: "#17153B",
    pattern: "dots",
    effect: "starfield",
  },
  {
    id: "obsidian_glass",
    name: "Obsidian Glass",
    category: "Glass",
    gradientStart: "#0F172A",
    gradientEnd: "#1E1B4B",
    pattern: "grid",
    effect: "shimmer",
  },
  {
    id: "aurora_forest",
    name: "Aurora Forest",
    category: "Nature",
    gradientStart: "#ECFDF5",
    gradientEnd: "#CCFBF1",
    pattern: "topo",
    effect: "orbs",
  },
  {
    id: "ocean_abyss",
    name: "Ocean Abyss",
    category: "Nature",
    gradientStart: "#082F49",
    gradientEnd: "#0F172A",
    pattern: "topo",
    effect: "drift",
  },
  {
    id: "cyber_prism",
    name: "Cyber Prism",
    category: "Abstract",
    gradientStart: "#3B0764",
    gradientEnd: "#1E3A8A",
    pattern: "diagonal",
    effect: "orbs",
  },
];

export const DEFAULT_WALLPAPER_CONFIG: WallpaperConfig = {
  id: "whatsapp_classic",
  gradientStart: "#EFEAE2",
  gradientEnd: "#E6DFD3",
  pattern: "dots",
  opacity: 90,
  blur: 0,
  brightness: 100,
  effect: "none",
  customUrl: null,
};

export function MChatWallpaperLayer({
  config,
}: {
  config?: WallpaperConfig | null;
}) {
  const active = config && config.id ? { ...DEFAULT_WALLPAPER_CONFIG, ...config } : DEFAULT_WALLPAPER_CONFIG;

  const patternSvg =
    active.pattern === "dots"
      ? "radial-gradient(rgba(100,116,139,0.22) 1px, transparent 1px)"
      : active.pattern === "grid"
        ? "linear-gradient(to right, rgba(100,116,139,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.10) 1px, transparent 1px)"
        : active.pattern === "diagonal"
          ? "repeating-linear-gradient(45deg, rgba(100,116,139,0.07) 0px, rgba(100,116,139,0.07) 1px, transparent 1px, transparent 14px)"
          : active.pattern === "topo"
            ? "radial-gradient(circle at 20% 20%, rgba(124,58,237,0.12) 0, transparent 42%), radial-gradient(circle at 80% 80%, rgba(37,99,235,0.12) 0, transparent 44%)"
            : "none";

  const isDefaultClassic = active.id === "whatsapp_classic" && !active.customUrl;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Base Wallpaper Color / Gradient / Custom Image */}
      {active.customUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={active.customUrl}
          alt=""
          className="h-full w-full object-cover transition-all duration-300"
          style={{
            opacity: (active.opacity ?? 90) / 100,
            filter: `blur(${active.blur ?? 0}px) brightness(${active.brightness ?? 100}%)`,
          }}
        />
      ) : (
        <div
          className={cn(
            "h-full w-full transition-all duration-500",
            isDefaultClassic &&
              "bg-[#EFEAE2] dark:bg-[#0B141A]"
          )}
          style={
            isDefaultClassic
              ? {
                  opacity: (active.opacity ?? 90) / 100,
                  filter: `brightness(${active.brightness ?? 100}%)`,
                }
              : {
                  background: `linear-gradient(135deg, ${active.gradientStart} 0%, ${active.gradientEnd} 100%)`,
                  opacity: (active.opacity ?? 90) / 100,
                  filter: `blur(${active.blur ?? 0}px) brightness(${active.brightness ?? 100}%)`,
                }
          }
        />
      )}

      {/* Pattern Overlay */}
      {patternSvg !== "none" && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: patternSvg,
            backgroundSize:
              active.pattern === "dots"
                ? "18px 18px"
                : active.pattern === "grid"
                  ? "24px 24px"
                  : undefined,
          }}
        />
      )}

      {/* Tasteful GPU Animated Effects */}
      {active.effect === "orbs" && (
        <>
          <motion.div
            animate={{ x: [0, 22, 0], y: [0, -18, 0] }}
            transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -left-16 top-1/4 h-56 w-56 rounded-full bg-[#2563EB]/15 blur-3xl"
          />
          <motion.div
            animate={{ x: [0, -24, 0], y: [0, 20, 0] }}
            transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -right-16 bottom-1/4 h-60 w-60 rounded-full bg-[#7C3AED]/15 blur-3xl"
          />
        </>
      )}

      {active.effect === "starfield" && (
        <motion.div
          animate={{ opacity: [0.35, 0.7, 0.35] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.45)_1px,transparent_1px)] [background-size:32px_32px]"
        />
      )}

      {active.effect === "shimmer" && (
        <motion.div
          animate={{ opacity: [0.15, 0.32, 0.15] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute inset-0 bg-gradient-to-tr from-[#2563EB]/10 via-transparent to-[#FF5800]/10"
        />
      )}
    </div>
  );
}

export function WallpaperStudioDialog({
  open,
  onOpenChange,
  currentConfig,
  hasActiveConv,
  activeConvTitle,
  currentUserId,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  currentConfig: WallpaperConfig;
  hasActiveConv: boolean;
  activeConvTitle?: string;
  currentUserId: string;
  onApply: (config: WallpaperConfig, scope: "global" | "conversation") => Promise<void>;
}) {
  const [draft, setDraft] = React.useState<WallpaperConfig>(currentConfig);
  const [category, setCategory] = React.useState<string>("All");
  const [scope, setScope] = React.useState<"global" | "conversation">("global");
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setDraft({ ...DEFAULT_WALLPAPER_CONFIG, ...currentConfig });
    }
  }, [open, currentConfig]);

  async function handleCustomUpload(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Select a PNG, JPG, or WebP wallpaper image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Custom wallpaper must be under 5 MB.");
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    setUploading(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `wallpapers/${currentUserId}/${crypto.randomUUID()}-${safeName}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    setUploading(false);
    if (error) {
      toast.error(error.message || "Wallpaper upload failed.");
      return;
    }
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    setDraft((d) => ({ ...d, id: "custom", customUrl: data.publicUrl }));
    toast.success("Custom wallpaper uploaded!");
  }

  const categories = ["All", "Gradients", "Dark & Space", "Glass", "Nature", "Abstract", "Minimal"];
  const visiblePresets = MCHAT_WALLPAPER_PRESETS.filter(
    (p) => category === "All" || p.category === category
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Paintbrush className="h-4 w-4 text-[#FF5800]" />
            MChat Wallpaper Studio
          </DialogTitle>
          <DialogDescription>
            Craft custom gradients, ambient effects, patterns, or upload your own wallpaper.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 md:grid-cols-12">
          {/* Left: Controls & Presets */}
          <div className="space-y-4 md:col-span-7">
            <div className="flex flex-wrap gap-1">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    category === c
                      ? "bg-[#2563EB] text-white"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Preset Swatches */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {visiblePresets.map((p) => {
                const selected = draft.id === p.id && !draft.customUrl;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        id: p.id,
                        customUrl: null,
                        gradientStart: p.gradientStart,
                        gradientEnd: p.gradientEnd,
                        pattern: p.pattern,
                        effect: p.effect,
                      }))
                    }
                    className={cn(
                      "group relative overflow-hidden rounded-xl border p-1.5 text-left transition-all",
                      selected
                        ? "border-[#FF5800] ring-2 ring-[#FF5800]/30"
                        : "border-border hover:border-blue-500/40"
                    )}
                  >
                    <div
                      className="h-12 w-full rounded-lg"
                      style={{
                        background: `linear-gradient(135deg, ${p.gradientStart}, ${p.gradientEnd})`,
                      }}
                    />
                    <p className="mt-1 truncate text-[10px] font-semibold text-foreground">
                      {p.name}
                    </p>
                    {selected && (
                      <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF5800] text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Custom Upload + Reset */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleCustomUpload(f);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                Upload Image
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setDraft(DEFAULT_WALLPAPER_CONFIG)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            </div>

            {/* Fine-tuning Controls */}
            <div className="grid gap-3 rounded-xl border border-border p-3 text-xs sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Gradient Start / End</Label>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={draft.gradientStart || "#2563EB"}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, id: "custom_grad", customUrl: null, gradientStart: e.target.value }))
                    }
                    className="h-8 w-10 cursor-pointer rounded border border-border"
                  />
                  <input
                    type="color"
                    value={draft.gradientEnd || "#7C3AED"}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, id: "custom_grad", customUrl: null, gradientEnd: e.target.value }))
                    }
                    className="h-8 w-10 cursor-pointer rounded border border-border"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Pattern Overlay</Label>
                <select
                  value={draft.pattern || "dots"}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      pattern: e.target.value as WallpaperConfig["pattern"],
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-input bg-background px-2 text-xs"
                >
                  <option value="none">None</option>
                  <option value="dots">Dots Texture</option>
                  <option value="grid">Blueprint Grid</option>
                  <option value="topo">Ambient Contours</option>
                  <option value="diagonal">Diagonal Lines</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label>Animated Effect</Label>
                <select
                  value={draft.effect || "none"}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      effect: e.target.value as WallpaperConfig["effect"],
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-input bg-background px-2 text-xs"
                >
                  <option value="none">Static (Zero CPU)</option>
                  <option value="orbs">Floating Light Orbs</option>
                  <option value="starfield">Starfield Shimmer</option>
                  <option value="shimmer">Ambient Gradient Glow</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label>Opacity ({draft.opacity ?? 90}%)</Label>
                <input
                  type="range"
                  min={35}
                  max={100}
                  value={draft.opacity ?? 90}
                  onChange={(e) => setDraft((d) => ({ ...d, opacity: Number(e.target.value) }))}
                  className="w-full accent-[#FF5800]"
                />
              </div>

              <div className="space-y-1">
                <Label>Blur ({draft.blur ?? 0}px)</Label>
                <input
                  type="range"
                  min={0}
                  max={16}
                  value={draft.blur ?? 0}
                  onChange={(e) => setDraft((d) => ({ ...d, blur: Number(e.target.value) }))}
                  className="w-full accent-[#2563EB]"
                />
              </div>

              <div className="space-y-1">
                <Label>Brightness ({draft.brightness ?? 100}%)</Label>
                <input
                  type="range"
                  min={50}
                  max={125}
                  value={draft.brightness ?? 100}
                  onChange={(e) => setDraft((d) => ({ ...d, brightness: Number(e.target.value) }))}
                  className="w-full accent-[#7C3AED]"
                />
              </div>
            </div>
          </div>

          {/* Right: Live Preview */}
          <div className="flex flex-col space-y-3 md:col-span-5">
            <Label className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#FF5800]" />
              Live Preview
            </Label>
            <div className="relative flex flex-1 min-h-[260px] flex-col justify-between overflow-hidden rounded-2xl border border-border p-4 shadow-inner">
              <MChatWallpaperLayer config={draft} />
              <div className="relative z-10 space-y-2.5 text-xs">
                <div className="max-w-[82%] rounded-2xl rounded-bl-sm border border-border/60 bg-white/95 px-3 py-2 text-slate-900 shadow-sm dark:bg-[#1E2428]/95 dark:text-slate-100">
                  Morning! Review the Q1 milestone timeline?
                </div>
                <div className="ml-auto max-w-[82%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#2563EB] to-[#7C3AED] px-3 py-2 text-white shadow-sm">
                  Looks awesome! Shipping now 🚀
                </div>
              </div>
            </div>

            {hasActiveConv && (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted p-1 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setScope("global")}
                  className={cn(
                    "rounded-lg py-1.5",
                    scope === "global" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                  )}
                >
                  All Chats (Global)
                </button>
                <button
                  type="button"
                  onClick={() => setScope("conversation")}
                  className={cn(
                    "truncate rounded-lg px-2 py-1.5",
                    scope === "conversation"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground"
                  )}
                >
                  Only {activeConvTitle || "This Chat"}
                </button>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onApply(draft, scope);
              setSaving(false);
              onOpenChange(false);
            }}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Apply Wallpaper
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
