/**
 * Where the two chats live, as urls.
 *
 * Split out of `plans` so that a page with no database work — the guides are
 * static files — can link to the bot without pulling the whole pool, the
 * queries and `pg` in behind it. `plans` re-exports both, so every existing
 * import path still resolves.
 *
 * Both read the environment and both may be null. That is the point: a
 * deployment with no `TELEGRAM_BOT_USERNAME` must not render a link to
 * `https://t.me/undefined`, and a deployment with no `WHATSAPP_NUMBER` has no
 * WhatsApp to offer. The caller decides what to draw instead.
 */

/**
 * The Telegram conversation, with nothing typed into it.
 *
 * No `?start=`, because that is a token and a reader arriving from an article
 * has none to carry: a `/start` on a connected account re-runs the sign-up,
 * which is not what "open the chat" should mean.
 */
export function botChat(): string | null {
  const bot = process.env.TELEGRAM_BOT_USERNAME;
  return bot ? `https://t.me/${bot}` : null;
}

/**
 * The WhatsApp conversation, likewise empty.
 *
 * A `?text=` here would put "Link my alerts: …" in the box of somebody who has
 * not linked anything yet.
 */
export function whatsappChat(): string | null {
  const number = (process.env.WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
  return number ? `https://wa.me/${number}` : null;
}

/**
 * The same test the landing page, the header and the subscribe form all make.
 *
 * Both halves are needed and for different reasons: `WHATSAPP_NUMBER` is the
 * number a button opens, `WA_PHONE_NUMBER_ID` is the account the worker sends
 * from. A button with only the first is a chat nobody is listening in.
 */
export function whatsappReady(): boolean {
  return Boolean(process.env.WHATSAPP_NUMBER && process.env.WA_PHONE_NUMBER_ID);
}
