import type { Racer } from "../../models/racer";
import { SHRINK_FITS, TINY_WORLD as S } from "../progression/shrink";

/**
 * CHAPEAU-BAS, le village du petit peuple, caché sous un grand champignon des forêts du
 * nord : une place ronde ceinte d'un rempart de mousse, un seul passage, trop bas pour un
 * kart à sa taille. Le village entier est un lieu étroit : on n'y regrandit pas
 * (`inside`, `room`). En données posées sur l'île, sans la régénérer.
 *
 * Son repère : `u` en travers, `v` vers le fond, depuis le pied du champignon, posé sur
 * l'île à l'échelle TINY_WORLD (shrink.ts) ; `way`
 * (degrés) est le cap de qui entre. Le sol reste celui de l'île (`base` penché de `tilt`,
 * mesurés sur elle). Ici les mesures et les murs ; le dessin : tiny-village-models.ts.
 */

export const TINY_VILLAGE = {
  id: "chapeau-bas",
  name: "Chapeau-Bas",
  nameEn: "Chapeau-Bas",
  biome: "forest",
  x: 11_480,
  y: 7220,
  way: 200,
  base: 71.57,
  tilt: [0.000_04, 0.0012] as readonly [number, number],
  /** La place, puis le dehors du rempart */
  inner: 56,
  outer: 70,
  /** Le passage : sa demi-largeur, sa hauteur */
  gate: 4.6,
  gateTall: 7,
  /** Le chapeau : son bord, la hauteur de ce bord, son bombé */
  cap: 86,
  brim: 30,
  dome: 24,
} as const;

export type TinyHouseKind =
  "pied" | "champignon" | "gland" | "coquille" | "mairie" | "puits";

/**
 * Ce qui arrête un petit kart sur la place : des ronds, adossés au rempart (pas de recoin
 * où se coincer) ou largement contournés
 */
export interface TinyHouse {
  kind: TinyHouseKind;
  u: number;
  v: number;
  r: number;
  /** Sa couleur, sa porte tournée vers le milieu */
  color: string;
}

export const TINY_HOUSES: readonly TinyHouse[] = [
  { kind: "pied", u: 0, v: 6, r: 10, color: "#efe0c2" },
  { kind: "champignon", u: -40, v: -30, r: 10, color: "#e0a23c" },
  { kind: "gland", u: -50, v: 7, r: 9.5, color: "#b9803f" },
  { kind: "coquille", u: -33, v: 38, r: 10.5, color: "#e6b98a" },
  { kind: "mairie", u: 0, v: 37, r: 9, color: "#b8433a" },
  { kind: "gland", u: 34, v: 37, r: 9.5, color: "#a56d35" },
  { kind: "coquille", u: 50, v: 9, r: 10, color: "#c9d0a4" },
  { kind: "champignon", u: 40, v: -30, r: 9.5, color: "#7d8fd0" },
  { kind: "puits", u: -14, v: -17, r: 4, color: "#8f8a80" },
];

/** Le trésor : derrière la mairie, contre le rempart */
export const TINY_TREASURE = {
  u: 0,
  v: 53,
  coins: 120,
  name: "Le bouton d'or de Chapeau-Bas",
} as const;
const TREASURE_REACH = 6;

type Place = { x: number; y: number; way: number };

/** Un point de l'île dans le repère d'un lieu */
export function toPlace(place: Place, x: number, y: number) {
  const a = (place.way * Math.PI) / 180;
  const dx = (x - place.x) / S;
  const dy = (y - place.y) / S;
  return {
    u: dx * Math.cos(a) - dy * Math.sin(a),
    v: dx * Math.sin(a) + dy * Math.cos(a),
  };
}

/** L'inverse : un point du lieu sur l'île */
export function fromPlace(place: Place, u: number, v: number) {
  const a = (place.way * Math.PI) / 180;
  return {
    x: place.x + (u * Math.cos(a) + v * Math.sin(a)) * S,
    y: place.y + (v * Math.cos(a) - u * Math.sin(a)) * S,
  };
}

const V = TINY_VILLAGE;

export const inVillage = (x: number, y: number) => toPlace(V, x, y);
export const fromVillage = (u: number, v: number) => fromPlace(V, u, v);
/** Son sol (la hauteur du monde) : `tilt` suit la carte, pas son repère */
export const villageFloor = (x: number, y: number): number =>
  V.base + V.tilt[0] * (x - V.x) + V.tilt[1] * (y - V.y);
/** Le bombé du chapeau à `r` de son milieu, dans son repère ; sa hauteur sur l'île */
export const capRise = (r: number): number =>
  V.brim + V.dome * (1 - (r / V.cap) ** 2);
export const capTop = (r: number): number => V.base + capRise(r) * S;
/** Sous le bord du chapeau (la hauteur du monde) */
const UNDER = V.base + (V.brim - 3) * S;

/** Un kart un peu sous le chapeau s'y pose encore (px) */
const TOP_CATCH = 3 * S;
/** Le gabarit d'un kart à sa taille devant le rempart ; le petit frôle les murs */
const KART_SPAN = 2.5 / S;
export const TINY_INSET = 1.2;
/** Pour regrandir : dehors d'autant */
const ROOM = 3 / S;

/** L'aide à l'entrée : devant le passage, vers son axe */
const AIM = { ahead: 20, wide: 9, pull: 0.45 };

/** Dans le passage du rempart (son axe à u = 0, du dehors à la place) */
const inGate = (u: number, v: number, inset: number) =>
  v < 0 && Math.abs(u) <= V.gate - inset;

/**
 * De combien (u, v) est enfoncé dans un mur du village gonflé de `margin`
 * (négatif ou nul : libre, sur la place, dans le passage ou dehors)
 */
export function wallDepth(u: number, v: number, margin: number): number {
  const r = Math.hypot(u, v);
  let deep = Math.min(r - (V.inner - margin), V.outer + margin - r);
  if (deep > 0 && inGate(u, v, margin)) {
    deep = 0;
  }
  for (const one of TINY_HOUSES) {
    deep = Math.max(deep, one.r + margin - Math.hypot(u - one.u, v - one.v));
  }
  return deep;
}

export class TinyVillage {
  /** Sous le chapeau ou au-dessus : loin, rien à faire */
  private near(x: number, y: number): boolean {
    return Math.abs(x - V.x) < 120 && Math.abs(y - V.y) < 120;
  }

  /** Le dessus du chapeau, pour qui est à sa hauteur (NaN : le sol de l'île) */
  at(x: number, y: number, level: number): number {
    if (!this.near(x, y)) {
      return Number.NaN;
    }
    const r = Math.hypot(x - V.x, y - V.y) / S;
    return r <= V.cap && level >= capTop(r) - TOP_CATCH
      ? capTop(r)
      : Number.NaN;
  }

  /** Le kart ne peut pas aller là */
  blocks(racer: Racer, x: number, y: number): boolean {
    if (!this.near(x, y)) {
      return false;
    }
    const r = Math.hypot(x - V.x, y - V.y) / S;
    if (r > V.cap || racer.h >= capTop(r) - TOP_CATCH) {
      return false;
    }
    const was = Math.hypot(racer.x - V.x, racer.y - V.y) / S;
    // (en l'air, sous le dessus du chapeau : contre son bord, puis il tombe)
    if (racer.h > UNDER) {
      return r < was;
    }
    const size = racer.size ?? 1;
    const to = inVillage(x, y);
    const from = inVillage(racer.x, racer.y);
    const within = was < V.outer && wallDepth(from.u, from.v, TINY_INSET) <= 0;
    if (size > SHRINK_FITS && !within) {
      // (trop grand : le village entier est plein pour lui ; déjà dedans, il en sort)
      const past = V.outer + KART_SPAN * size;
      return r < past && (was >= past || r < was);
    }
    const deep = wallDepth(to.u, to.v, TINY_INSET);
    if (deep <= 0) {
      return false;
    }
    // (posé dans un mur : il en sort toujours, vers la place ou au plus court)
    const start = wallDepth(from.u, from.v, TINY_INSET);
    return start <= 0 || (deep >= start && r >= was);
  }

  /** Dans le village (son passage compris) : un lieu étroit, tout entier */
  inside(x: number, y: number, h: number): boolean {
    if (!this.near(x, y) || h > UNDER) {
      return false;
    }
    const { u, v } = inVillage(x, y);
    return Math.hypot(u, v) < V.outer - 1;
  }

  /** La place de regrandir */
  room(x: number, y: number, h: number): boolean {
    if (!this.near(x, y)) {
      return true;
    }
    const r = Math.hypot(x - V.x, y - V.y) / S;
    return h >= capTop(r) - TOP_CATCH || r >= V.outer + ROOM;
  }

  /** Devant le passage, trop grand pour entrer */
  refused(racer: Racer): boolean {
    if (
      !this.near(racer.x, racer.y) ||
      racer.airborne ||
      (racer.size ?? 1) <= SHRINK_FITS
    ) {
      return false;
    }
    const { u, v } = inVillage(racer.x, racer.y);
    return (
      Math.abs(u) < 5 / S &&
      v < 0 &&
      v > -V.outer - 10 / S &&
      racer.h < V.base + 15 * S
    );
  }

  /** Le petit kart qui vise le passage, ramené doucement dans son axe (px, sur l'île) */
  aim(racer: Racer): { dx: number; dy: number } | null {
    if (
      !this.near(racer.x, racer.y) ||
      (racer.size ?? 1) > SHRINK_FITS ||
      racer.speed <= 0
    ) {
      return null;
    }
    const { u, v } = inVillage(racer.x, racer.y);
    // (dans les deux sens : on ressort par le même passage)
    const along = Math.cos(((racer.rotation - V.way) * Math.PI) / 180);
    const [from, to] =
      along > 0
        ? [-V.outer - AIM.ahead, -V.inner]
        : [-V.outer, -V.inner + AIM.ahead * 0.6];
    if (v < from || v > to || Math.abs(u) > AIM.wide || Math.abs(along) < 0.7) {
      return null;
    }
    const push = Math.max(-AIM.pull, Math.min(AIM.pull, -u)) * S;
    const a = (V.way * Math.PI) / 180;
    return { dx: push * Math.cos(a), dy: -push * Math.sin(a) };
  }

  /** Le trésor à portée */
  treasureAt(racer: Racer): boolean {
    if (!this.inside(racer.x, racer.y, racer.h)) {
      return false;
    }
    const { u, v } = inVillage(racer.x, racer.y);
    return (
      Math.hypot(u - TINY_TREASURE.u, v - TINY_TREASURE.v) < TREASURE_REACH
    );
  }

  /**
   * La caméra (`eye`, dans la scène : y vers le nord) ramenée vers le kart, jamais dans
   * une maison ni dans le rempart, ni au-dessus de la voûte du passage
   */
  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    if (!this.near(kart.x, kart.y) || kart.h > UNDER) {
      return;
    }
    const a = inVillage(kart.x, kart.y);
    const b = inVillage(eye.x, -eye.y);
    let t = 0;
    while (
      t < 1 &&
      wallDepth(
        a.u + (b.u - a.u) * (t + 0.1),
        a.v + (b.v - a.v) * (t + 0.1),
        0.7
      ) <= 0
    ) {
      t += 0.1;
    }
    t = Math.min(1, t);
    const at = fromVillage(a.u + (b.u - a.u) * t, a.v + (b.v - a.v) * t);
    eye.x = at.x;
    eye.y = -at.y;
    const e = inVillage(at.x, at.y);
    const r = Math.hypot(e.u, e.v);
    if (inGate(e.u, e.v, 0) && r > V.inner - 1 && r < V.outer + 1) {
      eye.z = Math.min(
        eye.z,
        villageFloor(at.x, at.y) + (V.gateTall - 0.6) * S
      );
    }
  }
}
