"use client";

import type { LucideIcon } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface HeaderIconButtonProps {
  label: string;
  icon: LucideIcon;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}

export function HeaderIconButton({
  label,
  icon: Icon,
  onClick,
  disabled = false,
  className,
}: HeaderIconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* aria-disabled keeps the control focusable so its tooltip stays discoverable */}
        <button
          type="button"
          aria-label={label}
          aria-disabled={disabled || undefined}
          onClick={disabled ? undefined : onClick}
          className={cn(
            "inline-flex size-9 items-center justify-center rounded-md text-ink-secondary",
            disabled
              ? "cursor-default opacity-45"
              : "hover:bg-surface-sunken hover:text-ink",
            className,
          )}
        >
          <Icon aria-hidden className="size-[18px]" strokeWidth={1.75} />
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
