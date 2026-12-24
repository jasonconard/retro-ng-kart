import { bossBeaten } from "../hub/boss/boss-catalog";

/**
 * Les véhicules des adversaires : un par pilote, toujours le même. Surtout des karts, de
 * temps en temps un autre ; ceux d'un boss, une fois ce boss battu seulement. DJ Néon ne
 * quitte pas sa moto (il ne court qu'une fois battu).
 */
export const AI_VEHICLES = [
  "kart",
  "drakkar",
  "carotte",
  "kaminari",
  "monoplace",
] as const;

/** Un véhicule de boss : un pilote sur `every` le prend, une fois le boss battu */
const WON = [
  { vehicle: "moto-neon", boss: "dj-neon", every: 5 },
  { vehicle: "tracteur", boss: "moissonneuse", every: 7 },
] as const;

export function aiVehicle(driver: string, hash: number): string {
  for (const { vehicle, boss, every } of WON) {
    if (driver === boss || (hash % every === 1 && bossBeaten(boss))) {
      return vehicle;
    }
  }
  return hash % 5 < 3
    ? AI_VEHICLES[0]
    : AI_VEHICLES[1 + (hash % (AI_VEHICLES.length - 1))];
}
