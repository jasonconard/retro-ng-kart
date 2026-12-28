import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  type InstancedMesh,
  Mesh,
  DoubleSide,
  MeshBasicMaterial,
  Object3D,
  type Scene,
} from "three";
import { FAN_RADIUS, fanBlades, fanModel } from "../aloft/aloft-models";
import { HUB_LIGHT, litByHub } from "../hub-light";
import { HubRings } from "../hub-rings";
import { chestBox, chestLid } from "../islets/islet-models";
import { airMaterial, airMesh, leafGeometry } from "../progression/draft-view";
import {
  arrowModel,
  ballastModel,
  lightfolkModel,
  padModel,
  signModel,
} from "./folk-models";
import { FOLK_FLOAT, SKY_FOLK } from "./sky-folk";
import {
  LIFT_FOOT_AT,
  SKY_GARDEN_DRAFTS,
  SKY_ISLES,
  SKY_STEPS,
  type SkyIsle,
  type SkyIsleId,
  skyIsle,
  skySpot,
} from "./sky-isles";
import {
  CANAL_FALL,
  JAR_FALL,
  SPRING_FALL,
  hoopModel,
  isleClouds,
  isleModel,
  stepModel,
} from "./sky-models";
import { SKY_CHESTS, skyChestSpot } from "./sky-places";
import {
  PAD_RADIUS,
  SKY_TRIALS,
  SKY_TRIAL_RINGS,
  type SkyTrialRun,
} from "./sky-trials";

/**
 * Les Jardins suspendus, dessinés : les îles de près et de loin, leurs nuages qui
 * rosissent au couchant, les cascades, les Légers au bout de leur corde, les coffres, les
 * rosaces des défis. Trois matériaux en tout, tout dans les scènes dès le chargement ; rien
 * d'alloué par image.
 */

/** Ce qui est petit ou qui bouge ne se dessine que d'ici là (px) */
const DETAIL = 1300;
/** Sur téléphone et tablette, les îles passent plus tôt à leur modèle de loin */
const LIGHT_REACH = 0.72;
const CHEST_SCALE = 0.62;
/** L'eau qui tombe : ses gouttes par cascade, sa hauteur (px) */
const DROPS = 14;
const FALL = 230;
/** Les feuilles d'or qui se détachent de l'Arbre-Couronne */
const LEAVES = 22;
/** Vues jusque-là (px) */
const MOTES_SEEN = 1500;
/** Les cerceaux du grand courant : leur hauteur au-dessus de la mer (px) */
const HOOPS = [150, 280, 410] as const;
const FAN_FOOT = 16;
const FAN_SPIN = 6;
const SEAT_NEAR = 900;
const PINK = new Color("#ff9fbd");

interface Fall {
  isle: SkyIsle;
  u: number;
  v: number;
  wide: number;
}
const FALLS: readonly Fall[] = [
  { isle: skyIsle("jardins"), ...JAR_FALL },
  { isle: skyIsle("jardins"), ...CANAL_FALL },
  { isle: skyIsle("source"), ...SPRING_FALL },
];

/** Les cascades : une nappe qui s'évase et s'efface dans le vide */
export function fallsModel(): BufferGeometry {
  const spots: number[] = [];
  const tints: number[] = [];
  const [blue, foam] = [new Color("#8fdcf0"), new Color("#f2fcff")];
  const rows = 9;
  const strips = 5;
  for (const { isle, u, v, wide } of FALLS) {
    const long = Math.hypot(u, v);
    const [c, s] = [u / long, v / long];
    const at = (row: number, side: number): [number, number, number] => {
      const t = row / rows;
      // (elle part à plat du bord, puis tombe droit)
      const out = 0.7 + 9 * Math.sqrt(t);
      const half = wide * (1 + t * 0.9) * (side / strips - 0.5) * 2;
      return [
        isle.x + u + c * out - s * half,
        -(isle.y + v + s * out + c * half),
        isle.top + 0.8 - FALL * t ** 1.25,
      ];
    };
    const shade = (row: number, side: number): [Color, number] => [
      side % 2 || row === 0 ? foam : blue,
      0.86 *
        (1 - row / rows) ** 1.1 *
        (side === 0 || side === strips ? 0.5 : 1),
    ];
    for (let row = 0; row < rows; row++) {
      for (let side = 0; side < strips; side++) {
        for (const [r, k] of [
          [row, side],
          [row, side + 1],
          [row + 1, side],
          [row, side + 1],
          [row + 1, side + 1],
          [row + 1, side],
        ]) {
          spots.push(...at(r, k));
          const [color, alpha] = shade(r, k);
          tints.push(color.r, color.g, color.b, alpha);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(tints, 4));
  geometry.computeBoundingSphere();
  return geometry;
}

interface Shown {
  isle: SkyIsle;
  near: Group;
  detail: Group;
  far: Group;
}

export class SkyGardenView {
  readonly rings: HubRings;
  private readonly rock: MeshBasicMaterial;
  private readonly cloud: MeshBasicMaterial;
  private readonly air = airMaterial();
  private readonly shown: Shown[] = [];
  private readonly steps = new Group();
  private readonly farSteps = new Group();
  private readonly lift = new Group();
  private readonly hoops: Mesh[] = [];
  private readonly fan: Mesh;
  private readonly blades: Mesh[] = [];
  private readonly lids: { id: string; lid: Mesh }[] = [];
  private readonly folk: { mesh: Mesh; z: number }[] = [];
  private readonly signs: { mesh: Mesh; z: number }[] = [];
  private readonly arrow: Mesh;
  private readonly fall: Mesh;
  private readonly farFall: Mesh;
  private readonly motes: InstancedMesh;
  private readonly geometries: BufferGeometry[] = [];
  private readonly roots: Object3D[] = [];
  private readonly spot = new Object3D();
  private readonly reach: number;
  private readonly crown = skyIsle("couronne");
  private readonly middle = skyIsle("jardins");
  private readonly foot = SKY_GARDEN_DRAFTS[0];
  private time = 0;
  private seated = false;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly o: {
      /** La caméra de près voit jusque-là (px) */
      reach: number;
      /** Téléphone, tablette */
      light: boolean;
      found: (chest: string) => boolean;
      groundAt: (x: number, y: number) => number;
    }
  ) {
    this.reach = o.reach * (o.light ? LIGHT_REACH : 1);
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "sky-garden";
    this.cloud = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.cloud.name = "sky-garden-clouds";
    this.addIsles(scene, farScene);
    this.addSteps(scene, farScene);
    this.addFolk();
    this.addChests();
    for (const { id, isle, u, v } of SKY_TRIALS) {
      const { h } = skySpot(isle, u, v);
      const z = h - skyIsle(isle).top;
      const pad = this.mesh(padModel(id, PAD_RADIUS));
      pad.position.set(u, -v, z);
      const sign = this.mesh(signModel(id));
      sign.position.set(u, -v, z + 19);
      this.on(isle).detail.add(pad, sign);
      this.signs.push({ mesh: sign, z: z + 19 });
    }
    this.arrow = this.mesh(arrowModel());
    this.arrow.visible = false;
    this.rings = new HubRings(scene, SKY_TRIAL_RINGS);

    this.fan = this.mesh(fanModel(FAN_FOOT, null));
    this.addLift(scene);
    const falls = this.keep(fallsModel());
    this.fall = new Mesh(falls, this.air);
    this.farFall = new Mesh(falls, this.air);
    this.motes = airMesh(
      leafGeometry(),
      this.air,
      FALLS.length * DROPS + LEAVES,
      "sky-garden-motes"
    );
    const tint = new Color();
    for (let k = 0; k < LEAVES; k++) {
      this.motes.setColorAt(
        FALLS.length * DROPS + k,
        tint.set(k % 3 ? "#ffd45e" : "#ff9f4a")
      );
    }
    scene.add(this.arrow, this.fall, this.motes);
    farScene.add(this.farFall);
    this.roots.push(this.arrow, this.fall, this.motes, this.farFall);
  }

  render(
    dt: number,
    now: number,
    cameraX: number,
    cameraY: number,
    run: SkyTrialRun
  ) {
    this.time += dt;
    const { time } = this;
    this.warm();
    for (const { isle, near, detail, far } of this.shown) {
      const away = Math.hypot(cameraX - isle.x, cameraY - isle.y);
      near.visible = away < this.reach - isle.radius;
      far.visible = !near.visible;
      detail.visible = near.visible && away < DETAIL;
    }
    const away = Math.hypot(cameraX - this.middle.x, cameraY - this.middle.y);
    this.steps.visible = away < this.reach - 1000;
    this.farSteps.visible = !this.steps.visible;
    this.fall.visible = away < this.reach - this.middle.radius;
    this.farFall.visible = !this.fall.visible;
    for (let k = 0; k < this.folk.length; k++) {
      const { mesh, z } = this.folk[k];
      mesh.position.z = z + Math.sin(time * 1.1 + k * 1.9) * 0.8;
      mesh.rotation.x = Math.sin(time * 0.8 + k) * 0.07;
      mesh.rotation.y = Math.cos(time * 0.7 + k * 2.1) * 0.07;
    }
    for (let k = 0; k < this.signs.length; k++) {
      const { mesh, z } = this.signs[k];
      mesh.position.z = z + Math.sin(time * 1.6 + k) * 1.2;
      mesh.rotation.z = time * 0.9 + k;
    }
    for (const { id, lid } of this.lids) {
      const open = this.o.found(id) ? 1.9 : 0;
      lid.rotation.y += (open - lid.rotation.y) * (1 - Math.exp(-dt * 5));
    }
    for (let k = 0; k < this.hoops.length; k++) {
      this.hoops[k].rotation.z = time * (k % 2 ? -0.35 : 0.35);
      this.hoops[k].position.z = HOOPS[k] + Math.sin(time * 0.8 + k * 2) * 5;
    }
    for (const blades of this.blades) {
      blades.rotation.z = time * FAN_SPIN;
    }
    this.seat(cameraX, cameraY);
    this.point(run);
    this.rings.render(
      now,
      cameraX,
      -cameraY,
      !(run.running && run.def?.id === "vol")
    );
    this.blow(cameraX, cameraY);
  }

  dispose() {
    this.rings.dispose();
    for (const root of this.roots) {
      root.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.motes.dispose();
    this.motes.geometry.dispose();
    this.rock.dispose();
    this.cloud.dispose();
    this.air.dispose();
  }

  /** Les nuages : blancs le jour, roses quand le soleil est bas */
  private warm() {
    const { r, b } = HUB_LIGHT.uSunColor.value;
    const warm = Math.min(1, Math.max(0, ((r - b) / (r + 0.02) - 0.22) / 0.3));
    this.cloud.color.setRGB(1, 1, 1).lerp(PINK, warm * 0.85);
    this.air.color.setScalar(1 - 0.45 * HUB_LIGHT.uNight.value);
  }

  /** La flèche, sur la porte ou la marche suivante du défi qui court */
  private point(run: SkyTrialRun) {
    const { arrow, time } = this;
    const id = run.running ? run.def?.id : undefined;
    arrow.visible = id === "vol" || id === "sauts";
    if (id === "vol") {
      const ring = SKY_TRIAL_RINGS[run.done];
      arrow.position.set(ring[0], -ring[1], ring[2] + ring[3] + 7);
      arrow.scale.setScalar(2);
    } else if (id === "sauts") {
      const step = SKY_STEPS[run.done];
      arrow.position.set(step.x, -step.y, step.top + 12);
      arrow.scale.setScalar(1.3);
    }
    if (arrow.visible) {
      arrow.position.z += Math.sin(time * 4) * 2;
      arrow.rotation.z = time * 2;
    }
  }

  /** L'eau qui tombe, les feuilles d'or */
  private blow(cameraX: number, cameraY: number) {
    const { middle, crown, motes, spot, time } = this;
    motes.visible =
      Math.hypot(cameraX - middle.x, cameraY - middle.y) < MOTES_SEEN;
    if (!motes.visible) {
      return;
    }
    // (téléphone, tablette : une goutte sur deux)
    const every = this.o.light ? 2 : 1;
    let n = 0;
    for (const { isle, u, v, wide } of FALLS) {
      const long = Math.hypot(u, v);
      const [c, s] = [u / long, v / long];
      for (let k = 0; k < DROPS; k++, n++) {
        const own = (k * 0.618_034) % 1;
        const side = ((k * 0.754_878) % 1) - 0.5;
        const t = (own + time * 0.42) % 1;
        const out = 9 * Math.sqrt(t);
        const half = side * 2 * wide * (1 + t * 0.9);
        spot.position.set(
          isle.x + u + c * out - s * half,
          -(isle.y + v + s * out + c * half),
          isle.top - FALL * t ** 1.25
        );
        spot.rotation.set(Math.PI / 2, 0, 0);
        const size = k % every ? 1e-4 : Math.min(1, (1 - t) * 3);
        spot.scale.set(size * (0.8 + t * 1.6), size * (5 - t * 2), size);
        spot.updateMatrix();
        motes.setMatrixAt(n, spot.matrix);
      }
    }
    for (let k = 0; k < LEAVES; k++, n++) {
      const own = (k * 0.618_034) % 1;
      const t = (own + time * (0.035 + own * 0.02)) % 1;
      const a = own * 40 + time * 0.22;
      const r = 16 + 34 * ((k * 0.754_878) % 1) + t * 40;
      spot.position.set(
        crown.x + Math.cos(a) * r,
        -crown.y + Math.sin(a) * r,
        crown.top + 52 - t * 120
      );
      spot.rotation.set(time * 1.2 + k, time * 0.9 + k * 2, a);
      spot.scale.setScalar(
        k % every ? 1e-4 : 1.5 * Math.min(1, (1 - t) * 6, t * 8 + 0.01)
      );
      spot.updateMatrix();
      motes.setMatrixAt(n, spot.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;
  }

  /** Le ventilateur du sol, posé une fois l'herbe chargée : jamais sous elle */
  private seat(cameraX: number, cameraY: number) {
    const { x, y } = this.foot;
    const near = Math.hypot(cameraX - x, cameraY - y) < SEAT_NEAR;
    if (near && !this.seated) {
      this.seated = true;
      let top = -Infinity;
      for (let k = 0; k < 24; k++) {
        const a = (k / 12) * Math.PI * 2;
        const r = k < 12 ? FAN_RADIUS : FAN_RADIUS / 2;
        top = Math.max(
          top,
          this.o.groundAt(x + Math.cos(a) * r, y + Math.sin(a) * r)
        );
      }
      this.fan.position.z = Math.min(top, this.fan.position.z + 4);
    } else if (!near) {
      this.seated = false;
    }
  }

  private addIsles(scene: Scene, farScene: Scene) {
    for (const [k, isle] of SKY_ISLES.entries()) {
      const near = new Group();
      near.name = `sky-garden-${isle.id}`;
      const detail = new Group();
      const clouds = this.keep(isleClouds(isle, k, true));
      near.add(
        this.mesh(isleModel(isle, k, false)),
        new Mesh(
          this.o.light ? clouds : this.keep(isleClouds(isle, k, false)),
          this.cloud
        ),
        detail
      );
      const far = new Group();
      far.name = `${near.name}-far`;
      far.add(
        this.mesh(isleModel(isle, k, true)),
        new Mesh(clouds, this.cloud)
      );
      for (const root of [near, far]) {
        root.position.set(isle.x, -isle.y, isle.top);
        this.roots.push(root);
      }
      scene.add(near);
      farScene.add(far);
      this.shown.push({ isle, near, detail, far });
    }
  }

  private addSteps(scene: Scene, farScene: Scene) {
    for (const [k, step] of SKY_STEPS.entries()) {
      for (const far of [false, true]) {
        const mesh = this.mesh(stepModel(k, far));
        mesh.position.set(step.x, -step.y, step.top);
        (far ? this.farSteps : this.steps).add(mesh);
      }
    }
    scene.add(this.steps);
    farScene.add(this.farSteps);
    this.roots.push(this.steps, this.farSteps);
  }

  private addFolk() {
    for (const one of SKY_FOLK) {
      const isle = skyIsle(one.isle);
      const z = skySpot(one.isle, one.u, one.v).h - isle.top;
      const body = this.mesh(lightfolkModel(one));
      const ballast = this.mesh(ballastModel(one));
      for (const mesh of [body, ballast]) {
        mesh.position.set(one.u, -one.v, z);
        mesh.rotation.order = "ZXY";
        // (modelés tournés vers +y)
        mesh.rotation.z = one.turn - Math.PI / 2;
        this.on(one.isle).detail.add(mesh);
      }
      this.folk.push({ mesh: body, z: z + FOLK_FLOAT });
    }
  }

  private addChests() {
    const [box, cover] = [this.keep(chestBox()), this.keep(chestLid())];
    for (const chest of SKY_CHESTS) {
      const at = skyChestSpot(chest);
      const body = new Group();
      body.position.set(at.x, -at.y, at.h + 0.6);
      body.rotation.z = chest.turn;
      body.scale.setScalar(CHEST_SCALE);
      const lid = new Mesh(cover, this.rock);
      lid.position.set(6.5, 0, 8);
      body.add(new Mesh(box, this.rock), lid);
      this.lids.push({ id: chest.id, lid });
      if (chest.isle === "marche") {
        this.steps.add(body);
      } else {
        const { x, y, top } = skyIsle(chest.isle);
        body.position.set(at.x - x, y - at.y, at.h + 0.6 - top);
        this.on(chest.isle).detail.add(body);
      }
    }
  }

  /** Le pied du grand courant : son ventilateur, trois cerceaux de marbre à traverser */
  private addLift(scene: Scene) {
    const { foot, fan, lift } = this;
    const blades = this.keep(fanBlades());
    fan.position.set(foot.x, -foot.y, LIFT_FOOT_AT.ground);
    const hoop = this.keep(hoopModel());
    for (const z of HOOPS) {
      const mesh = new Mesh(hoop, this.rock);
      mesh.position.set(foot.x, -foot.y, z);
      this.hoops.push(mesh);
      lift.add(mesh);
    }
    // (celui des Grands Jardins tient à son bord par deux poutres)
    const back = SKY_GARDEN_DRAFTS[1];
    const { x, y } = this.middle;
    const shelf = this.mesh(fanModel(6, Math.atan2(-(y - back.y), x - back.x)));
    shelf.position.set(back.x, -back.y, back.base - 1);
    for (const body of [fan, shelf]) {
      const mesh = new Mesh(blades, this.rock);
      this.blades.push(mesh);
      body.add(mesh);
      lift.add(body);
    }
    scene.add(lift);
    this.roots.push(lift);
  }

  private on(id: SkyIsleId): Shown {
    return this.shown.find((one) => one.isle.id === id)!;
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(this.keep(geometry), this.rock);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }
}
