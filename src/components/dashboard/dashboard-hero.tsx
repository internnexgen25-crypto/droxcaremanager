"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  Plus,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAccentTheme } from "@/components/providers/accent-theme-provider";
import { AnimatedProgressRing, EASE_STANDARD } from "@/components/motion/motion-primitives";
import { cn } from "@/lib/utils";

interface DashboardHeroProps {
  firstName: string;
  roleLabel: string;
  roleBadgeClass: string;
  departmentName?: string | null;
  dateLabel: string;
  completionRate: number;
  totalTasks: number;
  canCreateProjects: boolean;
}

function getIstGreeting(): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    const h = Number(hourStr);
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    return "Welcome back";
  }
}

export function DashboardHero({
  firstName,
  roleLabel,
  roleBadgeClass,
  departmentName,
  dateLabel,
  completionRate,
  totalTasks,
  canCreateProjects,
}: DashboardHeroProps) {
  const { preset } = useAccentTheme();
  const [greeting, setGreeting] = React.useState("Welcome back");

  React.useEffect(() => {
    setGreeting(getIstGreeting());
  }, []);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: EASE_STANDARD }}
      className="relative overflow-hidden rounded-3xl border border-white/10 p-6 text-white shadow-elevated sm:p-8"
      style={{
        background: `linear-gradient(125deg, #060913 0%, #0D1528 52%, ${preset.primary}44 100%)`,
      }}
    >
      {/* Subtle futuristic dot grid overlay */}
      <div
        aria-hidden="true"
        className="enterprise-grid-pattern pointer-events-none absolute inset-0 opacity-25"
      />

      {/* Ambient electric glow orbs (GPU transform/opacity only) */}
      <motion.div
        aria-hidden="true"
        animate={{ scale: [1, 1.14, 1], opacity: [0.35, 0.55, 0.35] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -right-14 -top-20 h-72 w-72 rounded-full blur-3xl"
        style={{ background: preset.gradient }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl"
      />

      <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-inset ring-white/20 backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              <Sparkles className="h-3 w-3" style={{ color: preset.secondary }} />
              Droxcare Command Center
            </span>
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                roleBadgeClass
              )}
            >
              {roleLabel}
            </span>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
            {greeting},{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: preset.gradient }}
            >
              {firstName}
            </span>
          </h1>
          <p className="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            {departmentName ? `${departmentName} · ` : ""}
            {dateLabel} (IST)
            {totalTasks > 0
              ? ` · ${completionRate}% overall completion across ${totalTasks} tracked deliverables`
              : " · Enterprise workspace primed for real-time execution"}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
            <Link
              href="/my-workspace"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold text-white backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/15"
            >
              <UserCheck className="h-4 w-4" style={{ color: preset.secondary }} />
              My Workspace
            </Link>
            <Link
              href="/calendar"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold text-white backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/15"
            >
              <Calendar className="h-4 w-4" style={{ color: preset.secondary }} />
              Timeline
            </Link>
            {canCreateProjects && (
              <Link
                href="/meetings"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold text-white backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white/15"
              >
                <Plus className="h-4 w-4" style={{ color: preset.secondary }} />
                Meeting
              </Link>
            )}
            <Link
              href="/tasks"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:brightness-110"
              style={{ background: preset.gradient }}
            >
              Open Tasks
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Live Telemetry Progress Ring */}
        <div className="hidden shrink-0 items-center gap-4 rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4 backdrop-blur-md shadow-inner sm:inline-flex">
          <AnimatedProgressRing
            value={completionRate}
            size={98}
            strokeWidth={8}
            colorFrom={preset.primary}
            colorTo={preset.secondary}
            label={`${completionRate}%`}
            sublabel="Health"
            className="[&_span]:text-white [&_span+span]:text-slate-300"
          />
          <div className="space-y-1 text-xs">
            <p className="font-bold text-white">Portfolio Velocity</p>
            <p className="text-slate-300">{totalTasks} active deliverables</p>
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 font-semibold hover:underline"
              style={{ color: preset.secondary }}
            >
              Deep Analytics <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* Animated Flowing Accent Line */}
      <div
        aria-hidden="true"
        className="drox-animated-gradient pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
      />
    </motion.section>
  );
}
