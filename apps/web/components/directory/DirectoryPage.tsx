import type { ReactNode } from "react";

import type { Crumb } from "@/lib/catalog/hierarchy";

import { Breadcrumbs } from "./Breadcrumbs";

export function DirectoryPage({
  crumbs,
  title,
  intro,
  children,
}: {
  crumbs: Crumb[];
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto w-full max-w-[1080px] px-5 pb-24 pt-6 md:px-8 xl:px-12">
      <Breadcrumbs crumbs={crumbs} />
      <h1 className="mt-4 text-[24px] font-semibold leading-tight tracking-tight text-ink md:text-[28px]">{title}</h1>
      <p className="mt-2 max-w-[680px] text-sm leading-relaxed text-ink-secondary">{intro}</p>
      {children}
    </article>
  );
}

export function DirectorySection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
