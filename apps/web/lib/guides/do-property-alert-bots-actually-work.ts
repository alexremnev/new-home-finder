import { PORTALS, portalSentence } from "@/lib/portals";

import type { Guide } from "./types";

/**
 * The honest one.
 *
 * A guide about alert tools, published by an alert tool, is only worth reading
 * if it says plainly what the tool cannot do — so the middle of this article is
 * the list of things a bot does not solve. The pitch at the end is better for
 * it: somebody who has read why speed is only one of five problems and still
 * wants the speed is somebody who will not cancel in week two.
 *
 * The portal names come from `PORTALS` rather than being written here, for the
 * same reason every other page reads them from there: a seventh portal should
 * not need an article to be edited.
 */
export const guide: Guide = {
  slug: "do-property-alert-bots-actually-work",
  category: "Tools",
  title:
    "Do Property Alert Bots Actually Work? An Honest Look at London " +
    "Flat-Hunting Tools",
  summary:
    "Alerts solve one real problem in London flat hunting. What they change, " +
    "what they cannot touch, and how to tell a useful tool from a gimmick.",
  published: "2026-12-05",
  updated: "2026-12-05",
  hero: {
    src: "/guides/phone-alerts-1600.jpg",
    small: "/guides/phone-alerts-800.jpg",
    width: 1600,
    height: 1067,
    alt:
      "Close-up of someone holding a phone in both hands at night, the screen " +
      "casting green light across their fingers.",
  },

  intro: [
    "Every London renter eventually reaches the same conclusion: refreshing " +
      "the same four tabs is not a search strategy. Somewhere around the " +
      "fortieth refresh, the idea of being told when something appears starts to " +
      "sound less like a gadget and more like the obvious answer.",
    "That is roughly where property alert bots come in — and where the " +
      "honest questions start. Do they actually get you to a flat faster, or do " +
      "they just move the refreshing into a chat window? Is “real-time” " +
      "a real claim or a marketing one?",
    "We build one of these tools, so treat the enthusiasm with appropriate " +
      "suspicion. What follows is the part most product pages leave out: the " +
      "specific problem alerts solve, the four problems they do not, and the " +
      "questions that separate something useful from something that simply " +
      "emails you a digest at midnight.",
  ],

  body: [
    {
      kind: "h2",
      id: "the-real-problem",
      text: "The problem alerts actually solve",
    },
    {
      kind: "p",
      text:
        "London listings do not appear in a batch at nine in the morning. They " +
        "appear all day, in ones and twos, as each agent finishes their " +
        "paperwork. A flat that goes live at 2:40pm on a Tuesday has usually " +
        "collected its first handful of viewing requests before most people " +
        "have looked at a property website at all.",
    },
    {
      kind: "p",
      text:
        "This is a timing problem, not a searching problem. The listing was " +
        "public and findable. You simply were not looking during the twenty " +
        "minutes that mattered — because nobody can look during every " +
        "twenty minutes.",
    },
    {
      kind: "callout",
      title: "Why the portals’ own alerts feel slow",
      text:
        "Most built-in alerts are designed as a daily or twice-daily summary, " +
        "not as a notification. That is a reasonable default for buyers and a " +
        "poor one for renters: by the time a morning digest lands, a popular " +
        "one-bedroom flat has already been booked out for viewings.",
    },
    {
      kind: "p",
      text:
        "A tool that checks continuously and pushes the match straight to your " +
        "phone closes that gap. That is the whole of the benefit, and it is " +
        "worth being precise about it: **you are not getting access to better " +
        "listings, you are getting the same listings earlier.** In a market " +
        "where the first three callers get the viewing slots, earlier is " +
        "frequently enough.",
    },

    {
      kind: "h2",
      id: "what-they-dont-solve",
      text: "Four things an alert bot will never do for you",
    },
    {
      kind: "p",
      text:
        "Speed is one link in a chain of five, and a bot only strengthens the " +
        "first. If the other four are weak, faster alerts simply get you to the " +
        "same dead end sooner.",
    },
    {
      kind: "steps",
      items: [
        {
          title: "It will not secure the flat",
          text:
            "Being first to see a listing is worth very little if you then take " +
            "six hours to reply, cannot view until the weekend, or have to go " +
            "looking for your payslips. The alert buys you a head start; what " +
            "you do in the following ten minutes decides whether you keep it.",
        },
        {
          title: "It cannot create supply",
          text:
            "If there are four flats in your postcode under your ceiling this " +
            "month, a bot will show you four flats. Monitoring more frequently " +
            "does not widen the market — and a tool that appears to find " +
            "more is usually just matching more loosely.",
        },
        {
          title: "It cannot judge a flat for you",
          text:
            "Which way the windows face, how the street sounds at eight in the " +
            "evening, whether the “second bedroom” holds a bed. Those " +
            "stay yours, and they are still the decisions that determine whether " +
            "you are happy a year from now.",
        },
        {
          title: "It cannot fix an application",
          text:
            "References, affordability, guarantors, Right to Rent documents. No " +
            "notification compensates for an application that is not ready to " +
            "send, which is why preparation beats speed every time the two " +
            "compete.",
        },
      ],
    },
    {
      kind: "p",
      text:
        "If you want the other end of that chain — the documents, the " +
        "questions to ask, the costs before the keys — our " +
        "[realistic guide to renting in London](/guides/how-to-rent-a-flat-in-london) " +
        "covers it in order.",
    },

    {
      kind: "figure",
      image: {
        src: "/guides/london-bus-stop-1600.jpg",
        small: "/guides/london-bus-stop-800.jpg",
        width: 1600,
        height: 2400,
        alt:
          "A person with a rucksack and headphones standing at a London bus " +
          "stop, looking down at their phone, a black cab passing behind them.",
      },
      caption:
        "The actual use case: the ten minutes between leaving the office and " +
        "getting on a bus, which is when most viewings are booked.",
    },

    {
      kind: "h2",
      id: "useful-vs-gimmick",
      text: "What separates a useful tool from a gimmick",
    },
    {
      kind: "p",
      text:
        "Almost every alert product makes the same three promises. The " +
        "differences only show up when you ask harder questions, and they are " +
        "the questions worth asking before you give anything your phone number.",
    },
    {
      kind: "table",
      head: ["Ask this", "Why it matters", "A weak answer looks like"],
      rows: [
        [
          "How many portals does it watch?",
          "Coverage decides whether you see the market or a slice of it. Private-landlord listings in particular sit outside the big two.",
          "“The major sites”, with no names.",
        ],
        [
          "How soon after publication does the alert arrive?",
          "There is a real difference between minutes and a nightly digest, and only one of them changes the outcome.",
          "“Daily”, “regularly”, or no figure at all.",
        ],
        [
          "Are duplicates merged?",
          "The same flat is often advertised on three portals at once. Without deduplication, a busy day is thirty notifications for eleven flats.",
          "No mention of duplicates anywhere.",
        ],
        [
          "How specific can the filter be?",
          "Rent, beds and postcode are the easy three. Furnishing, pets, available-from date and minimum size are where the noise actually gets cut.",
          "A rent slider and nothing else.",
        ],
        [
          "What happens when you want to change it?",
          "Your criteria will change in week two. If editing means starting again, you will stop editing and start ignoring.",
          "A support email address.",
        ],
      ],
    },
    {
      kind: "callout",
      title: "One tool, not four",
      text:
        "Running several alert services at once feels thorough and is almost " +
        "always counterproductive: they watch the same portals, so you get the " +
        "same flat three times from three senders, none of which can merge the " +
        "others’ duplicates. Pick the one with the widest coverage and " +
        "turn the rest off.",
    },

    {
      kind: "h2",
      id: "how-ours-works",
      text: "Where London Home Finder fits",
    },
    {
      kind: "p",
      text:
        "For transparency, measured against the same questions. " +
        `[London Home Finder](/) watches ${PORTALS.length} ` +
        `portals — ${portalSentence()} — and merges the same flat across ` +
        "them into one alert. New listings are read continuously and matched as " +
        "they appear, so a match usually reaches you within minutes of the " +
        "advert going live.",
    },
    {
      kind: "p",
      text:
        "The filter covers area or postcode, rent, bedrooms, size, " +
        "available-from date, furnishing and pets, and it arrives in Telegram " +
        "or WhatsApp rather than in an inbox — partly because that is where " +
        "people actually read things within the minute, and partly because " +
        "there is no app to install. You can set it up on the site or " +
        "[straight inside the Telegram bot](bot:telegram); changing it later is " +
        "one message either way.",
    },
    {
      kind: "p",
      text:
        "What we will not claim: that this finds flats nobody else can see, or " +
        "that it will get you a tenancy. It watches the portals so that you do " +
        "not have to, and hands you the ten-minute advantage. The viewing and " +
        "the application are still yours. Judge it against the five questions " +
        "above rather than against this paragraph \u2014 " +
        "[try it free on LondonHomeFinder.co.uk](/) and see how many alerts a " +
        "week your actual filter produces.",
    },

    { kind: "h2", id: "verdict", text: "The honest verdict" },
    {
      kind: "p",
      text:
        "Alert tools work well for the part of flat hunting that is " +
        "mechanical. Checking the same searches over and over is repetitive, " +
        "time-sensitive work with a clear rule for what counts as a match — " +
        "exactly the shape of task that should be automated, and exactly the " +
        "shape of task people are worst at doing consistently for six weeks.",
    },
    {
      kind: "p",
      text:
        "They do nothing for the parts that require judgement, preparation or " +
        "negotiation. Anyone promising otherwise is selling you something. " +
        "**Used properly, an alert does not find you a flat — it buys back " +
        "the hours you were spending on refreshing, and puts you near the front " +
        "of the queue for the ones you would have found anyway.** For most " +
        "London renters, that is a trade worth making.",
    },
  ],

  faq: [
    {
      q: "Are property alert bots free?",
      a:
        "It varies. Some offer a free trial or a basic free tier, with faster " +
        "delivery, wider coverage or more filters on a paid plan. Be wary of " +
        "anything asking for payment details before you have seen a single " +
        "alert.",
    },
    {
      q: "Do alert tools work for buying as well as renting?",
      a:
        "Most are built around renting, because that is where the timing " +
        "advantage is decisive. Sales move over weeks rather than hours, so " +
        "being twenty minutes early matters far less.",
    },
    {
      q: "Should I use several alert services at once?",
      a:
        "Usually not. They monitor the same portals, so you receive the same " +
        "property several times over and lose the benefit of deduplication. One " +
        "tool with good coverage beats three with overlapping coverage.",
    },
    {
      q: "Can a bot guarantee I will get a flat?",
      a:
        "No. It solves discovery only. Whether you secure a tenancy still comes " +
        "down to how quickly you respond, how flexible you are about viewings, " +
        "and whether your references, income evidence and deposit are ready.",
    },
    {
      q: "How fast is “real-time” in practice?",
      a:
        "For a well-built tool, minutes from the advert appearing on the " +
        "portal. Ask for a number rather than an adjective — “real " +
        "time” is used by services that send a summary once a day.",
    },
    {
      q: "Will I be buried in notifications?",
      a:
        "Only if the filter is too loose or duplicates are not merged. A " +
        "well-specified search in one or two postcodes typically produces a " +
        "handful of alerts a day, not dozens.",
    },
  ],

  related: ["how-to-rent-a-flat-in-london", "renting-in-canary-wharf"],
};
