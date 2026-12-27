import {
  type BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  type Scene,
} from "three";
import { HUB_LIGHT } from "../hub-light";
import { airMaterial } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { facadeModel, glassModel } from "./gala-facade";
import { bandModel, coupleModel, crowdModel } from "./gala-folk";
import { ORIGIN, hallModel, panesModel } from "./gala-hall";
import { DOMAIN, WALTZ, waltzAt } from "./gala-layout";

/**
 * L'aile du bal, dessinée : le dehors dans la lumière de l'île, le dedans dans la sienne
 * (gala-light.ts). Tout est dans les scènes dès le chargement : rien à compiler ni à
 * allouer en jeu.
 */

/** La moitié de l'aile (px) ; d'où l'on voit sa salle, d'où elle s'anime */
const SIZE = 320;
const ROOM_SEEN = 900;
const ALIVE = 560;
/** Des couples différents */
const KINDS = 3;
/** Un couple s'écarte d'un kart à moins de ça (px) */
const SHY = 26;

const DAY = new Color(1, 1, 1);
const NIGHT = new Color(0.07, 0.1, 0.24);

export class GalaView {
  private readonly stone: MeshBasicMaterial;
  /** La salle : ses couleurs telles quelles, sa lumière déjà dedans */
  private readonly room = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  private readonly panes = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  private readonly glass = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly outside: Mesh;
  private readonly far: Mesh;
  private readonly inside = new Group();
  private readonly crowd: readonly Mesh[];
  private readonly band: readonly Mesh[];
  private readonly couples: readonly InstancedMesh[];
  private readonly spot = new Object3D();
  private readonly at = { u: 0, v: 0, way: 0 };
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number
  ) {
    this.stone = tinyMaterial();
    this.room.name = "gala-salle";
    this.panes.name = "gala-vitres";
    this.outside = this.mesh(facadeModel(false), this.stone, "facade");
    this.far = this.mesh(facadeModel(true), this.stone, "facade-far");
    const roof = this.mesh(glassModel(), this.glass, "verriere");
    roof.renderOrder = 4;
    this.outside.add(roof);
    this.crowd = ([0, 1] as const).map((half) =>
      this.mesh(crowdModel(half), this.room, "invites")
    );
    this.band = ([0, 1] as const).map((half) =>
      this.mesh(bandModel(half), this.room, "orchestre")
    );
    this.couples = Array.from({ length: KINDS }, (_, k) => {
      const geometry = coupleModel(k);
      this.geometries.push(geometry);
      const mesh = new InstancedMesh(
        geometry,
        this.room,
        WALTZ.couples / KINDS
      );
      mesh.name = "gala-valse";
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      return mesh;
    });
    this.inside.name = "gala-salle";
    this.inside.add(
      this.mesh(hallModel(), this.room, "salle"),
      this.mesh(panesModel(), this.panes, "vitres"),
      ...this.crowd,
      ...this.band,
      ...this.couples
    );
    for (const one of [this.outside, this.inside, this.far]) {
      one.position.set(ORIGIN[0], -ORIGIN[1], DOMAIN.floor);
    }
    scene.add(this.outside, this.inside);
    farScene.add(this.far);
    this.dance(1e6, 1e6);
  }

  private mesh(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    name: string
  ): Mesh {
    this.geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = `gala-${name}`;
    return mesh;
  }

  /** La valse : chaque couple à sa place, un pas de côté devant le kart (kx, ky) */
  private dance(kx: number, ky: number) {
    const { spot, at, time } = this;
    for (let k = 0; k < WALTZ.couples; k++) {
      waltzAt(time, k, at);
      let x = DOMAIN.x + at.u;
      let y = DOMAIN.y + at.v;
      const away = Math.hypot(x - kx, y - ky);
      if (away < SHY) {
        const push = (SHY - away) / Math.max(1, away);
        x += (x - kx) * push;
        y += (y - ky) * push;
      }
      spot.position.set(
        x - ORIGIN[0],
        ORIGIN[1] - y,
        0.3 + Math.abs(Math.sin(time * 2.3 + k)) * 0.45
      );
      spot.rotation.set(0, 0, -at.way);
      spot.updateMatrix();
      this.couples[k % KINDS].setMatrixAt(Math.floor(k / KINDS), spot.matrix);
    }
    for (const mesh of this.couples) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kartX: number,
    kartY: number
  ) {
    const away = Math.hypot(cameraX - ORIGIN[0], cameraY - ORIGIN[1]);
    this.outside.visible = away < this.reach - SIZE;
    this.far.visible = !this.outside.visible;
    this.inside.visible = this.outside.visible && away < ROOM_SEEN;
    if (!this.inside.visible) {
      return;
    }
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.panes.color.copy(DAY).lerp(NIGHT, night);
    this.glass.opacity = 0.2 - 0.1 * night;
    if (away > ALIVE) {
      return;
    }
    this.time += dt;
    for (let k = 0; k < 2; k++) {
      // (l'un se penche quand l'autre se redresse)
      const beat = Math.sin(this.time * 2.3 + k * Math.PI);
      this.crowd[k].position.z = Math.max(0, beat) * 0.35;
      this.band[k].position.z = Math.max(0, beat) * 0.5;
    }
    this.dance(kartX, kartY);
  }

  dispose() {
    for (const one of [this.outside, this.inside, this.far]) {
      one.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const mesh of this.couples) {
      mesh.dispose();
    }
    for (const material of [this.stone, this.room, this.panes, this.glass]) {
      material.dispose();
    }
  }
}
