import { vehicleWon } from "../../menu/vehicle-store.service";
import { bossBeaten } from "../hub/boss/boss-catalog";

/**
 * Les véhicules des adversaires : un par pilote, toujours le même. Surtout des karts, de
 * temps en temps un autre ; ceux d'un boss, une fois ce boss battu seulement, ceux d'un
 * exploit une fois gagnés, la Tsubame de la boutique une fois achetée. DJ Néon ne
 * quitte pas sa moto (il ne court qu'une fois battu).
 */
export const AI_VEHICLES = [
  "kart",
  "drakkar",
  "carotte",
  "kaminari",
  "monoplace",
] as const;

/** Un véhicule de boss : un pilote sur dix (son `rest`) le prend, une fois le boss battu */
const WON = [
  { vehicle: "tracteur", boss: "moissonneuse", rest: 0 },
  { vehicle: "moto-neon", boss: "dj-neon", rest: 1 },
  { vehicle: "carpe", boss: "carpe-celeste", rest: 2 },
] as const;

/** De même, une fois à soi (vehicle-store.service.ts) : jamais à la place d'un kart */
const OWNED = [
  { vehicle: "rover", rest: 3 },
  { vehicle: "traineau", rest: 4 },
  { vehicle: "tsubame", rest: 8 },
] as const;

export function aiVehicle(driver: string, hash: number): string {
  for (const { vehicle, boss, rest } of WON) {
    if (driver === boss || (hash % 10 === rest && bossBeaten(boss))) {
      return vehicle;
    }
  }
  for (const { vehicle, rest } of OWNED) {
    if (hash % 10 === rest && vehicleWon(vehicle)) {
      return vehicle;
    }
  }
  return hash % 5 < 3
    ? AI_VEHICLES[0]
    : AI_VEHICLES[1 + (hash % (AI_VEHICLES.length - 1))];
}
