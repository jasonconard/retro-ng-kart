import { type SkyIslet, type Updraft, LIFT_SOFT } from "./glider";

/**
 * Où l'on plane sur la grande île : ses courants d'air et ses petites îles du ciel. De
 * simples données (px de la carte, hauteurs en px au-dessus de la mer) : une ligne de plus
 * ici suffit, tout le reste suit (la physique : glider.ts ; le sol des îles :
 * hub-tunnels.ts ; leur dessin : aloft/aloft-view.ts, draft-view.ts ; ce qu'on y trouve : aloft/).
 *
 * Pour placer : un kart plané perd 1 px de hauteur tous les 4 px parcourus s'il est
 * parti arrêté, 7 s'il est parti lancé ; un courant se traverse en tournant dedans (rayon
 * 60 px au moins, 95 dans le ciel), sans pilier ni mur plus haut que son pied sur 60 px
 * autour de son milieu ; on doit toujours pouvoir repartir (sauter de l'île ramène au sol,
 * jamais dans un trou sans sortie ni courant). `aloft/aloft-flights.spec.ts` vole de l'un
 * à l'autre comme un joueur moyen, sur la vraie île.
 */

export const SKY_ISLETS: readonly SkyIslet[] = [
  // L'ARCHIPEL DU CIEL, au-dessus des piliers de grès : on y monte en spirale
  // (au-dessus de la confluence des deux gorges)
  { id: "gres-nuage", x: 25_350, y: 20_700, radius: 72, top: 232 },
  { id: "gres-jardin", x: 24_930, y: 20_780, radius: 86, top: 340, deep: 70 },
  { id: "gres-moulin", x: 24_850, y: 20_250, radius: 82, top: 430, deep: 92 },
  { id: "gres-cascade", x: 25_330, y: 20_020, radius: 94, top: 520, deep: 104 },
  { id: "gres-cerisier", x: 25_830, y: 19_980, radius: 78, top: 610, deep: 88 },
  {
    id: "gres-temple",
    x: 26_250,
    y: 20_350,
    radius: 120,
    top: 715,
    deep: 150,
    mound: { flat: 60, foot: 90, rise: 12 },
  },
  // Trois lieux seuls dans le ciel, chacun dans sa région
  // (la campagne, entre les collines et le lac)
  { id: "nid", x: 7180, y: 13_450, radius: 74, top: 290, deep: 34 },
  // (la côte du nord-ouest, au bord des collines sakura)
  { id: "phare-perche", x: 4380, y: 2800, radius: 72, top: 290, deep: 120 },
  // (le canyon rouge, au-dessus de la croisée de ses gorges)
  {
    id: "observatoire",
    x: 22_560,
    y: 13_420,
    radius: 88,
    top: 330,
    deep: 84,
  },
];

const islet = (id: string) => SKY_ISLETS.find((one) => one.id === id)!;

/** Un courant du ciel : son rayon, son milieu au-delà du bord de l'île d'où il part */
const WIDE = 95;
const BEYOND = 34;
/** Un kart parti arrêté perd tant par px parcouru ; ce qui lui reste à l'arrivée (px) */
const LOSS = 0.25;
const SPARE = 34;

/** La hauteur d'un courant pour planer sans peine de son bord jusqu'à une île */
function reach(x: number, y: number, to: SkyIslet): number {
  const gap = Math.hypot(to.x - x, to.y - y) - WIDE - to.radius;
  return Math.round(to.top + LIFT_SOFT / 2 + SPARE + LOSS * Math.max(0, gap));
}

/** Le courant d'une île à la suivante : au bord, du bon côté */
function between(from: string, to: string): Updraft {
  const [a, b] = [islet(from), islet(to)];
  const away = Math.hypot(b.x - a.x, b.y - a.y);
  const share = (a.radius + BEYOND) / away;
  const x = Math.round(a.x + (b.x - a.x) * share);
  const y = Math.round(a.y + (b.y - a.y) * share);
  return {
    id: `vers-${to}`,
    x,
    y,
    radius: WIDE,
    base: a.top,
    top: reach(x, y, b),
  };
}

/** Le courant d'un point élevé de l'île vers une île du ciel */
function from(
  id: string,
  x: number,
  y: number,
  base: number,
  to: string,
  needs?: string
): Updraft {
  const top = reach(x, y, islet(to));
  return { id, x, y, radius: WIDE, base, top, ...(needs ? { needs } : {}) };
}

export const UPDRAFTS: readonly Updraft[] = [
  // (au fond de la Gorge des Mille Piliers, devant le belvédère)
  // (de là-haut, un pilier cache tout ce qui est plus bas que 501 px : son panache dépasse)
  {
    id: "gres-gorge",
    x: 25_660,
    y: 20_400,
    radius: 74,
    base: 61,
    top: 335,
    beacon: 720,
  },
  between("gres-nuage", "gres-jardin"),
  between("gres-jardin", "gres-moulin"),
  between("gres-moulin", "gres-cascade"),
  between("gres-cascade", "gres-cerisier"),
  between("gres-cerisier", "gres-temple"),
  // (la Colonne du Dragon : du plateau droit au temple, une fois sa perle trouvée)
  from("gres-colonne", 26_180, 21_150, 238, "gres-temple", "gres-temple"),
  // (le sommet des collines de la campagne)
  from("vers-nid", 6650, 13_150, 116, "nid"),
  // (la crête des collines sakura)
  from("vers-phare-perche", 4900, 3350, 212, "phare-perche"),
  // (la mesa à l'est du canyon)
  from("vers-observatoire", 23_150, 13_700, 217, "observatoire"),
  // (le pied de la falaise du Grand Planétaire : il ramène sur sa terrasse, ou au-dessus)
  {
    id: "cap-planetaire",
    x: 20_890,
    y: 1376,
    radius: 60,
    base: 66,
    top: 268,
  },
];
