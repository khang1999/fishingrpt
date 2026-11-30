import type { Crumb } from "@/lib/catalog/hierarchy";
import { spotPath } from "@/lib/catalog";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";
import type { Spot } from "@/lib/types";

type Thing = Record<string, unknown>;

const WEBSITE_ID = `${SITE_URL}/#website`;
const ORGANIZATION_ID = `${SITE_URL}/#organization`;

export function websiteSchema(): Thing {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE_NAME,
    url: absoluteUrl("/"),
    publisher: { "@id": ORGANIZATION_ID },
  };
}

export function organizationSchema(): Thing {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    url: absoluteUrl("/"),
    logo: absoluteUrl("/generated/logo.png"),
  };
}

export function breadcrumbSchema(crumbs: Crumb[]): Thing {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

interface PageInput {
  path: string;
  title: string;
  description: string;
}

function page(type: string, { path, title, description }: PageInput): Thing {
  return {
    "@type": type,
    "@id": `${absoluteUrl(path)}#webpage`,
    url: absoluteUrl(path),
    name: title,
    description,
    isPartOf: { "@id": WEBSITE_ID },
    inLanguage: "en-US",
  };
}

export function spotPageSchema(spot: Spot, input: Omit<PageInput, "path">, crumbs: Crumb[]): Thing {
  return {
    ...page("WebPage", { ...input, path: spotPath(spot) }),
    breadcrumb: breadcrumbSchema(crumbs),
    about: {
      "@type": "Place",
      name: spot.name,
      geo: { "@type": "GeoCoordinates", latitude: spot.coordinates.lat, longitude: spot.coordinates.lon },
      address: {
        "@type": "PostalAddress",
        addressLocality: spot.cityName,
        addressRegion: spot.stateCode,
        addressCountry: spot.countrySlug.toUpperCase(),
      },
    },
  };
}

export function collectionPageSchema(input: PageInput, crumbs: Crumb[], items: Crumb[]): Thing {
  return {
    ...page("CollectionPage", input),
    breadcrumb: breadcrumbSchema(crumbs),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((item, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: item.name,
        url: absoluteUrl(item.path),
      })),
    },
  };
}

export function aboutPageSchema(input: PageInput): Thing {
  return { ...page("AboutPage", input), about: { "@id": ORGANIZATION_ID } };
}

export function articleSchema(input: PageInput & { published: string; modified?: string }): Thing {
  return {
    ...page("WebPage", input),
    mainEntity: {
      "@type": "Article",
      headline: input.title,
      description: input.description,
      datePublished: input.published,
      dateModified: input.modified ?? input.published,
      author: { "@id": ORGANIZATION_ID },
      publisher: { "@id": ORGANIZATION_ID },
      mainEntityOfPage: { "@id": `${absoluteUrl(input.path)}#webpage` },
    },
  };
}

/** One JSON-LD document holding several linked entities. */
export function graph(...things: Thing[]): Thing {
  return { "@context": "https://schema.org", "@graph": things };
}

/** JSON for a script tag: "<" is escaped so content can never close the tag. */
export function serializeJsonLd(data: Thing): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
