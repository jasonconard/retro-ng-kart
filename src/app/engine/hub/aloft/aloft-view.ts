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
import { HubRings } from "../hub-rings";
import { chestBox, chestLid } from "../islets/islet-models";
import { DraftView, airMesh, leafGeometry } from "../progression/draft-view";
import { SKY_ISLETS } from "../progression/glide-places";
import type { SkyIslet, Updraft } from "../progression/glider";
import { ALOFT_FOLK } from "./aloft-folk";
import {
  MILL_AXLE,
  NEST_BALLOONS,
  SPRING_FALL,
  SPRING_LIP,
  VANE_AT,
  aloftModel,
  balloonModel,
  folkModel,
  millBlades,
  startSock,
  vaneModel,
} from "./aloft-models";
import { aloftPlace, aloftSpot, skyIslet } from "./aloft-places";
import { DESCENT_RINGS } from "./aloft-race";

/**
 * Le ciel de la grande île, dessiné : les courants d'air (draft-view.ts) ; ses îles, de
 * près et de loin, avec ce qui y bouge (les ailes du moulin, les ballons, la girouette,
 * les coffres, la source qui tombe, les pétales) ; les anneaux de la Descente du Dragon.
 * Deux matériaux en tout, tous les maillages dans les scènes dès le chargement.
 */

/** Ce qui est petit ou qui bouge ne se dessine que d'ici là (px) */
const DETAIL = 1500;
const CHEST_SCALE = 0.62;
/** Les gouttes et les pétales */
const MOTES = 40;
/** Une île « en vue » pour ses gouttes ou ses pétales (px) */
const MOTES_SEEN = 1100;

interface Shown {
  islet: SkyIslet;
  near: Group;
  detail: Group;
  far: Mesh;
  lid: Mesh | null;
}

export class AloftView {
  readonly drafts: DraftView;
  readonly rings: HubRings;
  private readonly rock: MeshBasicMaterial;
  private readonly shown: Shown[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly loose: Object3D[] = [];
  private readonly blades: Mesh;
  private readonly vane: Mesh;
  private readonly balloons: { mesh: Mesh; z: number }[] = [];
  private readonly motes: InstancedMesh;
  private readonly spring = skyIslet("gres-cascade");
  private readonly tree = skyIslet("gres-cerisier");
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    /** La caméra de près voit jusque-là (px) */
    private readonly reach: number,
    drafts: readonly Updraft[],
    private readonly found: (id: string) => boolean,
    groundAt: (x: number, y: number) => number
  ) {
    this.drafts = new DraftView(scene, reach, drafts);
    this.rings = new HubRings(scene, DESCENT_RINGS);
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    const [box, cover] = [this.keep(chestBox()), this.keep(chestLid())];
    for (const [k, islet] of SKY_ISLETS.entries()) {
      const near = new Group();
      near.name = `sky-islet-${islet.id}`;
      const detail = new Group();
      near.add(this.mesh(aloftModel(islet, k, false)), detail);
      const far = this.mesh(aloftModel(islet, k, true));
      far.name = `${near.name}-far`;
      const { chest } = aloftPlace(islet.id);
      let lid: Mesh | null = null;
      if (chest) {
        const at = aloftSpot(islet.id, chest.u, chest.v);
        const body = new Group();
        body.position.set(chest.u, -chest.v, at.h - islet.top + 0.6);
        body.rotation.z = chest.turn;
        body.scale.setScalar(CHEST_SCALE);
        lid = new Mesh(cover, this.rock);
        lid.position.set(6.5, 0, 8);
        body.add(new Mesh(box, this.rock), lid);
        detail.add(body);
      }
      for (const folk of ALOFT_FOLK) {
        if (folk.islet === islet.id) {
          const one = this.mesh(folkModel(folk));
          one.position.set(folk.u, -folk.v, 0);
          // (modelé tourné vers +y)
          one.rotation.z = folk.turn - Math.PI / 2;
          one.scale.setScalar(folk.size);
          detail.add(one);
        }
      }
      for (const root of [near, far]) {
        root.position.set(islet.x, -islet.y, islet.top);
      }
      scene.add(near);
      farScene.add(far);
      this.shown.push({ islet, near, detail, far, lid });
    }

    this.blades = this.mesh(millBlades());
    this.blades.position.set(...MILL_AXLE.at);
    this.blades.rotation.order = "ZYX";
    this.blades.rotation.z = MILL_AXLE.turn;
    this.on("gres-moulin").near.add(this.blades);
    this.vane = this.mesh(vaneModel());
    this.vane.position.set(...VANE_AT);
    this.on("observatoire").detail.add(this.vane);
    for (const [k, { at, size }] of NEST_BALLOONS.entries()) {
      const mesh = this.mesh(balloonModel(k, false));
      mesh.position.set(...at);
      mesh.scale.setScalar(size);
      this.on("nid").near.add(mesh);
      this.balloons.push({ mesh, z: at[2] });
      // (de loin aussi : ce sont eux qu'on voit d'abord)
      const away = this.mesh(balloonModel(k, true));
      away.position.copy(mesh.position);
      away.scale.copy(mesh.scale);
      this.on("nid").far.add(away);
    }

    // Une manche à air au pied de chaque courant qui part du sol, vers son île
    for (const draft of drafts) {
      this.addSock(scene, draft, groundAt);
    }

    this.motes = airMesh(leafGeometry(), this.drafts.air, MOTES, "aloft-motes");
    const tint = new Color();
    for (let k = 0; k < MOTES; k++) {
      this.motes.setColorAt(k, tint.set(k % 3 ? "#ffd3e3" : "#ffffff"));
    }
    scene.add(this.motes);
    this.loose.push(this.motes);
  }

  render(
    dt: number,
    now: number,
    cameraX: number,
    cameraY: number,
    fly: boolean
  ) {
    this.time += dt;
    const { time } = this;
    this.drafts.render(dt, cameraX, cameraY);
    this.rings.render(now, cameraX, -cameraY, !fly);
    for (const { islet, near, detail, far, lid } of this.shown) {
      const away = Math.hypot(cameraX - islet.x, cameraY - islet.y);
      near.visible = away < this.reach - islet.radius;
      far.visible = !near.visible;
      detail.visible = away < DETAIL;
      if (lid && detail.visible) {
        const open = this.found(islet.id) ? 1.9 : 0;
        lid.rotation.y += (open - lid.rotation.y) * (1 - Math.exp(-dt * 5));
      }
    }
    this.blades.rotation.x = time * 0.7;
    this.vane.rotation.z = time * 1.8;
    for (let k = 0; k < this.balloons.length; k++) {
      const { mesh, z } = this.balloons[k];
      mesh.position.z = z + Math.sin(time * 0.7 + k * 1.7) * 2.5;
      mesh.rotation.z = Math.sin(time * 0.3 + k) * 0.25;
    }
    this.blow(cameraX, cameraY);
  }

  dispose() {
    this.drafts.dispose();
    this.rings.dispose();
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const one of this.loose) {
      one.removeFromParent();
    }
    this.motes.dispose();
    this.motes.geometry.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.rock.dispose();
  }

  /** Les gouttes de la source, ou les pétales du cerisier : l'île la plus proche des deux */
  private blow(cameraX: number, cameraY: number) {
    const { spring, tree } = this;
    const toSpring = Math.hypot(cameraX - spring.x, cameraY - spring.y);
    const toTree = Math.hypot(cameraX - tree.x, cameraY - tree.y);
    const wet = toSpring < toTree;
    const islet = wet ? spring : tree;
    this.motes.visible = Math.min(toSpring, toTree) < MOTES_SEEN;
    if (!this.motes.visible) {
      return;
    }
    const { spot, time } = this;
    for (let k = 0; k < MOTES; k++) {
      const own = (k * 0.618_034) % 1;
      const side = ((k * 0.754_878) % 1) - 0.5;
      if (wet) {
        const t = (own + time * 0.55) % 1;
        spot.position.set(
          islet.x + SPRING_LIP[0] + side * (12 + t * 16),
          -islet.y + SPRING_LIP[1] - 5 - 12 * Math.sqrt(t),
          islet.top - t * t * (SPRING_FALL + 30)
        );
        spot.rotation.set(Math.PI / 2, 0, 0);
        spot.scale.set(0.9 + t * 2.4, 5 - t * 2.4, 1);
      } else {
        const t = (own + time * (0.05 + own * 0.03)) % 1;
        const a = own * 30 + time * 0.25;
        const r = 14 + 60 * Math.abs(side) * 2 + t * 30;
        spot.position.set(
          islet.x - 12 + Math.cos(a) * r,
          -islet.y + 14 + Math.sin(a) * r,
          islet.top + 78 - t * 130
        );
        spot.rotation.set(time * 1.3 + k, time + k * 2, a);
        spot.scale.setScalar(1.6 * Math.min(1, (1 - t) * 6, t * 8 + 0.01));
      }
      spot.updateMatrix();
      this.motes.setMatrixAt(k, spot.matrix);
    }
    this.motes.instanceMatrix.needsUpdate = true;
  }

  private addSock(
    scene: Scene,
    draft: Updraft,
    groundAt: (x: number, y: number) => number
  ) {
    const to = SKY_ISLETS.find((one) => draft.id === `vers-${one.id}`);
    // (seulement les départs du sol ; ceux des îles se voient d'eux-mêmes)
    if (!to || SKY_ISLETS.some((one) => one.top === draft.base)) {
      return;
    }
    const way = Math.atan2(-(to.y - draft.y), to.x - draft.x);
    const x = draft.x + Math.cos(way) * draft.radius * 1.06;
    const y = draft.y - Math.sin(way) * draft.radius * 1.06;
    const sock = this.mesh(startSock(way, false));
    sock.name = `sky-sock-${to.id}`;
    sock.position.set(x, -y, groundAt(x, y));
    scene.add(sock);
    this.loose.push(sock);
  }

  private on(id: string): Shown {
    return this.shown.find((one) => one.islet.id === id)!;
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(this.keep(geometry), this.rock);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }
}
