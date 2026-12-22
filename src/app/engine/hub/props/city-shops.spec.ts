import { farSplits, propModel } from "../hub-props";
import { solidBoxes } from "../island";
import type { SolidShape } from "../island";
import { CITY, CITY_SOLIDS } from "./city-shops";

const KINDS = {
  shopprop: CITY.shops,
  homeprop: CITY.homes,
  cityprop: CITY.places,
} as const;
const EVERY = Object.entries(KINDS).flatMap(([type, kinds]) =>
  Object.entries(kinds).map(
    ([name, hue]) => [type as keyof typeof KINDS, name, hue] as const
  )
);

function triangles(type: string, far: boolean, variant?: number): number {
  const model = propModel(type, far, variant);
  const count = (model?.getAttribute("position")?.count ?? 0) / 3;
  model?.dispose();
  return count;
}

describe("city-shops : les commerces, les immeubles et les lieux de la ville", () => {
  it("compte seize commerces, chacun sa variante", () => {
    const hues = Object.values(CITY.shops);
    expect(hues.length).toBe(16);
    expect(new Set(hues).size).toBe(16);
  });

  it.each(EVERY)("%s %s : un modèle léger, posé au sol", (type, _, hue) => {
    const model = propModel(type, false, hue);
    expect(model).toBeTruthy();
    model!.computeBoundingBox();
    const box = model!.boundingBox!;
    // (dans son lot : 94 px entre les trottoirs)
    expect(Math.max(box.max.x, -box.min.x)).toBeLessThan(32);
    expect(Math.max(box.max.y, -box.min.y)).toBeLessThan(32);
    expect(box.min.z).toBeLessThan(1);
    expect(model!.getAttribute("position").count / 3).toBeLessThan(1000);
    model!.dispose();
  });

  it("n'a que quelques dizaines de triangles de loin", () => {
    for (const [type, , hue] of EVERY) {
      expect(triangles(type, true, hue)).toBeLessThan(90);
    }
    // (un maillage par commerce et par immeuble : ils sont des centaines)
    expect(farSplits("shopprop")).toBe(true);
    expect(farSplits("homeprop")).toBe(true);
    expect(triangles("shopprop", true)).toBeLessThan(300);
    expect(triangles("cityprop", true)).toBeLessThan(300);
  });

  it.each(EVERY)("%s %s : ses obstacles sous son modèle", (type, _, hue) => {
    const shape = CITY_SOLIDS[type][hue] as SolidShape;
    expect(shape).toBeDefined();
    const model = propModel(type, false, hue)!;
    model.computeBoundingBox();
    const { min, max } = model.boundingBox!;
    const boxes = solidBoxes(shape);
    expect(boxes.length).toBeGreaterThan(0);
    for (const [x, y, hx, hy] of boxes) {
      expect(x - hx).toBeGreaterThan(min.x - 0.6);
      expect(x + hx).toBeLessThan(max.x + 0.6);
      expect(y - hy).toBeGreaterThan(min.y - 0.6);
      expect(y + hy).toBeLessThan(max.y + 0.6);
    }
    model.dispose();
  });
});
