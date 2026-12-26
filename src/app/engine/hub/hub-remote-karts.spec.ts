import type { KartLook } from "../multi/multi-protocol";
import { lookKey } from "./hub-remote-karts";

describe("le kart d'un ami refait quand son allure change", () => {
  const LOOK: KartLook = {
    driver: "loki",
    vehicle: "kart",
    gadget: "none",
    tyres: "standard",
  };

  it("tout ce qui se voit compte : tenue, peinture, autocollant, livrée, runes", () => {
    const changes: Partial<KartLook>[] = [
      {},
      { driver: "tooney" },
      { vehicle: "carpe" },
      { gadget: "wing" },
      { tyres: "slicks" },
      { effects: "1#3db8ff,0#ff4fa0,1#ffc83d" },
      { outfit: "loki-vacances" },
      { paint: "damier" },
      { paint: "zebre" },
      { sticker: "renard-blanc" },
      { legend: true },
      { runes: true },
    ];
    const keys = changes.map((change) => lookKey({ ...LOOK, ...change }));
    expect(new Set(keys).size).toBe(changes.length);
  });

  it("la même allure, autrement rangée ou avec un champ absent : pas refait", () => {
    const { driver, ...rest } = LOOK;
    expect(lookKey({ ...rest, driver })).toBe(lookKey(LOOK));
    expect(lookKey({ ...LOOK, paint: undefined, legend: false })).toBe(
      lookKey(LOOK)
    );
  });
});
