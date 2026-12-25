import island from "../../../../assets/hub/island1/island.json";
import { FR_ARCHIPEL } from "../../../shared/i18n/areas/fr-archipel";
import { SPLIT_VARIANTS, propModel } from "../hub-props";
import {
  HUB_PROP_SCALE,
  SOLID_PROPS,
  SOLID_VARIANTS,
  solidBoxes,
} from "../island";
import {
  DECORS,
  DECOR_FAMILIES,
  DecorInfo,
  MODEL_PX,
  decorImage,
  decorInfo,
} from "./decor-catalog";
import { PAINTS } from "./paint";

/** Les triangles d'une place (decor.ts : MAX_DECOR) */
const PER_ROOM = 600;
/** L'écart admis entre le catalogue et les modèles (px) */
const NEAR = 1.6;

/** Ce qu'une variante montre vraiment, à la taille 1 (px) */
function measure({ type }: DecorInfo, variant: number) {
  const position = propModel(type, false, variant).getAttribute("position");
  let [reach, high, low] = [0, 0, 0];
  for (let k = 0; k < position.count; k++) {
    const z = position.getZ(k);
    high = Math.max(high, z);
    low = Math.min(low, z);
    if (z > -0.5) {
      reach = Math.max(reach, Math.hypot(position.getX(k), position.getY(k)));
    }
  }
  return { reach: reach * MODEL_PX, high: high * MODEL_PX, low: -low };
}

/** Les triangles d'un exemplaire (un type sans variantes à part : tout le type) */
function trianglesOf({ type }: DecorInfo, variant: number): number {
  const own = SPLIT_VARIANTS[type]?.includes(variant) ? variant : undefined;
  return propModel(type, false, own, true).getAttribute("position").count / 3;
}

/** Jusqu'où va son pied (px) */
function footReach({ foot }: DecorInfo): number {
  if (typeof foot === "number") {
    return foot;
  }
  const [hx, hy, gap = 0] = foot;
  return Math.hypot(gap + hx, hy);
}

const solidOf = ({ type }: DecorInfo, variant: number) =>
  solidBoxes(SOLID_VARIANTS[type]?.[variant] ?? SOLID_PROPS[type] ?? 0);

interface Files {
  readdirSync: (folder: string) => string[];
  statSync: (path: string) => { size: number };
}

describe("le catalogue des décors", () => {
  it("a de quoi varier : toutes les familles, tous les biomes", () => {
    expect(DECORS.length).toBeGreaterThanOrEqual(90);
    expect(DECORS.length).toBeLessThanOrEqual(130);
    expect(new Set(DECORS.map(({ id }) => id)).size).toBe(DECORS.length);
    for (const family of DECOR_FAMILIES) {
      const own = DECORS.filter((info) => info.family === family);
      expect(own.length).toBeGreaterThanOrEqual(8);
      // (au moins un dès l'arrivée, dans chaque famille)
      expect(own.some(({ biome }) => biome === null)).toBe(true);
    }
    for (const paint of PAINTS) {
      const own = DECORS.filter(({ biome }) => biome === paint);
      expect(own.length, paint).toBeGreaterThanOrEqual(2);
    }
    const first = DECORS.filter(({ biome }) => biome === null);
    expect(first.length).toBeGreaterThanOrEqual(15);
  });

  it("ne garde rien de géant, à aucune taille", () => {
    for (const { id, reach, scale } of DECORS) {
      expect(reach * scale[1], id).toBeLessThan(150);
      expect(scale[0], id).toBeLessThan(scale[2]);
      expect(scale[2], id).toBeLessThan(scale[1]);
    }
  });

  it("compte dans les px de l'île", () => {
    expect(MODEL_PX).toBe(HUB_PROP_SCALE);
  });

  it("donne un nom à chaque décor, à chaque famille", () => {
    const names = Object.keys(FR_ARCHIPEL);
    const listed = (start: string) =>
      names
        .filter((name) => name.startsWith(start))
        .map((name) => name.slice(start.length));
    expect(listed("arch.decor.")).toEqual(DECORS.map(({ id }) => id));
    expect(listed("arch.decorFamily.")).toEqual([...DECOR_FAMILIES]);
  });

  it("a une vignette par variante, sans plus, légères", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as Files;
    const wanted = DECORS.flatMap(({ id, variants }) =>
      variants.map((_, rank) => decorImage(id, rank).split("/").at(-1))
    );
    const folder = "src/assets/hub/archipel/decor";
    const files = fs.readdirSync(folder);
    expect(new Set(files)).toEqual(new Set(wanted));
    const weight = files.reduce(
      (sum, file) => sum + fs.statSync(`${folder}/${file}`).size,
      0
    );
    expect(weight).toBeLessThan(1.5 * 1024 * 1024);
  });

  it.each(DECORS.map((info) => [info.id, info] as const))(
    "dit vrai sur son modèle : %s",
    (id, info) => {
      expect(decorInfo(id)).toBe(info);
      expect(island.propTypes).toContain(info.type);
      const sizes = info.variants.map((variant) => measure(info, variant));
      const reach = Math.max(...sizes.map((size) => size.reach));
      const high = Math.max(...sizes.map((size) => size.high));
      expect(info.reach).toBeGreaterThan(reach - 0.1);
      expect(info.reach).toBeLessThan(reach + NEAR);
      expect(Math.abs(info.high - high)).toBeLessThan(NEAR);
      for (const { low } of sizes) {
        expect(info.sink).toBeLessThanOrEqual(low * MODEL_PX + 0.01);
      }
      const cost = Math.max(
        ...info.variants.map((variant) => trianglesOf(info, variant))
      );
      expect(info.room).toBe(Math.ceil(cost / PER_ROOM));
      for (const variant of info.variants) {
        const solid = solidOf(info, variant);
        expect(solid.length > 0).toBe(info.solid);
        // (ce qui arrête un kart tient dans son pied, à peu de chose près)
        for (const [x, y, hx, hy] of solid) {
          const out = Math.hypot(Math.abs(x) + hx, Math.abs(y) + hy) * MODEL_PX;
          expect(out).toBeLessThan(footReach(info) + 6);
        }
      }
    }
  );
});
