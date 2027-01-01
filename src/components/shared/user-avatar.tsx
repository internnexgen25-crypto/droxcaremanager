"use client";

import * as React from "react";
import { cn, getInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const SIZE_CLASSES = {
  xs: "h-5 w-5 text-[9px]",
  sm: "h-6 w-6 text-[10px]",
  md: "h-8 w-8 text-xs",
  lg: "h-10 w-10 text-sm",
} as const;

export function UserAvatar({
  name,
  avatarUrl,
  size = "sm",
  statusColor,
  className,
}: {
  name: string | null | undefined;
  avatarUrl?: string | null;
  size?: keyof typeof SIZE_CLASSES;
  statusColor?: string;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar className={SIZE_CLASSES[size]}>
        {avatarUrl && <AvatarImage src={avatarUrl} alt={name ?? "User"} />}
        <AvatarFallback className="text-[inherit] font-semibold">
          {getInitials(name)}
        </AvatarFallback>
      </Avatar>
      {statusColor && (
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-card",
            statusColor
          )}
        />
      )}
    </span>
  );
}
