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

/**
 * Un véhicule de boss : un pilote sur dix (son `rest`), ou sur `among`, le prend, une
 * fois le boss battu (parmi les quatorze : le nuage à Luna Star, la fusée à Turbo Tina)
 */
const WON = [
  { vehicle: "tracteur", boss: "moissonneuse", rest: 0, among: 10 },
  { vehicle: "moto-neon", boss: "dj-neon", rest: 1, among: 10 },
  { vehicle: "carpe", boss: "carpe-celeste", rest: 2, among: 10 },
  { vehicle: "nuage", boss: "wukong", rest: 15, among: 20 },
] as const;

/** De même, une fois à soi (vehicle-store.service.ts) : jamais à la place d'un kart */
const OWNED = [
  { vehicle: "rover", rest: 3, among: 10 },
  { vehicle: "traineau", rest: 4, among: 10 },
  { vehicle: "tsubame", rest: 8, among: 10 },
  { vehicle: "fusee", rest: 19, among: 20 },
] as const;

export function aiVehicle(driver: string, hash: number): string {
  for (const { vehicle, boss, rest, among } of WON) {
    if (driver === boss || (hash % among === rest && bossBeaten(boss))) {
      return vehicle;
    }
  }
  for (const { vehicle, rest, among } of OWNED) {
    if (hash % among === rest && vehicleWon(vehicle)) {
      return vehicle;
    }
  }
  return hash % 5 < 3
    ? AI_VEHICLES[0]
    : AI_VEHICLES[1 + (hash % (AI_VEHICLES.length - 1))];
}
