"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  CheckSquare,
  Clock,
  Kanban,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EASE_STANDARD } from "@/components/motion/motion-primitives";

const FEATURES = [
  {
    icon: CheckSquare,
    title: "Task Registry",
    desc: "Multi-assignee delegation, priorities, progress tracking, and automatic TASK codes.",
  },
  {
    icon: Kanban,
    title: "Kanban & Calendar",
    desc: "Drag-and-drop workflow boards paired with an IST-normalized monthly deadline schedule.",
  },
  {
    icon: BellRing,
    title: "Follow-ups & Alerts",
    desc: "Scheduled check-ins, employee responses, reminders, and overdue escalation queues.",
  },
  {
    icon: Users,
    title: "Team Capacity",
    desc: "Department directories and live workload tracking against weekly capacity hours.",
  },
  {
    icon: BarChart3,
    title: "Executive Reports",
    desc: "Interactive status & priority charts with one-click CSV, Excel, and PDF exports.",
  },
  {
    icon: ShieldCheck,
    title: "5-Tier RBAC",
    desc: "Server-enforced access control for Super Admin, Admin, Manager, Team Lead, and Member.",
  },
];

export function LandingHero({ configured }: { configured: boolean }) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8F9FA] text-[#121214] dark:bg-[#121214] dark:text-[#F8F9FA]">
      {/* Sticky glass header */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-white/80 backdrop-blur-md dark:bg-[#121214]/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/droxcare-logo.png"
              alt="Droxcare Manager Portal"
              width={168}
              height={56}
              className="h-10 w-auto object-contain rounded-lg bg-white px-2 py-1"
              priority
            />
          </Link>

          <div className="flex items-center gap-2.5">
            {configured ? (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/signup">
                    Get Started
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </>
            ) : (
              <Button asChild size="sm">
                <Link href="/setup">
                  Configure Supabase
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Hero section */}
      <section className="relative mx-auto grid max-w-6xl items-center gap-10 px-6 pb-16 pt-12 lg:grid-cols-12 lg:pt-20">
        <div className="space-y-6 lg:col-span-7">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_STANDARD }}
          >
            <Badge variant={configured ? "success" : "default"} className="px-3 py-1">
              <Sparkles className="h-3 w-3" />
              {configured
                ? "Supabase Connected · Ready for Login"
                : "Droxcare Manager Portal · Operations Hub"}
            </Badge>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_STANDARD }}
            className="text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-[#121214] dark:text-white sm:text-5xl lg:text-[54px]"
          >
            Run every initiative with{" "}
            <span className="text-[#FF5800]">speed</span> and precision.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.16, ease: EASE_STANDARD }}
            className="max-w-xl text-base leading-relaxed text-[#424242] dark:text-slate-300"
          >
            Droxcare&apos;s unified Manager Portal for delegating tasks, tracking
            projects, managing follow-ups, enforcing IST deadlines, and exporting
            executive reports — powered by Supabase Auth &amp; Row-Level Security.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.24, ease: EASE_STANDARD }}
            className="flex flex-wrap items-center gap-3 pt-1"
          >
            {configured ? (
              <>
                <Button asChild size="lg">
                  <Link href="/login">
                    Open Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/signup">Create Account</Link>
                </Button>
              </>
            ) : (
              <>
                <Button asChild size="lg">
                  <Link href="/setup">
                    Open Setup Guide
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/login">Preview Sign In</Link>
                </Button>
              </>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-[#424242] dark:text-[#FFAC80]/80"
          >
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#FF5800]" />
              Asia/Kolkata (IST) Ready
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FF5800]" />
              Row-Level Security Enforced
            </span>
          </motion.div>
        </div>

        {/* Animated Brand Showcase Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.14, ease: EASE_STANDARD }}
          className="relative lg:col-span-5"
        >
          <div className="drox-chamfer drox-orange-surface drox-wedge-pattern relative overflow-hidden p-8 text-white shadow-glow">
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
              className="relative z-10 flex flex-col gap-6"
            >
              <div className="inline-flex w-fit items-center rounded-xl bg-white px-4 py-2.5 shadow-elevated">
                <Image
                  src="/droxcare-logo.png"
                  alt="Droxcare Manager Portal Logo"
                  width={210}
                  height={70}
                  className="h-14 w-auto object-contain"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
                  Operational Stack
                </p>
                <p className="text-2xl font-bold tracking-tight">
                  14 Integrated Modules
                </p>
                <p className="text-xs leading-relaxed text-white/85">
                  Dashboard, Tasks, Kanban, Calendar, Projects, Follow-ups, Deadlines,
                  Team, Notes, Comments, Notifications, Reports, Users, and Settings.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {[
                  { label: "RBAC Tiers", value: "5" },
                  { label: "Timezone", value: "IST" },
                  { label: "Exports", value: "3" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg bg-[#121214]/25 px-3 py-2.5 backdrop-blur-sm border border-white/15"
                  >
                    <p className="text-lg font-bold leading-none">{stat.value}</p>
                    <p className="mt-1 text-[10px] font-medium text-white/80">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* Feature grid */}
      <section className="border-t border-border/70 bg-[#F4F5F7]/70 py-16 dark:bg-[#1B1319]/60">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#FF5800]">
                Built for Leadership &amp; Teams
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#121214] dark:text-white">
                Everything needed to execute with accountability
              </h2>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={feat.title}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.42,
                    delay: idx * 0.06,
                    ease: EASE_STANDARD,
                  }}
                  whileHover={{ y: -4 }}
                  className="drox-chamfer-sm group border border-border bg-white p-5 shadow-card transition-all hover:border-[#FF5800]/45 hover:shadow-elevated dark:bg-[#121214]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FFF2EA] text-[#FF5800] transition-colors group-hover:bg-[#FF5800] group-hover:text-white dark:bg-[#FF5800]/20 dark:text-[#FFAC80]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-bold text-[#121214] dark:text-white">
                    {feat.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#424242] dark:text-slate-300">
                    {feat.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t border-border/70 bg-[#121214] py-6 text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6">
          <span className="font-semibold text-white">
            Droxcare Manager Portal
          </span>
          <span>Color system: Droxcare Orange · Ink · Plum Black · Peach · Cloud · Snow</span>
        </div>
      </footer>
    </div>
  );
}
