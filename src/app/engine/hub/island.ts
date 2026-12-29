import { TerrainProvider } from "../terrain/terrain-provider";
import { cutShare, shoreAt } from "./hub-shore";
import { PLATFORM_STEP, PlatformSet } from "./hub-platforms";
import type { IslandDeck, IslandPlatform } from "./hub-platforms";
import { StreetSet } from "./hub-streets";
import { TrafficNet } from "./traffic/traffic-net";
import type { IslandTunnel } from "./hub-tunnels";
import { CITY_SOLIDS } from "./props/city-shops";
import { ROAD_LIGHT_SOLIDS } from "./props/road-lights";
import { BEACH_PROP_SOLIDS } from "./props/beachprop";
import { BEAVER_WOOD_SOLIDS } from "./props/beaverwood";
import { UNDERGROWTH_SOLIDS } from "./props/undergrowth";
import { islandClearings } from "./boss/mushroom-glade";
import { soupSteam } from "./soup-steam";
import { growsInCourse } from "./challenges/course-clearings";

/**
 * An island of the hub, as tools/hub/island1_map.py exports it: a grid of points every
 * `cell` map px (heights, biome and flags), cut in regions loaded around the kart,
 * and the props placed on it. Point (i, j) is at map (i * cell, j * cell); x east,
 * y south (world y = - map y, z up, 1 unit = 1 map px).
 */

export type Rgb = [number, number, number];

export interface IslandBiome {
  id: string;
  name: string;
  color: Rgb;
  /** Speed factor (1: a road) */
  ground: number;
}

export interface IslandSite {
  id: string;
  name: string;
  /** ("place": a place to go to with no race, Gorge rouage: no arch) */
  kind: "race" | "arena" | "village" | "place";
  /**
   * Not one of the signposts' destinations (their arrows' names follow the other
   * sites' order): Gorge rouage's race, « Cité rouage », tools/hub/gorge_race.py
   */
  unsigned?: boolean;
  /**
   * The name on the signposts' arrows when not its own: la Station orbitale's (its
   * race hidden high over the sea, reached by the Vaisseau alien's teleporter), whose
   * signposts and crystal trails lead to the desert's space centre, « Centre spatial »
   */
  signName?: string;
  /**
   * Its arch drawn by its circuit (la Forêt des Champignons : l'arche de branches,
   * tools/hub/mushroom_forest.py) : hub-markers.ts n'en dessine que l'enseigne
   */
  ownArch?: boolean;
  /**
   * Son enseigne ailleurs qu'à son entrée (le Grand Prix Riviera : sur son arche de
   * départ) : x, y, sa hauteur au-dessus de `h` (px), le sens de la route dessous
   */
  signAt?: [number, number, number, number, number];
  /**
   * No column of light over it: a place found by driving round (Gorge rouage's
   * hamlet, spring, lookout, foundry and mill, tools/hub/gorge_places.py)
   */
  quiet?: boolean;
  /** Hors des cartes tant que ce lieu du carnet n'est pas trouvé (la course des vagues) */
  secret?: string;
  x: number;
  y: number;
  h: number;
  /**
   * How the race is entered: "pad", a teleport pad (an interior, as the alien ship:
   * the race starts when the kart drives onto it, hub-markers.ts); else under an arch
   */
  entry?: "pad";
  /**
   * Its arch's way and half width (the arch over a circuit's start in the air, le
   * hangar du Vaisseau alien : no road there): dx, dy (map), px
   */
  archWay?: [number, number, number];
  /**
   * Doors taking the kart elsewhere at once (Toit Néon's tower: its main door up onto
   * its deck, its stairwell's door back down: hub-doors.ts)
   */
  doors?: IslandDoor[];
}

/** Les pièces du décor du vaisseau (hub-mothership.ts) */
export type ShipDecor = "coil" | "tank" | "saucer" | "crate" | "crystal";

/**
 * Le vaisseau mère (tools/hub/alien_mothership.py `mothership`) : px de carte, hauteurs
 * absolues (px au-dessus de la mer)
 */
export interface IslandMothership {
  /** Le milieu de sa coque, le niveau 0 de son circuit (le sol du hangar) */
  x: number;
  y: number;
  z: number;
  /** Le carré de son circuit : x0, y0, x1, y1 */
  box: [number, number, number, number];
  /** Le rayon du sol de l'intérieur, sa hauteur sous z ; le rayon de la coque */
  floor: number;
  drop: number;
  hull: number;
  /** Le profil de la coque (rayon, hauteur au-dessus de z), du dessous au sommet */
  profile: [number, number][];
  /** Ses secteurs (le tour) ; un hublot tous les n secteurs, entre deux hauteurs */
  sectors: number;
  portholes: [number, number, number];
  /** La baie du cockpit : son milieu, sa demi-ouverture (degrés), ses hauteurs */
  window: [number, number, number, number];
  /** Le hangar : x0, y0, x1, y1 (ses murs compris), la demi-largeur de ses portes */
  hangar: [number, number, number, number];
  doors: number;
  /** Le rayon : son cercle au sol (x, y, le sol), le dessous de la coque au-dessus */
  beam: [number, number, number, number];
  /** L'iris de la descente dans le sol du hangar (x, y, z), la sortie au sol */
  iris: [number, number, number];
  out: [number, number, number];
  /**
   * Le socle du téléporteur (éteint : la Station orbitale, chantier suivant) : x, y, z
   */
  teleporter: [number, number, number];
  /** Le générateur : x, y, le rayon de son puits */
  generator: [number, number, number];
  /** La ligne de départ peinte (x, y, sa demi-largeur), les places de la grille */
  start?: [number, number, number];
  grid?: [number, number][];
  /** Les planches de vitesse (hub-boost.ts : x, y, sens, hauteur derrière, devant) */
  boosts?: [number, number, number, number, number][];
  /** Le décor de l'intérieur : genre, x, y, cap (degrés), taille (alien_mothership.py) */
  decor?: [ShipDecor, number, number, number, number][];
}

/**
 * La Station orbitale (tools/hub/orbital_station.py `station`), un volume d'espace caché
 * très haut au-dessus de la mer : px de carte, hauteurs absolues
 */
export interface IslandStation {
  /** Son carré (x0, y0, x1, y1), son niveau 0 ; le volume (de, à : hauteurs) */
  box: [number, number, number, number];
  z: number;
  volume: [number, number];
  /** La plate-forme de départ : x0, y0, x1, y1 */
  plaza: [number, number, number, number];
  /** Le téléporteur de retour (x, y, z, rayon), l'arrivée depuis le vaisseau */
  teleporter: [number, number, number, number];
  arrival: [number, number, number];
  /** Peintes au sol : la ligne de départ (x, y, demi-largeur), les places de la grille */
  start?: [number, number, number];
  grid?: [number, number][];
  /** Le module en tube : son entrée (x, y), sa sortie (x, y) */
  tube: [number, number, number, number];
  /** La tour de la spirale (x, y, rayon), la grande roue (x, y, rayon) */
  tower: [number, number, number];
  wheel: [number, number, number];
  /** Le looping : son entrée (x, y), sa sortie (x, y), son rayon */
  loop: [number, number, number, number, number];
  /** Les anneaux de boost (hub-rings.ts) */
  rings: [number, number, number, number, number, string][];
  /** Les planches de vitesse (x, y, sens, hauteurs derrière et devant : hub-boost.ts) */
  boosts?: [number, number, number, number, number][];
}

/**
 * A door of a site (map px): the kart driving within reach of (x, y) is taken to
 * (toX, toY), heading `rotation` (the karts' degrees)
 */
export interface IslandDoor {
  x: number;
  y: number;
  toX: number;
  toY: number;
  rotation: number;
}

/**
 * A circuit's own ground painted on the island (hub-decals.ts), or a group of fields,
 * the village's paths, the city's streets: its image a rectangle of a decal page
 */
export interface IslandDecal {
  /** Its page (IslandInfo.decalPages), its rectangle there: x, y, width, height (texels) */
  page: number;
  rect: [number, number, number, number];
  /** Its top-left corner, its size, its fade at its sides (map px) */
  x: number;
  y: number;
  size: number;
  fade: number;
  /** No wild grass under it (the farms' fields: hub-grass.ts reads its alpha) */
  bare?: boolean;
  /** Flat paint (the fields, the paths, the streets): the facets' light softened under it */
  soft?: boolean;
  /**
   * Read between its texels (the streets: their edges across the texels, along the
   * island's roads, smooth lines instead of the texels' stairs)
   */
  smooth?: boolean;
  /**
   * A `smooth` decal kept sharp up close (Gorge rouage's setts: a kart is a few
   * texels wide, their joints mixed over a whole texel were a blur): its texels
   * mixed over a quarter of a texel at least, two screen px at most
   */
  crisp?: boolean;
  /**
   * Swept: no weather's cover (snow, sand) on it (a circuit in the snow: its track
   * seen whatever the weather)
   */
  swept?: boolean;
  /**
   * Lush: thick grass on it and round it (Forêt Potage's circuit), at least this share
   * (0..1) of the clumps kept (hub-decals.ts hubDecalLush, hub-grass.ts); fireflies
   * over it at night (hub.service.ts LUSH_FIREFLIES)
   */
  lush?: number;
}

/**
 * A farm's sown plot (tools/hub/farms.py): its crop, its frame's origin (map px), the
 * unit vectors along its rows and across them, its extent along (a0..a1) and across
 * (b0..b1) them (px in its frame), its rows' period and a row's width (px: the rows
 * painted on its decal across [k period, k period + width)). Its crops grown in relief
 * near the kart (hub-crops.ts).
 */
export type IslandField = [
  crop: string,
  x: number,
  y: number,
  alongX: number,
  alongY: number,
  acrossX: number,
  acrossY: number,
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  period: number,
  row: number,
];

/** An atlas page of the decals' images (hub-decals.ts) */
export interface IslandDecalPage {
  image: string;
  /** Its size (texels) */
  width: number;
  height: number;
}

export interface IslandInfo {
  /** The points' layout in the region files (see ISLAND_FORMAT; absent: 1) */
  format?: number;
  id: string;
  name: string;
  cell: number;
  cols: number;
  rows: number;
  region: number;
  regionCols: number;
  regionRows: number;
  heightUnit: number;
  biomes: IslandBiome[];
  roadColor: Rgb;
  roadGround: number;
  bridgeColor: Rgb;
  lavaColor: Rgb;
  waterColor: Rgb;
  iceColor: Rgb;
  sites: IslandSite[];
  /** The bosses' arenas (tools/hub/boss_arenas.py; boss/boss-catalog.ts decodes them) */
  bosses?: unknown;
  /** The hint steles (tools/hub/hint_steles.py; carnet/hint-steles.ts decodes them) */
  hintSteles?: unknown;
  /**
   * Places named on the signposts that are not sites (a trail's end: Skjaldvik), their
   * rows in the names' atlas after the sites' (signposts.py SIGN_NAMES)
   */
  signNames?: string[];
  spawn: { x: number; y: number; direction: number };
  roads: [number, number][][];
  /** Each road's half width (map px), else ROAD_HALF (the circuits' roads are wider) */
  roadHalves?: number[];
  /** Each road's style: "trail" for the dirt trails (trailColor), else a road */
  roadStyles?: ("road" | "trail")[];
  /**
   * Le revêtement le long de chaque route : ses repères [px, 1 terre .. 2 pavés .. 3
   * asphalte], null : une piste de course (hub-road-look.ts, road_surfaces.py)
   */
  roadSurfaces?: ([number, number][] | null)[];
  /**
   * Each road's stretches through the town ([from, to] map px along it): the city's
   * avenues, painted on the streets' decal (tools/hub/city_streets.py), no ribbon
   * drawn there
   */
  roadTown?: [number, number][][];
  /** The dirt trails' colour (beaten earth) */
  trailColor?: Rgb;
  /** The glow map: the glowing mushrooms', crystals', sites' light (hub-light.ts):
   * one image, its tiles' index */
  glow?: IslandGlow;
  /** The circuits' own ground (their maps), the fields, the paths, the streets */
  decals?: IslandDecal[];
  /** The decals' images, packed into a few atlas pages (tools/hub/decal_atlas.py) */
  decalPages?: IslandDecalPage[];
  /** The farms' sown plots, in the order sown (hub-crops.ts) */
  fields?: IslandField[];
  /** The tunnels: their axis from portal to portal, their floor (hub-tunnels.ts) */
  tunnels?: IslandTunnel[];
  /**
   * The waters of another tint (hub-water.ts: the first WATER_TINTS of them): their
   * box (map px), their colour (sRGB 0..255), `glow`: lit a little at night
   * (Valhalla's crater's lake; not Gorge rouage's torrent)
   */
  waterTints?: {
    x: number;
    y: number;
    width: number;
    height: number;
    color: [number, number, number];
    glow?: boolean;
  }[];
  /** The props driven onto (hub-platforms.ts, tools/hub/platforms.py) */
  platforms?: IslandPlatform[];
  /** The decks along curved lines (hub-platforms.ts, hub-decks.ts, tools/hub/decks.py) */
  decks?: IslandDeck[];
  /**
   * The great halls under a roof (the robot factory's: tools/hub/robot_factory.py):
   * x0, y0, x1, y1 (map px); no rain nor snow in them, no cinema camera
   */
  halls?: [number, number, number, number][];
  /**
   * The pits dug below the sea's level (the toxic lab's: tools/hub/toxic_lab.py): x0,
   * y0, x1, y1 (map px); the sea not drawn over them (hub-water.ts)
   */
  pits?: [number, number, number, number][];
  /**
   * Les abords d'un site de course où le HUD affiche son nom plutôt que celui du biome
   * (la rampe de l'entrée du Labo Toxique : tools/hub/toxic_lab.py entrance_box) : x0,
   * y0, x1, y1 (px de carte), l'id du site (hub.service.ts zoneName)
   */
  siteBoxes?: [number, number, number, number, string][];
  /**
   * La mer pas dessinée au-dessus de cette boîte (x0, y0, x1, y1, px de carte ; la
   * fosse du labo et la rampe de son entrée, tools/hub/toxic_lab.py dry_box) ; à défaut
   * le premier des `pits` (hub-water.ts)
   */
  dryBox?: [number, number, number, number];
  /**
   * Les souterrains sous le niveau de la mer (le tunnel du prélude :
   * tools/hub/prelude_island.py sea_passage) : chacun ses boîtes (x0, y0, x1, y1, px
   * de carte) et la hauteur (px) sous laquelle la caméra y est. Tant qu'elle est dans
   * l'une, la mer n'est pas dessinée au-dessus de leur réunion (hub-water.ts
   * HubWater.follow) à la place de `dryBox`
   */
  seaPassages?: [number, number, number, number, number][][];
  /**
   * The lava of another tint (the toxic lab's poison: chunks.ts, hub-far.ts): its box
   * (map px), its colour (sRGB 0..255)
   */
  lavaTints?: {
    x: number;
    y: number;
    width: number;
    height: number;
    color: [number, number, number];
  }[];
  /**
   * Les cavernes sous terre (la Mine de cristaux : tools/hub/crystal_mine.py) : leur
   * boîte (x0, y0, x1, y1), leur sol, le dessous de leur plafond (px) ; hub-lamps.ts :
   * le soleil n'y entre pas, leurs lanternes et leurs tabliers les éclairent
   */
  caves?: [number, number, number, number, number, number][];
  /**
   * Le vaisseau mère dans le ciel au-dessus du site du crash (le Vaisseau alien :
   * tools/hub/alien_mothership.py) : sa coque, son hangar, son rayon tracteur, le socle
   * du téléporteur (hub-mothership.ts)
   */
  mothership?: IslandMothership;
  /** La Station orbitale, cachée (orbital_station.py, hub-station.ts) */
  station?: IslandStation;
  /** The boost pads on the long roads (hub-boost.ts, tools/hub/boost_pads.py) */
  boostPads?: [number, number, number, number, number][];
  /**
   * The raised arenas' towers (Toit Néon's): their middle x, y, their deck's reach (a
   * square) and the ground round them (map px); left out of the coarse relief
   * (chunks.ts: their models drawn afar, hub-props.ts farRoofSpireParts)
   */
  towers?: [number, number, number, number][];
  /**
   * The rare animals' places (tools/hub/rare_fauna.py; hub-rare-fox.ts): a species'
   * spots [x, y, turn] (map px, degrees as a prop's)
   */
  rareFauna?: { species: string; spots: [number, number, number][] }[];
  rivers: [number, number][][];
  /**
   * The big rivers' fords (tools/hub/fords.py: shallow from bank to bank): x, y, the
   * stream's way there (degrees), the water's width (px), the river's index
   */
  fords?: [number, number, number, number, number][];
  propTypes: string[];
  /** The talking characters, a bubble over their head (tools/hub/npcs.py, hub-talk.ts) */
  npcs?: IslandNpc[];
  minimap: string;
  minimapScale: number;
  /** The big map's image (M) in squares, its zones (map-tiles.ts, map-zones.ts): their
   * index; absent, the minimap's image */
  mapTiles?: string;
  /** The water's distance to the shore (hub-water.ts): its image, a pixel every this
   * many points, values per cell (128 = the shore, more in the water) */
  shore?: string;
  shoreStride?: number;
  shoreScale?: number;
}

/**
 * A talking character (tools/hub/npcs.py): its foot (map px), its head's height over
 * the ground (px: its bubble's anchor), the point the kart is put on to look at it
 * (hubDebug.npc), its name and its lines (shown in turn, one each time the kart comes
 * near)
 */
export interface IslandNpc {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Its feet's height, off the island's ground (the ship, the station) */
  h?: number;
  head: number;
  view: [number, number];
  lines: string[];
  /** Its lines in English (the challenges' givers: theme-table.ts), absent: French */
  linesEn?: string[];
  nameEn?: string;
  /** Heard from this many times further than the others (hub-talk.ts), absent: 1 */
  reach?: number;
  /** Changes when it has something else to say (the lantern thief's taunts) */
  beat?: number;
}

/**
 * The region files' layout (island.json's `format`), (region + 1)² points each, in rows:
 * - 2 (now): Int16 heights (heightUnit), Uint8 flags (1 tunnel, 2 portal, bits 2..3 the
 *   shallows' depth level (ATTR_WADE: 0 deep, absent in older files), 16 water,
 *   32 road, 64 bridge, 128 lava), Uint8 biome (an
 *   index in `biomes`, NO_BIOME: none), Int8 shore;
 * - 1 (before): Int16 heights, Uint8 flags with the biome in its low 4 bits, Int8 shore.
 * far.bin follows it (format 2: a biome byte per point after the flags).
 */
export const ISLAND_FORMAT = 2;
/**
 * px: a site this far over or under the kart is not near it, when either is this high
 * (the Vaisseau alien's start in the ship, over the crash site: siteNear)
 */
const SITE_LEVELS = 300;
const SITE_AIR = 900;
/** A point's biome byte: no biome */
export const NO_BIOME = 255;

/**
 * A point's word in memory (attrAt): its biome in the low byte, its flags byte (the
 * file's) in the high byte, so `attr & ATTR_BIOME` is its biome
 */
export const ATTR_BIOME = 0xff;
export const ATTR_WATER = 0x10_00;
export const ATTR_ROAD = 0x20_00;
export const ATTR_BRIDGE = 0x40_00;
/**
 * A bridge's deck over the water (both bits): the kart rolls on its height, the chunks
 * draw the water under it (its level read from the water beside)
 */
export const ATTR_DECK = ATTR_WATER | ATTR_BRIDGE;
export const ATTR_LAVA = 0x80_00;

/**
 * The grip on the frozen water (the snow biome's lakes and streams, frozen in every
 * one of its weathers): Frost Peak's ice patches' (its gripMap's green, 72)
 */
export const ICE_GRIP = 72 / 255;

/**
 * A water point's shallows (tools/hub/shallows.py): its depth level, 3 on the shore's
 * edge down to 1 on the last ring the kart wades in (WADE_REACH cells from the land);
 * 0: the deep water (the kart falls in), as every water point of an older file
 */
export const ATTR_WADE = 0x0c_00;
export const WADE_SHIFT = 10;
/** The water's depth share where it is deep: halfway from the last wadeable ring on */
export const WADE_DEEP = 1.5;
/** A ground this low or lower: a wall (the sea biome's, 0) */
const SEA_GROUND = 0.05;
/** A deep point's depth share (beyond the shallows' 0..1) */
const DEEP_SHARE = 2;
/** The ground in the shallows (its speed share): on the shore's edge, at their limit */
export const WADE_GROUND: readonly [number, number] = [0.85, 0.62];
/** The grip in the shallows (the kart sliding a little): on the edge, at the limit */
export const WADE_GRIP: readonly [number, number] = [0.9, 0.6];
/**
 * The ground in the deep water (its speed share): the kart still drives on, slower,
 * while it sinks (RacerService.sink)
 */
export const DEEP_GROUND = 0.45;
/** How far the kart sinks into the shallows at their limit (px: their bed) */
export const WADE_SINK = 2.6;

/** Water the kart falls in or wades through (not the water under a bridge's deck) */
function wetWord(attr: number): boolean {
  return (attr & ATTR_WATER) !== 0 && (attr & ATTR_BRIDGE) === 0;
}

/**
 * A point's depth share (0: land; the shallows' levels 1/3, 2/3, 1; the deep water
 * DEEP_SHARE): interpolated over a facet, the kart's depth
 */
export function pointDepth(attr: number): number {
  if (!wetWord(attr)) {
    return 0;
  }
  const level = (attr & ATTR_WADE) >> WADE_SHIFT;
  return level === 0 ? DEEP_SHARE : (4 - level) / 3;
}

/** Wadeable at this depth share (the kart drives on; beyond: it falls in) */
export function wadeable(depth: number): boolean {
  return depth <= WADE_DEEP;
}

/** The shallows' ground (speed share) at a depth share (0..1, the deeper the slower) */
export function wadeGround(depth: number): number {
  const t = Math.min(1, Math.max(0, depth));
  return WADE_GROUND[0] + (WADE_GROUND[1] - WADE_GROUND[0]) * t;
}

/** The shallows' grip at a depth share */
export function wadeGrip(depth: number): number {
  const t = Math.min(1, Math.max(0, depth));
  return WADE_GRIP[0] + (WADE_GRIP[1] - WADE_GRIP[0]) * t;
}
/** A point over a tunnel's tube (hub-tunnels.ts: its floor under the ground) */
export const ATTR_TUNNEL = 0x01_00;
/**
 * A point of a tunnel portal's strip: the facets whose three points have it are left
 * out (the slope that would fill the portal's mouth; its model hides the gap)
 */
export const ATTR_PORTAL = 0x02_00;

/**
 * The points' words from the files' bytes: `flags` (format 2) and `biomes`, or the old
 * attribute bytes alone (format 1: `biomes` null, the biome in the low 4 bits, 15: none)
 */
export function pointWords(
  flags: Uint8Array,
  biomes: Uint8Array | null
): Uint16Array {
  const out = new Uint16Array(flags.length);
  for (const [k, f] of flags.entries()) {
    let biome: number;
    let bits = f;
    if (biomes) {
      biome = biomes[k];
    } else {
      biome = f & 0x0f;
      biome = biome === 0x0f ? NO_BIOME : biome;
      bits = f & 0xf0;
    }
    out[k] = (bits << 8) | biome;
  }
  return out;
}

/** A region file's points (`side`: its points per row, `format`: island.json's) */
export function decodeRegion(
  bin: ArrayBuffer,
  side: number,
  format = 1
): { heights: Int16Array; attrs: Uint16Array; shore: Int8Array | null } {
  const count = side * side;
  // (copied: the Int16 view must start on an even byte)
  const heights = new Int16Array(bin.slice(0, count * 2));
  const flags = new Uint8Array(bin, count * 2, count);
  const v2 = format >= 2;
  const biomes = v2 ? new Uint8Array(bin, count * 3, count) : null;
  const at = v2 ? count * 4 : count * 3;
  const shore =
    bin.byteLength >= at + count ? new Int8Array(bin, at, count) : null;
  return { heights, attrs: pointWords(flags, biomes), shore };
}

/**
 * The free place nearest (x, y) (map px), searched on rings `step` px apart out to
 * `search` px: free there and on a ring of `clearance` px around (the kart and its
 * camera just behind it out of the walls next to it). Null when none.
 */
export function nearestFree(
  x: number,
  y: number,
  free: (x: number, y: number) => boolean,
  search: number,
  clearance: number,
  step = 16
): { x: number; y: number } | null {
  const clear = (px: number, py: number) => {
    if (!free(px, py)) {
      return false;
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (!free(px + Math.cos(a) * clearance, py + Math.sin(a) * clearance)) {
        return false;
      }
    }
    return true;
  };
  for (let radius = 0; radius <= search; radius += step) {
    const steps = Math.max(1, Math.round((radius * Math.PI * 2) / 24));
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * radius;
      const py = y + Math.sin(a) * radius;
      if (clear(px, py)) {
        return { x: px, y: py };
      }
    }
  }
  return null;
}

/**
 * Drowned: fished out onto the nearest shore (nearestShore), searched in
 * rings SHORE_STEP px apart up to SHORE_REACH px, put SHORE_INLAND px past its edge; a
 * shore within SHORE_RISE px of the water's height (not a cliff over it) taken first
 */
const SHORE_STEP = 8;
const SHORE_REACH = 480;
/**
 * ...then (out at sea: the coast may be far, the kart drives on in the deep water
 * while it sinks) in rings SHORE_FAR_STEP px apart up to SHORE_FAR_REACH px
 */
const SHORE_FAR_STEP = 32;
const SHORE_FAR_REACH = 4000;
const SHORE_INLAND = 14;
const SHORE_RISE = 40;

/**
 * The shore nearest a kart drowned at (x, y): the nearest `dry` place (not the water,
 * a wall, a prop...) with dry ground a little inland past it, the kart facing away
 * from the water; the closest in height to the water among the nearest (not up a
 * cliff over it when a beach is as near). Null: none within SHORE_FAR_REACH px.
 */
export function nearestShore(
  x: number,
  y: number,
  dry: (x: number, y: number) => boolean,
  heightAt: (x: number, y: number) => number
): { x: number; y: number; rotation: number; h: number } | null {
  const level = heightAt(x, y);
  let best: { x: number; y: number; rotation: number; h: number } | null = null;
  let bestRise = Infinity;
  for (let r = SHORE_STEP; r <= SHORE_FAR_REACH;) {
    const step = r <= SHORE_REACH ? SHORE_STEP : SHORE_FAR_STEP;
    const count = Math.max(12, Math.round((2 * Math.PI * r) / step));
    for (let k = 0; k < count; k++) {
      const a = (2 * Math.PI * k) / count;
      const ux = Math.sin(a);
      const uy = Math.cos(a);
      const px = x + ux * r;
      const py = y + uy * r;
      // (a little inland: not on the very edge of the water)
      const ix = px + ux * SHORE_INLAND;
      const iy = py + uy * SHORE_INLAND;
      if (!dry(px, py) || !dry(ix, iy)) {
        continue;
      }
      const h = heightAt(ix, iy);
      const rise = Math.abs(h - level);
      if (rise < bestRise) {
        bestRise = rise;
        best = {
          x: ix,
          y: iy,
          rotation: ((Math.atan2(ux, uy) * 180) / Math.PI + 360) % 360,
          h,
        };
      }
    }
    // (the nearest ring with a shore low enough: no farther; past the near rings,
    // a shore however high: the nearest)
    if (best && (bestRise <= SHORE_RISE || r >= SHORE_REACH)) {
      return best;
    }
    r += step;
  }
  return best;
}

/** A prop: type (index in propTypes), map x, y, scale (1 = normal), rotation (rad) */
export interface IslandProp {
  type: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  /** The glowing mushrooms' and crystals' color, a variant (an index; bits: the
   * chalets', the petrified trunks') */
  hue?: number;
}

/**
 * The island's glow map: one image holding the lit tiles of the map's lights side by
 * side (slot 0 black; each a `gutter` px border of its neighbours'), the lights' boxes
 * (map px) and the tiles' index (hub-light.ts: a point's tile, then its light)
 */
export interface IslandGlow {
  image: string;
  boxes: { x: number; y: number; width: number; height: number }[];
  tiles?: {
    /** A tile's side (map px) */
    size: number;
    /** The grid's columns and rows over the map */
    columns: number;
    rows: number;
    /** The image's columns of slots */
    across: number;
    /** A tile's border in the image (px) */
    gutter: number;
    /** Per tile, row by row: its slot in the image (0: no light) */
    index: number[];
  };
}

/** A point under a bridge's deck (both bits: not water the kart falls in) */
export function isDeck(attr: number): boolean {
  return (attr & ATTR_DECK) === ATTR_DECK;
}

/** px: no grass under a deck lying this low over the ground (its abutments) */
const DECK_GRASS = 14;

/** A wall of a walled prop: its centre (model x, y), half width, half depth */
export type SolidBox = readonly [number, number, number, number];

/**
 * A tunnel portal's wing walls (model units): either side of its mouth (27 wide each
 * way), from its headwall out along the approach (+y)
 */
export const TUNNEL_WINGS: readonly SolidBox[] = [
  [-38.5, 8.5, 11.5, 10],
  [38.5, 8.5, 11.5, 10],
];

/**
 * A half tunnel's walls (model units, hub-props.ts CLIFF: the road along y): its rock
 * on the uphill side (-x: from its cut face at -21.5 back to its foot in the slope at
 * -48, the whole of it), its arcade's pillars and low wall on the downhill side (+x),
 * a segment 24 long
 */
export const CLIFF_GALLERY_WALLS: readonly SolidBox[] = [
  [-34.75, 0, 13.25, 12],
  [22.2, 0, 1.8, 12],
];

/**
 * Frost Peak's tunnels' vault's walls (model units, hub-props.ts FROST_VAULT: the road
 * along y, its walls at x ±29.3, a section 24 long), its portals' rock either side of
 * the mouth (its solid blocks 8 deep into the mountain, -y, out to x ±42.7), its
 * finish banner's posts (FROST_FINISH: x ±34.7)
 */
export const FROST_VAULT_WALLS: readonly SolidBox[] = [
  [-30.1, 0, 0.8, 12],
  [30.1, 0, 0.8, 12],
];
export const FROST_PORTAL_ROCK: readonly SolidBox[] = [
  [-36, -3, 6.6, 5],
  [36, -3, 6.6, 5],
];
export const FROST_FINISH_POSTS: readonly SolidBox[] = [
  [-34.7, 0, 1.1, 1.1],
  [34.7, 0, 1.1, 1.1],
];
/** A turn's chevron board's posts (hub-props.ts FROST_CHEVRON: x ±5.3) */
export const FROST_CHEVRON_POSTS: readonly SolidBox[] = [
  [-5.33, 0, 0.4, 0.4],
  [5.33, 0, 0.4, 0.4],
];

/**
 * Dédale Ninja's castle's pieces (model units, a px each: hub-props.ts NINJA_FACE,
 * NINJA_BASE, NINJA_PARAPET, NINJA_GALLERY, laid at 100 / 1.5 %): a face's wall along
 * x (its section 32 long), the stone base's edge (its coping out to +y), a parapet, a
 * covered gallery's walls either side of the road (along y, its section 24 long); the
 * keep's platform, a gate's posts, a portal's posts, a corner turret's foot
 */
export const NINJA_FACE_WALL: readonly SolidBox[] = [[0, 0.4, 16, 1.2]];
export const NINJA_BASE_EDGE: readonly SolidBox[] = [[0, 8, 16, 7.5]];
export const NINJA_PARAPET_WALL: readonly SolidBox[] = [[0, 0, 12, 1.6]];
/** A rail of the chute along y (hub-props.ts NINJA_RAIL), its posts' line */
export const NINJA_RAIL_WALL: readonly SolidBox[] = [[0, 0, 0.6, 8]];
export const NINJA_GALLERY_WALLS: readonly SolidBox[] = [
  [-33.8, 0, 0.8, 12],
  [33.8, 0, 0.8, 12],
];
export const NINJA_KEEP: readonly [number, number] = [46, 46];
/** A corner turret's stone foot (hub-props.ts NINJA_TURRET) */
export const NINJA_TURRET_FOOT: readonly [number, number] = [15, 15];
export const NINJA_GATE_POSTS: readonly SolidBox[] = [
  [-40, 0, 1.6, 1.6],
  [40, 0, 1.6, 1.6],
];
export const NINJA_PORTAL_POSTS: readonly SolidBox[] = [
  [-32.5, 0.5, 1.6, 1.6],
  [32.5, 0.5, 1.6, 1.6],
];

/** Neon Harbour's container the road goes through, `length` along x: its two walls */
function harbourTunnelWalls(length: number): readonly SolidBox[] {
  return [
    [0, 68, length / 2, 2],
    [0, -68, length / 2, 2],
  ];
}

/** Neon Harbour's gantry crane's four legs on their bogies (model units: a map px at
 * scale 100 / 1.5; hub-props.ts HARBOUR_CRANE) */
export const HARBOUR_CRANE_LEGS: readonly SolidBox[] = [
  [-30, -70, 3.6, 14],
  [30, -70, 3.6, 14],
  [-30, 70, 3.6, 14],
  [30, 70, 3.6, 14],
];

/** A prop's solid: see SOLID_PROPS */
export type SolidShape =
  | number
  | readonly [number, number]
  | readonly [number, number, number]
  | readonly SolidBox[];

/**
 * Valhalla's longship on its rollers (`longhall` 2, model units: hub-props.ts
 * longship, along y): its hull narrowing to the stem and the stern (7 wide amidships,
 * ~3.4 at y ±24, a point at ±30), the rollers' ends and the props beside it (x ±8
 * to ±9.6) within reach of its middle box; its curled stem and stern stand high over
 * the kart. Before, one box of half 10 x 34 (the hull's corners empty)
 */
export const LONGSHIP_HULL: readonly SolidBox[] = [
  [0, 0, 8, 12],
  [0, 17, 6, 5],
  [0, -17, 6, 5],
  [0, 25.5, 3.2, 3.5],
  [0, -25.5, 3.2, 3.5],
];

/** The caravanserai's walls (model units, hub-props.ts: half 30, wings 10 deep, towers
 * 5.5 wide at its corners, its gate on the front +y between x -6 and 6) */
export const CARAVANSERAI_WALLS: readonly SolidBox[] = [
  // (its back, its sides, its front wings: the walls as drawn, half 30, 10 deep)
  [0, -25.2, 30.4, 5.2],
  [-25.2, 0, 5.2, 30.4],
  [25.2, 0, 5.2, 30.4],
  [-18.2, 25.2, 12.2, 5.2],
  [18.2, 25.2, 12.2, 5.2],
  // (its corner towers, its gate's piers proud of the front)
  [-30, -30, 5, 5],
  [30, -30, 5, 5],
  [-30, 30, 5, 5],
  [30, 30, 5, 5],
  [-8, 29, 2.2, 3.2],
  [8, 29, 2.2, 3.2],
  [0, 0, 4.6, 4.6],
];

/**
 * The buried giant (model units, hub-props.ts buriedGiant): its head sunk in the sand
 * (turned a little, its ears), its hand reaching out beside it, the piece fallen
 * from its crown; the sand heaped round them is driven over
 */
export const COLOSSUS_HEAD: readonly SolidBox[] = [
  [-11, 0, 15, 12.6],
  [20, 3, 5.6, 4.4],
  [-1.5, -17, 4.2, 3.8],
];

/**
 * The crashed alien ship (model units, hub-props.ts alienShip: its nose down toward
 * +y, its back raised): under its hull, where it is too low to drive under (its
 * belly, its sides on the sand), not its raised back's rim (the kart drives under
 * it) nor its sunk front (the kart drives onto the hull there: hub-platforms.ts, a
 * kart on the hull is over these)
 */
export const ALIEN_SHIP_HULL: readonly SolidBox[] = [
  [0, 16, 71, 16],
  [0, -10, 73, 10],
  [0, -29, 56, 9],
  [0, -44, 28, 6],
];

/**
 * The dragon's skull (model units, hub-props.ts dragonSkull: along +y, its lower jaw
 * on the ground narrowing to the snout) and its leg (dragonLeg: its ankle and its
 * toes on the ground, not its thigh and its raised knee: the kart drives under them)
 */
export const DRAGON_SKULL: readonly SolidBox[] = [
  [0, 5, 19.5, 6],
  [0, 17, 23, 6],
  [0, 36, 20.5, 13],
  [0, 62, 16.5, 13],
  [0, 87, 12.5, 12],
];
export const DRAGON_LEG: readonly SolidBox[] = [
  [6, 62, 5, 6],
  [4, 71, 9, 4],
  [5, 79, 13, 4],
];

/** The water mill's house and its race with the wheel in front (model units,
 * hub-props.ts: half 12 x 8, the race along x out to y 16.5) */
export const WATERMILL_WALLS: readonly SolidBox[] = [
  [0, 0, 12.5, 8.5],
  [0, 12.25, 17.5, 4.25],
];

/** The ruined castle's curtain wall (model units, hub-props.ts CASTLE: half 40, walls
 * 4 thick, round towers 7.5 at its corners, its breach on the front +y between x -8
 * and 8) */
export const CASTLE_WALLS: readonly SolidBox[] = [
  [0, -40, 40, 2],
  [-40, 0, 2, 40],
  [40, 0, 2, 40],
  [-24, 40, 16, 2],
  [24, 40, 16, 2],
  [-40, -40, 6.5, 6.5],
  [40, -40, 6.5, 6.5],
  [-40, 40, 6.5, 6.5],
  [40, 40, 6.5, 6.5],
];

/** Neon Harbour's gantry crane's four legs on their bogies (model units, hub-props.ts
 * PORT_LEG: at x ±11, y ±8, the kart drives between them) */
export const PORT_CRANE_LEGS: readonly SolidBox[] = [
  [-11, -8, 1.8, 2.6],
  [11, -8, 1.8, 2.6],
  [-11, 8, 1.8, 2.6],
  [11, 8, 1.8, 2.6],
];

/** Circuit Tina's start gantry's two legs (model units, hub-props.ts tinaGantry: at x
 * ±19.5, the kart drives between them along y) */
export const TINA_GANTRY_LEGS: readonly SolidBox[] = [
  [-19.5, 0, 1.4, 1.4],
  [19.5, 0, 1.4, 1.4],
];

/**
 * The props stopping the kart (model units, as drawn at scale 1): a number is a
 * trunk's radius, a pair a building's footprint (half its width along the model's x,
 * half its depth along y, turned with the prop), a triple two such footprints centred
 * at plus and minus its third number along the model's x (a bridge's parapets), a list
 * of boxes (SolidBox) walls around a yard the kart drives into (a caravanserai)
 */
export const SOLID_PROPS: Record<string, SolidShape> = {
  pine: 3,
  snowpine: 3,
  oak: 3,
  birch: 2.5,
  palm: 2.5,
  jungletree: 4,
  sakura: 3,
  cactus: 3,
  deadtree: 2.5,
  rock: 5,
  boulder: 9,
  mushroom: 6,
  lamppost: 1.5,
  tower: [22, 22],
  tower2: [20, 20],
  block: [26, 18],
  block2: [24, 16],
  shop: [20, 14],
  warehouse: [32, 22],
  house: [15, 12],
  house2: [15, 12],
  cottage: [12, 10],
  barn: [18, 13],
  stall: [8, 5],
  well: 5,
  windmill: 9,
  // (the circuits' props)
  basalt: 7,
  spire: 9,
  temple: [30, 30],
  hut: [9, 9],
  tiki: 2.5,
  fence: [8, 1],
  // (les balustrades de la patinoire, leur bourrelet de neige compris : le kart glisse
  // le long sans que son corps entre dans les panneaux)
  rinkboard: [8, 5],
  // (the desert's ruins)
  ruincolumn: 3.5,
  ruinbroken: 3.5,
  ruinfallen: [10, 3],
  ruinwall: [16, 2.5],
  ruinpillar: 3.8,
  obelisk: 5,
  // (the stepped platform: the kart climbs its tiers, hub-platforms.ts; a wall from
  // where its first step is too high)
  ruinsteps: [18, 14],
  ruinblock: 3.5,
  // (the glowing mushrooms' stems)
  glowgiant: 4.5,
  glowtall: 2.4,
  glowshroom: 1.4,
  // (the felled trees: their stump and trunk)
  log: [12.5, 3],
  // (the bridges' parapets, along each side of their deck)
  bridgestone: [1.6, 16, 19.5],
  bridgewood: [1, 8, 19],
  bridgedeck: [1, 20, 20],
  // (the desert's oases, statues and camps)
  // (the caravanserai's walls: its back, sides and front wings with their corner
  // towers, the basin; the gate's passage, 12 wide, and the courtyard left free)
  caravanserai: CARAVANSERAI_WALLS,
  colossus: [16, 20],
  colossushead: COLOSSUS_HEAD,
  tent: [11, 7],
  // (the farms' haystacks and animals; their fences above)
  haystack: [7, 9.5],
  livestock: [2.6, 5.5],
  // (the coast's lighthouses, fishing huts and wrecks; the piers stand on the water)
  lighthouse: 9.5,
  fishhut: [10, 9],
  wreck: [22, 7],
  // (the pirates' ship moored in their canal, tools/hub/pirate_cove.py: its hull
  // along x, hub-props.ts pirateShip)
  pirateship: [54, 14.5],
  // (the alien ship in its crater, its debris)
  alienship: ALIEN_SHIP_HULL,
  aliendebris: 3.5,
  // (the red canyon's natural arches: their two legs; its fairy chimneys)
  stonearch: [6, 5, 25],
  hoodoo: 6.5,
  // (Cratère's cover: its crates and barrels)
  crate: [5.7, 5.7],
  barrel: 4.2,
  // (the mountain's chalets and refuges, its cable car's stations and pylons)
  chalet: [11, 9],
  cablestation: [14, 16],
  cablepylon: 4,
  // (Patinoire Glacier's igloo and snowmen)
  igloo: 15,
  snowman: 4.6,
  // (the gardens' hedges; their props' posts and trunks)
  hedge: [8, 1.8],
  gardenprop: 1.5,
  // (the mountain roads' walls; the avalanche galleries' back wall and downhill side,
  // the road between them)
  parapet: [1.5, 10],
  gallery: [1.6, 12, 22.2],
  // (the crystal waste's clusters on their rock; the petrified trunks along x, a
  // standing stump and its fallen pieces within the same footprint)
  crystal: 7,
  petrified: [13, 4],
  // (the city's street furniture: its benches, bins, hydrants and planters; the
  // traffic lights' posts; the bus shelters and kiosks)
  streetprop: 2.5,
  trafficlight: 0.6,
  busstop: [8, 3],
  // (the indoor races' buildings at their sites: the factory, the lab and its tanks,
  // the launch base's control building and its rocket's pad, the palace)
  factory: [48, 30],
  toxiclab: [46, 26],
  launchbase: [18, 20, 26],
  galapalace: [50, 26],
  // (Dojo Sakura's buildings and small pieces: their variants' own, SOLID_VARIANTS;
  // the biggest here)
  dojohall: [107, 38],
  dojowall: [12, 2.2],
  // (the swamp's trees: their trunk, the arched roots around it let the kart brush by)
  swamptree: 3,
  // (Lava Works' forges (their walls and furnace, not the stone slab round them),
  // crucibles and wagons (their tub; the rails alone stop nothing, SOLID_VARIANTS))
  forge: [32, 22],
  crucible: 10,
  minecart: [4.2, 5],
  // (Dédale Ninja's watchtowers on their stilts and ladder; its small pieces: their
  // variants' own, SOLID_VARIANTS, the biggest here)
  watchtower: [7, 8],
  ninjaprop: [15.5, 33],
  // (the woods' variety: its trunks, stumps and fallen trunks, their variants' own,
  // SOLID_VARIANTS, the biggest here)
  woodland: [14, 3],
  // (the countryside's water mills: their house, their race and wheel in front)
  watermill: WATERMILL_WALLS,
  // (the ruined castle: its pieces' own, SOLID_VARIANTS, its curtain wall here)
  castle: CASTLE_WALLS,
  // (Forêt Potage's soup kitchen: its pieces' own, SOLID_VARIANTS, the great pot on
  // its hearth here)
  soupprop: 23,
  // (Valhalla's great hall and its longship, its small pieces: their variants' own,
  // SOLID_VARIANTS, the biggest here)
  longhall: [17, 37],
  nordprop: [1.8, 1.8, 11],
  // (Frost Peak's observatory and weather mast, its small pieces: their variants'
  // own, SOLID_VARIANTS, the biggest here)
  frostpeak: [17, 17],
  frostprop: [0.6, 0.6, 12],
  // (Neon Harbour's crane, ship and warehouse, its small pieces: their variants' own,
  // SOLID_VARIANTS, the biggest here)
  portcrane: [10.5, 50],
  portprop: [3.4, 9.4],
  // (Circuit Tina's grandstand, timing tower, pit building and start gantry, its small
  // pieces: their variants' own, SOLID_VARIANTS, the biggest here)
  tinastand: [38, 13],
  tinaprop: [7.2, 0.8],
  // (Toit Néon's tower and its lower blocks, its small pieces: their variants' own,
  // SOLID_VARIANTS, the biggest here)
  rooftower: [25, 22],
  roofprop: [6.5, 2.6],
  // (Station orbitale's launch pad, control centre, tanks, bunker and beacons: their
  // variants' own, SOLID_VARIANTS, the biggest here; its dish antennas' base)
  orbitpad: [30, 30],
  orbitdish: 6,
  // (Visite Urbaine's clock tower, fountain, bandstand, tour bus, its small pieces:
  // their variants' own, SOLID_VARIANTS, the biggest here)
  tourplace: [16, 4.6],
  tourprop: [3.4, 0.8],
  // (the crossroads' signposts: their post's own, SOLID_VARIANTS; none here, their
  // arrows (any other variant) stop nothing)
  // (a tunnel's portal: its wing walls either side of the mouth; its tube's sections
  // nothing: a kart in the tunnel is stopped by its walls, hub-tunnels.ts, one on the
  // mountain above it drives over them)
  tunnel: TUNNEL_WINGS,
  // (a half tunnel cut in a cliff: its back wall's rock and its arcade's low wall on
  // either side of the road, the biggest of its pieces' own, SOLID_VARIANTS)
  cliffgallery: CLIFF_GALLERY_WALLS,
  // (the gala's French garden: its pieces' own, SOLID_VARIANTS, the biggest here)
  galaprop: 8.5,
  // (a culvert's head beside a road or a trail: its headwall)
  culvert: [14, 1.8],
  // (Neon Harbour's security fence round its circuit: its sections, thin along x)
  harbourfence: [8, 1],
  // (Toit Néon's façades round its raised deck, its pieces on the deck: their
  // variants' own, SOLID_VARIANTS, a section of façade here)
  roofshell: [[0, 6.5, 32 / 3, 6.5]],
  roofgear: [10, 12.7],
  // (the breakwater's granite blocks at the foot of the city's quays)
  breakwater: 5,
  // (Frost Peak's run: its tunnels' vault, portals, nets, banners and finish banner,
  // their variants' own, SOLID_VARIANTS, the biggest here)
  frostvault: FROST_VAULT_WALLS,
  frostrun: FROST_FINISH_POSTS,
  // (Dédale Ninja's castle: its walls, base, parapets, galleries; its keep, gates,
  // banners and portals; their variants' own, SOLID_VARIANTS, the biggest here)
  castlewall: NINJA_GALLERY_WALLS,
  castlekeep: NINJA_KEEP,
  // (Neon Harbour's circuit pieces: their variants' own, SOLID_VARIANTS, a gate booth
  // and a container's walls here)
  harbourkit: [20, 7],
  harbourtunnel: harbourTunnelWalls(160),
  // (its stacks of containers, 128 x 52 px; its gantry cranes' four legs on their
  // bogies, on the rails 60 px apart (hub-props.ts HARBOUR_CRANE: x ±30, y ±35 × 2);
  // its ship moored in the sea, none)
  harbourbox: [64, 26],
  harbourcrane: HARBOUR_CRANE_LEGS,
  // (the desert's dinosaur egg: the egg itself, hub-props.ts DINO_EGG; its nest round
  // it the kart drives over)
  dinoegg: 7.5,
  // (the talking characters' bodies: Vieux Brumaire, hub-props.ts villager, his staff
  // inside)
  villager: 2.4,
  // (Skjaldvik, the Viking village: its pieces' own, SOLID_VARIANTS, the biggest
  // here)
  vikingvillage: [14.2, 30.4],
  vikingprop: [18, 1.6],
  // (Forêt Potage's circuit's pieces: their variants' own, SOLID_VARIANTS, its low
  // wall's section here)
  potageprop: [8, 1.6],
  // (Valhalla's crater's pieces: their variants' own, SOLID_VARIANTS, its low wall's
  // section of rune blocks here)
  valhallaprop: [8, 1.9],
  // (Gorge rouage's machinery and paddock: their variants' own, SOLID_VARIANTS, the
  // biggest here)
  gorgeworks: [26, 9.5],
  gorgeprop: [12, 2.6],
  // (its places' pieces, gorge_places.py: their variants' own, SOLID_VARIANTS, the
  // foundry's hall's box here)
  gorgehouse: [13, 9.4],
  // (the Mars base's pieces, mars_base.py: their variants' own, SOLID_VARIANTS, the
  // command dome with its airlock's reach here)
  marsbase: [20.6, 27],
  // (the north mountain's places' pieces, alpine_north.py: their variants' own,
  // SOLID_VARIANTS, the hermitage's plinth here)
  alpinesite: [15, 11],
  // (the north-west heights' places' pieces, highlands_west.py: their variants' own,
  // SOLID_VARIANTS, the shrine's base here)
  highsite: [9, 7],
  // (the open lands' places' pieces, open_lands.py: their variants' own,
  // SOLID_VARIANTS, the diner here)
  opensite: [12, 6.5],
  // (the vegetable gardens' own pieces, farms.py: their variants' own, SOLID_VARIANTS,
  // the scarecrow's post here)
  potager: 0.8,
  // (Lava Works' pieces in the volcano's crater: their variants' own, SOLID_VARIANTS,
  // the blast furnace's plinth here)
  lavaworks: 20,
  lavaprop: [15.5, 9.5],
  // (l'usine de robots : ses pièces, SOLID_VARIANTS, un mur ici)
  usineprop: [20, 4],
  // (la Soirée de Gala : ses pièces, SOLID_VARIANTS, un mur ici)
  palaisprop: [20, 3],
  // (la Forêt des Champignons : ses pièces, SOLID_VARIANTS, une racine ici)
  champiprop: [20, 2.5],
  // (le Labo Toxique : ses pièces, SOLID_VARIANTS ; rien par défaut)
  laboprop: 0,
  // (la Mine de cristaux : ses pièces, SOLID_VARIANTS, une lanterne ici)
  mineprop: 1,
  // (Retro City, la Visite Urbaine : leurs pièces, SOLID_VARIANTS ; rien par défaut)
  villeprop: 0,
  parisprop: 0,
  // (la ville, props/city-shops.ts CITY_SOLIDS : leurs pièces, SOLID_VARIANTS)
  shopprop: [17, 11],
  homeprop: [17, 11],
  cityprop: [28, 12],
  // (les luminaires des routes : ROAD_LIGHT_SOLIDS)
  roadlight: 0.5,
  // (the hint steles by the roads: their plinth, hub-props.ts HINT_STELE)
  hintstele: [5.5, 2.5],
  // (Wukong's bamboo grove: its variants' own, SOLID_VARIANTS, the ruined shrine here)
  bamboogrove: [14, 12.5],
  // (la toundra, tundra_biome.py : sa tente ; les autres pièces par leur variante)
  tundraprop: 7.5,
  // (le sous-bois de la jungle : seuls ses rochers, par leur variante)
  undergrowth: 3.6,
  // (le bois rongé du Grand Barrage : souches et tas de bois, par leur variante)
  beaverwood: 6.2,
  // (la Plage du Château de sable : parasols, planches, châteaux ratés, par leur variante)
  beachprop: 3.6,
  // (la côte de basalte, basalt_biome.py : ses orgues ; les autres pièces par leur
  // variante)
  basaltprop: 8,
  // (les piliers de grès, sandstone_biome.py : ses aiguilles ; les autres pièces par
  // leur variante)
  sandstoneprop: 14,
};
/**
 * The props drawn in variants (a bit of their hue each) whose variants stop the kart
 * differently: by type, the variant's own solid (as SOLID_PROPS), by its hue
 */
export const SOLID_VARIANTS: Record<string, Record<number, SolidShape>> = {
  // (Gorge rouage's machinery, hub-props.ts GORGE_WORKS: a paddle wheel between its
  // two frames (the one under its head carrying the shortcut's planks: its frames'
  // feet only, within the planks' width over it, a solid has no height: a kart
  // leaving the planks by their side must fall, not stop in the air against the
  // wheel under it); a propeller's mast's four feet; the tower's base; the gear block's
  // plinth; a stand. Its small pieces: a pipe run's section on its trestles, a riser,
  // a lantern's post, the paddock tent's four posts and its workbench (driven
  // through beside it), the stores, a pennant line's two poles, a chevron board's)
  gorgeworks: {
    1: [18, 7.6],
    33: [13.4, 7.6],
    2: [5.8, 5.8],
    4: 9.6,
    8: [17, 5.5],
    16: [26, 9.5],
    // (the enriched decor, gorge_machines.py: a great gear's train against the rock,
    // high over the kart, stops nothing; on its iron frame, its plinth; a stack's
    // plinth; a beam engine's bed; a pipes' gantry's two towers, either side of the
    // track)
    64: 0,
    192: 0,
    320: 0,
    448: 0,
    960: [[0, -4, 17, 7]],
    1024: 7.5,
    2048: [[0, -1.9, 18, 8]],
    4096: [
      [-47.6, 0, 3.6, 3],
      [47.6, 0, 3.6, 3],
    ],
    // (the airship, high over the canyon: its foot stops nothing, gorge_sky.py)
    8192: 0,
  },
  gorgeprop: {
    1: [12, 2.6],
    2: 2.5,
    4: 1.1,
    8: [
      [-9, -6, 0.6, 0.6],
      [9, -6, 0.6, 0.6],
      [-9, 6, 0.6, 0.6],
      [9, 6, 0.6, 0.6],
      [0, -3.4, 5.5, 1.8],
    ],
    16: [5.4, 4.2],
    32: [0.6, 0.6, 12],
    // (a chevron board: its two posts)
    64: [
      [-9, 0, 0.6, 0.6],
      [9, 0, 0.6, 0.6],
    ],
    // (a pipe hung on the rock: over the kart; a pipe down a cliff: its valve box; a
    // valve, a vent; a boiler with its firebox; a horizontal engine with its flywheel)
    128: 0,
    256: [[0, 2.6, 2.5, 2.5]],
    512: 1.6,
    1024: 2.4,
    2048: [[-1.75, 0, 11.75, 4.5]],
    4096: [[0, 0.5, 11, 3.5]],
  },
  // (Gorge rouage's places, hub-props.ts GORGE_HOUSE: a tower-house's and a cottage's
  // stone base; a footbridge's two trestles (the kart drives under its deck); a
  // garden's wall and bed; the lookout's bench, spyglass and lantern post (its
  // flagstones driven over); the spring-house's basin; the foundry's broken walls,
  // its chimney and furnace (driven into by its open front); a wagon's tub; a heap
  // of scrap; a lantern's post; a railing)
  gorgehouse: {
    1: [5.5, 5.5],
    2: [5, 5],
    4: [
      [-11, 0, 0.6, 2.8],
      [11, 0, 0.6, 2.8],
    ],
    8: [[0, 0.5, 10.4, 2.7]],
    16: [
      [0, -2.4, 4, 1.2],
      [5, 3, 1, 1],
      [-9, 3, 0.6, 0.6],
    ],
    32: 6.2,
    64: [
      [-8.7, -8.4, 4.5, 0.6],
      [0, -8.4, 4.2, 0.6],
      [8.7, -8.4, 4.5, 0.6],
      [-12.4, -3.4, 0.6, 5.5],
      [-12.4, 5.2, 0.6, 3.2],
      [12.4, -4.6, 0.6, 4.3],
      [12.4, 3.8, 0.6, 4.1],
      [-9.4, 8.4, 2.6, 0.6],
      [10.2, 8.4, 1.6, 0.6],
      [8.4, -6.2, 2.9, 2.9],
      [-5, -5.4, 3, 2.2],
    ],
    128: [3.9, 4.9],
    256: 5,
    512: 0.6,
    1024: [12, 0.4],
  },
  // (Gorge rouage's mine, gorge_mine.py: none in it (a solid has no height: the karts
  // on the rock over its rooms would hit it), but the loaded wagon outside on the
  // bank, hub-props.ts GORGE_MINE: cart | ore | outside, its tub GORGE_MINE.cart and
  // its rim, 0.2 more)
  gorgemine: {
    45_056: [3.9, 5],
  },
  // (the north mountain's places, alpine_north.py, hub-props.ts ALPINE_SITE: the
  // hermitage on its plinth, its belfry, the prayer flags (the kart under their
  // line, through their thin poles), the watchtower, the mine's portal and the rock
  // round it (its back in the escarpment: the kart stops at its door, not in its
  // false gallery), a shed, a wagon's tub (its rails driven over), the shepherd's hut,
  // a dry-stone wall's section, a cairn, a lantern's post, the spoil heap)
  alpinesite: {
    1: [15, 11],
    2: [3.8, 3.8],
    4: 0,
    8: [6.5, 6.5],
    16: [[0, -3, 12, 4.4]],
    32: [6, 4],
    64: [[0, 1, 2.4, 3.2]],
    128: [9.3, 6.3],
    256: [9, 1.2],
    512: 1.6,
    1024: 0.4,
    2048: 6,
  },
  // (the north-west heights' places, highlands_west.py, hub-props.ts HIGH_SITE: the
  // fox shrine's base and its steps, its fountain, a fox on its pedestal, the wishes'
  // rack, a hot spring's pool in its raised ring of stones (its sitting stone
  // included), the bathhouse, the sawmill's floor, a log pile, the woodcutter's stump
  // and sawhorse, the semaphore's footing, the upper basin on its plinth and its
  // steps)
  highsite: {
    1: [
      [0, 0, 9, 7],
      [0, 8.4, 3.2, 2.2],
    ],
    2: [3.8, 2.6],
    4: 1.7,
    8: [4.3, 0.6],
    16: [
      [0, 0, 11.5, 9.5],
      [12, 0, 1.8, 2.7],
    ],
    32: [7.5, 5],
    64: [12, 5.5],
    128: [6.4, 3],
    256: [
      [-1.6, 0, 1.6, 1.6],
      [2.6, 0, 2.2, 1.1],
    ],
    512: [3.5, 3.5],
    1024: [
      [0, 0, 9.6, 7.6],
      [11.2, 1, 1.8, 1.7],
    ],
  },
  // (the open lands' places, open_lands.py, hub-props.ts OPEN_SITE: the diner on its
  // plinth and its door's steps, the pumps' island and the canopy's four posts (the
  // kart under the canopy), the neon sign's pole, the water tower's four legs (the
  // kart between them), a planted car's body where it stands out of the sand, the
  // guinguette's five posts and its bar (the kart on its dance floor), a string of
  // bulbs (the kart under it, through its thin poles), a bistro table, a rowboat, a
  // row of hives, the honey hut and its jars' table, the observatory on its legs and
  // its steps, the mast's foot)
  opensite: {
    1: [
      [0, 0, 12, 6.2],
      [8.6, 6.6, 2, 0.9],
    ],
    2: [
      [0, 0, 6.5, 1.7],
      [-7.6, -4.6, 0.5, 0.5],
      [7.6, -4.6, 0.5, 0.5],
      [-7.6, 4.6, 0.5, 0.5],
      [7.6, 4.6, 0.5, 0.5],
    ],
    4: 0.6,
    8: [
      [-3.4, -3.4, 0.4, 0.4],
      [3.4, -3.4, 0.4, 0.4],
      [-3.4, 3.4, 0.4, 0.4],
      [3.4, 3.4, 0.4, 0.4],
    ],
    16: [[0, -0.3, 2.2, 2.7]],
    32: [
      [-11, -8, 0.5, 0.5],
      [11, -8, 0.5, 0.5],
      [-11, 8, 0.5, 0.5],
      [11, 8, 0.5, 0.5],
      [0, -7, 6.8, 1.6],
    ],
    64: 0,
    128: 1.8,
    256: [2, 5.4],
    512: [7.5, 1.8],
    1024: [
      [0, 0, 5.7, 4.2],
      [2.6, 5.4, 1.5, 0.7],
    ],
    2048: [
      [0, 0, 8, 6],
      [5.6, 8, 1.2, 2.2],
    ],
    4096: 1,
  },
  // (Neon Harbour's circuit pieces, its race's models at the map's size (model units
  // a map px at scale 100 / 1.5): its four containers' walls either side of the road
  // driven through (inner face at 66, outer 70, their length hub-props.ts
  // HARBOUR_TUNNELS), its bridge's railings, its exit gantry's two feet, a gate
  // booth's curb island, the roundabout's island)
  harbourtunnel: {
    1: harbourTunnelWalls(180),
    2: harbourTunnelWalls(160),
    4: harbourTunnelWalls(170),
    8: harbourTunnelWalls(160),
  },
  harbourkit: {
    16: [
      [0, 57.5, 113, 1],
      [0, -57.5, 113, 1],
    ],
    32: [
      [-110, 0, 4, 4],
      [110, 0, 4, 4],
    ],
    64: [20, 7],
    128: 52,
  },
  // (Dojo Sakura's dojo hall, side hall, gate (its middle open), bell pavilion,
  // pagoda, torii (its two feet))
  dojohall: {
    1: [107, 38],
    2: [77, 30],
    4: [16, 24, 32],
    8: [24, 24],
    16: [20, 20],
    32: [2.7, 2.7, 26],
  },
  // (its wall's sections, stone lanterns, bamboo fences' sections; the sakura
  // temple's steps: the kart climbs them, FLOOR_PROPS)
  dojowall: { 1: [12, 2.2], 2: 3.4, 4: [8, 1], 8: 0 },
  // (Lava Works' rails alone, without their wagon)
  minecart: { 1: 0 },
  // (Dédale Ninja's training dummies, shuriken targets, the pond's footbridge: its
  // rails, the kart rolls on its deck between them)
  ninjaprop: { 1: 2.2, 2: [4.2, 1.4], 4: [0.6, 24, 14] },
  // (the fords' marks on the banks: the stakes stop nothing, the cairn hardly: its
  // foot; the garden's own pieces, SOLID_PROPS')
  gardenprop: { 1: 1.5, 2: 1.5, 4: 1.5, 8: 1.5, 16: 0, 32: 3.4 },
  // (the vegetable gardens' tomato stakes and pumpkins driven through, their
  // scarecrow's post)
  potager: { 1: 0, 2: 0, 4: 0.8 },
  // (the woods' birch clump, autumn tree, dead tree, fallen trunk along x, stump)
  woodland: { 1: 3, 2: 3, 4: 2.6, 8: [14, 3], 16: 3.2 },
  // (the ruined castle's curtain wall (its breach open into the courtyard), its keep
  // with its buttresses, its fallen blocks; the stone watchtowers on the crests, their
  // footing)
  castle: { 1: CASTLE_WALLS, 2: [13, 13], 4: 5, 8: 8.6 },
  // (Forêt Potage's great soup pot on its hearth, giant carrot (its mound), broccoli
  // tree (its stalk), heap of chopped vegetables)
  soupprop: { 1: 23, 2: 5, 4: 4, 8: 5 },
  // (Valhalla's great hall, its longship on its rollers and props; its runestones,
  // braziers, shield racks, palisade's sections, the gate's two posts (the kart drives
  // between them), spectral trees' trunks)
  longhall: { 1: [17, 37], 2: LONGSHIP_HULL },
  nordprop: {
    1: 3,
    2: 2.4,
    4: [7, 1.6],
    8: [12, 1.8],
    16: [1.8, 1.8, 11],
    32: 2,
  },
  // (Frost Peak's observatory, its weather mast; its snowdrifts and snow poles (the
  // kart drives over and through them), lanterns' posts, pennant lines' two poles,
  // instrument shelters)
  frostpeak: { 1: [17, 17], 2: 3.8 },
  frostprop: { 1: 0, 2: 0, 4: 0.6, 8: [0.6, 0.6, 12], 16: [2.6, 2.1] },
  // (Neon Harbour's gantry crane (its four legs on their bogies, the kart drives
  // between them), its container ship, its warehouse; its stacks of containers,
  // bollards, floodlights, nets' racks, buoys, tugs; its quay's sections flat, the kart
  // drives on them)
  portcrane: { 1: PORT_CRANE_LEGS, 2: [10.5, 50], 4: [21, 14] },
  portprop: {
    1: [6.2, 5.2],
    2: [6.2, 7.8],
    4: [6.2, 5.2],
    8: 1.4,
    16: 1.2,
    32: [5.5, 1],
    64: 1.8,
    128: 1.8,
    256: [3.4, 9.4],
    512: 0,
  },
  // (Circuit Tina's grandstand, timing tower, pit building, start gantry (its two
  // legs, the kart drives between them); its track's sections flat (the kart drives on
  // them), walls of tyres, flags' poles, floodlight masts, billboards, podium)
  tinastand: { 1: [38, 13], 2: [4.7, 4.7], 4: [30, 9], 8: TINA_GANTRY_LEGS },
  tinaprop: {
    1: 0,
    2: [6.3, 2.1],
    4: 0.4,
    8: 1.2,
    16: [7.2, 0.8],
    32: [6.9, 2.6],
  },
  // (Toit Néon's tower (its fire escape within), its lower blocks (their fire escape
  // and sign within); its neon signs, parked cars, barriers, AC units, lamp posts)
  rooftower: { 1: [25, 22], 2: [24.5, 16] },
  roofprop: {
    1: [6.5, 0.8],
    2: [5.6, 2.6],
    4: [5.6, 2.6],
    8: [6, 1],
    16: [4, 3],
    32: 0.6,
  },
  // (Station orbitale's launch pad, control centre, tanks, bunker; its beacons' masts;
  // its pad's fence sections)
  orbitpad: {
    1: [30, 30],
    2: [26, 14],
    4: [16, 9],
    8: [11, 8],
    16: 0.6,
    32: [8.4, 0.4],
  },
  // (Visite Urbaine's clock tower, fountain (its basin), bandstand, tour bus; its
  // squares' paving flat, the kart drives on it; its information boards, café tables
  // (their table: the chairs and the parasol let the kart brush by), strings of
  // lights' two posts)
  tourplace: { 1: [8, 8], 2: 10, 4: 9.5, 8: [16, 4.6], 16: 0 },
  tourprop: { 1: [3.4, 0.8], 2: 1.5, 4: 1.5, 8: [0.6, 0.6, 10] },
  // (the crossroads' signposts' post, the city's metal one; their arrows and plates
  // (every other variant: the site's index added to it) stop nothing)
  signpost: { 1: 1.2, 32: 0.8 },
  // (a half tunnel's vault (its back wall's rock, uphill), with its lantern or not;
  // its arcade's pillar and low wall (downhill); its heads' pier and back wall)
  cliffgallery: {
    1: [CLIFF_GALLERY_WALLS[0]],
    9: [CLIFF_GALLERY_WALLS[0]],
    2: [CLIFF_GALLERY_WALLS[1]],
    4: [
      [-23.5, -3, 2, 3],
      [22.2, -1.5, 3, 3],
    ],
    16: [
      [-23.5, 3, 2, 3],
      [22.2, 1.5, 3, 3],
    ],
  },
  // (the gala's French garden: its statues' pedestals, yew cones' foot, orange trees'
  // planters, lantern posts, round pools (their rim), urns' pedestals)
  galaprop: {
    1: [2, 2],
    2: 1.4,
    4: [1.7, 1.7],
    8: 0.7,
    16: 8.5,
    32: [1.3, 1.3],
  },
  // (Toit Néon's façades stop nothing: the kart drives off the roof over their kerb,
  // the tower's relief stops it at their foot, a battle's dome keeps its karts on the
  // roof; its ramp's walls from their parapet out (+x); its stairwell, its water
  // tower's four legs (the kart drives under its tank), its radio masts' base)
  roofshell: {
    1: 0,
    2: 0,
    4: 0,
    8: 0,
    16: [[15.5, 0, 13.5, 32 / 3]],
  },
  // (Frost Peak's run: a vault's section (with its lamp or not) its walls, a portal
  // the rock either side of its mouth, a net's section its netting (thin along y),
  // the chairlift's spans nothing (over the slope); its banners' poles, its finish
  // banner's posts, its chevron boards' posts)
  frostvault: {
    1: FROST_VAULT_WALLS,
    3: FROST_VAULT_WALLS,
    4: FROST_PORTAL_ROCK,
    8: [[0, 0, 0.5, 8]],
    16: 0,
  },
  frostrun: {
    1: 0.4,
    2: 0.4,
    4: 0.4,
    8: 0.4,
    16: FROST_FINISH_POSTS,
    32: FROST_CHEVRON_POSTS,
  },
  // (Dédale Ninja's castle: a face's wall (its eave's end turned up or not), the
  // stone base's edge, a parapet, a gallery's walls (its lantern or not), a rail of
  // its chute; the keep's
  // platform, a gate's posts, a banner's pole, a portal's posts, a corner turret's
  // foot)
  castlewall: {
    1: NINJA_FACE_WALL,
    33: NINJA_FACE_WALL,
    65: NINJA_FACE_WALL,
    97: NINJA_FACE_WALL,
    // (a face along a floor's lip: a skirt on the bank, off the floors, no solid)
    256: 0,
    2: NINJA_BASE_EDGE,
    4: NINJA_PARAPET_WALL,
    8: NINJA_GALLERY_WALLS,
    24: NINJA_GALLERY_WALLS,
    128: NINJA_RAIL_WALL,
  },
  castlekeep: {
    1: NINJA_KEEP,
    2: NINJA_GATE_POSTS,
    4: 0.4,
    8: 0.4,
    16: 0.4,
    32: NINJA_PORTAL_POSTS,
    64: NINJA_TURRET_FOOT,
  },
  roofgear: {
    1: [10, 12.7],
    2: [
      [-4.5, -4.5, 0.5, 0.5],
      [4.5, -4.5, 0.5, 0.5],
      [4.5, 4.5, 0.5, 0.5],
      [-4.5, 4.5, 0.5, 0.5],
    ],
    4: 2.6,
  },
  // (the dragon's skeleton in the rock waste, dragon_bones.py: its skull, its ribs'
  // feet either side of the cage (the kart between them, under the arches), its legs;
  // its spine, pelvis, tail and wings, low or high, stop nothing)
  dragonbone: {
    1: DRAGON_SKULL,
    2: [
      [-6, 59, 5, 5.5],
      [-6, -59, 5, 5.5],
    ],
    4: 0,
    8: 0,
    16: 0,
    32: 0,
    64: 0,
    128: DRAGON_LEG,
  },
  // (Skjaldvik, the Viking village, viking_village.py: a longhouse, the great hall,
  // the drakkar afloat, the gate's two posts (the kart drives between them); its pier
  // stops nothing (the kart rolls over it: the lake under it a bridge's deck at its
  // planks' height, viking_village.py pier_deck); its palisade's sections, shield racks,
  // barrels, campfire's ring, braziers, hides' frames, woodpiles, runestones)
  vikingvillage: {
    1: [8.6, 19.4],
    2: [14.2, 30.4],
    4: [
      [0, 0, 7.6, 22],
      [0, 27, 4.6, 5],
      [0, -27, 4.6, 5],
    ],
    8: 0,
    16: [
      [-12, 0, 1.9, 1.9],
      [12, 0, 1.9, 1.9],
    ],
  },
  vikingprop: {
    1: [18, 1.6],
    2: [7, 1.6],
    4: 3.2,
    8: 4.2,
    16: 2.4,
    32: [4.6, 0.8],
    64: [3.2, 1.8],
    128: [2.8, 1],
  },
  // (Forêt Potage's circuit: a leek lamp's bulb, a leek's, a cabbage's heart, the
  // pumpkins driven through, a low wall's section (plain, white), a lantern's post)
  potageprop: {
    1: 3.6,
    2: 2.9,
    4: 4.6,
    8: 0,
    16: [8, 1.6],
    32: [8, 1.6],
    64: 0.9,
  },
  // (Valhalla's crater: a low wall's section of rune blocks (runes, bare), a
  // brazier's bowl, a dragon post, a banner's mast, a dead tree's trunk and roots, a
  // spirit driven through)
  valhallaprop: {
    1: [8, 1.9],
    2: [8, 1.9],
    4: 2.4,
    8: 1.7,
    16: 0.8,
    32: 3,
    64: 0,
    // (a span of its wooden bridges, hub-props.ts HEL_BRIDGE: its two low railings,
    // the kart rolls on its planks between them)
    128: [
      [0, 32.6, 16, 0.9],
      [0, -32.6, 16, 0.9],
    ],
    // (a portal's rock footing, under its floor and its bridge: stops nothing)
    256: 0,
  },
  // (the Mars base, mars_base.py, hub-props.ts MARS_BASE: a dome (its round wall in
  // three boxes) and its airlock; a tube; a greenhouse; the giant dish's four legs
  // (the kart drives between them); the sunken rover and its drift; the landing
  // module's body; the rocket; a landing pad stops nothing (a floor, FLOOR_PROPS); a
  // row of solar panels; the meteorite; a light mast's pole; the command dome (its
  // round wall in three boxes) and its airlock; the radio tower's four legs (the kart
  // drives between them) and its hut; the parked rover)
  marsbase: {
    1: [
      [0, 0, 14, 6],
      [0, 0, 6, 14],
      [0, 0, 10.4, 10.4],
      [0, 15.2, 3, 2.4],
    ],
    2: [20, 3.2],
    4: [15.3, 7.3],
    8: [
      [-7, -7, 1.2, 1.2],
      [7, -7, 1.2, 1.2],
      [7, 7, 1.2, 1.2],
      [-7, 7, 1.2, 1.2],
    ],
    16: [6.4, 4.4],
    32: 4.6,
    64: 3.6,
    128: 0,
    256: [12.4, 2.6],
    512: 5,
    1024: 0.6,
    2048: [
      [0, 0, 20.4, 8.6],
      [0, 0, 8.6, 20.4],
      [0, 0, 14.6, 14.6],
      [0, 23, 4.6, 4.2],
    ],
    4096: [
      [-5, -5, 1, 1],
      [5, -5, 1, 1],
      [5, 5, 1, 1],
      [-5, 5, 1, 1],
      [0, 8.8, 2.7, 2.2],
    ],
    8192: [7, 4.6],
  },
  // (Lava Works' pieces, hub-props.ts LAVA_WORKS: the tall stack's plinth; the twin
  // stacks' boiler house; the blast furnace's plinth and its dust catcher (its skip
  // bridge and its runner driven by); the gantry crane's two legs on their bogies
  // (the kart drives between them, under its girder); the great gear against the
  // wall, high over the kart, stops nothing; the ladle's portal's two legs (the kart
  // drives under its pot))
  lavaworks: {
    1: [11, 11],
    2: [16, 10],
    4: [
      [0, 0, 14, 14],
      [30, 0, 6, 6],
    ],
    8: [
      [-62, 0, 2.5, 10],
      [62, 0, 2.5, 10],
    ],
    16: 0,
    32: [
      [0, -21, 4, 3],
      [0, 21, 4, 3],
    ],
  },
  // (its small pieces, LAVA_PROP: a pipe run's pipes on their trestles (its catwalk
  // over them), its corner's; the workshop; the welder's base and its girder; the
  // foreman robot; a worker)
  lavaprop: {
    1: [20, 5.2],
    2: [
      [-13, -0.2, 7, 5],
      [0.2, 13, 5, 7],
      [-0.5, 0.5, 5.5, 5.5],
    ],
    4: [15.5, 9.5],
    8: [
      [0, 0, 3.2, 3.2],
      [0, 9, 8, 1.3],
    ],
    16: 3.4,
    32: 1.2,
  },
  // (l'usine de robots, hub-props.ts USINE : un mur (épaissi : un kart lancé ne le
  // traverse pas), la porte ouverte (on passe dessous), une colonne, le toit et le pont
  // roulant loin au-dessus (rien), les deux pieds du portique de scan (le tablier passe
  // entre eux), une section de la chaîne de montage)
  usineprop: {
    1: [20, 4],
    2: 0,
    4: [[0, -1.5, 2.5, 2]],
    8: 0,
    16: 0,
    32: [
      [-40, 0, 2.5, 3.5],
      [40, 0, 2.5, 3.5],
    ],
    // (son bras robotisé à côté d'elle)
    64: [
      [0, 0, 20, 5],
      [-9, 13, 3, 3],
    ],
    // (le pignon du toit : rien ; le robot géant et ses deux échafaudages ; le poteau
    // du convoyeur aérien, on passe sous ses robots ; un rayonnage)
    128: 0,
    256: [
      [0, 0, 10, 7],
      [-23, 0, 3.6, 6.6],
      [23, 0, 3.6, 6.6],
    ],
    512: [[-19, -5, 1.2, 1.2]],
    1024: [16.6, 5],
  },
  // (la Soirée de Gala, hub-props.ts PALAIS : un mur (épaissi : un kart lancé ne le
  // traverse pas), la porte (deux sections, ses deux jambages ; on passe entre), un pavillon, le toit, la
  // verrière et les lustres au-dessus (rien), une table et ses chaises, un garde-corps,
  // l'escalier, une gloriette, les deux colonnes d'une section de la colonnade, les
  // deux poteaux d'une guirlande, un bassin, la cloison, un serveur, des danseurs)
  palaisprop: {
    1: [20, 3],
    // (a door two sections wide: its two jambs, the opening between them free)
    2: [
      [-28.5, 0, 11.5, 3],
      [28.5, 0, 11.5, 3],
    ],
    4: [8.5, 8.5],
    8: 0,
    16: 0,
    32: 0,
    64: [19, 7],
    128: [20, 1],
    256: [[0, 0, 40, 15]],
    512: 12,
    1024: [
      [-11.5, 0, 2, 2],
      [11.5, 0, 2, 2],
    ],
    2048: [
      [-20, 0, 0.6, 0.6],
      [20, 0, 0.6, 0.6],
    ],
    4096: [30, 12],
    8192: [20, 1.5],
    16_384: 1.2,
    32_768: 2,
  },
  // (la Forêt des Champignons, hub-props.ts CHAMPI : un tronc creux, ses deux parois
  // (la piste passe dedans), le tremplin à plat (rien), le pied d'un grand chapeau,
  // les deux troncs de l'arche (on passe dessous), une section de racines, les deux
  // garde-corps du pont, le poteau d'une lanterne, les champignons-étagères, la
  // cascade et les lucioles (rien), un arbre géant, une souche)
  champiprop: {
    1: [
      [0, -26.2, 50, 2],
      [0, 26.2, 50, 2],
    ],
    2: 0,
    4: 7,
    8: [
      [-33, 0, 4.5, 4.5],
      [33, 0, 4.5, 4.5],
    ],
    16: [20, 2.5],
    32: [
      [0, -28, 35, 1],
      [0, 28, 35, 1],
    ],
    64: 1,
    128: 0,
    256: 15,
    512: 0,
    1024: 0,
    2048: 6.5,
  },
  // (le Labo Toxique, hub-props.ts LABO : un mur du bunker (épaissi), le plafond loin
  // au-dessus (rien), les deux blocs de l'entrée de part et d'autre de la rampe, une
  // cuve, la cage d'ascenseur (au milieu de la spirale), le portique laser (ses pieds
  // dans le poison : rien), une baie de machines, un panneau, une bouche (rien))
  laboprop: {
    1: [32, 3],
    2: 0,
    4: [
      [20, 0, 12, 57],
      [108, 0, 12, 57],
    ],
    8: 10,
    16: [20, 20],
    32: 0,
    64: [15, 4],
    128: 0.8,
    256: 0,
    // (le pilier de la passerelle d'accès dans la salle de la spirale, ses suspentes :
    // sous la passerelle et hors de la spirale, rien)
    512: 0,
    1024: 0,
  },
  // (la Mine de cristaux, hub-props.ts MINE : la montagne et la voûte (au-dessus de
  // tout, rien), les deux poteaux du portique, de l'arche et du cadre de la bouche
  // (on passe dessous), le pied d'une grue, le poteau d'une lanterne, des
  // stalagmites)
  mineprop: {
    1: 0,
    256: 0,
    4: [
      [-25, 0, 2.5, 2.5],
      [25, 0, 2.5, 2.5],
    ],
    8: [
      [-37, 0, 3, 4],
      [37, 0, 3, 4],
    ],
    128: [
      [-29, 0, 3, 3],
      [29, 0, 3, 3],
    ],
    16: 7,
    32: 1,
    64: 5,
  },
  // (Retro City, hub-props.ts VILLE : l'empreinte des tours, la grille du parc, les
  // plots, les barrières, les séparateurs, la bouche du métro, un taxi, un
  // lampadaire, un kiosque ; l'enseigne sur un mur, rien)
  villeprop: {
    1: [34, 34],
    2: [35, 27],
    4: [34, 34],
    8: [30, 30],
    16: [34, 22],
    32: [10, 0.8],
    64: [
      [-6, 0, 0.6, 0.6],
      [0, 0, 0.6, 0.6],
      [6, 0, 0.6, 0.6],
    ],
    128: [7, 1.2],
    256: [8, 1.4],
    512: [3.2, 5.2],
    1024: 0,
    2048: [5.2, 2.2],
    4096: 0.6,
    8192: [4.5, 2.5],
  },
  // (la Visite Urbaine, hub-props.ts PARIS : les façades, les rotondes, les arbres et
  // le mobilier ; les boutiques de la galerie, les ailes de ses portails (on passe
  // sous l'arche) ; les murs du restaurant, les deux piliers de sa baie et du passe
  // (on passe entre), ses tables, son comptoir, ses fourneaux ; les verrières et le
  // toit au-dessus de tout, rien)
  parisprop: {
    1: [20, 12],
    2: [20, 12],
    4: [20, 12],
    8: 18,
    16: 1.1,
    32: [3, 2],
    64: 2.6,
    128: 0.9,
    256: [3.2, 5.2],
    512: [[0, -8, 10, 8]],
    1024: 0,
    2048: [
      [-49.4, 0, 19.7, 1.5],
      [49.4, 0, 19.7, 1.5],
    ],
    4096: [10, 1.5],
    8192: [
      [-38.5, 0, 11.5, 1.5],
      [38.5, 0, 11.5, 1.5],
    ],
    16_384: 0,
    32_768: 1.3,
    65_536: [[0, -0.6, 14.5, 2.4]],
    131_072: [[0, -0.6, 6.2, 4.2]],
    262_144: 0.6,
    524_288: [8, 3],
    1_048_576: [
      [-38.5, 0, 11.5, 1.5],
      [38.5, 0, 11.5, 1.5],
    ],
    2_097_152: [21, 21],
  },
  // (la ville : ses commerces, ses immeubles, ses lieux)
  ...CITY_SOLIDS,
  roadlight: ROAD_LIGHT_SOLIDS,
  // (Wukong's bamboo grove, hub-props.ts BAMBOO_GROVE: a giant clump's canes, a
  // perch's cane (its root mound brushed by), the ruined shrine's plinth and steps, its
  // rubble's stump and drum; the young shoots and the garlands nothing (overhead), a
  // lantern post its pole; on roule sur les dalles du chemin de l'Oratoire)
  bamboogrove: {
    1: 2.6,
    2: 2.4,
    4: [14, 12.5],
    8: 3.4,
    16: 0,
    32: 0,
    64: 0.6,
    128: 0,
  },
  // (la toundra : on traverse les bouleaux nains, les bois et les linaigrettes ; le
  // rocher à lichens et la tente arrêtent le kart)
  tundraprop: { 1: 0, 2: 3.2, 4: 0, 8: 7.5, 16: 0 },
  undergrowth: UNDERGROWTH_SOLIDS,
  beaverwood: BEAVER_WOOD_SOLIDS,
  beachprop: BEACH_PROP_SOLIDS,
  // (la côte de basalte : les orgues, les souches de colonnes et les blocs à lichens
  // arrêtent le kart, les filets par leurs perches ; on roule sur les pavés de la
  // chaussée et à travers l'armérie)
  basaltprop: { 1: 8, 2: 5.5, 4: 0, 8: 0, 16: 3, 32: 3 },
  // (les piliers de grès : les piliers par leur pied, l'arche par ses deux pieds (on
  // passe dessous), la griffe par le sien, le pin par son tronc, le bloc, la barrière ;
  // les boîtes de l'arche loin du milieu du décor : sandstone_biome.py garde ses deux
  // pieds dans la région de son milieu)
  sandstoneprop: {
    1: 14,
    2: 26,
    4: 11,
    8: [
      [-150, 0, 16, 14],
      [150, 0, 16, 14],
    ],
    16: [[0, 0, 18, 16]],
    32: 1.6,
    64: 6,
    128: [8, 0.8],
  },
};
/**
 * The props laid along a sloping road, leaning with it (mountain_roads.py): by type,
 * the span of their variants' bits in their hue. Above it, a code times the span: the
 * road's grade along the model's +y in hundredths (offset by SLOPE_ZERO) plus
 * SLOPE_CODES times its lift over the ground at its centre in tenths of px (offset by
 * LIFT_ZERO): the model sheared (its height raised by its y times the grade) and
 * lifted (PropPlacer), on the road's smoothed profile (Toit Néon's ramp's walls:
 * on its ramp)
 */
export const SLOPED_PROPS: Record<string, number> = {
  cliffgallery: 32,
  // (Toit Néon's ramp's walls, `roofshell` 16, circuits.py ROOF_RAMP_WALL; its
  // façades level, their hue under the span)
  roofshell: 32,
  // (Frost Peak's run: its tunnels' vault and portals, its nets on the road's slope,
  // its chairlift's spans on its cables', frost_run.py)
  frostvault: 32,
  // (Dédale Ninja's covered galleries over its stairs and its chute's rails,
  // ninja_castle.py; its walls, base and parapets level, their hue under the span:
  // nine bits, the ninth its faces with nothing over the upper floor)
  castlewall: 512,
  // (the dragon's skeleton: each piece on the rough ground along its y, its rib
  // cage's feet on theirs, dragon_bones.py)
  dragonbone: 256,
  // (a tunnel's portals and sections on a grade: Gorge rouage's back way,
  // gorge_back.py; the level tunnels' hue under the span, as before)
  tunnel: 32,
  tunnelsection: 32,
  // (Lava Works' small pieces: its workers lifted onto the pipe runs' catwalks,
  // lava_walls.py DECK_WORKERS; the pieces on the ground under the span, as before)
  lavaprop: 64,
};
/** A sloped prop's grade code for a level road, its codes, its lift code for none */
export const SLOPE_ZERO = 64;
export const SLOPE_CODES = 128;
export const LIFT_ZERO = 32;

/** A prop's variant (its hue's bits under the type's slope span `span`, 0: all) */
export function propVariant(hue: number, span: number): number {
  return span > 0 ? hue % span : hue;
}

/**
 * A sloped prop's grade along its model's +y and its lift (px) over the ground (its
 * hue over the span `span`); none (0, 0) if not sloped
 */
export function propSlope(hue: number, span: number): [number, number] {
  if (span <= 0 || hue < span) {
    return [0, 0];
  }
  const code = Math.floor(hue / span);
  return [
    ((code % SLOPE_CODES) - SLOPE_ZERO) / 100,
    (Math.floor(code / SLOPE_CODES) - LIFT_ZERO) / 10,
  ];
}

/**
 * The props drawn flat on the ground, the kart driving on them (a track's section, a
 * quay's, a courtyard's paving, a slab): their floor (as SOLID_PROPS, model units), by
 * type and variant (its hue; 0: every variant). No grass grows on it (hub-grass.ts):
 * its blades would come up through the deck.
 */
export const FLOOR_PROPS: Record<string, Record<number, SolidShape>> = {
  // (Circuit Tina's track's sections, 24 x 34 along x, their kerbs included)
  tinaprop: { 1: [12, 17] },
  // (Neon Harbour's quay's sections, 24 long along x, their apron from y -8 to 4)
  portprop: { 512: [[0, -2, 12, 6]] },
  // (the caravanserai's courtyard and its gate's passage out to the front)
  caravanserai: {
    0: [
      [0, 0, 20, 20],
      [0, 26, 6, 6],
    ],
  },
  // (the ruined castle's courtyard, inside its curtain wall)
  castle: { 1: [38, 38] },
  // (the sakura temple's steps up its mound, hub-props.ts TEMPLE_STEPS)
  dojowall: { 8: [6.2, 12] },
  // (Lava Works' forges' stone slab round their walls)
  forge: { 0: [34, 23] },
  // (Visite Urbaine's squares' paving)
  tourplace: { 16: [29.5, 29.5] },
  // (the Mars base's landing pads, hub-props.ts MARS_BASE.pad)
  marsbase: { 128: 21 },
};
/** The floors reach this much further than drawn (map px): the blades lean out */
export const FLOOR_MARGIN = 4;

/** A prop's floor (FLOOR_PROPS) for its type and variant: 0 (none) if it has none */
export function floorShape(
  floors: Record<number, SolidShape> | undefined,
  hue = 0
): SolidShape {
  return floors?.[hue] ?? floors?.[0] ?? 0;
}

/**
 * A prop's floor as the buckets' entries (as solidEntries, map px), grown by `margin`
 * map px on every side: the mask no grass grows in
 */
export function floorEntries(
  shape: SolidShape,
  prop: Pick<IslandProp, "x" | "y" | "scale" | "rotation">,
  margin = FLOOR_MARGIN
): number[][] {
  return solidEntries(shape, prop).map((entry) => {
    const grown = [...entry];
    grown[2] += margin;
    if (grown[3] !== 0) {
      grown[3] += margin;
    }
    return grown;
  });
}

/** The props are drawn this much bigger than on the circuits (the island is vast) */
export const HUB_PROP_SCALE = 1.5;
/** The solid props of a region, in buckets of this size (map px) */
const BUCKET = 64;

/** A solid's numbers in the buckets: x, y, then a radius and 0, or half width, half
 * depth and the rotation's cos and sin (a footprint) */
const SOLID_STRIDE = 6;
/**
 * A solid's prop's numbers (IslandRegion.solidProps): its type, hue, scale, its
 * footprint in its model's units (solidBoxes)
 */
const SOLID_PROP_STRIDE = 7;
/** Ground under this value is a wall (as the karts' physics) */
const SOLID_WALL = 0.05;

/** The farthest a shape reaches from its prop's centre (model units) */
function solidRadius(shape: SolidShape): number {
  if (typeof shape === "number") {
    return shape;
  }
  if (isBoxes(shape)) {
    return Math.max(
      0,
      ...shape.map(([x, y, hx, hy]) =>
        Math.hypot(Math.abs(x) + hx, Math.abs(y) + hy)
      )
    );
  }
  return Math.hypot(shape[0] + (shape[2] ?? 0), shape[1]);
}

function isBoxes(shape: SolidShape): shape is readonly SolidBox[] {
  return typeof shape !== "number" && Array.isArray(shape[0]);
}

/**
 * A prop's solid as the buckets' entries (SOLID_STRIDE numbers each, map px): a
 * circle, or footprints turned with the prop, the model's units drawn at its scale
 */
export function solidEntries(
  shape: SolidShape,
  prop: Pick<IslandProp, "x" | "y" | "scale" | "rotation">
): number[][] {
  const k = prop.scale;
  if (typeof shape === "number") {
    return shape > 0 ? [[prop.x, prop.y, shape * k, 0, 0, 0]] : [];
  }
  const cos = Math.cos(prop.rotation);
  const sin = Math.sin(prop.rotation);
  // (a point of the model: its x along map (cos, -sin), its y along map (-sin, -cos),
  // the map's y down)
  const box = (bx: number, by: number, hx: number, hy: number) => [
    prop.x + (bx * cos - by * sin) * k,
    prop.y - (bx * sin + by * cos) * k,
    hx * k,
    hy * k,
    cos,
    sin,
  ];
  if (isBoxes(shape)) {
    return shape.map(([bx, by, hx, hy]) => box(bx, by, hx, hy));
  }
  const [hx, hy, gap = 0] = shape as readonly number[];
  // (a pair of footprints: at plus and minus the gap along the model's x)
  return (gap > 0 ? [1, -1] : [0]).map((side) => box(side * gap, 0, hx, hy));
}

/**
 * A prop's solid's footprints in its model's units (as solidEntries, in the same
 * order): x, y, half width, half depth (0: a circle, its radius as the half width)
 */
export function solidBoxes(shape: SolidShape): number[][] {
  if (typeof shape === "number") {
    return shape > 0 ? [[0, 0, shape, 0]] : [];
  }
  if (isBoxes(shape)) {
    return shape.map(([bx, by, hx, hy]) => [bx, by, hx, hy]);
  }
  const [hx, hy, gap = 0] = shape as readonly number[];
  return (gap > 0 ? [1, -1] : [0]).map((side) => [side * gap, 0, hx, hy]);
}

/** Un terrain fabriqué sur l'appareil (archipel/plot.ts), grand comme une région, à son format */
export interface LocalRegion {
  heights: Int16Array;
  attrs: Uint16Array;
  shore: Int8Array;
  /** Ses décors, comme dans `.props.json` : type, x, y, échelle (%), cap, variante */
  props: number[][];
}

/** Un terrain fabriqué, posé sur la mer à cheval sur les régions qu'il touche */
interface Patch {
  /** Son coin nord-ouest (points de la carte) */
  i: number;
  j: number;
  make: () => LocalRegion;
  /** Le dernier fait ; null : à refaire quand une région le demande */
  last: LocalRegion | null;
}

/** Une région telle qu'elle est exportée, sous les terrains posés dessus */
interface BareRegion {
  heights: Int16Array;
  attrs: Uint16Array;
  shore: Int8Array | null;
  props: IslandProp[];
}

/** Un décor lu dans sa ligne (`.props.json`) */
export const islandProp = ([
  type,
  x,
  y,
  scale,
  rot,
  hue,
]: readonly number[]): IslandProp => ({
  hue,
  type,
  x,
  y,
  scale: (scale / 100) * HUB_PROP_SCALE,
  rotation: (rot * Math.PI) / 180,
});

export class IslandRegion {
  /**
   * Solid props by bucket (every bucket each one covers, the island's bucket keys:
   * the buckets past the region's sides too), SOLID_STRIDE numbers each
   */
  readonly solids = new Map<number, number[]>();
  /**
   * Each solid's prop (as `solids`, in the same order): its type, hue, scale and
   * footprint in its model's units (SOLID_PROP_STRIDE numbers each), for its height
   * (Island.solidTop)
   */
  readonly solidProps = new Map<number, number[]>();
  /** The flat props' floors (FLOOR_PROPS) by bucket, as the solids */
  readonly floors = new Map<number, number[]>();
  props: IslandProp[] = [];

  constructor(
    readonly heights: Int16Array,
    /** The points' words (biome and flags, see ATTR_BIOME) */
    readonly attrs: Uint16Array,
    /** The smooth shore (0 on the waterline, > 0 in the water), if exported */
    readonly shore: Int8Array | null = null
  ) {}
}

export class Island implements TerrainProvider {
  readonly ledges = false;
  /** The weather's grip where the kart is (set by the hub each frame) */
  grip = 1;
  /**
   * A slippery floor while a battle is played on it (the rink's ice: its arena's
   * `grip` within its dome's box), null: none
   */
  zoneGrip: { box: readonly number[]; grip: number } | null = null;
  /** Map size (px) */
  readonly width: number;
  readonly height: number;
  private readonly side: number;
  private readonly regions = new Map<number, IslandRegion>();
  /** The facet under a point (facetAt): its barycentric coordinates, heights, water */
  private readonly facetL = [0, 0, 0];
  private readonly facetZ = [0, 0, 0];
  private readonly facetW = [false, false, false];
  private readonly facetS = [0, 0, 0];
  private readonly facet = { z: 0, wet: false, ice: false, depth: 0 };
  /** The snow biome's index: its water is ice (the chunks draw it so, chunks.ts) */
  private readonly snowBiome: number;
  private readonly loading = new Map<number, Promise<IslandRegion | null>>();
  /** Les îles construites posées sur la mer (setPatch) */
  private readonly patches = new Map<string, Patch>();
  /** Sous elles, les régions telles qu'exportées */
  private readonly bare = new Map<number, BareRegion>();
  private readonly solidShape: SolidShape[];
  /** The types' variants' own solids (SOLID_VARIANTS), by their hue */
  private readonly solidVariants: (Record<number, SolidShape> | undefined)[];
  /** The types' slope spans (SLOPED_PROPS; 0: not sloped) */
  private readonly slopeSpans: number[];
  /** The biggest solid's reach (px): the regions this close to a point are checked */
  private readonly solidReach: number;
  /** The types' floors (FLOOR_PROPS), the biggest one's reach (px) */
  private readonly floorTypes: (Record<number, SolidShape> | undefined)[];
  private readonly floorReach: number;

  private constructor(
    readonly info: IslandInfo,
    private readonly base: string
  ) {
    this.side = info.region + 1;
    this.snowBiome = info.biomes.findIndex((biome) => biome.id === "snow");
    this.width = (info.cols - 1) * info.cell;
    this.height = (info.rows - 1) * info.cell;
    this.solidShape = info.propTypes.map((type) => SOLID_PROPS[type] ?? 0);
    this.solidVariants = info.propTypes.map((type) => SOLID_VARIANTS[type]);
    this.slopeSpans = info.propTypes.map((type) => SLOPED_PROPS[type] ?? 0);
    this.solidReach =
      Math.max(...this.solidShape.map((shape) => solidRadius(shape))) *
      HUB_PROP_SCALE *
      2;
    this.floorTypes = info.propTypes.map((type) => FLOOR_PROPS[type]);
    this.floorReach =
      (Math.max(
        0,
        ...this.floorTypes.flatMap((floors) =>
          Object.values(floors ?? {}).map((shape) => solidRadius(shape))
        )
      ) *
        HUB_PROP_SCALE +
        FLOOR_MARGIN) *
      2;
  }

  /** Loads the island's description (`base`: its folder, ending with /) */
  static async load(base: string): Promise<Island> {
    const response = await fetch(`${base}island.json`);
    if (!response.ok) {
      throw new Error(`Island not found: ${base}`);
    }
    const [info, streets, traffic] = await Promise.all([
      response.json(),
      StreetSet.load(base),
      TrafficNet.load(base),
    ]);
    const island = new Island(info, base);
    island.streets = streets;
    island.traffic = traffic;
    return island;
  }

  // ---- Regions ----

  private key(rx: number, ry: number): number {
    return ry * this.info.regionCols + rx;
  }

  region(rx: number, ry: number): IslandRegion | undefined {
    return this.regions.get(this.key(rx, ry));
  }

  /**
   * Une île construite posée sur la mer, son coin nord-ouest au point (`i`, `j`) de la
   * carte. Les régions déjà chargées restent la mer jusqu'à `refreshPatch`
   */
  setPatch(id: string, i: number, j: number, make: () => LocalRegion) {
    this.patches.set(id, { i, j, make, last: null });
  }

  /** Le terrain de cette île tel qu'il est posé ; null : pas encore */
  patch(id: string): LocalRegion | null {
    return this.patches.get(id)?.last ?? null;
  }

  /**
   * Cette île construite a changé : les régions qu'elle touche refaites sur place, tout
   * de suite, si elles étaient chargées (false : aucune, elles le seront à neuf). Qui en
   * a tiré son dessin le refait
   */
  refreshPatch(id: string): boolean {
    const patch = this.patches.get(id);
    if (!patch) {
      return false;
    }
    patch.last = null;
    return this.relay(patch);
  }

  /** Cette île n'est plus là : la mer d'origine à sa place (false : rien de chargé) */
  removePatch(id: string): boolean {
    const patch = this.patches.get(id);
    this.patches.delete(id);
    return !!patch && this.relay(patch);
  }

  /** Les régions chargées sous ce terrain, refaites */
  private relay(patch: Patch): boolean {
    const { region: size, regionCols, regionRows } = this.info;
    const over = (from: number, count: number) => [
      Math.max(0, Math.floor(from / size)),
      Math.min(count - 1, Math.floor((from + size) / size)),
    ];
    const [rx0, rx1] = over(patch.i, regionCols);
    const [ry0, ry1] = over(patch.j, regionRows);
    let laid = false;
    for (let ry = ry0; ry <= ry1; ry++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const key = this.key(rx, ry);
        const region = this.regions.get(key);
        if (region) {
          // (jamais rien posé dessus : elle est encore telle qu'exportée)
          const bare = this.bare.get(key) ?? region;
          this.bare.set(key, bare);
          this.regions.set(key, this.patched(rx, ry, bare));
          laid = true;
        }
      }
    }
    return laid;
  }

  /** Loads a region (its points and props), once */
  ensureRegion(rx: number, ry: number): Promise<IslandRegion | null> {
    const { regionCols, regionRows } = this.info;
    if (rx < 0 || ry < 0 || rx >= regionCols || ry >= regionRows) {
      return Promise.resolve(null);
    }
    const key = this.key(rx, ry);
    const done = this.regions.get(key);
    if (done) {
      return Promise.resolve(done);
    }
    let pending = this.loading.get(key);
    if (!pending) {
      pending = this.fetchRegion(rx, ry).then(
        (region) => {
          this.regions.set(key, region);
          this.loading.delete(key);
          return region;
        },
        () => {
          this.loading.delete(key);
          return null;
        }
      );
      this.loading.set(key, pending);
    }
    return pending;
  }

  private async fetchRegion(rx: number, ry: number): Promise<IslandRegion> {
    const name = `${this.base}r${rx}-${ry}`;
    const [bin, props] = await Promise.all([
      fetch(`${name}.bin`).then((r) => r.arrayBuffer()),
      fetch(`${name}.props.json`)
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
    ]);
    const { heights, attrs, shore } = decodeRegion(
      bin,
      this.side,
      this.info.format
    );
    // (la clairière du Roi champignon : rien n'y pousse)
    const cleared = islandClearings(this.info.id);
    const main = this.info.id === "island1";
    const kept = (props as number[][]).filter(
      ([type, x, y]) =>
        !cleared.some((c) => Math.hypot(x - c.x, y - c.y) < c.r) &&
        // (ni dans les obstacles des défis)
        !(main && growsInCourse(this.info.propTypes[type], x, y))
    );
    const placed = [...kept, ...soupSteam(this.info.propTypes, kept)];
    const bare = { heights, attrs, shore, props: placed.map(islandProp) };
    if (this.patchesOn(rx, ry).length === 0) {
      return this.regionOf(bare);
    }
    this.bare.set(this.key(rx, ry), bare);
    return this.patched(rx, ry, bare);
  }

  /** Les îles construites qui débordent sur cette région */
  private patchesOn(rx: number, ry: number): Patch[] {
    const size = this.info.region;
    return [...this.patches.values()].filter(
      ({ i, j }) =>
        Math.abs(i - rx * size) <= size && Math.abs(j - ry * size) <= size
    );
  }

  /** Une région et ce que les îles construites y posent, la mer d'origine dessous */
  private patched(rx: number, ry: number, bare: BareRegion): IslandRegion {
    const { side } = this;
    const { region: size, cell, biomes } = this.info;
    const heights = Int16Array.from(bare.heights);
    const attrs = Uint16Array.from(bare.attrs);
    const shore = bare.shore ? Int8Array.from(bare.shore) : null;
    const props = [...bare.props];
    const sea = ATTR_WATER | biomes.findIndex(({ id }) => id === "sea");
    for (const patch of this.patchesOn(rx, ry)) {
      const land = (patch.last ??= patch.make());
      // (du point de la région à celui de l'île)
      const di = rx * size - patch.i;
      const dj = ry * size - patch.j;
      for (let j = Math.max(0, -dj); j < Math.min(side, side - dj); j++) {
        for (let i = Math.max(0, -di); i < Math.min(side, side - di); i++) {
          const at = j * side + i;
          const from = (j + dj) * side + i + di;
          // (en mer : la côte la plus proche, la sienne ou celle d'à côté)
          const open =
            (land.attrs[from] & (ATTR_WATER | ATTR_BIOME)) === sea &&
            land.shore[from] >= (shore?.[at] ?? 127);
          if (!open) {
            heights[at] = land.heights[from];
            attrs[at] = land.attrs[from];
            if (shore) {
              shore[at] = land.shore[from];
            }
          }
        }
      }
      for (const row of land.props) {
        const [, x, y] = row;
        const reach = size * cell;
        if (Math.floor(x / reach) === rx && Math.floor(y / reach) === ry) {
          props.push(islandProp(row));
        }
      }
    }
    return this.regionOf({ heights, attrs, shore, props });
  }

  /** Une région, ses décors et leurs obstacles rangés */
  private regionOf({ heights, attrs, shore, props }: BareRegion): IslandRegion {
    const region = new IslandRegion(heights, attrs, shore);
    region.props = props;
    for (const prop of region.props) {
      this.addSolid(region, prop);
      this.addFloor(region, prop);
    }
    return region;
  }

  /** A prop's solid in every bucket it covers */
  private addSolid(region: IslandRegion, prop: IslandProp) {
    const shape =
      this.solidVariants[prop.type]?.[
        propVariant(prop.hue ?? 0, this.slopeSpans[prop.type])
      ] ?? this.solidShape[prop.type];
    const boxes = solidBoxes(shape);
    solidEntries(shape, prop).forEach((entry, k) => {
      const reach = entry[3] === 0 ? entry[2] : Math.hypot(entry[2], entry[3]);
      this.addEntry(region.solids, entry, reach);
      this.addEntry(
        region.solidProps,
        [prop.type, prop.hue ?? 0, prop.scale, ...boxes[k]],
        reach,
        entry
      );
    });
  }

  /** A flat prop's floor (FLOOR_PROPS) in every bucket it covers, once at loading */
  private addFloor(region: IslandRegion, prop: IslandProp) {
    const floors = this.floorTypes[prop.type];
    if (!floors) {
      return;
    }
    for (const entry of floorEntries(floorShape(floors, prop.hue), prop)) {
      const reach = entry[3] === 0 ? entry[2] : Math.hypot(entry[2], entry[3]);
      this.addEntry(region.floors, entry, reach);
    }
  }

  /** A solid's numbers (SOLID_STRIDE) in every bucket within `reach` of its centre */
  private addEntry(
    buckets: Map<number, number[]>,
    entry: number[],
    reach: number,
    at = entry
  ) {
    const [x, y] = at;
    for (
      let by = Math.floor((y - reach) / BUCKET);
      by <= Math.floor((y + reach) / BUCKET);
      by++
    ) {
      for (
        let bx = Math.floor((x - reach) / BUCKET);
        bx <= Math.floor((x + reach) / BUCKET);
        bx++
      ) {
        const key = by * 4096 + bx;
        let list = buckets.get(key);
        if (!list) {
          list = [];
          buckets.set(key, list);
        }
        list.push(...entry);
      }
    }
  }

  private bucket(x: number, y: number): number {
    return Math.floor(y / BUCKET) * 4096 + Math.floor(x / BUCKET);
  }

  /** Loads the regions within `radius` map px of a point */
  ensureAround(x: number, y: number, radius: number): Promise<unknown> {
    const size = this.info.region * this.info.cell;
    const jobs: Promise<unknown>[] = [];
    for (
      let ry = Math.floor((y - radius) / size);
      ry <= Math.floor((y + radius) / size);
      ry++
    ) {
      for (
        let rx = Math.floor((x - radius) / size);
        rx <= Math.floor((x + radius) / size);
        rx++
      ) {
        jobs.push(this.ensureRegion(rx, ry));
      }
    }
    return Promise.all(jobs);
  }

  /**
   * The props of a type among the regions loaded whose variant has one of `bits`
   * (null: all of them), within `radius` map px of a point (the larger of its x and y
   * offsets)
   */
  propsNear(
    type: number,
    bits: number | null,
    x: number,
    y: number,
    radius: number
  ): IslandProp[] {
    const size = this.info.region * this.info.cell;
    const found: IslandProp[] = [];
    for (
      let ry = Math.floor((y - radius) / size);
      ry <= Math.floor((y + radius) / size);
      ry++
    ) {
      for (
        let rx = Math.floor((x - radius) / size);
        rx <= Math.floor((x + radius) / size);
        rx++
      ) {
        if (rx < 0 || ry < 0 || rx >= this.info.regionCols) {
          continue;
        }
        for (const prop of this.regions.get(this.key(rx, ry))?.props ?? []) {
          if (
            prop.type === type &&
            (bits === null || ((prop.hue ?? 0) & bits) !== 0) &&
            Math.abs(prop.x - x) <= radius &&
            Math.abs(prop.y - y) <= radius
          ) {
            found.push(prop);
          }
        }
      }
    }
    return found;
  }

  /** Forgets the regions far from a point (memory on the phones) */
  dropFar(x: number, y: number, radius: number) {
    const size = this.info.region * this.info.cell;
    for (const key of this.regions.keys()) {
      const rx = key % this.info.regionCols;
      const ry = Math.floor(key / this.info.regionCols);
      const cx = (rx + 0.5) * size;
      const cy = (ry + 0.5) * size;
      if (Math.max(Math.abs(cx - x), Math.abs(cy - y)) > radius + size) {
        this.regions.delete(key);
      }
    }
  }

  // ---- Points ----

  /** The region holding a point and the point's index in it (or -1) */
  private locate(i: number, j: number): [IslandRegion | undefined, number] {
    const { cols, rows, region: size, regionCols, regionRows } = this.info;
    i = Math.max(0, Math.min(cols - 1, i));
    j = Math.max(0, Math.min(rows - 1, j));
    const rx = Math.min(regionCols - 1, Math.floor(i / size));
    const ry = Math.min(regionRows - 1, Math.floor(j / size));
    const region = this.regions.get(this.key(rx, ry));
    return [region, (j - ry * size) * this.side + (i - rx * size)];
  }

  /** A point's height (map px; 0 where its region isn't loaded) */
  pointHeight(i: number, j: number): number {
    const [region, index] = this.locate(i, j);
    return region ? region.heights[index] * this.info.heightUnit : 0;
  }

  /** A point's word (biome and flags; sea where its region isn't loaded) */
  pointAttr(i: number, j: number): number {
    const [region, index] = this.locate(i, j);
    return region ? region.attrs[index] : ATTR_WATER;
  }

  /**
   * A point's smooth shore (> 0 in the water, < 0 on land, 0 on the waterline; NaN when
   * not exported): where the shore's facets are cut (hub-shore.ts)
   */
  pointShore(i: number, j: number): number {
    const [region, index] = this.locate(i, j);
    return region?.shore ? region.shore[index] : Number.NaN;
  }

  /** Is this point's region loaded */
  pointLoaded(i: number, j: number): boolean {
    return this.locate(i, j)[0] !== undefined;
  }

  // ---- The terrain, as the karts feel it ----

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x <= this.width && y <= this.height;
  }

  /** The city's raised sidewalks (streets.json); null: none on this island */
  streets: StreetSet | null = null;
  /** The city's lanes for its cars (traffic.json); null: no traffic */
  traffic: TrafficNet | null = null;

  /**
   * The height of what stands at a point: the ground's (groundHeight), a city's
   * sidewalk over it (the props, the passers-by, the objects stand on it)
   */
  heightAt(x: number, y: number): number {
    return this.facetAt(x, y).z + (this.streets?.lift(x, y) ?? 0);
  }

  /**
   * The ground's height, on the facets the mesh draws (each cell cut along its
   * diagonal from (i, j) to (i + 1, j + 1), a shore's facet along its waterline),
   * without the sidewalks: the roads' ribbons, the karts' physics
   */
  groundHeight(x: number, y: number): number {
    return this.facetAt(x, y).z;
  }

  /**
   * The facet the mesh draws under a point: its height, in its water part or not (the
   * waterline halfway between a water point and a land point, hub-shore.ts)
   */
  private facetAt(
    x: number,
    y: number
  ): { z: number; wet: boolean; ice: boolean; depth: number } {
    const cell = this.info.cell;
    const gx = Math.max(0, Math.min(this.width, x)) / cell;
    const gy = Math.max(0, Math.min(this.height, y)) / cell;
    const i = Math.min(this.info.cols - 2, Math.floor(gx));
    const j = Math.min(this.info.rows - 2, Math.floor(gy));
    const fx = gx - i;
    const fy = gy - j;
    const l = this.facetL;
    const z = this.facetZ;
    const w = this.facetW;
    // (the facet (i, j), (i + 1, j), (i + 1, j + 1) or (i, j), (i + 1, j + 1), (i, j + 1))
    const upper = fx >= fy;
    const ia = i + 1;
    const ja = upper ? j : j + 1;
    const ib = upper ? i + 1 : i;
    const jb = j + 1;
    if (upper) {
      l[0] = 1 - fx;
      l[1] = fx - fy;
      l[2] = fy;
    } else {
      l[0] = 1 - fy;
      l[1] = fx;
      l[2] = fy - fx;
    }
    z[0] = this.pointHeight(i, j);
    z[1] = this.pointHeight(ia, ja);
    z[2] = this.pointHeight(ib, jb);
    w[0] = Island.wet(this.pointAttr(i, j));
    w[1] = Island.wet(this.pointAttr(ia, ja));
    w[2] = Island.wet(this.pointAttr(ib, jb));
    const s = this.facetS;
    s[0] = this.pointShore(i, j);
    s[1] = this.pointShore(ia, ja);
    s[2] = this.pointShore(ib, jb);
    const facet = this.facet;
    shoreAt(l, z, w, facet, (a, b) => cutShare(s[a], s[b]));
    // (its water part frozen as the chunks draw it: as its first water point; its
    // depth share over its points, the land's 0)
    facet.ice = false;
    facet.depth = 0;
    if (facet.wet) {
      facet.depth =
        l[0] * pointDepth(this.pointAttr(i, j)) +
        l[1] * pointDepth(this.pointAttr(ia, ja)) +
        l[2] * pointDepth(this.pointAttr(ib, jb));
      let attr = this.pointAttr(ib, jb);
      if (w[0]) {
        attr = this.pointAttr(i, j);
      } else if (w[1]) {
        attr = this.pointAttr(ia, ja);
      }
      facet.ice = this.frozen(attr);
    }
    return facet;
  }

  /** A water point frozen (the snow biome's lakes and streams; not under a deck) */
  frozen(attr: number): boolean {
    return Island.wet(attr) && (attr & ATTR_BIOME) === this.snowBiome;
  }

  /** On the ice (frozen water, as drawn): the kart rolls on it, slipping */
  isIce(x: number, y: number): boolean {
    return this.inside(x, y) && this.facetAt(x, y).ice;
  }

  /**
   * In the shallows (liquid water, not deep): its depth share (> 0, up to WADE_DEEP),
   * 0 elsewhere (the land, the ice, the deep water)
   */
  wadeAt(x: number, y: number): number {
    if (!this.inside(x, y) || this.attrAt(x, y) & ATTR_LAVA) {
      return 0;
    }
    const facet = this.facetAt(x, y);
    return facet.wet && !facet.ice && wadeable(facet.depth)
      ? Math.max(facet.depth, 0.01)
      : 0;
  }

  /** In the water as drawn, shallow or deep (not the ice): no kart put there */
  isWet(x: number, y: number): boolean {
    if (!this.inside(x, y)) {
      return false;
    }
    const facet = this.facetAt(x, y);
    return (facet.wet && !facet.ice) || this.isWater(x, y);
  }

  /**
   * In liquid water, shallow or deep (not the ice, nor the lava): its depth share
   * (> 0, up to DEEP_SHARE), else 0
   */
  waterDepth(x: number, y: number): number {
    if (!this.inside(x, y) || this.attrAt(x, y) & ATTR_LAVA) {
      return 0;
    }
    const facet = this.facetAt(x, y);
    return facet.wet && !facet.ice ? Math.max(facet.depth, 0.01) : 0;
  }

  /** The ground's own grip (0..1, 1 dry): the ice's, the shallows' */
  gripAt(x: number, y: number): number {
    const own = this.groundGrip(x, y);
    const zone = this.zoneGrip;
    return zone &&
      x >= zone.box[0] &&
      y >= zone.box[1] &&
      x <= zone.box[2] &&
      y <= zone.box[3]
      ? Math.min(own, zone.grip)
      : own;
  }

  private groundGrip(x: number, y: number): number {
    if (this.isIce(x, y)) {
      return ICE_GRIP;
    }
    const depth = this.wadeAt(x, y);
    return depth > 0 ? wadeGrip(depth) : 1;
  }

  /** The nearest point's word (biome and flags, see ATTR_BIOME) */
  attrAt(x: number, y: number): number {
    const cell = this.info.cell;
    return this.pointAttr(Math.round(x / cell), Math.round(y / cell));
  }

  biomeIndexAt(x: number, y: number): number {
    return this.attrAt(x, y) & ATTR_BIOME;
  }

  /**
   * On a road (the island's, a laid circuit's track) or a bridge's deck: the nearest
   * point's flag (a race on the island: a kart off it too long is carried back)
   */
  isRoad(x: number, y: number): boolean {
    return (
      this.inside(x, y) && (this.attrAt(x, y) & (ATTR_ROAD | ATTR_BRIDGE)) !== 0
    );
  }

  biomeAt(x: number, y: number): IslandBiome {
    return this.info.biomes[this.attrAt(x, y) & ATTR_BIOME];
  }

  /**
   * The ground's speed factor; `solids`: the props' solids count (not those of a
   * prop buried there under the relief, hub-tunnels.ts)
   */
  ground(x: number, y: number, solids = true): number {
    if (!this.inside(x, y)) {
      return 0;
    }
    const attr = this.attrAt(x, y);
    // (the water as drawn: up to the waterline; the ice smooth as a road, but slippery;
    // the shallows slow, the deeper the slower)
    const facet = this.facetAt(x, y);
    if (attr & ATTR_LAVA) {
      return 0;
    }
    if (facet.wet && !facet.ice) {
      if (solids && this.solidAt(x, y)) {
        return 0;
      }
      // (the deep water: driven on, slower, the kart sinking in it)
      return wadeable(facet.depth) ? wadeGround(facet.depth) : DEEP_GROUND;
    }
    if (facet.ice) {
      return solids && this.solidAt(x, y) ? 0 : this.info.roadGround;
    }
    if (attr & ATTR_BRIDGE) {
      // (a bridge's parapets stop the kart)
      return isDeck(attr) && solids && this.solidAt(x, y)
        ? 0
        : this.info.roadGround;
    }
    if (solids && this.solidAt(x, y)) {
      return 0;
    }
    if (attr & ATTR_ROAD) {
      return this.info.roadGround;
    }
    const ground = this.info.biomes[attr & ATTR_BIOME]?.ground ?? 1;
    // (the bank above the waterline whose nearest point is the sea's (its ground a
    // wall): driven on down into the shallows beside it)
    if (
      ground <= SEA_GROUND &&
      Island.wet(attr) &&
      wadeable(pointDepth(attr))
    ) {
      return WADE_GROUND[0];
    }
    return ground;
  }

  /**
   * Out on the sea (its floor at 0 or under, as the chunks leave it to the sea's
   * waves' grid, drawn at the sea's level): not a river, a lake, nor a deck over it
   */
  isSea(x: number, y: number): boolean {
    if (!this.inside(x, y)) {
      return false;
    }
    const attr = this.attrAt(x, y);
    return (
      wetWord(attr) &&
      (attr & ATTR_BIOME) === 0 &&
      (attr & ATTR_LAVA) === 0 &&
      this.heightAt(x, y) <= 0
    );
  }

  isWater(x: number, y: number): boolean {
    if (!this.inside(x, y)) {
      return false;
    }
    const attr = this.attrAt(x, y);
    // (the water as drawn: up to the waterline, not the ice nor the shallows; the lava
    // by its nearest point)
    if ((attr & ATTR_LAVA) !== 0 && (attr & ATTR_BRIDGE) === 0) {
      return true;
    }
    const facet = this.facetAt(x, y);
    return facet.wet && !facet.ice && !wadeable(facet.depth);
  }

  /** A tree trunk, a rock... there */
  solidAt(x: number, y: number): boolean {
    return this.inBuckets("solids", this.solidReach, x, y);
  }

  /**
   * A prop's model's height (model units) over a footprint of it (model units: x,
   * y, half width, half depth; 0: a circle) by its type and hue, the hub's props'
   * own (HubProps.modelHeight); none: the solids as high as the sky
   */
  solidHeight:
    | ((
        type: number,
        hue: number,
        box: readonly [number, number, number, number]
      ) => number | undefined)
    | null = null;

  /**
   * The highest top (map px) of the props' solids at (x, y): the ground at the solid
   * plus its model's height; -Infinity: none there, Infinity: a height unknown
   */
  solidTop(x: number, y: number): number {
    const reach = this.solidReach;
    const size = this.info.region * this.info.cell;
    const key = this.bucket(x, y);
    const rx0 = Math.max(0, Math.floor((x - reach) / size));
    const rx1 = Math.min(
      this.info.regionCols - 1,
      Math.floor((x + reach) / size)
    );
    const ry0 = Math.max(0, Math.floor((y - reach) / size));
    const ry1 = Math.min(
      this.info.regionRows - 1,
      Math.floor((y + reach) / size)
    );
    let top = -Infinity;
    for (let ry = ry0; ry <= ry1; ry++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const region = this.regions.get(this.key(rx, ry));
        const list = region?.solids.get(key);
        if (!list) {
          continue;
        }
        const props = region.solidProps.get(key) ?? [];
        for (let k = 0; k < list.length; k += SOLID_STRIDE) {
          if (!Island.insideSolid(list, x, y, k)) {
            continue;
          }
          const n = (k / SOLID_STRIDE) * SOLID_PROP_STRIDE;
          const height = this.solidHeight?.(props[n], props[n + 1], [
            props[n + 3],
            props[n + 4],
            props[n + 5],
            props[n + 6],
          ]);
          if (height === undefined || props.length <= n) {
            return Infinity;
          }
          top = Math.max(
            top,
            this.heightAt(list[k], list[k + 1]) + height * props[n + 2]
          );
        }
      }
    }
    return top;
  }

  /**
   * A kart at height `h` over (x, y) clears what stands there: only props' solids,
   * all lower than it, on ground it could drive (h Infinity: whatever their height)
   */
  /** The ground's speed factor at (x, y) under the props' solids */
  groundUnderProps(x: number, y: number): number {
    return this.ground(x, y, false);
  }

  passOver(x: number, y: number, h: number): boolean {
    return (
      this.ground(x, y, false) > SOLID_WALL &&
      (h === Infinity || h > this.solidTop(x, y))
    );
  }

  /**
   * A flat prop's floor there (a track's section, a quay, a courtyard: FLOOR_PROPS),
   * or a deck lying low over the ground (its abutments: no grass through its planks)
   */
  floorAt(x: number, y: number): boolean {
    return (
      (this.floorReach > 0 &&
        this.inBuckets("floors", this.floorReach, x, y)) ||
      this.underLowDeck(x, y)
    );
  }

  /** The decks alone, asked by place (none on this island: null) */
  private deckSet: PlatformSet | null | undefined;

  /** Under a deck less than DECK_GRASS px over the ground at (x, y) */
  private underLowDeck(x: number, y: number): boolean {
    if (this.deckSet === undefined) {
      const decks = this.info.decks ?? [];
      this.deckSet = decks.length > 0 ? new PlatformSet([], decks) : null;
    }
    if (this.deckSet === null) {
      return false;
    }
    const ground = this.heightAt(x, y);
    return (
      this.deckSet.over(x, y, ground - PLATFORM_STEP - 1) - ground < DECK_GRASS
    );
  }

  /** Is (x, y) inside one of the regions' solids or floors, `reach` the biggest's */
  private inBuckets(
    kind: "solids" | "floors",
    reach: number,
    x: number,
    y: number
  ): boolean {
    const size = this.info.region * this.info.cell;
    const key = this.bucket(x, y);
    // (the regions within the biggest solid's reach: a building may stand across a side)
    const rx0 = Math.max(0, Math.floor((x - reach) / size));
    const rx1 = Math.min(
      this.info.regionCols - 1,
      Math.floor((x + reach) / size)
    );
    const ry0 = Math.max(0, Math.floor((y - reach) / size));
    const ry1 = Math.min(
      this.info.regionRows - 1,
      Math.floor((y + reach) / size)
    );
    for (let ry = ry0; ry <= ry1; ry++) {
      for (let rx = rx0; rx <= rx1; rx++) {
        const list = this.regions.get(this.key(rx, ry))?.[kind].get(key);
        if (list && Island.insideSolid(list, x, y)) {
          return true;
        }
      }
    }
    return false;
  }

  /** Water the kart falls in (not the water under a bridge's deck) */
  static wet(attr: number): boolean {
    return (attr & ATTR_WATER) !== 0 && !isDeck(attr);
  }

  /** Is (x, y) (map px) inside one of the solids of a bucket */
  static insideSolid(list: number[], x: number, y: number, only = -1): boolean {
    for (
      let k = Math.max(0, only);
      k < (only < 0 ? list.length : only + 1);
      k += SOLID_STRIDE
    ) {
      const ox = x - list[k];
      const oy = y - list[k + 1];
      const hy = list[k + 3];
      if (hy === 0) {
        const r = list[k + 2];
        if (ox * ox + oy * oy < r * r) {
          return true;
        }
        continue;
      }
      // (the footprint turned with the prop: the model's axes, the map's y down)
      const cos = list[k + 4];
      const sin = list[k + 5];
      const wy = -oy;
      const lx = cos * ox + sin * wy;
      const ly = -sin * ox + cos * wy;
      if (Math.abs(lx) < list[k + 2] && Math.abs(ly) < hy) {
        return true;
      }
    }
    return false;
  }

  /** The nearest site within `radius` map px */
  siteNear(
    x: number,
    y: number,
    radius: number,
    h?: number
  ): IslandSite | null {
    let best: IslandSite | null = null;
    let bestDist = radius;
    for (const site of this.info.sites) {
      // (a site in the air, le Vaisseau alien's start: from its height only; the
      // others whatever the kart's)
      if (
        h !== undefined &&
        Math.abs(site.h - h) > SITE_LEVELS &&
        Math.max(site.h, h) > SITE_AIR
      ) {
        continue;
      }
      const d = Math.hypot(site.x - x, site.y - y);
      if (d < bestDist) {
        best = site;
        bestDist = d;
      }
    }
    return best;
  }
}
