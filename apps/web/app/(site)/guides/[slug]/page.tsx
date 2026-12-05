import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { contents, GUIDES, guideBySlug, minutes, relatedTo } from "@/lib/guides";
import { plain } from "@/lib/guides/inline";
import { SITE } from "@/lib/site";

import { GuideCards } from "../cards";
import { Prose, Shot } from "../prose";
import { Trial } from "../trial";

/**
 * Every guide, rendered at build time.
 *
 * With this present and no dynamic data anywhere below, each article is a
 * static file: nothing to render on a crawl, nothing to go wrong when the
 * database is busy, and a time to first byte a long article deserves.
 */
export function generateStaticParams() {
  return GUIDES.map((guide) => ({ slug: guide.slug }));
}

/** A slug that is not a guide is a 404, not a guide-shaped page with empty
 *  content — anything else would let a typo be indexed. */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) return {};

  const url = `${SITE}/guides/${guide.slug}`;
  return {
    title: guide.title,
    description: guide.summary,
    alternates: { canonical: `/guides/${guide.slug}` },
    openGraph: {
      type: "article",
      url,
      title: guide.title,
      description: guide.summary,
      publishedTime: guide.published,
      modifiedTime: guide.updated,
      // Spelled out rather than left to the file convention: the root
      // layout's opengraph-image is the product's card, and an article is
      // better unfurled as the photo it opens on.
      images: [
        {
          url: `${SITE}${guide.hero.src}`,
          width: guide.hero.width,
          height: guide.hero.height,
          alt: guide.hero.alt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: guide.title,
      description: guide.summary,
      images: [`${SITE}${guide.hero.src}`],
    },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  if (!guide) notFound();

  const url = `${SITE}/guides/${guide.slug}`;
  const toc = contents(guide);
  const related = relatedTo(guide);

  // Three things at once, because a guide is three things to a crawler: an
  // article with a date and an author, a page with a place in the site, and —
  // where it has one — a set of answered questions. The FAQ entries are the
  // ones drawn on the page below; Google's own guidance is that a FAQPage has
  // to be visible, and a second copy written for the crawler is the copy that
  // goes stale.
  const structured = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${url}#post`,
        headline: guide.title,
        description: guide.summary,
        url,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        datePublished: guide.published,
        dateModified: guide.updated,
        inLanguage: "en-GB",
        articleSection: guide.category,
        wordCount: minutes(guide) * 220,
        image: {
          "@type": "ImageObject",
          url: `${SITE}${guide.hero.src}`,
          width: guide.hero.width,
          height: guide.hero.height,
        },
        author: { "@type": "Organization", name: "London Home Finder", url: `${SITE}/` },
        publisher: { "@type": "Organization", name: "London Home Finder", url: `${SITE}/` },
        isPartOf: { "@id": `${SITE}/guides#blog` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE}/guides` },
          { "@type": "ListItem", position: 3, name: guide.title, item: url },
        ],
      },
      ...(guide.faq.length > 0
        ? [
            {
              "@type": "FAQPage",
              "@id": `${url}#faq`,
              mainEntity: guide.faq.map(({ q, a }) => ({
                "@type": "Question",
                name: plain(q),
                acceptedAnswer: { "@type": "Answer", text: plain(a) },
              })),
            },
          ]
        : []),
    ],
  };

  const updated = new Date(guide.updated);
  const when = updated.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <article className="guide">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structured) }}
      />

      <header className="hero guide-head">
        <div className="hero-inner">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href="/guides">Guides</Link>
            <span aria-hidden="true">/</span>
            {/* The title, matching the third entry of the BreadcrumbList above.
                It used to be the category, which was shorter but named a
                taxonomy the reader is no longer shown anywhere else. */}
            <span aria-current="page">{guide.title}</span>
          </nav>

          <div className="hero-say guide-say">
            <p className="guide-meta guide-meta-dark">
              <span className="guide-mins">{minutes(guide)} min read</span>
              <span className="guide-mins">
                Updated <time dateTime={guide.updated}>{when}</time>
              </span>
            </p>
            <h1>{guide.title}</h1>
            <p className="lede">{guide.summary}</p>
          </div>
        </div>
      </header>

      {/* Half in the dark band and half in the cream one. It is the one piece
          of decoration on the page and it earns its place by being the join:
          without it the hero ends on a hard edge halfway down a long read. */}
      <div className="guide-shot">
        <div className="guide-shot-inner">
          <Shot
            photo={guide.hero}
            sizes="(min-width: 80rem) 76rem, 100vw"
            priority
          />
        </div>
      </div>

      <div className="guide-body">
        {/* Sticky on a wide screen, static above the article on a narrow one.
            Rendered first in the markup either way, because on a phone a
            contents list is only useful before the article rather than after
            it. */}
        <aside className="guide-toc" aria-labelledby="toc-heading">
          <p className="eyebrow" id="toc-heading">
            On this page
          </p>
          <ol>
            {toc.map(({ id, text }) => (
              <li key={id}>
                <a href={`#${id}`}>{text}</a>
              </li>
            ))}
            {guide.faq.length > 0 && (
              <li>
                <a href="#questions">Frequently asked questions</a>
              </li>
            )}
          </ol>
        </aside>

        <div className="guide-text">
          {guide.intro.map((paragraph) => (
            <p key={paragraph} className="guide-intro">
              {paragraph}
            </p>
          ))}

          <Prose blocks={guide.body} />

          {guide.faq.length > 0 && (
            <section id="questions" className="guide-questions">
              <h2>Frequently asked questions</h2>
              <div className="faq-list">
                {guide.faq.map(({ q, a }) => (
                  <details key={q}>
                    <summary>
                      <span>{plain(q)}</span>
                      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path
                          d="M12 5v14M5 12h14"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </summary>
                    <p>{plain(a)}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <aside className="guide-offer">
            <p className="eyebrow">The part you can automate</p>
            <h2>Be the first call the agent takes.</h2>
            <p>
              Set your filter once and every new London listing that matches
              arrives in Telegram or WhatsApp within minutes of going live.
              Free to try, no card needed.
            </p>
            <Trial />
          </aside>
        </div>
      </div>

      {related.length > 0 && (
        <section className="band guides-band guide-more">
          <div className="band-head">
            <div>
              <p className="eyebrow">Keep reading</p>
              <h2>Next in the series.</h2>
            </div>
            <p className="band-lede">
              <Link href="/guides">All guides to renting in London</Link>
            </p>
          </div>
          <GuideCards guides={related} />
        </section>
      )}
    </article>
  );
}
