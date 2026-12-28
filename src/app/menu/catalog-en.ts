import type { EffectId } from "./catalog";

/**
 * The garage's catalogue in English, by id (catalog.ts holds the French): the parts'
 * names and descriptions, the effects, the pilots' talents and nicknames, the cylinder
 * classes' names. The proper names (Kart, Drakkar, Carotte, Riff…) stay as they are.
 */

/** The parts (vehicles, wheels, accessories), by id */
export const PARTS_EN: Record<string, { name: string; description: string }> = {
  kart: {
    name: "Kart",
    description: "Tube frame, side pods in the pilot's colours",
  },
  drakkar: {
    name: "Drakkar",
    description: "Dragon's head, shields along the sides",
  },
  carotte: {
    name: "Carotte",
    description: "A carrot on wheels, leaves in the wind",
  },
  kaminari: {
    name: "Kaminari",
    description: "Angular coupé, big wing and four round tail lights",
  },
  tsubame: {
    name: "Tsubame",
    description: "A small roofless sports car, light and quick as a swallow",
  },
  monoplace: {
    name: "Single-seater",
    description: "Thin nose, fat tyres: built for speed",
  },
  "moto-neon": {
    name: "Neon bike",
    description: "Long and low, it leans into the turns",
  },
  tracteur: {
    name: "Tractor",
    description: "Huge rear wheels and a bale of straw",
  },
  carpe: {
    name: "Flying carp",
    description: "A lucky cloth carp, its scales in the wind",
  },
  nuage: {
    name: "Wukong's cloud",
    description: "A golden cloud that floats without a single wheel",
  },
  rover: {
    name: "Mars rover",
    description: "Six wheels, a camera on its mast and two solar panels",
  },
  traineau: {
    name: "Santa's sleigh",
    description: "Two golden runners, jingle bells and a sack full of presents",
  },
  fusee: {
    name: "Champion's rocket",
    description: "Three wheels, three fins and one very big engine",
  },
  none: { name: "None", description: "The kart as it leaves the factory" },
  wing: { name: "Spoiler", description: "Holds better when drifting" },
  echappement: { name: "Exhaust", description: "Picks up speed faster" },
  "pare-choc": {
    name: "Bumper",
    description: "Pushes the others, turns a bit less",
  },
  antenne: { name: "Antenna", description: "More luck with the boxes" },
  jet: { name: "Jet engine", description: "Longer mini-turbos" },
  anchor: { name: "Anchor", description: "Can't be pushed around" },
  umbrella: { name: "Umbrella", description: "No sliding in the rain" },
  "dune-crest": {
    name: "Dune crest",
    description: "Grips the sand, one more heart against the bosses",
  },
  bumper: {
    name: "Bumpers",
    description: "Bounces back the karts that hit you",
  },
  magnet: { name: "Magnet", description: "Pulls in nearby items" },
  smoke: { name: "Smoke bomb", description: "A cloud that hides your trail" },
  decoy: { name: "Decoy", description: "A fake kart that draws the fire" },
  standard: { name: "Classic", description: "All-round, no surprises" },
  slicks: { name: "Slick", description: "Fast on dry ground" },
  rain: { name: "Rain", description: "Grip on wet ground" },
  offroad: { name: "Off-road", description: "At ease off the track" },
  // (à la boutique)
  "wind-up-key": {
    name: "Wind-up key",
    description: "Three turns and off it goes, a little slower at the top",
  },
  "cle-kermesse": {
    name: "Merry-Go-Round Key",
    description: "Patch looked for it everywhere. So did the carousel",
  },
  "travel-trunk": {
    name: "Travel trunk",
    description: "Fully loaded: hard to push around, but it slides more",
  },
  horseshoe: {
    name: "Horseshoe",
    description: "Luck up front, and a bit of iron to drag along",
  },
  "white-walls": {
    name: "White walls",
    description: "Boulevard elegance: supple, and in no hurry",
  },
  "solid-discs": {
    name: "Solid discs",
    description: "Not a single hole: they fly, once they get going",
  },
  "wire-wheels": {
    name: "Wire wheels",
    description: "Tall and thin: quick to steer, quicker to let go",
  },
  // (chez les marchands de zone)
  "taxi-antenna": {
    name: "Taxi aerial",
    description: "Honking yellow. The boxes take you for a fare",
  },
  "frosted-wing": {
    name: "Frosted wing",
    description: "Holds the drift, and the cold",
  },
  "molten-bumper": {
    name: "Molten bumper",
    description: "Shoves the others. Do not touch: fresh from the forge",
  },
  "copper-wing": {
    name: "Copper wing",
    description: "Polished by the sand, daily, free of charge",
  },
  "rusty-exhaust": {
    name: "Rusty exhaust",
    description: "It coughs, it splutters, it picks up faster",
  },
  "buoy-bumper": {
    name: "Buoy bumper",
    description: "Shoves the others, and floats if you insist",
  },
};

/** The vehicle's effects, by id */
export const EFFECTS_EN: Record<
  EffectId,
  { name: string; description: string }
> = {
  flame: {
    name: "Exhaust flame",
    description: "When boosting and speeding up",
  },
  neon: { name: "Underglow neon", description: "A glow under the frame" },
  trail: { name: "Boost trails", description: "Behind the rear wheels" },
};

/** Each pilot's talent, by driver id */
export const TALENTS_EN: Record<string, { name: string; description: string }> =
  {
    "dark-bald": {
      name: "Dark side",
      description: "Slows down the karts close by a little.",
    },
    loki: { name: "Viking heart", description: "Takes hits better." },
    tooney: {
      name: "Toon bounce",
      description: "Gets going faster after a fall, in the water or the void.",
    },
    "hat-trick": {
      name: "Sleight of hand",
      description: "A used item sometimes stays in hand.",
    },
    "turbo-tina": {
      name: "Cannon start",
      description: "A little turbo at the start, longer ones for a good start.",
    },
    "captain-bolt": {
      name: "Lightning rod",
      description: "Unharmed by the Lightning Strike's bolts.",
    },
    "nonna-nitro": {
      name: "Secret recipe",
      description: "Her shield protects her longer.",
    },
    "rex-rumble": {
      name: "Roar",
      description: "Pushes lighter karts aside harder.",
    },
    "ninja-drift": {
      name: "Shadow",
      description: "Mini-turbos charge faster.",
    },
    "chef-pepper": {
      name: "Chili",
      description: "Boosts from items last longer.",
    },
    "luna-star": {
      name: "Shooting star",
      description: "Faster at night, and wherever the sun can't reach.",
    },
    "punk-fox": {
      name: "Riff",
      description: "Recovers faster after a spin.",
    },
    "capitaine-fantome": {
      name: "Misty eye",
      description: "His spectral lantern shines almost twice as far.",
    },
    "dj-neon": {
      name: "On the beat",
      description: "His start gauge lingers in the green.",
    },
  };

/** The pilots' nicknames (the common words translated, the names kept), by driver id */
export const NICKNAMES_EN: Record<string, string> = {
  loki: "The Viking",
  "punk-fox": "Riff",
  "turbo-tina": "Green Light",
  "captain-bolt": "Ampère",
  tooney: "Toon",
  "ninja-drift": "Shadow",
  "hat-trick": "The Magician",
  "luna-star": "Comet",
  "nonna-nitro": "Granny Turbo",
  "rex-rumble": "T-Rex",
  "chef-pepper": "Chili",
  "dark-bald": "The Bald Shadow",
  "capitaine-fantome": "The Ghost",
  "dj-neon": "The Mixer",
};

/** The circuits that have an English name (the others keep theirs), by id */
export const CIRCUIT_NAMES_EN: Record<string, string> = {
  riviera: "Riviera Grand Prix",
};

/** A circuit's name in this language */
export const circuitName = (id: string, name: string, language: string) =>
  (language === "en" && CIRCUIT_NAMES_EN[id]) || name;

/** The cylinder classes' names, by id */
export const DIFFICULTY_NAMES_EN: Record<string, string> = {
  cc50: "Easy",
  cc100: "City",
  cc150: "Turbo",
  cc200: "Nitro",
};
