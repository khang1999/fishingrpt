import type { Metadata } from "next";
import Link from "next/link";

import { DirectoryPage } from "@/components/directory/DirectoryPage";
import { articlePath, listedArticles } from "@/lib/learn/articles";
import { pageMetadata } from "@/lib/seo/metadata";

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: "Learn: Tides, Fishing Times and Conditions",
    description:
      "Short guides to reading tide charts, solunar fishing times, slack water and the conditions on a fishing forecast.",
    path: "/learn/",
    // Stays out of search until it has published guides
    noindex: !listedArticles().some((a) => a.status === "published"),
  });
}

export default function LearnPage() {
  const articles = listedArticles();
  return (
    <DirectoryPage
      crumbs={[{ name: "Learn", path: "/learn/" }]}
      title="Learn"
      intro="Short guides to reading tides, fishing times and the conditions on a fishing forecast."
    >
      {articles.length === 0 ? (
        <p className="mt-8 text-sm text-ink-secondary">Guides are on the way.</p>
      ) : (
        <ul className="mt-8 border-t border-rule">
          {articles.map((a) => (
            <li key={a.slug} className="border-b border-rule py-4">
              <Link href={articlePath(a.slug)} className="text-base font-semibold text-accent hover:underline">
                {a.title}
              </Link>
              {a.status === "draft" && (
                <span className="ml-2 rounded-sm border border-rule-strong px-1.5 py-0.5 align-middle text-[11px] text-ink-secondary">
                  Draft
                </span>
              )}
              <p className="mt-1 max-w-[680px] text-sm leading-relaxed text-ink-secondary">{a.description}</p>
            </li>
          ))}
        </ul>
      )}
    </DirectoryPage>
  );
}
