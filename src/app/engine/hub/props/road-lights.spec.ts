import { SPLIT_VARIANTS, propModel, propTypeRange } from "../hub-props";
import { SOLID_VARIANTS, solidBoxes } from "../island";
import type { SolidShape } from "../island";
import { ROAD_LIGHT } from "./road-lights";

const LAMPS = Object.entries(ROAD_LIGHT.bits) as [
  keyof typeof ROAD_LIGHT.bits,
  number,
][];
/** px de carte par unité de modèle, à l'échelle 100 */
const UNIT = 1.5;

describe("road-lights : les luminaires des routes", () => {
  it("a un maillage par milieu", () => {
    expect(SPLIT_VARIANTS["roadlight"]).toEqual(LAMPS.map(([, hue]) => hue));
  });

  it.each(LAMPS)("%s : léger, à l'échelle, planté au sol", (name, hue) => {
    const model = propModel("roadlight", false, hue)!;
    expect(model).toBeTruthy();
    model.computeBoundingBox();
    const { min, max } = model.boundingBox!;
    expect(model.getAttribute("position").count / 3).toBeLessThan(90);
    expect(min.z).toBeLessThan(0);
    expect(Math.abs(max.z - ROAD_LIGHT.high[name])).toBeLessThan(0.7);
    // (une lanterne 10 à 15 px, la balise à neige plus haute, un réverbère 26 au plus)
    expect(max.z * UNIT).toBeGreaterThan(10);
    expect(max.z * UNIT).toBeLessThan(26);
    // (rien au-dessus de la route : posé à 8 px de son bord)
    expect(max.y * UNIT).toBeLessThan(8);
    model.dispose();
  });

  it.each(LAMPS)("%s : un pied mince, qu'on frôle", (_, hue) => {
    const boxes = solidBoxes(SOLID_VARIANTS["roadlight"][hue] as SolidShape);
    expect(boxes.length).toBe(1);
    expect(Math.max(boxes[0][2], boxes[0][3])).toBeLessThanOrEqual(1);
  });

  it("se voit aussi loin que les autres décors", () => {
    expect(propTypeRange("roadlight", 2200, 16, 0.8)).toBe(2200);
  });
});
