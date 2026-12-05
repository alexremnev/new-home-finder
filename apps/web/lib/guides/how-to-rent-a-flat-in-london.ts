import type { Guide } from "./types";

/**
 * The long one: everything a first-time London renter gets wrong, in the order
 * they get it wrong in.
 *
 * It is deliberately the heaviest page on the site. Someone searching "how to
 * rent a flat in London" is at the very start of the journey the bot is the end
 * of, and the honest way to earn that visit is to answer the question properly
 * rather than to answer it in two paragraphs and then sell.
 */
export const guide: Guide = {
  slug: "how-to-rent-a-flat-in-london",
  category: "Start here",
  title:
    "How to Rent a Flat in London Without Losing Your Mind: The Realistic " +
    "Guide for 2026",
  summary:
    "Ten enquiries, two replies, and a beautiful flat whose bedroom faces a " +
    "bus route. What to prepare, what to ask and what to check before you " +
    "sign anything.",
  published: "2026-12-05",
  updated: "2026-12-05",
  hero: {
    src: "/guides/london-new-build-towers-1600.jpg",
    small: "/guides/london-new-build-towers-800.jpg",
    width: 1600,
    height: 1000,
    alt:
      "A cluster of new residential towers in east London seen from street " +
      "level, with balconies, grey cladding and one still under construction.",
  },

  intro: [
    "Looking for a flat in London? Prepare for more than scrolling through " +
      "property photos. Finding the right home can take a surprising amount of " +
      "time, energy, patience and persistence. You might send ten enquiries and " +
      "hear back from only two agents. You might find a beautiful flat online, " +
      "only to discover that the bedroom windows face a busy road or a noisy " +
      "playground.",
    "The good news? With the right strategy, you can save time, avoid common " +
      "mistakes and improve your chances of securing a place you genuinely love.",
    "Finding a home should be about more than four walls within your budget. It " +
      "should be about a place that fits your lifestyle, your commute and your " +
      "everyday needs. Here is what every renter should know before starting " +
      "their London property search.",
  ],

  body: [
    {
      kind: "h2",
      id: "a-race",
      text: "1. The London rental market is a race — be prepared",
    },
    {
      kind: "p",
      text:
        "One of the biggest surprises for people renting in London for the " +
        "first time is how exhausting the process can be.",
    },
    {
      kind: "p",
      text:
        "You search property websites, compare prices, message letting agents, " +
        "arrange viewings, travel across the city and repeat the entire process " +
        "the following day. Meanwhile, suitable properties can attract several " +
        "interested tenants in a short period. Sometimes the flat you viewed " +
        "yesterday has already been offered to someone else.",
    },
    {
      kind: "p",
      text: "That is why preparation matters. Before you start searching, know:",
    },
    {
      kind: "list",
      items: [
        "Your maximum monthly rent, including a realistic allowance for bills.",
        "Your preferred move-in date.",
        "How many bedrooms and bathrooms you need.",
        "Whether you want a furnished or unfurnished property.",
        "Which documents you can provide to support your application.",
        "How flexible you can be with your location and viewing times.",
      ],
    },
    {
      kind: "callout",
      title: "Our advice",
      text:
        "Do not wait until you find your dream flat to start preparing your " +
        "documents. When the right opportunity appears, you want to be ready " +
        "to act.",
    },

    {
      kind: "h2",
      id: "neighbourhood",
      text: "2. Stop choosing a neighbourhood by name alone",
    },
    {
      kind: "p",
      text:
        "Everyone has heard of the popular London areas. But choosing a " +
        "neighbourhood based only on its reputation can lead you to overlook a " +
        "property that would suit you much better.",
    },
    {
      kind: "p",
      text:
        "Two flats in the same postcode can offer completely different living " +
        "experiences. One might overlook a quiet courtyard, while another faces " +
        "a busy junction with traffic, buses and late-night noise.",
    },
    {
      kind: "p",
      text:
        "Instead of asking only, “Is this a good area?”, ask a more " +
        "useful question: **is this exact property in the right location for " +
        "the way I want to live?**",
    },
    { kind: "p", text: "Consider the following:" },
    {
      kind: "list",
      items: [
        "How long will your daily commute actually take?",
        "Is there a convenient bus, Tube or Overground connection?",
        "Are supermarkets, pharmacies and other essentials nearby?",
        "Is the immediate street busy or relatively peaceful?",
        "Are there pubs, restaurants, construction sites or delivery areas nearby?",
        "What is the neighbourhood like in the evening, not just during the day?",
      ],
    },
    {
      kind: "p",
      text:
        "A slightly less fashionable location with a convenient commute and a " +
        "peaceful home can be a much better choice than a trendy postcode that " +
        "makes everyday life difficult. If you are weighing up one specific " +
        "area, our neighbourhood guides go into the detail a listing never " +
        "does — start with " +
        "[renting in Canary Wharf](/guides/renting-in-canary-wharf).",
    },
    {
      kind: "figure",
      image: {
        src: "/guides/london-bay-windows-1600.jpg",
        small: "/guides/london-bay-windows-800.jpg",
        width: 1600,
        height: 1118,
        alt:
          "A row of London terraced houses with white bay windows, a bicycle " +
          "chained to a lamp post and parking restriction signs on the kerb.",
      },
      caption:
        "One street, four front doors, four different flats \u2014 and the " +
        "parking signs tell you more about the road than the postcode does.",
    },

    {
      kind: "h2",
      id: "position",
      text: "3. The flat’s exact position matters more than the building",
    },
    {
      kind: "p",
      text:
        "Here is something many renters discover only after moving in: two flats " +
        "in the same building can feel like completely different homes.",
    },
    {
      kind: "p",
      text:
        "Imagine a modern apartment block with two similar flats. One has " +
        "windows overlooking a busy main road, where traffic noise continues " +
        "throughout the day. The other faces a quiet internal courtyard, with " +
        "much less traffic noise. The flats might have the same floor plan, " +
        "similar interiors and almost identical rent — yet the experience " +
        "of living in them could be very different.",
    },
    {
      kind: "figure",
      image: {
        src: "/guides/london-mansion-blocks-1600.jpg",
        small: "/guides/london-mansion-blocks-800.jpg",
        width: 1600,
        height: 1068,
        alt:
          "A terrace of red-brick London mansion blocks seen from below, with " +
          "bay windows, chimney stacks and small wrought-iron balconies.",
      },
      caption:
        "Same terrace, same rent bracket, very different flats: the bay at the " +
        "front faces the road, the sash at the back faces the gardens.",
    },
    {
      kind: "p",
      text: "Ask the letting agent which direction the main windows face, and whether they overlook:",
    },
    {
      kind: "list",
      items: [
        "A main road or a busy junction.",
        "A neighbouring building with windows directly opposite.",
        "A quiet courtyard or landscaped communal garden.",
        "A children’s playground or sports area.",
        "A railway line, commercial premises or delivery entrance.",
      ],
    },
    {
      kind: "p",
      text:
        "Do not assume that a listing described as “quiet” will " +
        "necessarily be peaceful. Ask specific questions and, whenever " +
        "possible, visit the property in person.",
    },
    { kind: "h3", text: "Why the direction of the windows matters" },
    {
      kind: "p",
      text:
        "Window orientation affects more than noise. It can influence daylight, " +
        "privacy, views and how comfortable the flat feels throughout the day. " +
        "A flat overlooking another building at close range may receive less " +
        "direct sunlight and offer limited privacy. A flat facing an open " +
        "courtyard may feel brighter and more spacious, depending on its " +
        "orientation and the buildings around it.",
    },
    {
      kind: "p",
      text:
        "If natural light is important to you, ask when the flat receives " +
        "direct sunlight and try to view it at a suitable time of day. These " +
        "details rarely tell the whole story in an online listing, which is why " +
        "asking questions before arranging a viewing can save you valuable time.",
    },

    {
      kind: "h2",
      id: "floor",
      text: "4. Which floor should you choose? Think beyond the view",
    },
    {
      kind: "p",
      text:
        "The floor your flat is on can make a significant difference to your " +
        "everyday comfort. Lower-floor apartments may be convenient because " +
        "they offer easier access, particularly if the building has no lift. " +
        "However, their position can expose them to more activity at street " +
        "level.",
    },
    {
      kind: "p",
      text:
        "If a children’s playground is directly below your windows, you " +
        "may hear children playing during the day. If the building overlooks a " +
        "sports court, you might hear balls bouncing, people talking or games " +
        "taking place. On a higher floor, these sounds may be less noticeable, " +
        "although this depends on the building, the distance from the noise " +
        "source, the windows and the surrounding environment.",
    },
    {
      kind: "table",
      head: ["Floor", "What you gain", "What to check"],
      rows: [
        [
          "Ground and lower",
          "Easy access, no lift dependency, sometimes a garden or patio",
          "Street noise, foot traffic, passers-by seeing in, security",
        ],
        [
          "Middle",
          "A practical compromise between access, privacy and views",
          "Noise from the flats above and below, lift waiting times",
        ],
        [
          "Higher",
          "Better views, more daylight, less street-level disturbance",
          "Lift reliability, evacuation arrangements, wind and plant noise",
        ],
      ],
    },
    {
      kind: "p",
      text:
        "Higher floors are not automatically quieter. Traffic, aircraft, " +
        "rooftop equipment and neighbouring buildings can still create noise. " +
        "If you have a young child, work from home, enjoy sleeping with the " +
        "windows open or are sensitive to noise, this deserves particular " +
        "attention.",
    },
    {
      kind: "p",
      text:
        "When contacting an agent about a listing, ask which floor the flat is " +
        "on and what is directly outside its windows. **A simple question now " +
        "could prevent months of frustration later.**",
    },

    {
      kind: "h2",
      id: "call-them",
      text: "5. Letting agents do not always reply to messages — call them",
    },
    {
      kind: "p",
      text:
        "This is one of the most frustrating parts of renting in London. You " +
        "find a property that looks perfect, send an enquiry and wait. Hours " +
        "pass. Sometimes a whole day passes, and there is still no response — " +
        "while the property may already have several viewing requests.",
    },
    {
      kind: "p",
      text:
        "Letting agents often manage multiple properties and receive a large " +
        "volume of enquiries. Messages can be missed, delayed or buried beneath " +
        "newer requests. If you are genuinely interested in a property, calling " +
        "the agent is often a better next step than waiting for a text or email " +
        "reply.",
    },
    {
      kind: "steps",
      items: [
        {
          title: "Find a suitable property",
          text:
            "Read the listing carefully and check that it fits your essential " +
            "requirements before you spend a phone call on it.",
        },
        {
          title: "Submit your enquiry",
          text:
            "Include your move-in date, household details and when you are " +
            "available for viewings. Vague enquiries get vague answers.",
        },
        {
          title: "Call the agency",
          text:
            "If you have not had a reply, phone during opening hours and ask " +
            "whether the property is still available and whether a viewing can " +
            "be arranged.",
        },
        {
          title: "Ask what to prepare",
          text:
            "If the property is suitable, ask what documents you should have " +
            "ready before making an offer, so nothing is waiting on you.",
        },
      ],
    },
    {
      kind: "p",
      text:
        "Be polite, direct and ready to explain your circumstances. You do not " +
        "need to sound desperate; you simply want to demonstrate that you are a " +
        "serious, organised applicant. A phone call cannot guarantee a viewing " +
        "or an offer, but it can help you get a clear answer faster.",
    },

    {
      kind: "h2",
      id: "dont-waste-viewings",
      text: "6. Do not waste your time viewing unsuitable properties",
    },
    {
      kind: "p",
      text:
        "When searching for a flat, it is easy to become focused on beautiful " +
        "photographs. Professional images can make a small room look spacious " +
        "and a busy location appear peaceful. Before travelling across London, " +
        "ask the agent a few questions.",
    },
    {
      kind: "list",
      items: [
        "Is the property still available?",
        "What is the earliest move-in date?",
        "What is the total monthly rent?",
        "Are any bills included?",
        "Is the property furnished?",
        "Which floor is it on?",
        "Does it face a road, courtyard or neighbouring building?",
        "Is there a lift?",
        "Are there any known issues with noise, damp or ongoing building works?",
      ],
    },
    {
      kind: "p",
      text:
        "If you need parking, outdoor space, step-free access or permission to " +
        "keep a pet, confirm these details before arranging the viewing. **A " +
        "five-minute phone call can save you an hour of travelling to see a " +
        "property that was never right for you.**",
    },
    {
      kind: "p",
      text:
        "Use [London Home Finder](/) as the start of that process rather than " +
        "the end of it: the filter does the screening a listing page cannot, " +
        "and the alert reaches you while the property is still available to " +
        "ask about.",
    },

    {
      kind: "h2",
      id: "viewing",
      text: "7. Visit at the right time — and listen carefully",
    },
    {
      kind: "p",
      text:
        "A viewing is not just an opportunity to admire the kitchen. It is your " +
        "chance to investigate what living in the property will actually be " +
        "like. A quiet flat on a Sunday afternoon may feel very different on a " +
        "weekday morning. A playground might be almost silent during school " +
        "hours but busy later in the day. A road may become noticeably louder " +
        "during rush hour.",
    },
    {
      kind: "p",
      text:
        "During your viewing, take a moment to stop talking and listen. Open " +
        "the windows if it is permitted and safe to do so. Listen for traffic, " +
        "neighbours, ventilation equipment and sounds from communal areas. Then " +
        "close the windows and check how much noise remains.",
    },
    {
      kind: "p",
      text:
        "Look for signs of damp, condensation, mould or water damage. Test taps " +
        "where appropriate, check the shower pressure and look at the condition " +
        "of the windows. Also pay attention to:",
    },
    {
      kind: "list",
      items: [
        "Mobile phone signal.",
        "Storage space.",
        "Heating and ventilation.",
        "Natural light.",
        "Noise from upstairs or neighbouring flats.",
        "Security at the building entrance.",
        "The condition of communal corridors and lifts.",
      ],
    },
    {
      kind: "p",
      text:
        "If the flat is in a large development, ask whether there are planned " +
        "construction works nearby or any ongoing maintenance issues. " +
        "Photographs help you discover properties — they cannot replace a " +
        "proper viewing.",
    },

    {
      kind: "h2",
      id: "paperwork",
      text: "8. Understand the paperwork before you make an offer",
    },
    {
      kind: "p",
      text:
        "When you find a suitable property, preparation becomes especially " +
        "important. Depending on your circumstances, the agent may request " +
        "documents to verify your identity, income, employment, previous " +
        "address or rental history. It is sensible to prepare:",
    },
    {
      kind: "list",
      items: [
        "Valid identification.",
        "Proof of income, such as payslips or other appropriate evidence.",
        "Employment or accountant details, where relevant.",
        "Previous landlord or letting agent contact details, if requested.",
        "Information about a guarantor, if one may be needed.",
        "Documents required for the applicable Right to Rent checks.",
      ],
    },
    {
      kind: "p",
      text:
        "Requirements vary depending on your employment, financial " +
        "circumstances and the agent’s process. If you are self-employed, " +
        "recently arrived in the UK, a student or unable to provide " +
        "conventional payslips, ask the agent early what alternative evidence " +
        "may be accepted.",
    },
    {
      kind: "callout",
      title: "A missing payslip is not the end of it",
      text:
        "Do not assume that a lack of a standard document automatically makes " +
        "renting impossible. A landlord may consider a suitable guarantor, " +
        "additional rent in advance or other arrangements, depending on the " +
        "circumstances.",
    },

    {
      kind: "h2",
      id: "goodlord",
      text: "9. What is Goodlord, and why might you receive an email from it?",
    },
    {
      kind: "p",
      text:
        "If you have rented in the UK before, you may already have encountered " +
        "Goodlord. If this is your first time renting in London, you might " +
        "receive an email from the platform after your offer has been accepted.",
    },
    {
      kind: "p",
      text:
        "[Goodlord](https://www.goodlord.co/) is a technology platform used by " +
        "letting agents and landlords to manage parts of the rental process. " +
        "Depending on the agency’s setup, it can help coordinate tenant " +
        "referencing, identity checks, tenancy documents, electronic signatures " +
        "and payments associated with setting up a tenancy.",
    },
    {
      kind: "p",
      text:
        "It is not a property-search website. You would normally find a flat " +
        "through a listing or a letting agent first; the agent may then use " +
        "Goodlord to help progress your application.",
    },
    { kind: "h3", text: "What happens during the Goodlord process?" },
    {
      kind: "steps",
      items: [
        {
          title: "You receive an invitation",
          text:
            "After the agent progresses your application, you may receive an " +
            "email inviting you to complete the relevant details online.",
        },
        {
          title: "You provide your information",
          text:
            "Identification, address history, employment details, income " +
            "information and previous landlord references.",
        },
        {
          title: "Your references are checked",
          text:
            "Identity verification, credit checks, affordability assessments " +
            "and confirmation of employment or previous tenancy details.",
        },
        {
          title: "You review and sign",
          text:
            "If the application progresses, you may receive documents for " +
            "electronic signature and instructions about the next steps.",
        },
        {
          title: "You arrange the payments",
          text:
            "Follow the verified payment instructions provided through the " +
            "agency. Confirm the amounts, what each one covers and when the " +
            "keys can be collected.",
        },
      ],
    },
    { kind: "h3", text: "How can you avoid delays with Goodlord?" },
    {
      kind: "p",
      text: "The most useful thing you can do is respond quickly and accurately.",
    },
    {
      kind: "list",
      items: [
        "Check your email inbox and spam folder.",
        "Complete forms as soon as you reasonably can.",
        "Make sure your employment and income details are consistent.",
        "Tell your employer or previous landlord that a reference may be requested.",
        "Respond promptly if additional information is needed.",
        "Contact the letting agent if you are unsure about a deadline or a missing document.",
      ],
    },
    {
      kind: "p",
      text:
        "Referencing times vary. Delays can occur if information is missing or " +
        "a third party is slow to respond, so do not assume that submitting a " +
        "form means everything is complete. Be cautious about unexpected " +
        "payment requests, and verify that an email and its payment " +
        "instructions genuinely relate to your tenancy before transferring " +
        "money.",
    },

    { kind: "h2", id: "upfront-costs", text: "10. Know your upfront costs" },
    {
      kind: "p",
      text:
        "Before committing to a property, work out how much money you will need " +
        "before collecting the keys. Depending on the tenancy, your initial " +
        "costs may include the first month’s rent, a tenancy deposit, a " +
        "permitted holding deposit, moving expenses, furniture or household " +
        "essentials, and utility bills and council tax where applicable.",
    },
    {
      kind: "callout",
      title: "The caps, in England",
      text:
        "The tenancy deposit is generally capped at five weeks’ rent " +
        "where the annual rent is below £50,000, and six weeks’ rent " +
        "where it is £50,000 or more. A holding deposit is generally " +
        "capped at one week’s rent. For qualifying tenancies, the deposit " +
        "must be protected in an approved scheme within the legally required " +
        "timeframe — see " +
        "[GOV.UK: Tenant fees](https://www.gov.uk/government/publications/tenant-fees-act-2019-guidance) " +
        "and " +
        "[GOV.UK: Tenancy deposit protection](https://www.gov.uk/tenancy-deposit-protection).",
    },
    {
      kind: "p",
      text:
        "Do not stretch your budget so far that you cannot comfortably afford " +
        "your regular bills after moving in. A slightly cheaper flat with " +
        "manageable running costs may be a better choice than a property that " +
        "uses up every pound you have. Compare the full cost of living in each " +
        "property, not just the advertised rent.",
    },

    { kind: "h2", id: "scams", text: "11. Watch out for rental scams" },
    {
      kind: "p",
      text:
        "The pressure to secure a flat can make people more vulnerable to " +
        "scams. Fraudsters may use copied photographs, fake listings, false " +
        "identities or pressure tactics to persuade applicants to send money " +
        "quickly. Protect yourself by following a few basic rules:",
    },
    {
      kind: "list",
      items: [
        "View the property in person, or arrange a credible live video viewing if that is not possible.",
        "Verify the letting agent and the person authorised to rent out the property.",
        "Do not send money simply because someone claims there are many other applicants.",
        "Check the terms of any holding deposit before paying.",
        "Make sure you understand what a payment is for and whether it is refundable.",
        "Use independently verified contact details if you need to confirm payment instructions.",
        "Keep copies of your correspondence, receipts and tenancy documents.",
      ],
    },
    {
      kind: "p",
      text:
        "Never assume that a listing is genuine just because it appears on a " +
        "familiar website. If something feels wrong, pause and verify it. " +
        "Taking a little extra time is always better than rushing into a costly " +
        "mistake.",
    },

    {
      kind: "h2",
      id: "shortlist",
      text: "12. Create a shortlist instead of chasing every listing",
    },
    {
      kind: "p",
      text:
        "One of the easiest ways to become overwhelmed is to contact every " +
        "property that looks remotely appealing. Instead, create a shortlist and " +
        "rank each property according to what matters most to you.",
    },
    {
      kind: "table",
      head: ["What to compare", "The question to ask"],
      rows: [
        ["Monthly cost", "Can I afford the rent and the regular bills?"],
        ["Commute", "How long will the journey take at peak times?"],
        ["Exact position", "Do the windows face a busy road or a quiet courtyard?"],
        ["Floor", "Will street-level noise be an issue? Is there a lift?"],
        ["Condition", "Are there signs of damp or maintenance problems?"],
        ["Practicality", "Is there enough storage, light and space?"],
        ["Move-in date", "Can I move in when I need to?"],
      ],
    },
    {
      kind: "p",
      text:
        "Decide which features are essential and which are negotiable. You may " +
        "be willing to compromise on the size of the kitchen, for example, but " +
        "not on a long commute or constant traffic noise.",
    },

    {
      kind: "h2",
      id: "seven-day-plan",
      text: "13. A simple seven-day plan for a more organised search",
    },
    {
      kind: "p",
      text:
        "If you are actively looking for a flat, a little structure can make " +
        "the process feel much more manageable.",
    },
    {
      kind: "table",
      head: ["Day", "What to do"],
      rows: [
        ["Day 1", "Set your budget. Decide your maximum rent, move-in date and essential requirements."],
        ["Day 2", "Start your search. Explore suitable listings across the major property websites."],
        ["Day 3", "Contact agents. Send enquiries, make follow-up calls and arrange viewings."],
        ["Day 4", "View properties. Check the exact location, floor, window direction, noise and condition."],
        ["Day 5", "Compare your options. Review total costs, commute, practical features and any concerns."],
        ["Day 6", "Prepare your application. Gather documents and clarify referencing requirements."],
        ["Day 7", "Follow up. Confirm the status of your applications and keep searching if necessary."],
      ],
    },
    {
      kind: "p",
      text:
        "This is a suggested routine, not a promise that you will find a " +
        "property within a week. In a competitive market, you may need to " +
        "repeat the process several times. The key is to stay organised without " +
        "allowing the search to take over your entire life — which is " +
        "exactly the part " +
        "[an alert bot can take off your hands](/guides/do-property-alert-bots-actually-work).",
    },

    {
      kind: "h2",
      id: "final-thoughts",
      text: "Find the right home, not just an available flat",
    },
    {
      kind: "p",
      text:
        "Renting in London takes time, energy and persistence. You may need to " +
        "send multiple enquiries, make phone calls, attend several viewings and " +
        "complete detailed paperwork before you finally receive your keys.",
    },
    {
      kind: "p",
      text:
        "But you can make the process more manageable by preparing in advance, " +
        "following up with agents, asking better questions and looking beyond " +
        "attractive photographs. Remember the details that really affect daily " +
        "life: the exact position of the building, which way the windows face, " +
        "the floor you live on, the noise outside and the journey to work.",
    },
    {
      kind: "p",
      text:
        "A flat is not just an address or a monthly payment. It is where you " +
        "sleep, relax, work, spend time with family and recharge after a busy " +
        "day in London. Start your search with a clear plan, compare properties " +
        "carefully and keep your priorities in focus.",
    },
    {
      kind: "callout",
      title: "Ready to take the next step?",
      text:
        "Set your criteria on [LondonHomeFinder.co.uk](/) and every new London " +
        "listing that matches reaches you within minutes of going live \u2014 or " +
        "[open the Telegram bot](bot:telegram) and set it up in the chat. Free " +
        "to try, no card needed.",
    },
  ],

  faq: [
    {
      q: "How long does it take to rent a flat in London?",
      a:
        "It varies. A well-prepared renter with flexible requirements may find " +
        "a suitable property relatively quickly, while a more specific search " +
        "can take several weeks or longer. Viewing availability, references and " +
        "the speed of communication all affect the timeline.",
    },
    {
      q: "Should I call a letting agent if they do not reply to my message?",
      a:
        "Yes. If you are seriously interested in a property, a polite phone " +
        "call during opening hours can help you confirm availability and " +
        "arrange a viewing. Agents receive many enquiries, and messages can " +
        "sometimes be missed.",
    },
    {
      q: "Is the exact position of a flat really important?",
      a:
        "Absolutely. Two flats in the same building can have different noise " +
        "levels, daylight, privacy and views. Always ask which direction the " +
        "windows face and what is directly outside them.",
    },
    {
      q: "Is a higher-floor flat always quieter?",
      a:
        "No. Higher floors may reduce some street-level noise, but the result " +
        "depends on the building, surrounding roads, aircraft, neighbouring " +
        "properties and window insulation. Assess the specific flat rather than " +
        "relying on the floor number alone.",
    },
    {
      q: "What is Goodlord used for?",
      a:
        "Goodlord provides software that letting agents and landlords can use " +
        "to manage tenant referencing and other parts of the tenancy process. " +
        "Depending on the agency, you may use it to submit information, " +
        "complete checks, review documents and sign your tenancy agreement " +
        "online.",
    },
    {
      q: "Can I rent a flat if I do not have a UK employment history?",
      a:
        "Possibly. The agent may ask for alternative evidence of income or " +
        "savings, or a suitable guarantor. Requirements depend on the " +
        "landlord's criteria and your individual circumstances, so explain your " +
        "situation early.",
    },
    {
      q: "What should I check before paying a deposit?",
      a:
        "Confirm that the property and agent are genuine, understand the " +
        "payment terms, check what the payment covers and ensure that the " +
        "tenancy deposit will be protected in an approved scheme where required.",
    },
    {
      q: "Where should I start looking for a flat in London?",
      a:
        "Start by defining your budget, commute and essential requirements. " +
        "Then watch the major portals for new listings, contact agents promptly " +
        "and arrange viewings for the options that best match your needs.",
    },
  ],

  related: ["do-property-alert-bots-actually-work", "renting-in-canary-wharf"],
};
