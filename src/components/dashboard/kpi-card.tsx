"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SparklineSvg } from "@/components/motion/motion-primitives";
import { cn } from "@/lib/utils";

export type KpiTone = "default" | "indigo" | "blue" | "orange" | "amber" | "rose" | "emerald" | "purple";

interface KpiCardProps {
  label: string;
  value: number;
  suffix?: string;
  hint: string;
  trend?: string;
  sparkline?: number[];
  icon: React.ReactNode;
  tone?: KpiTone;
  href?: string;
}

const TONE_ACCENT: Record<
  KpiTone,
  { iconWrap: string; badge: string; spark: string; valueClass?: string }
> = {
  default: {
    iconWrap: "bg-muted text-foreground",
    badge: "bg-muted text-muted-foreground",
    spark: "#64748B",
  },
  indigo: {
    iconWrap: "bg-[#F1F0FB] text-[#6965C9] dark:bg-[#6965C9]/20 dark:text-[#ABA8EE]",
    badge: "bg-[#F1F0FB] text-[#5551B3] dark:bg-[#6965C9]/25 dark:text-[#ABA8EE]",
    spark: "#6965C9",
  },
  blue: {
    iconWrap: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400",
    badge: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    spark: "#3B82F6",
  },
  orange: {
    iconWrap: "bg-[#FFF3ED] text-[#F47B45] dark:bg-[#F47B45]/15 dark:text-[#FAB798]",
    badge: "bg-[#FFF3ED] text-[#C85420] dark:bg-[#F47B45]/20 dark:text-[#FAB798]",
    spark: "#F47B45",
  },
  amber: {
    iconWrap: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
    badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    spark: "#F59E0B",
  },
  purple: {
    iconWrap: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400",
    badge: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
    spark: "#7C3AED",
  },
  emerald: {
    iconWrap: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
    badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    spark: "#10B981",
  },
  rose: {
    iconWrap: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400",
    badge: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    spark: "#EF4444",
    valueClass: "text-rose-600 dark:text-rose-400",
  },
};

export function KpiCard({
  label,
  value,
  suffix = "",
  hint,
  trend,
  sparkline,
  icon,
  tone = "default",
  href,
}: KpiCardProps) {
  const styles = TONE_ACCENT[tone];

  const card = (
    <div className="group flex h-full flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(32,33,43,0.03)] transition-[border-color,box-shadow] duration-150 hover:border-[#6965C9]/45 hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1">
            <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
            {href && (
              <ArrowUpRight
                className="h-3 w-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="flex items-baseline gap-2">
            <p
              className={cn(
                "text-2xl font-semibold tracking-tight tabular-nums text-foreground",
                styles.valueClass
              )}
            >
              {value}
              {suffix && <span className="ml-0.5 text-base font-medium">{suffix}</span>}
            </p>
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
                  styles.badge
                )}
              >
                {trend}
              </span>
            )}
          </div>
        </div>

        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
            styles.iconWrap
          )}
        >
          {icon}
        </div>
      </div>

      <div className="flex items-end justify-between gap-2">
        <p className="truncate text-[11px] text-muted-foreground">{hint}</p>
        {sparkline && sparkline.length >= 2 && (
          <SparklineSvg points={sparkline} stroke={styles.spark} className="shrink-0" />
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {card}
      </Link>
    );
  }

  return card;
}
