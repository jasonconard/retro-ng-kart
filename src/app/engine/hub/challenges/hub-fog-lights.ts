import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
} from "three";
import { gatePosts } from "./challenge-courses";
import type { SkyState } from "../time-of-day";
import type { ChallengeMarks } from "./challenge.service";
import { WISP_EVERY, fogWay, isFoggy } from "./fog-way";
import { type RouteArrow, nearestArrow } from "./route-arrows";

/**
 * LES LANTERNES DANS LA BRUME (2026-12-29) : on n'y voit qu'à deux ou trois longueurs de
 * kart, et seules la prochaine lueur et la suivante percent. Des feux flottent au-dessus
 * du chemin entre les portes, celles-ci ont une lueur à chaque poteau. Le parcours n'a
 * pas de flèches au sol (course-line.ts) : on va de lumière en lumière.
 *
 * Un maillage instancié, sans brouillard, fait au chargement ; rien n'est alloué par
 * image.
 */

/** Les feux montrés devant, les portes montrées (deux poteaux chacune) */
const WISPS = 2;
const GATES = 2;
const LIGHTS = WISPS + GATES * 2;
/** Le rayon d'une lueur ; elle grossit au loin pour rester lisible */
const RADIUS = 9;
const FAR = 170;
/** Un feu au-dessus du chemin, une lanterne en haut de son poteau (px) */
const FLOAT = 17;
const POST = 18;

/** La brume d'un parcours aux lanternes : où elle commence, où l'on ne voit plus rien */
export const LANTERN_FOG = [8, 78] as const;

/** Ce défi se court dans la brume */
export const inFog = (marks: ChallengeMarks | null): boolean =>
  !!marks && isFoggy(marks.challenge);

/** Le ciel derrière cette brume (0..1) : plus que sa couleur, ni soleil, ni étoiles */
export function veilSky(
  sky: Pick<
    SkyState,
    "skyTop" | "skyHorizon" | "sunVisible" | "moonVisible" | "stars"
  >,
  veil: number
) {
  if (veil > 0) {
    sky.skyTop.lerp(sky.skyHorizon, veil);
    sky.sunVisible *= 1 - veil;
    sky.moonVisible *= 1 - veil;
    sky.stars *= 1 - veil;
  }
}

/** Un disque : un cœur clair, puis la lueur jusqu'à rien */
function halo(): BufferGeometry {
  const rings = [
    [0, 1, 0.98, 0.86, 1],
    [0.24, 1, 0.94, 0.62, 1],
    [0.34, 1, 0.74, 0.25, 0.62],
    [0.62, 1, 0.62, 0.16, 0.24],
    [1, 1, 0.55, 0.1, 0],
  ];
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 20;
  const push = (ring: number[], k: number) => {
    const a = (k / sides) * Math.PI * 2;
    positions.push(Math.cos(a) * ring[0], 0, Math.sin(a) * ring[0]);
    colors.push(ring[1], ring[2], ring[3], ring[4]);
  };
  for (let r = 1; r < rings.length; r++) {
    for (let k = 0; k < sides; k++) {
      for (const [ring, at] of [
        [r - 1, k],
        [r, k],
        [r, k + 1],
        [r - 1, k],
        [r, k + 1],
        [r - 1, k + 1],
      ]) {
        push(rings[ring], at);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  return geometry;
}

export class HubFogLights {
  readonly mesh: InstancedMesh;
  private readonly material: MeshBasicMaterial;
  private challenge: ChallengeMarks["challenge"] | null = null;
  private way: RouteArrow[] = [];
  private near = 0;
  private count = 0;

  constructor(
    parent: Object3D,
    private readonly heightAt: (x: number, y: number) => number
  ) {
    this.material = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      fog: false,
    });
    this.mesh = new InstancedMesh(halo(), this.material, LIGHTS);
    this.mesh.name = "fog-lights";
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    parent.add(this.mesh);
  }

  update(
    now: number,
    kartX: number,
    kartY: number,
    marks: ChallengeMarks | null
  ) {
    const route = inFog(marks) ? marks!.challenge.theme!.course.route : null;
    this.mesh.visible = !!route;
    if (!route || !marks) {
      return;
    }
    if (marks.challenge !== this.challenge) {
      this.challenge = marks.challenge;
      this.way = fogWay(route.path);
      this.near = 0;
    }
    this.count = 0;
    this.near = nearestArrow(this.way, kartX, kartY, this.near);
    const first = (Math.floor(this.near / WISP_EVERY) + 1) * WISP_EVERY;
    for (let k = 0; k < WISPS; k++) {
      const at = this.way[first + k * WISP_EVERY];
      if (at) {
        const bob = Math.sin(now / 420 + first + k * 2) * 1.6;
        this.put(kartX, kartY, at.x, at.y, FLOAT + bob);
      }
    }
    const next = marks.next < 0 ? route.gates.length : marks.next;
    for (let k = 0; k < GATES; k++) {
      const gate =
        next + k === route.gates.length ? route.finish : route.gates[next + k];
      if (gate) {
        for (const [x, y] of gatePosts(gate)) {
          this.put(kartX, kartY, x, y, POST);
        }
      }
    }
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Une lueur, tournée vers le kart */
  private put(kx: number, ky: number, x: number, y: number, lift: number) {
    const d = Math.max(1, Math.hypot(x - kx, y - ky));
    const size = RADIUS * Math.max(1, Math.min(3.2, d / FAR));
    const [dx, dy] = [(x - kx) / d, (y - ky) / d];
    const m = this.mesh.instanceMatrix.array;
    const o = this.count++ * 16;
    // (la droite, la profondeur, le haut, le milieu ; monde : x, -y, z)
    m[o] = dy * size;
    m[o + 1] = dx * size;
    m[o + 2] = m[o + 3] = 0;
    m[o + 4] = dx * size;
    m[o + 5] = -dy * size;
    m[o + 6] = m[o + 7] = 0;
    m[o + 8] = m[o + 9] = 0;
    m[o + 10] = size;
    m[o + 11] = 0;
    m[o + 12] = x;
    m[o + 13] = -y;
    m[o + 14] = this.heightAt(x, y) + lift;
    m[o + 15] = 1;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.material.dispose();
  }
}
