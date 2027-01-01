"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export const EASE_STANDARD = [0.22, 1, 0.36, 1] as const;

export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("drox-enter w-full", className)}>{children}</div>;
}

export function StaggerContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

export const InteractiveCard = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "rounded-xl border border-border bg-card text-card-foreground surface-elevated transition-[box-shadow,border-color] duration-150 hover:border-indigo-500/40",
      className
    )}
    {...props}
  >
    {children}
  </div>
));
InteractiveCard.displayName = "InteractiveCard";

export function AnimatedCounter({
  value,
  className,
}: {
  value: number;
  duration?: number;
  className?: string;
}) {
  return <span className={cn("tabular-nums", className)}>{value}</span>;
}

export function AnimatedProgressRing({
  value,
  size = 96,
  strokeWidth = 8,
  label,
  sublabel,
  colorFrom = "#4F46E5",
  colorTo = "#FF5800",
  className,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  colorFrom?: string;
  colorTo?: string;
  className?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const gradId = React.useId();

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colorFrom} />
            <stop offset="100%" stopColor={colorTo} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 450ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-semibold leading-none tabular-nums text-foreground">
          {label ?? `${clamped}%`}
        </span>
        {sublabel && (
          <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function SparklineSvg({
  points,
  stroke = "#4F46E5",
  className,
}: {
  points: number[];
  stroke?: string;
  className?: string;
}) {
  const safePoints = points.length >= 2 ? points : [0, 1, 1, 2];
  const max = Math.max(...safePoints, 1);
  const min = Math.min(...safePoints, 0);
  const span = Math.max(max - min, 1);
  const w = 88;
  const h = 28;

  const coords = safePoints.map((val, idx) => {
    const x = (idx / (safePoints.length - 1)) * w;
    const y = h - 3 - ((val - min) / span) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polyline = coords.join(" ");
  const areaPath = `M 0,${h} L ${coords.join(" L ")} L ${w},${h} Z`;
  const gradId = React.useId();

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-7 w-22 overflow-visible", className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
    </svg>
  );
}

export function SkeletonPulse({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "shimmer-overlay relative overflow-hidden rounded-xl bg-muted/80 dark:bg-muted/50",
        className
      )}
    />
  );
}

export function ScrollRevealSection({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return <div className={className}>{children}</div>;
}

export function WedgeEntrance({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return <div className={cn("drox-enter", className)}>{children}</div>;
}

export function TaskRowMotion({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
  index?: number;
}) {
  return (
    <tr className={cn("border-b border-border/70 transition-colors hover:bg-muted/45", className)}>
      {children}
    </tr>
  );
}

export function NotificationItemMotion({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
  layoutKey?: string;
}) {
  return <div className={className}>{children}</div>;
}
