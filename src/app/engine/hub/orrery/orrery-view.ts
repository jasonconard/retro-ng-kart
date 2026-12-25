import {
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Scene,
} from "three";
import { haloDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT, litByHub } from "../hub-light";
import { airMaterial, airMesh } from "../progression/draft-view";
import {
  BEACONS,
  CAMPFIRE,
  DOME,
  LEVEL,
  PLANETS,
  STARS,
  SUN,
  around,
  orreryLights,
  planetTurn,
  scopeTip,
  scopeTurn,
  starLights,
} from "./orrery-layout";
import {
  FIRE_HALO,
  PLANET_HALOS,
  STAR_HALO,
  SUN_HALO,
  WARM_HALO,
  armModel,
  ballModel,
  campModel,
  farModel,
  flameModel,
  groundsModel,
  headModel,
  litStarModel,
  sunModel,
} from "./orrery-models";
import type { StarRound } from "./orrery-round";

/**
 * Le Grand Planétaire, dessiné : de près le cadran, l'anneau, la coupole et le campement, de
 * loin leur silhouette. Ce qui bouge : la lunette, les planètes (à l'heure d'Orrery, la même que
 * pour les roues), les étoiles de la Casserole, le feu ; la nuit, les halos. La matière des îlots
 * et celle de l'air, tout dans les scènes dès le chargement : rien à compiler en jeu, rien
 * d'alloué par image.
 */

/** Du milieu du lieu à ses bords ; ses petites choses ne se voient que d'ici là (px) */
const SPAN = 420;
const DETAIL = 1500;
const DUSK = 0.05;
/** Un repère ne paraît jamais plus petit que cette part de sa distance */
const BEACON_LEAST = 0.016;
/** Les repères fixes, puis la lunette, puis les planètes */
const GUIDES = BEACONS.length + 1 + PLANETS.length;

interface Turning {
  arm: Mesh;
  ball: Mesh | null;
  k: number;
}

export class OrreryView {
  private readonly solid: MeshBasicMaterial;
  private readonly glow = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly near = new Group();
  private readonly detail = new Group();
  private readonly far = new Group();
  private readonly heads: Mesh[] = [];
  private readonly turning: Turning[] = [];
  private readonly afar: Turning[] = [];
  private readonly lit: Mesh[] = [];
  private readonly flame: Mesh;
  private readonly lights = orreryLights();
  private readonly stones = starLights();
  private readonly halos: InstancedMesh;
  private readonly beacons: InstancedMesh[] = [];
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly round: StarRound
  ) {
    this.solid = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.solid.name = "islets";
    for (const [name, one] of [
      ["planetaire", this.near],
      ["planetaire-detail", this.detail],
      ["planetaire-loin", this.far],
    ] as const) {
      one.name = name;
      one.position.set(SUN.x, -SUN.y, 0);
    }
    this.near.add(this.mesh(groundsModel()), this.mesh(sunModel()));
    this.far.add(this.mesh(farModel()), this.mesh(sunModel(true)));
    this.detail.add(this.mesh(campModel()));
    for (const [into, far] of [
      [this.near, false],
      [this.far, true],
    ] as const) {
      const head = this.mesh(headModel(far));
      head.position.set(DOME.x - SUN.x, SUN.y - DOME.y, 0);
      into.add(head);
      this.heads.push(head);
    }
    for (const [k, one] of PLANETS.entries()) {
      const arm = this.mesh(armModel(one));
      const ball = one.rolls ? this.mesh(ballModel(one)) : null;
      if (ball) {
        ball.position.set(one.orbit, 0, one.z);
        arm.add(ball);
      }
      this.near.add(arm);
      this.turning.push({ arm, ball, k });
      if (!one.rolls) {
        const away = this.mesh(armModel(one, true));
        this.far.add(away);
        this.afar.push({ arm: away, ball: null, k });
      }
    }
    const star = this.keep(litStarModel());
    for (const [x, y] of STARS) {
      const one = new Mesh(star, this.solid);
      one.position.set(x - SUN.x, SUN.y - y, LEVEL);
      this.near.add(one);
      this.lit.push(one);
    }
    this.flame = this.mesh(flameModel());
    this.flame.position.set(CAMPFIRE.x - SUN.x, SUN.y - CAMPFIRE.y, LEVEL);
    this.detail.add(this.flame);
    // (les halos des lampes, des pierres, puis un par étoile de la Casserole)
    const count = this.lights.length + this.stones.length + STARS.length;
    this.halos = airMesh(haloDisc(), this.glow, count, "planetaire-halos");
    for (let k = 0; k < count; k++) {
      this.halos.setColorAt(k, k < this.lights.length ? WARM_HALO : STAR_HALO);
    }
    this.halos.renderOrder = 5;
    scene.add(this.near, this.detail, this.halos);
    farScene.add(this.far);
    for (const [name, into] of [
      ["planetaire-reperes", scene],
      ["planetaire-reperes-loin", farScene],
    ] as const) {
      const one = airMesh(haloDisc(), this.glow, GUIDES, name);
      for (let k = 0; k < GUIDES; k++) {
        const own = k - BEACONS.length;
        one.setColorAt(
          k,
          k === 0
            ? SUN_HALO
            : own === 0
              ? STAR_HALO
              : own > 0
                ? PLANET_HALOS[own - 1]
                : BEACONS[k][0] === CAMPFIRE.x
                  ? FIRE_HALO
                  : WARM_HALO
        );
      }
      one.renderOrder = 5;
      into.add(one);
      this.beacons.push(one);
    }
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(this.keep(geometry), this.solid);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  /** Une image : l'heure du planétaire (s), la caméra (sur la carte, son orientation) */
  render(
    dt: number,
    clock: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null
  ) {
    this.time += dt;
    const away = Math.hypot(cameraX - SUN.x, cameraY - SUN.y);
    const close = away < Math.max(this.reach - SPAN, SPAN + 200);
    this.near.visible = close;
    this.far.visible = !close;
    this.detail.visible = close && away < DETAIL;
    for (const { arm, ball, k } of close ? this.turning : this.afar) {
      const one = PLANETS[k];
      const turn = planetTurn(one, clock);
      arm.rotation.z = -turn;
      if (ball) {
        // (elle roule sans glisser)
        ball.rotation.x = ((turn * one.orbit) / one.r) % (Math.PI * 2);
      }
    }
    for (const head of this.heads) {
      head.rotation.z = -scopeTurn(clock);
    }
    if (facing) {
      this.spot.quaternion.copy(facing);
    } else {
      this.spot.quaternion.identity();
    }
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.glow.opacity = Math.min(1, Math.max(0.5, night * 1.1));
    this.halos.visible = this.detail.visible;
    if (this.detail.visible) {
      const t = this.time;
      this.flame.scale.set(
        1 + 0.12 * Math.sin(t * 9.1),
        1 + 0.12 * Math.sin(t * 7.3 + 1),
        1 + 0.22 * Math.sin(t * 11.7) * Math.sin(t * 3.1)
      );
      for (const [k, one] of this.lit.entries()) {
        one.visible = k < this.round.count;
      }
      this.shine(night);
    }
    const [here, there] = this.beacons;
    here.visible = close && night > DUSK;
    there.visible = !close && night > DUSK;
    if (night > DUSK) {
      this.guide(close ? here : there, away, clock);
    }
  }

  /** Les repères, d'aussi loin qu'on les voie : le soleil, la coupole, la lunette, les planètes */
  private guide(mesh: InstancedMesh, away: number, clock: number) {
    const least = away * BEACON_LEAST;
    for (const [k, [x, y, z, size]] of BEACONS.entries()) {
      const dance =
        1 +
        (k === 3 ? 0.07 : 0.03) * Math.sin(this.time * (k === 3 ? 8.3 : 1.1));
      this.halo(
        mesh,
        k,
        x,
        y,
        z,
        Math.max(size, least * (k ? 1 : 2.2)) * dance
      );
    }
    const [x, y, z] = scopeTip(clock);
    this.halo(mesh, BEACONS.length, x, y, z, Math.max(58, least));
    for (const [k, one] of PLANETS.entries()) {
      const [px, py] = around(one.orbit, planetTurn(one, clock));
      this.halo(
        mesh,
        BEACONS.length + 1 + k,
        px,
        py,
        one.z,
        Math.max(one.r * 4.2, least * 0.8)
      );
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private halo(
    mesh: InstancedMesh,
    k: number,
    x: number,
    y: number,
    z: number,
    size: number
  ) {
    this.spot.position.set(x, -y, z);
    this.spot.scale.setScalar(size);
    this.spot.updateMatrix();
    mesh.setMatrixAt(k, this.spot.matrix);
  }

  /** Les lampes et les pierres la nuit ; la Casserole, le jour aussi : l'étoile qui attend bat */
  private shine(night: number) {
    const { lights, stones, halos, time, round } = this;
    const dark = night > DUSK;
    for (const [k, [x, y, z, size]] of lights.entries()) {
      this.halo(
        halos,
        k,
        x,
        y,
        z,
        dark ? size * (1 + 0.05 * Math.sin(time * 1.9 + k * 1.3)) : 0
      );
    }
    for (const [k, [x, y, z, size]] of stones.entries()) {
      this.halo(
        halos,
        lights.length + k,
        x,
        y,
        z,
        dark ? size * (1 + 0.16 * Math.sin(time * 1.3 + k * 2.1)) : 0
      );
    }
    const first = lights.length + stones.length;
    for (const [k, [x, y]] of STARS.entries()) {
      const waits = k === round.next;
      const size = waits
        ? 40 + 12 * Math.sin(time * 5)
        : k < round.count
          ? 34
          : dark
            ? 26
            : 0;
      this.halo(halos, first + k, x, y, LEVEL + (waits ? 12 : 5), size);
    }
    halos.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const one of [this.near, this.detail, this.far]) {
      one.removeFromParent();
    }
    for (const one of [this.halos, ...this.beacons]) {
      one.removeFromParent();
      one.geometry.dispose();
      one.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.glow.dispose();
    this.solid.dispose();
  }
}
