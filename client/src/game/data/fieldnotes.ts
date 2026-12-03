// Field notes: one or two plain, factual sentences about the real war behind a unit or a mechanic. Each is shown the
// first time the player meets it (a unit fielded or seen, a building, an event) and they are all in the manual.
// Keep them sourced (see ABOUT_SOURCES), dated where numbers change, and even-handed: they describe, they do not cheer.

export interface FieldNote {
  id: string;
  title: string;
  text: string;
  /** shown when the player fields one of these units or first sees one of the enemy's */
  units?: string[];
  /** shown when the player has or first sees one of these buildings */
  structs?: string[];
  /** shown only to this side (0 Ukraine, 1 Russia) */
  side?: number;
}

export const FIELD_NOTES: FieldNote[] = [
  {
    id: 'fpv',
    title: 'FPV drones',
    text: 'First-person-view drones are small racing quadcopters fitted with a warhead and flown through a video headset. By 2024 Ukraine and Russia were each building more than a million a year, and drones had become a leading cause of losses on the front.',
    units: ['fpv'],
  },
  {
    id: 'fiber',
    title: 'Fibre-optic drones',
    text: 'Some FPVs trail a hair-thin glass fibre, often ten kilometres or more of it, instead of using a radio link, so jammers cannot stop them. Russian units used them widely in the Kursk region in early 2025, and Ukraine fielded its own soon after.',
    units: ['fiberFpv'],
  },
  {
    id: 'jamming',
    title: 'Electronic warfare',
    text: 'Most drones are flown by radio, so both armies cover the front with jammers that drown the control and video links or confuse satellite navigation. Each side keeps changing frequencies, and the jammers keep following.',
    units: ['jammer'],
  },
  {
    id: 'geran',
    title: 'Shahed and Geran waves',
    text: "The Geran-2 is Russia's own production of Iran's Shahed-136, a slow propeller drone with a warhead of around 50 kg. Russia launches them in waves, many aimed at power stations and cities, and in 2025 at times sent more than 700 drones and decoys in a single night.",
    units: ['geran', 'geran3', 'geran5', 'gerbera'],
  },
  {
    id: 'f16',
    title: 'F-16s for Ukraine',
    text: 'Ukraine received its first F-16 fighters in the summer of 2024, given by Denmark, the Netherlands and Norway, with Belgium pledging more, after its pilots trained abroad. They have been used mostly to shoot down cruise missiles and drones, and some have been lost with their pilots.',
    units: ['f16'],
  },
  {
    id: 'lancet',
    title: 'The Lancet',
    text: 'The Lancet is a Russian loitering munition that circles over the front and dives onto a target, used above all against artillery and air defence, usually with a reconnaissance drone spotting for it.',
    units: ['lancet'],
  },
  {
    id: 'interceptor',
    title: 'Interceptor drones',
    text: 'From 2025 Ukraine built fast, cheap interceptor drones to ram Russian reconnaissance drones and Shaheds, at a fraction of the cost of an air-defence missile.',
    units: ['interceptor'],
  },
  {
    id: 'nets',
    title: 'Nets over the roads',
    text: 'Both armies have strung netting over kilometres of supply road, so that an FPV diving at a truck tangles in it before it gets there.',
    structs: ['net', 'netLine'],
  },
  {
    id: 'glide',
    title: 'Glide bombs',
    text: 'Russia fits old free-fall bombs with wings and satellite guidance so its aircraft can release them 40 km or more from the target, out of reach of most air defence. It dropped thousands of them a month in 2024.',
  },
  {
    id: 'grid',
    title: 'The power grid',
    text: "Russia has struck Ukraine's power system every winter since 2022. By 2024 about half of Ukraine's generating capacity had been damaged, destroyed or occupied, and blackouts became part of daily life.",
    structs: ['generator', 'powerPlant', 'pylon'],
  },
  {
    id: 'civilians',
    title: 'Civilians',
    text: "The UN's human rights monitoring mission had verified more than 13,000 civilians killed in Ukraine by mid-2025, and says the real number is higher. The end screen counts the civilian sites and vehicles each side hit.",
  },
  {
    id: 'dprk',
    title: 'North Korean troops',
    text: "In late 2024 North Korea sent around 11,000 to 12,000 soldiers to Russia's Kursk region, where they took heavy losses.",
    units: ['dprk'],
  },
  {
    id: 'defectors',
    title: 'Surrender hotline',
    text: 'Ukraine runs a hotline, "I Want to Live", for Russian soldiers who want to surrender; it says it has had tens of thousands of calls.',
    units: ['defector'],
  },
  {
    id: 'ruLosses',
    title: 'The cost to Russia',
    text: 'Russia does not publish its losses. By 2025 the BBC Russian Service and Mediazona had confirmed more than 100,000 Russian soldiers killed by name, from obituaries and public records, and they estimate the true toll is far higher.',
    side: 1,
  },
  {
    id: 'uaLosses',
    title: 'The cost to Ukraine',
    text: 'Ukraine publishes few figures on its own losses. In February 2025 its president said more than 46,000 Ukrainian soldiers had been killed; independent estimates are higher.',
    side: 0,
  },
];

/** where the facts in the field notes and the About page come from */
export const ABOUT_SOURCES: { name: string; url: string; what: string }[] = [
  {
    name: 'UN Human Rights Monitoring Mission in Ukraine (OHCHR)',
    url: 'https://www.ohchr.org/en/countries/ukraine',
    what: 'verified civilian casualties, monthly updates',
  },
  {
    name: 'Institute for the Study of War (ISW)',
    url: 'https://www.understandingwar.org/',
    what: 'daily assessments of the fighting',
  },
  {
    name: 'Royal United Services Institute (RUSI)',
    url: 'https://www.rusi.org/',
    what: 'studies of drone, electronic and artillery warfare',
  },
  {
    name: 'Center for Strategic and International Studies (CSIS)',
    url: 'https://www.csis.org/',
    what: 'analysis of drone and missile strikes and of the front',
  },
  {
    name: 'Oryx',
    url: 'https://www.oryxspioenkop.com/',
    what: 'equipment losses of both sides, each backed by a photo or video',
  },
  {
    name: 'Mediazona and BBC Russian Service',
    url: 'https://en.zona.media/',
    what: 'Russian military deaths confirmed by name',
  },
  {
    name: 'UNHCR Ukraine situation',
    url: 'https://data.unhcr.org/en/situations/ukraine',
    what: 'refugees and the internally displaced',
  },
];
