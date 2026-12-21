import { Vector4 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import {
  HUB_STYLE,
  SHADOW_DEPTH_DAY,
  shadowTintAt,
  updateHubStyle,
} from "./hub-style";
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
