"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useRef, type MouseEvent } from "react";

import { SidebarContent } from "./Sidebar";
import { useOverlay } from "./useOverlay";
import { Wordmark } from "@/components/brand/Wordmark";

/** Slide-out navigation for screens without the sidebar. Choosing any link closes it. */
export function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay(open, onClose, panelRef);

  if (!open) return null;

  function onClick(event: MouseEvent) {
    if ((event.target as HTMLElement).closest("a[href]")) onClose();
  }

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button
        type="button"
        aria-label="Close menu"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/30 motion-safe:animate-[fade-in_150ms_ease-out]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        onClick={onClick}
        className="absolute inset-y-0 left-0 flex w-[min(300px,85vw)] flex-col border-r border-rule bg-surface-muted motion-safe:animate-[drawer-in_180ms_ease-out]"
      >
        <div className="flex h-[var(--header-h)] shrink-0 items-center justify-between border-b border-rule pl-4 pr-2">
          <Link href="/" aria-label="Fishing Report home" className="rounded-sm">
            <Wordmark />
          </Link>
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            data-autofocus
            className="inline-flex size-9 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-sunken hover:text-ink"
          >
            <X aria-hidden className="size-[18px]" strokeWidth={1.75} />
          </button>
        </div>
        <SidebarContent settings="inline" />
      </div>
    </div>
  );
}
