import { BOSSES } from "../engine/hub/boss/boss-catalog";
import {
  CHALLENGES,
  COSMETICS,
  MEDAL_COINS,
} from "../engine/hub/challenges/challenge-catalog";
import { CARNET_REGIONS } from "../engine/hub/carnet/carnet-catalog";
import { GROUND_QUESTS } from "../engine/hub/quests/quest-table";
import { KART_GADGETS, TYRES, VEHICLES } from "./catalog";
import { OUTFITS } from "./outfits";
import { PAINTS, isPrize } from "./paints";
import { ZONE_COLORS, zoneGoods } from "./zone-goods";

const prices = (list: readonly { price?: number }[]) =>
  list.flatMap(({ price }) => (price ? [price] : []));
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** Ce que vend chaque rayon, au garage comme chez tous les marchands de zone */
const SOLD = {
  vehicles: prices(VEHICLES),
  outfits: prices(OUTFITS),
  paints: prices(PAINTS.filter((paint) => !paint.zone && !isPrize(paint))),
  parts: prices([...TYRES, ...KART_GADGETS].filter((part) => !part.zone)),
  effects: prices(COSMETICS),
  zones: prices([
    ...PAINTS.filter((paint) => paint.zone),
    ...KART_GADGETS.filter((part) => part.zone),
    ...ZONE_COLORS,
  ]),
};
const { vehicles, ...rest } = SOLD;
const extras = Object.values(rest).flat();

describe("les prix de la boutique", () => {
  it("la somme de tout : celle de l'explication (vehicle-shop.ts), à tenir à jour ensemble", () => {
    const totals = Object.fromEntries(
      Object.entries(SOLD).map(([aisle, list]) => [aisle, sum(list)])
    );
    expect(totals).toEqual({
      vehicles: 7500,
      outfits: 16_100,
      paints: 4100,
      parts: 2600,
      effects: 3100,
      zones: 13_350,
    });
    expect(sum(Object.values(totals))).toBe(46_750);
    expect(extras.length + vehicles.length).toBe(70);
  });

  it("de 150 à 1 500 pièces, par cinquantaines (les véhicules à part)", () => {
    for (const price of extras) {
      expect(price).toBeGreaterThanOrEqual(150);
      expect(price).toBeLessThanOrEqual(1500);
      expect(price % 50).toBe(0);
    }
  });

  it("toujours quelque chose à portée : trois achats sous 300 au garage, un par marchand", () => {
    const garage = [...rest.paints, ...rest.parts, ...rest.effects];
    expect(garage.filter((price) => price < 300).length).toBeGreaterThanOrEqual(
      3
    );
    for (const { id } of CARNET_REGIONS) {
      const { paints, colors, gadgets } = zoneGoods(id);
      const cheapest = Math.min(...prices([...paints, ...colors, ...gadgets]));
      expect(cheapest, id).toBeLessThanOrEqual(400);
    }
    // (de prix en prix, jamais plus de 200 pièces à gagner avant le suivant)
    const steps = [...new Set([0, ...extras])].sort((a, b) => a - b);
    steps.slice(1).forEach((price, k) => {
      expect(price - steps[k], `après ${steps[k]}`).toBeLessThanOrEqual(200);
    });
  });

  it("ce qui ne se gagne qu'une fois (défis en or, boss, quêtes) : un bon tiers de tout, pas plus", () => {
    const once =
      CHALLENGES.length * MEDAL_COINS[3] +
      sum(BOSSES.map(({ coins }) => coins)) +
      sum(GROUND_QUESTS.map(({ reward }) => reward));
    const everything = sum(extras) + sum(vehicles);
    expect(once).toBe(15_840);
    expect(once / everything).toBeGreaterThan(0.3);
    expect(once / everything).toBeLessThan(0.5);
  });
});
