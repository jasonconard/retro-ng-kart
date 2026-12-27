import type { BufferGeometry } from "three";
import type { Vec } from "../../world/lowpoly";
import { type Spot, type Spot3, TUNNEL, vaultAt } from "./riviera-layout";
import type { RivieraPlan } from "./riviera-plan";
import { sun } from "./riviera-race";
import {
  FLOWERS,
  INK,
  type Kit,
  TAU,
  chance,
  model,
  pickOf,
} from "./riviera-shapes";

/**
 * La galerie de l'éperon : une voûte de pierre le long de la piste, ses arcades ouvertes
 * sur la mer (à droite de la course), le rocher par-dessus et son jardin (pins parasols,
 * agaves, bougainvillées). Tout se lit en travers de l'axe : `off` px à droite, `h` px
 * au-dessus de la piste.
 */

const { half, wall, sill, arch } = TUNNEL;
/** L'épaisseur du mur côté mer ; ce dont les portails dépassent du rocher */
const THICK = 7;
const PORCH = 5;
/** Le long de l'axe : une travée d'arcade (px) */
const BAY = 21;
const ROCK = ["#c3a27c", "#b59370", "#d0b18b", "#a88764"];
const TURF = ["#86a552", "#7a9a49", "#95b35f"];

/** Le profil du rocher : de la mer, par-dessus la voûte, au flanc de l'éperon */
const PROFILE: readonly Spot[] = [
  [66, 44],
  [74, 53],
  [68, 68],
  [50, 84],
  [22, 95],
  [-12, 98],
  [-44, 90],
  [-72, 72],
  [-92, 46],
  [-110, 12],
  [-126, -40],
];

/** Un point du rocher : `t` le long de la galerie (0..1), `j` sur son profil */
function rockAt(t: number, j: number, seed: number): Spot {
  const [off, h] = PROFILE[j];
  const edge = Math.min(1, Math.min(t, 1 - t) * 5);
  const calm = 0.35 + 0.65 * edge;
  const round = h > 60 ? 0.82 + 0.18 * edge : 1;
  const soft = j === 0 || j === PROFILE.length - 1 ? 0.2 : 1;
  return [
    off + (chance(seed * 3.1, j) - 0.5) * 9 * calm * soft,
    h * round + (chance(seed * 5.7, j + 20) - 0.5) * 11 * calm * soft,
  ];
}

/** La hauteur du rocher à `off` de l'axe (sans son grain) : pour y planter */
function rockTop(t: number, off: number): number {
  const edge = Math.min(1, Math.min(t, 1 - t) * 5);
  for (let j = 2; j + 1 < PROFILE.length; j++) {
    const [a, b] = [PROFILE[j], PROFILE[j + 1]];
    if (off <= a[0] && off >= b[0]) {
      const h = a[1] + ((b[1] - a[1]) * (off - a[0])) / (b[0] - a[0]);
      return h * (h > 60 ? 0.82 + 0.18 * edge : 1);
    }
  }
  return 0;
}

/** Le milieu de la galerie sur la carte : l'origine de son modèle */
export function galleryAt(plan: RivieraPlan): Spot {
  const { x, y } = plan.track.at((plan.tunnel[0] + plan.tunnel[1]) / 2);
  return [x, y];
}

export function galleryModel(plan: RivieraPlan, far = false): BufferGeometry {
  const { track } = plan;
  const [from, to] = plan.tunnel;
  const long = to - from;
  return model(galleryAt(plan) as [number, number], far, (kit) => {
    const at = (s: number, off: number, h: number): Vec => {
      const p = track.at(from + s, off);
      return kit.at(p.x, p.y, p.z + h);
    };
    if (far) {
      farArcade(kit, at, long);
    } else {
      vault(kit, at, long);
      arcade(kit, at, long);
      lamps(kit, at, long);
    }
    rock(kit, at, long);
    for (const end of [0, 1] as const) {
      portal(kit, at, long, end);
    }
    garden(kit, at, long);
    prow(kit, plan);
  });
}

/** Sous le tremplin, face au saut : trois arches aveugles et le soleil du Grand Prix */
function prow(kit: Kit, plan: RivieraPlan) {
  const [x, y, top] = plan.track.line.at(-1) as Spot3;
  const f = kit.frame(x, y);
  const face = 0.8;
  kit.slab(f, [-47, 47], [0, 2.2], [top - 13, top - 9], INK.gold);
  kit.slab(f, [-47, 47], [0, 1.6], [40, 43], INK.stone);
  if (kit.far) {
    return;
  }
  for (const u of [-29, 0, 29]) {
    kit.panel(f, [u - 10, u + 10], face, [10, 26], "#8d7a5c");
    kit.slab(f, [u - 13, u - 10], [0, 2], [4, 26], INK.ivory);
    kit.slab(f, [u + 10, u + 13], [0, 2], [4, 26], INK.ivory);
    for (let k = 0; k < 8; k++) {
      const [a, b] = [(k / 8) * Math.PI, ((k + 1) / 8) * Math.PI];
      const on = (angle: number, r: number, v: number): Vec =>
        f(u + Math.cos(angle) * r, v, 26 + Math.sin(angle) * r);
      kit.tri(f(u, face, 26), on(a, 10, face), on(b, 10, face), "#8d7a5c");
      kit.quad(
        on(a, 10, 2),
        on(b, 10, 2),
        on(b, 13, 2),
        on(a, 13, 2),
        k % 2 ? INK.ivory : INK.stone
      );
    }
  }
  // (deux bandes de toile, le soleil au milieu)
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const u = s * (25 + k * 5);
      kit.panel(
        f,
        [u - 2.5, u + 2.5],
        face,
        [50 + (k % 2) * 3, top - 14],
        k % 2 ? INK.white : INK.red
      );
    }
  }
  sun(kit, f, [0, 67], 1.2, 9.5);
}

type Across = (s: number, off: number, h: number) => Vec;

/** La voûte, vue de dedans : le mur du fond, l'arc, ses nervures, les trottoirs */
function vault(kit: Kit, at: Across, long: number) {
  const count = Math.round(long / BAY);
  const ring: Spot[] = Array.from({ length: 13 }, (_, k) => {
    const off = -half * Math.cos((k / 12) * Math.PI);
    return [off, vaultAt(off)];
  });
  for (let k = 0; k < count; k++) {
    const [s, e] = [(k / count) * long, ((k + 1) / count) * long];
    for (let j = 0; j + 1 < ring.length; j++) {
      const [a, b] = [ring[j], ring[j + 1]];
      kit.quad(
        at(s, ...a),
        at(e, ...a),
        at(e, ...b),
        at(s, ...b),
        (j + k) % 2 ? INK.sand : "#e3cfa8"
      );
    }
    // (le mur du fond : un soubassement, un lé clair, un filet bleu)
    for (const [z0, z1, color] of [
      [-2, 9, INK.shade],
      [9, 11, "#3b86a8"],
      [11, wall, k % 2 ? INK.cream : "#f1e3c6"],
    ] as const) {
      kit.quad(
        at(s, -half, z0),
        at(e, -half, z0),
        at(e, -half, z1),
        at(s, -half, z1),
        color
      );
    }
    for (const side of [-1, 1]) {
      kit.quad(
        at(s, side * 48, 0.4),
        at(e, side * 48, 0.4),
        at(e, side * half, 0.4),
        at(s, side * half, 0.4),
        INK.stone
      );
    }
    // (une nervure à chaque travée, posée sur un corbeau)
    if (k > 0) {
      for (let j = 0; j + 1 < ring.length; j++) {
        const [a, b] = [ring[j], ring[j + 1]];
        const low = ([off, h]: Spot): Spot => [off * 0.965, h - 2];
        kit.quad(
          at(s - 1.6, ...low(a)),
          at(s + 1.6, ...low(a)),
          at(s + 1.6, ...low(b)),
          at(s - 1.6, ...low(b)),
          INK.ivory
        );
        for (const d of [-1.6, 1.6]) {
          kit.quad(
            at(s + d, ...low(a)),
            at(s + d, ...low(b)),
            at(s + d, ...b),
            at(s + d, ...a),
            INK.shade
          );
        }
      }
      const p = (d: number, off: number, h: number) => at(s + d, off, h);
      kit.quad(
        p(-1.6, -half + 2, 0),
        p(1.6, -half + 2, 0),
        p(1.6, -half + 2, wall),
        p(-1.6, -half + 2, wall),
        INK.ivory
      );
      for (const d of [-1.6, 1.6]) {
        kit.quad(
          p(d, -half, 0),
          p(d, -half + 2, 0),
          p(d, -half + 2, wall),
          p(d, -half, wall),
          INK.shade
        );
      }
    }
  }
}

/** Le mur côté mer : parapet, colonnes, arcs ; dehors, il descend dans la falaise */
function arcade(kit: Kit, at: Across, long: number) {
  const count = Math.round(long / BAY);
  const [inner, outer] = [half, half + THICK];
  const pier = 3;
  const steps = 8;
  for (let k = 0; k < count; k++) {
    const [s, e] = [(k / count) * long, ((k + 1) / count) * long];
    const [a, b] = [s + pier, e - pier];
    const r = (b - a) / 2;
    const spring = arch - r;
    const curve = (n: number): Spot => {
      const w = (n / steps) * Math.PI;
      return [(a + b) / 2 - Math.cos(w) * r, spring + Math.sin(w) * r];
    };
    for (const off of [inner, outer]) {
      const tint = off === inner ? INK.cream : INK.sand;
      kit.quad(
        at(s, off, -2),
        at(e, off, -2),
        at(e, off, sill),
        at(s, off, sill),
        INK.stone
      );
      for (const [p, q] of [
        [s, a],
        [b, e],
      ]) {
        kit.quad(
          at(p, off, sill),
          at(q, off, sill),
          at(q, off, wall + 5),
          at(p, off, wall + 5),
          tint
        );
      }
      for (let n = 0; n < steps; n++) {
        const [[p, h], [q, i]] = [curve(n), curve(n + 1)];
        kit.quad(
          at(p, off, h),
          at(q, off, i),
          at(q, off, wall + 5),
          at(p, off, wall + 5),
          tint
        );
        // (le rouleau de l'arc)
        const o = off + (off === inner ? -0.5 : 0.5);
        const lift = 2;
        const grow = (x: number, y: number): Spot => {
          const d = Math.hypot(x - (a + b) / 2, y - spring) || 1;
          return [
            x + ((x - (a + b) / 2) / d) * lift,
            y + ((y - spring) / d) * lift,
          ];
        };
        const [g, m] = [grow(p, h), grow(q, i)];
        kit.quad(
          at(p, o, h),
          at(q, o, i),
          at(m[0], o, m[1]),
          at(g[0], o, g[1]),
          n % 2 ? INK.ivory : INK.stone
        );
      }
    }
    // (l'épaisseur : l'appui, les jambages, l'intrados)
    kit.quad(
      at(a, inner - 1, sill),
      at(b, inner - 1, sill),
      at(b, outer + 1, sill),
      at(a, outer + 1, sill),
      INK.ivory
    );
    for (const p of [a, b]) {
      kit.quad(
        at(p, inner, sill),
        at(p, outer, sill),
        at(p, outer, spring),
        at(p, inner, spring),
        INK.stone
      );
    }
    for (let n = 0; n < steps; n++) {
      const [[p, h], [q, i]] = [curve(n), curve(n + 1)];
      kit.quad(
        at(p, inner, h),
        at(q, inner, i),
        at(q, outer, i),
        at(p, outer, h),
        INK.shade
      );
    }
    // (dehors : la corniche sous le rocher, le mur de soutien et son contrefort)
    kit.quad(
      at(s, outer + 1.4, wall + 1),
      at(e, outer + 1.4, wall + 1),
      at(e, outer + 1.4, wall + 4),
      at(s, outer + 1.4, wall + 4),
      INK.ivory
    );
    buttress(kit, at, s, e, k);
  }
}

/** Le mur de soutien sous les arcades, dans la falaise */
function buttress(kit: Kit, at: Across, s: number, e: number, k: number) {
  const outer = half + THICK;
  const rows = kit.far ? 1 : 4;
  for (let n = 0; n < rows; n++) {
    const [h0, h1] = [-(n * 76) / rows, -((n + 1) * 76) / rows].map(
      (h) => h - 2
    );
    const lean = (h: number) => outer - h * 0.12;
    kit.quad(
      at(s, lean(h0), h0),
      at(e, lean(h0), h0),
      at(e, lean(h1), h1),
      at(s, lean(h1), h1),
      pickOf([INK.stone, INK.shade, "#cfb98f"], n + k)
    );
  }
  if (kit.far) {
    return;
  }
  const foot = (d: number, h: number) =>
    at(s + d, outer + (h > -10 ? 1.5 : 16), h);
  const back = (d: number, h: number) => at(s + d, outer, h);
  kit.quad(foot(-3, -4), foot(3, -4), foot(3, -78), foot(-3, -78), INK.sand);
  for (const d of [-3, 3]) {
    kit.quad(back(d, -4), foot(d, -4), foot(d, -78), back(d, -78), INK.shade);
  }
}

/** De loin : le mur et ses baies sombres */
function farArcade(kit: Kit, at: Across, long: number) {
  const outer = half + THICK;
  const count = 8;
  for (let k = 0; k < count; k++) {
    const [s, e] = [(k / count) * long, ((k + 1) / count) * long];
    kit.quad(
      at(s, outer, -2),
      at(e, outer, -2),
      at(e, outer, wall + 5),
      at(s, outer, wall + 5),
      INK.sand
    );
    kit.quad(
      at(s + 5, outer + 1, sill),
      at(e - 5, outer + 1, sill),
      at(e - 5, outer + 1, arch),
      at(s + 5, outer + 1, arch),
      "#6b6152"
    );
    buttress(kit, at, s, e, k);
  }
}

/** Les lampes : une par travée au mur du fond, une à la clé toutes les deux */
function lamps(kit: Kit, at: Across, long: number) {
  const count = Math.round(long / BAY);
  for (let k = 0; k < count; k++) {
    const s = ((k + 0.5) / count) * long;
    kit.b.prism(
      at(s, -half, 23),
      at(s, -half + 3.5, 24),
      0.5,
      0.5,
      4,
      INK.gold
    );
    kit.b.prism(
      at(s, -half + 3.5, 23),
      at(s, -half + 3.5, 25),
      0.8,
      1.6,
      6,
      INK.gold
    );
    kit.b.blob(at(s, -half + 3.5, 26.6), 2, 2, INK.warm, 0.02, true);
    if (k % 2) {
      const h = vaultAt(0);
      kit.bar(at(s, 0, h), at(s, 0, h - 4), 0.25, INK.gold, 3);
      kit.b.blob(at(s, 0, h - 5.6), 2.2, 1.8, INK.warm, 0.02, true);
    }
  }
}

/** Le rocher, d'un portail à l'autre */
function rock(kit: Kit, at: Across, long: number) {
  const count = kit.far ? 7 : 18;
  const node = (k: number, j: number): Vec => {
    const t = k / count;
    return at(t * long, ...rockAt(t, j, kit.far ? k * (18 / 7) : k));
  };
  for (let k = 0; k < count; k++) {
    for (let j = 0; j + 1 < PROFILE.length; j++) {
      // (l'herbe sur le dessus, la pierre sur les flancs)
      const top = j >= 3 && j <= 6;
      const list = top ? TURF : ROCK;
      const [a, b, c, d] = [
        node(k, j),
        node(k + 1, j),
        node(k + 1, j + 1),
        node(k, j + 1),
      ];
      const n = Math.floor(chance(k, j) * 40);
      kit.tri(a, b, c, pickOf(list, n));
      kit.tri(
        a,
        c,
        d,
        pickOf(j === 2 || j === 7 ? [...ROCK, TURF[0]] : list, n + 1 + (k % 2))
      );
    }
    // (le dessous du surplomb, jusqu'au mur des arcades)
    const [s, e] = [(k / count) * long, ((k + 1) / count) * long];
    kit.quad(
      node(k, 0),
      node(k + 1, 0),
      at(e, half + THICK - 1, wall + 4),
      at(s, half + THICK - 1, wall + 4),
      ROCK[3]
    );
  }
}

/** Un portail : la face du rocher taillée, l'arc de claveaux, sa clé, ses lanternes */
function portal(kit: Kit, at: Across, long: number, end: 0 | 1) {
  const s = end ? long : 0;
  const out = end ? 1 : -1;
  const parts = kit.far ? 6 : 14;
  const opening = (k: number, grow: number): Spot => {
    const a = (k / parts) * Math.PI;
    return [
      -Math.cos(a) * (half + grow),
      wall + Math.sin(a) * (TUNNEL.crown - wall + grow),
    ];
  };
  const front = s + out * PORCH;
  const wide = 11;
  // La face : de l'arc au profil du rocher, les deux parcourus de la mer à la terre
  const outline: Spot[] = [
    [half + THICK + 9, -30],
    ...PROFILE.slice(0, 10).map((_, j) => rockAt(end, j, end ? 18 : 0)),
  ];
  const rim: Spot[] = [
    [half + wide, -30],
    ...Array.from({ length: parts + 1 }, (_, k) => opening(parts - k, wide)),
    [-half - wide, -30],
  ];
  const last = Math.max(outline.length, rim.length) - 1;
  const pick = (list: readonly Spot[], k: number) =>
    list[Math.round((k / last) * (list.length - 1))];
  for (let k = 0; k < last; k++) {
    const [a, b, c, d] = [
      pick(rim, k),
      pick(rim, k + 1),
      pick(outline, k + 1),
      pick(outline, k),
    ];
    kit.quad(
      at(s, ...a),
      at(s, ...b),
      at(s, ...c),
      at(s, ...d),
      pickOf(ROCK, k * 3 + end)
    );
  }
  // Les claveaux, en avant du rocher
  for (let k = 0; k < parts; k++) {
    const [a, b, c, d] = [
      opening(k, 0),
      opening(k + 1, 0),
      opening(k + 1, wide),
      opening(k, wide),
    ];
    const color = k % 2 ? INK.ivory : INK.sand;
    kit.quad(
      at(front, ...a),
      at(front, ...b),
      at(front, ...c),
      at(front, ...d),
      color
    );
    kit.quad(
      at(front, ...d),
      at(front, ...c),
      at(s, ...c),
      at(s, ...d),
      INK.stone
    );
    kit.quad(
      at(front, ...a),
      at(front, ...b),
      at(s, ...b),
      at(s, ...a),
      INK.shade
    );
  }
  // Les pieds-droits, à bossages
  const rows = kit.far ? 1 : 5;
  for (const side of [-1, 1]) {
    for (let n = 0; n < rows; n++) {
      const [z0, z1] = [(n * wall) / rows, ((n + 1) * wall) / rows];
      const w = wide + (n % 2 ? 0 : 1.6);
      const proud = front + (n % 2 ? 0 : out * 0.8);
      const low = n ? z0 : -30;
      const [i, o] = [side * half, side * (half + w)];
      kit.quad(
        at(proud, i, low),
        at(proud, o, low),
        at(proud, o, z1),
        at(proud, i, z1),
        n % 2 ? INK.sand : INK.ivory
      );
      for (const off of [i, o]) {
        kit.quad(
          at(proud, off, low),
          at(s, off, low),
          at(s, off, z1),
          at(proud, off, z1),
          INK.stone
        );
      }
    }
    if (!kit.far) {
      // (une lanterne de chaque côté)
      const u = side * (half + 5.5);
      const p = (d: number, h: number) => at(front + out * d, u, h);
      kit.bar(p(0, 31), p(4, 33), 0.5, INK.iron);
      kit.b.prism(p(4, 27.4), p(4, 32), 1.4, 2, 6, INK.iron);
      kit.b.blob(p(4, 29.6), 2.3, 2.6, INK.warm, 0.02, true);
      kit.b.prism(p(4, 32), p(4, 34.6), 2.6, 0.3, 6, INK.iron);
    }
  }
  // La clé : une coquille dorée ; la corniche
  const top = TUNNEL.crown;
  const p = (off: number, h: number, d = 2) => at(front + out * d, off, h);
  kit.quad(
    p(-4, top - 1),
    p(4, top - 1),
    p(6, top + wide + 3),
    p(-6, top + wide + 3),
    INK.cream
  );
  kit.quad(
    p(-6, top + wide + 3),
    p(6, top + wide + 3),
    at(s, 6, top + wide + 3),
    at(s, -6, top + wide + 3),
    INK.ivory
  );
  if (kit.far) {
    return;
  }
  for (const side of [-1, 1]) {
    kit.quad(
      p(side * 4, top - 1),
      p(side * 6, top + wide + 3),
      at(s, side * 6, top + wide + 3),
      at(s, side * 4, top - 1),
      INK.stone
    );
  }
  for (let k = 0; k < 7; k++) {
    const [a, b] = [k, k + 1].map((n) => (n / 7) * Math.PI);
    const r = (n: number) => 4.4 + (n % 2 ? 0.5 : 0);
    kit.tri(
      p(0, top + 3, 2.8),
      p(-Math.cos(a) * r(k), top + 3 + Math.sin(a) * r(k) * 1.4, 2.4),
      p(-Math.cos(b) * r(k + 1), top + 3 + Math.sin(b) * r(k + 1) * 1.4, 2.4),
      k % 2 ? INK.gold : "#f0c25c"
    );
  }
}

/** Le jardin du rocher : pins parasols, agaves, bougainvillées sur les arcades */
function garden(kit: Kit, at: Across, long: number) {
  const ground = (t: number, off: number) =>
    at(t * long, off, rockTop(t, off) - 2.5);
  const pines: readonly (readonly [number, number, number])[] = [
    [0.12, -20, 0.95],
    [0.2, 18, 0.8],
    [0.31, -44, 1.15],
    [0.42, 6, 1.05],
    [0.5, -30, 0.85],
    [0.58, 34, 0.8],
    [0.66, -8, 1.2],
    [0.76, -48, 0.95],
    [0.84, 16, 0.9],
    [0.91, -22, 0.75],
  ];
  for (const [k, [t, off, size]] of pines.entries()) {
    if (!kit.far || k % 2 === 0) {
      pine(kit, ground(t, off), size, k);
    }
  }
  if (kit.far) {
    return;
  }
  for (let k = 0; k < 16; k++) {
    agave(
      kit,
      ground(0.06 + (k / 16) * 0.9, chance(k, 5) * 84 - 40),
      0.8 + chance(k, 6) * 0.6,
      k
    );
  }
  for (let k = 0; k < 11; k++) {
    // (elles coulent du bord du rocher sur les arcades : un tapis, puis des grappes)
    const t = 0.06 + ((k + chance(k, 9) * 0.5) / 11) * 0.9;
    const color = ["#d93f8e", "#c22f7c", "#ea5fa6", "#e8743b"][k % 4];
    const across = (t - 0.5) * 2;
    for (let n = 0; n < 11; n++) {
      const down = (n + chance(k, n + 40) * 0.8) / 11;
      const [off, h] =
        down < 0.5
          ? [56 + down * 30, 82 - down * 30]
          : [71 + (down - 0.5) * 5, 67 - (down - 0.5) * 36];
      kit.b.blob(
        at(
          t * long + across * 2 + (chance(n * 7, k) - 0.5) * (26 - down * 14),
          off + chance(k, n) * 2 - 1,
          h
        ),
        7.4 - down * 2.6,
        6 - down * 1.4,
        (n + k) % 4 === 3 ? INK.leaf : color,
        0.24
      );
    }
    // (les brins qui pendent devant les arcs)
    for (let n = 0; n < 3; n++) {
      const s = t * long + (n - 1) * 5;
      const drop = 44 - chance(k, n + 30) * 9;
      kit.tri(
        at(s - 2.4, 72, 50),
        at(s + 2.4, 72, 50),
        at(s, 68, drop - 6),
        n === 1 ? INK.leaf : color
      );
    }
  }
}

function pine(kit: Kit, [x, y, z]: Vec, size: number, seed: number) {
  const { b, far } = kit;
  const a = chance(seed, 3) * TAU;
  const lean = 7 * size;
  const top: Vec = [
    x + Math.cos(a) * lean,
    y + Math.sin(a) * lean,
    z + 30 * size,
  ];
  const mid: Vec = [
    x + Math.cos(a) * lean * 0.3,
    y + Math.sin(a) * lean * 0.3,
    z + 16 * size,
  ];
  if (far) {
    b.prism([x, y, z], top, 1.8 * size, 1.4 * size, 3, "#8a6244");
  } else {
    b.prism([x, y, z], mid, 2.2 * size, 1.6 * size, 6, "#8a6244");
    b.prism(mid, top, 1.6 * size, 1.1 * size, 6, "#9a7050");
    for (const s of [-1, 1]) {
      b.prism(
        mid,
        [
          top[0] + s * Math.sin(a) * 8 * size,
          top[1] - s * Math.cos(a) * 8 * size,
          top[2] - size,
        ],
        0.9 * size,
        0.6 * size,
        4,
        "#8a6244"
      );
    }
  }
  // (l'ombrelle : large et plate, plus claire dessus)
  const crowns: readonly (readonly [number, number, number])[] = far
    ? [[0, 0, 15]]
    : [
        [0, 0, 13],
        [8, 4, 9],
        [-8, 3, 9.5],
        [1, -8, 9],
      ];
  crowns.forEach(([u, v, r], k) => {
    b.blob(
      [top[0] + u * size, top[1] + v * size, top[2] + (k ? 0.5 : 2.5) * size],
      r * size,
      4.6 * size,
      k % 2 ? "#3f7f45" : "#4c9150",
      0.16
    );
  });
}

function agave(kit: Kit, [x, y, z]: Vec, size: number, seed: number) {
  const blades = 9;
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * TAU + seed;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [r, h] = k % 2 ? [6.5, 4] : [4, 7];
    const tip: Vec = [x + c * r * size, y + s * r * size, z + (h + 2) * size];
    const side = (d: number): Vec => [
      x + (c * 1.6 - s * d) * size,
      y + (s * 1.6 + c * d) * size,
      z + 2.4 * size,
    ];
    kit.tri(side(1.1), side(-1.1), tip, k % 2 ? "#6fa48c" : "#8fbfa2");
  }
  if (seed % 5 === 0) {
    kit.bar([x, y, z], [x, y, z + 17 * size], 0.4 * size, "#a9a45a", 4);
    kit.b.blob(
      [x, y, z + 17 * size],
      1.8 * size,
      3 * size,
      pickOf(FLOWERS, 2),
      0.2
    );
  }
}
