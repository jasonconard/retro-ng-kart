import { Color } from "three";
import type { Light, Object3D } from "three";
import { uniform } from "three/tsl";
import type { Node } from "three/webgpu";

/*
 * Les lumières de three des karts et de leurs pilotes (hub-kart3d.ts HubKartLights),
 * communes à tous, et l'ombre au sol de chacun (retouches des ombres v2, 2026-12-22) :
 * la couleur d'une lumière lue par objet (un uniforme du groupe de l'objet, mis à jour
 * à chaque objet dessiné) — sa couleur, son intensité, moins la part ôtée par l'ombre
 * au sol sur CE kart. Aucune lumière de plus, aucune variante de matériau : le même
 * programme pour tous les karts, seule la valeur de l'uniforme change de l'un à l'autre.
 */

/** La lumière d'une salle : sa couleur (intensité comprise), la part que l'objet en prend */
export interface RoomLight {
  readonly color: Color;
  share(object: Object3D): number;
}

/**
 * La couleur d'une lumière (son `colorNode`, lu par AnalyticLightNode) : `light.color`
 * × `light.intensity` × (1 − `share` × l'ombre de l'objet dessiné, `shade(object)`) ;
 * dans une salle qui a sa propre lumière (`room.share(object)`, 0..1), celle de la salle
 */
export function shadedLightColor(
  light: Light,
  shade: (object: Object3D) => number,
  share: number,
  room: RoomLight
): Node {
  const color = new Color();
  return uniform(color).onObjectUpdate(({ object }: { object: Object3D }) =>
    color
      .copy(light.color)
      .multiplyScalar(light.intensity * (1 - share * shade(object)))
      .lerp(room.color, room.share(object))
  ) as unknown as Node;
}
