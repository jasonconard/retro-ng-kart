import { Color, IUniform, Material, Vector4 } from "three";
import { hubNodes, untranslated } from "../hub-node-materials";

/** Les nombres des matières du grand fond (hub/tsl/hub-deep.tsl.ts), changés par image */
export interface DeepUniforms extends Record<string, IUniform> {
  /** Le temps (s) */
  uDeepTime: IUniform<number>;
  /** L'eau au loin, vers le haut, vers le bas */
  uDeepWater: IUniform<Color>;
  uDeepTop: IUniform<Color>;
  uDeepLow: IUniform<Color>;
  uDeepSun: IUniform<Color>;
  uDeepAmbient: IUniform<Color>;
  /** Le kart (scène) et la force de sa lampe */
  uDeepKart: IUniform<Vector4>;
  /**
   * Jusqu'où on y voit (px), la profondeur où il ne reste qu'un tiers du jour (px), la
   * force des caustiques, celle des rayons
   */
  uDeepLook: IUniform<Vector4>;
}

export type DeepMaterialId = "ground" | "sea" | "swim" | "light";

/** Les constructeurs des matières (hub/tsl/hub-deep.tsl.ts) */
export type DeepNodes = Record<
  DeepMaterialId,
  (uniforms: DeepUniforms) => Material
>;

export function deepUniforms(): DeepUniforms {
  return {
    uDeepTime: { value: 0 },
    uDeepWater: { value: new Color(0.13, 0.55, 0.72) },
    uDeepTop: { value: new Color(0.5, 0.85, 0.95) },
    uDeepLow: { value: new Color(0.03, 0.2, 0.36) },
    uDeepSun: { value: new Color(0.95, 0.98, 0.9) },
    uDeepAmbient: { value: new Color(0.42, 0.55, 0.66) },
    uDeepKart: { value: new Vector4(0, 0, 0, 0) },
    uDeepLook: { value: new Vector4(640, 420, 0.7, 1) },
  };
}

/** Une matière du fond (dans les tests, sans moteur de rendu : une matière vide) */
export function deepMaterial(
  id: DeepMaterialId,
  uniforms: DeepUniforms
): Material {
  return hubNodes()?.deep[id](uniforms) ?? untranslated(uniforms);
}
