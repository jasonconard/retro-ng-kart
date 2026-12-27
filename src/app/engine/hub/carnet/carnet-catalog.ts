/**
 * The island's notebook (« Carnet de l'île », design/retro-ng-kart.pen): what there is
 * to find on island n°1. The places (70, docs/carnet/contenu.md with its grouping: the
 * lighthouses one entry, the heads with the colossi...; Gorge rouage's six places; the
 * south-west's Mars four, the north mountain's six (its rope bridge among them), the
 * north-west heights' four, the open lands' five, Lava Works' crater) and the wildlife
 * (39 species, the poorest biomes' pigeons, fire salamanders and giant snails the last
 * ones, and two curiosities out of the total: the wisps, Gorge rouage's airship; and
 * the rare animals, apart too: the white fox).
 * Coordinates in map px (28 672 × 20 480).
 * Its points are named as on the big map (island-places.ts: the lighthouses' stamps,
 * the villages, oases, colossi... of a place).
 */

import {
  BRANCH,
  FLOORS,
  OLD_TREE,
  VILLAGE,
  fromTree,
  treeH,
} from "../oldtree/old-tree";
import { SANCTUARY, STAGES, onIsland } from "../sanctuary/sanctuary";
import { fromNook, NOOKS } from "../progression/nooks";
import { TINY_WORLD } from "../progression/shrink";
import { fromVillage, TINY_VILLAGE } from "../tiny/tiny-village";
import { IslandPlaceType, islandPlaceNear } from "./island-places";
// The names of src/data/lieux.json laid over before islandPlaceNear reads them
import "./place-names";

export type CarnetRegionId =
  | "ville"
  | "campagne"
  | "sakura"
  | "bambou"
  | "nord"
  | "toundra"
  | "montagne"
  | "volcan"
  | "basalte"
  | "gres"
  | "desert"
  | "sud"
  | "cote";

export interface CarnetRegion {
  id: CarnetRegionId;
  name: string;
  /** Short, for the chips of the phones */
  short: string;
}

export const CARNET_REGIONS: readonly CarnetRegion[] = [
  { id: "ville", name: "Retro City et le port", short: "Retro City" },
  { id: "campagne", name: "La campagne", short: "Campagne" },
  { id: "sakura", name: "Collines sakura", short: "Sakura" },
  { id: "bambou", name: "La bambouseraie", short: "Bambous" },
  { id: "nord", name: "Forêts du nord", short: "Nord" },
  { id: "toundra", name: "La toundra", short: "Toundra" },
  { id: "montagne", name: "Les montagnes", short: "Montagnes" },
  { id: "volcan", name: "Jungle et volcan", short: "Volcan" },
  { id: "basalte", name: "La côte de basalte", short: "Basalte" },
  { id: "gres", name: "Les piliers de grès", short: "Grès" },
  { id: "desert", name: "Le grand désert", short: "Désert" },
  { id: "sud", name: "Marais et friches du sud", short: "Sud" },
  { id: "cote", name: "Le littoral", short: "Littoral" },
];

/** The island's biomes' names (island.json), for the places' chips and the filter */
export const CARNET_BIOMES: Record<string, string> = {
  city: "Ville",
  meadow: "Prairie",
  forest: "Forêt",
  sakura: "Collines sakura",
  taiga: "Taïga",
  rock: "Roche",
  snow: "Neige",
  jungle: "Jungle",
  volcano: "Volcan",
  desert: "Désert",
  swamp: "Marais",
  wasteland: "Friche",
  mushroom: "Forêt de champignons",
  redcanyon: "Canyon rouge",
  crystalwaste: "Désert de cristaux",
  gorge: "Gorge rouage",
  forgevalley: "Vallée des forges",
  helcrater: "Cratère du Valhalla",
  bamboo: "Bambouseraie",
  tundra: "Toundra",
  basalt: "Côte de basalte",
  sandstone: "Piliers de grès",
  beach: "Plage",
};

/** A place's point: where it is found (map px), its name when it has several */
export interface CarnetPoint {
  x: number;
  y: number;
  /** Its name on the map (island-places.ts; the lighthouses: a stamp's name each) */
  name?: string;
  /** Found from this height only (px over the sea: the sky's islands) */
  min?: number;
  /** Not found from over this height (px: under the giant mushroom's cap, not on it) */
  max?: number;
}

export interface CarnetPlace {
  id: string;
  name: string;
  region: CarnetRegionId;
  /** Its biome (CARNET_BIOMES) */
  biome: string;
  description: string;
  /** Its points: found near any of them (the first one is shown on the map) */
  points: readonly CarnetPoint[];
  /** Found within this distance of a point (map px, by the place's size) */
  radius: number;
  /** Its points are stamps to collect (all shown on its page) */
  stamps?: boolean;
  /**
   * Out of its region's tally (an ability is needed to get there): neither its medals
   * nor its challenges ask for it
   */
  apart?: boolean;
}

/** A region's places that count for it */
export function inRegion(place: CarnetPlace, region: CarnetRegionId): boolean {
  return place.region === region && !place.apart;
}

/** Small, medium, large places' radius (map px) */
const S = 160;
const M = 220;
const L = 300;

const p = (x: number, y: number, name?: string): CarnetPoint =>
  name ? { x, y, name } : { x, y };

/**
 * How far a point looks for its place's name (map px): the wide ones further off (the
 * ruins' obelisks are grouped over 4000 px, their name at their middle)
 */
const REACH: Partial<Record<IslandPlaceType, number>> = {
  area: 1500,
  ruins: 2000,
};

/** A point named as the map's place of that type there */
const at = (type: IslandPlaceType, x: number, y: number): CarnetPoint =>
  p(x, y, islandPlaceNear(type, x, y, REACH[type] ?? 900)?.name);

/** A place's name on the map (its only point's), else its own */
const nameAt = (type: IslandPlaceType, x: number, y: number, own: string) =>
  islandPlaceNear(type, x, y)?.name ?? own;

/** Une étape du sanctuaire, et la hauteur qu'on y a (px) */
function sealStage(k: number, room: number) {
  const { x, y } = onIsland(STAGES[k]);
  const h = SANCTUARY.base + STAGES[k].z;
  return { x, y, min: h - 6, max: h + room };
}

export const CARNET_PLACES: readonly CarnetPlace[] = [
  // ---- Retro City et le port ----
  {
    id: "retro-city",
    name: "Retro City",
    region: "ville",
    biome: "city",
    description:
      "Des avenues en damier, des gratte-ciel Art déco, des taxis jaunes et un grand parc au milieu, avec son lac. Le circuit longe le parc et coupe par la déviation des travaux. La nuit, tout clignote sous la pluie.",
    // (la ligne de départ dans la rue du nord, le lac du parc : tools/hub/retro_city.py)
    points: [p(3230, 12_440), p(3210, 12_820)],
    radius: L,
  },
  {
    id: "toit-neon",
    name: "Toit Néon",
    region: "ville",
    biome: "city",
    description: "Une arène tout en haut d'une tour. Le vertige est offert.",
    points: [p(4777, 10_400), p(4125, 10_350)],
    radius: M,
  },
  {
    id: "visite-urbaine",
    name: "Visite Urbaine",
    region: "ville",
    biome: "city",
    description:
      "Des immeubles haussmanniens à balcons, des platanes, des kiosques et des terrasses de café. Le circuit traverse une galerie marchande sous sa verrière, puis entre au restaurant : entre les tables, puis droit dans la cuisine du chef.",
    // (la ligne de départ sur le boulevard du nord, la galerie, le restaurant :
    // tools/hub/visite_urbaine.py)
    points: [p(4160, 14_010), p(3998, 14_610), p(4315, 14_390)],
    radius: M,
  },
  {
    id: "neon-harbour",
    name: "Neon Harbour",
    region: "ville",
    biome: "city",
    description:
      "Un port à conteneurs, vingt et une grues et des piles de caisses multicolores. Bonne chance pour se garer.",
    points: [p(2649, 9142), p(1900, 8700)],
    radius: L,
  },
  {
    id: "riviera",
    name: "Grand Prix Riviera",
    region: "ville",
    biome: "city",
    description:
      "Un port de yachts, un palace, une corniche au-dessus de la mer. Le circuit grimpe en ville, passe un tunnel, puis saute par-dessus le port. Les propriétaires des bateaux ferment les yeux.",
    // (la ligne de départ sur le quai, la terrasse du palace, le phare du môle :
    // docs/nuit/circuit-riviera/contrat.md)
    points: [p(3240, 11_300), p(3720, 10_450), p(2592, 11_060)],
    radius: M,
  },
  // ---- La campagne ----
  {
    id: "village",
    name: "Village du hub",
    region: "campagne",
    biome: "meadow",
    description:
      "Le point de départ de toutes les virées. Le puits au centre a entendu plus de dérapages que de vœux.",
    points: [p(10_895, 11_469)],
    radius: L,
  },
  {
    id: "moulins",
    name: "Les moulins à vent",
    region: "campagne",
    biome: "meadow",
    description:
      "Neuf moulins qui tournent même quand il n'y a pas de vent. Personne n'a jamais su pourquoi.",
    points: [
      at("windmills", 8748, 12_186),
      at("windmills", 7870, 11_467),
      at("windmills", 13_694, 10_731),
    ],
    radius: M,
  },
  {
    id: "fermes",
    name: "Les fermes",
    region: "campagne",
    biome: "meadow",
    description:
      "Granges rouges, potagers, enclos. Ralentis : les vaches ont la priorité.",
    points: [at("farm", 8454, 11_516), at("farm", 12_782, 10_639)],
    radius: M,
  },
  {
    id: "moulin-eau",
    name: "Moulins à eau du Grand fleuve",
    region: "campagne",
    biome: "meadow",
    description:
      "Trois roues qui tournent au fil du Grand fleuve. Un tour toutes les huit secondes, pas une de plus.",
    points: [
      at("watermill", 10_032, 11_824),
      at("watermill", 11_136, 9888),
      at("watermill", 12_128, 7392),
    ],
    radius: S,
  },
  {
    id: "tina",
    name: "Circuit Tina",
    region: "campagne",
    biome: "meadow",
    description:
      "Des tribunes en plein champ et un public qui crie ton nom. Enfin, presque.",
    points: [p(6863, 11_999)],
    radius: M,
  },
  {
    id: "tours-guet",
    name: "Les tours de guet",
    region: "campagne",
    biome: "meadow",
    description:
      "Deux vieilles tours de pierre, l'une dans les prés, l'autre au milieu des bois. La nuit, leur feu de signal s'allume pour personne.",
    points: [at("tower", 7200, 14_144), at("tower", 8464, 8464)],
    radius: S,
  },
  // (the open lands' meadow round the lake between Tina and the Gala,
  // tools/hub/open_lands.py: their sites in island.json; photos
  // assets/img/carnet/<id>.webp)
  {
    id: "guinguette-lac",
    name: "Guinguette du Lac",
    region: "campagne",
    biome: "meadow",
    description:
      "Un pavillon de bois au toit rayé rouge et blanc au bord du lac, sa piste de danse, son comptoir et ses guirlandes d'ampoules qui s'allument le soir. Une barque attend sur la rive, les canards font des ronds dans l'eau.",
    points: [p(7968, 13_856)],
    radius: M,
  },
  // La foire (fair/ ; tools/hub/prairie_fair.py) : son allée, son vallon
  {
    id: "foire",
    name: "La Foire aux Mille Ampoules",
    region: "campagne",
    biome: "meadow",
    description:
      "Elle devait rester trois jours, elle est là depuis douze ans. La grande roue emporte les karts, le manège aussi, et sous le chapiteau dix quilles attendent leur kart. La nuit, on la voit depuis le désert.",
    points: [p(12_330, 13_500)],
    radius: 300,
  },
  {
    id: "rucher-pres",
    name: "Rucher des Prés",
    region: "campagne",
    biome: "meadow",
    description:
      "Des ruches jaunes, bleues et blanches alignées sur leur banc au milieu des fleurs, la cabane de l'apiculteur et ses pots de miel. Ne klaxonne pas, elles travaillent.",
    points: [p(8560, 14_420)],
    radius: S,
  },
  // ---- Collines sakura ----
  {
    id: "dojo",
    name: "Dojo Sakura",
    region: "sakura",
    biome: "sakura",
    description:
      "Une arène de bois sous les cerisiers. On s'incline avant de foncer.",
    points: [p(5589, 6162), p(5498, 6450)],
    radius: M,
  },
  {
    id: "temple-sakura",
    name: "Temple sakura",
    region: "sakura",
    biome: "sakura",
    description:
      "Un petit sanctuaire en haut de ses marches, quatre lanternes et des pétales partout. Les marches se montent en kart, si tu as le courage.",
    points: [p(6304, 8304)],
    radius: S,
  },
  {
    id: "dedale-ninja",
    name: "Château du Dédale Ninja",
    region: "sakura",
    biome: "sakura",
    description:
      "Un château plein de pièges : flammes, shurikens, trappes. Le donjon regarde tout ça d'un air amusé.",
    points: [p(6442, 4457), p(6351, 5111)],
    radius: L,
  },
  {
    id: "village-ninja",
    name: "Village ninja caché",
    region: "sakura",
    biome: "sakura",
    description: "Tellement caché qu'il a cinq tours de guet.",
    points: [p(5447, 3191)],
    radius: M,
  },
  {
    id: "sanctuaire-renard",
    name: "Sanctuaire du Renard blanc",
    region: "sakura",
    biome: "sakura",
    description:
      "On y monte sous une rangée de torii vermillon. En haut, deux renards blancs gardent le petit sanctuaire, ses lanternes et ses plaquettes de vœux.",
    points: [p(6950, 2500)],
    radius: M,
  },
  // L'Allée des Mille Toriis (torii/ ; tools/hub/torii_coast.py) : la descente, la pagode,
  // la plage et son torii géant
  {
    id: "mille-toriis",
    name: "L'Allée des Mille Toriis",
    region: "sakura",
    biome: "sakura",
    description:
      "Un chemin de côte sous des dizaines de portes rouges, dont une les pieds dans la mer. Sept cloches y attendent qu'on les réveille. La nuit, des lanternes de papier dérivent sur l'eau.",
    points: [p(8765, 1215), p(7280, 1998), p(6860, 1888)],
    radius: 190,
  },
  {
    id: "semaphore-crete",
    name: "Sémaphore de la Crête",
    region: "sakura",
    biome: "sakura",
    description:
      "Un grand mât et ses bras articulés sur la crête, la maison du gardien à côté. Il parlait aux collines voisines bien avant les radios.",
    points: [p(7728, 3264)],
    radius: S,
  },
  // ---- La bambouseraie (tools/hub/bamboo_biome.py) ----
  // (Wukong's clearing in its bamboo grove, tools/hub/bamboo_grove.py: island.json's
  // "bosses", its middle; its id kept from the sakura hills' days: found as it was)
  {
    id: "bambouseraie",
    name: "Clairière des bambous",
    region: "bambou",
    biome: "bamboo",
    description:
      "Des bambous géants si serrés qu'on y voit à peine le ciel. Au milieu, une clairière ronde, un vieux temple mangé par la mousse et quelques bambous très hauts, coupés net, comme si quelqu'un aimait s'y percher.",
    points: [p(3344, 5328)],
    radius: L,
  },
  // (its discoveries: bamboo_biome.py PLACES, ALLEY)
  {
    id: "bambou-allee",
    name: "Allée des Lanternes",
    region: "bambou",
    biome: "bamboo",
    description:
      "Deux rangées de lanternes de pierre sous les bambous, un torii à chaque bout. Personne ne sait où elle menait, mais elle est très bien tenue.",
    points: [p(2805, 6220)],
    radius: M,
  },
  {
    id: "bambou-fontaine",
    name: "Fontaine des Moines",
    region: "bambou",
    biome: "bamboo",
    description:
      "Un bassin de pierre sous son petit toit, l'eau qui coule d'un bambou, une palissade et deux lanternes. On s'y rince les mains avant d'entrer dans la forêt, et le pare-brise aussi.",
    points: [p(3950, 6300)],
    radius: S,
  },
  {
    id: "bambou-oratoire",
    name: "Oratoire du Roi singe",
    region: "bambou",
    biome: "bamboo",
    description:
      "Un petit sanctuaire moussu sur la butte, des pierres tombées et un cairn. Les offrandes sont des pêches. Elles disparaissent toujours dans la nuit.",
    points: [p(4100, 4480)],
    radius: S,
  },
  // ---- Forêts du nord ----
  {
    id: "foret-potage",
    name: "Forêt Potage",
    region: "nord",
    biome: "forest",
    description:
      "Une forêt qui sent la soupe. Il y a une cuisine en plein bois et personne pour la garder.",
    points: [p(9799, 7102), p(9751, 7711)],
    radius: M,
  },
  {
    id: "champignons",
    name: "Forêt des champignons",
    region: "nord",
    biome: "mushroom",
    description:
      "Des champignons géants qui brillent de toutes les couleurs. Encore plus beau la nuit.",
    points: [at("area", 14_681, 7342)],
    radius: L,
  },
  // (son circuit, au sud-est de la forêt : l'arche du départ, le premier grand chapeau
  // des rebonds ; tools/hub/mushroom_forest.py)
  {
    id: "circuit-champignons",
    name: "Le circuit des Champignons",
    region: "nord",
    biome: "mushroom",
    description:
      "Une arche de branches, deux troncs creux, des chapeaux qui renvoient le kart de l'un à l'autre, puis un toboggan d'eau lumineuse qui file tout seul. Garde les mains sur le volant.",
    points: [p(15_120, 8580), p(15_605, 8150)],
    radius: M,
  },
  {
    id: "chateau-ruine",
    name: nameAt("castle", 11_840, 5984, "Château en ruine"),
    region: "nord",
    biome: "forest",
    description:
      "Quatre tours, une brèche et une cour pavée. Le roi est parti sans laisser d'adresse.",
    points: [at("castle", 11_840, 5984)],
    radius: M,
  },
  {
    id: "valhalla",
    name: "Valhalla",
    region: "nord",
    biome: "taiga",
    description:
      "La grande halle des pilotes tombés au combat. Ils ont gardé leurs casques.",
    points: [
      p(11_078, 4400),
      at("longhall", 11_826, 3032),
      at("longhall", 11_416, 3752),
    ],
    radius: L,
  },
  {
    // (a player's idea: the Viking village by the forest's lake, its great hall in
    // the middle, tools/hub/viking_village.py)
    id: "skjaldvik",
    name: nameAt("vikingvillage", 13_300, 5340, "Skjaldvik"),
    region: "nord",
    biome: "taiga",
    description:
      "Derrière sa palissade, des maisons longues aux têtes de dragon et un drakkar amarré au ponton. Le soir, tout le village se réchauffe autour du feu.",
    points: [at("vikingvillage", 13_300, 5340)],
    radius: L,
  },
  {
    id: "scierie-grands-pins",
    name: "Scierie des Grands Pins",
    region: "nord",
    biome: "taiga",
    description:
      "Une clairière dans la taïga, une scie circulaire sous son hangar, des piles de rondins et la cabane des bûcherons. Ça sent la résine et la sciure.",
    points: [p(10_000, 2450)],
    radius: M,
  },
  // ---- La toundra (tools/hub/tundra_biome.py PLACES) ----
  {
    id: "toundra-camp",
    name: "Camp du Gardien",
    region: "toundra",
    biome: "tundra",
    description:
      "Une tente de toile sur ses perches, un feu entre deux bancs, une peau qui sèche. Le gardien de la toundra n'est jamais là, mais le feu brûle toujours.",
    points: [p(13_080, 4340)],
    radius: M,
  },
  {
    id: "toundra-cercle",
    name: "Cercle des Aurores",
    region: "toundra",
    biome: "tundra",
    description:
      "Huit pierres levées en rond sur la bosse, un cairn au milieu. Celle du nord a des runes qui luisent. Par nuit claire, c'est d'ici qu'on voit le mieux les aurores.",
    points: [p(14_420, 4250)],
    radius: M,
  },
  {
    id: "toundra-combe",
    name: "Combe des Bois de renne",
    region: "toundra",
    biome: "tundra",
    description:
      "Des crânes de caribou et leurs grands bois tombés, éparpillés dans le creux. Les rennes y laissent leurs bois chaque printemps, et personne n'ose les ramasser.",
    points: [p(15_400, 4370)],
    radius: M,
  },
  // ---- Les montagnes ----
  {
    id: "frost-peak",
    name: "Frost Peak",
    region: "montagne",
    biome: "snow",
    description:
      "La station du col : chalets, guirlandes et bonshommes de neige. Les boules de neige, elles, roulent vers toi.",
    points: [p(16_332, 5535), at("summit", 16_418, 4225)],
    radius: L,
  },
  {
    id: "patinoire",
    name: "Patinoire Glacier",
    region: "montagne",
    biome: "snow",
    description:
      "Une arène sur un lac gelé, au pied des cascades. On y arrive par le tunnel du col : klaxonne, l'écho est génial.",
    points: [
      p(19_026, 6325),
      p(19_789, 6107),
      p(18_091, 5714),
      p(18_905, 5775),
    ],
    radius: M,
  },
  {
    id: "telepherique",
    name: "Téléphérique",
    region: "montagne",
    biome: "rock",
    description:
      "Deux cabines qui montent et descendent toute la journée. Le kart, lui, prend la route.",
    points: [at("cablecar", 18_392, 9208), at("cablecar", 18_149, 7984)],
    radius: M,
  },
  {
    id: "hameaux",
    name: "Hameaux de montagne",
    region: "montagne",
    biome: "rock",
    description:
      "Quelques chalets autour d'un puits, du bois empilé, et une vue imprenable.",
    points: [
      at("hamlet", 19_848, 4888),
      at("hamlet", 17_688, 5416),
      at("hamlet", 8696, 3576),
    ],
    radius: M,
  },
  {
    // (a player's idea: the skeleton in its little snow waste, its rib cage a tunnel,
    // tools/hub/dragon_bones.py)
    id: "squelette-dragon",
    name: "La cage du dragon",
    region: "montagne",
    biome: "snow",
    description:
      "Perdu dans un petit désert de neige, le squelette d'un dragon géant. Sa cage thoracique fait un tunnel : passe dessous, il ne mord plus.",
    points: [p(21_441, 4235)],
    radius: M,
  },
  // (the north mountain's places, tools/hub/alpine_north.py: their sites in
  // island.json)
  {
    id: "ermitage-nuees",
    name: "Ermitage des Nuées",
    region: "montagne",
    biome: "snow",
    description:
      "Accroché à la falaise au-dessus de la route du col : des murs blanchis, des toits en gradins, un clocher et des guirlandes de fanions qui claquent au vent. On y monte par un sentier raide.",
    points: [p(17_952, 3792)],
    radius: M,
  },
  {
    id: "refuge-grand-neve",
    name: "Refuge du Grand Névé",
    region: "montagne",
    biome: "snow",
    description:
      "Un refuge de pierre perdu au milieu des neiges, son toit blanc, ses fanions et sa lanterne. Le bois est rentré, le tonneau est plein : on peut attendre la fin de la tempête.",
    points: [p(16_080, 2976)],
    radius: S,
  },
  {
    id: "tour-guet-cimes",
    name: "Tour de guet des Cimes",
    region: "montagne",
    biome: "snow",
    description:
      "Une tour de pierre et sa guérite en bois sur une crête enneigée. D'en haut, on voit le squelette du dragon et toute la côte nord.",
    points: [p(20_656, 3776)],
    radius: S,
  },
  // (tools/hub/decks.py `cimes-passerelle`: the rope bridge from the watchtower's
  // shoulder over the hollow its trail climbs, its middle)
  {
    id: "pont-suspendu-cimes",
    name: "Pont suspendu des Cimes",
    region: "montagne",
    biome: "snow",
    description:
      "Des planches qui grincent, deux câbles, des cordes en guise de garde-corps et beaucoup de vide en dessous : le pont de corde file de la tour de guet vers l'éperon d'en face. Il tangue un peu. Tout en bas, le sentier serpente dans le ravin.",
    points: [p(20_477, 3753)],
    radius: S,
  },
  {
    id: "mine-filon-gris",
    name: "Mine du Filon gris",
    region: "montagne",
    biome: "rock",
    description:
      "Une galerie boisée creusée dans la paroi rocheuse, qui s'enfonce dans le noir. Des wagonnets rouillés sortent sur leurs rails jusqu'au tas de déblais, une lanterne veille à l'entrée. Le filon, lui, a disparu depuis longtemps.",
    points: [p(22_144, 3040)],
    radius: S,
  },
  {
    id: "bergerie-estives",
    name: "Bergerie des Estives",
    region: "montagne",
    biome: "rock",
    description:
      "Une cabane de berger en pierre sèche et son enclos, quelques moutons qui ne lèvent même pas la tête quand tu passes.",
    points: [p(13_840, 2080)],
    radius: M,
  },
  // (the north-west heights' places, tools/hub/highlands_west.py: their sites in
  // island.json; the shrine and the semaphore on the sakura hills, the sawmill in the
  // taiga, the hot springs here)
  {
    id: "sources-macaques",
    name: "Sources chaudes des Macaques",
    region: "montagne",
    biome: "rock",
    description:
      "Des bassins en terrasses dans leurs murets de pierre, l'eau turquoise qui déborde de l'un à l'autre et fume jour et nuit, un petit bain public au rideau bleu, et des macaques qui ne te laisseront pas leur place dans l'eau chaude.",
    points: [p(12_530, 2880)],
    radius: M,
  },
  // ---- Jungle et volcan ----
  {
    id: "jungle-volcanique",
    name: "Temple de la jungle",
    region: "volcan",
    biome: "jungle",
    description:
      "Un temple au fond de la jungle, des tikis qui te regardent passer et le volcan qui gronde derrière.",
    points: [p(24_169, 9124), p(24_250, 8782)],
    radius: L,
  },
  // (the valley's forges and its tunnel's foot; the crater, its own place below.
  // Its id kept: the places found before stay found)
  {
    id: "lava-works",
    name: "La vallée des forges",
    region: "volcan",
    biome: "forgevalley",
    description:
      "Des forges, des creusets et des wagonnets. Il fait chaud, très chaud. Au fond de la vallée, un tunnel creusé dans la roche file vers le cœur du volcan.",
    // (the valley's forges, its tunnel's foot: tools/hub/forge_valley.py,
    // volcano_crater.py)
    points: [at("forge", 25_600, 7600), p(24_687, 7689)],
    radius: L,
  },
  // (Lava Works' crater: its grandstands by the start line, the forges' tunnel's
  // mouth on its floor, the plunge's foot; tools/hub/lava_floor.py)
  {
    id: "fonderie-volcan",
    name: "Fonderie du Volcan",
    region: "volcan",
    biome: "volcano",
    description:
      "Au fond du cratère, une usine entière tourne autour d'un lac de lave : cheminées, grues, engrenages, wagonnets de minerai et robots soudeurs. La foule attend aux tribunes de Lava Works, et Boulon, le contremaître robot, accueille les pilotes à la sortie du tunnel.",
    points: [p(23_700, 6472), p(24_085, 6489), p(24_532, 4647)],
    radius: L,
  },
  // (the open lands' place on the volcano crater's rim, tools/hub/open_lands.py)
  {
    id: "observatoire-volcan",
    name: "Observatoire du Volcan",
    region: "volcan",
    biome: "volcano",
    description:
      "Une cabane orange et blanche sur ses pieds d'acier, perchée sur le bord du cratère. Les volcanologues écoutent le volcan respirer. La nuit, la balise rouge de leur mât se voit de loin.",
    points: [p(24_453, 4123)],
    radius: S,
  },
  // (the pirates' hideout on the north-east coast, tools/hub/pirate_cove.py: its
  // site in island.json)
  {
    id: "repaire-forbans",
    name: "Repaire des Forbans",
    region: "cote",
    biome: "rock",
    description:
      "Un canal taillé dans la falaise, invisible depuis la mer, et au bout un navire noir aux voiles déchirées, pavillon à tête de mort. Derrière son ponton, une grotte éclairée de lanternes s'enfonce dans la roche. Au fond, un coffre qui brille. Personne ne garde la porte… en apparence.",
    points: [p(22_184, 2370)],
    radius: S,
  },
  // ---- Le grand désert ----
  {
    id: "colosses",
    name: "Les colosses du désert",
    region: "desert",
    biome: "desert",
    description:
      "Des géants de pierre assis face à la route, et des têtes ensablées dont le reste est en dessous. Mieux vaut ne pas creuser.",
    points: [
      at("colossus", 14_680, 15_720),
      at("colossus", 16_488, 17_944),
      at("colossus", 24_152, 17_272),
      at("colossus", 16_904, 15_656),
      at("colossus", 26_056, 15_384),
    ],
    radius: M,
  },
  {
    id: "oasis",
    name: "Oasis et caravansérails",
    region: "desert",
    biome: "desert",
    description:
      "Un bassin, des palmiers, et une cour où l'on entre en kart. Le seul endroit frais à des kilomètres.",
    points: [
      at("oasis", 16_696, 12_616),
      at("caravanserai", 16_318, 12_790),
      at("oasis", 21_528, 16_168),
      at("oasis", 23_512, 15_112),
    ],
    radius: M,
  },
  {
    id: "ruines",
    name: "Ruines du désert",
    region: "desert",
    biome: "desert",
    description:
      "Des colonnes debout, d'autres couchées, et des obélisques qui pointent vers le ciel.",
    points: [
      at("ruins", 14_952, 13_688),
      at("ruins", 21_128, 12_392),
      at("ruins", 18_440, 19_080),
    ],
    radius: M,
  },
  // (la Mine de cristaux : le portique de son entrée dans le désert de cristaux, sa
  // ligne de départ dans la caverne ; tools/hub/crystal_mine.py)
  {
    id: "mine-cristaux",
    name: "La Mine de cristaux",
    region: "desert",
    biome: "crystalwaste",
    description:
      "Au milieu des cristaux géants, un portique de bois et une tranchée qui plonge sous la butte de roche sombre, puis une caverne pleine de cristaux. Les montagnes russes sur tréteaux t'attendent : accroche-toi dans la spirale.",
    points: [p(26_204, 15_234), p(26_504, 14_854)],
    radius: M,
  },
  {
    id: "vaisseau-alien",
    name: "Vaisseau alien écrasé",
    region: "desert",
    biome: "desert",
    description:
      "Une soucoupe plantée dans son cratère, un aileron cassé. Tout là-haut, le vaisseau mère est venu la chercher.",
    points: [p(19_210, 14_540), p(19_178, 15_476)],
    radius: L,
  },
  // (le Vaisseau alien : le cercle de son rayon tracteur au fond du cratère du crash, son
  // hangar en l'air ; tools/hub/alien_mothership.py)
  {
    id: "vaisseau-mere",
    name: "Le vaisseau mère",
    region: "desert",
    biome: "desert",
    description:
      "Un cercle de lumière au fond du cratère, et tout là-haut une soucoupe géante. Roule dans le rayon : il t'aspire jusqu'au hangar, où t'attend un circuit entre les étoiles.",
    points: [p(18_960, 14_760)],
    radius: M,
  },
  // (la Station orbitale : son volume d'espace caché, atteint par le téléporteur du
  // hangar du vaisseau mère ; tools/hub/orbital_station.py)
  {
    id: "station-etoiles",
    name: "La station dans les étoiles",
    region: "desert",
    biome: "desert",
    description:
      "Le socle du hangar s'allume, un éclair blanc… et te voilà là-haut. Des modules, une grande roue, une planète immense, et une route qui se tord et fait des loopings dans le vide.",
    points: [p(2840, 22_900)],
    radius: M,
  },
  {
    id: "crater",
    name: "Cratère",
    region: "desert",
    biome: "desert",
    description:
      "Une arène creusée dans le sol. Ce qui l'a creusée n'est jamais reparti.",
    points: [p(15_575, 14_751)],
    radius: M,
  },
  {
    id: "canyon-rouge",
    name: "Canyon rouge",
    region: "desert",
    biome: "redcanyon",
    description:
      "Des terrasses rouges, des cheminées de fée et huit arches de pierre.",
    points: [
      p(21_000, 13_300),
      at("canyon", 22_800, 13_600),
      p(24_200, 14_200),
    ],
    radius: L,
  },
  {
    id: "gorge-rouage",
    name: "Gorge rouage",
    region: "desert",
    biome: "gorge",
    description:
      "Un plateau vert planté dans le désert, fendu par une gorge aux falaises rouges. On y entre par le sud ; au fond, l'arche de la course Cité rouage et son mur à grimper.",
    points: [p(19_344, 18_416), p(20_119, 18_327), p(19_132, 17_500)],
    radius: L,
  },
  // (Gorge rouage's places, tools/hub/gorge_places.py: their sites in island.json)
  {
    id: "tourelles",
    name: "Les Tourelles",
    region: "desert",
    biome: "gorge",
    description:
      "Des maisons-tours aux toits pointus adossées à la falaise, des passerelles, des potagers en terrasses. La nuit, les fenêtres s'allument une à une.",
    points: [p(17_960, 17_150)],
    radius: M,
  },
  {
    id: "source-laiton",
    name: "Source de Laiton",
    region: "desert",
    biome: "gorge",
    description:
      "Tout en haut de la gorge, l'eau sort de la roche. Quelqu'un lui a construit une fontaine en laiton, avec sa pompe et son manomètre.",
    points: [p(19_570, 16_650)],
    radius: S,
  },
  {
    id: "belvedere-lacets",
    name: "Belvédère des Lacets",
    region: "desert",
    biome: "gorge",
    description:
      "Un banc, une longue-vue et toute la gorge à tes pieds : les lacets, l'épingle, les planches et la cascade juste en dessous.",
    points: [p(20_850, 17_408)],
    radius: S,
  },
  {
    id: "fonderie-froide",
    name: "Fonderie froide",
    region: "desert",
    biome: "gorge",
    description:
      "Les murs tiennent encore, la cheminée ne fume plus. Des wagonnets rouillés attendent sur leurs rails depuis longtemps.",
    points: [p(21_420, 18_010)],
    radius: S,
  },
  {
    id: "moulin-toile",
    name: "Moulin à toile",
    region: "desert",
    biome: "gorge",
    description:
      "Des éoliennes aux pales de toile sur une butte du plateau, et la cabane de leur gardien à leurs pieds.",
    points: [p(21_360, 17_470)],
    radius: S,
  },
  {
    // (its copper mine, tools/hub/gorge_mine.py: the mouth on the west arm's bank)
    id: "veine-rousse",
    name: "Mine de la Veine rousse",
    region: "desert",
    biome: "gorge",
    description:
      "Au bord de l'eau, une bouche boisée et ses lanternes. Les rails filent sous la roche jusqu'aux salles où le cuivre luit dans les parois. Les wagonnets sont encore pleins.",
    points: [p(19_620, 17_242)],
    radius: S,
  },
  {
    id: "cristaux",
    name: "Désert de cristaux",
    region: "desert",
    biome: "crystalwaste",
    description:
      "Un plateau sombre hérissé de cristaux qui brillent. Les troncs pétrifiés font de bons repères.",
    points: [at("area", 26_000, 14_700), p(25_200, 13_800), p(26_900, 15_600)],
    radius: L,
  },
  {
    // (le centre spatial du désert, sa base de lancement : son id gardé pour les
    // sauvegardes ; la course, « La station dans les étoiles », par le vaisseau mère)
    id: "station-orbitale",
    name: "Centre spatial",
    region: "desert",
    biome: "desert",
    description: "Un centre spatial, ses paraboles et sa fusée prête à partir.",
    points: [p(25_231, 16_589), p(25_661, 16_679)],
    radius: M,
  },
  {
    // (a small secret: the egg on its little island of grass in the sand,
    // tools/hub/dino_egg.py)
    id: "oeuf-dinosaure",
    name: "L'œuf du dinosaure",
    region: "desert",
    biome: "meadow",
    description:
      "Sur un îlot d'herbe perdu dans le sable, un œuf tacheté plus grand que trois karts, déjà fêlé. Ne klaxonne pas trop fort.",
    points: [p(15_743, 12_065)],
    radius: S,
  },
  // (the open lands' south desert, on the road from the swamp to Gorge rouage,
  // tools/hub/open_lands.py)
  {
    id: "relais-mirage",
    name: "Relais du Mirage",
    region: "desert",
    biome: "desert",
    description:
      "Un diner chromé au bord de la route, deux pompes sous leur auvent, un château d'eau et une grande enseigne au néon, une étoile et une flèche qui s'allument à la nuit tombée. Plein, café, et on repart.",
    points: [p(16_050, 17_320)],
    radius: M,
  },
  {
    id: "voitures-plantees",
    name: "Les Voitures plantées",
    region: "desert",
    biome: "desert",
    description:
      "Six vieilles voitures à ailerons plantées le nez dans le sable, en rang, les roues arrière vers le ciel, taguées de toutes les couleurs. Personne ne sait qui les a garées comme ça.",
    points: [p(15_600, 17_728)],
    radius: S,
  },
  // ---- Marais et friches du sud ----
  {
    id: "usine-robots",
    name: "Usine de robots",
    region: "sud",
    biome: "wasteland",
    description:
      "Une usine qui ne dort jamais. Les robots y fabriquent… d'autres robots, sur une piste qui passe au-dessus d'elle-même.",
    // (its great hall's door and its middle: tools/hub/robot_factory.py)
    points: [p(6160, 15_800), p(6940, 15_470)],
    radius: M,
  },
  {
    id: "gala",
    name: "Palais de la Soirée de Gala",
    region: "sud",
    biome: "meadow",
    description:
      "Un palais et son jardin à la française, où l'on court de la salle de bal aux bassins. Tenue de soirée exigée, casque toléré.",
    // (sa cour d'honneur et son jardin : tools/hub/gala_palace.py)
    points: [p(9500, 15_200), p(9440, 14_520)],
    radius: M,
  },
  {
    id: "labo-toxique",
    name: "Labo Toxique",
    region: "sud",
    biome: "swamp",
    description:
      "Un bunker au bord du marais, et dessous un puits plein de poison vert. On y court sur des passerelles, et même sur un mur. Ne touche à rien.",
    // (l'entrée du bunker et le fond du puits : tools/hub/toxic_lab.py)
    points: [p(11_716, 17_980), p(10_700, 18_300)],
    radius: M,
  },
  {
    id: "marais",
    name: "Le marais lumineux",
    region: "sud",
    biome: "swamp",
    description:
      "Des palétuviers, des pontons en bois et des roseaux qui s'allument tout seuls. La nuit, des petites lueurs dansent au-dessus de l'eau.",
    points: [at("area", 10_856, 17_229), at("area", 9133, 15_691)],
    radius: L,
  },
  // (le hameau au pied de la corniche du tunnel du prélude : tools/hub/
  // prelude_island.py HAMLET_*, ses habitants village/hamlet-folk.ts)
  {
    id: "bout-du-tunnel",
    name: nameAt("hamlet", 12_045, 18_385, "Le Bout-du-Tunnel"),
    region: "sud",
    biome: "swamp",
    description:
      "Cinq maisons autour d'un puits, au pied de la corniche où débouche le tunnel sous la mer. Mère Honorine y accueille chaque pilote qui sort du noir, et la petite Lili fait le tour du puits en courant.",
    points: [p(12_045, 18_385)],
    radius: S,
  },
  // (the Mars of the south-west's wasteland, tools/hub/mars_base.py: their sites in
  // island.json, on its red ground: the red canyon's biome, mars_ground.py)
  {
    id: "base-tharsis",
    name: "Base Tharsis",
    region: "sud",
    biome: "redcanyon",
    description:
      "Des dômes blancs reliés par des tubes, des serres qui s'allument la nuit et une fusée prête à partir. Ici, on s'entraîne pour Mars.",
    points: [p(5250, 16_820), p(5900, 17_330, "Aire d'atterrissage")],
    radius: M,
  },
  {
    id: "grande-oreille",
    name: "La Grande Oreille",
    region: "sud",
    biome: "redcanyon",
    description:
      "Une antenne géante tournée vers le ciel, sur sa tour en treillis. Elle écoute les étoiles… et la radio des karts.",
    points: [p(6650, 17_250)],
    radius: S,
  },
  {
    id: "rover-ensable",
    name: "Rover ensablé",
    region: "sud",
    biome: "redcanyon",
    description:
      "Six roues, une caméra qui regarde ses pieds, du sable jusqu'aux essieux. Il a fini sa mission depuis longtemps.",
    points: [p(3760, 16_560)],
    radius: S,
  },
  {
    id: "cratere-etoile",
    name: "Cratère de l'Étoile filante",
    region: "sud",
    biome: "redcanyon",
    description:
      "Une pierre tombée du ciel au fond de son cratère. Ses fissures rougeoient encore, de jour comme de nuit.",
    points: [p(4700, 17_650)],
    radius: S,
  },
  // ---- La côte de basalte (tools/hub/basalt_biome.py PLACES) ----
  {
    id: "basalte-cabane",
    name: "Cabane du Guetteur",
    region: "basalte",
    biome: "basalt",
    description:
      "Une cabane de planches tout au bord de la falaise, des filets qui sèchent au vent, des bouées et des casiers. D'ici, le guetteur voit arriver les grains bien avant tout le monde.",
    points: [p(27_560, 8330)],
    radius: M,
  },
  {
    id: "basalte-lande",
    name: "Lande des Macareux",
    region: "basalte",
    biome: "basalt",
    description:
      "Une grande lande rase en haut des falaises, couchée par le vent. Les macareux y font la queue au bord du vide avant de plonger, et l'armérie fleurit rose entre les pierres.",
    points: [p(27_460, 9840)],
    radius: M,
  },
  {
    id: "basalte-marches",
    name: "Marches du Géant",
    region: "basalte",
    biome: "basalt",
    description:
      "La falaise s'ouvre en grandes marches de colonnes hexagonales qui descendent jusque dans la mer. On dit qu'un géant les a posées pour aller à pied jusqu'à l'île d'en face.",
    points: [p(27_420, 11_330)],
    radius: M,
  },
  // ---- Les piliers de grès (tools/hub/sandstone_biome.py PLACES) ----
  {
    id: "gres-belvedere",
    name: "Belvédère des Mille Piliers",
    region: "gres",
    biome: "sandstone",
    description:
      "Au bout de la route de l'isthme, une barrière de bois au bord du vide. En bas, la rivière serpente entre des aiguilles de grès coiffées de pins, et les ponts de corde se balancent d'un sommet à l'autre.",
    points: [p(25_472, 19_904)],
    radius: M,
  },
  {
    id: "gres-corniche",
    name: "Corniche des Singes d'or",
    region: "gres",
    biome: "sandstone",
    description:
      "Une grande corniche d'herbe drue tout au bord de la gorge, de l'autre côté des ponts de corde. Les rhinopithèques dorés s'y chauffent au soleil et regardent passer les karts d'un air très critique.",
    points: [p(27_232, 20_736)],
    radius: M,
  },
  {
    id: "gres-faille",
    name: "Faille du Tigre",
    region: "gres",
    biome: "sandstone",
    description:
      "Une fente étroite et profonde ouverte dans le plateau, son bord relevé comme un tremplin. On raconte qu'un tigre l'a franchie d'un seul bond ; les karts essaient tous les jours.",
    points: [p(23_900, 19_700)],
    radius: M,
  },
  {
    id: "gres-source",
    name: "Cascade du Dragon",
    region: "gres",
    biome: "sandstone",
    description:
      "Un ruisseau tranquille traverse le plateau, puis se jette d'un coup au fond de la grande gorge. Les jours de brume, on ne voit plus que le bruit.",
    points: [p(27_440, 19_700)],
    radius: M,
  },
  // ---- Le littoral ----
  {
    id: "phares",
    name: "Les phares",
    region: "cote",
    biome: "beach",
    description:
      "Cinq phares rayés rouge et blanc veillent sur l'île, leur faisceau tourne toute la nuit. Un tampon par phare : trouve-les tous.",
    points: [
      at("lighthouse", 27_976, 14_504),
      at("lighthouse", 24_344, 2200),
      at("lighthouse", 4200, 2440),
      at("lighthouse", 13_608, 19_592),
      at("lighthouse", 2529, 9682),
    ],
    radius: S,
    stamps: true,
  },
  {
    id: "villages-pecheurs",
    name: "Villages de pêcheurs",
    region: "cote",
    biome: "beach",
    description:
      "Des cabanes au ras de l'eau et deux pontons. Ça sent le poisson, c'est normal.",
    points: [
      at("fishing", 1883, 7009),
      at("fishing", 10_654, 1780),
      at("fishing", 27_107, 7009),
      at("fishing", 20_535, 19_032),
    ],
    radius: M,
  },
  {
    id: "epaves",
    name: "Les épaves",
    region: "cote",
    biome: "beach",
    description:
      "Trois bateaux échoués dans les hauts-fonds. Personne ne sait d'où ils viennent.",
    points: [
      at("wreck", 26_232, 17_752),
      at("wreck", 4840, 18_408),
      at("wreck", 2504, 16_072),
    ],
    radius: S,
  },
  // (les quatre îlots secrets, au large : le kart amphibie seul y va, aucun n'est sur
  // la carte ; islets/islets.ts)
  {
    id: "ilot-tortue",
    name: "L'îlot qui respire",
    region: "cote",
    biome: "beach",
    description:
      "Un dos rond, un palmier, un peu de sable. Il se soulève doucement, puis redescend. Arrête-toi devant et attends : elle ouvrira peut-être un œil.",
    points: [p(6976, 21_700)],
    radius: M,
  },
  {
    id: "ilot-galion",
    name: "L'épave du galion",
    region: "cote",
    biome: "beach",
    description:
      "Sa proue s'est ouverte sur le récif : on y entre à flot, on roule dans la cale, on ressort par la brèche. Personne n'a jamais retrouvé le coffre.",
    points: [p(1900, 17_800)],
    radius: M,
  },
  {
    id: "ilot-phare",
    name: "Le phare éteint",
    region: "cote",
    biome: "beach",
    description:
      "Une rampe s'enroule autour de sa tour jusqu'à la lampe. Elle ne brille plus depuis longtemps. Il suffirait que quelqu'un monte.",
    points: [p(27_200, 4100)],
    radius: M,
  },
  {
    id: "ilot-atoll",
    name: "L'atoll aux champignons",
    region: "cote",
    biome: "beach",
    description:
      "Un anneau de sable, un lagon, et des champignons qui te renvoient au ciel. Du plus grand, au milieu, on voit toute l'île.",
    points: [p(20_560, 21_900)],
    radius: M,
  },
  // (les lieux qu'on n'atteint qu'en grimpant, les pneus à griffes : trouvés une fois en
  // haut ; progression/climb-sites.ts)
  {
    id: "ermitage-cimes",
    name: "Ermitage des Cimes",
    region: "montagne",
    biome: "rock",
    description:
      "Quatre parois, trois replats, et tout en haut un refuge aux fenêtres allumées. Les moines y ont fait vœu de silence. Presque tous.",
    points: [{ ...p(17_864, 7214), min: 880 }],
    radius: S,
    apart: true,
  },
  {
    id: "jardin-suspendu",
    name: "Le jardin suspendu",
    region: "sakura",
    biome: "sakura",
    description:
      "Derrière la falaise de lierre, un cerisier, une mare et deux escargots. Mamie Liseron y cultive surtout la tranquillité.",
    points: [{ ...p(4028, 7112), min: 160 }],
    radius: S,
    apart: true,
  },
  {
    id: "grotte-bleue",
    name: "La Grotte Bleue",
    region: "toundra",
    biome: "tundra",
    description:
      "Une voûte de glace en haut d'une paroi gelée. Au fond, un trésor congelé et un marchand de glaces qui attend l'été.",
    points: [{ ...p(14_388, 4850), min: 345 }],
    radius: S,
    apart: true,
  },
  {
    id: "corniche-pilotes",
    name: "Corniche des Premiers Pilotes",
    region: "desert",
    biome: "redcanyon",
    description:
      "Des fresques vieilles de dix mille ans : un chasseur, un bison, et le bison au volant. Le professeur Ocre a une théorie, mais il n'ose pas la publier.",
    points: [{ ...p(21_876, 14_950), min: 190 }],
    radius: S,
    apart: true,
  },
  // Les passages du kart rapetissé (progression/nooks.ts) : trouvés de l'intérieur
  {
    id: "terriers",
    name: "Terriers et trous de souris",
    region: "campagne",
    biome: "meadow",
    description:
      "Des portes de la taille d'une carotte, avec un fanion devant. Les locataires sont sortis, leurs économies non. Un tampon par terrier.",
    points: NOOKS.filter((nook) => nook.treasure).map((nook) => ({
      ...fromNook(nook, 0, 42),
      name: nook.name,
    })),
    radius: 12 * TINY_WORLD,
    stamps: true,
    apart: true,
  },
  {
    id: "tuyaux",
    name: "Les petits tuyaux",
    region: "ville",
    biome: "city",
    description:
      "On entre par un bout, on ressort loin de là, et personne au service des eaux ne sait expliquer comment.",
    points: NOOKS.filter((nook) => nook.to).map((nook) => ({
      ...fromNook(nook, 0, 24),
      name: nook.name,
    })),
    radius: 9 * TINY_WORLD,
    stamps: true,
    apart: true,
  },
  // Le village du petit peuple (tiny/tiny-village.ts) : trouvé de l'intérieur
  {
    id: TINY_VILLAGE.id,
    name: TINY_VILLAGE.name,
    region: "nord",
    biome: TINY_VILLAGE.biome,
    description:
      "Quarante-deux habitants, une mairie, une boulangerie, le tout sous un seul chapeau. Essuie tes roues avant d'entrer, et ne regrandis pas.",
    points: [{ ...fromVillage(0, -20), max: TINY_VILLAGE.base + 5 }],
    radius: 34 * TINY_WORLD,
    apart: true,
  },
  // Les îles du ciel (aloft/) : on ne les découvre qu'à leur hauteur
  {
    id: "archipel-ciel",
    name: "L'archipel du ciel",
    region: "gres",
    biome: "sandstone",
    description:
      "Six îles montent en spirale au-dessus des piliers, un courant d'air entre chacune. Tout en haut, un dragon de pierre garde sa perle. Un tampon par île.",
    points: [
      { ...p(25_350, 20_700, "Le Perron des Nuages"), min: 220 },
      { ...p(24_930, 20_780, "Le Jardin des Brumes"), min: 330 },
      { ...p(24_850, 20_250, "Le Moulin des Courants d'air"), min: 420 },
      { ...p(25_330, 20_020, "La Source tombée du ciel"), min: 510 },
      { ...p(25_830, 19_980, "Le Cerisier des Hauteurs"), min: 600 },
      { ...p(26_250, 20_350, "Le Temple du Dragon"), min: 705 },
    ],
    radius: 110,
    stamps: true,
    apart: true,
  },
  {
    id: "nid-montgolfieres",
    name: "Le nid de montgolfières",
    region: "campagne",
    biome: "meadow",
    description:
      "Une cigogne y couve un œuf plus gros qu'elle. Ses quatre aînés flottent déjà au bout de leur ficelle.",
    points: [{ ...p(7180, 13_450), min: 280 }],
    radius: 110,
    apart: true,
  },
  {
    id: "phare-perche",
    name: "Le phare perché",
    region: "sakura",
    biome: "sakura",
    description:
      "Il éclaire les nuages, pour qu'ils ne se cognent pas. L'escalier descend neuf marches, puis plus rien.",
    points: [{ ...p(4380, 2800), min: 280 }],
    radius: 110,
    apart: true,
  },
  {
    id: "observatoire-nuages",
    name: "L'observatoire des nuages",
    region: "desert",
    biome: "redcanyon",
    description:
      "Au-dessus du canyon, une professeure range les nuages par ressemblance. Le rayon « karts » est presque plein.",
    points: [{ ...p(22_560, 13_420), min: 320 }],
    radius: 110,
    apart: true,
  },
  // Le Grand Canyon des Vents (canyon/) : trouvé d'en bas, ou en y planant
  {
    id: "canyon-vents",
    name: "Le Grand Canyon des Vents",
    region: "desert",
    biome: "redcanyon",
    description:
      "Le vent a mis un million d'années à le creuser, et il n'a toujours pas trouvé la sortie. Elle est à la bouche, au nord-est. Ne le lui dis pas.",
    points: [{ ...p(21_930, 11_880), max: 262 }],
    radius: M,
    apart: true,
  },
  // La Grotte engloutie (grotto/) : trouvée du dedans, le kart sorti de l'eau
  {
    id: "grotte-engloutie",
    name: "La Grotte engloutie",
    region: "nord",
    biome: "taiga",
    description:
      "Une plage, un puits de lumière, une chaloupe dont le fanal brûle encore. L'équipage a cherché la porte pendant trois ans. Elle était sous l'eau.",
    points: [{ ...p(9760, 830), max: 160 }],
    radius: 132,
    apart: true,
  },
  // Le vieil arbre (oldtree/) : son pied, son village et sa branche
  {
    id: OLD_TREE.id,
    name: OLD_TREE.name,
    region: "nord",
    biome: OLD_TREE.biome,
    description:
      "Il était là avant la forêt, et il compte bien rester après. Entre ses racines, on dit qu'une fente mène à un village où l'on paie son loyer en miettes.",
    points: [
      { ...fromTree(-100, -325), name: "Au pied de l'arbre", max: treeH(30) },
      {
        ...fromTree(VILLAGE.u, VILLAGE.v - 14),
        name: OLD_TREE.village,
        min: treeH(0),
        max: treeH(30),
      },
      {
        ...fromTree(...BRANCH.points[4]),
        name: "La branche du grillon",
        min: treeH(FLOORS[2] - 20),
        max: treeH(FLOORS[2] + 60),
      },
    ],
    radius: 28,
    stamps: true,
    apart: true,
  },
  // Le sanctuaire des Quatre Sceaux (sanctuary/) : son parvis, sa cour, sa tour
  {
    id: SANCTUARY.id,
    name: SANCTUARY.name,
    region: "volcan",
    biome: SANCTUARY.biome,
    description:
      "Sa porte n'a ni serrure ni poignée, seulement quatre signes. L'eau, la pierre, le vent, et presque rien : au bout, une salle où aucun géant n'est jamais entré.",
    points: [
      { ...sealStage(0, 30), name: "Le parvis des quatre stèles" },
      { ...sealStage(1, 12), name: "La cour aux griffures" },
      { ...sealStage(3, 30), name: "La tour du petit temple" },
    ],
    radius: 38,
    stamps: true,
    apart: true,
  },
  // Les Pilotis de Brumevase (brumevase/) : trouvé en y roulant ; son îlot, en flottant
  {
    id: "brumevase",
    name: "Les Pilotis de Brumevase",
    region: "sud",
    biome: "swamp",
    description:
      "Quatorze maisons de travers, une vigie qui penche, et pas un seul mur droit : le charpentier était pêcheur. On y vend des anguilles et on y achète des bottes.",
    points: [p(8350, 18_640)],
    radius: 190,
    apart: true,
  },
  // Le Golf des Géants (golf/) : trouvé en y roulant
  {
    id: "golf-geants",
    name: "Le Golf des Géants",
    region: "campagne",
    biome: "meadow",
    description:
      "Six trous, un moulin, un évier. Les géants ont laissé leur drapeau et leurs balles ; les gens du coin y jouent depuis, avec des clubs normaux et beaucoup de patience.",
    points: [p(7860, 9672)],
    radius: 260,
    apart: true,
  },
  // Ixcalune (ixcalune/) : trouvée au pied de la pyramide
  {
    id: "ixcalune",
    name: "Ixcalune, la cité perdue",
    region: "volcan",
    biome: "jungle",
    description:
      "Mille ans que la jungle essaie de la faire disparaître, liane après liane. Les anciens montaient au temple à pied ; les archéologues ont mesuré les rampes, et elles font pile la largeur d'un kart.",
    points: [p(19_720, 10_220)],
    radius: 190,
    apart: true,
  },
  // L'avion-cargo (eastcoast/) : trouvé devant l'entrée de sa soute
  {
    id: "avion-cargo",
    name: "Le Pélican posé",
    region: "volcan",
    biome: "jungle",
    description:
      "Quarante tonnes d'oreillers à bord : l'atterrissage le plus moelleux de l'histoire de l'aviation. L'équipage va très bien, merci, et n'est pas pressé qu'on vienne le chercher.",
    points: [p(25_690, 10_690)],
    radius: 170,
    apart: true,
  },
  // La Côte noire (eastcoast/) : trouvée au pied du Phare de Suie
  {
    id: "cote-noire",
    name: "La Côte noire",
    region: "volcan",
    biome: "blacksand",
    description:
      "Le volcan est allé jusqu'à la mer, et la mer a répondu en vapeur. Le sable tient chaud aux pieds, les geysers sont ponctuels, et le phare brûle sans que personne ait jamais acheté d'huile.",
    points: [p(26_372, 4800)],
    radius: 190,
    apart: true,
  },
  // Le Grand Dormeur (sandworm/) : trouvé en y roulant
  {
    id: "grand-dormeur",
    name: "Le Grand Dormeur",
    region: "desert",
    biome: "desert",
    description:
      "Un ver des sables long d'un demi-kilomètre, endormi depuis mille ans. Les nomades ont accroché des lanternes à ses flancs : c'est plus prudent que de le contourner à tâtons.",
    points: [p(17_600, 13_850)],
    radius: 320,
    apart: true,
  },
  // Hautebranche, le village perché (canopy/) : trouvé au pied de sa spirale
  {
    id: "village-perche",
    name: "Hautebranche",
    region: "nord",
    biome: "forest",
    description:
      "Un village où l'on descend voir les voisins du dessous et où l'on monte faire ses courses. Le Grand Hibou garde les sept cloches, tourne la tête sans prévenir et n'a jamais dit bonjour le premier.",
    points: [p(13_380, 9420)],
    radius: 190,
    apart: true,
  },
  // Le Musée des Trésors (museum/) : trouvé en y entrant
  {
    id: "musee-tresors",
    name: "Le Musée des Trésors",
    region: "campagne",
    biome: "meadow",
    description:
      "Treize socles, et souvent treize plaques sans rien dessus. Le gardien assure que c'est de l'art moderne. On visite en kart, au pas, et l'on ne klaxonne pas devant les vitrines : il n'y a pas de vitrines.",
    points: [p(11_550, 12_260)],
    radius: 90,
    apart: true,
  },
  // Le Relais des Quatre Vents (relay/) : trouvé dans sa cour
  {
    id: "relais-vents",
    name: "Le Relais des Quatre Vents",
    region: "campagne",
    biome: "forest",
    description:
      "Une auberge, trois pompes et un poteau haut comme une cathédrale, dont chaque flèche dit la vérité. L'herbe, les champignons, le sable et les rochers s'y donnent rendez-vous ; le vent, lui, habite sur place.",
    points: [p(15_510, 10_525)],
    radius: 200,
    apart: true,
  },
  // Le Grand Planétaire du Bout du Monde (orrery/) : trouvé au pied de son anneau
  {
    id: "grand-planetaire",
    name: "Le Grand Planétaire",
    region: "montagne",
    biome: "rock",
    description:
      "Au bout du bout de la montagne, une lunette grande comme un clocher regarde le ciel pendant que les planètes tournent dehors. Les astronomes dorment le jour, comptent la nuit, et perdent toujours le compte vers quatre mille.",
    points: [p(20_420, 1690)],
    radius: 230,
    apart: true,
  },
  // Le Grand Barrage des castors (dam/) : trouvé au pied de la rampe de l'ouest
  {
    id: "grand-barrage",
    name: "Le Grand Barrage",
    region: "nord",
    biome: "forest",
    description:
      "Quatre mille rondins, aucun clou, et des castors grands comme des granges. L'un dort, l'autre fait des claques dans l'eau, le troisième taille des crayons ; le barrage, lui, tient par politesse.",
    points: [p(6860, 7620)],
    radius: 190,
    apart: true,
  },
  // La Plage du Château de sable (beach/) : trouvée devant la rampe du château
  {
    id: "chateau-de-sable",
    name: "La Plage du Château de sable",
    region: "desert",
    biome: "beach",
    description:
      "Un château de sable qu'un enfant très, très grand a laissé là pour aller goûter. Le seau, le râteau et la pelle attendent toujours ; la marée aussi, par politesse.",
    points: [p(17_108, 18_688)],
    radius: 190,
    apart: true,
  },
  // Le Grand Orchestre des Grenouilles (frogs/) : trouvé sur la promenade, devant la fosse
  {
    id: "orchestre-grenouilles",
    name: "Le Grand Orchestre des Grenouilles",
    region: "sud",
    biome: "swamp",
    description:
      "Un chef haut comme un immeuble, quatre musiciens, un seul morceau, commencé il y a onze ans. Les tambours sont ouverts au public.",
    points: [p(12_750, 14_480)],
    radius: 190,
    apart: true,
  },
];

// ---- The wildlife ----

/** The wildlife's filter groups (the Faune tab's left column) */
export type CarnetFaunaGroup =
  | "campagne"
  | "ville"
  | "cote"
  | "bois"
  | "prairie"
  | "jungle"
  | "montagne"
  | "desert"
  | "gorge"
  | "bambou"
  | "toundra"
  | "basalte"
  | "gres"
  // (the rare animals: out at their own hours and weathers only, counted apart)
  | "rare";

export const CARNET_FAUNA_GROUPS: readonly {
  id: CarnetFaunaGroup;
  name: string;
}[] = [
  { id: "campagne", name: "La campagne" },
  { id: "ville", name: "La ville" },
  { id: "cote", name: "Côte et lacs" },
  { id: "bois", name: "Forêts et marais" },
  { id: "prairie", name: "Prairie et sakura" },
  { id: "jungle", name: "La jungle" },
  { id: "montagne", name: "Montagnes et neiges" },
  { id: "desert", name: "Désert et volcan" },
  { id: "gorge", name: "Gorge rouage" },
  { id: "bambou", name: "La bambouseraie" },
  { id: "toundra", name: "La toundra" },
  { id: "basalte", name: "La côte de basalte" },
  { id: "gres", name: "Les piliers de grès" },
  { id: "rare", name: "✦ Animaux rares" },
];

/** A species' picto (carnet-picto.component.ts) */
export type CarnetPicto =
  | "cow"
  | "sheep"
  | "pig"
  | "gull"
  | "crow"
  | "sparrow"
  | "butterfly"
  | "fish"
  | "crab"
  | "wisp"
  | "squirrel"
  | "fox"
  | "owl"
  | "crocodile"
  | "frog"
  | "turtle"
  | "flamingo"
  | "monkey"
  | "parrot"
  | "reindeer"
  | "ibex"
  | "hare"
  | "penguin"
  | "scorpion"
  | "lizard"
  | "bat"
  | "marmot"
  | "dipper"
  | "falcon"
  | "airship"
  | "marsbot"
  | "jerboa"
  | "yak"
  | "wolf"
  | "eagle"
  | "macaque"
  | "duck"
  | "pigeon"
  | "salamander"
  | "snail"
  | "treant"
  | "redpanda"
  | "crane"
  | "muskox"
  | "ptarmigan"
  | "puffin"
  | "seal"
  | "goldmonkey"
  | "goral"
  | "yeti"
  | "bear"
  | "mammoth"
  | "phoenix"
  | "axolotl"
  | "whale"
  | "bamboodragon"
  | "waterdragon"
  | "dino";

export interface CarnetVariant {
  name: string;
  /** Its swatch */
  color: string;
}

export interface CarnetSpecies {
  id: string;
  name: string;
  group: CarnetFaunaGroup;
  description: string;
  /** Where it lives (its hint while not seen) */
  where: string;
  picto: CarnetPicto;
  /** Its card's glow (behind the picto) */
  tint: string;
  /** A collection: its colors to see (empty: one look) */
  variants: readonly CarnetVariant[];
  /** Out of the total (a curiosity: the wisps) */
  curiosity?: boolean;
  /** Only seen at night (or by day): the wildlife's own hours */
  hours?: "day" | "night";
  /**
   * A rare animal's (group `rare`): its hint, the poem on its stele (read: shown on its
   * card while not seen), the region its stele hides in, the conditions it shows in
   */
  hint?: string;
  hintRegion?: CarnetRegionId;
  conditions?: readonly CarnetCondition[];
}

/** A rare animal's condition (its card's chips): its icon (lucide), its words */
export interface CarnetCondition {
  icon: string;
  label: string;
}

export const CARNET_SPECIES: readonly CarnetSpecies[] = [
  {
    id: "vache-brune",
    name: "Vache brune",
    group: "campagne",
    description: "Elle te regarde passer à 80 km/h sans broncher. Respect.",
    where: "La campagne",
    picto: "cow",
    tint: "#3e7a3a",
    variants: [],
  },
  {
    id: "vache-noire",
    name: "Vache noire",
    group: "campagne",
    description:
      "La cousine chic de la vache brune. Elle ne parle pas aux karts.",
    where: "La campagne",
    picto: "cow",
    tint: "#3e7a3a",
    variants: [],
  },
  {
    id: "mouton",
    name: "Mouton",
    group: "campagne",
    description:
      "Compter les moutons fait dormir. Les dépasser, beaucoup moins.",
    where: "La campagne",
    picto: "sheep",
    tint: "#3e7a3a",
    variants: [],
  },
  {
    id: "cochon",
    name: "Cochon",
    group: "campagne",
    description: "Champion toutes catégories de la glissade dans la boue.",
    where: "La campagne",
    picto: "pig",
    tint: "#3e7a3a",
    variants: [],
  },
  // (the poorest biomes', hub-wildlife.ts, tools/hub/biome_fauna.py: Retro City's)
  {
    id: "pigeon",
    name: "Pigeons des bancs",
    group: "ville",
    description:
      "Trois pigeons picorent devant un banc de Retro City. Ils ne bougent pas quand tu passes, puis s'envolent tous ensemble pour un petit tour et reviennent se poser au même endroit.",
    where: "Les bancs de Retro City, ses rues et son parc",
    picto: "pigeon",
    tint: "#5a6478",
    variants: [],
  },
  {
    id: "mouette",
    name: "Mouette",
    group: "cote",
    description:
      "Elle tourne au-dessus de toi en criant. Elle veut ton casse-croûte.",
    where: "Côte, lacs",
    picto: "gull",
    tint: "#2b5ea8",
    variants: [],
    hours: "day",
  },
  {
    id: "poisson",
    name: "Poisson sauteur",
    group: "cote",
    description:
      "Il saute hors de l'eau juste quand tu regardes ailleurs. Il y en a des argentés et des dorés.",
    where: "Lacs et rivières",
    picto: "fish",
    tint: "#2b5ea8",
    variants: [
      { name: "Argenté", color: "#d6dde6" },
      { name: "Doré", color: "#f2b84b" },
    ],
  },
  {
    id: "crabe",
    name: "Crabe",
    group: "cote",
    description: "Il marche de côté, lentement. Il a tout son temps, lui.",
    where: "Plages",
    picto: "crab",
    tint: "#a8823a",
    variants: [
      { name: "Rouge", color: "#e8644a" },
      { name: "Orange", color: "#f0a05a" },
      { name: "Sable", color: "#efe3c4" },
    ],
  },
  {
    id: "corbeau",
    name: "Corbeau",
    group: "bois",
    description:
      "Toujours en bande, toujours au-dessus des arbres, toujours un peu louche.",
    where: "Forêts, taïga",
    picto: "crow",
    tint: "#2f4a3a",
    variants: [],
    hours: "day",
  },
  {
    id: "passereau",
    name: "Passereau brun",
    group: "bois",
    description:
      "Il vole en rond au-dessus des bois. Il ne sait pas pourquoi non plus.",
    where: "Bois, jungle, marais",
    picto: "sparrow",
    tint: "#4a3a2a",
    variants: [],
    hours: "day",
  },
  {
    id: "papillon",
    name: "Papillons",
    group: "prairie",
    description:
      "Cinq couleurs à trouver. Ils ne se posent jamais sur un kart en marche.",
    where: "Prairie, sakura",
    picto: "butterfly",
    tint: "#7a3a8a",
    variants: [
      { name: "Jaune", color: "#ffd84a" },
      { name: "Orange", color: "#ff9a3a" },
      { name: "Bleu", color: "#5a9cff" },
      { name: "Blanc", color: "#f4f1ea" },
      { name: "Rose", color: "#ff7ad0" },
    ],
    hours: "day",
  },
  // ---- The animals in their biomes (hub-wildlife.ts, tools/hub/wildlife.py) ----
  {
    id: "ecureuil",
    name: "Écureuil",
    group: "bois",
    description:
      "Il monte, il descend, il remonte. Il a oublié où il a rangé ses noisettes.",
    where: "Chênes des forêts et des prés",
    picto: "squirrel",
    tint: "#2f4a3a",
    variants: [],
  },
  {
    id: "renard",
    name: "Renard",
    group: "bois",
    description:
      "Il trottine, renifle, repart. Il fait semblant de ne pas t'avoir vu.",
    where: "Forêts, prairies, vergers",
    picto: "fox",
    tint: "#6a3a1f",
    variants: [],
  },
  {
    id: "hibou",
    name: "Hibou",
    group: "bois",
    description:
      "Perché tout en haut d'un sapin, il tourne la tête sans bouger le reste. Seulement la nuit.",
    where: "Sapins, la nuit",
    picto: "owl",
    tint: "#2a3350",
    variants: [],
    hours: "night",
  },
  {
    id: "crocodile",
    name: "Crocodile",
    group: "bois",
    description:
      "On dirait un tronc qui flotte. Les troncs ne bâillent pas comme ça.",
    where: "Marais, rivières de la jungle",
    picto: "crocodile",
    tint: "#2f5a3a",
    variants: [],
  },
  {
    id: "grenouille",
    name: "Grenouille",
    group: "bois",
    description:
      "Un nénuphar, un saut sur place, et elle regarde ailleurs. Une vie bien remplie.",
    where: "Nénuphars des étangs",
    picto: "frog",
    tint: "#3e7a3a",
    variants: [],
  },
  // (the poorest biomes', hub-wildlife.ts, tools/hub/biome_fauna.py)
  {
    id: "escargot-geant",
    name: "Escargot géant",
    group: "bois",
    description:
      "Gros comme un chien, il fait le tour d'un champignon en quatre minutes, les yeux au bout des cornes. Sa coquille est ambre, bleue ou rose. Lui, au moins, il ne dépasse jamais la limite de vitesse.",
    where: "La forêt de champignons",
    picto: "snail",
    tint: "#6a4a8a",
    variants: [],
  },
  // (the mushroom forest's walking tree, hub-wildlife.ts, tools/hub/treant.py)
  {
    id: "treant",
    name: "Tréant",
    group: "bois",
    description:
      "Un arbre qui marche, six fois haut comme un kart, des champignons lumineux sur la tête et les épaules. Il fait les cent pas dans la forêt et prend tout son temps pour faire demi-tour. Ne te gare pas sous ses racines.",
    where: "La forêt de champignons",
    picto: "treant",
    tint: "#4f6a3a",
    variants: [],
  },
  {
    id: "tortue",
    name: "Tortue",
    group: "cote",
    description:
      "Elle fait le tour de sa plage. Reviens demain, elle aura presque fini.",
    where: "Plages",
    picto: "turtle",
    tint: "#a8823a",
    variants: [],
  },
  {
    id: "flamant",
    name: "Flamants roses",
    group: "cote",
    description:
      "Trois dans l'eau jusqu'aux genoux, dont un sur une patte. Question d'équilibre.",
    where: "Lagunes des plages",
    picto: "flamingo",
    tint: "#a83a6a",
    variants: [],
  },
  // (the open lands' guinguette lake, hub-wildlife.ts, tools/hub/open_lands.py)
  {
    id: "canard",
    name: "Canard colvert",
    group: "cote",
    description:
      "Une cane fait des ronds sur le lac, ses deux canetons en file derrière elle. De temps en temps, elle plonge la tête sous l'eau et ne montre plus que sa queue.",
    where: "Le lac de la guinguette",
    picto: "duck",
    tint: "#2b5ea8",
    variants: [],
  },
  {
    id: "singe",
    name: "Singes",
    group: "jungle",
    description:
      "L'un grimpe au tronc, l'autre se balance sous les feuilles. Aucun ne tient le volant.",
    where: "Arbres de la jungle",
    picto: "monkey",
    tint: "#1f6a3a",
    variants: [],
  },
  {
    id: "perroquet",
    name: "Perroquets",
    group: "jungle",
    description:
      "Trois couleurs à trouver. Perchés à la cime, ils font un tour d'honneur de temps en temps.",
    where: "Cimes de la jungle",
    picto: "parrot",
    tint: "#1f6a3a",
    variants: [
      { name: "Rouge", color: "#e8483a" },
      { name: "Bleu", color: "#4a8cf0" },
      { name: "Vert", color: "#5ad05a" },
    ],
    hours: "day",
  },
  {
    id: "renne",
    name: "Rennes",
    group: "montagne",
    description:
      "Un petit troupeau qui broute. De temps en temps, l'un lève la tête pour vérifier que c'est toujours toi.",
    where: "Taïga, neiges",
    picto: "reindeer",
    tint: "#3a5a6a",
    variants: [],
  },
  {
    id: "bouquetin",
    name: "Bouquetin",
    group: "montagne",
    description:
      "Planté sur son rocher, deux petits bonds, demi-tour. La montagne lui appartient.",
    where: "Rochers des montagnes",
    picto: "ibex",
    tint: "#5a5048",
    variants: [],
  },
  {
    id: "lievre",
    name: "Lièvre des neiges",
    group: "montagne",
    description:
      "Blanc sur blanc. On le repère quand il détale, puis il s'assoit, oreilles dressées.",
    where: "Neiges, taïga",
    picto: "hare",
    tint: "#4a6a8a",
    variants: [],
  },
  // (the north mountain's, hub-wildlife.ts, tools/hub/alpine_north.py)
  {
    id: "yack",
    name: "Yack des cimes",
    group: "montagne",
    description:
      "Deux grosses boules de poils qui broutent côte à côte sur les alpages. Ils relèvent la tête, te regardent, et se remettent à brouter.",
    where: "Alpages enneigés, en altitude",
    picto: "yak",
    tint: "#5a4434",
    variants: [],
  },
  {
    id: "loup",
    name: "Loup des neiges",
    group: "montagne",
    description:
      "Ils trottent à deux, l'un derrière l'autre, et s'arrêtent pour flairer. La nuit, il paraît qu'ils hurlent.",
    where: "Neiges et taïga du nord",
    picto: "wolf",
    tint: "#4a5868",
    variants: [],
  },
  {
    id: "aigle",
    name: "Aigle royal",
    group: "montagne",
    description:
      "De très grands cercles, très haut, presque sans battre des ailes. Il voit ton kart bien avant que tu le voies.",
    where: "Au-dessus des sommets du nord",
    picto: "eagle",
    tint: "#6e4c30",
    variants: [],
    hours: "day",
  },
  // (the north-west heights' hot springs, hub-wildlife.ts, tools/hub/highlands_west.py)
  {
    id: "macaque",
    name: "Macaques des neiges",
    group: "montagne",
    description:
      "Le visage tout rouge, ils trempent dans l'eau chaude jusqu'au menton pendant que d'autres s'épouillent sur le rebord du bassin. Personne ne se presse.",
    where: "Sources chaudes, au-dessus du Valhalla",
    picto: "macaque",
    tint: "#8a7c6e",
    variants: [],
  },
  {
    id: "manchot",
    name: "Manchots",
    group: "montagne",
    description:
      "Ils se dandinent en file sur la glace. Zéro adhérence, zéro stress.",
    where: "Lacs gelés",
    picto: "penguin",
    tint: "#3a6a8a",
    variants: [],
  },
  {
    id: "scorpion",
    name: "Scorpion",
    group: "desert",
    description:
      "Il marche de côté, la queue en l'air. Mieux vaut le doubler large.",
    where: "Désert, canyon rouge, terres rouges du sud-ouest",
    picto: "scorpion",
    tint: "#a8703a",
    variants: [],
  },
  {
    id: "lezard",
    name: "Lézard",
    group: "desert",
    description:
      "Immobile sur sa pierre, quelques pompes, puis il file. Meilleur départ de l'île.",
    where: "Canyon, terres arides, volcan",
    picto: "lizard",
    tint: "#8a5a3a",
    variants: [],
  },
  {
    id: "chauve-souris",
    name: "Chauves-souris",
    group: "desert",
    description:
      "Elles sortent à la nuit tombée et volent n'importe comment. C'est voulu.",
    where: "Volcan, forges, terres arides, la nuit",
    picto: "bat",
    tint: "#4a3a5a",
    variants: [],
    hours: "night",
  },
  // (the Mars of the south-west's, hub-wildlife.ts, tools/hub/mars_base.py)
  {
    id: "robot-explorateur",
    name: "Petit robot explorateur",
    group: "desert",
    description:
      "Il roule tout doucement, s'arrête, tourne la tête, prend une photo. Il cherche de l'eau. Il n'en trouvera pas.",
    where: "Terres rouges du sud-ouest, autour de la base",
    picto: "marsbot",
    tint: "#d8d2c4",
    variants: [],
  },
  {
    id: "gerboise",
    name: "Gerboise",
    group: "desert",
    description:
      "Des oreilles immenses, une queue à pompon et des bonds de kangourou. Puis elle s'assoit et te regarde.",
    where: "Terres rouges du sud-ouest, désert",
    picto: "jerboa",
    tint: "#c89a62",
    variants: [],
  },
  // (the poorest biomes', hub-wildlife.ts, tools/hub/biome_fauna.py)
  {
    id: "salamandre",
    name: "Salamandre de feu",
    group: "desert",
    description:
      "Noire à taches jaunes, elle fait sa ronde au ras des braises, tout près de la lave. Elle s'arrête, tourne la tête, et repart en se tortillant. Il fait 60 degrés, elle adore.",
    where: "La vallée des forges, au bord de la lave",
    picto: "salamander",
    tint: "#a85a1a",
    variants: [],
  },
  // ---- Gorge rouage's animals (hub-wildlife.ts, tools/hub/gorge_places.py) ----
  {
    id: "marmotte",
    name: "Marmotte des plateaux",
    group: "gorge",
    description:
      "L'une fait le guet debout et siffle, l'autre broute puis file dans le terrier. Klaxonne, pour voir.",
    where: "Herbe des plateaux de la gorge",
    picto: "marmot",
    tint: "#6a5a3a",
    variants: [],
  },
  {
    id: "cincle",
    name: "Cincle des cascades",
    group: "gorge",
    description:
      "Posé sur sa pierre au bord du torrent, il fait des révérences. Puis il file au ras de l'eau et revient.",
    where: "Berges des torrents de la gorge",
    picto: "dipper",
    tint: "#2b5e6a",
    variants: [],
  },
  {
    id: "faucon-cuivre",
    name: "Faucon cuivré",
    group: "gorge",
    description:
      "Des plumes couleur cuivre, de grands cercles au-dessus des falaises. Il a l'air de surveiller la course.",
    where: "Au-dessus des falaises de la gorge",
    picto: "falcon",
    tint: "#8a4a2a",
    variants: [],
    hours: "day",
  },
  {
    // (not an animal: its airship going round the canyon, found when the kart sees
    // it, hub-airship.ts; tools/hub/gorge_sky.py)
    id: "dirigeable",
    name: "Dirigeable",
    group: "gorge",
    description:
      "Pas vraiment un animal. Une toile cerclée de laiton, des hélices qui tournent, et un tour de la gorge toutes les quatre minutes. La nuit, sa nacelle s'allume.",
    where: "Très haut au-dessus de la gorge",
    picto: "airship",
    tint: "#7a4a2a",
    variants: [],
    curiosity: true,
  },
  {
    id: "feu-follet",
    name: "Feu follet",
    group: "bois",
    description:
      "Pas vraiment un animal. Ou alors très timide. On dit qu'il suit les karts, mais seulement la nuit.",
    where: "Le marais, la nuit",
    picto: "wisp",
    tint: "#1f6a5a",
    variants: [
      { name: "Vert", color: "#5effc8" },
      { name: "Bleu", color: "#5eb8ff" },
      { name: "Jaune", color: "#d8ff64" },
    ],
    curiosity: true,
    hours: "night",
  },
  // (la bambouseraie, hub-wildlife.ts, tools/hub/bamboo_biome.py)
  {
    id: "panda-roux",
    name: "Panda roux",
    group: "bambou",
    description:
      "Roux, masqué de blanc, la queue annelée plus longue que lui. Il trottine entre les bambous et s'arrête pour te regarder passer, l'air vaguement vexé.",
    where: "Le sous-bois de la bambouseraie",
    picto: "redpanda",
    tint: "#a8441e",
    variants: [],
  },
  {
    id: "grue",
    name: "Grue du Japon",
    group: "bambou",
    description:
      "Blanche, le cou noir et une petite calotte rouge. Elles picorent à trois dans les clairières de la bambouseraie, et l'une d'elles tient toujours sur une patte.",
    where: "Les clairières de la bambouseraie",
    picto: "crane",
    tint: "#3a3a44",
    variants: [],
  },
  // (la toundra, hub-wildlife.ts, tools/hub/tundra_biome.py)
  {
    id: "boeuf-musque",
    name: "Bœuf musqué",
    group: "toundra",
    description:
      "Une montagne de laine qui traîne presque par terre, des cornes en casque. Ils broutent toujours par deux et ne lèvent la tête que pour te regarder de travers.",
    where: "La plaine de la toundra",
    picto: "muskox",
    tint: "#4a3a2e",
    variants: [],
  },
  {
    id: "lagopede",
    name: "Lagopède des neiges",
    group: "toundra",
    description:
      "Rond, blanc, un sourcil rouge. Ils picorent à trois entre les bouleaux nains et s'envolent tous ensemble au moindre bruit de moteur, pour se reposer un peu plus loin.",
    where: "Entre les bouleaux nains de la toundra",
    picto: "ptarmigan",
    tint: "#9a7a54",
    variants: [],
  },
  // (la côte de basalte, hub-wildlife.ts, tools/hub/basalt_biome.py)
  {
    id: "macareux",
    name: "Macareux",
    group: "basalte",
    description:
      "Un petit plongeur en frac noir et plastron blanc, un gros bec orange comme un clown. Ils se tiennent à trois au bord des falaises et s'envolent ensemble quand le kart approche.",
    where: "Au bord des falaises de basalte",
    picto: "puffin",
    tint: "#26242a",
    variants: [],
  },
  {
    id: "phoque",
    name: "Phoque",
    group: "basalte",
    description:
      "Gris, tacheté, tout en rondeur. Il se hisse sur les marches basses du Géant pour sécher au soleil et rampe en rond, l'air vexé, dès qu'on le dérange.",
    where: "Sur les rochers bas des Marches du Géant",
    picto: "seal",
    tint: "#7d828a",
    variants: [],
  },
  // (les piliers de grès, hub-wildlife.ts, tools/hub/sandstone_biome.py)
  {
    id: "rhinopitheque",
    name: "Rhinopithèque doré",
    group: "gres",
    description:
      "Une fourrure d'or, un visage bleu ciel et un nez si retroussé qu'il a l'air vexé en permanence. Ils fouillent la mousse à deux et lèvent la tête, très dignes, quand un kart passe.",
    where: "Sur les corniches et les sommets des piliers",
    picto: "goldmonkey",
    tint: "#e39a3a",
    variants: [],
  },
  {
    id: "goral",
    name: "Goral",
    group: "gres",
    description:
      "Une petite chèvre gris-brun aux cornes courtes, qui tient debout là où même la mousse glisse. Elle vous regarde passer d'en haut, puis file en deux bonds sur une vire de rien du tout.",
    where: "Sur les vires des falaises de grès",
    picto: "goral",
    tint: "#8a7a68",
    variants: [],
  },
  {
    // (the first rare animal: by its shrine on a misty night only, hub-rare-fox.ts;
    // its places tools/hub/rare_fauna.py; its stele's poem, its hint)
    id: "renard-blanc",
    name: "Renard blanc",
    group: "rare",
    description: "Il brille d'un éclat azur et éclaire autour de lui.",
    where: "Sanctuaire du Renard blanc, les nuits de brume",
    picto: "fox",
    tint: "#1a3a5a",
    variants: [],
    hours: "night",
    hint: "Quand la brume couvre les cerisiers endormis, une lueur d'azur veille au seuil du sanctuaire. Viens sans bruit, à l'heure où les lanternes s'éteignent.",
    hintRegion: "sakura",
    conditions: [
      { icon: "moon", label: "La nuit" },
      { icon: "cloud-fog", label: "Brume" },
      { icon: "landmark", label: "Sanctuaire du Renard blanc" },
    ],
  },
  // (les suivants : rare/rare-table.ts, leurs heures et leurs météos)
  {
    id: "mouton-nuage",
    name: "Mouton nuage",
    group: "rare",
    description:
      "Un vrai nuage, quatre petites pattes noires. Il broute dans le vide et prend la mouche : trois gouttes, et le voilà reparti au ciel.",
    where: "Au-dessus des troupeaux, les jours nuageux",
    picto: "sheep",
    tint: "#4a6a92",
    variants: [],
    hours: "day",
    hint: "Le berger en compte un de trop, les jours gris. Il n'a jamais trouvé sa barrière : lève les yeux au-dessus de la laine.",
    hintRegion: "campagne",
    conditions: [
      { icon: "sun", label: "Le jour" },
      { icon: "cloud", label: "Nuageux" },
      { icon: "fence", label: "Au-dessus d'un troupeau" },
    ],
  },
  {
    id: "yeti-timide",
    name: "Yéti timide",
    group: "rare",
    description:
      "Gros, blanc, les joues roses : la pire cachette des montagnes. Il fait coucou de la main, puis se couvre les yeux et file à grandes enjambées.",
    where: "Près du Refuge du Grand Névé, quand il neige",
    picto: "yeti",
    tint: "#3f6f9a",
    variants: [],
    hours: "day",
    hint: "Au refuge, on laisse une tasse dehors. Le matin elle est vide, et le sapin a deux pieds. Fais-lui signe, il n'attend que ça.",
    hintRegion: "montagne",
    conditions: [
      { icon: "sun", label: "Le jour" },
      { icon: "snowflake", label: "Neige ou blizzard" },
      { icon: "house", label: "Refuge du Grand Névé" },
    ],
  },
  {
    id: "macareux-pirate",
    name: "Macareux pirate",
    group: "rare",
    description:
      "Un bandeau, un tricorne et une pièce d'or dans le bec. Il s'enfuit avec son trésor, enfin presque : regarde par terre.",
    where: "Lande des Macareux, par temps d'embruns",
    picto: "puffin",
    tint: "#2f4a62",
    variants: [],
    hours: "day",
    hint: "La colonie a son capitaine. Un seul œil, mais il a vu ta bourse. Rends-lui la pareille : vise son bec.",
    hintRegion: "basalte",
    conditions: [
      { icon: "sun", label: "Le jour" },
      { icon: "waves", label: "Embruns" },
      { icon: "landmark", label: "Lande des Macareux" },
    ],
  },
  {
    id: "bebe-dinosaure",
    name: "Bébé dinosaure",
    group: "rare",
    description:
      "Dodu, un morceau de coquille sur la tête. Il prend le kart pour sa mère, trottine derrière, puis bâille et rentre se coucher.",
    where: "L'œuf du dinosaure, les nuits étoilées",
    picto: "dino",
    tint: "#3f7a4a",
    variants: [],
    hours: "night",
    hint: "L'œuf est vide, ce soir, sous les étoiles. Celui qui en est sorti cherche sa mère. Roule doucement : ce sera peut-être toi.",
    hintRegion: "desert",
    conditions: [
      { icon: "moon", label: "La nuit" },
      { icon: "sparkles", label: "Nuit étoilée" },
      { icon: "egg", label: "L'œuf du dinosaure" },
    ],
  },
  {
    id: "pigeon-dore",
    name: "Pigeon doré",
    group: "rare",
    description:
      "Tout en or, et persuadé que personne ne l'a remarqué. Il picore parmi les gris et s'envole le dernier, vexé.",
    where: "Au milieu d'une volée de pigeons, le jour",
    picto: "pigeon",
    tint: "#a87a1e",
    variants: [],
    hours: "day",
    hint: "Ils sont tous gris autour du banc, tous, sauf celui qui compte. Ralentis, ou tu n'en verras que les ailes.",
    hintRegion: "ville",
    conditions: [
      { icon: "sun", label: "Le jour" },
      { icon: "circle-dot", label: "Par tous les temps" },
      { icon: "landmark", label: "Les bancs de Retro City" },
    ],
  },
  {
    id: "dragon-bambou",
    name: "Dragon de bambou",
    group: "rare",
    description:
      "Long, vert, annelé comme une tige, deux feuilles pour moustaches. Au moindre bruit il se redresse : quoi, un dragon ? Un bambou.",
    where: "L'Allée des Lanternes, sous la pluie",
    picto: "bamboodragon",
    tint: "#4a7a35",
    variants: [],
    hours: "day",
    hint: "Il pleut, et toutes les tiges se balancent. Toutes, sauf une, qui respire. Celle-là a des moustaches.",
    hintRegion: "bambou",
    conditions: [
      { icon: "sun", label: "Le jour" },
      { icon: "cloud-rain", label: "Pluie ou bruine" },
      { icon: "landmark", label: "Allée des Lanternes" },
    ],
  },
  {
    id: "cerf-spores",
    name: "Cerf aux mille spores",
    group: "rare",
    description:
      "Des champignons s'allument sous ses pas et s'éteignent derrière lui. Trop près, il n'en reste qu'un nuage de spores.",
    where: "Forêt des champignons, les nuits de spores",
    picto: "reindeer",
    tint: "#4a3f7a",
    variants: [],
    hours: "night",
    hint: "La nuit, la forêt change de place : suis les lumières qui poussent une à une, au bout du chemin marche une couronne.",
    hintRegion: "nord",
    conditions: [
      { icon: "moon", label: "La nuit" },
      { icon: "sparkles", label: "Spores" },
      { icon: "landmark", label: "Forêt des champignons" },
    ],
  },
  {
    id: "ours-moussu",
    name: "Ours moussu",
    group: "rare",
    description:
      "Une butte de mousse, un arbuste, trois fleurs. La butte se lève, s'étire, bâille, et se recouche. Dix heures, c'est bien trop tôt.",
    where: "Lisière de la Forêt Potage, à l'aube, dans la brume",
    picto: "bear",
    tint: "#5b7a35",
    variants: [],
    hours: "day",
    hint: "Cette colline n'est sur aucune carte. Elle ronfle quand la brume se lève. Ne plante rien dessus.",
    hintRegion: "nord",
    conditions: [
      { icon: "sun", label: "À l'aube" },
      { icon: "cloud-fog", label: "Brume matinale" },
      { icon: "landmark", label: "Forêt Potage" },
    ],
  },
  {
    id: "mammouth-fantome",
    name: "Mammouth fantôme",
    group: "rare",
    description:
      "Géant, pâle, transparent. Il traverse la combe d'un pas lent, sans laisser de traces, et la neige passe à travers lui.",
    where: "Combe des Bois de renne, dans le blizzard",
    picto: "mammoth",
    tint: "#3f6f9a",
    variants: [],
    hint: "Le sol tremble, et pourtant rien n'est passé. Le blizzard se souvient d'un ami immense. Cherche ses pas : il n'y en a pas.",
    hintRegion: "toundra",
    conditions: [
      { icon: "clock", label: "Jour et nuit" },
      { icon: "snowflake", label: "Blizzard" },
      { icon: "landmark", label: "Combe des Bois de renne" },
    ],
  },
  {
    id: "phenix-cendre",
    name: "Phénix de cendre",
    group: "rare",
    description:
      "De loin, un tas de cendres que personne ne balaie. Regarde-le quelques secondes : il s'embrase, déploie ses ailes et retombe.",
    where: "Observatoire du Volcan, au crépuscule, sous les cendres",
    picto: "phoenix",
    tint: "#8a4426",
    variants: [],
    hours: "day",
    hint: "Il neige gris sur la montagne qui gronde. Ne balaie pas ce tas de cendres au bord du vide : il attend seulement qu'on le regarde.",
    hintRegion: "volcan",
    conditions: [
      { icon: "sun", label: "Au crépuscule" },
      { icon: "flame", label: "Cendres ou éruption" },
      { icon: "landmark", label: "Observatoire du Volcan" },
    ],
  },
  {
    id: "dragon-cascade",
    name: "Dragon de cascade",
    group: "rare",
    description:
      "Un long dragon d'eau, à peine plus clair que la chute. Il la remonte à contre-courant, fait une boucle dans l'écume et recommence.",
    where: "Cascade du Dragon, sous la pluie",
    picto: "waterdragon",
    tint: "#2f7f9a",
    variants: [],
    hint: "La cascade ne porte pas son nom pour rien. Quand la pluie la gonfle, regarde bien : une partie de l'eau monte.",
    hintRegion: "gres",
    conditions: [
      { icon: "clock", label: "Jour et nuit" },
      { icon: "cloud-rain", label: "Pluie" },
      { icon: "landmark", label: "Cascade du Dragon" },
    ],
  },
  {
    id: "singe-musicien",
    name: "Singe d'or musicien",
    group: "rare",
    description:
      "Une flûte de bambou, un air tout simple et deux élèves attentifs. Dérangé, il finit sa phrase, salue et saute dans la brume.",
    where: "Corniche des Singes d'or, au coucher du soleil",
    picto: "goldmonkey",
    tint: "#b0701e",
    variants: [],
    hours: "day",
    hint: "Le jour finit, et la corniche fait silence. Un air monte entre les mille piliers. Coupe ton moteur : c'est impoli.",
    hintRegion: "gres",
    conditions: [
      { icon: "sun", label: "Au coucher du soleil" },
      { icon: "music", label: "Ensoleillé" },
      { icon: "landmark", label: "Corniche des Singes d'or" },
    ],
  },
  {
    id: "axolotl-lanterne",
    name: "Axolotl lanterne",
    group: "rare",
    description:
      "Rose, géant, les branchies en plumets de lumière. Les feux follets lui tournent autour. Il sourit, souffle une bulle et coule dedans.",
    where: "Les mares du marais lumineux, par feux du marais",
    picto: "axolotl",
    tint: "#a8406e",
    variants: [],
    hours: "night",
    hint: "Les feux du marais ne se perdent pas : ils rentrent tous au même endroit. Suis-les jusqu'au sourire sous l'eau.",
    hintRegion: "sud",
    conditions: [
      { icon: "moon", label: "La nuit" },
      { icon: "sparkles", label: "Feux du marais" },
      { icon: "landmark", label: "Le marais lumineux" },
    ],
  },
  {
    id: "baleine-etoiles",
    name: "Baleine aux étoiles",
    group: "rare",
    description:
      "Bleu nuit, une constellation sur le dos. Elle souffle, saute une fois, très lentement, et replonge. Il faut flotter pour la voir de près.",
    where: "Au large d'un phare, par marée de lumière",
    picto: "whale",
    tint: "#34408a",
    variants: [],
    hours: "night",
    hint: "Le phare ne guide pas que les bateaux. Quand la marée s'allume, compte les étoiles : il y en a une poignée sous l'eau.",
    hintRegion: "cote",
    conditions: [
      { icon: "moon", label: "La nuit" },
      { icon: "waves", label: "Marée de lumière" },
      { icon: "landmark", label: "Au large des phares" },
    ],
  },
  {
    id: "bernard-kart",
    name: "Bernard-l'ermite au kart",
    group: "rare",
    description:
      "Il habite une vieille coque de kart rouillée, le volant encore en place. Il marche de côté et rentre chez lui au moindre bruit.",
    where: "Les plages des villages de pêcheurs, au soleil",
    picto: "crab",
    tint: "#b0522c",
    variants: [],
    hours: "day",
    hint: "Une épave a changé de place depuis hier. Le pilote est parti, un autre s'est installé. Il conduit de côté.",
    hintRegion: "cote",
    conditions: [
      { icon: "sun", label: "Le jour" },
      { icon: "umbrella", label: "Ensoleillé" },
      { icon: "landmark", label: "Villages de pêcheurs" },
    ],
  },
  {
    id: "tortue-ile",
    name: "Tortue-île",
    group: "rare",
    description:
      "Un palmier, un peu de sable : un îlot, donc. Puis l'îlot ouvre un œil et s'éloigne sans se presser. Une petite de la géante du sud ?",
    where: "Au large, là où la carte ne marque rien",
    picto: "turtle",
    tint: "#3f8a6a",
    variants: [],
    hours: "day",
    hint: "Un îlot manque à l'appel certains matins. Le palmier, lui, est toujours à l'heure. Demande-lui la route : il la connaît.",
    hintRegion: "cote",
    conditions: [
      { icon: "sun", label: "Le jour" },
      { icon: "umbrella", label: "Ensoleillé ou neutre" },
      { icon: "waves", label: "Au large" },
    ],
  },
  {
    id: "perroquet-fantome",
    name: "Perroquet fantôme",
    group: "rare",
    description:
      "Translucide, une patte de bois. Il répète le moteur des karts qui passent, un peu en retard, un peu plus aigu. Il se trouve très drôle.",
    where: "Le mât des épaves, dans la brume marine",
    picto: "parrot",
    tint: "#2f8a8a",
    variants: [],
    hours: "night",
    hint: "Le navire a coulé, pas les potins. Sur le mât, quelqu'un répète tout, même le bruit de ton moteur.",
    hintRegion: "cote",
    conditions: [
      { icon: "moon", label: "La nuit" },
      { icon: "cloud-fog", label: "Brume marine" },
      { icon: "anchor", label: "Le mât d'une épave" },
    ],
  },
];

/** The rare animals (group `rare`): counted apart, as the curiosities */
export const CARNET_RARE_SPECIES = CARNET_SPECIES.filter(
  (species) => species.group === "rare"
);

/** The species counted in the total (not the curiosities, nor the rare animals) */
export const CARNET_COUNTED_SPECIES = CARNET_SPECIES.filter(
  (species) => !species.curiosity && species.group !== "rare"
);

/**
 * The wildlife's props (hub-props.ts FAUNA, `livestock`): a prop's species by its type
 * and its variant (its hue modulo its tints), its variant within the species
 */
export const CARNET_FAUNA_PROPS: Record<
  string,
  { species: readonly string[]; variants: number }
> = {
  // (farms.py: a sheep, a brown cow, a black cow, a pig)
  livestock: {
    species: ["mouton", "vache-brune", "vache-noire", "cochon"],
    variants: 4,
  },
  // (a gull, a dark one, a brown one)
  birds: { species: ["mouette", "corbeau", "passereau"], variants: 3 },
  butterflies: { species: ["papillon"], variants: 5 },
  fish: { species: ["poisson"], variants: 2 },
  crabs: { species: ["crabe"], variants: 3 },
  wisps: { species: ["feu-follet"], variants: 3 },
  // (hub-wildlife.ts: their tints are looks of one species, but the parrots' colors)
  squirrel: { species: ["ecureuil"], variants: 1 },
  monkey: { species: ["singe"], variants: 1 },
  crocodile: { species: ["crocodile"], variants: 1 },
  scorpion: { species: ["scorpion"], variants: 1 },
  reindeer: { species: ["renne"], variants: 1 },
  fox: { species: ["renard"], variants: 1 },
  owl: { species: ["hibou"], variants: 1 },
  frog: { species: ["grenouille"], variants: 1 },
  flamingo: { species: ["flamant"], variants: 1 },
  turtle: { species: ["tortue"], variants: 1 },
  lizard: { species: ["lezard"], variants: 1 },
  ibex: { species: ["bouquetin"], variants: 1 },
  hare: { species: ["lievre"], variants: 1 },
  parrot: { species: ["perroquet"], variants: 3 },
  bat: { species: ["chauve-souris"], variants: 1 },
  penguin: { species: ["manchot"], variants: 1 },
  marmot: { species: ["marmotte"], variants: 1 },
  dipper: { species: ["cincle"], variants: 1 },
  falcon: { species: ["faucon-cuivre"], variants: 1 },
  marsbot: { species: ["robot-explorateur"], variants: 1 },
  jerboa: { species: ["gerboise"], variants: 1 },
  yak: { species: ["yack"], variants: 1 },
  wolf: { species: ["loup"], variants: 1 },
  eagle: { species: ["aigle"], variants: 1 },
  macaque: { species: ["macaque"], variants: 1 },
  duck: { species: ["canard"], variants: 1 },
  pigeon: { species: ["pigeon"], variants: 1 },
  salamander: { species: ["salamandre"], variants: 1 },
  snail: { species: ["escargot-geant"], variants: 1 },
  treant: { species: ["treant"], variants: 1 },
  redpanda: { species: ["panda-roux"], variants: 1 },
  crane: { species: ["grue"], variants: 1 },
  muskox: { species: ["boeuf-musque"], variants: 1 },
  ptarmigan: { species: ["lagopede"], variants: 1 },
  puffin: { species: ["macareux"], variants: 1 },
  seal: { species: ["phoque"], variants: 1 },
  goldmonkey: { species: ["rhinopitheque"], variants: 1 },
  goral: { species: ["goral"], variants: 1 },
};
