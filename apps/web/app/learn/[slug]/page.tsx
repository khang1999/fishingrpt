import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ComponentType } from "react";

import { ArticleLayout } from "@/components/learn/ArticleLayout";
import HighTideLowTideAndSlackWater from "@/components/learn/articles/high-tide-low-tide-and-slack-water";
import HowToReadATideChart from "@/components/learn/articles/how-to-read-a-tide-chart";
import MajorAndMinorFishingTimes from "@/components/learn/articles/major-and-minor-fishing-times";
import { JsonLd } from "@/components/seo/JsonLd";
import { ARTICLES, articlePath, getArticle } from "@/lib/learn/articles";
import { pageMetadata } from "@/lib/seo/metadata";
import { articleSchema, breadcrumbSchema, graph } from "@/lib/seo/structured-data";

const BODIES: Record<string, ComponentType> = {
  "how-to-read-a-tide-chart": HowToReadATideChart,
  "major-and-minor-fishing-times": MajorAndMinorFishingTimes,
  "high-tide-low-tide-and-slack-water": HighTideLowTideAndSlackWater,
};

type PageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

// Drafts are built too, as noindex pages reachable only by URL in production, so editors can review them
export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

async function resolve(params: PageProps["params"]) {
  const { slug } = await params;
  const article = getArticle(slug);
  const Body = BODIES[slug];
  if (!article || !Body) notFound();
  return { article, Body };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { article } = await resolve(params);
  return pageMetadata({
    title: article.title,
    description: article.description,
    path: articlePath(article.slug),
    noindex: article.status === "draft",
  });
}

export default async function ArticlePage({ params }: PageProps) {
  const { article, Body } = await resolve(params);
  const path = articlePath(article.slug);
  return (
    <>
      <JsonLd
        data={graph(
          articleSchema({
            path,
            title: article.title,
            description: article.description,
            published: article.published,
            modified: article.updated,
          }),
          breadcrumbSchema([
            { name: "Learn", path: "/learn/" },
            { name: article.title, path },
          ]),
        )}
      />
      <ArticleLayout article={article}>
        <Body />
      </ArticleLayout>
    </>
  );
}
