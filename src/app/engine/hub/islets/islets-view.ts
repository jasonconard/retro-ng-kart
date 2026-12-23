import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Scene,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { litByHub } from "../hub-light";
import {
  atollSand,
  chestBox,
  chestLid,
  fisherman,
  galleonWreck,
  lighthouseLamp,
  lighthouseRock,
  mushroomCap,
  turtleEye,
  turtleFlipper,
  turtleHead,
  turtleLid,
  turtleShell,
} from "./islet-models";
import { FISHERMAN } from "./islet-folk";
import {
  ATOLL,
  GALLEON,
  ISLETS,
  Islet,
  IsletId,
  IsletSecret,
  LIGHTHOUSE,
  TURTLE,
  toIslet,
  turtleBreath,
} from "./islets";

/**
 * Les îlots secrets dessinés (islets.ts) : chacun son groupe dans la scène, présent
 * dès le chargement (ses matières préparées avec le reste), montré s'il est à portée
 * de la caméra. Plus loin, son corps seul dans la scène lointaine (la même géométrie) :
 * on voit une bosse, un mât, un phare depuis la côte.
 */

const WRECK = "assets/models/islet-galleon.glb";

/** Le faisceau du phare rallumé : sa longueur, sa largeur au bout (px), son tour (ms) */
const BEAM = { long: 1500, wide: 190, turn: 9000 } as const;
/** L'œil reste ouvert aussi longtemps (ms) */
const EYE_OPEN = 7000;
/** Un chapeau s'écrase et se redresse en ce temps (ms) */
const SQUASH = 520;

interface Shown {
  islet: Islet;
  group: Group;
  far: Mesh;
}

export class IsletsView {
  /** Montré (0..1) : la lumière du phare, une fois rallumé */
  private lit = 0;
  private eyeAt = -Infinity;
  private eye = 0;
  private lid = 0;
  private readonly squashed: number[] = ATOLL.caps.map(() => -Infinity);
  private readonly shown: Shown[] = [];
  private readonly material: MeshBasicMaterial;
  private readonly glow: MeshBasicMaterial;
  private readonly turtle = new Group();
  private readonly head = new Group();
  private readonly flippers: Object3D[] = [];
  private readonly lids: Object3D[] = [];
  private readonly caps: Mesh[] = [];
  private readonly chestTop: Mesh;
  private readonly lampOff: Mesh;
  private readonly lampOn: Mesh;
  private readonly beam = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly folk: Mesh;

  /** Le modèle de l'épave (null : pas chargé, l'île s'ouvre quand même) */
  static async loadWreck(): Promise<Object3D | null> {
    try {
      return (await new GLTFLoader().loadAsync(WRECK)).scene;
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  constructor(
    scene: Scene,
    farScene: Scene,
    /** La caméra de près voit jusque-là (px) */
    private readonly reach: number,
    private readonly has: (secret: IsletSecret) => boolean,
    groundAt: (x: number, y: number) => number,
    wreckModel: Object3D | null
  ) {
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.material.name = "islets";
    this.glow = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      fog: false,
    });
    this.glow.name = "islet-beam";

    // La tortue
    const { head } = TURTLE;
    const shell = this.mesh(turtleShell());
    this.head.add(this.mesh(turtleHead()));
    for (const side of [-1, 1]) {
      const at = new Group();
      at.position.set(head.u + 8, side * 17.5, 19.5);
      at.rotation.z = side > 0 ? -0.35 : Math.PI + 0.35;
      const lid = this.mesh(turtleLid());
      at.add(this.mesh(turtleEye()), lid);
      this.lids.push(lid);
      this.head.add(at);
    }
    for (const [u, v, long, turn] of [
      [96, 88, 105, -0.7],
      [96, -88, 105, 0.7],
      [-112, 74, 62, 0.75],
      [-112, -74, 62, -0.75],
    ]) {
      const flipper = this.mesh(turtleFlipper(long));
      const at = new Group();
      at.position.set(u, v, 0);
      at.scale.y = v > 0 ? 1 : -1;
      at.rotation.z = turn;
      at.add(flipper);
      this.flippers.push(flipper);
      this.turtle.add(at);
    }
    this.turtle.add(shell, this.head);
    // Le galion
    const { chest, hold } = GALLEON;
    const box = this.mesh(chestBox());
    this.chestTop = this.mesh(chestLid());
    const treasure = new Group();
    this.chestTop.position.set(6.5, 0, 8);
    treasure.position.set(chest.u, chest.v, hold);
    treasure.add(box, this.chestTop);
    const wreck = this.mesh(
      wreckModel ? galleonWreck(wreckModel) : new BufferGeometry()
    );
    // Le phare
    const rock = this.mesh(lighthouseRock());
    this.lampOff = this.mesh(lighthouseLamp(false));
    this.lampOn = this.mesh(lighthouseLamp(true));
    for (const lamp of [this.lampOff, this.lampOn]) {
      lamp.position.z = LIGHTHOUSE.lamp;
    }
    const ray = this.keep(beamGeometry());
    for (const turn of [0, Math.PI]) {
      const one = new Mesh(ray, this.glow);
      one.rotation.z = turn;
      one.frustumCulled = false;
      one.renderOrder = 6;
      this.beam.add(one);
    }
    this.beam.position.z = LIGHTHOUSE.lamp;
    // L'atoll
    const sand = this.mesh(atollSand());
    for (const cap of ATOLL.caps) {
      const mesh = this.mesh(mushroomCap(cap));
      mesh.position.set(cap.u, cap.v, cap.top);
      this.caps.push(mesh);
    }

    // Le pêcheur, sur sa plage, tourné vers qui arrive
    this.folk = this.mesh(fisherman());
    this.folk.position.set(
      FISHERMAN.x,
      -FISHERMAN.y,
      groundAt(FISHERMAN.x, FISHERMAN.y)
    );
    this.folk.rotation.z = 1;
    this.folk.scale.setScalar(FISHERMAN.size);
    this.folk.visible = false;
    scene.add(this.folk);

    const parts: Record<IsletId, { body: Mesh; all: Object3D[] }> = {
      tortue: { body: shell, all: [this.turtle] },
      galion: { body: wreck, all: [wreck, treasure] },
      phare: { body: rock, all: [rock, this.lampOff, this.lampOn, this.beam] },
      atoll: { body: sand, all: [sand, ...this.caps] },
    };
    for (const islet of ISLETS) {
      const group = new Group();
      group.name = "islet-" + islet.id;
      group.position.set(islet.x, -islet.y, 0);
      group.rotation.z = islet.turn;
      group.add(...parts[islet.id].all);
      const far = new Mesh(parts[islet.id].body.geometry, this.material);
      far.name = "islet-far-" + islet.id;
      far.position.copy(group.position);
      far.rotation.copy(group.rotation);
      far.visible = group.visible = false;
      scene.add(group);
      farScene.add(far);
      this.shown.push({ islet, group, far });
    }
  }

  /** Un secret vient d'être fait : son petit spectacle */
  play(secret: IsletSecret) {
    if (secret === "oeil") {
      this.eyeAt = performance.now();
    }
  }

  /** L'œil est ouvert (elle ne rechante pas tout de suite) */
  get awake(): boolean {
    return performance.now() - this.eyeAt < EYE_OPEN;
  }

  /** Un kart a rebondi en (x, y) */
  bounced(x: number, y: number) {
    const atoll = ISLETS.find((one) => one.id === "atoll")!;
    const [u, v] = toIslet(atoll, x, y);
    let best = 0;
    for (const [k, cap] of ATOLL.caps.entries()) {
      const at = ATOLL.caps[best];
      if (Math.hypot(u - cap.u, v - cap.v) < Math.hypot(u - at.u, v - at.v)) {
        best = k;
      }
    }
    this.squashed[best] = performance.now();
  }

  /** `time` : celui du sol des îlots (la respiration) ; `night` : 0 jour … 1 nuit */
  render(
    dt: number,
    time: number,
    night: number,
    cameraX: number,
    cameraY: number,
    kart: { x: number; y: number }
  ) {
    const now = performance.now();
    this.folk.visible =
      Math.hypot(cameraX - FISHERMAN.x, cameraY - FISHERMAN.y) < 1100;
    for (const { islet, group, far } of this.shown) {
      const d = Math.hypot(cameraX - islet.x, cameraY - islet.y);
      group.visible = d < this.reach - islet.reach;
      far.visible = !group.visible;
      if (!group.visible) {
        continue;
      }
      switch (islet.id) {
        case "tortue": {
          this.renderTurtle(now, dt, time, islet, kart);
          break;
        }
        case "galion": {
          const turn = this.chestTop.rotation;
          // (un kart posé dessus : le couvercle attend qu'il soit descendu)
          const [u, v] = toIslet(islet, kart.x, kart.y);
          const { chest } = GALLEON;
          const clear = Math.hypot(u - chest.u, v - chest.v) > chest.r + 3;
          const open = this.has("coffre") && (clear || turn.y > 1) ? 1 : 0;
          turn.y += (open * 1.9 - turn.y) * (1 - Math.exp(-dt * 4));
          break;
        }
        case "phare": {
          this.renderLight(now, dt, night);
          break;
        }
        case "atoll": {
          for (const [k, cap] of this.caps.entries()) {
            const t = (now - this.squashed[k]) / SQUASH;
            const dent =
              t < 1 ? Math.sin(t * Math.PI * 3) * (1 - t) * (1 - t) * 0.45 : 0;
            cap.scale.set(1 + dent * 0.25, 1 + dent * 0.25, 1 - dent);
            cap.position.z = ATOLL.caps[k].top - dent * 5;
          }
          break;
        }
      }
    }
  }

  private renderTurtle(
    now: number,
    dt: number,
    time: number,
    islet: Islet,
    kart: { x: number; y: number }
  ) {
    this.turtle.position.z = turtleBreath(time);
    this.head.position.z = 0.8 * Math.sin(time / 1700);
    for (const [k, flipper] of this.flippers.entries()) {
      flipper.rotation.x = 0.1 * Math.sin(time / 1500 + (k % 2) * 0.6 + k);
    }
    // (réveillée : l'œil s'ouvre, sa tête suit le kart ; elle cligne parfois)
    const awake = now - this.eyeAt < EYE_OPEN;
    const blink = awake && (now - this.eyeAt) % 2600 > 2450;
    this.lid +=
      ((awake && !blink ? 1 : 0) - this.lid) * (1 - Math.exp(-dt * 7));
    for (const lid of this.lids) {
      lid.rotation.x = -1.9 * this.lid;
      lid.visible = this.lid < 0.9;
    }
    const [u, v] = toIslet(islet, kart.x, kart.y);
    const want = awake
      ? Math.max(-0.12, Math.min(0.12, Math.atan2(v, Math.max(40, u)) * 0.3))
      : 0;
    this.eye += (want - this.eye) * (1 - Math.exp(-dt * 2));
    this.head.rotation.z = this.eye;
  }

  private renderLight(now: number, dt: number, night: number) {
    const on = this.has("lumiere");
    this.lampOn.visible = on;
    this.lampOff.visible = !on;
    // (allumé en plein jour : un éclat pâle ; la nuit, il balaie la mer)
    const want = on ? 0.12 + 0.6 * night : 0;
    this.lit += (want - this.lit) * (1 - Math.exp(-dt * 1.6));
    this.beam.visible = this.lit > 0.01;
    this.beam.rotation.z = ((now % BEAM.turn) / BEAM.turn) * Math.PI * 2;
    this.glow.opacity = this.lit;
  }

  dispose() {
    this.folk.removeFromParent();
    for (const { group, far } of this.shown) {
      group.removeFromParent();
      far.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.material.dispose();
    this.glow.dispose();
  }

  private mesh(geometry: BufferGeometry): Mesh {
    return new Mesh(this.keep(geometry), this.material);
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }
}

/** Un rayon le long de +u, un peu vers la mer, vif à la lampe, éteint au bout */
function beamGeometry(): BufferGeometry {
  const spots: number[] = [];
  const colors: number[] = [];
  const parts = 6;
  const sides = 8;
  const put = (k: number, side: number) => {
    const t = k / parts;
    const a = (side / sides) * Math.PI * 2;
    const r = 5 + (BEAM.wide / 2) * t;
    spots.push(
      8 + BEAM.long * t,
      Math.cos(a) * r,
      Math.sin(a) * r * 0.45 - LIGHTHOUSE.lamp * 0.85 * t
    );
    const c = 0.55 * (1 - t) ** 1.7;
    colors.push(c, c * 0.88, c * 0.55);
  };
  for (let k = 0; k < parts; k++) {
    for (let side = 0; side < sides; side++) {
      put(k, side);
      put(k + 1, side);
      put(k + 1, side + 1);
      put(k, side);
      put(k + 1, side + 1);
      put(k, side + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(spots, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}
