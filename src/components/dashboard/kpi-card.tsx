"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, TrendingUp } from "lucide-react";
import { AnimatedCounter, SparklineSvg } from "@/components/motion/motion-primitives";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: number;
  suffix?: string;
  hint: string;
  trend?: string;
  sparkline?: number[];
  icon: React.ReactNode;
  tone?: "default" | "indigo" | "amber" | "rose" | "emerald";
  href?: string;
}

const GRADIENT_CARD_STYLES: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "bg-gradient-to-br from-[#070B14] via-[#11192E] to-[#1E293B] text-white",
  indigo: "drox-kpi-gradient-1 text-white",
  amber: "drox-kpi-gradient-2 text-white",
  rose: "drox-kpi-gradient-3 text-white",
  emerald: "drox-kpi-gradient-4 text-white",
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
  const card = (
    <motion.div
      whileHover={{ y: -5, scale: 1.015 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: "spring", stiffness: 360, damping: 24 }}
      className={cn(
        "group relative h-full overflow-hidden rounded-2xl p-5 shadow-card ring-1 ring-inset ring-white/20 transition-shadow duration-200 hover:shadow-elevated",
        GRADIENT_CARD_STYLES[tone]
      )}
    >
      {/* Top specular highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
      />

      {/* Decorative Ambient Glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-125"
      />

      <div className="relative z-10 flex h-full flex-col justify-between gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[11px] font-bold uppercase tracking-[0.08em] text-white/85">
                {label}
              </p>
              {href && (
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-white opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <p className="text-3xl font-extrabold tracking-tight text-white">
                <AnimatedCounter value={value} />
                {suffix && <span className="ml-0.5 text-xl font-bold">{suffix}</span>}
              </p>
              {trend && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                  <TrendingUp className="h-2.5 w-2.5" />
                  {trend}
                </span>
              )}
            </div>
          </div>

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white backdrop-blur-md ring-1 ring-inset ring-white/25 transition-transform duration-200 group-hover:rotate-3 group-hover:scale-110">
            {icon}
          </div>
        </div>

        <div className="flex items-end justify-between gap-2">
          <p className="truncate text-xs font-medium text-white/85">{hint}</p>
          {sparkline && sparkline.length >= 2 && (
            <SparklineSvg points={sparkline} className="shrink-0 opacity-90" />
          )}
        </div>
      </div>
    </motion.div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {card}
      </Link>
    );
  }

  return card;
}
