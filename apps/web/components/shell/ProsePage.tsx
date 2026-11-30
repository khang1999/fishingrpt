import type { ReactNode } from "react";

export function ProsePage({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`mx-auto w-full px-5 pb-20 pt-10 lg:px-10 ${wide ? "max-w-[960px]" : "max-w-[680px]"}`}>
      <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
      <div className="mt-4 space-y-4 text-ink-secondary [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-ink">
        {children}
      </div>
    </div>
  );
}
