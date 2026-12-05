import type { Metadata } from "next";
import Link from "next/link";

import { GUIDES, minutes } from "@/lib/guides";
import { SITE } from "@/lib/site";

import { GuideCards } from "./cards";
import { Trial } from "./trial";

const TITLE = "Renting in London, written down";
const SAY =
  "Practical guides to finding and renting a flat in London — what to " +
  "prepare, what to ask, which details decide whether you are happy a year " +
  "from now.";

export const metadata: Metadata = {
  title: "Guides to renting in London",
  description: SAY,
  alternates: { canonical: "/guides" },
  openGraph: {
    type: "website",
    url: `${SITE}/guides`,
    title: `${TITLE} — London Home Finder`,
    description: SAY,
  },
};

/**
 * The guides index.
 *
 * Nothing here touches the database, so unlike the landing page it is fully
 * static: the whole point of these pages is that they are cheap to serve and
 * cheap to crawl, and a `force-dynamic` index would render on every bot visit
 * for no gain.
 */
export default function Page() {
  // Told to a crawler in the shape it reads. A `Blog` with its posts listed is
  // what makes the three articles legible as a set rather than as three
  // unrelated pages that happen to share a path prefix, and the breadcrumb is
  // what puts "Guides" under the site name in a result instead of a raw url.
  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Blog",
        "@id": `${SITE}/guides#blog`,
        url: `${SITE}/guides`,
        name: TITLE,
        description: SAY,
        inLanguage: "en-GB",
        publisher: { "@id": `${SITE}/#website` },
        blogPost: GUIDES.map((guide) => ({
          "@type": "BlogPosting",
          "@id": `${SITE}/guides/${guide.slug}#post`,
          headline: guide.title,
          description: guide.summary,
          url: `${SITE}/guides/${guide.slug}`,
          datePublished: guide.published,
          dateModified: guide.updated,
          image: `${SITE}${guide.hero.src}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE}/guides` },
        ],
      },
    ],
  };

  const reading = GUIDES.reduce((total, guide) => total + minutes(guide), 0);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured) }}
      />

      {/* The same near-black band the landing page opens on, so arriving here
          from the nav does not feel like arriving at a different site. */}
      <section className="hero guides-hero">
        <div className="hero-inner">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Guides</span>
          </nav>

          <div className="hero-say">
            <p className="hero-badge">
              <span className="hero-pulse" aria-hidden="true" />
              <span>
                {GUIDES.length} guides · {reading} minutes of reading
              </span>
            </p>
            <h1>{TITLE}</h1>
            <p className="lede">{SAY}</p>
          </div>
        </div>
      </section>

      <section className="band guides-band">
        <div className="band-head">
          <div>
            <p className="eyebrow">All guides</p>
            <h2>Start with the one that matches your week.</h2>
          </div>
        </div>

        <GuideCards guides={GUIDES} eagerFirst={2} />
      </section>

      {/* One offer at the foot, and only one: somebody who has read to the
          bottom of an index of guides has shown what they are here for. */}
      <section className="band guides-cta-band">
        <div className="guides-cta">
          <div>
            <p className="eyebrow">While you read</p>
            <h2>Stop refreshing tabs.</h2>
            <p className="band-lede">
              Set a filter once and every new London listing that matches
              arrives in Telegram or WhatsApp within minutes of going live.
              Free to try, no card needed.
            </p>
          </div>
          <Trial />
        </div>
      </section>
    </>
  );
}
