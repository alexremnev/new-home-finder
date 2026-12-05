import Link from "next/link";

import { whatsappReady } from "@/lib/chat-links";

import { TelegramMark, WhatsAppMark } from "../logos";

/**
 * The call to action at the foot of a guide, in both the messengers the site
 * actually delivers on.
 *
 * The WhatsApp button appears only when this deployment has both a number and
 * a sending account configured — the same test the header, the landing page and
 * the subscribe form all make, and for the same reason: a WhatsApp button on a
 * deployment with no WhatsApp number is a button `/api/subscribe` refuses.
 *
 * It had been Telegram only, which was a hard-coded answer to a question the
 * rest of the site asks properly.
 *
 * Both point at `/#start` rather than straight into a chat. A trial cannot
 * begin until an area has been chosen, so a button that opened Telegram would
 * drop somebody into a conversation with nothing to say — the form is the step
 * they are missing. The articles themselves link into the chat directly, where
 * the reader has already been told what it is for.
 */
export function Trial() {
  return (
    <div className="guide-trial">
      <Link href="/#start" className="cta cta-telegram">
        <TelegramMark />
        Start free trial
      </Link>
      {whatsappReady() && (
        <Link href="/#start" className="cta cta-whatsapp">
          <WhatsAppMark />
          Start free trial
        </Link>
      )}
    </div>
  );
}
