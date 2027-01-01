import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap",
  {
    variants: {
      variant: {
        default:
          "bg-[#FFF3ED] text-[#C85420] border border-[#F47B45]/35 dark:bg-[#F47B45]/15 dark:text-[#FAB798] dark:border-[#F47B45]/35",
        navy: "bg-[#20212B] text-white dark:bg-[#6965C9] dark:text-white",
        orange: "bg-[#F47B45] text-white",
        indigo:
          "bg-[#F1F0FB] text-[#5551B3] border border-[#6965C9]/25 dark:bg-[#6965C9]/20 dark:text-[#ABA8EE] dark:border-[#6965C9]/40",
        blue:
          "bg-blue-50 text-blue-700 border border-blue-200/80 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/50",
        purple:
          "bg-violet-50 text-violet-700 border border-violet-200/80 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/50",
        secondary:
          "bg-secondary text-secondary-foreground border border-border",
        success:
          "bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
        warning:
          "bg-amber-50 text-amber-800 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50",
        destructive:
          "bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50",
        outline: "border border-border text-foreground bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
