import {
  type Challenge,
  championReference,
  referenceOf,
} from "./challenge-catalog";
import {
  ChaseRules,
  CollectRules,
  DeliveryRules,
  DuelRules,
  EscapeRules,
  NightRules,
  PrecisionRules,
  RingsRules,
  ThemeRules,
} from "./theme-rules";
import { ExamRules } from "../school/exam-rules";
import type { WeaponBoost } from "../school/weapon-school";
import { fairRules } from "../prelude/fair-rules";
import { airRules } from "../airport/air-rules";
import { balloonRules } from "../balloons/balloon-rules";
import { bayouRules } from "../bayou/bayou-rules";
import { starRules } from "../meteorite/star-rules";

/**
 * Les règles d'un défi thématique (theme-rules.ts) ou d'un examen de l'école des armes
 * (school/exam-rules.ts : avec les armes améliorées par les permis, `boost`) pour une
 * partie ; null : aucun
 */
export function themeRules(
  challenge: Challenge,
  boost?: WeaponBoost
): ThemeRules | null {
  if (challenge.exam) {
    return new ExamRules(challenge.exam, boost);
  }
  if (challenge.fair && "run" in challenge.fair) {
    return fairRules(challenge.fair.run);
  }
  if (challenge.star) {
    return starRules(challenge);
  }
  if (challenge.bayou) {
    return bayouRules(challenge);
  }
  if (challenge.balloon) {
    return balloonRules(challenge);
  }
  if (challenge.air) {
    return airRules(challenge);
  }
  const theme = challenge.theme;
  if (!theme) {
    return null;
  }
  const { course, entry } = theme;
  const route = course.route;
  const reference = route ? referenceOf(course.id, route.length) : 0;
  switch (course.family) {
    case "duel":
      return route
        ? new DuelRules(
            route,
            entry.pace,
            course.grip,
            championReference(challenge.region, course.id, route.length)
          )
        : null;
    case "chase":
      return route
        ? new ChaseRules(route, entry.pace, course.grip, reference)
        : null;
    case "escape":
      return route ? new EscapeRules(route, course.grip, reference) : null;
    case "delivery":
      return route ? new DeliveryRules(route, challenge.window) : null;
    case "night":
      return route ? new NightRules(route, challenge.window) : null;
    case "rings":
      return new RingsRules(course.rings ?? [], challenge.window);
    case "precision":
      return new PrecisionRules(course.pads ?? [], challenge.window);
    case "collect":
      return new CollectRules(course.items ?? [], challenge.window);
  }
}

/** La nuit sur l'île : de 20 h à 6 h (un parcours de nuit ne s'ouvre qu'alors) */
export function isNight(hour: number): boolean {
  return hour >= 20 || hour < 6;
}

/** Un défi qui ne s'ouvre pas maintenant : sa raison (une clé i18n), null : ouvert */
export function closedReason(
  challenge: Challenge,
  hour: number
): "th.night.closed" | null {
  return challenge.theme?.entry.mood === "night" && !isNight(hour)
    ? "th.night.closed"
    : null;
}
