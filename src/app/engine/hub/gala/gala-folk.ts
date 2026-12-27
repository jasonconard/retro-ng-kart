import type { BufferGeometry } from "three";
import {
  chance,
  type Frame,
  Kit,
  model,
  pickOf,
  TAU,
} from "../riviera/riviera-shapes";
import { bakeEast, EAST_ORIGIN, eastFrame } from "./gala-east";
import { TABLE, TABLES } from "./gala-east-layout";
import { type Guest, LEANING, PYRAMID, STAGE, TALL } from "./gala-layout";
import { bakeRoom } from "./gala-light";
import { domain, HUE, ORIGIN } from "./gala-room";

/**
 * Le monde du bal : les invités et les serveurs, les musiciens, les couples qui valsent.
 * Modelées à dix px, dessinées à la taille des adultes de l'île (hub-scale.spec.ts).
 */

const SKINS = ["#f2c7a2", "#dba477", "#a86f48", "#f6d6b8", "#7d5236"];
const HAIRS = [
  "#3f2a20",
  "#241f2a",
  "#c9953f",
  "#8a5030",
  "#ece6da",
  "#b5502c",
];
export const GOWNS = [
  "#c8324a",
  "#3b6fc4",
  "#e8b63e",
  "#7d49a8",
  "#3f9f86",
  "#e07aa6",
  "#f1e6d2",
] as const;
const SUITS = ["#26232c", "#2c3350", "#3a2630"];

export type Arms = "down" | "glass" | "lean" | "dance" | "tray";

/** Ses bras, de l'épaule à la main ; le devant est vers +u */
function arms(kit: Kit, g: Frame, pose: Arms, sleeve: string, skin: string) {
  const hands: Record<Arms, readonly (readonly [number, number, number])[]> = {
    down: [
      [0.5, -1.7, 4.2],
      [0.5, 1.7, 4.2],
    ],
    glass: [
      [0.4, -1.7, 4.2],
      [1.9, 1.1, 6],
    ],
    lean: [
      [2.1, -1.2, 5.9],
      [2.1, 1.2, 5.9],
    ],
    dance: [
      [1.6, -2.4, 7],
      [1.9, 0.9, 6],
    ],
    tray: [
      [0.4, -1.6, 4.3],
      [1.2, 1.8, 7.6],
    ],
  };
  hands[pose].forEach((hand, k) => {
    const side = k ? 1 : -1;
    const elbow = [hand[0] * 0.4, side * 1.7, (7 + hand[2]) / 2 - 0.5] as const;
    kit.bar(g(0, side * 1.2, 7.2), g(...elbow), 0.38, sleeve, 4);
    kit.bar(g(...elbow), g(...hand), 0.32, sleeve, 4);
    kit.b.blob(g(...hand), 0.4, 0.4, skin, 0.02);
  });
}

/** Une dame : sa robe ample, son chignon */
function lady(kit: Kit, g: Frame, seed: number, gown: string, pose: Arms) {
  const skin = pickOf(SKINS, chance(seed, 2) * 99);
  const hair = pickOf(HAIRS, chance(seed, 3) * 99);
  const { b } = kit;
  b.prism(g(0, 0, 0), g(0, 0, 0.7), 2.7, 2.6, 10, HUE.linen);
  b.prism(g(0, 0, 0.7), g(0, 0, 3), 2.6, 1.8, 10, gown);
  b.prism(g(0, 0, 3), g(0, 0, 5.2), 1.8, 0.78, 10, gown);
  b.prism(g(0, 0, 5.1), g(0, 0, 5.6), 0.86, 0.86, 8, HUE.gold);
  b.prism(g(0, 0, 5.5), g(0, 0, 7.2), 0.8, 1.05, 8, gown);
  b.prism(g(0, 0, 7.2), g(0, 0, 8), 0.7, 0.35, 6, skin);
  arms(kit, g, pose, skin, skin);
  b.blob(g(0.1, 0, 8.9), 0.85, 1, skin, 0.02);
  b.blob(g(-0.3, 0, 9.3), 0.95, 0.85, hair, 0.05);
  b.blob(g(-0.8, 0, 10.1), 0.55, 0.55, hair, 0.05);
}

/** Un monsieur : son habit à queue-de-pie, son plastron */
function gent(kit: Kit, g: Frame, seed: number, suit: string, pose: Arms) {
  const skin = pickOf(SKINS, chance(seed, 5) * 99);
  const hair = pickOf(HAIRS, chance(seed, 6) * 99);
  const { b } = kit;
  for (const side of [-0.55, 0.55]) {
    b.prism(g(0, side, 0), g(0, side, 4.2), 0.42, 0.55, 5, "#1f1b22");
  }
  b.prism(g(0, 0, 4), g(0, 0, 7.5), 0.95, 1.2, 8, suit);
  kit.quad(
    g(-0.9, -0.8, 4.6),
    g(-0.9, 0.8, 4.6),
    g(-1.4, 0.4, 2),
    g(-1.4, -0.4, 2),
    suit
  );
  kit.quad(
    g(1.02, -0.3, 4.8),
    g(1.02, 0.3, 4.8),
    g(1.2, 0.55, 7.2),
    g(1.2, -0.55, 7.2),
    HUE.linen
  );
  kit.tri(g(1.3, -0.5, 7.4), g(1.3, 0.5, 7.4), g(1.3, 0, 7), HUE.red);
  arms(kit, g, pose, suit, skin);
  b.prism(g(0, 0, 7.5), g(0, 0, 8.1), 0.42, 0.4, 5, skin);
  b.blob(g(0.1, 0, 9), 0.85, 1, skin, 0.02);
  b.blob(g(-0.2, 0, 9.5), 0.9, 0.7, hair, 0.05);
}

/** De dix px à la taille d'un adulte de l'île */
const GROWN = 0.77;
/** Un atelier où tout rapetisse : les épaisseurs ici, les places par le cadre */
function small(kit: Kit): Kit {
  const { b } = kit;
  const shrunk: Pick<typeof b, "tri" | "prism" | "blob"> = {
    tri: (...all) => b.tri(...all),
    prism: (p, q, r0, r1, ...rest) =>
      b.prism(p, q, r0 * GROWN, r1 * GROWN, ...rest),
    blob: (c, r, high, ...rest) => b.blob(c, r * GROWN, high * GROWN, ...rest),
  };
  return new Kit(shrunk as typeof b, kit.ox, kit.oy, kit.far);
}

export function guest(
  whole: Kit,
  f: Frame,
  who: Guest,
  k: number,
  pose: Arms,
  z = 0
) {
  const kit = small(whole);
  const [c, s] = [Math.cos(who.way) * GROWN, Math.sin(who.way) * GROWN];
  const g: Frame = (a, o, h) =>
    f(who.u + a * c - o * s, who.v + a * s + o * c, z + h * GROWN);
  if (who.lady) {
    lady(kit, g, k, pickOf(GOWNS, k), pose);
  } else {
    gent(kit, g, k, pickOf(SUITS, k), pose);
  }
  if (pose === "glass") {
    kit.b.prism(g(1.9, 1.1, 6.3), g(1.9, 1.1, 7.3), 0.16, 0.45, 5, "#ffe08a");
  }
  if (pose === "tray") {
    kit.b.prism(g(1.2, 1.8, 7.9), g(1.2, 1.8, 8.1), 1.7, 1.7, 9, "#dfe5ea");
    for (let n = 0; n < 4; n++) {
      const a = (n / 4) * TAU;
      const [x, y] = [1.2 + Math.cos(a), 1.8 + Math.sin(a)];
      kit.b.prism(g(x, y, 8.1), g(x, y, 9.3), 0.12, 0.36, 5, "#ffe08a");
    }
  }
}

/** Les serveurs du bal, à leur poste */
export const WAITERS: readonly Guest[] = [
  { u: PYRAMID[0] + 14, v: PYRAMID[1] - 6, way: 0.6, lady: false },
  { u: 230, v: 1290, way: -Math.PI / 2, lady: false },
  { u: 410, v: 1254, way: -Math.PI / 2, lady: false },
  { u: 330, v: 1036, way: 2.4, lady: false },
];

const half = <T>(list: readonly T[], part: 0 | 1) =>
  list.map((one, k) => [one, k] as const).filter(([, k]) => k % 2 === part);

/** La moitié `part` du balcon, accoudée : chacune se balance à son tour */
export function balconyModel(part: 0 | 1): BufferGeometry {
  return bakeRoom(
    model(ORIGIN, false, (kit) => {
      for (const [who, k] of half(LEANING, part)) {
        guest(kit, domain(kit), who, k + 70, "lean", TALL.gallery);
      }
    })
  );
}

/** La moitié `part` des convives du banquet, assis à leurs tables */
export function dinersModel(part: 0 | 1): BufferGeometry {
  const seats = TABLES.flatMap(([u, v]) =>
    Array.from({ length: TABLE.seats * 2 }, (_, k): Guest => {
      const way = k % 2 ? 1 : -1;
      const n = Math.floor(k / 2);
      return {
        u: u - TABLE.half + 5 + (n * (2 * TABLE.half - 10)) / (TABLE.seats - 1),
        v: v + way * TABLE.chair,
        way: (-way * Math.PI) / 2,
        lady: (n + (k % 2)) % 2 === 0,
      };
    })
  );
  return bakeEast(
    model(EAST_ORIGIN, false, (kit) => {
      const f = eastFrame(kit);
      for (const [who, k] of seats.map((one, n) => [one, n] as const)) {
        if (k % 4 < 2 !== (part === 0) || chance(k, 8) < 0.12) {
          continue;
        }
        guest(
          kit,
          (a, o, z) => f(a, o, Math.max(0, z - 0.9)),
          who,
          k + 400,
          k % 5 === 0 ? "glass" : "lean"
        );
      }
    })
  );
}

/** Les silhouettes répétées : dames, messieurs, un serveur (`lit` : peintes pour une salle) */
export const FIGURES = 7;
export const WAITER = FIGURES - 1;
export function figureModel(kind: number, lit: boolean): BufferGeometry {
  const geometry = model([0, 0], false, (kit) => {
    const who: Guest = { u: 0, v: 0, way: 0, lady: kind < 4 };
    guest(
      kit,
      kit.frame(0, 0),
      who,
      kind * 3 + 1,
      kind === WAITER ? "tray" : kind % 3 ? "glass" : "down"
    );
  });
  return lit ? bakeRoom(geometry, false) : geometry;
}
/** Le serveur qui traverse la piste pendant la course (traps.ts `figure`) : tourné vers +y */
export const waiterFigure = (): BufferGeometry =>
  figureModel(WAITER, true).rotateZ(Math.PI / 2);
/** La silhouette d'un invité, toujours la même */
export const figureOf = ({ lady: her }: Guest, k: number) =>
  her ? k % 4 : 4 + (k % 2);

/** Une chaise dorée, tournée comme son musicien */
function chair(kit: Kit, g: Frame) {
  kit.slab(g, [-1.3, 1.1], [-1.2, 1.2], [2.2, 2.8], HUE.red);
  kit.slab(g, [-1.5, -1.2], [-1.2, 1.2], [2.8, 6.4], HUE.gold);
  for (const [a, o] of [
    [-1.2, -1],
    [-1.2, 1],
    [0.9, -1],
    [0.9, 1],
  ]) {
    kit.bar(g(a, o, 0), g(a, o, 2.2), 0.18, HUE.goldDark, 3);
  }
}

type Player = "violin" | "cello" | "flute" | "horn";
const BAND: readonly (readonly [number, number, Player])[] = [
  [-26, 2, "violin"],
  [-20, -8, "violin"],
  [-17, 9, "cello"],
  [-9, -16, "flute"],
  [-6, -4, "horn"],
  [2, -22, "horn"],
  [-6, 17, "cello"],
];

/** Un instrument et ses mains, devant le musicien assis */
function instrument(kit: Kit, g: Frame, kind: Player) {
  const wood = "#a5532a";
  switch (kind) {
    case "violin": {
      kit.b.blob(g(1.4, 0.9, 6.7), 0.9, 0.35, wood, 0.02);
      kit.bar(g(1.8, 1.4, 6.7), g(2.8, 2.6, 6.8), 0.18, HUE.black, 3);
      kit.bar(g(0.4, 2.4, 6.4), g(2.6, -0.8, 7.6), 0.1, HUE.linen, 3);

      break;
    }
    case "cello": {
      kit.b.prism(g(2, 0, 1), g(1.6, 0, 3), 1.3, 0.8, 8, wood);
      kit.b.prism(g(1.6, 0, 3), g(1.3, 0, 4.8), 0.8, 1, 8, wood);
      kit.bar(g(1.3, 0, 4.8), g(0.7, 0.5, 8.6), 0.22, HUE.black, 3);
      kit.bar(g(2.6, -2.4, 3.4), g(2.4, 2, 3.2), 0.1, HUE.linen, 3);

      break;
    }
    case "flute": {
      kit.bar(g(1.2, -0.4, 7.6), g(1.4, 3.2, 7.2), 0.18, "#dfe5ea", 4);

      break;
    }
    default: {
      kit.b.prism(g(1.2, 0, 7), g(3.2, 0, 6.4), 0.25, 0.3, 5, HUE.gold);
      kit.b.prism(g(3.2, 0, 6.4), g(4.4, 0, 6.2), 0.35, 1.2, 8, HUE.gold);
    }
  }
}

/** La moitié `half` de l'orchestre ; le chef est de la première */
export function bandModel(half: 0 | 1): BufferGeometry {
  return bakeRoom(
    model(ORIGIN, false, (whole) => {
      const kit = small(whole);
      const f = domain(kit);
      const placed = (du: number, dv: number, way: number, lift = 0): Frame => {
        const [c, s] = [Math.cos(way) * GROWN, Math.sin(way) * GROWN];
        return (a, o, z) =>
          f(
            STAGE.u + du + a * c - o * s,
            STAGE.v + dv + a * s + o * c,
            STAGE.high + (lift + z) * GROWN
          );
      };
      BAND.forEach(([du, dv, kind], k) => {
        if (k % 2 !== half) {
          return;
        }
        // (tournés vers le chef, au bord de l'estrade)
        const g = placed(du, dv, Math.atan2(30 - dv, -10 - du));
        chair(kit, g);
        // (assis : le corps descendu d'une cuisse, les genoux devant)
        const seated: Frame = (a, o, z) => g(a - 0.2, o, Math.max(0, z - 1.4));
        if (k % 2) {
          lady(kit, seated, k + 200, pickOf(GOWNS, k * 3), "lean");
        } else {
          gent(kit, seated, k + 200, SUITS[0], "lean");
        }
        instrument(kit, seated, kind);
        // (le pupitre)
        kit.bar(g(5, 0, 0), g(5, 0, 4.6), 0.18, HUE.black, 3);
        kit.quad(
          g(4.6, -1.5, 4.4),
          g(4.6, 1.5, 4.4),
          g(5.6, 1.5, 6.6),
          g(5.6, -1.5, 6.6),
          HUE.linen
        );
      });
      if (half === 0) {
        const chief = placed(-10, 29, -Math.PI / 2);
        kit.slab(chief, [-2.4, 2.4], [-2.4, 2.4], [0, 1.4], HUE.red);
        const up: Frame = (a, o, z) => chief(a, o, z + 1.4);
        gent(kit, up, 230, SUITS[0], "dance");
        kit.bar(up(1.6, -2.4, 7), up(3, -3, 9), 0.1, HUE.linen, 3);
      } else {
        // (au piano ; le même cadre que le meuble, gala-hall.ts)
        const c = kit.frame(ORIGIN[0], ORIGIN[1]);
        const [du, dv] = [
          STAGE.u + 14 - 240 - 14.6 * Math.cos(0.35),
          STAGE.v - 10 - 1110 - 14.6 * Math.sin(0.35),
        ];
        const [co, si] = [Math.cos(0.35) * GROWN, Math.sin(0.35) * GROWN];
        gent(
          kit,
          (a, o, z) =>
            c(
              du + a * co - o * si,
              dv + a * si + o * co,
              STAGE.high + Math.max(0, z - 0.9) * GROWN
            ),
          231,
          SUITS[0],
          "lean"
        );
      }
    })
  );
}

/** Un couple enlacé, autour de l'origine */
export function coupleModel(k: number): BufferGeometry {
  return bakeRoom(
    model([0, 0], false, (kit) => {
      const f = kit.frame(0, 0);
      gent(
        kit,
        (a, o, z) => f(a - 1.7, o, z),
        k + 300,
        pickOf(SUITS, k),
        "dance"
      );
      lady(
        kit,
        (a, o, z) => f(1.7 - a, -o, z),
        k + 310,
        GOWNS[(k * 2) % GOWNS.length],
        "dance"
      );
    }),
    false
  ).scale(GROWN, GROWN, GROWN);
}
