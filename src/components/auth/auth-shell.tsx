"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  Clock,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Workflow,
} from "lucide-react";
import { DroxcareLogo } from "@/components/brand/droxcare-logo";
import { EASE_STANDARD } from "@/components/motion/motion-primitives";
import { FormAlert } from "@/components/auth/form-alert";

interface AuthShellProps {
  title: string;
  description: string;
  supabaseConfigured: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "5-Tier RBAC Security",
    description: "Server-enforced access control backed by Supabase Auth & RLS.",
  },
  {
    icon: Workflow,
    title: "14 Integrated Modules",
    description: "Tasks, Kanban, Calendar, Projects, Follow-ups, Reports & Email Ops.",
  },
  {
    icon: Clock,
    title: "IST-Normalized Deadlines",
    description: "Automatic escalations & reminders tuned to Asia/Kolkata hours.",
  },
];

const PREVIEW_BARS = [
  { label: "Urgent", color: "#DC2626", width: "42%" },
  { label: "High", color: "#FF5800", width: "78%" },
  { label: "Medium", color: "#D97706", width: "61%" },
  { label: "Low", color: "#0D9488", width: "54%" },
];

export function AuthShell({
  title,
  description,
  supabaseConfigured,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="drox-dark-surface relative flex min-h-screen w-full flex-col overflow-hidden text-slate-100">
      {/* Full-bleed subtle geometric wedge texture */}
      <div
        aria-hidden="true"
        className="drox-wedge-pattern pointer-events-none absolute inset-0 opacity-30"
      />

      {/* Animated ambient orange & peach glows spanning the entire viewport */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.22, 0.42, 0.22], scale: [1, 1.1, 1] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -left-24 -top-20 h-[420px] w-[420px] rounded-full bg-[#FF5800]/30 blur-[110px]"
      />
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.16, 0.32, 0.16], scale: [1, 1.08, 1] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -bottom-28 -right-24 h-[460px] w-[460px] rounded-full bg-[#FFAC80]/20 blur-[120px]"
      />

      {/* Large drifting background Droxcare wedge mark */}
      <motion.div
        aria-hidden="true"
        animate={{ y: [0, -18, 0], rotate: [8, 12, 8] }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 opacity-[0.045]"
      >
        <svg viewBox="0 0 100 100" fill="none" className="h-full w-full">
          <path d="M2 2H68L98 32V68L68 98V32H34L2 2Z" fill="#FF5800" />
          <path d="M2 32H34V68H48L68 98H2V32Z" fill="#FFAC80" />
        </svg>
      </motion.div>

      {/* Top Accent Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-10 h-[3px] w-full bg-gradient-to-r from-[#FF5800] via-[#FFAC80] to-[#FF5800]"
      />

      {/* Top Header */}
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6 sm:px-8">
        <Link
          href="/"
          className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5800]"
        >
          <DroxcareLogo tone="light" subtitle="Manager Portal" />
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FFAC80] backdrop-blur-md">
          <Sparkles className="h-3 w-3 text-[#FF5800]" />
          Droxcare Manager Portal
        </span>
      </header>

      {/* Centered Two-Column Content over Full Background */}
      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 py-8 sm:px-8 lg:grid-cols-12 lg:gap-14">
        {/* Left Brand Showcase */}
        <section className="hidden space-y-6 lg:col-span-6 lg:block">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_STANDARD }}
            className="space-y-3"
          >
            <h2 className="text-4xl font-bold leading-[1.1] tracking-[-0.03em] text-white xl:text-[44px]">
              One command center for{" "}
              <span className="text-[#FF5800]">every team,</span> task &amp; deadline.
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-slate-300">
              Coordinate Droxcare initiatives, monitor priority risk in real time, and
              deliver branded executive email alerts from a single secure portal.
            </p>
          </motion.div>

          {/* Animated Glass Preview Widget */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.14, ease: EASE_STANDARD }}
            className="drox-chamfer-sm max-w-md rounded-xl border border-white/15 bg-white/[0.06] p-4 shadow-elevated backdrop-blur-md"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#FF5800]" />
                <span className="text-xs font-semibold text-white">
                  Priority Distribution Overview
                </span>
              </div>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                Live Sync
              </span>
            </div>

            <div className="space-y-2.5">
              {PREVIEW_BARS.map((bar, idx) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-[10px] font-medium text-slate-300">
                    <span>{bar.label}</span>
                    <span className="tabular-nums text-white/90">{bar.width}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: bar.width }}
                      transition={{
                        duration: 0.9,
                        delay: 0.3 + idx * 0.12,
                        ease: EASE_STANDARD,
                      }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: bar.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Compact Highlights */}
          <ul className="space-y-2.5 pt-1">
            {HIGHLIGHTS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.li
                  key={item.title}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.4,
                    delay: 0.28 + idx * 0.08,
                    ease: EASE_STANDARD,
                  }}
                  className="flex items-center gap-3 text-xs text-slate-300"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FF5800]/20 text-[#FFAC80] ring-1 ring-inset ring-[#FF5800]/40">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>
                    <strong className="font-semibold text-white">{item.title}</strong>
                    <span className="text-slate-400"> — {item.description}</span>
                  </span>
                </motion.li>
              );
            })}
          </ul>
        </section>

        {/* Right Elevated Sign-In Card */}
        <section className="mx-auto w-full max-w-[440px] lg:col-span-6 lg:ml-auto lg:mr-0">
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: EASE_STANDARD }}
            className="drox-chamfer relative overflow-hidden rounded-2xl border border-white/15 bg-white p-6 text-[#121214] shadow-[0_24px_80px_rgba(0,0,0,0.5)] dark:bg-[#1B1319] dark:text-slate-100 sm:p-8"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[4px] bg-gradient-to-r from-[#FF5800] via-[#FFAC80] to-[#FF5800]"
            />

            <div className="mb-5 space-y-2">
              <div className="mb-3 flex items-center justify-between">
                <Image
                  src="/droxcare-logo.png"
                  alt="Droxcare Manager Portal"
                  width={150}
                  height={50}
                  className="h-9 w-auto object-contain rounded-lg bg-white px-2 py-1"
                  priority
                />
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFAC80]/70 bg-[#FFF2EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#C94500] dark:border-[#FF5800]/40 dark:bg-[#FF5800]/20 dark:text-[#FFAC80]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FF5800] animate-pulse" />
                  {supabaseConfigured ? "Live & Ready" : "Setup Needed"}
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {title}
              </h1>
              <p className="text-sm text-muted-foreground">{description}</p>
            </div>

            {!supabaseConfigured && (
              <div className="mb-4">
                <FormAlert variant="warning" title="Supabase configuration required">
                  Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
                  <code className="font-mono">.env.local</code>, or view{" "}
                  <Link href="/setup" className="font-semibold underline underline-offset-2">
                    setup instructions
                  </Link>
                  .
                </FormAlert>
              </div>
            )}

            {children}

            {footer && (
              <div className="mt-5 border-t border-border pt-4 text-center text-sm text-muted-foreground">
                {footer}
              </div>
            )}
          </motion.div>
        </section>
      </main>

      {/* Subtle Bottom Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-6 py-4 text-xs text-slate-400 sm:px-8">
        <span>Droxcare Manager Portal</span>
        <span className="text-[#FFAC80]/90">Secured by Supabase Auth &amp; Row-Level Security</span>
      </footer>
    </div>
  );
}
