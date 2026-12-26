import type { Racer } from "../models/racer";

/**
 * Les TALENTS des pilotes (menu/catalog.ts, TALENTS : ce que le garage en dit), leurs
 * règles pures : un petit coup de pouce chacun, qu'on sent sans qu'il décide d'une course
 * (mesuré : hub/race/talents-bench.spec.ts). Pour tout le monde : le joueur, les amis en
 * ligne, les adversaires de l'ordinateur.
 *
 * Tout se lit sur l'identifiant du pilote, que chaque joueur en ligne connaît déjà
 * (la grille de la course) : chaque machine arrive seule au même résultat, sans rien de
 * plus dans le protocole. Un pilote inconnu n'a pas de talent.
 *
 * Deux talents vivent ailleurs, avec ce qu'ils touchent : DJ Néon (start-gauge.ts,
 * greenCalm) et le Capitaine fantôme (hub/progression/spectral.ts, lanternReach).
 */

/** Ce qu'il faut d'un kart : son pilote */
export interface TalentKart {
  driver?: { id?: string } | null;
}

const is = (kart: TalentKart, id: string) => kart.driver?.id === id;

// ---- Dark Bald, « Côté obscur » : il ralentit un peu les karts tout proches ----

/** Jusqu'où porte son ombre (px) ; un autre étage de la piste n'y est pas */
export const SHADE_REACH = 45;
/** La vitesse de pointe d'un kart dans son ombre (sa part de la sienne) */
export const SHADE_PACE = 0.94;

/** `by`, à (dx, dy) px de lui, tient-il ce kart dans son ombre ? */
export function shadesAt(
  by: TalentKart,
  dx: number,
  dy: number,
  racer: TalentKart
): boolean {
  return (
    is(by, "dark-bald") &&
    !is(racer, "dark-bald") &&
    Math.hypot(dx, dy) < SHADE_REACH
  );
}

/** Un kart dans l'ombre d'un Dark Bald (`apart` : sur un autre étage de la piste) */
export function shaded(
  racer: Racer,
  racers: readonly Racer[],
  apart?: (a: Racer, b: Racer) => boolean
): boolean {
  for (const other of racers) {
    if (
      other !== racer &&
      other.fallStart < 0 &&
      shadesAt(other, other.x - racer.x, other.y - racer.y, racer) &&
      !apart?.(racer, other)
    ) {
      return true;
    }
  }
  return false;
}

// ---- Luna Star, « Étoile filante » : plus rapide la nuit, et là où le soleil n'entre pas ----

/**
 * Sa vitesse de pointe sous les étoiles (sa part de la sienne) : un point de plus en
 * Vitesse. À 1.03, elle gagnait deux fois plus de courses la nuit (31 % au lieu de 16)
 */
export const STAR_PACE = 1.015;
/** La nuit de l'île (0..1) à partir de laquelle elle file */
export const STAR_NIGHT = 0.5;

/** Le talent de ce kart se lit au ciel (sinon, inutile de regarder s'il fait noir) */
export const followsStars = (kart: TalentKart) => is(kart, "luna-star");

// ---- Les deux ensemble : l'allure d'un kart, à chaque pas de la physique ----

/** Son allure change en douceur : cette part de l'écart à chaque pas */
const PACE_EASE = 0.05;

/** L'allure que ses talents, et ceux des autres, donnent à un kart (1 : la sienne) */
export function talentPace(
  racer: TalentKart,
  inShade: boolean,
  starlit: boolean
): number {
  return (
    (inShade ? SHADE_PACE : 1) *
    (starlit && followsStars(racer) ? STAR_PACE : 1)
  );
}

/**
 * Un pas : l'allure de chaque kart (`Racer.aura`, lue par topSpeed et getCarMaxSpeed)
 * va vers celle des talents. `starlit` : il fait noir là où est ce kart
 */
export function stepTalents(
  racers: readonly Racer[],
  starlit?: (racer: Racer) => boolean,
  apart?: (a: Racer, b: Racer) => boolean
) {
  for (const racer of racers) {
    const dark = followsStars(racer) && (starlit?.(racer) ?? false);
    easeAura(racer, talentPace(racer, shaded(racer, racers, apart), dark));
  }
}

/** L'allure d'un kart, un pas de plus vers `pace` */
export function easeAura(racer: Racer, pace: number) {
  const was = racer.aura ?? 1;
  const next = was + (pace - was) * PACE_EASE;
  racer.aura = Math.abs(next - pace) < 1e-4 ? pace : next;
}

// ---- Loki, « Cœur de viking », et Rex, « Rugissement » : les chocs ----

/** Ce que Loki prend d'un choc : la poussée, la vitesse perdue */
export const VIKING_SHOCK = 0.65;
/** Rex pousse d'autant plus un kart plus léger que lui */
export const ROAR_PUSH = 1.35;

/** La part d'un choc que prend un kart (un autre kart, une onde de choc) */
export function shockTaken(racer: TalentKart): number {
  return is(racer, "loki") ? VIKING_SHOCK : 1;
}

/** La poussée que `racer` reçoit de `by` : celle d'un choc, fois ça */
export function bumpTaken(
  racer: TalentKart,
  mass: number,
  by: TalentKart,
  byMass: number
): number {
  const roar = is(by, "rex-rumble") && mass < byMass ? ROAR_PUSH : 1;
  return shockTaken(racer) * roar;
}

// ---- Tooney, « Rebond toon » : il repart plus vite après une chute (l'eau, le vide) ----

/** Reposé sur la route : un élan, comme un petit turbo */
export const SPLASH_BOOST = { boost: 1.4, time: 1500 } as const;

/** L'élan d'un kart tout juste repêché ; null : aucun */
export function splashBoost(
  racer: TalentKart
): { boost: number; time: number } | null {
  return is(racer, "tooney") ? SPLASH_BOOST : null;
}

// ---- Hat Trick, « Tour de passe-passe » : l'objet utilisé lui reste parfois ----

/** Une fois sur six */
export const KEEP_CHANCE = 1 / 6;

export const mayKeepItem = (racer: TalentKart) => is(racer, "hat-trick");

/**
 * L'objet que ce kart vient de finir lui reste-t-il dans la main ? Jamais deux fois le
 * même (`kept` : il l'a déjà gardé). `random` : tiré pour lui seul
 */
export function keepsItem(
  racer: TalentKart,
  kept: boolean,
  random: () => number = Math.random
): boolean {
  return mayKeepItem(racer) && !kept && random() < KEEP_CHANCE;
}

// ---- Turbo Tina, « Départ canon » : un meilleur départ ----

/** Ses turbos du départ durent d'autant plus */
export const CANNON_TIME = 1.3;
/** Même un départ ordinaire lui donne un petit élan */
export const CANNON_START = { boost: 1.3, time: 700 } as const;

/** Le turbo d'un départ (`turbo` : celui de sa jauge ; null : un départ ordinaire) */
export function startBoost(
  racer: TalentKart,
  turbo: { boost: number; time: number } | null
): { boost: number; time: number } | null {
  if (!is(racer, "turbo-tina")) {
    return turbo;
  }
  return turbo
    ? { boost: turbo.boost, time: turbo.time * CANNON_TIME }
    : CANNON_START;
}

// ---- Captain Bolt, « Paratonnerre » : la Foudre de guerre ne lui fait rien ----

export const lightningProof = (racer: TalentKart) => is(racer, "captain-bolt");

// ---- Nonna Nitro, « Recette secrète » : son bouclier tient plus longtemps ----

export const RECIPE_TIME = 1.3;

/** Le temps d'un objet de défense, fois ça */
export function shieldTime(racer: TalentKart): number {
  return is(racer, "nonna-nitro") ? RECIPE_TIME : 1;
}

// ---- Ninja Drift, « Ombre » : ses mini-turbos chargent plus vite ----

export const SHADOW_CHARGE = 0.87;

/** Le temps de charge d'un mini-turbo (bleu, rouge), fois ça */
export function driftCharge(racer: TalentKart): number {
  return is(racer, "ninja-drift") ? SHADOW_CHARGE : 1;
}

// ---- Chef Pepper, « Piment » : le boost d'un objet dure plus longtemps ----

export const CHILI_TIME = 1.2;

/** Le temps du boost d'un objet, fois ça */
export function boostTime(racer: TalentKart): number {
  return is(racer, "chef-pepper") ? CHILI_TIME : 1;
}

// ---- Punk Fox, « Riff » : il se remet plus vite d'un tête-à-queue ----

export const RIFF_SPIN = 0.8;

/** Le temps d'un tête-à-queue, d'un salto, fois ça */
export function spinShare(racer: TalentKart): number {
  return is(racer, "punk-fox") ? RIFF_SPIN : 1;
}
