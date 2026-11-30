"use client";

import { useRef } from "react";

import { LocationSearch } from "@/components/search/LocationSearch";

import { useOverlay } from "./useOverlay";

/** Full-screen search for small screens. Results fill the view below the field. */
export function MobileSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay(open, onClose, panelRef);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Search locations"
      className="fixed inset-0 z-50 bg-surface md:hidden"
    >
      <LocationSearch
        inline
        autoFocus
        onNavigate={onClose}
        inlineAction={
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md px-2 py-2 text-sm font-medium text-ink-secondary hover:text-ink"
          >
            Cancel
          </button>
        }
      />
    </div>
  );
}
