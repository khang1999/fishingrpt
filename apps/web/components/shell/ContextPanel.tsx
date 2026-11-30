"use client";

import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery";

interface PanelContent {
  title: string;
  body: ReactNode;
  /** Runs when the panel closes for any reason, so its owner can clear related state. */
  onClose?: () => void;
}

interface ContextPanelValue {
  panel: PanelContent | null;
  open: (panel: PanelContent) => void;
  close: () => void;
}

const ContextPanelContext = createContext<ContextPanelValue | null>(null);

export function ContextPanelProvider({ children }: { children: ReactNode }) {
  const [panel, setPanel] = useState<PanelContent | null>(null);
  const current = useRef<PanelContent | null>(null);
  // Replacing the content is not closing the panel, so onClose is not called
  const open = useCallback((next: PanelContent) => {
    current.current = next;
    setPanel(next);
  }, []);
  const close = useCallback(() => {
    const closing = current.current;
    current.current = null;
    setPanel(null);
    closing?.onClose?.();
  }, []);
  const value = useMemo(() => ({ panel, open, close }), [panel, open, close]);
  return <ContextPanelContext.Provider value={value}>{children}</ContextPanelContext.Provider>;
}

export function useContextPanel() {
  const value = useContext(ContextPanelContext);
  if (!value) throw new Error("useContextPanel must be used inside ContextPanelProvider");
  return value;
}

/** Right-side panel (bottom sheet on small screens) for event details, source info and comparisons. Closed by default. */
export function ContextPanel() {
  const { panel, close } = useContextPanel();
  // Below the desktop breakpoint the panel becomes a bottom sheet
  const desktop = useMediaQuery(DESKTOP_QUERY, true);

  useEffect(() => {
    if (!panel) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panel, close]);

  if (!panel) return null;

  const header = (
    <div className="flex h-11 shrink-0 items-center justify-between border-b border-rule pl-4 pr-2">
      <h2 id="context-panel-title" className="text-sm font-semibold text-ink">
        {panel.title}
      </h2>
      <button
        type="button"
        aria-label="Close panel"
        onClick={close}
        className="inline-flex size-8 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-sunken hover:text-ink"
      >
        <X aria-hidden className="size-4" strokeWidth={1.75} />
      </button>
    </div>
  );

  if (!desktop) {
    return (
      <section
        aria-labelledby="context-panel-title"
        className="fixed inset-x-0 bottom-0 z-30 flex max-h-[60dvh] flex-col rounded-t-lg border-t border-rule-strong bg-surface shadow-[0_-6px_20px_rgba(0,0,0,0.08)] motion-safe:animate-[sheet-in_180ms_ease-out]"
      >
        {header}
        <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{panel.body}</div>
      </section>
    );
  }

  return (
    <aside
      aria-labelledby="context-panel-title"
      className="sticky top-[var(--header-h)] flex h-[calc(100dvh-var(--header-h))] w-[var(--panel-w)] shrink-0 flex-col border-l border-rule bg-surface"
    >
      {header}
      <div className="flex-1 overflow-y-auto p-4">{panel.body}</div>
    </aside>
  );
}
