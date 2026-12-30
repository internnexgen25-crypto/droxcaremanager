"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { BarChart3, Check, Megaphone, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChatMessageEffect, ChatPoll, ChatPollVote } from "@/types/database";

function renderInlineTokens(text: string, mine: boolean): React.ReactNode[] {
  // Tokenizes URLs, **bold**, *italic*, ~~strike~~, `code`, and @Mentions safely in React
  const regex =
    /(https?:\/\/[^\s<>()]+|`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*|@[A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${match.index}-${token.slice(0, 8)}`;

    if (token.startsWith("http://") || token.startsWith("https://")) {
      parts.push(
        <a
          key={key}
          href={token}
          target="_blank"
          rel="noreferrer"
          className={cn(
            "underline underline-offset-2 break-all font-medium",
            mine ? "text-white hover:text-white/85" : "text-[#2563EB] dark:text-sky-400"
          )}
        >
          {token}
        </a>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key}
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-[12px]",
            mine ? "bg-black/20 text-white" : "bg-muted text-foreground"
          )}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      parts.push(
        <del key={key} className="opacity-75">
          {token.slice(2, -2)}
        </del>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("@")) {
      parts.push(
        <span
          key={key}
          className={cn(
            "rounded px-1 font-semibold",
            mine ? "bg-white/20 text-white" : "bg-[#FFF2EA] text-[#C94500] dark:bg-[#FF5800]/25 dark:text-[#FFAC80]"
          )}
        >
          {token}
        </span>
      );
    } else {
      parts.push(token);
    }

    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

export function SmartFormattedMessage({
  text,
  mine,
}: {
  text: string;
  mine: boolean;
}) {
  // Split fenced ```code blocks``` first
  const blocks = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-1 text-sm leading-relaxed break-words">
      {blocks.map((block, bIdx) => {
        if (block.startsWith("```") && block.endsWith("```")) {
          const code = block.slice(3, -3).replace(/^\w+\n/, "");
          return (
            <pre
              key={bIdx}
              className={cn(
                "my-1 overflow-x-auto rounded-xl p-2.5 font-mono text-xs",
                mine
                  ? "bg-black/25 text-white"
                  : "border border-border bg-slate-950 text-slate-100"
              )}
            >
              <code>{code}</code>
            </pre>
          );
        }

        const lines = block.split("\n");
        return lines.map((line, lIdx) => {
          const bullet = line.match(/^[-*]\s+(.*)$/);
          const numbered = line.match(/^(\d+\.)\s+(.*)$/);
          if (bullet) {
            return (
              <div key={`${bIdx}-${lIdx}`} className="flex items-start gap-1.5 pl-1">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-75" />
                <span>{renderInlineTokens(bullet[1], mine)}</span>
              </div>
            );
          }
          if (numbered) {
            return (
              <div key={`${bIdx}-${lIdx}`} className="flex items-start gap-1.5 pl-1">
                <span className="font-mono text-xs font-bold opacity-85">{numbered[1]}</span>
                <span>{renderInlineTokens(numbered[2], mine)}</span>
              </div>
            );
          }
          return (
            <p key={`${bIdx}-${lIdx}`} className="min-h-[1.15em]">
              {renderInlineTokens(line, mine)}
            </p>
          );
        });
      })}
    </div>
  );
}

export function PollCard({
  poll,
  votes,
  currentUserId,
  mine,
  onVote,
}: {
  poll: ChatPoll;
  votes: ChatPollVote[];
  currentUserId: string;
  mine: boolean;
  onVote: (optionIndex: number) => Promise<void>;
}) {
  const totalVotes = votes.length;
  const options = Array.isArray(poll.options) ? poll.options : [];

  return (
    <div className="min-w-[235px] max-w-[300px] space-y-2 py-0.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider",
            mine ? "text-white/85" : "text-[#2563EB] dark:text-sky-400"
          )}
        >
          <BarChart3 className="h-3 w-3" />
          {poll.allow_multiple ? "Multi-choice Poll" : "Group Poll"}
        </span>
        <span className={cn("text-[10px]", mine ? "text-white/75" : "text-muted-foreground")}>
          {totalVotes} vote{totalVotes === 1 ? "" : "s"}
        </span>
      </div>

      <p className="text-sm font-bold leading-snug">{poll.question}</p>

      <div className="space-y-1.5">
        {options.map((opt, idx) => {
          const optVotes = votes.filter((v) => v.option_index === idx);
          const count = optVotes.length;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const votedByMe = optVotes.some((v) => v.user_id === currentUserId);

          return (
            <button
              key={idx}
              type="button"
              disabled={poll.is_closed}
              onClick={() => void onVote(idx)}
              className={cn(
                "relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-all",
                mine
                  ? votedByMe
                    ? "border-white bg-white/25 text-white"
                    : "border-white/25 bg-black/15 text-white hover:bg-white/15"
                  : votedByMe
                    ? "border-[#2563EB] bg-blue-50/70 text-foreground dark:bg-blue-950/40"
                    : "border-border bg-muted/40 text-foreground hover:bg-muted"
              )}
            >
              <span
                className={cn(
                  "pointer-events-none absolute inset-y-0 left-0 transition-all duration-300",
                  mine ? "bg-white/20" : "bg-[#2563EB]/15"
                )}
                style={{ width: `${pct}%` }}
              />
              <span className="relative z-10 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium">
                  {votedByMe && <Check className="h-3.5 w-3.5 shrink-0" />}
                  {opt}
                </span>
                <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums">
                  {pct}%
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MessageEffectWrapper({
  effect,
  isAnnouncement,
  children,
}: {
  effect?: ChatMessageEffect | string | null;
  isAnnouncement?: boolean;
  children: React.ReactNode;
}) {
  if (!effect && !isAnnouncement) return <>{children}</>;

  const eff = isAnnouncement ? "announcement" : effect;

  return (
    <motion.div
      initial={
        eff === "bounce"
          ? { scale: 0.85, y: 12 }
          : eff === "celebration" || eff === "confetti"
            ? { scale: 0.92, rotate: -1 }
            : { opacity: 0.85 }
      }
      animate={{ scale: 1, y: 0, rotate: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 18 }}
      className={cn(
        "relative",
        eff === "neon_glow" && "drop-shadow-[0_0_12px_rgba(59,130,246,0.55)]",
        eff === "announcement" && "ring-2 ring-amber-400/70 rounded-2xl"
      )}
    >
      {eff === "announcement" && (
        <div className="mb-1 flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
          <Megaphone className="h-3 w-3" />
          Official Announcement
        </div>
      )}
      {(eff === "sparkles" || eff === "confetti" || eff === "celebration" || eff === "heart_burst") && (
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.5, opacity: 0.95 }}
          animate={{ scale: [0.8, 1.3, 1], opacity: [1, 0.9, 0.7] }}
          transition={{ duration: 1.5 }}
          className="pointer-events-none absolute -right-2 -top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-card text-xs shadow-sm"
        >
          {eff === "heart_burst" ? "💖" : eff === "confetti" || eff === "celebration" ? "🎉" : <Sparkles className="h-3 w-3 text-amber-500" />}
        </motion.span>
      )}
      {children}
    </motion.div>
  );
}
