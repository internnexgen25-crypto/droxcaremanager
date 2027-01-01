import * as React from "react";
import { cn, PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { TaskPriority, TaskStatus } from "@/types/database";

const LINEAR_STATUS_STYLE: Record<TaskStatus, { pill: string; dot: string }> = {
  not_started: {
    pill: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700",
    dot: "bg-slate-400",
  },
  pending: {
    pill: "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
    dot: "bg-amber-500",
  },
  in_progress: {
    pill: "bg-[#F1F0FB] text-[#5551B3] border-[#6965C9]/25 dark:bg-[#6965C9]/20 dark:text-[#ABA8EE] dark:border-[#6965C9]/40",
    dot: "bg-[#6965C9]",
  },
  on_hold: {
    pill: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dot: "bg-slate-500",
  },
  under_review: {
    pill: "bg-[#FFF3ED] text-[#C85420] border-[#F47B45]/30 dark:bg-[#F47B45]/15 dark:text-[#FAB798] dark:border-[#F47B45]/35",
    dot: "bg-[#F47B45]",
  },
  completed: {
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
    dot: "bg-emerald-500",
  },
  cancelled: {
    pill: "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60",
    dot: "bg-rose-500",
  },
};

export function TaskStatusBadge({
  status,
  overdue = false,
  className,
}: {
  status: TaskStatus;
  overdue?: boolean;
  className?: string;
}) {
  if (overdue && status !== "completed" && status !== "cancelled") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 whitespace-nowrap dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300",
          className
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Overdue · {STATUS_META[status]?.label ?? status}
      </span>
    );
  }

  const meta = STATUS_META[status] ?? { label: status };
  const style = LINEAR_STATUS_STYLE[status] ?? LINEAR_STATUS_STYLE.pending;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        style.pill,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({
  priority,
  className,
}: {
  priority: TaskPriority;
  className?: string;
}) {
  const pMeta = PRIORITY_META[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        pMeta.badgeClass,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", pMeta.dotClass)} />
      {pMeta.label}
    </span>
  );
}
