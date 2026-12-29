import { Mesh, MeshBasicMaterial, Object3D } from "three";
import type { FixedCaster } from "../hub-shadows";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { VILLAGER, villagerModel } from "../hub-props";
import type { IslandNpc } from "../island";
import { ADULT } from "../village/village-folk";
import { forwardOf, rotationOf } from "../challenges/challenge-courses";
import { bar, v, z } from "../challenges/hub-challenge-courses";
import { pilotKart } from "../challenges/hub-theme-courses";
import { loadKart, mountOf } from "../village/champion-karts";
import type { ExamShotKind, ExamView } from "./exam-rules";
import { INSTRUCTOR, SCHOOL_SITE, padOf, siteAt } from "./exam-specs";
import { WEAPONS, WeaponId } from "./weapon-school";

/**
 * L'école des armes dessinée sur l'île (étape 3), avec le matériau des parcours des
 * défis (couleurs par sommet, la lumière de l'île : aucun matériau nouveau ; tout est
 * fait au chargement avec le reste, caché, puis montré) :
 *
 * - le décor du stand (`drawSchool`, posé sur le relief comme un parcours : la clôture
 *   de piquets autour du terrain, ouverte côté village ; les cinq plots aux couleurs de
 *   leur arme, chacun avec son panneau et son pictogramme) ;
 * - la guérite de l'instructrice et elle derrière son comptoir (`HubSchool`) ;
 * - pendant un examen (`HubSchool.update`) : les cibles sur leur poteau, les
 *   karts-cibles, les croix, les poursuivants, les tourelles (leur lampe qui charge),
 *   les tirs (missile, rocher, shuriken, éclair), les flaques, les explosions, le
 *   bouclier autour du kart. Des réserves fixes de maillages (aucun fait en jeu).
 *
 * Aucun bâtiment de la carte : rien n'arrête le kart (la guérite est petite, à côté
 * des plots).
 */

type HeightAt = (x: number, y: number) => number;

/** Caché au-delà de (px du kart) */
const SEEN = 2600;
const WHITE = "#f4f1e8";
const RED = "#e8402a";
const GOLD = "#ffcf3a";
const WOOD = "#8a6440";
const WOOD_DARK = "#5a4632";
const CREAM = "#efe4c8";
const STONE = "#8a8a94";
const STONE_DARK = "#64646e";
const CYAN = "#5af0ff";
const NAVY = "#1d2a44";

/** La couleur de chaque arme (son plot, son panneau) */
export const WEAPON_COLORS: Readonly<Record<WeaponId, string>> = {
  missile: "#e8402a",
  rock: "#ff8a2a",
  shuriken: "#8a5ae8",
  oil: "#3a8a4a",
  shield: "#3ac8e8",
};

/** L'instructrice : son nom, ses répliques (FR, EN), ses couleurs */
export const INSTRUCTOR_LOOK = {
  name: "Commandante Mirabelle",
  nameEn: "Commander Mirabelle",
  colors: {
    tunic: "#4a6a3a",
    tunicDark: "#34502a",
    hat: "#c8a040",
    hatDark: "#34502a",
  },
  lines: [
    "Bienvenue à l'école des armes ! Un plot par arme : roule dessus, puis Entrée.",
    "Débutant, majeur, maître : chaque permis rend ton arme plus forte.",
    "Le bronze suffit pour le permis. L'or, c'est pour la gloire !",
    "Tes permis valent sur l'île. En ligne, tout le monde a les mêmes armes.",
    "Missile, rocher, shuriken, huile ou bouclier : tu commences par lequel ?",
  ],
  linesEn: [
    "Welcome to the weapons school! One pad per weapon: drive onto it, then Enter.",
    "Beginner, major, master: each licence makes your weapon stronger.",
    "Bronze earns the licence. Gold is for glory!",
    "Your licences count on the island. Online, everyone has the same weapons.",
    "Missile, rock, shuriken, oil or shield: which one first?",
  ],
};
/** Son échelle (celle des donneurs des défis) */
const NPC_SCALE = ADULT;

/** Le décor du stand en coordonnées de la carte (z absolu, posé sur le relief) */
export function drawSchool(b: LowPolyBuilder, h: HeightAt) {
  // La clôture : un piquet tous les 9°, une corde basse entre deux, ouverte côté
  // village (derrière les plots : ±42°)
  const [fx, fy] = forwardOf(SCHOOL_SITE.rotation);
  const back = Math.atan2(-fy, -fx);
  const posts: Vec[] = [];
  const steps = 40;
  for (let k = 0; k <= steps; k++) {
    const a =
      back + (42 * Math.PI) / 180 + (k / steps) * ((276 * Math.PI) / 180);
    const x = SCHOOL_SITE.x + Math.cos(a) * SCHOOL_SITE.radius;
    const y = SCHOOL_SITE.y + Math.sin(a) * SCHOOL_SITE.radius;
    const ground = z(h, x, y, 0) - 0.5;
    b.prism(v(x, y, ground), v(x, y, ground + 6), 0.8, 0.7, 5, WOOD);
    b.prism(
      v(x, y, ground + 6),
      v(x, y, ground + 7),
      0.9,
      0.2,
      5,
      k % 2 ? RED : WHITE
    );
    posts.push(v(x, y, ground + 4.5));
  }
  for (let k = 1; k < posts.length; k++) {
    bar(b, posts[k - 1], posts[k], 0.6, k % 2 ? RED : WHITE);
  }
  // Les plots : un disque à la couleur de l'arme, un panneau à gauche avec son dessin
  for (const weapon of WEAPONS) {
    const pad = padOf(weapon);
    const color = WEAPON_COLORS[weapon];
    disc(b, pad.x, pad.y, h, 13, color, WHITE);
    const sign = { x: pad.x - fx * 16, y: pad.y - fy * 16 };
    signPost(b, sign.x, sign.y, h, weapon);
  }
}

/** Un disque au sol : son bord blanc, son milieu coloré */
function disc(
  b: LowPolyBuilder,
  x: number,
  y: number,
  h: HeightAt,
  r: number,
  color: string,
  rim: string
) {
  const sides = 18;
  const at = (radius: number, t: number): Vec => {
    const px = x + Math.cos(t) * radius;
    const py = y + Math.sin(t) * radius;
    return v(px, py, z(h, px, py, 0) + 0.45);
  };
  for (let k = 0; k < sides; k++) {
    const t0 = (k / sides) * Math.PI * 2;
    const t1 = ((k + 1) / sides) * Math.PI * 2;
    b.tri(at(0, 0), at(r * 0.8, t0), at(r * 0.8, t1), color, true);
    b.tri(at(r * 0.8, t0), at(r, t0), at(r, t1), rim, true);
    b.tri(at(r * 0.8, t0), at(r, t1), at(r * 0.8, t1), rim, true);
  }
}

/** Le panneau d'un plot : un poteau, une planche, le dessin de l'arme dessus */
function signPost(
  b: LowPolyBuilder,
  x: number,
  y: number,
  h: HeightAt,
  weapon: WeaponId
) {
  const ground = z(h, x, y, 0) - 0.5;
  b.prism(v(x, y, ground), v(x, y, ground + 9), 0.6, 0.6, 5, WOOD_DARK);
  // (la planche face au village, dans le plan (droite, haut))
  const [fx, fy] = forwardOf(SCHOOL_SITE.rotation);
  const rx = -fy;
  const ry = fx;
  const mid = ground + 13;
  const at = (u: number, w: number, front = 0): Vec =>
    v(x + rx * u - fx * front, y + ry * u - fy * front, mid + w);
  const quad = (
    u0: number,
    w0: number,
    u1: number,
    w1: number,
    color: string,
    f: number
  ) => {
    b.tri(at(u0, w0, f), at(u1, w0, f), at(u1, w1, f), color, true);
    b.tri(at(u0, w0, f), at(u1, w1, f), at(u0, w1, f), color, true);
  };
  quad(-5, -4, 5, 4, CREAM, 0);
  quad(-5.4, -4.4, 5.4, -4, WOOD_DARK, 0.05);
  quad(-5.4, 4, 5.4, 4.4, WOOD_DARK, 0.05);
  const color = WEAPON_COLORS[weapon];
  const f = 0.25;
  const tri = (
    a: [number, number],
    c: [number, number],
    d: [number, number],
    col: string
  ) =>
    b.tri(at(a[0], a[1], f), at(c[0], c[1], f), at(d[0], d[1], f), col, true);
  switch (weapon) {
    case "missile":
      quad(-3, -0.9, 1.6, 0.9, color, f);
      tri([1.6, -0.9], [3.4, 0], [1.6, 0.9], WHITE);
      tri([-3, 0.9], [-1.6, 0.9], [-3.4, 2.2], NAVY);
      tri([-3, -0.9], [-1.6, -0.9], [-3.4, -2.2], NAVY);
      break;
    case "rock":
      for (let k = 0; k < 7; k++) {
        const t0 = (k / 7) * Math.PI * 2;
        const t1 = ((k + 1) / 7) * Math.PI * 2;
        tri(
          [0, -0.4],
          [Math.cos(t0) * 2.8, Math.sin(t0) * 2.6 - 0.4],
          [Math.cos(t1) * 2.8, Math.sin(t1) * 2.6 - 0.4],
          STONE
        );
      }
      tri([1.4, 2], [2.6, 3.4], [2.2, 1.6], color);
      tri([1.8, 2.2], [3.4, 2.4], [2.2, 1.8], GOLD);
      break;
    case "shuriken":
      for (let k = 0; k < 4; k++) {
        const t = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const side = t + Math.PI / 4;
        tri(
          [0, 0],
          [Math.cos(t) * 3.4, Math.sin(t) * 3.4],
          [Math.cos(side) * 1.1, Math.sin(side) * 1.1],
          color
        );
        const other = t - Math.PI / 4;
        tri(
          [0, 0],
          [Math.cos(other) * 1.1, Math.sin(other) * 1.1],
          [Math.cos(t) * 3.4, Math.sin(t) * 3.4],
          WHITE
        );
      }
      break;
    case "oil":
      for (let k = 0; k < 9; k++) {
        const t0 = (k / 9) * Math.PI * 2;
        const t1 = ((k + 1) / 9) * Math.PI * 2;
        const r0 = 2.6 + Math.sin(k * 2.1) * 0.5;
        const r1 = 2.6 + Math.sin((k + 1) * 2.1) * 0.5;
        tri(
          [0, -1],
          [Math.cos(t0) * r0 * 1.2, Math.sin(t0) * r0 * 0.6 - 1],
          [Math.cos(t1) * r1 * 1.2, Math.sin(t1) * r1 * 0.6 - 1],
          "#22262a"
        );
      }
      tri([-0.8, 1.6], [0.8, 1.6], [0, 3.6], color);
      break;
    case "shield":
      for (let k = 0; k < 6; k++) {
        const t0 = (k / 6) * Math.PI * 2;
        const t1 = ((k + 1) / 6) * Math.PI * 2;
        const p = (r: number, t: number): [number, number] => [
          Math.cos(t) * r,
          Math.sin(t) * r,
        ];
        tri(p(2, t0), p(3.4, t0), p(3.4, t1), color);
        tri(p(2, t0), p(3.4, t1), p(2, t1), color);
      }
      tri([-0.6, -1.2], [1.2, 0.4], [-0.2, 0.2], GOLD);
      tri([0.6, 1.2], [-1.2, -0.4], [0.2, -0.2], GOLD);
      break;
  }
}

/** La guérite : quatre poteaux, un comptoir, un toit rayé (devant : +y local) */
function booth(b: LowPolyBuilder) {
  for (const [x, y] of [
    [-6, -4],
    [6, -4],
    [-6, 4],
    [6, 4],
  ]) {
    b.prism([x, y, 0], [x, y, 12], 0.6, 0.6, 5, WOOD_DARK);
  }
  b.box([0, 4, 0], 12.4, 1.6, 4.4, 0, WOOD);
  b.box([0, 4.4, 4.4], 13, 2.4, 0.6, 0, CREAM);
  // (le toit : des bandes rouges et blanches en pente vers l'avant)
  for (let k = 0; k < 6; k++) {
    const x0 = -7.5 + (k * 15) / 6;
    const x1 = -7.5 + ((k + 1) * 15) / 6;
    const color = k % 2 ? WHITE : RED;
    b.tri([x0, -5.5, 13.6], [x1, -5.5, 13.6], [x1, 6.5, 11.6], color, true);
    b.tri([x0, -5.5, 13.6], [x1, 6.5, 11.6], [x0, 6.5, 11.6], color, true);
  }
  // (une cible peinte sur le comptoir)
  b.blob([0, 5.3, 2.2], 1.6, 1.6, RED, 0.02);
  b.blob([0, 5.6, 2.2], 0.9, 0.9, WHITE, 0.02);
}

/** Une cible sur son poteau : un disque rayé debout (devant : +y local) */
function postTarget(b: LowPolyBuilder) {
  b.prism([0, 0, 0], [0, 0, 6], 0.5, 0.5, 5, WOOD_DARK);
  const rings: [number, number, string][] = [
    [3.2, 4.6, RED],
    [1.9, 3.2, WHITE],
    [0.8, 1.9, RED],
    [0, 0.8, GOLD],
  ];
  const sides = 14;
  for (const [inner, outer, color] of rings) {
    for (let k = 0; k < sides; k++) {
      const t0 = (k / sides) * Math.PI * 2;
      const t1 = ((k + 1) / sides) * Math.PI * 2;
      const p = (r: number, t: number): Vec => [
        Math.cos(t) * r,
        0.3,
        10 + Math.sin(t) * r,
      ];
      b.tri(
        p(inner, t0),
        p(outer, t0),
        p(outer, t1),
        color,
        true,
        color === GOLD
      );
      if (inner > 0) {
        b.tri(p(inner, t0), p(outer, t1), p(inner, t1), color, true);
      }
    }
  }
}

/**
 * Une croix au sol (l'huile), un peu levée au-dessus de l'herbe, et son fanion (essai
 * Chrome : à plat, l'herbe haute du pré la cachait)
 */
function cross(b: LowPolyBuilder) {
  b.prism([0, 0, 0], [0, 0, 9], 0.35, 0.35, 5, WOOD_DARK);
  b.tri([0, 0, 9], [0, 0, 6.4], [3.6, 0, 7.7], GOLD, true, true);
  for (const t of [Math.PI / 4, -Math.PI / 4]) {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const l = 6.5;
    const w = 1.3;
    const p = (u: number, q: number): Vec => [
      u * c - q * s,
      u * s + q * c,
      1.4,
    ];
    b.tri(p(-l, -w), p(l, -w), p(l, w), GOLD, true);
    b.tri(p(-l, -w), p(l, w), p(-l, w), GOLD, true);
  }
}

/** Une tourelle : un fût de pierre, son canon vers +y */
function turret(b: LowPolyBuilder) {
  b.prism([0, 0, 0], [0, 0, 7], 4, 3.4, 8, STONE, STONE_DARK);
  b.prism([0, 0, 5], [0, 6, 5.5], 1, 0.8, 6, STONE_DARK);
}

/** La lampe d'une tourelle qui charge (montrée grandissante) */
function lamp(b: LowPolyBuilder) {
  b.blob([0, 0, 0], 2, 2, CYAN, 0.05, true);
}

function missile(b: LowPolyBuilder) {
  b.prism([0, -2.4, 0], [0, 1.6, 0], 0.8, 0.8, 6, RED);
  b.prism([0, 1.6, 0], [0, 3, 0], 0.8, 0.05, 6, WHITE);
  b.prism([0, -3.2, 0], [0, -2.4, 0], 0.4, 0.8, 6, GOLD, GOLD);
}

function rock(b: LowPolyBuilder) {
  b.blob([0, 0, 0], 2.4, 2.2, STONE, 0.25);
  b.blob([0, 0, 2], 0.6, 0.6, GOLD, 0.05, true);
}

function shuriken(b: LowPolyBuilder) {
  for (let k = 0; k < 4; k++) {
    const t = (k / 4) * Math.PI * 2;
    const side = t + Math.PI / 4;
    const tip: Vec = [Math.cos(t) * 2.6, Math.sin(t) * 2.6, 0];
    b.tri(
      [0, 0, 0],
      tip,
      [Math.cos(side) * 0.9, Math.sin(side) * 0.9, 0],
      "#d8dce8",
      true
    );
    b.tri(
      [0, 0, 0],
      [Math.cos(t - Math.PI / 4) * 0.9, Math.sin(t - Math.PI / 4) * 0.9, 0],
      tip,
      "#9aa0b0",
      true
    );
  }
}

function bolt(b: LowPolyBuilder) {
  b.prism([0, -3, 0], [0, 3, 0], 0.9, 0.9, 5, CYAN, CYAN);
  b.blob([0, 3, 0], 1.3, 1.3, WHITE, 0.05, true);
}

/** Une flaque : un disque sombre de rayon 1 (mise à l'échelle de la vraie) */
function slick(b: LowPolyBuilder) {
  const sides = 12;
  for (let k = 0; k < sides; k++) {
    const t0 = (k / sides) * Math.PI * 2;
    const t1 = ((k + 1) / sides) * Math.PI * 2;
    const r0 = 1 + Math.sin(k * 2.3) * 0.08;
    const r1 = 1 + Math.sin((k + 1) * 2.3) * 0.08;
    b.tri(
      [0, 0, 0],
      [Math.cos(t0) * r0, Math.sin(t0) * r0, 0],
      [Math.cos(t1) * r1, Math.sin(t1) * r1, 0],
      "#1e2228",
      true
    );
    b.tri(
      [0, 0, 0.01],
      [Math.cos(t0) * 0.45, Math.sin(t0) * 0.35 + 0.2, 0.01],
      [Math.cos(t1) * 0.45, Math.sin(t1) * 0.35 + 0.2, 0.01],
      "#4a3a6a",
      true
    );
  }
}

/** Une explosion : une étoile plate qui brille, de rayon 1 */
function blast(b: LowPolyBuilder) {
  const spikes = 10;
  for (let k = 0; k < spikes; k++) {
    const t0 = (k / spikes) * Math.PI * 2;
    const t1 = ((k + 0.5) / spikes) * Math.PI * 2;
    const t2 = ((k + 1) / spikes) * Math.PI * 2;
    const color = k % 2 ? GOLD : "#ff7a2a";
    b.tri(
      [0, 0, 0],
      [Math.cos(t0) * 0.5, Math.sin(t0) * 0.5, 0],
      [Math.cos(t1), Math.sin(t1), 0],
      color,
      true,
      true
    );
    b.tri(
      [0, 0, 0],
      [Math.cos(t1), Math.sin(t1), 0],
      [Math.cos(t2) * 0.5, Math.sin(t2) * 0.5, 0],
      color,
      true,
      true
    );
  }
  b.blob([0, 0, 0.4], 0.35, 0.35, WHITE, 0.05, true);
}

/** Le bouclier d'entraînement : un anneau électrique autour du kart (rayon 1) */
function shieldRing(b: LowPolyBuilder) {
  const segments = 16;
  for (let k = 0; k < segments; k++) {
    const t0 = (k / segments) * Math.PI * 2;
    const t1 = ((k + 1) / segments) * Math.PI * 2;
    const p = (t: number, w: number): Vec => [
      Math.cos(t),
      Math.sin(t),
      w + (k % 2 ? 0.1 : 0),
    ];
    b.tri(p(t0, 0), p(t1, 0), p(t1, 0.35), CYAN, true, true);
    b.tri(p(t0, 0), p(t1, 0.35), p(t0, 0.35), CYAN, true, true);
  }
}

interface Placed {
  mesh: Mesh;
  x: number;
  y: number;
  placed: boolean;
}

/** Les réserves de maillages d'un examen (combien de chaque, au plus) */
const POOLS = {
  posts: 10,
  movers: 6,
  crosses: 6,
  pursuers: 4,
  turrets: 3,
  missile: 4,
  rock: 4,
  shuriken: 8,
  bolt: 6,
  slicks: 9,
  blasts: 6,
};

export class HubSchool {
  readonly root = new Object3D();
  private readonly booth: Placed;
  private readonly instructor: Placed;
  private readonly posts: Mesh[];
  private readonly movers: Mesh[];
  private readonly crosses: Mesh[];
  private readonly pursuers: Mesh[];
  private readonly turrets: Mesh[];
  private readonly lamps: Mesh[];
  private readonly shots: Record<ExamShotKind, Mesh[]>;
  private readonly slicks: Mesh[];
  private readonly blasts: Mesh[];
  private readonly shield: Mesh;
  private frame = 0;

  constructor(
    parent: Object3D,
    private readonly material: MeshBasicMaterial,
    private readonly heightAt: HeightAt,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    const turn = (INSTRUCTOR.rotation * Math.PI) / 180 + Math.PI;
    this.booth = this.placed(booth, INSTRUCTOR.x, INSTRUCTOR.y, turn);
    // (elle derrière son comptoir)
    const [fx, fy] = forwardOf(INSTRUCTOR.rotation);
    this.instructor = this.placed(
      (b) => villagerModel(b, INSTRUCTOR_LOOK.colors),
      INSTRUCTOR.x - fx * 1.5,
      INSTRUCTOR.y - fy * 1.5,
      turn,
      NPC_SCALE
    );
    const pool = (count: number, draw: (b: LowPolyBuilder) => void) =>
      Array.from({ length: count }, () => this.mesh(draw));
    this.posts = pool(POOLS.posts, postTarget);
    this.movers = pool(POOLS.movers, (b) => pilotKart(b, WHITE, RED));
    this.crosses = pool(POOLS.crosses, cross);
    this.pursuers = pool(POOLS.pursuers, (b) =>
      pilotKart(b, "#3a3a44", "#c03030")
    );
    this.turrets = pool(POOLS.turrets, turret);
    this.lamps = pool(POOLS.turrets, lamp);
    this.shots = {
      missile: pool(POOLS.missile, missile),
      rock: pool(POOLS.rock, rock),
      shuriken: pool(POOLS.shuriken, shuriken),
      bolt: pool(POOLS.bolt, bolt),
    };
    this.slicks = pool(POOLS.slicks, slick);
    this.blasts = pool(POOLS.blasts, blast);
    this.shield = this.mesh(shieldRing);
    parent.add(this.root);
    void this.fetchKarts();
  }

  /** Les vrais karts à la place des simples (village/champion-karts.ts) */
  private async fetchKarts() {
    for (const [meshes, body, dark, hat] of [
      [this.movers, WHITE, "#c8ccd4", RED],
      [this.pursuers, "#3a3a44", "#26262e", "#c03030"],
    ] as const) {
      const parts = await loadKart(mountOf(""), { body, dark, hat }, "robot");
      for (const mesh of parts ? meshes : []) {
        mesh.geometry = parts!.whole;
      }
    }
  }

  /** Leurs ombres au sol (hub-shadows.ts : setFixed) : la guérite et l'instructrice */
  shadowCasters(): FixedCaster[] {
    return [this.booth, this.instructor].map(({ mesh, x, y }) => ({
      geometry: mesh.geometry,
      x,
      y,
      rotation: mesh.rotation.z,
      scale: mesh.scale.x,
    }));
  }

  /** Un modèle fixe de l'île (devant +y local), posé sur le relief une fois chargé */
  private placed(
    draw: (b: LowPolyBuilder) => void,
    x: number,
    y: number,
    turn: number,
    scale = 1
  ): Placed {
    const mesh = this.mesh(draw);
    mesh.scale.setScalar(scale);
    mesh.rotation.z = turn;
    mesh.position.set(x, -y, 0);
    mesh.frustumCulled = true;
    return { mesh, x, y, placed: false };
  }

  /** Un maillage du matériau des défis, caché */
  private mesh(draw: (b: LowPolyBuilder) => void): Mesh {
    const b = new LowPolyBuilder(() => 0, 13);
    b.albedo = true;
    draw(b);
    const mesh = b.mesh() ?? new Mesh();
    (mesh.material as MeshBasicMaterial).dispose?.();
    mesh.material = this.material;
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Un maillage posé là (px de la carte), `lift` au-dessus du sol, tourné de `turn` */
  private put(mesh: Mesh, x: number, y: number, lift: number, turn = 0) {
    mesh.visible = true;
    mesh.position.set(x, -y, this.heightAt(x, y) + lift);
    mesh.rotation.z = turn;
  }

  /** Les maillages d'une réserve : les `count` premiers montrés par `each`, les autres cachés */
  private fill<T>(
    meshes: Mesh[],
    items: readonly T[],
    each: (mesh: Mesh, item: T) => void
  ) {
    meshes.forEach((mesh, i) => {
      const item = items[i];
      if (item === undefined) {
        mesh.visible = false;
      } else {
        each(mesh, item);
      }
    });
  }

  /**
   * Une image : la guérite près du kart ; pendant un examen, ses cibles et ses tirs
   * (`exam`), le bouclier autour du kart
   */
  update(now: number, kartX: number, kartY: number, exam: ExamView | null) {
    const check = this.frame++ % 20 === 0;
    for (const placed of [this.booth, this.instructor]) {
      const near = Math.hypot(placed.x - kartX, placed.y - kartY) < SEEN;
      if (near && !placed.placed && check && this.loaded(placed.x, placed.y)) {
        placed.mesh.position.z = this.heightAt(placed.x, placed.y);
        placed.placed = true;
      }
      placed.mesh.visible = near && placed.placed;
    }
    const kartTurn = (rotation: number) => (rotation * Math.PI) / 180 + Math.PI;
    const facing = kartTurn(SCHOOL_SITE.rotation);
    this.fill(this.posts, exam?.posts.filter((p) => !p.down) ?? [], (mesh, p) =>
      this.put(mesh, p.x, p.y, -0.3, facing)
    );
    this.fill(
      this.movers,
      exam?.movers.filter((m) => !m.down) ?? [],
      (mesh, m) => this.put(mesh, m.x, m.y, 0.4, kartTurn(m.rotation))
    );
    this.fill(
      this.crosses,
      exam?.crosses.filter((c) => !c.down) ?? [],
      (mesh, c) => this.put(mesh, c.x, c.y, 0, 0)
    );
    this.fill(
      this.pursuers,
      exam?.pursuers.filter((p) => p.state === "run") ?? [],
      (mesh, p) => this.put(mesh, p.x, p.y, 0.4, kartTurn(p.rotation))
    );
    const turrets = exam?.turrets ?? [];
    this.fill(this.turrets, turrets, (mesh, t) => {
      // (tournée vers le kart)
      this.put(
        mesh,
        t.x,
        t.y,
        -0.5,
        kartTurn(rotationOf(kartX - t.x, kartY - t.y))
      );
    });
    this.fill(this.lamps, turrets, (mesh, t) => {
      if (t.charge <= 0) {
        mesh.visible = false;
        return;
      }
      this.put(mesh, t.x, t.y, 9 + Math.sin(now / 60) * 0.3);
      mesh.scale.setScalar(0.4 + t.charge);
    });
    for (const kind of Object.keys(this.shots) as ExamShotKind[]) {
      this.fill(
        this.shots[kind],
        exam?.shots.filter((s) => s.kind === kind) ?? [],
        (mesh, s) => {
          this.put(mesh, s.x, s.y, s.z, kartTurn(s.rotation));
          if (kind === "shuriken" || kind === "rock") {
            mesh.rotation.z = now / 60;
          }
        }
      );
    }
    this.fill(this.slicks, exam?.slicks ?? [], (mesh, s) => {
      this.put(mesh, s.x, s.y, 0.35);
      mesh.scale.setScalar(s.r);
    });
    this.fill(this.blasts, exam?.blasts ?? [], (mesh, b) => {
      this.put(mesh, b.x, b.y, 1 + b.age * 3, b.age * 2);
      mesh.scale.setScalar(Math.max(0.5, b.r * (0.4 + 0.6 * b.age)));
    });
    const shield = this.shield;
    if (exam && exam.shield > 0) {
      this.put(shield, kartX, kartY, 0.8, now / 200);
      shield.scale.set(7, 7, 6);
    } else {
      shield.visible = false;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
      }
    });
  }
}

/** Les points du décor du stand (son milieu, le sol à sonder) */
export function schoolPoints(): { x: number; y: number }[] {
  return [
    siteAt(-SCHOOL_SITE.radius, 0),
    ...WEAPONS.map((w) => padOf(w)),
    siteAt(SCHOOL_SITE.radius, 0),
    siteAt(0, SCHOOL_SITE.radius),
    siteAt(0, -SCHOOL_SITE.radius),
  ];
}

/** L'instructrice comme personnage qui parle (hub-talk.ts) */
export function schoolNpcs(): IslandNpc[] {
  const [fx, fy] = forwardOf(INSTRUCTOR.rotation);
  return [
    {
      id: "school-instructor",
      name: INSTRUCTOR_LOOK.name,
      nameEn: INSTRUCTOR_LOOK.nameEn,
      x: INSTRUCTOR.x,
      y: INSTRUCTOR.y,
      head: VILLAGER.top * NPC_SCALE,
      view: [INSTRUCTOR.x + fx * 30, INSTRUCTOR.y + fy * 30],
      lines: INSTRUCTOR_LOOK.lines,
      linesEn: INSTRUCTOR_LOOK.linesEn,
    },
  ];
}
