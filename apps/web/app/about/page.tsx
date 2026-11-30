import type { Metadata } from "next";

import { ProsePage } from "@/components/shell/ProsePage";

export const metadata: Metadata = {
  title: "About",
};

export default function AboutPage() {
  return (
    <ProsePage title="About Fishing Report">
      <p>
        Fishing Report brings tide predictions, solunar fishing times, wind and weather for a
        coastal location into one report, so you can plan a trip without switching between tools.
      </p>
      <p>
        It shows the underlying conditions and leaves the judgment to you. There are no fishing
        scores or ratings, and nothing is estimated when a source has no data.
      </p>
      <p>Fishing Report is free to use and does not require an account.</p>
    </ProsePage>
  );
}
