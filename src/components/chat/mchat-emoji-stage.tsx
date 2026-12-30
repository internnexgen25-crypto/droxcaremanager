"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

/**
 * Splits a string into grapheme clusters safely and detects if the message
 * consists strictly of 1 to 3 emojis (with optional whitespace).
 */
export function extractEmojiOnlySequence(text: string): string[] | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return null;

  let segments: string[] = [];
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
    segments = Array.from(seg.segment(trimmed))
      .map((s) => s.segment.trim())
      .filter(Boolean);
  } else {
    segments = Array.from(trimmed).filter((ch) => ch.trim().length > 0);
  }

  if (segments.length === 0 || segments.length > 3) return null;
  const emojiRe = /\p{Extended_Pictographic}/u;
  if (!segments.every((g) => emojiRe.test(g))) return null;
  return segments;
}

type EmojiMotionPreset =
  | "heart"
  | "laugh"
  | "fire"
  | "love"
  | "party"
  | "cry"
  | "clap"
  | "rocket"
  | "default";

function getEmojiPreset(emoji: string): EmojiMotionPreset {
  if (["❤️", "❤", "💖", "💗", "💓", "💕", "💘", "🧡", "💜", "💙"].includes(emoji)) {
    return "heart";
  }
  if (["😂", "🤣", "😹", "😆"].includes(emoji)) return "laugh";
  if (["🔥", "💥", "⚡"].includes(emoji)) return "fire";
  if (["😍", "🥰", "😘", "🤩"].includes(emoji)) return "love";
  if (["🥳", "🎉", "🎊", "🍾", "✨"].includes(emoji)) return "party";
  if (["😭", "😢", "🥹", "😿"].includes(emoji)) return "cry";
  if (["👏", "🙌", "🤝", "🙏"].includes(emoji)) return "clap";
  if (["🚀", "🛸"].includes(emoji)) return "rocket";
  return "default";
}

function SingleAnimatedEmoji({ emoji, large }: { emoji: string; large: boolean }) {
  const preset = getEmojiPreset(emoji);
  const [burstTick, setBurstTick] = React.useState(0);

  const anim = (() => {
    switch (preset) {
      case "heart":
        return {
          scale: [1, 1.18, 1, 1.12, 1],
          transition: { duration: 1.5, repeat: Infinity, repeatDelay: 0.9 },
        };
      case "laugh":
        return {
          rotate: [0, -10, 10, -8, 8, 0],
          y: [0, -5, 0, -3, 0],
          transition: { duration: 1.2, repeat: Infinity, repeatDelay: 1.4 },
        };
      case "fire":
        return {
          scale: [1, 1.12, 0.97, 1.1, 1],
          y: [0, -4, 0, -2, 0],
          transition: { duration: 1.1, repeat: Infinity, repeatDelay: 0.6 },
        };
      case "love":
        return {
          scale: [1, 1.14, 1],
          rotate: [0, 4, -4, 0],
          transition: { duration: 1.8, repeat: Infinity, repeatDelay: 0.8 },
        };
      case "party":
        return {
          rotate: [0, -14, 12, -8, 0],
          scale: [1, 1.16, 1],
          transition: { duration: 1.3, repeat: Infinity, repeatDelay: 1.2 },
        };
      case "cry":
        return {
          y: [0, 2, 0],
          rotate: [-3, 3, -3],
          transition: { duration: 1.5, repeat: Infinity, repeatDelay: 0.6 },
        };
      case "clap":
        return {
          scale: [1, 1.2, 0.95, 1.2, 1],
          transition: { duration: 0.9, repeat: Infinity, repeatDelay: 1.2 },
        };
      case "rocket":
        return {
          x: [0, 5, 0],
          y: [0, -7, 0],
          transition: { duration: 1.4, repeat: Infinity, repeatDelay: 0.9 },
        };
      default:
        return {
          scale: [1, 1.07, 1],
          transition: { duration: 2, repeat: Infinity, repeatDelay: 1.6 },
        };
    }
  })();

  return (
    <button
      type="button"
      onClick={() => setBurstTick((t) => t + 1)}
      title="Click to replay emoji effect"
      className="relative inline-flex select-none items-center justify-center focus:outline-none"
    >
      {/* Subtle aura halo behind expressive emojis */}
      {(preset === "heart" || preset === "love" || preset === "fire" || preset === "party") && (
        <motion.span
          aria-hidden="true"
          animate={{ scale: [0.85, 1.25, 0.85], opacity: [0.25, 0.5, 0.25] }}
          transition={{ duration: 2.2, repeat: Infinity }}
          className={cn(
            "pointer-events-none absolute inset-0 rounded-full blur-xl",
            preset === "fire"
              ? "bg-amber-500/40"
              : preset === "party"
                ? "bg-violet-500/40"
                : "bg-rose-500/35"
          )}
        />
      )}

      {/* Floating decorative particles for Heart / Love / Cry / Party / Rocket */}
      {(preset === "heart" || preset === "love") && (
        <motion.span
          key={`h-${burstTick}`}
          aria-hidden="true"
          initial={{ opacity: 0.9, y: 0, x: 4, scale: 0.6 }}
          animate={{ opacity: [0, 1, 0], y: -26, x: 14, scale: 1 }}
          transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.4 }}
          className="pointer-events-none absolute -top-1 right-0 text-sm"
        >
          💕
        </motion.span>
      )}
      {preset === "cry" && (
        <motion.span
          aria-hidden="true"
          animate={{ opacity: [0, 1, 0], y: [0, 18] }}
          transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 0.4 }}
          className="pointer-events-none absolute bottom-1 left-2 text-xs"
        >
          💧
        </motion.span>
      )}
      {preset === "party" && (
        <motion.span
          aria-hidden="true"
          animate={{ rotate: [0, 180, 360], scale: [0.8, 1.2, 0.8] }}
          transition={{ duration: 2.8, repeat: Infinity }}
          className="pointer-events-none absolute -right-2 -top-2 text-sm"
        >
          ✨
        </motion.span>
      )}

      <motion.span
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 360, damping: 18 }}
        className="relative z-10 inline-block"
      >
        <motion.span
          animate={anim}
          whileHover={{ scale: 1.18 }}
          whileTap={{ scale: 0.92 }}
          className={cn(
            "inline-block leading-none drop-shadow-md",
            large ? "text-[52px]" : "text-[38px]"
          )}
        >
          {emoji}
        </motion.span>
      </motion.span>
    </button>
  );
}

export function AnimatedEmojiMessage({ emojis }: { emojis: string[] }) {
  return (
    <div className="flex items-center gap-1.5 py-1">
      {emojis.map((em, idx) => (
        <SingleAnimatedEmoji key={`${em}-${idx}`} emoji={em} large={emojis.length === 1} />
      ))}
    </div>
  );
}

export function DoubleTapHeartOverlay({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ scale: 0.3, opacity: 0, y: 0 }}
          animate={{ scale: [0.5, 1.35, 1], opacity: [0, 1, 0], y: -28 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.65 }}
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center text-3xl drop-shadow-lg"
        >
          ❤️
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const EMOJI_CATEGORIES: { id: string; label: string; emojis: { ch: string; k: string }[] }[] = [
  {
    id: "smileys",
    label: "Smileys & Love",
    emojis: [
      { ch: "😂", k: "laugh joy lol" },
      { ch: "❤️", k: "heart love red" },
      { ch: "😍", k: "love heart eyes" },
      { ch: "🥰", k: "smiling hearts" },
      { ch: "😊", k: "smile happy" },
      { ch: "🤣", k: "rofl laugh" },
      { ch: "😭", k: "cry sad tears" },
      { ch: "🥹", k: "touched emotional" },
      { ch: "🤔", k: "think hmm" },
      { ch: "😎", k: "cool sunglasses" },
      { ch: "😅", k: "sweat grin" },
      { ch: "🤩", k: "star struck" },
    ],
  },
  {
    id: "celebration",
    label: "Celebration & Spark",
    emojis: [
      { ch: "🔥", k: "fire lit hot" },
      { ch: "🥳", k: "party celebrate" },
      { ch: "🎉", k: "tada party confetti" },
      { ch: "🚀", k: "rocket launch ship" },
      { ch: "💯", k: "100 perfect" },
      { ch: "✨", k: "sparkles magic" },
      { ch: "🏆", k: "trophy win" },
      { ch: "⚡", k: "fast bolt" },
      { ch: "🎊", k: "confetti ball" },
      { ch: "🌟", k: "star glow" },
    ],
  },
  {
    id: "work",
    label: "Gestures & Work",
    emojis: [
      { ch: "👍", k: "thumbs up ok yes" },
      { ch: "👏", k: "clap applause" },
      { ch: "🙏", k: "thanks please" },
      { ch: "🤝", k: "handshake deal" },
      { ch: "🙌", k: "raised hands" },
      { ch: "👀", k: "eyes looking" },
      { ch: "💡", k: "idea bulb" },
      { ch: "✅", k: "check done" },
      { ch: "📌", k: "pin note" },
      { ch: "📅", k: "calendar date" },
      { ch: "📝", k: "memo write" },
      { ch: "⏰", k: "alarm deadline time" },
    ],
  },
];

const RECENT_STORAGE_KEY = "mchat-recent-emojis";

export function MChatEmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [search, setSearch] = React.useState("");
  const [recent, setRecent] = React.useState<string[]>(() => [
    "❤️",
    "😂",
    "🔥",
    "👍",
    "🥳",
    "🚀",
    "👏",
    "✅",
  ]);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed) && parsed.length > 0) setRecent(parsed.slice(0, 8));
      }
    } catch {
      // ignore
    }
  }, []);

  function pickEmoji(ch: string) {
    onPick(ch);
    const next = [ch, ...recent.filter((r) => r !== ch)].slice(0, 8);
    setRecent(next);
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const q = search.trim().toLowerCase();

  return (
    <div className="w-72 space-y-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search emojis..."
          className="h-8 pl-8 text-xs"
        />
      </div>

      <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
        {!q && recent.length > 0 && (
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Frequently Used
            </p>
            <div className="grid grid-cols-8 gap-1">
              {recent.map((em) => (
                <button
                  key={`rec-${em}`}
                  type="button"
                  onClick={() => pickEmoji(em)}
                  className="rounded-lg p-1 text-lg transition-transform hover:scale-125 hover:bg-muted"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {EMOJI_CATEGORIES.map((cat) => {
          const items = cat.emojis.filter(
            (e) => !q || e.k.includes(q) || e.ch.includes(q)
          );
          if (items.length === 0) return null;
          return (
            <div key={cat.id}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {cat.label}
              </p>
              <div className="grid grid-cols-8 gap-1">
                {items.map((e) => (
                  <button
                    key={`${cat.id}-${e.ch}`}
                    type="button"
                    onClick={() => pickEmoji(e.ch)}
                    className="rounded-lg p-1 text-lg transition-transform hover:scale-125 hover:bg-muted"
                  >
                    {e.ch}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
