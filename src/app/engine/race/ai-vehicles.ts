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

/** Un véhicule de boss : un pilote sur cinq (son `rest`) le prend, une fois le boss battu */
const WON = [
  { vehicle: "moto-neon", boss: "dj-neon", rest: 1 },
  { vehicle: "carpe", boss: "carpe-celeste", rest: 2 },
] as const;

export function aiVehicle(driver: string, hash: number): string {
  for (const { vehicle, boss, rest } of WON) {
    if (driver === boss || (hash % 5 === rest && bossBeaten(boss))) {
      return vehicle;
    }
  }
  return hash % 5 < 3
    ? AI_VEHICLES[0]
    : AI_VEHICLES[1 + (hash % (AI_VEHICLES.length - 1))];
}
