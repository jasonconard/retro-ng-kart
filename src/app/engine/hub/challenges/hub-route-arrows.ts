import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Color,
  DoubleSide,
  LinearSRGBColorSpace,
  Object3D,
} from "three";
import { HUB_LIGHT } from "../hub-light";
import type { ChallengeMarks } from "./challenge.service";
import {
  ARROW_GAP,
  RouteArrow,
  layArrow,
  nearestArrow,
  routeArrows,
} from "./route-arrows";
import { courseLine } from "./course-line";
import type { RoutePoint } from "./route-courses";

/**
 * Les flèches au sol d'un défi à trajet (course-line.ts) : des chevrons cyan bordés de
 * nuit (ceux des portes du contre-la-montre), peints sur la chaussée devant le kart,
 * tournés vers la suite. Vus pendant le défi seulement, et si le réglage « Flèches au
 * sol » est allumé (`marks.arrows`).
 *
 * Un seul maillage instancié (un appel de dessin), toujours ses SHOWN instances : son
 * matériau (sans lumière : lisible de nuit, un peu baissé) est fait au chargement avec
 * les autres, rien à compiler en jeu. Les flèches sont couchées sur le sol une fois
 * chacune (quand le kart s'en approche, son sol chargé) ; ensuite, à chaque image, des
 * nombres recopiés : aucune allocation.
 */

/** Les flèches dessinées : la plus proche du kart et les suivantes */
export const SHOWN = 11;
/** Elles naissent au loin et s'effacent sous le kart sur cette distance (px) */
const FADE_IN = 90;
const FADE_OUT = 30;
/** Leur opacité, leur lumière la nuit (une part de celle du jour) */
const OPACITY = 0.82;
const NIGHT_LIGHT = 0.72;
/** Dessinées après le sol, les routes et leurs ombres (comme les plaques de turbo) */
const RENDER_ORDER = 3;
const CYAN = "#2fd3ff";
const NAVY = "#1d2a44";

/** Un chevron de 1 × 1 pointé vers +y : le bord sombre, puis la peinture par-dessus */
function chevron(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  const add = (style: string, border: number) => {
    color.setStyle(style, LinearSRGBColorSpace);
    const tip = 0.5 - border * 1.3;
    const side = 0.5 - border;
    const wing = -0.12 - border * 0.35;
    const tail = -0.5 + border * 0.9;
    const notch = 0.12 + border * 0.45;
    for (const s of [-1, 1]) {
      const quad = [
        [0, tip],
        [side * s, wing],
        [side * s, tail],
        [0, notch],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(quad[k][0], quad[k][1], 0);
        colors.push(color.r, color.g, color.b);
      }
    }
  };
  add(NAVY, 0);
  add(CYAN, 0.075);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

export class HubRouteArrows {
  readonly mesh: InstancedMesh;
  private readonly material: MeshBasicMaterial;
  private line: readonly RoutePoint[] | null = null;
  private arrows: RouteArrow[] = [];
  /** Chaque flèche couchée sur le sol (sa matrice), une fois ce sol chargé */
  private laid = new Float32Array(0);
  private ready = new Uint8Array(0);
  /** La flèche la plus proche du kart */
  private near = 0;

  constructor(
    parent: Object3D,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    this.material = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: OPACITY,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.mesh = new InstancedMesh(chevron(), this.material, SHOWN);
    this.mesh.name = "route-arrows";
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = RENDER_ORDER;
    parent.add(this.mesh);
  }

  /** Une image : les flèches devant le kart, ou rien (pas de trajet, réglage éteint) */
  update(kartX: number, kartY: number, marks: ChallengeMarks | null) {
    const line = marks?.arrows ? courseLine(marks.challenge) : null;
    this.mesh.visible = line !== null;
    if (!line) {
      // (recommencé : depuis le départ, même si l'arrivée d'une boucle est à côté)
      this.near = 0;
      return;
    }
    if (line !== this.line) {
      this.line = line;
      this.arrows = routeArrows(line);
      this.laid = new Float32Array(this.arrows.length * 16);
      this.ready = new Uint8Array(this.arrows.length);
      this.near = 0;
    }
    this.near = nearestArrow(this.arrows, kartX, kartY, this.near);
    const first = this.arrows[this.near];
    // (la distance du kart à la flèche la plus proche, le long du tracé : > 0 devant)
    const ahead = (first.x - kartX) * first.dx + (first.y - kartY) * first.dy;
    const matrices = this.mesh.instanceMatrix.array as Float32Array;
    for (let n = 0; n < SHOWN; n++) {
      const k = this.near + n;
      const distance = ahead + n * ARROW_GAP;
      const scale =
        k < this.arrows.length
          ? Math.max(
              0,
              Math.min(
                1,
                (distance + FADE_OUT / 2) / FADE_OUT,
                ((SHOWN - 1) * ARROW_GAP - distance) / FADE_IN
              )
            )
          : 0;
      if (scale > 0) {
        this.lay(k);
      }
      for (let c = 0; c < 16; c++) {
        // (les trois axes à cette taille, le milieu tel quel ; cachée : un point)
        const value = scale > 0 ? this.laid[k * 16 + c] : c === 15 ? 1 : 0;
        matrices[n * 16 + c] = c < 12 ? value * scale : value;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.material.color.setScalar(
      1 - (1 - NIGHT_LIGHT) * HUB_LIGHT.uNight.value
    );
  }

  /** La flèche `k` couchée sur le sol (refaite tant qu'il n'est pas chargé) */
  private lay(k: number) {
    if (this.ready[k]) {
      return;
    }
    const arrow = this.arrows[k];
    this.ready[k] = this.loaded(arrow.x, arrow.y) ? 1 : 0;
    layArrow(arrow, this.heightAt, this.laid, k * 16);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.material.dispose();
  }
}
