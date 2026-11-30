import Link from "next/link";

export interface DirectoryItem {
  href: string;
  name: string;
  detail?: string;
}

/** Flat rows of links with a muted detail on the right, in up to three columns on wide screens. */
export function DirectoryList({ items, columns = 2 }: { items: DirectoryItem[]; columns?: 1 | 2 | 3 }) {
  const grid = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 xl:grid-cols-3" }[columns];
  return (
    <ul className={`grid gap-x-10 border-t border-rule ${grid}`}>
      {items.map((item) => (
        <li key={item.href} className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5 text-sm">
          <Link href={item.href} className="min-w-0 truncate font-medium text-accent hover:underline">
            {item.name}
          </Link>
          {item.detail && <span className="shrink-0 text-[13px] text-ink-muted">{item.detail}</span>}
        </li>
      ))}
    </ul>
  );
}
