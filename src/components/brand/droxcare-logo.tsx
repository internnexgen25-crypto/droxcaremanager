"use client";

import * as React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Geometric Droxcare "D" wedge mark for collapsed sidebar and compact spots.
 */
export function DroxcareMark({
  className,
  animated = true,
}: {
  className?: string;
  animated?: boolean;
}) {
  const svg = (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-8 w-8 shrink-0", className)}
      aria-hidden="true"
    >
      <path d="M2 2H68L98 32V68L68 98V32H34L2 2Z" fill="#FF5800" />
      <path d="M2 32H34V68H48L68 98H2V32Z" fill="#FF5800" />
    </svg>
  );

  if (!animated) return svg;

  return (
    <motion.span
      whileHover={{ scale: 1.08, rotate: -2 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 420, damping: 22 }}
      className="inline-flex shrink-0"
    >
      {svg}
    </motion.span>
  );
}

/**
 * Properly cropped 3:1 Droxcare Manager Portal logo lockup (1538x512).
 * Renders cleanly on both dark sidebar/auth surfaces and light headers.
 */
export function DroxcareLogo({
  tone = "dark",
  compact = false,
  className,
}: {
  tone?: "dark" | "light";
  subtitle?: string;
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    return <DroxcareMark className={cn("h-8 w-8", className)} />;
  }

  return (
    <motion.span
      whileHover={{ scale: 1.02 }}
      transition={{ type: "spring", stiffness: 400, damping: 24 }}
      className={cn(
        "inline-flex items-center justify-center overflow-hidden rounded-xl",
        tone === "light"
          ? "bg-white px-3 py-1.5 shadow-sm ring-1 ring-white/25"
          : "bg-white px-2 py-1 dark:bg-white",
        className
      )}
    >
      <Image
        src="/droxcare-logo.png"
        alt="Droxcare Manager Portal"
        width={154}
        height={51}
        className="h-9 w-auto object-contain"
        priority
      />
    </motion.span>
  );
}
