import type { Color, IUniform, Texture } from "three";
import type { HubLitExtra } from "./hub-node-materials";

/*
 * The props' materials with a look of their own (hub-props.ts): litByHub's TSL
 * extensions (built in hub/tsl/hub-props.tsl.ts, read through hubNodes().props).
 * Types only: this module imports nothing at run time. Each extension reads the
 * uniform objects of its material (its sway, its spin) and the numbers of
 * hub-props.ts (propShaderNumbers).
 */

/** A swaying material's own uniforms (hub-props.ts swayMaterial, partSwayMaterial) */
export interface SwayUniforms {
  uSwayHeight: IUniform<number>;
  uSwayBend: IUniform<number>;
  uSwayLeaves: IUniform<number>;
  /** The parts kept still (partSwayMaterial) */
  uSwayStill?: IUniform<number>;
  /** How far the kart lays it down (swayMaterial, a low plant) */
  uSwayTrample?: IUniform<number>;
}

/** A spinning material's own uniforms (hub-props.ts spinMaterial) */
export interface SpinUniforms {
  uSpinHeight: IUniform<number>;
  uSpinSpeed: IUniform<number>;
  uSpinCurrent: IUniform<number>;
  uSpinDay: IUniform<number>;
}

/** The signposts' names (hub-props.ts SIGNPOST_NAMES) */
export interface SignpostNames {
  uSignNames: IUniform<Texture>;
  uSignRows: IUniform<number>;
}

/** litByHub's extensions of the props with a look of their own */
export interface HubPropNodes {
  /** partMaterial: the variant parts (PART_VERTEX: hidden ones folded, cabins, beacons) */
  parts(): HubLitExtra;
  /** signpostMaterial: the parts, the site's name on the arrows */
  signpost(names: SignpostNames): HubLitExtra;
  /** partSwayMaterial: the parts swaying in the wind (but the still ones) */
  partSway(uniforms: SwayUniforms): HubLitExtra;
  /** swayMaterial: swaying in the wind (and laid down by the kart: `trample`) */
  sway(uniforms: SwayUniforms, trample: boolean): HubLitExtra;
  /** spinMaterial: the spinning part (about the model's y, or upright: z) */
  spin(uniforms: SpinUniforms, upright: boolean): HubLitExtra;
  /** beamMaterial: les faisceaux, éteints à `reach` de leur axe (unités du modèle) */
  beam(uniforms: SpinUniforms, reach: number): HubLitExtra;
  /** tintMaterial: the glowing parts tinted by the instance (`hubTint`) */
  tint(): HubLitExtra;
  /** waterfallMaterial: the falls' streaks, no cover */
  waterfall(): HubLitExtra;
  /** mistMaterial: the falls' mist swaying and breathing */
  mist(): HubLitExtra;
  /** dustDevilMaterial: Tharsis' dust devils, faded up their column */
  dustDevil(): HubLitExtra;
  /** signalMaterial: the traffic lights' lamps, red then green */
  signal(off: Color): HubLitExtra;
  /**
   * La circulation (traffic/hub-traffic.ts) : la peinture de chaque exemplaire
   * (`trafficPaint`), ses phares, ses feux arrière (`trafficBrake`), l'enseigne du taxi
   */
  traffic(): HubLitExtra;
  /** worksMaterial: the parts, the machinery turning, rocking, sliding; the clocks */
  works(): HubLitExtra;
  /** mineMaterial: the parts, the mine's life (wagon, lift, drops, puddles) */
  mine(): HubLitExtra;
  /** steamMaterial: the parts, the steam's puffs; its moonlight at night */
  steam(): HubLitExtra;
}
