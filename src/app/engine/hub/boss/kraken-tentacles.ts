import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Material,
  Mesh,
} from "three";

/**
 * Les tentacules du Kraken, pliés sur le processeur le long d'une courbe : tous dans un
 * seul maillage (un seul dessin, quel que soit leur nombre), refait à chaque image sans
 * rien allouer. Le modèle (boss-kraken.glb, « Kraken_tentacle ») est droit ; une pose
 * (`Curve`) dit où passe son milieu, de sa racine à son bout.
 *
 * Une courbe tient dans le plan vertical de son angle : `r` (px du milieu, vers
 * (sin, cos) sur la carte), `z` (px), `w` (px de côté).
 */

/** Les points d'une courbe */
export const STATIONS = 15;

export interface Curve {
  /** Son angle (rad), son milieu (carte, px), son rayon à la racine (px) */
  angle: number;
  x: number;
  y: number;
  thick: number;
  readonly r: Float32Array;
  readonly z: Float32Array;
  readonly w: Float32Array;
}

export const curve = (): Curve => ({
  angle: 0,
  x: 0,
  y: 0,
  thick: 9,
  r: new Float32Array(STATIONS),
  z: new Float32Array(STATIONS),
  w: new Float32Array(STATIONS),
});

/**
 * Une courbe déroulée : partie de (r0, z0), longue de `length`, son élévation donnée le
 * long d'elle par `rise(t)` (rad : 0 à plat vers le dehors, π/2 tout droit)
 */
export function unroll(
  out: Curve,
  r0: number,
  z0: number,
  length: number,
  rise: (t: number) => number,
  sway = 0
) {
  const step = length / (STATIONS - 1);
  let r = r0;
  let z = z0;
  for (let k = 0; k < STATIONS; k++) {
    const t = k / (STATIONS - 1);
    out.r[k] = r;
    out.z[k] = z;
    out.w[k] = sway * t * t;
    const angle = rise(t + 0.5 / (STATIONS - 1));
    r += Math.cos(angle) * step;
    z += Math.sin(angle) * step;
  }
}

/** Le modèle droit : chaque point le long (t), en travers (x), vers le dos (y) */
export interface TentacleModel {
  t: Float32Array;
  x: Float32Array;
  y: Float32Array;
  /** Ses normales (en travers, vers le dos, le long), ses couleurs */
  normal: Float32Array;
  color: Float32Array;
  index: Uint32Array;
}

/** Du maillage du fichier (glTF : +Y le long, +Z son dessous) au modèle à plier */
export function tentacleModel(geometry: BufferGeometry): TentacleModel {
  const spots = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  const count = spots.count;
  const model: TentacleModel = {
    t: new Float32Array(count),
    x: new Float32Array(count),
    y: new Float32Array(count),
    normal: new Float32Array(count * 3),
    color: Float32Array.from(geometry.getAttribute("color").array),
    index: Uint32Array.from(geometry.getIndex()!.array),
  };
  for (let k = 0; k < count; k++) {
    model.t[k] = Math.min(1, Math.max(0, spots.getY(k)));
    model.x[k] = spots.getX(k);
    model.y[k] = -spots.getZ(k);
    model.normal[k * 3] = normals.getX(k);
    model.normal[k * 3 + 1] = -normals.getZ(k);
    model.normal[k * 3 + 2] = normals.getY(k);
  }
  return model;
}

export class Tentacles {
  readonly mesh: Mesh;
  private readonly spots: Float32Array;
  private readonly normals: Float32Array;
  private readonly spotsAt: BufferAttribute;
  private readonly normalsAt: BufferAttribute;
  private used = 0;

  constructor(
    private readonly model: TentacleModel,
    /** Au plus */
    private readonly max: number,
    material: Material
  ) {
    const count = model.t.length;
    this.spots = new Float32Array(count * max * 3);
    this.normals = new Float32Array(count * max * 3);
    const colors = new Float32Array(count * max * 3);
    const index = new Uint32Array(model.index.length * max);
    for (let n = 0; n < max; n++) {
      colors.set(model.color, n * count * 3);
      for (let i = 0; i < model.index.length; i++) {
        index[n * model.index.length + i] = model.index[i] + n * count;
      }
    }
    const geometry = new BufferGeometry();
    this.spotsAt = new BufferAttribute(this.spots, 3);
    this.normalsAt = new BufferAttribute(this.normals, 3);
    this.spotsAt.setUsage(DynamicDrawUsage);
    this.normalsAt.setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", this.spotsAt);
    geometry.setAttribute("normal", this.normalsAt);
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  begin() {
    this.used = 0;
  }

  /** Un tentacule de plus, dans cette pose */
  put(pose: Curve) {
    if (this.used >= this.max) {
      return;
    }
    const { model, spots, normals } = this;
    const count = model.t.length;
    let at = this.used * count * 3;
    this.used++;
    const sin = Math.sin(pose.angle);
    const cos = Math.cos(pose.angle);
    const last = STATIONS - 1;
    for (let k = 0; k < count; k++, at += 3) {
      const s = model.t[k] * last;
      const i = Math.min(last - 1, Math.floor(s));
      const f = s - i;
      const dr = pose.r[i + 1] - pose.r[i];
      const dz = pose.z[i + 1] - pose.z[i];
      const long = Math.hypot(dr, dz) || 1;
      const tr = dr / long;
      const tz = dz / long;
      const r = pose.r[i] + dr * f;
      const z = pose.z[i] + dz * f;
      const w = pose.w[i] + (pose.w[i + 1] - pose.w[i]) * f;
      const across = w + model.x[k] * pose.thick;
      const back = model.y[k] * pose.thick;
      // (le dos : à gauche de sa route dans son plan, (-tz, tr))
      const out = r - tz * back;
      // (le monde : y vers le nord, -y de la carte ; son côté : (cos, sin))
      spots[at] = pose.x + sin * out + cos * across;
      spots[at + 1] = -pose.y - cos * out + sin * across;
      spots[at + 2] = z + tr * back;
      const nx = model.normal[k * 3];
      const ny = model.normal[k * 3 + 1];
      const nt = model.normal[k * 3 + 2];
      const flat = tr * nt - tz * ny;
      normals[at] = sin * flat + cos * nx;
      normals[at + 1] = -cos * flat + sin * nx;
      normals[at + 2] = tz * nt + tr * ny;
    }
  }

  end() {
    this.mesh.visible = this.used > 0;
    this.mesh.geometry.setDrawRange(0, this.used * this.model.index.length);
    this.spotsAt.needsUpdate = true;
    this.normalsAt.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}
