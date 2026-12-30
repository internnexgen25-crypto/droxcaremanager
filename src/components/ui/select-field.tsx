import * as React from "react";
import { cn } from "@/lib/utils";

export const SelectField = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-9 w-full rounded-xl border border-input/90 bg-background/80 px-3 py-1 text-sm text-foreground shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/25 focus-visible:border-[#2563EB] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#0D1424]/90",
      className
    )}
    {...props}
  />
));
SelectField.displayName = "SelectField";
