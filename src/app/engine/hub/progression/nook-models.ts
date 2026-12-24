import type { BufferGeometry } from "three";
import type { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { jitter, lowPoly, pick, quad } from "./climb-models";
import { Nook, NookLook, nookFloor, sectionAt } from "./nooks";

/**
 * Un passage du kart rapetissé (nooks.ts) dessiné, dans son repère : x vers la droite de
 * qui entre (−u), y vers le fond, z au-dessus de `base`. Une seule géométrie : le bloc à
 * demi enterré, sa façade percée, sa galerie de plus en plus sombre, son cadre et le
 * fanion qui le fait repérer.
 */

const ROOT = 14;
/** Le sol dessiné juste au-dessus de celui de l'île */
const FLOOR_UP = 1.3;
/** Les points d'une arche (façade, voûte) */
const ARCH = 12;

interface Palette {
  side: readonly string[];
  top: readonly string[];
  inner: string;
  floor: string;
  frame: string;
  flag: string;
}

const PALETTES: Readonly<Record<NookLook, Palette>> = {
  terre: {
    side: ["#8a6240", "#7c5738", "#966c48"],
    top: ["#7fae4e", "#74a246", "#8bba59"],
    inner: "#9b6f49",
    floor: "#7a5636",
    frame: "#6b4526",
    flag: "#ff9a2e",
  },
  sable: {
    side: ["#d9a866", "#cd9b59", "#e3b575"],
    top: ["#ecc585", "#e4ba78", "#f2cf93"],
    inner: "#d19d5c",
    floor: "#c08c4e",
    frame: "#8a5a34",
    flag: "#3f7fd0",
  },
  neige: {
    side: ["#7d6a5c", "#725f52", "#887568"],
    top: ["#f3f8fc", "#e4eef6", "#fbfdff"],
    inner: "#8d6d52",
    floor: "#74583f",
    frame: "#5f3f26",
    flag: "#d8412f",
  },
  bois: {
    side: ["#b98a55", "#ab7d4a", "#c59763"],
    top: ["#a5483a", "#984033", "#b25244"],
    inner: "#c49a68",
    floor: "#96693d",
    frame: "#5f3f26",
    flag: "#ffd23f",
  },
  brique: {
    side: ["#a8523f", "#9a4936", "#b65d49"],
    top: ["#8f8d92", "#84828a", "#9b999e"],
    inner: "#b9826a",
    floor: "#7d7a80",
    frame: "#e8e2d4",
    flag: "#ffd23f",
  },
  tuyau: {
    side: ["#9a9ca1", "#8f9197", "#a5a7ac"],
    top: ["#aeb0b5", "#a4a6ab", "#b8babf"],
    inner: "#8b8e95",
    floor: "#6f7278",
    frame: "#f0b93a",
    flag: "#35c4b5",
  },
};

/** Une couleur assombrie */
function shade(color: string, k: number): string {
  const n = Number.parseInt(color.slice(1), 16);
  const part = (at: number) =>
    Math.round(((n >> at) & 255) * k)
      .toString(16)
      .padStart(2, "0");
  return `#${part(16)}${part(8)}${part(0)}`;
}

/** Une arche de `half` sur `height`, son pied à `foot` ; `square` : presque un carré */
function arch(
  half: number,
  height: number,
  square: number
): [number, number][] {
  const round = (c: number) => Math.sign(c) * Math.abs(c) ** square;
  return Array.from({ length: ARCH + 1 }, (_, k) => {
    const a = (k / ARCH) * Math.PI;
    return [half * round(Math.cos(a)), height * Math.abs(round(Math.sin(a)))];
  });
}

function draw(b: LowPolyBuilder, nook: Nook) {
  const colors = PALETTES[nook.look];
  const { half, long, tall, path } = nook;
  const ground = (u: number, v: number) => nookFloor(nook, u, v) - nook.base;
  const outer = arch(half, tall, 0.35);
  const hollow = (v: number): Vec[] => {
    const { u, half: wide, height } = sectionAt(nook, v);
    return arch(wide, height, 0.6).map(([x, z]) => [
      x - u,
      v,
      z + ground(u, v) + FLOOR_UP,
    ]);
  };

  // Le bloc : ses flancs et son dessus d'un bout à l'autre, enfoncé dans le sol
  const cuts = Math.max(2, Math.round(long / 14));
  const skin = (k: number, i: number): Vec => {
    const [x, z] = outer[i];
    const rough = nook.look === "tuyau" || k === 0 ? 0 : 0.5;
    return [x + rough * jitter(k, i, 3), (long * k) / cuts, z];
  };
  for (let k = 0; k < cuts; k++) {
    for (let i = 0; i < ARCH; i++) {
      const flat = i >= 3 && i < ARCH - 3;
      quad(
        b,
        [skin(k, i), skin(k + 1, i), skin(k + 1, i + 1), skin(k, i + 1)],
        pick(flat ? colors.top : colors.side, k * 5 + i * 3),
        pick(flat ? colors.top : colors.side, k * 5 + i * 3 + 1)
      );
    }
    for (const i of [0, ARCH]) {
      // (tourné vers le dehors, des deux côtés)
      const a = skin(i === 0 ? k + 1 : k, i);
      const c = skin(i === 0 ? k : k + 1, i);
      quad(
        b,
        [a, c, [c[0], c[1], -ROOT], [a[0], a[1], -ROOT]],
        pick(colors.side, k + i)
      );
    }
  }
  // Le fond du bloc
  for (let i = 0; i < ARCH; i++) {
    b.tri([0, long, 0], skin(cuts, i + 1), skin(cuts, i), colors.side[i % 3]);
  }
  for (const y of [0, long]) {
    quad(
      b,
      [
        [-half, y, -ROOT],
        [half, y, -ROOT],
        [half, y, 0],
        [-half, y, 0],
      ],
      colors.side[0]
    );
  }
  // La façade, percée : du bord du bloc à celui de la bouche
  const mouth = hollow(0);
  for (let i = 0; i < ARCH; i++) {
    quad(
      b,
      [skin(0, i), skin(0, i + 1), mouth[i + 1], mouth[i]],
      pick(colors.side, i * 2),
      pick(colors.side, i * 2 + 1)
    );
  }
  // La galerie, de plus en plus sombre (sa chambre un peu moins : on voit le coffre)
  const end = path.at(-1)!.v;
  const stops = [
    ...new Set([
      ...path.map((one) => one.v),
      ...Array.from({ length: Math.floor(end / 7) }, (_, k) => (k + 1) * 7),
    ]),
  ].sort((p, q) => p - q);
  const light = (v: number) => {
    const deep = Math.max(nook.to ? 0.12 : 0.42, 1 - v / 34);
    return nook.treasure && v > 28 ? 0.62 : deep;
  };
  for (let k = 1; k < stops.length; k++) {
    const near = hollow(stops[k - 1]);
    const far = hollow(stops[k]);
    const dim = light((stops[k - 1] + stops[k]) / 2);
    for (let i = 0; i < ARCH; i++) {
      quad(
        b,
        [near[i], near[i + 1], far[i + 1], far[i]],
        shade(colors.inner, dim * (0.94 + 0.06 * jitter(k, i, 9)))
      );
    }
    quad(b, [near[0], far[0], far[ARCH], near[ARCH]], shade(colors.floor, dim));
  }
  const last = hollow(end);
  for (let i = 0; i < ARCH; i++) {
    b.tri(
      [-path.at(-1)!.u, end, last[0][2]],
      last[i],
      last[i + 1],
      shade(colors.inner, light(end) * 0.8)
    );
  }
  // Son seuil : du sol de l'île au sien
  quad(
    b,
    [[mouth[0][0], -5, 0.4], mouth[0], mouth[ARCH], [mouth[ARCH][0], -5, 0.4]],
    colors.floor
  );

  // Le cadre, en saillie autour de la bouche
  const rim = (k: number, y: number): Vec[] => {
    const { half: wide, height } = path[0];
    return arch(wide + k, height + k, 0.6).map(([x, z]) => [
      x,
      y,
      z + FLOOR_UP,
    ]);
  };
  const [inFront, outFront, outBack] = [
    rim(0, -1.6),
    rim(1.5, -1.6),
    rim(1.5, 0),
  ];
  for (let i = 0; i < ARCH; i++) {
    quad(
      b,
      [outFront[i], outFront[i + 1], inFront[i + 1], inFront[i]],
      colors.frame
    );
    quad(
      b,
      [outBack[i], outBack[i + 1], outFront[i + 1], outFront[i]],
      shade(colors.frame, 0.85)
    );
    quad(
      b,
      [inFront[i], inFront[i + 1], mouth[i + 1], mouth[i]],
      shade(colors.frame, 0.7)
    );
  }
  // Son fanion, repérable de loin
  const pole = half - 4;
  b.box([pole, 5, tall - 1], 1, 1, 20, 0, colors.frame);
  b.tri(
    [pole, 5, tall + 19],
    [pole, 5, tall + 11],
    [pole - 11, 5, tall + 15],
    colors.flag,
    true
  );
}

export const nookModel = (nook: Nook): BufferGeometry =>
  lowPoly((b) => draw(b, nook), nook.id.length);
