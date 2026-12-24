import type { SkyIslet, Updraft } from "./glider";

/**
 * Où l'on plane sur la grande île : ses courants d'air et ses petites îles du ciel. De
 * simples données (px de la carte, hauteurs en px au-dessus de la mer) : une ligne de plus
 * ici suffit, tout le reste suit (la physique : glider.ts ; le sol des îles :
 * hub-tunnels.ts ; leur dessin : glider-view.ts).
 *
 * Pour placer : un kart plané perd 1 px de hauteur tous les 6 à 7 px parcourus ; un
 * courant se traverse en tournant dedans (rayon 60 px au moins), sans pilier ni mur sur
 * 60 px autour de son milieu ; on doit toujours pouvoir repartir (sauter de l'île ramène
 * au sol, jamais dans un trou sans sortie ni courant).
 */
export const UPDRAFTS: readonly Updraft[] = [
  // (au fond de la Gorge des Mille Piliers, devant le belvédère)
  { id: "gres-gorge", x: 25_660, y: 20_400, radius: 74, base: 61, top: 335 },
];

export const SKY_ISLETS: readonly SkyIslet[] = [
  // (au-dessus de la confluence des deux gorges)
  { id: "gres-nuage", x: 25_350, y: 20_700, radius: 72, top: 232 },
];
