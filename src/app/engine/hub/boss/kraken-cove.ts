import type { Point } from "../../models/point";
import type { IslandDeck } from "../hub-platforms";
import { BossArena, decodeBossArenas } from "./boss-catalog";
import { withGhostShip } from "./ghost-ship";
import { withMushroomGlade } from "./mushroom-glade";
import { withNeonStage } from "./neon-stage";
import { withCarpeFalls } from "./carpe-falls";
import { withTitanCrater } from "./titan-crater";
import { withStands } from "../prelude/fair-stands";

/**
 * L'anse du Kraken, au large de la côte de basalte : son arène en pleine mer, et le
 * ponton au pied des Marches du Géant, au bout duquel le combat s'appelle (les bouées
 * sont prêtées : pas besoin du kart amphibie pour y aller). tools/hub/kraken_cove.py
 * pose la même arène dans island.json et ses orgues de basalte autour. Pur.
 */

export const KRAKEN_ID = "kraken";

/** Le ponton : du sable des Marches jusqu'au large (px de carte, hauteur) */
const PIER_FROM = { x: 27_662, y: 11_400, h: 3.4 };
const PIER_TO = { x: 27_902, y: 11_400, h: 6 };
const PIER_HALF = 17;
const PIER_POINTS = 16;

/** Son anneau d'appel, juste avant le bout du ponton */
export const KRAKEN_DOOR = {
  x: PIER_TO.x - 24,
  y: PIER_TO.y,
  h: PIER_TO.h,
  r: 15,
} as const;

/** L'arène, quand island.json ne l'a pas encore (la carte pas régénérée) */
export const KRAKEN_ARENA: BossArena = {
  id: KRAKEN_ID,
  name: "Le Kraken",
  zone: "basalte",
  x: 28_240,
  y: 11_930,
  radius: 300,
  // (le kart arrive de l'ouest, le large devant lui)
  direction: 90,
};

/** Les arènes de l'île, celle du Kraken comprise, avec son ponton */
export function withKrakenArena(arenas: readonly BossArena[]): BossArena[] {
  const own = arenas.some((arena) => arena.id === KRAKEN_ID)
    ? arenas
    : [...arenas, KRAKEN_ARENA];
  return own.map((arena) =>
    arena.id === KRAKEN_ID ? { ...arena, door: { ...KRAKEN_DOOR } } : arena
  );
}

/** Les arènes d'une île (island.json `bosses`), celles posées par le jeu comprises (le Kraken, le Roi champignon, le Titan, le Capitaine, DJ Néon, la Carpe) */
export function islandBossArenas(
  info: { id: string; bosses?: unknown } | null | undefined
): BossArena[] {
  const arenas = decodeBossArenas(info?.bosses);
  return info?.id === "island1"
    ? withStands(
        withCarpeFalls(
          withNeonStage(
            withGhostShip(
              withTitanCrater(withMushroomGlade(withKrakenArena(arenas)))
            )
          )
        )
      )
    : arenas;
}

/** Où aller pour l'affronter (la carte, la pastille) : son ponton, sinon son milieu */
export const arenaEntry = (arena: BossArena): Point => {
  const { x, y } = arena.door ?? arena;
  return { x, y };
};

const ease = (t: number) => t * t * (3 - 2 * t);

/** Le ponton, un tablier de planches comme ceux de l'île (hub-decks.ts) */
export function krakenPier(): IslandDeck {
  const line = Array.from({ length: PIER_POINTS + 1 }, (_, k) => {
    const t = k / PIER_POINTS;
    return [
      PIER_FROM.x + (PIER_TO.x - PIER_FROM.x) * t,
      PIER_FROM.y + (PIER_TO.y - PIER_FROM.y) * t,
      PIER_FROM.h + (PIER_TO.h - PIER_FROM.h) * ease(Math.min(1, t * 2.5)),
    ] as [number, number, number];
  });
  return {
    id: "kraken-ponton",
    style: "trestle",
    half: PIER_HALF,
    rim: 2,
    line,
    // (ouvert au pied et au bout, où l'on s'appelle)
    rails: [[4, PIER_POINTS, 3]],
    piers: [5, 8, 11, 14].map((k) => {
      const [x, y, h] = line[k];
      const out = PIER_HALF + 1;
      return [x, y, h, x, y - out, -9, x, y + out, -9];
    }),
  };
}

/** Un point autour du milieu : cet angle (rad, vers (sin, cos)), cette distance */
export function around(middle: Point, angle: number, away: number): Point {
  return {
    x: middle.x + Math.sin(angle) * away,
    y: middle.y + Math.cos(angle) * away,
  };
}
