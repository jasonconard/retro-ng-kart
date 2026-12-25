import type { PlaceSpot } from "./carnet/carnet-detect";
import type { FaunaFocus } from "./hub-fauna-track";
import type { IslandSite } from "./island";
import { type IslandTunnel, tunnelFloor, tunnelPoint } from "./hub-tunnels";

/**
 * A place found (the notebook's toast): where the discovery's rear-view mirror looks
 * (hub-mirror.ts), as for an animal. Its point (carnet-catalog.ts: the place's
 * building, its landmark, its race's arch: the island's own spots) is the aim; how much
 * of it to frame by the place's size (its radius found within: 160, 220, 300 px), a few
 * places tuned by hand (PLACE_VIEWS: a tall one, a deck up a tower). A point at a
 * tunnel's mouth (the ice rink's vault, the mine's gallery) looked at from inside it.
 */

/** The share of a place's radius (found within it) framed round its aim */
const VIEW_SHARE = 0.3;
/** Its aim this share of the radius framed over its ground (a building's middle) */
const LIFT_SHARE = 0.3;
/** Its camera higher over it than over an animal (radians up from the level) */
export const PLACE_RISE = 0.42;
/** A site at its point (its race's arch, its deck): its height read there (px) */
const SITE_REACH = 60;
/** A point this near a tunnel's open mouth (px): seen from inside it */
const MOUTH_REACH = 120;
/** The camera this far into the tunnel (px along it), its aim further on, over its floor */
const TUNNEL_EYE = 36;
const TUNNEL_AIM = 220;
const TUNNEL_EYE_Z = 15;
const TUNNEL_AIM_Z = 10;

/** A place framed by hand: its view's radius, its aim's lift (px), per point its aim */
interface PlaceViewTune {
  radius?: number;
  /** Its camera's height over it (radians), else PLACE_RISE */
  rise?: number;
  lift?: number;
  /** Per point (its index): its aim moved (map px, `z`: its ground's height) */
  points?: Record<number, { x?: number; y?: number; z?: number }>;
  /** The camera's side of it, first (else the kart's): a way in seen from outside */
  side?: keyof typeof SIDES;
}

/** The sides of a place (as on the map: north up), their angle in the world (x, -y) */
const SIDES = {
  n: Math.PI / 2,
  s: -Math.PI / 2,
  e: 0,
  w: Math.PI,
} as const;

/**
 * The places framed by hand (else by their size): the tall ones (their whole height
 * in the image), the wide ones, an aim elsewhere than the point (the deck of Toit
 * Néon's tower seen from the street)
 */
export const PLACE_VIEWS: Record<string, PlaceViewTune> = {
  // (the deck at the tower's top, its second point the street under it)
  "toit-neon": { radius: 70, lift: 10, points: { 1: { x: 4777, y: 10_400 } } },
  phares: { radius: 75, lift: 55 },
  // (les îlots, du large)
  "ilot-tortue": { radius: 175, lift: 14, side: "e", rise: 0.3 },
  "ilot-galion": { radius: 140, lift: 25, side: "w", rise: 0.3 },
  "ilot-phare": { radius: 125, lift: 65, side: "s", rise: 0.22 },
  "ilot-atoll": { radius: 190, lift: 14, side: "s", rise: 0.42 },
  // (les lieux à grimper : leur dessus, pas le relief dessous ; climb-sites.ts)
  "ermitage-cimes": {
    radius: 85,
    lift: 22,
    side: "s",
    rise: 0.25,
    points: { 0: { x: 17_864, y: 7170, z: 905 } },
  },
  "jardin-suspendu": {
    radius: 85,
    lift: 16,
    side: "e",
    rise: 0.4,
    points: { 0: { x: 4028, y: 7112, z: 172 } },
  },
  "grotte-bleue": {
    radius: 85,
    lift: 20,
    side: "n",
    rise: 0.25,
    points: { 0: { x: 14_388, y: 4820, z: 358 } },
  },
  "corniche-pilotes": {
    radius: 95,
    lift: 26,
    side: "n",
    rise: 0.15,
    points: { 0: { x: 21_886, y: 14_970, z: 202 } },
  },
  // (les îles du ciel : leur herbe, pas le sol dessous)
  "archipel-ciel": {
    radius: 105,
    lift: 12,
    rise: 0.35,
    points: Object.fromEntries(
      [232, 340, 430, 520, 610, 715].map((z, k) => [k, { z }])
    ),
  },
  "nid-montgolfieres": { radius: 110, lift: 40, points: { 0: { z: 290 } } },
  "phare-perche": { radius: 95, lift: 45, points: { 0: { z: 290 } } },
  // (le torii géant et sa boucle à gué, de la plage)
  "mille-toriis": { radius: 170, lift: 70, side: "s", rise: 0.18 },
  // (la place, la criée et la vigie, vues de la porte du nord)
  brumevase: {
    radius: 170,
    lift: 50,
    side: "n",
    rise: 0.3,
    points: { 0: { x: 8330, y: 18_700, z: 60 } },
  },
  // (la grande roue et l'allée, depuis les tulipes)
  foire: { radius: 230, lift: 95, side: "n", rise: 0.2 },
  // (le clubhouse, le drapeau et la balle, vus du chemin)
  // (la tête et la grande arche, du sud-ouest du campement)
  "grand-dormeur": { radius: 330, lift: 110, side: "s", rise: 0.3 },
  "golf-geants": { radius: 210, lift: 70, side: "s", rise: 0.3 },
  // (la face nord et le temple, depuis le ciel de l'allée)
  ixcalune: {
    radius: 430,
    lift: 140,
    side: "n",
    rise: 0.35,
    points: { 0: { x: 19_950, y: 10_560, z: 210 } },
  },
  // (le poteau et ses flèches, l'auberge et la station devant, depuis la route)
  "relais-vents": { radius: 300, lift: 120, side: "s", rise: 0.2 },
  // (la soute, l'aile debout et le camp, depuis l'ouest)
  "avion-cargo": { radius: 230, lift: 80, side: "w", rise: 0.35 },
  // (le phare et la première arche, depuis le sentier du sud)
  "cote-noire": { radius: 230, lift: 70, side: "s", rise: 0.3 },
  // (la spirale, les anneaux et le Grand Hibou, depuis le sud)
  "village-perche": {
    radius: 330,
    lift: 110,
    side: "s",
    rise: 0.3,
    points: { 0: { x: 13_500, y: 9300, z: 74 } },
  },
  // (le système solaire, l'anneau et la coupole, depuis le sud)
  "grand-planetaire": {
    radius: 300,
    lift: 110,
    side: "s",
    rise: 0.34,
    points: { 0: { x: 20_300, y: 1580, z: 112 } },
  },
  // (le barrage, ses fuites et la gouttière devant, la hutte et l'étang derrière)
  "grand-barrage": {
    radius: 360,
    lift: 130,
    side: "s",
    rise: 0.4,
    points: { 0: { x: 7300, y: 7470, z: 100 } },
  },
  // (le château et ses tours, la pelle et la serviette, la mer derrière)
  "chateau-de-sable": {
    radius: 330,
    lift: 120,
    side: "n",
    rise: 0.4,
    points: { 0: { x: 17_230, y: 18_830, z: 50 } },
  },
  // (le chef de face, la fosse et ses tambours, le kiosque)
  "orchestre-grenouilles": {
    radius: 270,
    lift: 90,
    side: "n",
    rise: 0.4,
    points: { 0: { x: 12_750, y: 14_630, z: 60 } },
  },
  // (le grand virage : le refuge et ses cordes, du fond du canyon)
  "canyon-vents": {
    radius: 150,
    lift: 60,
    side: "n",
    rise: 0.2,
    points: { 0: { x: 21_800, y: 11_990, z: 110 } },
  },
  // (le puits de lumière et l'épave, depuis l'eau du bassin)
  "grotte-engloutie": {
    radius: 100,
    lift: 30,
    side: "e",
    rise: 0.12,
    points: { 0: { x: 9730, y: 845, z: 20 } },
  },
  "observatoire-nuages": { radius: 100, lift: 20, points: { 0: { z: 330 } } },
  // (les passages du kart rapetissé : à leur taille)
  terriers: { radius: 45, lift: 10, rise: 0.35 },
  tuyaux: { radius: 40, lift: 8, rise: 0.35 },
  // (le grand champignon du village miniature, du dehors)
  "chapeau-bas": { radius: 95, lift: 30, rise: 0.3 },
  // (le vieil arbre entier depuis son pied ; ses galeries, sa branche : de près)
  "vieil-arbre": {
    radius: 200,
    lift: 120,
    rise: 0.12,
    side: "s",
    points: Object.fromEntries(
      [0, 1, 2].map((k) => [k, { x: 14_880, y: 10_624, z: 67 }])
    ),
  },
  // (le sanctuaire entier, sa rampe et sa grande porte de face)
  "sanctuaire-sceaux": {
    radius: 330,
    lift: 90,
    rise: 0.28,
    side: "s",
    points: Object.fromEntries(
      [0, 1, 2].map((k) => [k, { x: 20_816, y: 8944, z: 81 }])
    ),
  },
  colosses: { radius: 95, lift: 60 },
  // (its race's pad, south: the ship itself aimed at)
  "vaisseau-alien": {
    radius: 110,
    lift: 30,
    points: { 1: { x: 19_210, y: 14_540 } },
  },
  telepherique: { radius: 60, lift: 18 },
  "squelette-dragon": { radius: 80, lift: 18 },
  "oeuf-dinosaure": { radius: 40 },
  "source-laiton": { radius: 32, lift: 8 },
  // (its bench seen with the planks and the falls behind it)
  "belvedere-lacets": { radius: 55, lift: 10, side: "n" },
  // (its houses round its well: seen low, not from the sky)
  village: { radius: 120, lift: 6, rise: 0.3 },
  // (the hamlet at the ledge's foot: its five houses round its well, seen low)
  "bout-du-tunnel": { radius: 105, lift: 6, rise: 0.32 },
  // (its way in, from the south: the gorge opening behind it)
  "gorge-rouage": { radius: 105, lift: 20, side: "s" },
  // (the crater's grandstands seen from the track, the crowd and the lava behind)
  "fonderie-volcan": { radius: 110, lift: 25, side: "n" },
};

/** The open mouths of the tunnels near (x, y): the nearest one, its tunnel */
function mouthNear(
  tunnels: readonly IslandTunnel[],
  x: number,
  y: number
): { tunnel: IslandTunnel; end: 0 | 1 } | null {
  let best: { tunnel: IslandTunnel; end: 0 | 1 } | null = null;
  let nearest = MOUTH_REACH;
  for (const tunnel of tunnels) {
    for (const end of [0, 1] as const) {
      // (a shut end: the rock, a gallery's room; only a mouth)
      if (tunnel.shut?.[end]) {
        continue;
      }
      const [px, py] = end === 0 ? tunnel.a : tunnel.b;
      const d = Math.hypot(px - x, py - y);
      if (d < nearest) {
        nearest = d;
        best = { tunnel, end };
      }
    }
  }
  return best;
}

/**
 * The mirror's aim at a place found (world: x, -y, z up): its point's (or its tuned
 * one), its ground (a site there: its height, a deck's, an arena's; else the island's),
 * the radius framed; a tunnel's mouth: the camera inside it (`eye`), looking in
 */
export function placeFocus(
  spot: PlaceSpot,
  sites: readonly IslandSite[],
  tunnels: readonly IslandTunnel[],
  groundAt: (x: number, y: number) => number
): FaunaFocus {
  const tune = PLACE_VIEWS[spot.id] ?? {};
  const moved = tune.points?.[spot.point];
  const x = moved?.x ?? spot.x;
  const y = moved?.y ?? spot.y;

  const mouth = moved ? null : mouthNear(tunnels, x, y);
  if (mouth) {
    const { tunnel, end } = mouth;
    const length = tunnelPoint(tunnel, tunnel.b[0], tunnel.b[1]).t;
    const dx = (tunnel.b[0] - tunnel.a[0]) / length;
    const dy = (tunnel.b[1] - tunnel.a[1]) / length;
    // (along the axis from its mouth, inwards)
    const at = (t: number) => {
      const along = end === 0 ? t : length - t;
      const floor = tunnelFloor(tunnel, Math.min(length, along), length);
      return {
        x: tunnel.a[0] + dx * along,
        y: tunnel.a[1] + dy * along,
        floor,
      };
    };
    const eye = at(Math.min(TUNNEL_EYE, length / 4));
    const aim = at(Math.min(TUNNEL_AIM, length / 2));
    return {
      x: aim.x,
      y: -aim.y,
      z: aim.floor + TUNNEL_AIM_Z,
      radius: tunnel.width,
      eye: { x: eye.x, y: -eye.y, z: eye.floor + TUNNEL_EYE_Z },
    };
  }

  const radius = tune.radius ?? spot.radius * VIEW_SHARE;
  const site = sites.find(
    (s) => Math.hypot(s.x - x, s.y - y) <= SITE_REACH && s.h > 0
  );
  const ground = moved?.z ?? Math.max(groundAt(x, y), site?.h ?? -Infinity, 0);
  return {
    x,
    y: -y,
    z: ground + (tune.lift ?? radius * LIFT_SHARE),
    radius,
    rise: tune.rise ?? PLACE_RISE,
    sight: true,
    side: tune.side === undefined ? undefined : SIDES[tune.side],
  };
}
