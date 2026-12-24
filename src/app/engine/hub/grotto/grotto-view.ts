import {
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  type InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  type Scene,
} from "three";
import { litByHub } from "../hub-light";
import { airMaterial, airMesh, leafGeometry } from "../progression/draft-view";
import {
  BREACH,
  GROTTO,
  NEWTS,
  SHAFT,
  caveFloor,
  newtFear,
} from "./grotto-layout";
import {
  airModel,
  caveModel,
  fallAt,
  newtModel,
  rockModel,
} from "./grotto-models";

/**
 * La Grotte engloutie, dessinée : le rocher et sa caverne de près, sa silhouette et sa
 * cascade dans la scène lointaine ; l'eau qui tombe, la poussière du puits de lumière,
 * les tritons. La matière des îlots et celle de l'air (canyon-view.ts) : tout est dans
 * les scènes dès le chargement, rien à compiler en jeu, rien d'alloué par image.
 */

/** Son étendue (px) : dessiné de près tant qu'il en reste un bout à portée */
const REACH = 320;
/** Ce qui bouge ne se voit que d'ici là (px) */
const DETAIL = 1100;
const DROPS = 26;
const MOTES = 22;

export class GrottoView {
  private readonly rock: MeshBasicMaterial;
  private readonly air: MeshBasicMaterial;
  private readonly near = new Group();
  private readonly far: Mesh;
  private readonly newts: { mesh: Mesh; fear: number }[];
  private readonly bits: InstancedMesh;
  private readonly geometries: BufferGeometry[] = [];
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number
  ) {
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    this.air = airMaterial();
    const { near } = this;
    near.add(
      new Mesh(this.keep(rockModel()), this.rock),
      new Mesh(this.keep(caveModel()), this.rock)
    );
    const newt = this.keep(newtModel());
    this.newts = NEWTS.map(() => {
      const mesh = new Mesh(newt, this.rock);
      mesh.name = "grotto-newt";
      near.add(mesh);
      return { mesh, fear: 0 };
    });
    const veil = new Mesh(this.keep(airModel()), this.air);
    veil.renderOrder = 5;
    this.bits = airMesh(leafGeometry(), this.air, DROPS + MOTES, "grotto-bits");
    this.bits.renderOrder = 6;
    const tint = new Color();
    for (let k = 0; k < DROPS + MOTES; k++) {
      this.bits.setColorAt(k, tint.set(k < DROPS ? "#ffffff" : "#fff0c0"));
    }
    near.add(veil, this.bits);
    this.far = new Mesh(this.keep(rockModel(true)), this.rock);
    for (const one of [near, this.far]) {
      one.name = "grotto";
      one.position.set(GROTTO.x, -GROTTO.y, 0);
    }
    scene.add(near);
    farScene.add(this.far);
  }

  /** Une image : la caméra (carte), le kart (les tritons s'en méfient) */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kartX: number,
    kartY: number
  ) {
    this.time += dt;
    const away = Math.hypot(cameraX - GROTTO.x, cameraY - GROTTO.y);
    this.near.visible = away < this.reach - REACH;
    this.far.visible = !this.near.visible;
    const close = this.near.visible && away < DETAIL;
    this.bits.visible = close;
    for (const { mesh } of this.newts) {
      mesh.visible = close;
    }
    if (close) {
      this.fall();
      this.sleep(dt, kartX - GROTTO.x, kartY - GROTTO.y);
    }
  }

  /** L'eau qui file dans la cascade, la poussière dans le rayon du puits */
  private fall() {
    const { spot, time } = this;
    for (let k = 0; k < DROPS + MOTES; k++) {
      const own = (k * 0.618_034) % 1;
      const side = ((k * 0.754_878) % 1) * 2 - 1;
      if (k < DROPS) {
        const t = (own + time * (0.75 + 0.3 * own)) % 1;
        const [y, z] = fallAt(t * t);
        spot.position.set(BREACH.x + side * 13, -y - 1.2, z);
        spot.rotation.set(Math.PI / 2, 0, 0);
        spot.scale.set(1.6, 3 + 5 * t, 1);
      } else {
        const a = own * 40 + time * 0.12;
        const r = SHAFT.r * Math.abs(side);
        spot.position.set(
          SHAFT.x + 5 + Math.cos(a) * r,
          -SHAFT.y - 7 + Math.sin(a) * r,
          150 - ((own * 140 + time * (3 + 3 * own)) % 140)
        );
        spot.rotation.set(time * 0.6 + k, time * 0.4 + k * 2, a);
        spot.scale.setScalar(0.55);
      }
      spot.updateMatrix();
      this.bits.setMatrixAt(k, spot.matrix);
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }

  private sleep(dt: number, x: number, y: number) {
    for (const [k, one] of this.newts.entries()) {
      const { mesh } = one;
      const home = NEWTS[k];
      const [tx, ty] = home.to;
      one.fear = newtFear(one.fear, Math.hypot(x - home.x, y - home.y), dt);
      const t = one.fear * one.fear * (3 - 2 * one.fear);
      const [px, py] = [home.x + (tx - home.x) * t, home.y + (ty - home.y) * t];
      const floor = caveFloor(px, py);
      const breath = 0.25 * Math.sin(this.time * 1.7 + k * 2);
      mesh.position.set(px, -py, Number.isNaN(floor) ? 0.4 - 7 * t : floor);
      // (le nez vers l'eau, il ondule en filant)
      const wag = one.fear > 0 && one.fear < 1 ? 0.35 : 0.04;
      mesh.rotation.z =
        Math.atan2(home.y - ty, tx - home.x) +
        wag * Math.sin(this.time * 17 + k);
      mesh.scale.set(1.1, 1.1, 1.1 + breath * 0.3);
    }
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    this.near.removeFromParent();
    this.far.removeFromParent();
    this.bits.dispose();
    this.bits.geometry.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.air.dispose();
    this.rock.dispose();
  }
}
