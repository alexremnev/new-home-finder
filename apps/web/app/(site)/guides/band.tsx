import Link from "next/link";

import { GUIDES } from "@/lib/guides";

import { GuideCards } from "./cards";

/**
 * The guides, on the landing page.
 *
 * Three cards and a way through to the index. It sits between the plans and the
 * questions because that is where somebody who is not ready to start a trial
 * ends up: the next thing to offer them is not a louder button, it is something
 * worth reading.
 *
 * The cards are the same component the index draws, so a guide cannot look like
 * one thing here and another thing there. Everything below the fold is lazy —
 * see `GuideCard` — which is why three photos can be added to the landing page
 * without costing it anything on first paint.
 */
export function GuidesBand() {
  return (
    <section id="guides" className="band guides-band">
      <div className="band-head">
        <div>
          <p className="eyebrow">Guides</p>
          <h2>Renting in London, written down.</h2>
        </div>
        <p className="band-lede">
          <Link href="/guides">All guides</Link>
        </p>
      </div>

      <GuideCards guides={GUIDES} />
    </section>
  );
}
