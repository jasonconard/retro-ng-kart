import { Vector4 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import {
  HUB_LIGHT,
  PALETTE_NEUTRAL_VECTOR,
  hubBiomeSlots,
  setHubBiomeCount,
  setHubGround,
  wetVectors,
} from "./hub-light";
import {
  HUB_STYLE,
  PALETTE_NEUTRAL,
  SHADOW_DEPTH_DAY,
  STYLE_PALETTES,
  applyHubPalettes,
  shadowTintAt,
  stylePaletteOf,
  updateHubStyle,
} from "./hub-style";
import { Color } from "three";
import { hubTsl } from "./tsl";
import {
  STYLE_BAND_FULL,
  STYLE_BAND_MID,
  STYLE_BAND_SHADE,
  STYLE_BAND_SOFT,
  STYLE_BAND_TOP,
} from "./tsl/hub-style.tsl";

const luma = (v: Vector4) => 0.299 * v.x + 0.587 * v.y + 0.114 * v.z;

describe("le style dessiné", () => {
  afterEach(() => updateHubStyle(12, false));

  it("est neutre éteint : l'ambiante intacte, pas de paliers", () => {
    updateHubStyle(12, true);
    updateHubStyle(12, false);
    expect(HUB_STYLE.uStyle.value.toArray()).toEqual([1, 1, 1, 0]);
  });

  it("allumé, teinte les ombres en bleu froid le jour", () => {
    updateHubStyle(12, true);
    const style = HUB_STYLE.uStyle.value;
    expect(style.w).toBe(1);
    expect(style.z).toBeGreaterThan(style.y);
    expect(style.y).toBeGreaterThan(style.x);
    expect(luma(style)).toBeCloseTo(SHADOW_DEPTH_DAY, 5);
  });

  it("vire au violet au crépuscule, presque rien la nuit (pas plus noire)", () => {
    const dusk = shadowTintAt(19, new Vector4());
    expect(dusk.z).toBeGreaterThan(dusk.x);
    expect(dusk.x).toBeGreaterThan(dusk.y);
    const night = shadowTintAt(1, new Vector4());
    expect(luma(night)).toBeCloseTo(1, 5);
    expect(Math.abs(night.z - 1)).toBeLessThan(0.15);
    expect(Math.abs(night.x - 1)).toBeLessThan(0.1);
  });

  it("garde l'uniforme lu par les shaders (le même objet : un nombre, rien à recompiler)", () => {
    const node = hubTsl().uniforms.style.uStyle as unknown as {
      value: unknown;
    };
    expect(node.value).toBe(HUB_STYLE.uStyle.value);
  });

  it("a des paliers dans l'ordre (ombre, mi-lumière, pleine lumière)", () => {
    expect(STYLE_BAND_SHADE + STYLE_BAND_SOFT).toBeLessThan(STYLE_BAND_FULL);
    expect(STYLE_BAND_MID).toBeLessThan(STYLE_BAND_TOP);
    expect(STYLE_BAND_TOP).toBeLessThanOrEqual(1);
  });
});

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

describe("la palette du style dessiné (étape 3b)", () => {
  const ids = ["sea", "beach", "meadow", "forest", "snow", "inconnu"];
  /** La palette écrite d'un emplacement (saturation, chaleur, gain, verts) */
  const written = (slot: number) => {
    const start = (wetVectors(hubBiomeSlots()) + slot) * 4;
    return [...HUB_LIGHT.uHubBiome.value.subarray(start, start + 4)];
  };
  afterEach(() => setHubBiomeCount(15));

  it("écrit la palette de chaque biome après l'humidité, sans la toucher", () => {
    setHubBiomeCount(ids.length);
    setHubGround(3, 0.7, 0, new Color(1, 1, 1));
    applyHubPalettes(ids);
    const forest = stylePaletteOf("forest");
    expect(written(3)).toEqual(
      [forest.saturation, forest.warmth, forest.gain, forest.green].map(
        Math.fround
      )
    );
    // (l'humidité à sa place, la 1re rangée)
    expect(HUB_LIGHT.uHubBiome.value[3]).toBeCloseTo(0.7);
    // (un biome inconnu, l'emplacement sans biome (eau, lave) : neutres)
    expect(written(5)).toEqual([...PALETTE_NEUTRAL_VECTOR]);
    expect(written(ids.length)).toEqual([...PALETTE_NEUTRAL_VECTOR]);
  });

  it("met toutes les palettes au neutre pour l'étape 3a seule (hubDebug), puis les rend", () => {
    setHubBiomeCount(ids.length);
    applyHubPalettes(ids);
    applyHubPalettes(undefined, true);
    for (let slot = 0; slot < ids.length; slot++) {
      expect(written(slot)).toEqual([...PALETTE_NEUTRAL_VECTOR]);
    }
    applyHubPalettes();
    expect(written(2)[0]).toBeCloseTo(STYLE_PALETTES["meadow"].saturation);
  });

  it("garde la palette neutre identique à son vecteur (rien changé une fois éteinte)", () => {
    expect([
      PALETTE_NEUTRAL.saturation,
      PALETTE_NEUTRAL.warmth,
      PALETTE_NEUTRAL.gain,
      PALETTE_NEUTRAL.green,
    ]).toEqual([...PALETTE_NEUTRAL_VECTOR]);
  });

  it("donne une palette mesurée à chaque biome de l'île (pas de couleur criarde)", async () => {
    const fs = await nodeFs();
    const info = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/island.json", "utf8")
    ) as { biomes: { id: string }[] };
    for (const { id } of info.biomes) {
      const palette = STYLE_PALETTES[id];
      expect(palette, id).toBeDefined();
      expect(palette.saturation, id).toBeGreaterThanOrEqual(1);
      expect(palette.saturation, id).toBeLessThanOrEqual(1.4);
      expect(Math.abs(palette.warmth), id).toBeLessThanOrEqual(0.1);
      expect(palette.gain, id).toBeGreaterThanOrEqual(0.95);
      expect(palette.gain, id).toBeLessThanOrEqual(1.1);
      expect(palette.green, id).toBeGreaterThanOrEqual(0);
      expect(palette.green, id).toBeLessThanOrEqual(0.5);
    }
    // (la neige plus froide, le sable et les roches plus chauds)
    expect(STYLE_PALETTES["snow"].warmth).toBeLessThan(0);
    for (const id of ["beach", "desert", "rock", "redcanyon"]) {
      expect(STYLE_PALETTES[id].warmth, id).toBeGreaterThan(0);
    }
  });
});
