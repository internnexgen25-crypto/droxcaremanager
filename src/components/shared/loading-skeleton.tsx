import * as React from "react";
import { cn } from "@/lib/utils";

export function LoadingSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "shimmer-overlay relative overflow-hidden rounded-lg bg-muted/80 dark:bg-muted/50",
        className
      )}
    />
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <LoadingSkeleton key={i} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border bg-muted/40 px-4 py-3">
        <LoadingSkeleton className="h-4 w-48" />
      </div>
      <div className="divide-y divide-border/70">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="flex items-center gap-3">
              <LoadingSkeleton className="h-4 w-16" />
              <LoadingSkeleton className="h-4 w-56" />
            </div>
            <div className="flex items-center gap-2">
              <LoadingSkeleton className="h-5 w-20" />
              <LoadingSkeleton className="h-5 w-20" />
              <LoadingSkeleton className="h-4 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <LoadingSkeleton className="h-6 w-52" />
          <LoadingSkeleton className="h-4 w-72" />
        </div>
        <LoadingSkeleton className="h-9 w-32" />
      </div>
      <CardGridSkeleton count={4} />
      <div className="grid gap-4 xl:grid-cols-12">
        <LoadingSkeleton className="h-72 w-full rounded-xl xl:col-span-7" />
        <LoadingSkeleton className="h-72 w-full rounded-xl xl:col-span-5" />
      </div>
    </div>
  );
}
