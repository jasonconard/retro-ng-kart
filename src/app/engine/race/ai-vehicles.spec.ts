import { VEHICLES } from "../../menu/catalog";
import { VEHICLES_STORAGE_KEY } from "../../menu/vehicle-store.service";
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
  afterEach(() => {
    localStorage.removeItem(BOSSES_STORAGE_KEY);
    localStorage.removeItem(VEHICLES_STORAGE_KEY);
  });

  it("le rover, le traîneau et la Tsubame une fois à soi, autant de karts qu'avant", () => {
    const all = () =>
      Array.from({ length: 400 }, (_, k) => aiVehicle("loki", k));
    const before = all();
    localStorage.setItem(
      VEHICLES_STORAGE_KEY,
      JSON.stringify(["rover", "traineau", "tsubame"])
    );
    const after = all();
    for (const id of ["rover", "traineau", "tsubame"]) {
      expect(before).not.toContain(id);
      expect(after.filter((one) => one === id)).toHaveLength(40);
    }
    const karts = (list: string[]) => list.filter((one) => one === "kart");
    expect(karts(after)).toHaveLength(karts(before).length);
  });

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

  it("le tracteur une fois la Moissonneuse battue, jamais avant", () => {
    expect(seen().has("tracteur")).toBe(false);
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["moissonneuse"] })
    );
    expect(seen().has("tracteur")).toBe(true);
    expect(seen().has("moto-neon")).toBe(false);
  });

  it("la carpe volante de même, une fois la Carpe céleste battue", () => {
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["carpe-celeste"] })
    );
    expect(seen().has("carpe")).toBe(true);
    expect(seen().has("moto-neon")).toBe(false);
  });

  it("tous ces boss battus : encore de simples karts, trois pilotes sur dix", () => {
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["moissonneuse", "dj-neon", "carpe-celeste"] })
    );
    const all = Array.from({ length: 400 }, (_, k) => aiVehicle("loki", k));
    for (const [id, share] of [
      ["kart", 0.3],
      ["tracteur", 0.1],
      ["moto-neon", 0.1],
      ["carpe", 0.1],
    ] as const) {
      const count = all.filter((one) => one === id).length;
      expect(count / all.length).toBeCloseTo(share, 1);
    }
  });

  it("le nuage et la fusée : un pilote sur vingt, une fois gagnés", () => {
    const all = () =>
      Array.from({ length: 400 }, (_, k) => aiVehicle("loki", k));
    expect(all()).not.toContain("nuage");
    expect(all()).not.toContain("fusee");
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["wukong"] })
    );
    localStorage.setItem(VEHICLES_STORAGE_KEY, JSON.stringify(["fusee"]));
    for (const id of ["nuage", "fusee"]) {
      expect(all().filter((one) => one === id)).toHaveLength(20);
    }
  });

  it("tout gagné : encore de simples karts, un pilote sur quatre, et les autres", () => {
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({
        beaten: ["moissonneuse", "dj-neon", "carpe-celeste", "wukong"],
      })
    );
    localStorage.setItem(
      VEHICLES_STORAGE_KEY,
      JSON.stringify(["rover", "traineau", "tsubame", "fusee"])
    );
    const all = Array.from({ length: 400 }, (_, k) => aiVehicle("loki", k));
    expect(all.filter((one) => one === "kart")).toHaveLength(100);
    expect(new Set(all).size).toBeGreaterThan(9);
  });

  it("DJ Néon a toujours sa moto", () => {
    for (let hash = 0; hash < 20; hash++) {
      expect(aiVehicle("dj-neon", hash)).toBe("moto-neon");
    }
  });
});
