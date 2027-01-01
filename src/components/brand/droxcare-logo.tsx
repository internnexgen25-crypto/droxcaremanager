"use client";

import * as React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Geometric Droxcare "D" wedge mark for compact spaces.
 */
export function DroxcareMark({
  className,
}: {
  className?: string;
  animated?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-8 w-8 shrink-0 transition-transform duration-150 hover:scale-105", className)}
      aria-hidden="true"
    >
      <path d="M2 2H68L98 32V68L68 98V32H34L2 2Z" fill="#FF5800" />
      <path d="M2 32H34V68H48L68 98H2V32Z" fill="#FF5800" />
    </svg>
  );
}

/**
 * Properly cropped 3:1 Droxcare Manager Portal logo lockup (1538x512).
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
    <span
      className={cn(
        "inline-flex items-center justify-center overflow-hidden rounded-lg transition-transform duration-150 hover:scale-[1.015]",
        tone === "light"
          ? "bg-white px-2.5 py-1 shadow-sm"
          : "bg-white px-2 py-1 dark:bg-white",
        className
      )}
    >
      <Image
        src="/droxcare-logo.png"
        alt="Droxcare Manager Portal"
        width={154}
        height={51}
        className="h-7 w-auto object-contain sm:h-8"
        priority
      />
    </span>
  );
}
