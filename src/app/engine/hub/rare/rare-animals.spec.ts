import { Mesh, PerspectiveCamera, Vector3 } from "three";
import islandJson from "../../../../assets/hub/island1/island.json";
import { node } from "../../ai/testing/circuit-files";
import type { Island, IslandInfo } from "../island";
import { STICKERS, stickerUrl } from "../../kart3d/stickers";
import { CARNET_RARE_SPECIES } from "../carnet/carnet-catalog";
import { STELE_POEMS } from "../carnet/hint-steles";
import { HUB_WEATHERS } from "../weather/hub-weather-catalog";
import type { RareAnimal } from "./rare-animal";
import { createRareAnimals, rareTrack } from "./rare-animals";
import { RARE_KINDS, RareId, inHours, spotOfDay } from "./rare-table";

const info = islandJson as unknown as IslandInfo;

/** Une île plate, tout son relief chargé */
const island = {
  info,
  region: () => ({}),
  heightAt: () => 20,
} as unknown as Island;

const ids = Object.keys(RARE_KINDS) as RareId[];

function born(id: RareId) {
  const animal = createRareAnimals(island).find((a) => a.kind.species === id)!;
  const kind = RARE_KINDS[id];
  const total = 24 * 6 + kind.show.hour;
  const spot = animal.spotAt(total)!;
  const camera = new PerspectiveCamera(60, 1, 1, 4000);
  const run = (
    seconds: number,
    kart: (t: number) => readonly [number, number],
    weather: string = kind.show.weather,
    hour: number = kind.show.hour
  ) => {
    for (let t = 0; t < seconds; t += 0.05) {
      const [x, y] = kart(t);
      animal.update(0.05, x, y, hour, total, weather, camera);
    }
  };
  /** Regardé de près par le sud, un peu de haut */
  const look = (from = 100) => {
    camera.position.set(spot[0], -spot[1] - from, 60);
    camera.up.set(0, 0, 1);
    camera.lookAt(spot[0], -spot[1], 25);
    camera.updateMatrixWorld();
    return animal.sighting(camera, spot[0], spot[1] + from);
  };
  return { animal, spot, run, look, kind };
}

const far = (spot: readonly number[]) => () =>
  [spot[0], spot[1] + 180] as const;
const near = (spot: readonly number[]) => () => [spot[0], spot[1] + 8] as const;

function triangles(animal: RareAnimal) {
  let count = 0;
  animal.group.traverse((o) => {
    const mesh = o as Mesh;
    if (mesh.isMesh) {
      count += mesh.geometry.getAttribute("position").count / 3;
    }
  });
  return count;
}

describe("Les animaux rares", () => {
  it("compte les heures, même par-dessus minuit, et tourne les places", () => {
    expect(inHours([20, 6], 23)).toBe(true);
    expect(inHours([20, 6], 3)).toBe(true);
    expect(inHours([20, 6], 12)).toBe(false);
    expect(inHours([7, 19], 19)).toBe(false);
    // (la même place toute la nuit, une autre le lendemain)
    expect(spotOfDay([20, 6], 3, 24 + 22)).toBe(spotOfDay([20, 6], 3, 48 + 4));
    expect(spotOfDay([20, 6], 3, 24 + 22)).not.toBe(
      spotOfDay([20, 6], 3, 48 + 22)
    );
    expect(spotOfDay([20, 6], 0, 5)).toBe(-1);
  });

  for (const id of ids) {
    describe(id, () => {
      it("a trois places, une fiche, un poème, une stèle, un autocollant", async () => {
        const { fs } = await node();
        const kind = RARE_KINDS[id];
        expect(
          info.rareFauna!.find((r) => r.species === id)!.spots
        ).toHaveLength(3);
        const page = CARNET_RARE_SPECIES.find((s) => s.id === id)!;
        expect(page.hint).toBe(STELE_POEMS[id].lines.join(" "));
        expect(page.conditions).toHaveLength(3);
        const steles = info.hintSteles as { species: string }[];
        expect(steles.some((s) => s.species === id)).toBe(true);
        expect(STICKERS).toContain(id);
        expect(fs.readFileSync("src/" + stickerUrl(id)).length).toBeGreaterThan(
          500
        );
        expect(info.biomes.some((b) => b.id === kind.biome)).toBe(true);
        for (const weather of kind.weathers) {
          expect(HUB_WEATHERS).toHaveProperty(weather);
        }
        expect(kind.weathers as readonly string[]).toContain(kind.show.weather);
        expect(inHours(kind.hours, kind.show.hour)).toBe(true);
        expect(rareTrack(kind.prop)).not.toBeNull();
      });

      it("se montre à son heure et par sa météo, et se laisse découvrir", () => {
        const { animal, spot, run, look } = born(id);
        run(1, far(spot), "sunny");
        expect(animal.state).toBe("hidden");
        expect(animal.group.visible).toBe(false);
        expect(look()).toBeNull();
        run(3, far(spot));
        expect(animal.state).toBe("out");
        // (le yéti : quand il se penche)
        let seen = look();
        for (let k = 0; k < 40 && !seen; k++) {
          run(0.1, far(spot));
          seen = look();
        }
        expect(seen?.species).toBe(id);
        expect(look(400)).toBeNull();
        run(4, far(spot), "sunny");
        expect(animal.state).toBe("hidden");
        animal.dispose();
      });

      it("reste léger : peu de triangles, une seule matière", () => {
        const { animal } = born(id);
        expect(triangles(animal)).toBeLessThan(900);
        const materials = new Set<unknown>();
        animal.group.traverse((o) => {
          if ((o as Mesh).isMesh) {
            materials.add((o as Mesh).material);
          }
        });
        expect(materials.size).toBe(1);
      });
    });
  }

  for (const id of ids.filter((one) => RARE_KINDS[one].flee > 0)) {
    it(`${id} s'en va quand on l'approche, et revient plus tard`, () => {
      const { animal, spot, run, kind } = born(id);
      const left: string[] = [];
      animal.events = { sound: (_s, what) => left.push(what) };
      run(3, far(spot));
      const at = near(spot);
      run(0.2, at);
      expect(animal.state).toBe("flash");
      expect(left).toEqual(["leave"]);
      run(kind.leaving + 0.2, far(spot));
      expect(animal.state).toBe("hidden");
      run(kind.away + 5, far(spot));
      expect(animal.state).toBe("out");
    });
  }

  it("la photo du mouton nuage vise le ciel, pas l'herbe", () => {
    const out = new Vector3();
    rareTrack("raremouton")!.at(0, 0, 0, 0, out);
    expect(out.z).toBeGreaterThan(15);
    expect(rareTrack("mouton")).toBeNull();
  });

  it("le yéti garde son sapin entre le kart et lui", () => {
    const { animal, spot, run } = born("yeti-timide");
    const root = animal.group.children[0];
    for (const angle of [0, 1.5, 3, 4.5]) {
      const kart = [
        spot[0] + Math.cos(angle) * 100,
        spot[1] + Math.sin(angle) * 100,
      ] as const;
      run(5, () => kart);
      // (de l'autre côté du tronc : son produit avec la direction du kart est négatif)
      const side =
        root.position.x * Math.cos(angle) - root.position.y * Math.sin(angle);
      expect(side).toBeLessThan(-6);
    }
  });

  it("le macareux laisse tomber sa pièce, ramassée une fois", () => {
    const { animal, spot, run } = born("macareux-pirate");
    let coins = 0;
    animal.events = { coin: (n) => (coins += n) };
    run(3, far(spot));
    run(0.2, near(spot));
    run(6, far(spot));
    expect(animal.state).toBe("hidden");
    expect(animal.group.visible).toBe(true);
    expect(coins).toBe(0);
    // (le kart balaie la lande autour de sa place)
    const sweep = (t: number) =>
      [
        spot[0] + Math.cos(t * 5) * t * 2,
        spot[1] + Math.sin(t * 5) * t * 2,
      ] as const;
    run(12, sweep);
    expect(coins).toBe(30);
    run(12, sweep);
    expect(coins).toBe(30);
    expect(animal.group.visible).toBe(false);
  });

  it("le bébé dinosaure suit le kart, bâille, puis rentre à l'œuf", () => {
    const { animal, spot, run } = born("bebe-dinosaure");
    const heard: string[] = [];
    animal.events = { sound: (_s, what) => heard.push(what) };
    const root = animal.group.children[0];
    const kart = (t: number) => [spot[0] + 60 + t * 20, spot[1] - 60] as const;
    run(2, far(spot));
    run(6, kart);
    expect(heard).toEqual(["call"]);
    const [x, y] = kart(6);
    const gap = Math.hypot(
      spot[0] + root.position.x - x,
      spot[1] - root.position.y - y
    );
    expect(gap).toBeLessThan(45);
    expect(gap).toBeGreaterThan(8);
    run(30, () => kart(6));
    expect(heard).toEqual(["call", "leave"]);
    expect(animal.state).toBe("hidden");
  });
});
