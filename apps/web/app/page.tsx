import type { Metadata } from "next";

import { HomeGate } from "@/components/discovery/HomeGate";
import { JsonLd } from "@/components/seo/JsonLd";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, pageMetadata } from "@/lib/seo/metadata";
import { graph, organizationSchema, websiteSchema } from "@/lib/seo/structured-data";

export const metadata: Metadata = pageMetadata({
  title: DEFAULT_TITLE,
  absolute: true,
  description: DEFAULT_DESCRIPTION,
  path: "/",
});

export default function HomePage() {
  return (
    <>
      <JsonLd data={graph(websiteSchema(), organizationSchema())} />
      <HomeGate />
    </>
  );
}
