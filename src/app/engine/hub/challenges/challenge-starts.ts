/**
 * Où l'on lance un défi : son départ, écarté de l'entrée d'une course, d'une arène ou du
 * village quand il est dedans (la touche Entrée y est la sienne). Pur : le jeu, les outils
 * qui placent les habitants et leurs essais lisent les mêmes places.
 */

/** Le nom d'un lieu s'affiche, une entrée se propose, à moins de ça (px de la carte) */
export const SITE_RANGE = 420;
/** Un départ si près d'une entrée en est écarté, d'autant (px) */
export const SITE_CLEAR = SITE_RANGE + 60;
const SITE_SHIFT = SITE_RANGE + 160;

export interface StartSpot {
  x: number;
  y: number;
}

interface Startable {
  id: string;
  start: StartSpot | null;
  theme?: unknown;
}

/**
 * Les départs écartés d'une entrée, par défi (un défi thématique reste sur la ligne de
 * son parcours, à côté de son donneur : il passe devant l'entrée, hub-page.component.ts)
 */
export function movedStarts(
  challenges: readonly Startable[],
  sites: readonly (StartSpot & { kind: string })[]
): Map<string, StartSpot> {
  const moved = new Map<string, StartSpot>();
  for (const { id, start, theme } of challenges) {
    if (!start || theme) {
      continue;
    }
    const site = sites.find(
      (s) =>
        s.kind !== "place" &&
        Math.hypot(s.x - start.x, s.y - start.y) < SITE_CLEAR
    );
    if (site) {
      const dx = start.x - site.x;
      const dy = start.y - site.y;
      const length = Math.hypot(dx, dy) || 1;
      moved.set(id, {
        x: site.x + ((dx || length) / length) * SITE_SHIFT,
        y: site.y + (dy / length) * SITE_SHIFT,
      });
    }
  }
  return moved;
}

/** Là où l'on lance chaque défi de l'île */
export function launchSpots(
  challenges: readonly Startable[],
  sites: readonly (StartSpot & { kind: string })[]
): StartSpot[] {
  const moved = movedStarts(challenges, sites);
  return challenges.flatMap(({ id, start }) =>
    start ? [moved.get(id) ?? start] : []
  );
}
