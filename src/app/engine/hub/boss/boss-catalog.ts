import { PowerId } from "../../models/power";
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { ZoneProgress } from "../notices/notice.service";

/**
 * The island's bosses: who they are, where they unlock, what they give, and the
 * player's health points in a fight. Pure data and rules (tested in
 * boss-catalog.spec.ts); the fight itself is hub-boss.ts, the Sand Serpent's moves
 * sand-serpent.ts, its arena tools/hub/boss_arenas.py (island.json's "bosses").
 */

export type BossId = "sand-serpent";

export interface BossInfo {
  id: BossId;
  name: string;
  /** The notebook's zone whose discoveries unlock it (carnet-catalog.ts) */
  zone: CarnetRegionId;
  /** Coins given at its first defeat */
  coins: number;
  /** The success told at its first defeat (« Dompteur des sables ») */
  success: string;
  /** What its fight's item boxes give, each with its weight */
  powers: readonly { power: PowerId; weight: number }[];
}

/** A boss's arena unlocks once this share of its zone is found (places + animals) */
export const BOSS_UNLOCK_SHARE = 0.8;

export const BOSSES: readonly BossInfo[] = [
  {
    id: "sand-serpent",
    name: "Serpent des sables",
    zone: "desert",
    coins: 250,
    success: "Dompteur des sables",
    // (the missile homes in on the serpent out of the sand; the rock bursts on it)
    powers: [
      { power: "missile", weight: 45 },
      { power: "tripleMissile", weight: 20 },
      { power: "rock", weight: 35 },
    ],
  },
];

export function bossInfo(id: string): BossInfo | null {
  return BOSSES.find((boss) => boss.id === id) ?? null;
}

/** The share (0..1) of a zone found: its places and its animals together */
export function zoneShare(progress: Pick<ZoneProgress, "places" | "animals">) {
  const total = progress.places.total + progress.animals.total;
  return total > 0
    ? (progress.places.found + progress.animals.found) / total
    : 0;
}

/** The boss of that zone unlocked (its arena on the island, its marker on the map) */
export function bossUnlocked(
  progress: Pick<ZoneProgress, "places" | "animals">
): boolean {
  return zoneShare(progress) >= BOSS_UNLOCK_SHARE - 1e-9;
}

/** An object from the boss's own boxes (`random`: 0..1) */
export function drawBossPower(
  boss: BossInfo,
  random: () => number = Math.random
): PowerId {
  const total = boss.powers.reduce((sum, entry) => sum + entry.weight, 0);
  let pick = random() * total;
  for (const entry of boss.powers) {
    pick -= entry.weight;
    if (pick < 0) {
      return entry.power;
    }
  }
  return boss.powers.at(-1)!.power;
}

// ---- The player's health points in a boss fight ----

/** Every kart's base */
export const PLAYER_BASE_HP = 5;
/** One point per this much weight (the driver's with the garage's parts: 1..7) */
export const HP_PER_WEIGHT = 2;
/** The defence accessories (garage: catalog.ts KART_GADGETS, COMBAT_GADGETS) */
export const DEFENCE_GADGETS: Readonly<Record<string, number>> = {
  "pare-choc": 2,
  bumper: 2,
  anchor: 1,
};
/** The talents that take the blows better (catalog.ts TALENTS: « Cœur de viking ») */
export const TOUGH_TALENTS: Readonly<Record<string, number>> = {
  loki: 1,
  "rex-rumble": 1,
};
/** What a hit takes: an object's or a rock's, a heavy one (the serpent's body) */
export const HIT_DAMAGE = 1;
export const HEAVY_DAMAGE = 2;

/**
 * The player's health points: PLAYER_BASE_HP + floor(weight / HP_PER_WEIGHT) + the
 * accessory's defence (DEFENCE_GADGETS) + the driver's talent (TOUGH_TALENTS). A
 * light kart (weight 1) with nothing: 5; weight 6, the pare-choc (+1
 * weight: 7) and Loki's talent: 5 + 3 + 2 + 1 = 11.
 */
export function playerBossHp(kart: {
  weight: number;
  gadget?: string | null;
  driver?: string | null;
}): number {
  const weight = Number.isFinite(kart.weight) ? Math.max(0, kart.weight) : 0;
  return (
    PLAYER_BASE_HP +
    Math.floor(weight / HP_PER_WEIGHT) +
    (DEFENCE_GADGETS[kart.gadget ?? ""] ?? 0) +
    (TOUGH_TALENTS[kart.driver ?? ""] ?? 0)
  );
}

// ---- Its arena (island.json's "bosses", tools/hub/boss_arenas.py) ----

/** A boss's arena as island.json has it */
export interface BossArena {
  id: string;
  name: string;
  zone: string;
  /** Its floor's middle and radius (map px) */
  x: number;
  y: number;
  radius: number;
  /** The kart's way at the start (degrees, the karts') */
  direction: number;
}

/** The arenas read from island.json (none: an older island) */
export function decodeBossArenas(raw: unknown): BossArena[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (entry): entry is BossArena =>
      !!entry &&
      typeof entry.id === "string" &&
      !!bossInfo(entry.id) &&
      [entry.x, entry.y, entry.radius].every(Number.isFinite) &&
      entry.radius > 40
  );
}
