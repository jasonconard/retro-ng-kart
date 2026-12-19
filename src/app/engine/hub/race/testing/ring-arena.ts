import { TerrainProvider } from "../../../terrain/terrain-provider";
import { HubArenaEntry } from "../hub-arena-data";

/**
 * A round arena on flat ground, as arenas.json gives one (the island's arenas' tests):
 * its floor of radius 280 round (500, 500), 8 starts on a circle facing its middle,
 * item boxes in a ring, a pillar (a wall) in its middle, its dome at the radius 318,
 * its bases west and east
 */
export const RING_CENTRE = 500;
export const RING_FLOOR = 280;
export const RING_DOME = 318;
export const RING_PILLAR = 30;

export function ringArenaEntry(): HubArenaEntry {
  const at = (angle: number, radius: number): [number, number] => [
    RING_CENTRE + Math.cos(angle) * radius,
    RING_CENTRE + Math.sin(angle) * radius,
  ];
  const ring = Array.from({ length: 230 }, (_, i) =>
    at((i / 230) * 2 * Math.PI, RING_FLOOR * 0.65)
  );
  const cols = Math.floor((2 * RING_DOME) / 5) + 1;
  let ground = "";
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < cols; r++) {
      const d = Math.hypot(
        RING_CENTRE - RING_DOME + c * 5 + 2.5 - RING_CENTRE,
        RING_CENTRE - RING_DOME + r * 5 + 2.5 - RING_CENTRE
      );
      ground += d < RING_DOME && d > RING_PILLAR ? "9" : "0";
    }
  }
  return {
    id: "ring-arena",
    name: "Arène ronde",
    arena: { x: RING_CENTRE, y: RING_CENTRE, radius: RING_FLOOR },
    spawns: Array.from({ length: 8 }, (_, i) => {
      const angle = (i / 8) * 2 * Math.PI;
      const [x, y] = at(angle, 240);
      // (heading (sin, cos) to the middle)
      const direction =
        ((Math.atan2(RING_CENTRE - x, RING_CENTRE - y) * 180) / Math.PI + 360) %
        360;
      return [x, y, direction];
    }),
    itemSpots: Array.from({ length: 12 }, (_, i) =>
      at((i / 12) * 2 * Math.PI + 0.2, i % 2 ? 120 : 200)
    ),
    bases: [at(Math.PI, 220), at(0, 220)],
    line: ring.flat(),
    clearance: 40,
    dome: Array.from({ length: 32 }, (_, i) =>
      at((i / 32) * 2 * Math.PI, RING_DOME)
    ).flat(),
    box: [
      RING_CENTRE - RING_DOME,
      RING_CENTRE - RING_DOME,
      RING_CENTRE + RING_DOME,
      RING_CENTRE + RING_DOME,
    ],
    nav: {
      x0: RING_CENTRE - RING_DOME,
      y0: RING_CENTRE - RING_DOME,
      cols,
      rows: cols,
      cell: 5,
      ground,
    },
    music: "assets/m4a/arena.m4a",
    musicVolume: 0.4,
  };
}

/** The ring arena's ground: flat, its pillar a wall, its floor's edge a wall */
export const RING_GROUND: TerrainProvider = {
  ground: (x, y) => {
    const d = Math.hypot(x - RING_CENTRE, y - RING_CENTRE);
    return d > RING_PILLAR && d < RING_DOME + 20 ? 1 : 0;
  },
  isWater: () => false,
  heightAt: () => 0,
};
