import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Scene,
} from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { litByHub } from "../hub-light";
import type { SkyIslet, Updraft } from "./glider";

/**
 * Où l'on plane, dessiné (glide-places.ts, les mêmes nombres) : les COURANTS D'AIR, des
 * rubans blancs qui montent en tournant dans leur colonne (un seul maillage instancié
 * pour tous, le courant le plus proche seulement) ; les petites ÎLES DU CIEL (un maillage
 * chacune, le même en petit dans la scène lointaine). Présents dès le chargement : rien
 * à préparer en roulant.
 */

/** Un courant se voit d'aussi loin (px) */
const DRAFT_SEEN = 1500;
/** Ses rubans : combien, leur montée (px par s), leur tour (rad par s) */
const RIBBONS = 26;
const RIBBON_CLIMB = 46;
const RIBBON_TURN = 0.9;
/** Une île du ciel : de près jusque-là (px), au-delà la scène lointaine */
const ROCK_COLORS = ["#b98a5e", "#a87850", "#c79a6a", "#94683f"];
const GRASS_COLORS = ["#6fae45", "#7dbb4c", "#63a03e"];

const at = (list: readonly string[], k: number) => list[k % list.length];

/** Un arc de ruban (rayon 1, fin aux deux bouts), debout, vers +y en son milieu */
function ribbon(): BufferGeometry {
  const parts = 7;
  const spots: number[] = [];
  const put = (k: number, side: number): [number, number, number] => {
    const t = k / parts;
    const a = (t - 0.5) * 1.25;
    const wide = Math.sin(t * Math.PI) * 0.5;
    return [Math.sin(a), Math.cos(a), side * wide + (t - 0.5) * 1.6];
  };
  for (let k = 0; k < parts; k++) {
    const [a, b, c, d] = [put(k, -1), put(k, 1), put(k + 1, -1), put(k + 1, 1)];
    spots.push(...a, ...b, ...c, ...b, ...d, ...c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  return geometry;
}

/** Une île du ciel : son herbe plate, son rocher en pointe dessous, un pin, une borne */
export function isletModel(islet: SkyIslet, seed: number): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed + 3);
  b.albedo = true;
  const sides = 18;
  const r = islet.radius;
  const wobble = (ring: number, side: number) =>
    1 +
    (ring === 0 ? 0.02 : 0.09) *
      Math.sin((side % sides) * 2.4 + ring * 1.7 + seed);
  const rings: readonly [number, number][] = [
    [1.03, 0],
    [1.07, -5],
    [0.94, -17],
    [0.7, -34],
    [0.46, -52],
    [0.2, -74],
  ];
  const spot = (ring: number, side: number): Vec => {
    const [share, z] = rings[ring];
    const a = ((side + (ring % 2) * 0.5) / sides) * Math.PI * 2;
    const far = r * share * wobble(ring, side);
    return [Math.cos(a) * far, Math.sin(a) * far, (z * r) / 72];
  };
  for (let side = 0; side < sides; side++) {
    // (le dessus : deux couronnes de verts, plat comme le sol du kart)
    const [o, p] = [spot(0, side), spot(0, side + 1)];
    const half = (v: Vec): Vec => [v[0] * 0.55, v[1] * 0.55, 0];
    b.tri([0, 0, 0], half(o), half(p), at(GRASS_COLORS, side));
    b.tri(half(o), o, p, at(GRASS_COLORS, side + 1));
    b.tri(half(o), p, half(p), at(GRASS_COLORS, side + 2));
    for (let ring = 0; ring + 1 < rings.length; ring++) {
      const color =
        ring === 0 ? "#4f8636" : at(ROCK_COLORS, ring * 3 + side * 5);
      const [a, c] = [spot(ring, side), spot(ring, side + 1)];
      const [d, e] = [spot(ring + 1, side), spot(ring + 1, side + 1)];
      b.tri(a, d, c, color);
      b.tri(c, d, e, color);
    }
    b.tri(
      spot(5, side),
      [0, 0, (-96 * r) / 72],
      spot(5, side + 1),
      ROCK_COLORS[3]
    );
  }
  // Un pin penché au bord, une borne de pierre coiffée d'or (ni l'un ni l'autre n'arrête)
  const px = -r * 0.8;
  b.prism([px, 0, 0], [px - 4, 2, 15], 1.7, 1, 5, "#6b4a30");
  b.blob([px - 5, 2, 17], 9, 4, "#3f7d3a");
  b.blob([px + 1, -3, 22], 7, 3.4, "#4d9145");
  b.prism([0, r * 0.86, 0], [0, r * 0.86, 6], 2, 1.6, 6, "#8d8f8a", "#e8b23a");
  const mesh = b.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  return mesh.geometry;
}

export class GliderView {
  private readonly ribbons: InstancedMesh;
  private readonly air: MeshBasicMaterial;
  private readonly rock: MeshBasicMaterial;
  private readonly islets: { islet: SkyIslet; near: Mesh; far: Mesh }[] = [];
  private readonly spot = new Object3D();
  private readonly hidden = new Matrix4().makeScale(0, 0, 0);
  private time = 0;
  private shown = true;

  constructor(
    scene: Scene,
    farScene: Scene,
    /** La caméra de près voit jusque-là (px) */
    private readonly reach: number,
    private readonly drafts: readonly Updraft[],
    islets: readonly SkyIslet[]
  ) {
    this.air = new MeshBasicMaterial({
      color: new Color("#f2fbff"),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
    });
    this.air.name = "updraft";
    this.ribbons = new InstancedMesh(ribbon(), this.air, RIBBONS);
    this.ribbons.name = "updraft";
    this.ribbons.frustumCulled = false;
    for (let k = 0; k < RIBBONS; k++) {
      this.ribbons.setMatrixAt(k, this.hidden);
    }
    scene.add(this.ribbons);
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    for (const [k, islet] of islets.entries()) {
      const geometry = isletModel(islet, k);
      const near = new Mesh(geometry, this.rock);
      const far = new Mesh(geometry, this.rock);
      for (const mesh of [near, far]) {
        mesh.name = "sky-islet-" + islet.id;
        mesh.position.set(islet.x, -islet.y, islet.top);
      }
      scene.add(near);
      farScene.add(far);
      this.islets.push({ islet, near, far });
    }
  }

  render(dt: number, cameraX: number, cameraY: number) {
    this.time += dt;
    for (const { islet, near, far } of this.islets) {
      near.visible =
        Math.hypot(cameraX - islet.x, cameraY - islet.y) <
        this.reach - islet.radius;
      far.visible = !near.visible;
    }
    let draft: Updraft | null = null;
    let best = DRAFT_SEEN;
    for (const one of this.drafts) {
      const away = Math.hypot(cameraX - one.x, cameraY - one.y);
      if (away < best) {
        best = away;
        draft = one;
      }
    }
    this.ribbons.visible = draft !== null;
    if (!draft) {
      this.shown = false;
      return;
    }
    const tall = draft.top - draft.base;
    const fade = Math.min(1, (DRAFT_SEEN - best) / 300);
    this.air.opacity = 0.42 * fade;
    for (let k = 0; k < RIBBONS; k++) {
      // (chacun son départ, son rayon, sa vitesse ; il s'amincit aux deux bouts)
      const own = (k * 0.618_034) % 1;
      const t =
        (own + (this.time * RIBBON_CLIMB * (0.75 + 0.5 * own)) / tall) % 1;
      const wide = draft.radius * (0.35 + 0.65 * ((k * 0.381_966) % 1));
      const thin = Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.5;
      this.spot.position.set(draft.x, -draft.y, draft.base + t * tall);
      this.spot.rotation.z =
        own * Math.PI * 14 + this.time * RIBBON_TURN * (1.4 - own * 0.6);
      this.spot.scale.set(wide, wide, 5.5 * thin + 0.01);
      this.spot.updateMatrix();
      this.ribbons.setMatrixAt(k, this.spot.matrix);
    }
    this.ribbons.instanceMatrix.needsUpdate = true;
    this.shown = true;
  }

  /** Un courant se voit d'ici */
  get near(): boolean {
    return this.shown;
  }

  dispose() {
    this.ribbons.removeFromParent();
    this.ribbons.geometry.dispose();
    this.ribbons.dispose();
    for (const { near, far } of this.islets) {
      near.removeFromParent();
      far.removeFromParent();
      near.geometry.dispose();
    }
    this.air.dispose();
    this.rock.dispose();
  }
}
