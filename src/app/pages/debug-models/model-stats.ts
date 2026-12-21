import { BufferGeometry } from "three";
import { propModel } from "../../engine/hub/hub-props";

/** Les triangles d'un décor de l'île : son modèle proche, son modèle lointain (null : aucun) */
export interface PropTriangles {
  near: number;
  far: number | null;
}

const count = (geometry: BufferGeometry | null) => {
  if (!geometry) {
    return null;
  }
  const triangles =
    (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
  geometry.dispose();
  return triangles;
};

/** Ses modèles construits (sans GPU) le temps de les compter ; `lighter` : profil léger */
export function propTriangles(type: string, lighter: boolean): PropTriangles {
  return {
    near: count(propModel(type, false, undefined, lighter)) ?? 0,
    far: count(propModel(type, true, undefined, lighter)),
  };
}
