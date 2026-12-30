"use client";

import * as React from "react";
import {
  animate,
  AnimatePresence,
  motion,
  useInView,
  type HTMLMotionProps,
} from "framer-motion";
import { cn } from "@/lib/utils";

export const EASE_STANDARD = [0.22, 1, 0.36, 1] as const;

export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_STANDARD }}
      className={cn("w-full", className)}
    >
      {children}
    </motion.div>
  );
}

export function StaggerContainer({
  children,
  className,
  staggerDelay = 0.05,
}: {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12, scale: 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.34, ease: EASE_STANDARD },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export const InteractiveCard = React.forwardRef<
  HTMLDivElement,
  HTMLMotionProps<"div">
>(({ className, children, ...props }, ref) => (
  <motion.div
    ref={ref}
    whileHover={{ y: -3, scale: 1.004 }}
    whileTap={{ scale: 0.996 }}
    transition={{ type: "spring", stiffness: 360, damping: 24 }}
    className={cn(
      "rounded-2xl border border-border bg-card text-card-foreground surface-elevated transition-[box-shadow,border-color] duration-200 hover:shadow-elevated hover:border-[#2563EB]/40 dark:hover:border-[#38BDF8]/40",
      className
    )}
    {...props}
  >
    {children}
  </motion.div>
));
InteractiveCard.displayName = "InteractiveCard";

export function AnimatedCounter({
  value,
  duration = 0.85,
  className,
}: {
  value: number;
  duration?: number;
  className?: string;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const [display, setDisplay] = React.useState(0);

  React.useEffect(() => {
    if (!inView) return;
    const controls = animate(0, value, {
      duration,
      ease: EASE_STANDARD,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, duration, inView]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {display}
    </span>
  );
}

export function AnimatedProgressRing({
  value,
  size = 112,
  strokeWidth = 9,
  label,
  sublabel,
  colorFrom = "#2563EB",
  colorTo = "#06B6D4",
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
      <svg width={size} height={size} className="-rotate-90">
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
          className="text-muted/60"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.9, ease: EASE_STANDARD }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-extrabold leading-none tabular-nums text-foreground">
          {label ?? `${clamped}%`}
        </span>
        {sublabel && (
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function SparklineSvg({
  points,
  stroke = "#FFFFFF",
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
  const w = 96;
  const h = 32;

  const coords = safePoints.map((val, idx) => {
    const x = (idx / (safePoints.length - 1)) * w;
    const y = h - 4 - ((val - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polyline = coords.join(" ");
  const areaPath = `M 0,${h} L ${coords.join(" L ")} L ${w},${h} Z`;
  const gradId = React.useId();

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-8 w-24 overflow-visible", className)}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.38" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <motion.polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
        initial={{ pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.85, ease: EASE_STANDARD }}
      />
    </svg>
  );
}

export function SkeletonPulse({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "shimmer-overlay relative overflow-hidden rounded-2xl bg-muted/75 dark:bg-slate-800/65",
        className
      )}
    />
  );
}

export function ScrollRevealSection({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.36, delay, ease: EASE_STANDARD }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function WedgeEntrance({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -10, y: 6 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.38, delay, ease: EASE_STANDARD }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function TaskRowMotion({
  children,
  className,
  index = 0,
}: {
  children: React.ReactNode;
  className?: string;
  index?: number;
}) {
  return (
    <motion.tr
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.22,
        delay: Math.min(index * 0.025, 0.25),
        ease: EASE_STANDARD,
      }}
      className={cn(
        "border-b border-border/70 transition-colors hover:bg-accent/40 dark:hover:bg-slate-800/40",
        className
      )}
    >
      {children}
    </motion.tr>
  );
}

export function NotificationItemMotion({
  children,
  className,
  layoutKey,
}: {
  children: React.ReactNode;
  className?: string;
  layoutKey: string;
}) {
  return (
    <motion.div
      key={layoutKey}
      layout
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -10, height: 0 }}
      transition={{ duration: 0.22, ease: EASE_STANDARD }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export { AnimatePresence, motion };
