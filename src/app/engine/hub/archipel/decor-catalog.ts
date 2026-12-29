/**
 * Les décors qu'on pose sur une île construite : ceux de l'île principale (hub-props.ts),
 * choisis un par un. Écartés : ceux d'un seul lieu ou d'une route (tunnels, tabliers,
 * murs de circuit), ceux qui jouent un rôle (coffres, tremplins, boîtes, stèles), les
 * bêtes qui bougent, les géants. Des données seulement ; les règles de pose : decor.ts.
 *
 * Un `id` et le rang d'une variante s'enregistrent (archipel-save.ts) : ne jamais
 * renommer un décor, n'ajouter une variante qu'à la fin de sa liste. Un décor ajouté ou
 * changé : refaire ses vignettes (tools/archipel/decor_thumbs.py), donner son nom
 * (`arch.decor.<id>`). decor-catalog.spec.ts compare ces nombres aux modèles.
 */
import type { Paint } from "./paint";
import type { Range } from "./shapes";

/** Les familles du tiroir, dans l'ordre de la maquette */
export const DECOR_FAMILIES = [
  "trees",
  "rocks",
  "houses",
  "flowers",
  "party",
  "trackside",
  "big",
] as const;
export type DecorFamily = (typeof DECOR_FAMILIES)[number];

/**
 * Ce qui touche le sol : un rayon ; un rectangle (demi-largeur, demi-profondeur) ; deux
 * rectangles à plus et moins le troisième nombre (les pieds d'une arche)
 */
export type Foot =
  number | readonly [number, number] | readonly [number, number, number];

export interface DecorInfo {
  id: string;
  family: DecorFamily;
  /** Le biome dont la découverte le débloque ; null : dès l'arrivée */
  biome: Paint | null;
  /** Son type dans island.json (`propTypes`), le numéro de chacune de ses variantes */
  type: string;
  variants: readonly number[];
  /** À la taille 1 (px) : son pied, son emprise vue du ciel (un rayon), sa hauteur */
  foot: Foot;
  reach: number;
  high: number;
  /** Jusqu'où il descend sous le sol (px) : de quoi suivre une pente sans flotter */
  sink: number;
  /** Il arrête un kart */
  solid: boolean;
  on: "land" | "water" | "both";
  /** On passe dessous, à moins de cette hauteur (px) ; 0 : non */
  open: number;
  /** Les places qu'il prend sur les MAX_DECOR de l'île (decor.ts) */
  room: number;
  /** Au moins, au plus, à la pose ; 1 : la taille habituelle sur l'île */
  scale: Range;
}

/** Une unité des modèles, sur la carte (px) : island.ts HUB_PROP_SCALE */
export const MODEL_PX = 1.5;

interface More {
  scale?: readonly [number, number];
  solid?: false;
  on?: "water" | "both";
  open?: number;
  room?: number;
}

/** Une ligne du catalogue ; `size`, en unités de modèle : foot, reach, high, sink */
const row =
  (family: DecorFamily) =>
  (
    id: string,
    biome: Paint | null,
    type: string,
    variants: readonly number[],
    start: number,
    size: readonly [Foot, number, number, number],
    more: More = {}
  ): DecorInfo => {
    const [foot, reach, high, sink] = size;
    const [min, max] = more.scale ?? [start * 0.6, start * 1.6];
    return {
      id,
      family,
      biome,
      type,
      variants,
      foot:
        typeof foot === "number"
          ? foot * MODEL_PX
          : (foot.map((side) => side * MODEL_PX) as unknown as Foot),
      reach: reach * MODEL_PX,
      high: high * MODEL_PX,
      sink: sink * MODEL_PX,
      solid: more.solid ?? true,
      on: more.on ?? "land",
      open: (more.open ?? 0) * MODEL_PX,
      room: more.room ?? 1,
      scale: [Math.round(min * 100) / 100, Math.round(max * 100) / 100, start],
    };
  };

const trees = row("trees");
const rocks = row("rocks");
const houses = row("houses");
const flowers = row("flowers");
const party = row("party");
const trackside = row("trackside");
const big = row("big");

/** Les décors du tiroir, dans l'ordre */
export const DECORS: readonly DecorInfo[] = [
  // ---- Les arbres, les champignons ----
  trees("oak", null, "oak", [0], 1, [3, 14, 30, 0]),
  trees("birch", null, "birch", [0], 0.9, [2.5, 8.5, 30, 0]),
  trees("palm", null, "palm", [0], 1, [2.5, 22.5, 26, 0]),
  trees("bush", null, "bush", [0], 1, [5.8, 6, 5, 0], { solid: false }),
  trees("fruitTree", "meadow", "gardenprop", [8], 1, [1.5, 9, 18, 0]),
  trees("sakura", "sakura", "sakura", [0], 1.05, [3, 13.5, 25, 0]),
  trees("snowPine", "snow", "snowpine", [0], 1, [3, 16, 28, 0]),
  trees("cactus", "desert", "cactus", [0], 1, [3, 6.5, 16, 1]),
  trees(
    "giantShroom",
    "mushroom",
    "glowgiant",
    [3, 2, 1, 4, 5, 6],
    1.1,
    [4.5, 28.5, 51, 1],
    { scale: [0.5, 1.76] }
  ),
  trees("bamboo", "bamboo", "bamboogrove", [1], 1.1, [2.6, 12, 50, 0]),
  trees("toadstool", "forest", "mushroom", [0], 1, [6, 14.1, 23.6, 0]),
  trees("autumnTree", "forest", "woodland", [2], 1.05, [3, 13.5, 30, 0]),
  trees("mossyLog", "forest", "woodland", [8], 1, [[14, 3], 14.5, 8, 1]),
  trees("carrot", "forest", "soupprop", [2], 1.35, [5, 7.5, 26, 2], {
    scale: [0.5, 2.6],
  }),
  trees("broccoli", "forest", "soupprop", [4], 1.4, [4, 14.5, 37, 1], {
    scale: [0.5, 2.4],
  }),
  trees("swampTree", "swamp", "swamptree", [0, 2], 1.15, [3, 14.5, 30, 1]),
  trees("deadTree", "swamp", "deadtree", [0], 1, [2.5, 5.5, 18, 0]),
  trees("pine", "taiga", "pine", [0], 1.1, [3, 16, 28, 0]),
  trees("ghostTree", "taiga", "nordprop", [32], 1.25, [2, 9, 26, 1]),
  trees("dwarfBirch", "tundra", "tundraprop", [1], 1, [3.7, 4, 4, 0], {
    solid: false,
  }),
  trees("jungleTree", "jungle", "jungletree", [0], 1.15, [4, 16.5, 36, 0]),
  trees("planeTree", "city", "parisprop", [16], 1, [1.1, 12.5, 35, 0]),
  // ---- Les rochers, les pierres anciennes ----
  rocks("rock", null, "rock", [0], 0.7, [5, 7, 6, 1], { scale: [0.42, 1.9] }),
  rocks("boulder", null, "boulder", [0], 0.9, [9, 11, 13, 3], {
    scale: [0.54, 2.2],
  }),
  rocks("pebbles", null, "pebbles", [0, 1, 2, 5], 1.1, [7.1, 7.5, 1, 1], {
    solid: false,
  }),
  rocks("snowRock", "snow", "boulder", [1], 0.8, [9, 11, 13, 3], {
    scale: [0.48, 2],
  }),
  rocks("icePeak", "snow", "spire", [2], 0.75, [9, 10, 46, 5]),
  rocks("column", "desert", "ruincolumn", [0], 1, [3.5, 6, 30, 3]),
  rocks("bones", "desert", "bones", [0], 1, [8.6, 9, 2, 0], { solid: false }),
  rocks("mossRock", "bamboo", "rock", [7], 0.7, [5, 7, 6, 1], {
    scale: [0.42, 1.9],
  }),
  rocks("redRock", "redcanyon", "boulder", [2], 0.9, [9, 11, 13, 3], {
    scale: [0.54, 2.2],
  }),
  rocks("fairyChimney", "redcanyon", "hoodoo", [0], 1.05, [6.5, 8.5, 34, 35]),
  rocks("lavaRock", "volcano", "boulder", [4], 1.1, [9, 11, 13, 3], {
    scale: [0.66, 2.2],
  }),
  rocks("blackPeak", "volcano", "spire", [0], 0.85, [9, 10, 46, 5]),
  rocks("lichenRock", "tundra", "tundraprop", [2], 1, [3.2, 3.5, 3, 1]),
  rocks("cairn", "rock", "alpinesite", [512], 1.1, [1.6, 2, 5, 0]),
  rocks(
    "crystals",
    "crystalwaste",
    "crystal",
    [3, 2, 4, 1, 7, 8],
    1,
    [7, 13.5, 28, 3],
    { scale: [0.4, 1.6] }
  ),
  rocks(
    "petrified",
    "crystalwaste",
    "petrified",
    [3, 4, 5],
    1,
    [[13, 4], 15.5, 17, 2],
    { room: 2 }
  ),
  rocks("stalagmites", "crystalwaste", "mineprop", [64], 1.05, [5, 8.5, 16, 1]),
  rocks("basalt", "basalt", "basaltprop", [1], 1.2, [8, 10.5, 26, 4]),
  rocks("orangeRock", "blacksand", "basaltprop", [16], 1, [3, 3, 3, 0]),
  rocks("sandstone", "sandstone", "sandstoneprop", [64], 0.95, [6, 9, 8, 1], {
    scale: [0.57, 2],
  }),
  // ---- Les maisons, la ferme ----
  houses("house", null, "house", [0], 1.35, [[15, 12], 21.5, 27, 35]),
  houses("cottage", null, "cottage", [0], 1.3, [[12, 10], 18, 22, 3]),
  houses("haystack", null, "haystack", [0], 1.05, [[7, 9.5], 10, 13, 0]),
  houses("barn", "meadow", "barn", [0], 1.35, [[18, 13], 24, 28, 3]),
  houses("well", "meadow", "well", [0], 0.6, [5, 7, 12, 2]),
  houses("sheep", "meadow", "livestock", [0], 0.4, [[2.6, 5.5], 6, 8, 0]),
  houses("cow", "meadow", "livestock", [1, 2], 0.4, [[2.6, 5.5], 8, 9, 0]),
  houses("fishHut", "beach", "fishhut", [0], 1.05, [[10, 9], 18.5, 20, 35], {
    on: "both",
  }),
  houses("shrine", "sakura", "highsite", [1], 1.3, [[9, 9], 12, 18, 3]),
  houses("igloo", "snow", "igloo", [0], 0.8, [15, 17.5, 12, 0]),
  houses("chalet", "snow", "chalet", [1, 0], 1.1, [[11, 9], 18.5, 32, 35]),
  houses("tent", "desert", "tent", [0], 1.15, [[11, 7], 16, 12, 0]),
  houses("diner", "desert", "opensite", [1], 1.25, [[12, 7], 14, 13, 2]),
  houses("marsDome", "redcanyon", "marsbase", [1], 1, [15.5, 18, 17, 1]),
  houses("tepee", "tundra", "tundraprop", [8], 1.2, [7.5, 9, 17, 0]),
  houses("shepherdHut", "rock", "alpinesite", [128], 1.1, [
    [9.3, 6.3],
    12.5,
    14,
    3,
  ]),
  houses("jungleHut", "jungle", "hut", [0], 0.8, [[9, 9], 17, 24, 2]),
  houses(
    "gorgeHouse",
    "gorge",
    "gorgehouse",
    [1],
    1.15,
    [[5.5, 5.5], 10, 50, 2],
    { room: 3 }
  ),
  houses("townHouses", "city", "homeprop", [16], 1, [[17, 11], 21, 21, 8]),
  houses(
    "shop",
    "city",
    "shopprop",
    [65_537, 131_074, 1_048_592, 262_176, 526_336],
    1,
    [[17, 13], 28.5, 38, 8],
    { room: 2 }
  ),
  // ---- Les fleurs, ce qui pousse au ras du sol et sur l'eau ----
  flowers("flowers", null, "flowers", [0], 0.9, [2, 3, 4, 0], { solid: false }),
  flowers("tallGrass", null, "grass", [0], 1, [1.3, 2, 4, 0], { solid: false }),
  flowers("fern", "forest", "fern", [0], 1.15, [0.9, 7, 4, 0], {
    solid: false,
  }),
  flowers("pumpkins", "forest", "potageprop", [8], 1.4, [4.4, 4.5, 4, 0], {
    solid: false,
  }),
  flowers("reeds", "swamp", "reeds", [0], 0.8, [2.1, 4, 12, 0], {
    solid: false,
    on: "both",
  }),
  flowers("lilyPads", "swamp", "lilypads", [0], 1.1, [7.7, 8, 2, 0], {
    solid: false,
    on: "water",
  }),
  flowers(
    "glowShrooms",
    "mushroom",
    "glowcluster",
    [4, 2, 3, 1, 5, 6],
    1,
    [5.1, 5.5, 6, 1],
    { solid: false }
  ),
  flowers("heliconia", "jungle", "undergrowth", [2], 0.8, [1.8, 6.5, 10, 0], {
    solid: false,
  }),
  flowers("cottonGrass", "tundra", "tundraprop", [16], 1, [1.6, 2, 4, 0], {
    solid: false,
  }),
  flowers("thrift", "basalt", "basaltprop", [8], 1, [1.8, 2, 4, 0], {
    solid: false,
  }),
  // ---- La fête, ce qu'on pose pour le plaisir ----
  party("parasol", null, "beachprop", [1], 1.05, [0.9, 10, 11, 1]),
  party("sandCastle", "beach", "beachprop", [8], 1.1, [3.6, 5.5, 8, 1]),
  party("surfboard", "beach", "beachprop", [2], 0.95, [1.2, 3, 12, 1]),
  party("bulbs", "meadow", "opensite", [64], 0.95, [12.4, 12.5, 11, 1], {
    scale: [0.57, 2],
    solid: false,
  }),
  party("dancefloor", "meadow", "opensite", [32], 1.25, [
    [11.5, 8.6],
    16.5,
    13,
    1,
  ]),
  party(
    "torii",
    "sakura",
    "dojohall",
    [32],
    0.5,
    [[2.7, 2.7, 26], 38.5, 35, 1],
    { scale: [0.3, 2], open: 21 }
  ),
  party("foxStatue", "sakura", "highsite", [4], 1.3, [1.7, 2.5, 8, 1]),
  party("snowman", "snow", "snowman", [0], 0.4, [4.6, 7.5, 20, 0], {
    scale: [0.24, 1.2],
  }),
  party("prayerFlags", "snow", "alpinesite", [4], 0.9, [12.4, 12.5, 12, 1], {
    scale: [0.54, 2],
    solid: false,
  }),
  party("buriedCar", "desert", "opensite", [16], 1.2, [[2.2, 3], 4, 8, 1]),
  party("orangeLantern", "bamboo", "bamboogrove", [64], 1.1, [0.6, 5.5, 12, 0]),
  party("campfire", "taiga", "vikingprop", [8], 1.2, [4.2, 8.5, 6, 0]),
  party("runeStone", "taiga", "nordprop", [1], 1.45, [3, 3, 12, 2]),
  party("tiki", "jungle", "tiki", [0], 0.65, [2.5, 4.5, 18, 0]),
  party("robot", "forgevalley", "lavaprop", [16], 1, [3.4, 6, 18, 0]),
  party("gazebo", "city", "palaisprop", [512], 1, [12, 13.5, 33, 0], {
    room: 2,
  }),
  party("fountain", "city", "tourplace", [2], 0.9, [10, 10.5, 15, 1], {
    room: 4,
  }),
  // ---- Les bords de piste, les lumières ----
  trackside("fence", null, "fence", [0], 0.75, [[8, 1], 9, 5, 0]),
  trackside("hedge", null, "hedge", [0], 0.85, [[8, 1.8], 8.5, 6, 0]),
  trackside("tyres", null, "tinaprop", [2], 0.7, [[6.3, 2.1], 6.5, 4, 0]),
  trackside("raceFlag", null, "tinaprop", [4], 1, [0.4, 7.5, 16, 0]),
  trackside("billboard", "meadow", "tinaprop", [16], 1.2, [
    [7.2, 0.8],
    7.5,
    10,
    0,
  ]),
  trackside("roadLantern", "meadow", "roadlight", [1], 1, [0.5, 4, 8, 2]),
  trackside("paperLantern", "sakura", "roadlight", [2], 1, [0.4, 4.5, 9, 2]),
  trackside("fireBowl", "desert", "roadlight", [4], 1, [0.8, 2, 9, 1]),
  trackside("logWall", "forest", "potageprop", [16, 32], 1, [
    [8, 1.6],
    8.5,
    12,
    1,
  ]),
  trackside(
    "palisade",
    "taiga",
    "vikingprop",
    [1],
    1.5,
    [[18, 1.6], 18.5, 14, 6],
    { scale: [0.9, 2] }
  ),
  trackside("workLight", "wasteland", "roadlight", [16], 1, [0.8, 3, 10, 1]),
  trackside("oilDrum", "wasteland", "barrel", [0], 0.35, [4.2, 4.5, 10, 0], {
    scale: [0.21, 1],
  }),
  trackside("minecart", "forgevalley", "minecart", [0], 1, [
    [4.2, 5],
    13,
    13,
    0,
  ]),
  trackside("nets", "blacksand", "basaltprop", [32], 1.05, [3, 6.5, 9, 0]),
  trackside("car", "city", "homeprop", [64, 128, 256], 1, [
    [4.8, 2.1],
    5.5,
    3,
    0,
  ]),
  trackside("streetLamp", "city", "parisprop", [128], 1, [0.9, 2, 15, 0]),
  trackside(
    "trafficLight",
    "city",
    "trafficlight",
    [0],
    0.6,
    [0.6, 2.5, 15, 0]
  ),
  trackside("neonEdge", "city", "raceedge", [1, 2], 1, [9.1, 9.5, 2, 0], {
    solid: false,
  }),
  trackside("neonArrows", "city", "raceedge", [4, 8], 1, [0, 9.5, 9, 2], {
    solid: false,
  }),
  trackside("buoy", "city", "portprop", [64, 128], 1.4, [1.8, 2, 5, 1], {
    on: "water",
    room: 2,
  }),
  // ---- Les grands décors ----
  big("windmill", null, "windmill", [0], 1.4, [9, 16, 43, 3]),
  big("grandstand", "meadow", "tinastand", [1], 1.1, [[38, 13], 41, 26, 35], {
    room: 4,
  }),
  big("lighthouse", "beach", "lighthouse", [0], 1.05, [9.5, 9.5, 62, 35]),
  big("pagoda", "sakura", "dojohall", [16], 1.1, [[20, 20], 28.5, 85, 35], {
    room: 2,
  }),
  big("obelisk", "desert", "obelisk", [0], 1.1, [5, 7.5, 40, 3]),
  big("colossus", "desert", "colossus", [0], 1.2, [[16, 20], 30.5, 67, 5]),
  big("shroomTree", "mushroom", "champiprop", [256], 1, [15, 40, 101, 2]),
  big(
    "branchArch",
    "mushroom",
    "champiprop",
    [8],
    1,
    [[4.5, 4.5, 33], 38, 49, 1],
    { scale: [0.6, 1.8], open: 33 }
  ),
  big(
    "stoneArch",
    "redcanyon",
    "stonearch",
    [0],
    1.15,
    [[6, 5, 25], 35, 57, 1],
    { scale: [0.7, 2.4], open: 30 }
  ),
  big("rocket", "redcanyon", "marsbase", [64], 1.3, [3.6, 7.5, 38, 0]),
  big("soupPot", "forest", "soupprop", [1], 1.4, [23, 23.5, 49.8, 35], {
    room: 2,
  }),
  big("blastFurnace", "volcano", "lavaworks", [4], 1, [[36, 14], 45, 92, 35], {
    room: 2,
  }),
  big(
    "vikingGate",
    "taiga",
    "nordprop",
    [16],
    1.4,
    [[1.8, 1.8, 11], 14, 25, 4],
    { scale: [0.8, 2.4] }
  ),
  big("hotSpring", "rock", "highsite", [16], 1.1, [[13.8, 9.5], 16.5, 4, 2]),
  big("jungleTemple", "jungle", "temple", [0], 0.6, [[30, 30], 42.5, 51, 3], {
    scale: [0.36, 1.2],
  }),
  big("gears", "gorge", "gorgeworks", [8], 1.2, [[17, 5.5], 21.5, 36, 4], {
    room: 5,
  }),
  big("windPump", "gorge", "gorgeworks", [2], 1.2, [[5.8, 5.8], 17, 56, 2], {
    room: 5,
  }),
  big("forge", "forgevalley", "forge", [0], 1.2, [[32, 22], 41.5, 97, 35]),
  big(
    "sandNeedle",
    "sandstone",
    "sandstoneprop",
    [1],
    0.6,
    [14, 18.5, 198, 8],
    { scale: [0.3, 1] }
  ),
  big("building", "city", "homeprop", [1, 2, 2048, 4, 8], 1, [
    [17, 11],
    22.5,
    83,
    8,
  ]),
  big(
    "skyscraper",
    "city",
    "villeprop",
    [1, 2, 8],
    0.7,
    [[35, 34], 49.5, 186, 3],
    { scale: [0.42, 1.1] }
  ),
];

const BY_ID = new Map(DECORS.map((info) => [info.id, info]));

/** Un décor du catalogue ; undefined : inconnu */
export const decorInfo = (id: string): DecorInfo | undefined => BY_ID.get(id);

/** La vignette d'une variante (son rang) */
export const decorImage = (id: string, variant: number) =>
  `assets/hub/archipel/decor/${id}-${variant}.webp`;
