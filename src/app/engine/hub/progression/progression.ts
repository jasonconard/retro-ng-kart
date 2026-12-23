import type { CarnetRegionId } from "../carnet/carnet-catalog";

/**
 * La progression de l'île (étape 2 des défis, 2026-12-22) : les SCEAUX, les paliers
 * qu'ils ouvrent, les relais des zones. Des données et des fonctions pures ;
 * progression.service.ts les tient à jour depuis les médailles et les boss.
 *
 * SCEAUX ET PIÈCES — deux choses différentes :
 * - les PIÈCES (challenge.service.ts) restent la monnaie : gagnées aux médailles
 *   (20/40/80), aux courses, aux boss ; elles achètent les couleurs du garage
 *   (COSMETICS) et s'achèteront d'autres choses ; elles se dépensent ;
 * - les SCEAUX marquent la PROGRESSION : gagnés seulement par les médailles (tous les
 *   défis : socle, thèmes, carnet), les boss battus (et plus tard les animaux rares) ;
 *   leur TOTAL GAGNÉ ouvre les grands paliers (passages et régions, pilotes et
 *   véhicules par paliers) et ne baisse jamais ; une partie peut s'ÉCHANGER au garage
 *   (pièces, peintures, tenues : SEAL_EXCHANGES), ce qui baisse le SOLDE, jamais le
 *   total gagné (un palier ouvert le reste).
 *
 * Les sceaux se calculent depuis la sauvegarde (médailles, boss) : une sauvegarde
 * d'avant les a tout de suite, rien à convertir. Seuls les échanges sont gardés.
 */

/**
 * Le barème des sceaux : par médaille d'un défi (bronze 1, argent +1, or +1 : 3 pour
 * l'or), par boss battu, par animal rare trouvé (prévu, pas encore de source)
 */
export const SEALS = {
  medal: [0, 1, 2, 3] as const,
  boss: 5,
  rare: 2,
  /** Un secret d'îlot (islets/islets.ts) */
  islet: 2,
};

/** Les sceaux d'un ensemble de médailles (0 à 3 chacune) et de boss battus */
export function sealsEarned(
  medals: Readonly<Record<string, number>>,
  bossesBeaten: number,
  raresFound = 0,
  isletsFound = 0
): number {
  let seals = 0;
  for (const medal of Object.values(medals)) {
    seals += SEALS.medal[Math.max(0, Math.min(3, medal))] ?? 0;
  }
  return (
    seals +
    SEALS.boss * bossesBeaten +
    SEALS.rare * raresFound +
    SEALS.islet * isletsFound
  );
}

/** Ce qu'ouvre un palier de sceaux */
export type MilestoneKind = "etape" | "pilote" | "vehicule";

export interface SealMilestone {
  id: string;
  kind: MilestoneKind;
  /** Le total de sceaux gagnés qui l'ouvre */
  seals: number;
  name: string;
  nameEn: string;
}

/**
 * Les paliers (le joueur, 2026-12-22 : les sceaux ouvrent les grandes étapes, les
 * pilotes et les véhicules par paliers). Les données seulement : ce qu'ils ouvrent
 * vraiment (le passage vers le vaisseau, les pilotes) se branchera ensuite sur
 * `milestoneOpen`.
 */
export const SEAL_MILESTONES: readonly SealMilestone[] = [
  {
    id: "pilotes-1",
    kind: "pilote",
    seals: 15,
    name: "Pilotes · 1er palier",
    nameEn: "Drivers · tier 1",
  },
  {
    id: "vehicules-1",
    kind: "vehicule",
    seals: 25,
    name: "Véhicules · 1er palier",
    nameEn: "Vehicles · tier 1",
  },
  {
    id: "vaisseau-alien",
    kind: "etape",
    seals: 40,
    name: "Le vaisseau alien",
    nameEn: "The alien ship",
  },
  {
    id: "pilotes-2",
    kind: "pilote",
    seals: 60,
    name: "Pilotes · 2e palier",
    nameEn: "Drivers · tier 2",
  },
  {
    id: "vehicules-2",
    kind: "vehicule",
    seals: 80,
    name: "Véhicules · 2e palier",
    nameEn: "Vehicles · tier 2",
  },
  {
    id: "station-orbitale",
    kind: "etape",
    seals: 110,
    name: "La station orbitale",
    nameEn: "The orbital station",
  },
  {
    id: "pilotes-3",
    kind: "pilote",
    seals: 150,
    name: "Pilotes · 3e palier",
    nameEn: "Drivers · tier 3",
  },
];

/** Un palier ouvert avec ce total de sceaux gagnés */
export function milestoneOpen(
  milestone: SealMilestone,
  earned: number
): boolean {
  return earned >= milestone.seals;
}

/** Le prochain palier à ouvrir (null : tous ouverts) */
export function nextMilestone(earned: number): SealMilestone | null {
  return SEAL_MILESTONES.find((m) => !milestoneOpen(m, earned)) ?? null;
}

/** Ce qu'on échange au garage contre des sceaux */
export type ExchangeKind = "piece" | "peinture" | "tenue";

export interface SealExchange {
  id: string;
  kind: ExchangeKind;
  price: number;
  name: string;
  nameEn: string;
}

/**
 * Les échanges du garage (données et API : `ProgressionService.exchange` ; leur effet
 * dans le garage reste à construire)
 */
export const SEAL_EXCHANGES: readonly SealExchange[] = [
  {
    id: "peinture-aurore",
    kind: "peinture",
    price: 10,
    name: "Peinture aurore",
    nameEn: "Aurora paint",
  },
  {
    id: "tenue-explorateur",
    kind: "tenue",
    price: 15,
    name: "Tenue d'explorateur",
    nameEn: "Explorer outfit",
  },
  {
    id: "piece-amortisseurs",
    kind: "piece",
    price: 20,
    name: "Amortisseurs renforcés",
    nameEn: "Reinforced shocks",
  },
];

/**
 * Le solde de sceaux : le total gagné moins les échanges faits (jamais négatif : un
 * échange d'une sauvegarde importée plus riche ne fait pas de dette)
 */
export function sealBalance(
  earned: number,
  exchanged: readonly string[]
): number {
  const spent = exchanged.reduce(
    (sum, id) => sum + (SEAL_EXCHANGES.find((e) => e.id === id)?.price ?? 0),
    0
  );
  return Math.max(0, earned - spent);
}

/**
 * LES RELAIS (téléporteurs) : un par zone, ouvert quand ses trois défis du SOCLE ont
 * le bronze — la règle qui réveille son boss (boss-catalog.ts bossUnlocked), la même
 * pour toutes les zones, avec ou sans boss : la zone « réussie ». Un relais ouvert :
 * le voyage rapide vers lui (le carnet, Défis) ; son cristal s'allume sur l'île.
 * (Le voyage rapide vers les lieux trouvés et les départs des défis reste libre comme
 * avant : les relais prendront le relais après le prélude, si le joueur le veut.)
 */
export function relayOpen(
  zone: CarnetRegionId,
  medals: Readonly<Record<string, number>>,
  baseChallenges: (zone: CarnetRegionId) => readonly { id: string }[]
): boolean {
  const list = baseChallenges(zone);
  return list.length > 0 && list.every((c) => (medals[c.id] ?? 0) >= 1);
}
