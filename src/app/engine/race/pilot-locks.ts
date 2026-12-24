import { signal } from "@angular/core";
import { BossId, bossBeaten } from "../hub/boss/boss-catalog";
import { addHubDebug } from "../hub/hub-debug-views";

/**
 * Les pilotes à gagner : le boss à battre, et ce que le garage en dit. Tant qu'il est
 * fermé, un pilote n'est ni choisi au garage, ni tiré au sort, ni parmi les adversaires ;
 * celui d'un autre joueur, en ligne, se voit toujours.
 */
export interface PilotLock {
  boss: BossId;
  name: string;
  hint: { fr: string; en: string };
}

export const PILOT_LOCKS: Readonly<Record<string, PilotLock>> = {
  "capitaine-fantome": {
    boss: "capitaine",
    name: "Capitaine",
    hint: {
      fr: "Bats le Capitaine fantôme, sur la Grève aux Fantômes",
      en: "Beat the Ghost Captain, on the haunted shore",
    },
  },
  "dj-neon": {
    boss: "dj-neon",
    name: "DJ Néon",
    hint: {
      fr: "Bats DJ Néon, sur le Toit Néon",
      en: "Beat DJ Neon, on the Neon Roof",
    },
  },
};

/** `hubDebug.pilote()` : tous les pilotes ouverts jusqu'au rechargement ; `false` : non */
const debugOpen = signal(false);
addHubDebug("pilote", (on = true) => {
  debugOpen.set(on);
  return on
    ? "pilotes : tous ouverts, choisis au garage"
    : "pilotes : selon la partie";
});

export function pilotOpen(id: string): boolean {
  const lock = PILOT_LOCKS[id];
  return !lock || debugOpen() || bossBeaten(lock.boss);
}

/** Le pilote que donne un boss, sinon rien */
export function pilotOf(boss: string): { id: string; name: string } | null {
  const found = Object.entries(PILOT_LOCKS).find(([, l]) => l.boss === boss);
  return found ? { id: found[0], name: found[1].name } : null;
}

/** Ceux qu'on peut choisir ou rencontrer */
export function openPilots<T extends { id: string }>(all: readonly T[]): T[] {
  return all.filter((one) => pilotOpen(one.id));
}
