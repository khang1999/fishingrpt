import { ChevronRight } from "lucide-react";
import Link from "next/link";

import type { Crumb } from "@/lib/catalog/hierarchy";

/** The last crumb is the current page and is not linked. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[13px] text-ink-secondary">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={crumb.path} className="flex items-center gap-1">
              {last ? (
                <span aria-current="page" className="text-ink">
                  {crumb.name}
                </span>
              ) : (
                <>
                  <Link href={crumb.path} className="rounded-sm hover:text-ink hover:underline">
                    {crumb.name}
                  </Link>
                  <ChevronRight aria-hidden className="size-3.5 text-ink-muted" />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
