import * as React from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  badge,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/75 px-5 py-4 backdrop-blur-md surface-elevated sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {actions}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "enterprise-grid-pattern flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/90 bg-card/60 px-6 py-14 text-center backdrop-blur-sm",
        className
      )}
    >
      <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-border/80 bg-gradient-to-br from-[#2563EB]/15 via-[#7C3AED]/10 to-[#06B6D4]/15 p-3 text-[#2563EB] shadow-sm dark:text-sky-400">
        {icon}
      </div>
      <p className="mt-3.5 text-sm font-bold tracking-tight text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
