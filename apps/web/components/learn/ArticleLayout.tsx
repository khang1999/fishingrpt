import Link from "next/link";
import type { ReactNode } from "react";

import { Breadcrumbs } from "@/components/directory/Breadcrumbs";
import { FEATURED_SPOT_ID, getSpot, spotPath } from "@/lib/catalog";
import { formatLocalDateLabel } from "@/lib/format/time";
import { articlePath, listedArticles, type ArticleMeta } from "@/lib/learn/articles";

export function ArticleLayout({ article, children }: { article: ArticleMeta; children: ReactNode }) {
  const related = listedArticles().filter((a) => a.slug !== article.slug);
  const featured = getSpot(FEATURED_SPOT_ID);

  return (
    <article className="mx-auto w-full max-w-[760px] px-5 pb-24 pt-6 md:px-8">
      <Breadcrumbs
        crumbs={[
          { name: "Learn", path: "/learn/" },
          { name: article.title, path: articlePath(article.slug) },
        ]}
      />
      {article.status === "draft" && (
        <p className="mt-4 border-l-2 border-warning pl-3 text-[13px] text-ink-secondary">
          Draft for review. This page is hidden from search engines and the sitemap until it is published.
        </p>
      )}
      <h1 className="mt-4 text-[26px] font-semibold leading-tight tracking-tight text-ink md:text-[30px]">
        {article.title}
      </h1>
      <p className="mt-3 text-base leading-relaxed text-ink-secondary">{article.description}</p>
      <p className="mt-3 text-xs text-ink-muted">
        {article.updated ? "Updated" : "Published"} {formatLocalDateLabel(article.updated ?? article.published, "long")}
      </p>

      <div className="mt-8 space-y-4 text-[15px] leading-7 text-ink-secondary [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_h2]:!mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_strong]:font-semibold [&_strong]:text-ink">
        {children}
      </div>

      {featured && (
        <p className="mt-10 border-t border-rule pt-5 text-sm">
          <Link href={spotPath(featured)} className="text-accent hover:underline">
            See it on a live report: {featured.name} tides and fishing times
          </Link>
        </p>
      )}

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-8">
          <h2 id="related-heading" className="text-sm font-semibold text-ink">
            More guides
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {related.map((a) => (
              <li key={a.slug}>
                <Link href={articlePath(a.slug)} className="text-accent hover:underline">
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
