import Link from "next/link";

import type { Guide } from "@/lib/guides";
import { minutes } from "@/lib/guides";

import { Shot } from "./prose";

/**
 * One guide as a card.
 *
 * The whole card is inside one link rather than having a link on the title and
 * another on the image: two links to the same place is two tab stops and two
 * entries in a screen reader's list of links, for one destination.
 *
 * `eager` is for the cards above the fold on /guides — the first two — so the
 * index page does not open on two grey rectangles.
 */
export function GuideCard({ guide, eager = false }: { guide: Guide; eager?: boolean }) {
  return (
    <Link href={`/guides/${guide.slug}`} className="guide-card">
      <div className="guide-card-shot">
        <Shot
          photo={guide.hero}
          sizes="(min-width: 64rem) 24rem, (min-width: 40rem) 45vw, 100vw"
          priority={eager}
        />
      </div>

      <div className="guide-card-body">
        {/* The reading time and nothing beside it. The category used to sit
            here as a chip; it is still carried in the data and still told to a
            crawler as `articleSection`, but on the card it was a label nobody
            had asked for a taxonomy of. */}
        <p className="guide-meta">
          <span className="guide-mins">{minutes(guide)} min read</span>
        </p>
        <h3>{guide.title}</h3>
        <p className="guide-card-say">{guide.summary}</p>
        <span className="guide-card-more" aria-hidden="true">
          Read the guide
          <svg viewBox="0 0 24 24" focusable="false">
            <path
              d="M5 12h14M13 6l6 6-6 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
    </Link>
  );
}

/** A row of cards, used by the index, the landing page and the foot of every
 *  article. One class, so three pages cannot drift apart. */
export function GuideCards({
  guides,
  eagerFirst = 0,
}: {
  guides: Guide[];
  eagerFirst?: number;
}) {
  return (
    <div className="guide-cards">
      {guides.map((guide, index) => (
        <GuideCard key={guide.slug} guide={guide} eager={index < eagerFirst} />
      ))}
    </div>
  );
}
