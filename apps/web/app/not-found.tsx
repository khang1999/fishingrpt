import type { Metadata } from "next";
import Link from "next/link";

import { ProsePage } from "@/components/shell/ProsePage";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <ProsePage title="Page not found">
      <p>There is no page at this address. The location may have moved, or the link may be mistyped.</p>
      <p>
        Search for a fishing location, or browse them on the{" "}
        <Link href="/explore/" className="text-accent underline underline-offset-2">
          Explore page
        </Link>{" "}
        or the{" "}
        <Link href="/map/" className="text-accent underline underline-offset-2">
          map
        </Link>
        .
      </p>
    </ProsePage>
  );
}
