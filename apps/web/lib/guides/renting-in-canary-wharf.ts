import type { Guide } from "./types";

/**
 * The first of the neighbourhood guides.
 *
 * The shape is meant to be repeatable: what the place is actually like, what it
 * costs, how the commute works, who it suits and — the part that earns the page
 * — the specific way searches for this area go wrong. For E14 that is the
 * marketing boundary: half the "Canary Wharf" results are a twenty-minute walk
 * from the station.
 *
 * Rent figures are stated as ranges and dated on purpose. A precise average
 * would be wrong within a quarter and we would not notice; a range with the
 * month it was written beside it is honest about what it is.
 */
export const guide: Guide = {
  slug: "renting-in-canary-wharf",
  category: "Areas",
  title: "Renting in Canary Wharf: What It’s Really Like to Live in E14",
  summary:
    "Towers, water, concierges and a commute that works — plus the " +
    "boundary problem that makes half the E14 search results misleading.",
  published: "2026-12-05",
  updated: "2026-12-05",
  hero: {
    src: "/guides/canary-wharf-modern-1600.jpg",
    small: "/guides/canary-wharf-modern-800.jpg",
    width: 1600,
    height: 1200,
    alt:
      "Glass residential towers at Canary Wharf above a landscaped dockside " +
      "walkway, their balconies reflected in the curtain walling.",
  },

  intro: [
    "Canary Wharf is the part of London that looks least like London. Glass " +
      "towers around old dock water, pedestrian decks instead of high streets, " +
      "a shopping centre underneath the office floors and almost nothing built " +
      "before 1990. People either take to it immediately or never quite do.",
    "As a place to rent it has an unusually clear profile: new-build flats with " +
      "building amenities, Zone 2 prices for a Zone 2 location that commutes " +
      "like Zone 1, and a street life that is busy on weekdays and noticeably " +
      "quieter at the weekend.",
    "Here is what the listings do not tell you — including why so many of " +
      "them are not really in Canary Wharf at all.",
  ],

  body: [
    { kind: "h2", id: "at-a-glance", text: "Canary Wharf at a glance" },
    {
      kind: "table",
      head: ["", "Canary Wharf (E14)"],
      rows: [
        ["Typical one-bedroom rent", "£2,000 – £2,600 a month"],
        ["Typical two-bedroom rent", "£2,800 – £3,800 a month"],
        ["Travel zone", "2"],
        ["Lines", "Jubilee, DLR, Elizabeth line, Thames Clipper"],
        ["Housing stock", "Almost entirely purpose-built towers, 1990 onwards"],
        ["Suits", "Professionals who want amenities and a short, reliable commute"],
      ],
    },
    {
      kind: "p",
      text:
        "Those ranges are asking rents for the towers themselves as at December " +
        "2026, not an average across the postcode — a flat fifteen minutes " +
        "south on the peninsula can be several hundred pounds a month cheaper, " +
        "which is exactly the trap described further down.",
    },

    { kind: "h2", id: "what-its-like", text: "What the area is actually like" },
    {
      kind: "p",
      text:
        "The core of Canary Wharf is a planned estate rather than a " +
        "neighbourhood that grew. Towers sit around three stretches of old dock " +
        "water, linked by landscaped squares, a roof garden and a network of " +
        "underground malls that genuinely do let you cross the whole district " +
        "in the rain without going outside.",
    },
    {
      kind: "p",
      text:
        "What that gives you is convenience of a kind that is rare in London: " +
        "supermarkets, pharmacies, gyms, a cinema, dentists and about three " +
        "hundred places to eat, all within a ten-minute walk and most of them " +
        "open late. What it costs you is character. There are very few corner " +
        "pubs, almost no period buildings and comparatively little of the " +
        "independent, slightly scruffy business life that defines Hackney or " +
        "Peckham. Weekends are calm to the point of being empty in parts.",
    },
    {
      kind: "callout",
      title: "Corporate rather than posh",
      text:
        "Canary Wharf is frequently read as an expensive area in the way " +
        "Kensington is expensive. It is not the same thing. You are paying for " +
        "a new flat with a concierge and a gym next to a very good transport " +
        "interchange — not for heritage, garden squares or prestige.",
    },

    {
      kind: "figure",
      image: {
        src: "/guides/canary-wharf-night-1600.jpg",
        small: "/guides/canary-wharf-night-800.jpg",
        width: 1600,
        height: 1200,
        alt:
          "Crossrail Place at Canary Wharf lit up at night, its curved timber " +
          "lattice roof reflected in the dock water, with a crowd gathered " +
          "outside.",
      },
      caption:
        "Crossrail Place, which is also the Elizabeth line station, a roof " +
        "garden and a food hall — the district in one building.",
    },

    { kind: "h2", id: "rents", text: "Rents and what you get for them" },
    {
      kind: "p",
      text:
        "Nearly everything available to rent here is a flat in a purpose-built " +
        "tower, which makes comparison unusually straightforward. Most buildings " +
        "include a concierge or front desk, a residents’ gym and secure " +
        "parcel handling; a number add a pool, a residents’ lounge or a " +
        "roof terrace. Service charges normally sit with the landlord, so those " +
        "facilities show up in the rent rather than as a separate bill.",
    },
    {
      kind: "p",
      text:
        "The practical consequences of new-build stock are worth knowing before " +
        "you view:",
    },
    {
      kind: "list",
      items: [
        "Insulation and glazing are generally good, so road noise is less of an issue than in a period conversion — but windows in many towers open only a few centimetres, and comfort depends on mechanical ventilation working properly.",
        "Floor plans repeat. If a flat on the eleventh floor does not work for you, the one on the nineteenth will not either; the thing that changes between them is the view and the price.",
        "Overlooking is the real variable. A flat facing the dock or the river is a different proposition from one looking into the tower forty metres opposite, and the rent does not always reflect the difference.",
        "Balconies are common but frequently small and wind-exposed at height.",
      ],
    },
    {
      kind: "p",
      text:
        "Which floor and which way the windows face matter more here than " +
        "almost anywhere else in London, simply because there is so much glass " +
        "and so many neighbouring towers. Our " +
        "[guide to renting in London](/guides/how-to-rent-a-flat-in-london#position) " +
        "goes through the questions to ask an agent about position before you " +
        "spend an evening on a viewing.",
    },

    { kind: "h2", id: "transport", text: "Transport and the commute" },
    {
      kind: "p",
      text:
        "This is the strongest argument for the area. The Jubilee line reaches " +
        "London Bridge in about six minutes and Westminster in about twelve. " +
        "The Elizabeth line puts Liverpool Street at roughly six minutes and " +
        "Bond Street at about fourteen. The DLR covers Bank, Stratford and " +
        "Greenwich, and the Thames Clipper is a genuinely pleasant way to reach " +
        "the South Bank when the tube is not.",
    },
    {
      kind: "p",
      text:
        "Two caveats. The first is that the advantage is specific to those " +
        "corridors: if your office is in Paddington, Camden or west London the " +
        "picture is far less flattering, and somewhere on the Victoria or " +
        "Northern line will serve you better. The second is that “eight " +
        "minutes to the City” is eight minutes from the station — to " +
        "which you may be adding a fifteen-minute walk, depending on where in " +
        "E14 the flat actually is.",
    },
    {
      kind: "callout",
      title: "Filter by journey time, not by area name",
      text:
        "Across the whole of London, door-to-door journey time is a better " +
        "search filter than a postcode or an area name. In E14 it is close to " +
        "essential, because the postcode stretches from a flat beside the " +
        "Jubilee line entrance to one at the far southern end of the peninsula.",
    },

    { kind: "h2", id: "who-it-suits", text: "Who it suits — and who it does not" },
    {
      kind: "table",
      head: ["Works well if you", "Look elsewhere if you"],
      rows: [
        [
          "Commute into the City, Stratford or along the Elizabeth line",
          "Work in west or north-west London",
        ],
        [
          "Want a modern flat with a gym, a lift and a concierge",
          "Want period features, high ceilings or a garden flat",
        ],
        [
          "Value quiet evenings, water, running routes and open space",
          "Want independent pubs, late bars and a dense high street",
        ],
        [
          "Travel often and want step-free transport and the airports nearby",
          "Are furnishing a first flat on a tight budget",
        ],
      ],
    },
    {
      kind: "p",
      text:
        "If the commute is what draws you but the price does not work, Poplar, " +
        "Blackwall, Limehouse and Greenwich sit one or two stops away and " +
        "usually cost meaningfully less for a comparable flat — Greenwich " +
        "in particular trades the towers for exactly the period character " +
        "Canary Wharf lacks.",
    },

    { kind: "h2", id: "searching", text: "How to search E14 without wasting viewings" },
    {
      kind: "p",
      text:
        "The single biggest problem with searching for a flat here is the " +
        "boundary. “Canary Wharf” is a commercial estate of about " +
        "ninety-seven acres, but the wider Isle of Dogs peninsula — " +
        "Millwall, Cubitt Town, South Quay, parts of Blackwall — is " +
        "marketed under the same name because the name sells. Some of those " +
        "flats are a four-minute walk from the station. Some are twenty-five " +
        "minutes, with a DLR change.",
    },
    {
      kind: "figure",
      image: {
        src: "/guides/canary-wharf-terraces-1600.jpg",
        small: "/guides/canary-wharf-terraces-800.jpg",
        width: 1600,
        height: 1067,
        alt:
          "A row of Victorian terraced houses on the Isle of Dogs with the " +
          "glass towers of Canary Wharf rising directly behind their chimneys.",
      },
      caption:
        "The boundary, in one photograph: these houses are on the Isle of Dogs, " +
        "and every one of them would be advertised as Canary Wharf.",
    },
    {
      kind: "steps",
      items: [
        {
          title: "Search by postcode, then narrow",
          text:
            "E14 is the right starting point, but it covers the whole " +
            "peninsula. Treat it as a long list rather than a shortlist.",
        },
        {
          title: "Check the nearest station on the map, every time",
          text:
            "Before anything else, find the building and work out the real walk " +
            "to Canary Wharf, Heron Quays, South Quay or Crossharbour. This one " +
            "step removes most of the misleading results.",
        },
        {
          title: "Ask which way the flat faces and what is opposite",
          text:
            "Dock, river, park or the tower across the way. The agent knows, " +
            "and the listing almost never says.",
        },
        {
          title: "Confirm the available-from date early",
          text:
            "New towers complete in phases, so availability here clusters " +
            "oddly: nothing for a month, then forty flats in one building at " +
            "once. If your move-in date is fixed, say so in the first message.",
        },
        {
          title: "Watch for new listings rather than browsing",
          text:
            "Supply arrives in bursts and a good dock-facing flat at a sensible " +
            "rent is gone within a day or two. This is the part worth " +
            "automating.",
        },
      ],
    },
    {
      kind: "p",
      text:
        "On that last point, we are obviously not neutral — but we have " +
        "written " +
        "[an honest assessment of what alert tools do and do not change](/guides/do-property-alert-bots-actually-work), " +
        "including the four things no notification can fix.",
    },
    {
      kind: "callout",
      title: "Watching E14 for you",
      text:
        "Set a postcode, a rent ceiling and a move-in date on " +
        "[LondonHomeFinder.co.uk](/) and every new E14 listing that matches " +
        "reaches you within minutes of going live \u2014 or " +
        "[open the Telegram bot](bot:telegram) and set it up in the chat. Free " +
        "to try, no card needed.",
    },
  ],

  faq: [
    {
      q: "Is Canary Wharf a good place to live, or only to work?",
      a:
        "It works as both, but it suits some people far better than others. The " +
        "transport, the amenities and the open space around the water are " +
        "genuinely good. The trade-off is a planned, corporate environment with " +
        "little period character and a quiet weekend atmosphere.",
    },
    {
      q: "How much is a one-bedroom flat in Canary Wharf?",
      a:
        "Expect roughly £2,000 to £2,600 a month for a one-bedroom " +
        "flat in the towers as at December 2026, usually including building " +
        "facilities such as a gym and a concierge. Further south on the Isle of " +
        "Dogs the same specification is often several hundred pounds less.",
    },
    {
      q: "Is the commute from Canary Wharf good?",
      a:
        "Excellent for the City, London Bridge, Stratford, Greenwich and " +
        "anywhere on the Elizabeth line — frequently faster than from " +
        "parts of Zone 1. Noticeably weaker for west and north-west London, " +
        "where a different line would serve you better.",
    },
    {
      q: "Are there any period properties to rent in Canary Wharf?",
      a:
        "Very few. The stock is overwhelmingly purpose-built flats from the " +
        "1990s onwards. Victorian terraces do exist on the surrounding streets " +
        "of the Isle of Dogs, but they rarely come up for rent and are not " +
        "within the estate itself.",
    },
    {
      q: "Is a listing described as Canary Wharf always near the station?",
      a:
        "No, and this is the most common mistake renters make here. Much of the " +
        "wider Isle of Dogs is advertised as Canary Wharf. Always locate the " +
        "building on a map and check the real walking distance before booking a " +
        "viewing.",
    },
    {
      q: "Where is cheaper but still close to Canary Wharf?",
      a:
        "Poplar, Blackwall, Limehouse and Greenwich all sit one or two stops " +
        "away and generally cost less for an equivalent flat, while keeping the " +
        "commute short.",
    },
    {
      q: "Is Canary Wharf noisy?",
      a:
        "Less than most central areas. There is little through traffic inside " +
        "the estate, and the towers are well glazed. The things to check are " +
        "ventilation and plant noise at height, construction works on " +
        "neighbouring plots, and whether your windows face a service entrance " +
        "or a bar terrace.",
    },
  ],

  related: ["how-to-rent-a-flat-in-london", "do-property-alert-bots-actually-work"],
};
