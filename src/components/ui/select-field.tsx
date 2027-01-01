import * as React from "react";
import { cn } from "@/lib/utils";

export const SelectField = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-9 w-full rounded-[10px] border border-input bg-background px-2.5 py-1 text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6965C9]/20 focus-visible:border-[#6965C9] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-card",
      className
    )}
    {...props}
  />
));
SelectField.displayName = "SelectField";
