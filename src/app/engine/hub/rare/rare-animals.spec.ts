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
import {
  RARE_KINDS,
  RareId,
  inHours,
  inWeather,
  spotOfDay,
} from "./rare-table";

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
        ).toHaveLength(id === "dragon-cascade" ? 1 : 3);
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
        expect(HUB_WEATHERS).toHaveProperty(kind.show.weather);
        expect(inWeather(kind, kind.show.weather)).toBe(true);
        expect(inHours(kind.hours, kind.show.hour)).toBe(true);
        expect(rareTrack(kind.prop)).not.toBeNull();
      });

      it("se montre à son heure et par sa météo, et se laisse découvrir", () => {
        const { animal, spot, run, look } = born(id);
        const wrong = () =>
          RARE_KINDS[id].weathers.length > 0
            ? run(4, far(spot), "electric")
            : run(4, far(spot), "neutral", RARE_KINDS[id].show.hour + 12);
        wrong();
        expect(animal.state).toBe("hidden");
        expect(animal.group.visible).toBe(false);
        expect(look()).toBeNull();
        const { from } = RARE_KINDS[id].show;
        const beside = () => [spot[0], spot[1] + from] as const;
        run(3.2, far(spot));
        expect(animal.state).toBe("out");
        // (le yéti : quand il se penche ; l'ours : debout ; le phénix : embrasé...)
        let seen = look(from);
        for (let k = 0; k < 120 && !seen; k++) {
          run(0.1, beside);
          seen = look(from);
        }
        expect(seen?.species).toBe(id);
        expect(look(400)).toBeNull();
        wrong();
        expect(animal.state).toBe("hidden");
        animal.dispose();
      });

      it("reste léger : peu de triangles, une seule matière", () => {
        const { animal } = born(id);
        expect(triangles(animal)).toBeLessThan(1000);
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
      animal.events = {
        sound: (_s, what) => what === "leave" && left.push(what),
      };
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

  it("chacun bouge sans rien perdre : aucun point perdu, rien loin du kart", () => {
    for (const id of ids) {
      const { animal, spot, run, kind } = born(id);
      run(3, far(spot));
      run(18, far(spot));
      run(kind.leaving * 0.8, near(spot));
      animal.group.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.isMesh) {
          const all = mesh.geometry.getAttribute("position")
            .array as Float32Array;
          expect(all.every((v) => Number.isFinite(v))).toBe(true);
        }
      });
      run(0.1, () => [spot[0] + 5000, spot[1]]);
      expect(animal.group.visible).toBe(false);
      animal.dispose();
    }
  });

  it("l'ours se recouche plus loin", () => {
    const { animal, spot, run } = born("ours-moussu");
    const root = animal.group.children[0];
    run(3, far(spot));
    run(3, near(spot));
    expect(Math.hypot(root.position.x, root.position.y)).toBeGreaterThan(40);
    // (loin du kart, qui vient du sud)
    expect(root.position.y).toBeGreaterThan(20);
  });

  it("la tortue-île dort, ouvre un œil, puis s'éloigne et plonge", () => {
    const { animal, spot, run, look } = born("tortue-ile");
    const heard: string[] = [];
    animal.events = { sound: (_s, what) => heard.push(what) };
    run(5, far(spot));
    expect(look()).toBeNull();
    expect(heard).toEqual([]);
    const beside = () => [spot[0], spot[1] + 120] as const;
    run(2, beside);
    expect(look()?.species).toBe("tortue-ile");
    run(20, beside);
    expect(heard).toEqual(["call", "leave"]);
    expect(animal.state).toBe("hidden");
  });

  it("le perroquet répète le moteur d'un kart qui passe, pas d'un kart arrêté", () => {
    const { animal, spot, run } = born("perroquet-fantome");
    let calls = 0;
    animal.events = { sound: (_s, what) => (calls += what === "call" ? 1 : 0) };
    run(8, () => [spot[0], spot[1] + 100]);
    expect(calls).toBe(0);
    run(2, (t) => [spot[0] - 80 + t * 80, spot[1] + 100]);
    expect(calls).toBe(1);
  });

  it("la photo du mouton nuage vise le ciel, pas l'herbe", () => {
    const out = new Vector3();
    rareTrack("raremouton")!.at(0, 0, 0, 0, out);
    expect(out.z).toBeGreaterThan(15);
    expect(rareTrack("mouton")).toBeNull();
  });

  it("la photo suit celui qui se promène, et le dragon hors de l'eau", () => {
    const out = new Vector3();
    for (const id of ["cerf-spores", "baleine-etoiles"] as const) {
      const { spot, run, look } = born(id);
      const { from, weather } = RARE_KINDS[id].show;
      expect(weather).toBeTruthy();
      run(3.2, far(spot));
      let seen = look(from);
      for (let k = 0; k < 120 && !seen; k++) {
        run(0.25, () => [spot[0], spot[1] + from]);
        seen = look(from);
      }
      seen!.at.live!(out);
      const first = out.clone();
      run(4, () => [spot[0], spot[1] + from]);
      seen!.at.live!(out);
      expect(out.distanceTo(first)).toBeGreaterThan(3);
    }
    const { spot, run, look } = born("dragon-cascade");
    const { from } = RARE_KINDS["dragon-cascade"].show;
    run(3.2, far(spot));
    let seen = look(from);
    for (let k = 0; k < 120 && !seen; k++) {
      run(0.1, () => [spot[0], spot[1] + from]);
      seen = look(from);
    }
    seen!.at.live!(out);
    // (devant la chute, pas sur sa lèvre)
    expect(Math.hypot(out.x - spot[0], out.y + spot[1])).toBeCloseTo(36, 0);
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
