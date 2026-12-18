import { Vector3 } from "three";
import { CARNET_SPECIES, CARNET_FAUNA_PROPS } from "./carnet/carnet-catalog";
import { propModel } from "./hub-props";
import { WILDLIFE, WILD_TRACKS } from "./hub-wildlife";

describe("Le tréant de la forêt de champignons", () => {
  it("is a creature of its own, written in the notebook", () => {
    expect(WILDLIFE["treant"]).toBeTruthy();
    expect(CARNET_FAUNA_PROPS["treant"]?.species).toEqual(["treant"]);
    const species = CARNET_SPECIES.find((s) => s.id === "treant");
    expect(species?.name).toBe("Tréant");
    expect(species?.where).toBe("La forêt de champignons");
  });

  it("stays light: well under 1 500 triangles", () => {
    const triangles = propModel("treant")!.getAttribute("position").count / 3;
    expect(triangles).toBeLessThan(700);
  });

  it("walks slowly along its lane, back and forth, never beyond it", () => {
    const track = WILD_TRACKS["treant"];
    const here = new Vector3();
    const next = new Vector3();
    let most = 0;
    let fastest = 0;
    let ends = 0;
    for (let t = 0; t < 400; t += 1) {
      track.at(0, 0.3, t, 0, here);
      track.at(0, 0.3, t + 1, 0, next);
      most = Math.max(most, Math.abs(here.x));
      fastest = Math.max(fastest, here.distanceTo(next));
      ends += Math.abs(here.x) > 59 ? 1 : 0;
      expect(Math.abs(here.y)).toBeLessThanOrEqual(4.01);
    }
    // (its whole lane, 60 units either way, at ~2.7 units a second at most: ~3.4 px)
    expect(most).toBeGreaterThan(59);
    expect(most).toBeLessThanOrEqual(60);
    expect(fastest).toBeLessThan(2.8);
    expect(ends).toBeGreaterThan(8);
  });

  it("stands in the mushroom forest, among its giant mushrooms (the island's data)", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      readFileSync(path: string, encoding: string): string;
      readdirSync(path: string): string[];
    };
    const dir = "src/assets/hub/island1";
    const info = JSON.parse(fs.readFileSync(`${dir}/island.json`, "utf8")) as {
      propTypes: string[];
    };
    const treant = info.propTypes.indexOf("treant");
    const giant = info.propTypes.indexOf("glowgiant");
    const treants: number[][] = [];
    const giants: number[][] = [];
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith(".props.json")) {
        for (const p of JSON.parse(
          fs.readFileSync(`${dir}/${name}`, "utf8")
        ) as number[][]) {
          if (p[0] === treant) {
            treants.push(p);
          } else if (p[0] === giant) {
            giants.push(p);
          }
        }
      }
    }
    expect(treants.length).toBeGreaterThanOrEqual(1);
    expect(treants.length).toBeLessThanOrEqual(2);
    for (const t of treants) {
      const near = Math.min(
        ...giants.map((g) => Math.hypot(g[1] - t[1], g[2] - t[2]))
      );
      expect(near).toBeLessThan(400);
    }
  });
});
