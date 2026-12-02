import type { Metadata } from "next";
import Link from "next/link";

import { ProsePage } from "@/components/shell/ProsePage";
import { pageMetadata } from "@/lib/seo/metadata";

const PRIVACY = {
  title: "Privacy",
  description:
    "How Fishing Report uses anonymous analytics, what it does not collect, and how to turn analytics off.",
  path: "/privacy/",
};

export const metadata: Metadata = pageMetadata(PRIVACY);

export default function PrivacyPage() {
  return (
    <ProsePage title="Privacy">
      <p>
        Fishing Report is a free forecast utility. It has no accounts, no advertising, and no requirement to register.
        Favorites, recently viewed locations, and display settings stay in this browser.
      </p>
      <h2>Location</h2>
      <p>
        The site asks for your location only when you choose Use my location. That position is kept in memory for the
        visit so nearby places can be sorted, and it is not stored or sent to analytics. Forecast pages use the public
        coordinates of the fishing location, not yours.
      </p>
      <h2>Analytics</h2>
      <p>
        On fishingrpt.com, anonymous analytics is on by default. You can turn it off at any time in Settings, and a
        browser privacy signal (Global Privacy Control or Do Not Track) keeps it off without any action from you. Local
        development, staging, and automated tests do not send events to the production projects.
      </p>
      <p>While analytics is on, the site uses two services:</p>
      <ul className="list-disc space-y-2 pl-5">
        <li>
          <a href="https://policies.google.com/privacy" className="text-accent underline underline-offset-2">
            Google Analytics 4
          </a>{" "}
          records page views, the fishing locations people open, how they arrived (search, direct, or referral), device
          type, and approximate geography. Advertising features and Google Signals are turned off.
        </li>
        <li>
          <a href="https://posthog.com/privacy" className="text-accent underline underline-offset-2">
            PostHog
          </a>{" "}
          records product events such as search, forecast dates, favorites, and sharing. Session replay, autocapture of
          clicks and form fields, and surveys are turned off. Visitors are anonymous; there is no profile tied to a
          name or email.
        </li>
      </ul>
      <p>
        Events use the public id and name of a fishing location. They do not include your GPS coordinates, the text you
        typed into search, or account information, because there are no accounts. Both providers receive the usual
        technical data a browser sends with a request, including IP address, which they use for coarse geography and
        then discard or truncate under their own policies.
      </p>
      <p>
        Analytics uses an anonymous identifier stored in this browser, and Google Analytics sets its own first-party
        cookies. Blocking the analytics scripts, turning Analytics off in Settings, or sending a privacy signal stops
        further events. The rest of the forecast still works.
      </p>
      <h2>What this site does not do</h2>
      <p>
        Fishing Report does not sell personal information, run ads, build a fingerprint, or record what you type.
        Forecast data comes from public sources described on the{" "}
        <Link href="/data-sources/" className="text-accent underline underline-offset-2">
          data sources
        </Link>{" "}
        page.
      </p>
    </ProsePage>
  );
}
