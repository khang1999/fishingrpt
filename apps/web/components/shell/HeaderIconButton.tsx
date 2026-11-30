"use client";

import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface HeaderIconButtonProps extends Omit<ComponentProps<"button">, "children"> {
  label: string;
  icon: LucideIcon;
}

/** Icon-only header control with a tooltip. Extra props and the ref reach the button, so it can be a popover trigger. */
export function HeaderIconButton({
  label,
  icon: Icon,
  className,
  disabled = false,
  onClick,
  ...rest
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
            disabled ? "cursor-default opacity-45" : "hover:bg-surface-sunken hover:text-ink",
            "data-[state=open]:bg-surface-sunken data-[state=open]:text-ink",
            className,
          )}
          {...rest}
        >
          <Icon aria-hidden className="size-[18px]" strokeWidth={1.75} />
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
