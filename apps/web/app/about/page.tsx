import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd } from "@/components/seo/JsonLd";
import { ProsePage } from "@/components/shell/ProsePage";
import { pageMetadata } from "@/lib/seo/metadata";
import { aboutPageSchema, graph, organizationSchema } from "@/lib/seo/structured-data";

const ABOUT = {
  title: "About",
  description: "Fishing Report combines tides, solunar fishing times, wind and weather for coastal fishing locations.",
  path: "/about/",
};

export const metadata: Metadata = pageMetadata(ABOUT);

export default function AboutPage() {
  return (
    <ProsePage title="About Fishing Report">
      <JsonLd data={graph(aboutPageSchema({ ...ABOUT, title: "About Fishing Report" }), organizationSchema())} />
      <p>
        Fishing Report brings tide predictions, solunar fishing times, wind and weather for a coastal fishing location
        into one report, so you can decide when and where to fish without switching between tools.
      </p>
      <p>
        It shows the underlying conditions and leaves the judgment to you. Fishing activity is a plain four-fish
        rating of how many documented factors line up (moving tide, dawn or dusk light and solunar periods). It is not
        a catch prediction, a probability or a safety rating, there are no &ldquo;best day&rdquo; labels, and nothing
        is estimated when a source has no data. See{" "}
        <Link href="/data-sources/" className="text-accent underline underline-offset-2">
          Data sources
        </Link>{" "}
        for where each measurement comes from.
      </p>
      <h2>Your data</h2>
      <p>
        Fishing Report does not have accounts. Favorites, recently viewed locations and settings are saved in your
        browser only. Your location is requested only when you choose Use my location, and it is not stored. Anonymous
        analytics, which you can turn off, are described in the{" "}
        <Link href="/privacy/" className="text-accent underline underline-offset-2">
          privacy policy
        </Link>
        .
      </p>
    </ProsePage>
  );
}
