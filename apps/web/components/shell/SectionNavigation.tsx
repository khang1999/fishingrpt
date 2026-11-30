"use client";

import { useEffect, useState, type MouseEvent } from "react";

import { REPORT_SECTIONS, getActiveSection } from "@/lib/report-sections";
import { cn } from "@/lib/utils";

/** Px below the sticky header at which a section counts as reached. */
const ACTIVATION_OFFSET = 24;

export function SectionNavigation() {
  const [active, setActive] = useState<string>(REPORT_SECTIONS[0].id);

  useEffect(() => {
    let frame = 0;

    function measure() {
      frame = 0;
      const headerHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 56;
      const offsets = REPORT_SECTIONS.flatMap(({ id }) => {
        const el = document.getElementById(id);
        return el ? [{ id, top: el.getBoundingClientRect().top }] : [];
      });
      const root = document.documentElement;
      const atBottom = window.scrollY > 0 && window.innerHeight + window.scrollY >= root.scrollHeight - 2;
      const next = getActiveSection(offsets, headerHeight + ACTIVATION_OFFSET, atBottom);
      if (next) setActive(next);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  function goTo(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Next frame, so an enclosing mobile drawer has closed and released its scroll lock
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      target.focus({ preventScroll: true });
    });
    // Update the hash without adding a history entry per section jump
    window.history.replaceState(window.history.state, "", `#${id}`);
    setActive(id);
  }

  return (
    <nav aria-labelledby="section-nav-heading" className="mt-4 border-t border-rule pt-3">
      <h2
        id="section-nav-heading"
        className="px-2 pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted"
      >
        Forecast
      </h2>
      <ul>
        {REPORT_SECTIONS.map(({ id, label }) => {
          const isActive = active === id;
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                onClick={(event) => goTo(event, id)}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "block rounded-sm px-2 py-[5px] text-[13px]",
                  isActive
                    ? "nav-active bg-surface-sunken font-medium text-ink"
                    : "text-ink-secondary hover:bg-surface-sunken/60 hover:text-ink",
                )}
              >
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
