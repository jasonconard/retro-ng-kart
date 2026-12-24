import { VEHICLES } from "../../menu/catalog";
import { BOSSES_STORAGE_KEY } from "../hub/boss/boss-catalog";
import { AI_VEHICLES, aiVehicle } from "./ai-vehicles";

const seen = () => {
  const all = new Set<string>();
  for (let hash = 0; hash < 400; hash++) {
    all.add(aiVehicle("loki", hash));
  }
  return all;
};

describe("les véhicules des adversaires", () => {
  afterEach(() => localStorage.removeItem(BOSSES_STORAGE_KEY));

  it("la moto néon une fois DJ Néon battu, jamais avant ; les autres gardent le leur", () => {
    expect([...seen()].sort()).toEqual([...AI_VEHICLES].sort());
    const before = Array.from({ length: 40 }, (_, k) => aiVehicle("loki", k));
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["dj-neon"] })
    );
    expect(seen().has("moto-neon")).toBe(true);
    for (const [k, one] of before.entries()) {
      expect([one, "moto-neon"]).toContain(aiVehicle("loki", k));
    }
    for (const id of seen()) {
      expect(VEHICLES.some((part) => part.id === id)).toBe(true);
    }
  });

  it("la carpe volante de même, une fois la Carpe céleste battue", () => {
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["carpe-celeste"] })
    );
    expect(seen().has("carpe")).toBe(true);
    expect(seen().has("moto-neon")).toBe(false);
  });

  it("DJ Néon a toujours sa moto", () => {
    for (let hash = 0; hash < 20; hash++) {
      expect(aiVehicle("dj-neon", hash)).toBe("moto-neon");
    }
  });
});
