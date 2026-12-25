import {
  type BufferGeometry,
  Color,
  Group,
  type InstancedMesh,
  Mesh,
  Object3D,
  type Quaternion,
  type Scene,
} from "three";
import { haloDisc } from "../brumevase/brumevase-models";
import { airMaterial, airMesh } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import {
  bellModel,
  clueModel,
  lightModel,
  pillarModel,
  standModel,
} from "./hideout-models";
import { PILLARS } from "./hideouts";
import type { TreasureHunt } from "./treasure-hunt";
import { treasureModel } from "./treasure-models";
import { TREASURES, type Treasure } from "./treasures";

/**
 * Les trésors légendaires dessinés sur l'île (treasures.ts) : leurs indices, leurs pitons,
 * leurs lampions, l'objet qui tourne et sa lueur, d'autant plus vive qu'on approche. La
 * matière des îlots et celle de l'air, tout dans les scènes dès le chargement : rien à
 * compiler en jeu, rien d'alloué par image.
 */

/** Un objet, un indice se voient d'aussi près de la caméra (px) */
const SEEN = 620;
const LIGHTS_SEEN = 900;
/** La lueur : naît là, entière ici */
const GLOW_FROM = 430;
const GLOW_FULL = 150;
const GLOW = 24;
const LIGHT_GLOW = 13;
const GOLD_HALO = new Color("#ffcf66");
const FIREFLY = new Color("#d9ff7a");

interface Shown {
  one: Treasure;
  /** L'objet et ce qui le porte */
  spot: Group;
  turning: Group;
  bell: Mesh | null;
  clue: Mesh;
  lamps: { off: Mesh; on: Mesh }[];
}

export class TreasuresView {
  private readonly solid = tinyMaterial();
  private readonly glow = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly parts: Object3D[] = [];
  private readonly shown: Shown[] = [];
  private readonly pillars: { near: Mesh; far: Mesh; x: number; y: number }[] =
    [];
  private readonly halos: InstancedMesh;
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly hunt: TreasureHunt
  ) {
    const plinth = this.keep(standModel(false));
    const raft = this.keep(standModel(true));
    const bell = this.keep(bellModel());
    let halos = TREASURES.length;
    for (const one of TREASURES) {
      const spot = new Group();
      spot.name = `tresor-${one.id}`;
      spot.position.set(one.x, -one.y, one.z);
      spot.scale.setScalar(one.size);
      if (one.stand !== "rien") {
        spot.add(this.mesh(one.stand === "radeau" ? raft : plinth));
      }
      const turning = new Group();
      turning.position.z = 2.8;
      turning.add(this.mesh(this.keep(treasureModel(one.id))));
      spot.add(turning);
      const cage = one.lights ? this.mesh(bell) : null;
      if (cage) {
        cage.position.z = 1.4;
        spot.add(cage);
      }
      const { clue } = one;
      const prop = this.mesh(this.keep(clueModel(clue.kind, one.id)));
      prop.name = `indice-${one.id}`;
      prop.position.set(clue.x, -clue.y, clue.z);
      // (modelé face au sud de la scène : le cap 0)
      prop.rotation.z = (clue.way * Math.PI) / 180;
      const { lights } = one;
      const off = lights && this.keep(lightModel(lights.look, false));
      const on = lights && this.keep(lightModel(lights.look, true));
      const lamps = (lights?.at ?? []).map(([x, y, z]) => {
        const pair = { off: this.mesh(off!), on: this.mesh(on!) };
        for (const lamp of [pair.off, pair.on]) {
          lamp.name = `lampion-${one.id}`;
          lamp.position.set(x, -y, z);
          scene.add(lamp);
          this.parts.push(lamp);
        }
        return pair;
      });
      halos += lamps.length;
      scene.add(spot, prop);
      this.parts.push(spot, prop);
      this.shown.push({ one, spot, turning, bell: cage, clue: prop, lamps });
    }
    for (const pillar of PILLARS) {
      const near = this.mesh(this.keep(pillarModel(pillar)));
      const far = this.mesh(this.keep(pillarModel(pillar, true)));
      for (const mesh of [near, far]) {
        mesh.name = `piton-${pillar.id}`;
        mesh.position.set(pillar.x, -pillar.y, pillar.top);
        this.parts.push(mesh);
      }
      scene.add(near);
      farScene.add(far);
      this.pillars.push({ near, far, x: pillar.x, y: pillar.y });
    }
    this.halos = airMesh(haloDisc(), this.glow, halos, "tresors-lueurs");
    let k = 0;
    for (const { one, lamps } of this.shown) {
      this.halos.setColorAt(k++, GOLD_HALO);
      for (let n = 0; n < lamps.length; n++) {
        this.halos.setColorAt(
          k++,
          one.lights?.look === "luciole" ? FIREFLY : GOLD_HALO
        );
      }
    }
    this.halos.renderOrder = 5;
    this.glow.opacity = 0.75;
    scene.add(this.halos);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(geometry, this.solid);
  }

  /** Une image ; (x, y) : la caméra sur la carte ; `lit` : la lanterne spectrale brûle */
  render(dt: number, x: number, y: number, facing: Quaternion, lit: boolean) {
    this.time += dt;
    for (const one of this.pillars) {
      one.near.visible = Math.hypot(x - one.x, y - one.y) < this.reach - 80;
      one.far.visible = !one.near.visible;
    }
    const { spot: halo, halos, time } = this;
    halo.quaternion.copy(facing);
    let k = 0;
    let any = false;
    for (const { one, spot, turning, bell, clue, lamps } of this.shown) {
      clue.visible = Math.hypot(x - one.clue.x, y - one.clue.y) < SEEN;
      const away = Math.hypot(x - one.x, y - one.y);
      const there = this.hunt.shown(one, lit);
      spot.visible = away < SEEN && (!one.ghost || lit);
      turning.visible = there;
      const locked = this.hunt.locked(one);
      if (spot.visible) {
        const swell =
          one.stand === "radeau" ? 0.7 * Math.sin(time * 1.4 + one.x) : 0;
        spot.position.z = one.z + swell;
        turning.rotation.z = time * 0.5;
        turning.position.z = 2.8 + 0.7 * (1 + Math.sin(time * 1.7));
        if (bell) {
          bell.visible = there && locked;
        }
      }
      const near = Math.min(
        1,
        Math.max(0, (GLOW_FROM - away) / (GLOW_FROM - GLOW_FULL))
      );
      const size =
        there && spot.visible
          ? GLOW * one.size * near * (1 + 0.12 * Math.sin(time * 2.3))
          : 0;
      halo.position.set(one.x, -one.y, one.z + 10 * one.size);
      this.shine(k++, size);
      any ||= size > 0;
      const around = away < LIGHTS_SEEN && (!one.ghost || lit);
      for (const [n, { off, on }] of lamps.entries()) {
        const lamp = this.hunt.lightOn(one, n) || !there;
        off.visible = around && !lamp;
        on.visible = around && lamp;
        const [lx, ly, lz] = one.lights!.at[n];
        const up =
          one.lights!.look === "luciole"
            ? 2.4 * Math.sin(time * 2 + n * 2.1)
            : 0.6 * Math.sin(time * 1.6 + n * 2.1);
        off.position.z = on.position.z = lz + up;
        halo.position.set(lx, -ly, lz + up + 11);
        const bright = around && (lamp || one.ghost) ? 1 : 0;
        this.shine(
          k++,
          bright *
            LIGHT_GLOW *
            (lamp ? 1.4 : 0.8 + 0.2 * Math.sin(time * 5 + n))
        );
        any ||= bright > 0;
      }
    }
    halos.visible = any;
    if (any) {
      halos.instanceMatrix.needsUpdate = true;
    }
  }

  private shine(k: number, size: number) {
    this.spot.scale.setScalar(size);
    this.spot.updateMatrix();
    this.halos.setMatrixAt(k, this.spot.matrix);
  }

  dispose() {
    for (const part of this.parts) {
      part.removeFromParent();
    }
    this.halos.removeFromParent();
    this.halos.geometry.dispose();
    this.halos.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.solid.dispose();
    this.glow.dispose();
  }
}
