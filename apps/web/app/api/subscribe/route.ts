import { NextResponse } from "next/server";

import { enforceLimits, InvalidForm, parseForm } from "@/lib/criteria";
import { transaction } from "@/lib/db";
import { saveEditedFilter } from "@/lib/editing";
import { criteriaSet } from "@/lib/messages";
import {
  botLink,
  enabledDistricts,
  newToken,
  paymentRef,
  signupPlan,
  START_TTL_MINUTES,
  trialDaysOn,
  whatsappChat,
  whatsappLink,
} from "@/lib/plans";
import { arrivalOf } from "@/lib/visits";
import { sendWhatsApp } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  let form: Record<string, unknown>;
  try {
    form = await readForm(request);
  } catch {
    return NextResponse.json({ error: "could not read the form" }, { status: 400 });
  }

  const districts = await enabledDistricts();
  if (!districts.length) {

    return NextResponse.json({ error: "no districts are being covered yet" }, { status: 503 });
  }

  const plan = await signupPlan();

  // The button they pressed. One search goes to one app, so there is one token
  // and one link — the other messenger is a separate search, filled in again.
  const channel = form.channel === "whatsapp" ? "whatsapp" : "telegram";
  // Both, because the form draws the button on both and the link is built from
  // WHATSAPP_NUMBER: one without the other would return a null url and surface
  // as "something went wrong".
  if (
    channel === "whatsapp" &&
    !(process.env.WA_PHONE_NUMBER_ID && process.env.WHATSAPP_NUMBER)
  ) {
    return NextResponse.json(
      { error: "WhatsApp is not switched on yet — please use Telegram" },
      { status: 400 },
    );
  }

  let criteria;
  try {
    criteria = enforceLimits(parseForm(form, districts), {
      maxDistricts: plan.max_districts,
    });
  } catch (error) {
    if (error instanceof InvalidForm) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }

  // `?e=` from the link a bot handed out: somebody changing a filter they
  // already have, on the messenger they are already on. Their search is saved
  // onto their own account and answered in the chat, rather than met with a
  // link asking them to connect WhatsApp and start a trial they had a
  // fortnight ago — see `saveEditedFilter` for why Telegram does not need this.
  //
  // A token that is no longer live falls through to the sign-up below, which is
  // the same page an expired `?e=` gets: a form that works, rather than an
  // error about a link they cannot do anything about.
  const editing = typeof form.edit === "string" && form.edit ? form.edit : null;
  if (editing && channel === "whatsapp") {
    const edited = await saveEditedFilter(editing, criteria, "whatsapp").catch(() => null);
    if (edited) {
      // The window is open by construction: they messaged the bot to get the
      // link this form was filled in from. Worth having and not worth failing
      // for — the receipt is the point of the message, and /current says the
      // same thing in the chat they are about to open.
      const said = await sendWhatsApp(
        edited.address,
        criteriaSet(criteria, edited.replaced),
        undefined,
        // Not a reply: they filled in a form on the site, and this arrives in
        // a chat they were not looking at. The meter keeps the two apart
        // because only one of them is a message we chose to send — see 0063.
        "receipt",
      ).catch(() => false);
      if (!said) {
        console.error("subscribe: filter saved but the WhatsApp receipt was not delivered");
      }

      return NextResponse.json({
        ok: true,
        updated: true,
        replaced: edited.replaced,
        channel,
        url: whatsappChat(),
      });
    }
    console.log("subscribe: edit token is not live — treating this as a sign-up");
  }

  const token = newToken();

  // Where this person came from, read before the transaction opens: it is a
  // second query of its own and it must not hold a write transaction open, and
  // the account is worth opening whatever it answers — see 0073. `arrivalOf`
  // swallows its own failures and returns nulls, which the admin shows as a
  // blank rather than as a guess.
  const from = await arrivalOf({
    address: request.headers.get("x-forwarded-for"),
    userAgent: request.headers.get("user-agent"),
    referer: request.headers.get("referer"),
    language: request.headers.get("accept-language"),
    // Set by the edge on Vercel and absent anywhere else. The address itself
    // is deliberately never stored — see 0043.
    country: request.headers.get("x-vercel-ip-country"),
    city: request.headers.get("x-vercel-ip-city"),
    region: request.headers.get("x-vercel-ip-country-region"),
  });

  await transaction(async (run) => {
    const users = await run(
      `INSERT INTO users (status, consent_source, plan, plan_until, payment_ref,
                          arrived_source, arrived_referrer, arrived_campaign,
                          arrived_city, arrived_region, arrived_language)
       VALUES ('pending', 'web_form', $1, NULL, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        plan.key, paymentRef(),
        from.source, from.referrer, from.campaign,
        from.city, from.region, from.language,
      ],
    );
    const userId = users[0]?.id;
    if (userId === undefined) throw new Error("user row was not created");

    // Inactive, and the trial not begun: both start when a messenger is
    // connected, so an abandoned form leaves nothing that counts as a
    // subscriber and nobody loses trial days waiting to press the button.
    await run(
      `INSERT INTO subscriptions (user_id, label, criteria, backfill_from, active)
       VALUES ($1, $2, $3::jsonb, now(), false)`,
      [
        userId,
        (criteria.areas?.postcode_districts ?? []).join(", ") || "London",
        JSON.stringify(criteria),
      ],
    );
    await run(
      `INSERT INTO user_tokens (token, user_id, purpose, expires_at)
       VALUES ($1, $2, $4, now() + make_interval(mins => $3::int))`,
      [token, userId, START_TTL_MINUTES, channel === "whatsapp" ? "whatsapp" : "start"],
    );
  });

  return NextResponse.json({
    ok: true,

    note: "Only listings that appear from now on will be sent.",
    plan: plan.display_name,
    // The length on the messenger they actually pressed, which is what
    // `beginSubscription` is about to write. It was `duration_days` flat, and
    // that is the Telegram length: a WhatsApp sign-up was answered with the
    // other channel's figure. Harmless while the two were one day and two, and
    // not once the Telegram trial is a week (0077).
    trial_days: trialDaysOn(plan, channel),
    channel,
    url: channel === "whatsapp" ? whatsappLink(token) : botLink(token),
    expires_in_minutes: START_TTL_MINUTES,
  });
}

async function readForm(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    return (await request.json()) as Record<string, unknown>;
  }
  const data = await request.formData();
  const out: Record<string, unknown> = {};
  for (const key of new Set(data.keys())) {
    const values = data.getAll(key).map((v) => String(v));

    out[key] = values.length > 1 ? values : values[0];
  }
  return out;
}
