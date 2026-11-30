import type { ReactNode } from "react";

export function ProsePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[680px] px-5 pb-20 pt-10 lg:px-10">
      <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
      <div className="mt-4 space-y-4 text-ink-secondary [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-ink">
        {children}
      </div>
    </div>
  );
}
