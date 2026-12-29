import * as React from "react";
import { cn } from "@/lib/utils";

export const SelectField = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-9 w-full rounded-lg border border-input bg-white px-3 py-1 text-sm text-foreground shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5800]/25 focus-visible:border-[#FF5800] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#1B1319]",
      className
    )}
    {...props}
  />
));
SelectField.displayName = "SelectField";
