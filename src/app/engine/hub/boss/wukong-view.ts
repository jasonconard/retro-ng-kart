import {
  AdditiveBlending,
  AnimationAction,
  AnimationMixer,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  LoopOnce,
  LoopRepeat,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  BOLT_RADIUS,
  BOLT_SHOW,
  STAFF_ARC,
  STAFF_HIT,
  STAFF_REACH,
  STAFF_SWING,
  WUKONG_HEIGHT,
  Wukong,
} from "./wukong";

/**
 * Wukong drawn (wukong.ts tells where he is and what he does), the Pencil mock-ups
 * « 12 · Boss Wukong » (its indicators' board):
 *
 * - his model (assets/models/boss-wukong.glb, design/boss/blender/wukong_kit.py: a
 *   skeleton and its actions, idle_cloud, perch, staff_ready, staff_swing, cast,
 *   levitate, hit, defeat), in the pilots' toon shading (MeshToonMaterial, two light
 *   steps, a third bright one for the golds: kart3d.ts), ~5 m = WUKONG_HEIGHT px; its
 *   far version (boss-wukong-far.glb, a third of the triangles) past FAR_DISTANCE;
 *   one face shown (calm; fierce when levitating), one staff (in his hand; on his
 *   back while levitating): the others hidden as soon as loaded;
 * - his cloud under his feet (boss-wukong-cloud.glb, its far version);
 * - the bolts' warnings on the ground (yellow: a fill, an edge, a ring closing in
 *   over BOLT_WARN, a sign with a bolt), then the light falling (a column, a flash
 *   ring);
 * - his raised staff's golden glint (no mark on the ground: his posture is the
 *   warning), his sweep's arc a moment, a spark as he parries;
 * - the high bamboos he lands on, when the arena has none of its own (the debug's).
 *
 * Everything made at the fight's start (compiled with the race's objects, hub.service.ts
 * raceAdded; the models loaded before: `WukongView.load`), nothing made afterwards:
 * the hidden parts are hidden or made transparent, never added or removed. About
 * 12 000 triangles near (4 600 far), ~30 draws.
 */

const MODELS = "assets/models/";
/** His model's height (m), so its scale to his px */
const MODEL_HEIGHT = 4.82;
/** Past this far from the camera (px): his far models */
export const FAR_DISTANCE = 170;
/** The bolts drawn at most at once */
const BOLTS_MAX = 4;
/** The light's column (px high) */
const COLUMN_HEIGHT = 110;
const BOLT_COLOR = "#ffd84a";
const GOLD = "#ffd23a";
/** Out of sight (px) */
const HIDDEN = -80;
/** The crossfade between two actions (s) */
const FADE = 0.18;
/** The sweep's action: its blow's frame (s at 24 fps, f9) brought to STAFF_HIT */
const SWING_BLOW = 9 / 24;

const loader = new GLTFLoader();
let LOADING: Promise<WukongModels | null> | null = null;

interface WukongModels {
  near: GLTF;
  far: GLTF;
  cloud: GLTF;
  cloudFar: GLTF;
}

let RAMPS: { cloth: DataTexture; metal: DataTexture } | null = null;

/** The pilots' light ramps (kart3d.ts): two flat steps, a third bright one for metals */
function ramps() {
  const make = (levels: number[]) => {
    const t = new DataTexture(
      new Uint8Array(levels.flatMap((v) => [v, v, v, 255])),
      levels.length,
      1
    );
    t.minFilter = t.magFilter = NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  RAMPS ??= { cloth: make([120, 255]), metal: make([110, 230, 255, 255]) };
  return RAMPS;
}

const METALS = /_(armor_gold|staff_gold|cloud_gold|eye_fierce_gold)$/;
const CLOUDS = /_cloud(_gold)?$/;

/** A model's materials made toon (one per material of the file, shared) */
function toonify(model: Object3D, materials: Map<string, Material>) {
  const r = ramps();
  model.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) {
      return;
    }
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const toon = (m: Material) => {
      const source = m as MeshToonMaterial;
      let made = materials.get(source.name);
      if (!made) {
        made = new MeshToonMaterial({
          name: source.name,
          color: source.color,
          gradientMap: METALS.test(source.name) ? r.metal : r.cloth,
          // (his cloud glows a little: seen from under it, never a dull brown)
          ...(CLOUDS.test(source.name)
            ? { emissive: source.color.clone().multiplyScalar(0.45) }
            : {}),
        });
        materials.set(source.name, made);
      }
      return made;
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(toon)
      : toon(mesh.material);
  });
}

/** Blender's dotted names lose their dot in three.js */
function named(root: Object3D, name: string): Object3D | null {
  return root.getObjectByName(name) ?? null;
}

/** A sign's picture: a disc of the bolt's colour, a white rim, a bolt (lucide zap) */
function boltSign(): Texture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = BOLT_COLOR;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 4.3;
    g.beginPath();
    g.arc(32, 32, 29, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.lineWidth = 4;
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(35, 14);
    g.lineTo(20, 35);
    g.lineTo(32, 35);
    g.lineTo(29, 50);
    g.lineTo(44, 29);
    g.lineTo(32, 29);
    g.closePath();
    g.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = "srgb";
  return texture;
}

/** A soft star of light (the staff's glint, the parry's spark) */
function glintTexture(): Texture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.25, "rgba(255,226,122,0.9)");
    glow.addColorStop(1, "rgba(255,200,61,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, size, size);
    g.fillStyle = "rgba(255,255,255,0.95)";
    for (const [w, h] of [
      [3, 30],
      [30, 3],
    ]) {
      g.fillRect(32 - w / 2, 32 - h / 2, w, h);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = "srgb";
  return texture;
}

/** One of his models (near or far): its root, its mixer, its actions, its parts */
interface Body {
  root: Group;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
  faces: { calm: Object3D | null; fierce: Object3D | null };
  staffs: { hand: Object3D | null; back: Object3D | null };
}

/** A bolt's drawing: its zone on the ground, its sign, its light */
interface BoltDraw {
  zone: Group;
  fill: Mesh;
  edge: Mesh;
  ring: Mesh;
  sign: Sprite;
  column: Mesh;
  flash: Mesh;
}

export class WukongView {
  readonly root = new Group();
  private readonly near: Body;
  private readonly far: Body;
  private readonly cloud: Object3D;
  private readonly cloudFar: Object3D;
  private readonly bolts: BoltDraw[] = [];
  private readonly glint: Sprite;
  private readonly spark: Sprite;
  private readonly arc: Mesh;
  private readonly poles: InstancedMesh | null = null;
  private action = "";
  private lastRender = -1;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly textures: Texture[] = [];
  private readonly camera = new Vector3();
  private readonly at = new Vector3();

  /** His models loaded once (null: they could not be) */
  static load(): Promise<WukongModels | null> {
    LOADING ??= Promise.all(
      [
        "boss-wukong",
        "boss-wukong-far",
        "boss-wukong-cloud",
        "boss-wukong-cloud-far",
      ].map((name) => loader.loadAsync(MODELS + name + ".glb"))
    )
      .then(([near, far, cloud, cloudFar]) => ({ near, far, cloud, cloudFar }))
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  constructor(
    scene: Scene,
    private readonly wukong: Wukong,
    models: WukongModels,
    private readonly heightAt: (x: number, y: number) => number,
    /** The arena's own bamboos are drawn (island.json's): none drawn here */
    ownPerches: boolean
  ) {
    const shared = new Map<string, Material>();
    const scale = WUKONG_HEIGHT / MODEL_HEIGHT;
    this.near = this.body(models.near, shared, scale);
    this.far = this.body(models.far, shared, scale);
    this.cloud = this.upright(SkeletonUtils.clone(models.cloud.scene), scale);
    this.cloudFar = this.upright(
      SkeletonUtils.clone(models.cloudFar.scene),
      scale
    );
    toonify(this.cloud, shared);
    toonify(this.cloudFar, shared);
    this.materials.push(...shared.values());
    this.root.add(this.near.root, this.far.root, this.cloud, this.cloudFar);
    // The bolts' zones and lights
    const disc = new CircleGeometry(1, 32);
    const edge = new RingGeometry(0.9, 1, 40);
    const thin = new RingGeometry(0.86, 1, 40);
    const column = new CylinderGeometry(0.22, 0.32, 1, 10, 1, true);
    // (up the world's z, its foot at 0)
    column.rotateX(Math.PI / 2);
    column.translate(0, 0, 0.5);
    this.geometries.push(disc, edge, thin, column);
    const sign = boltSign();
    this.textures.push(sign);
    for (let i = 0; i < BOLTS_MAX; i++) {
      this.bolts.push(this.boltDraw(disc, edge, thin, column, sign));
    }
    // The staff's glint, the parry's spark
    const glint = glintTexture();
    this.textures.push(glint);
    this.glint = this.glow(glint, 7);
    this.spark = this.glow(glint, 12);
    // The sweep's arc: STAFF_ARC in front of him (+y: his facing), STAFF_REACH long
    const sweep = new RingGeometry(
      0.35,
      1,
      24,
      1,
      Math.PI / 2 - STAFF_ARC / 2,
      STAFF_ARC
    );
    const sweepMaterial = new MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.arc = new Mesh(sweep, sweepMaterial);
    this.arc.scale.setScalar(STAFF_REACH);
    this.arc.renderOrder = 4;
    this.geometries.push(sweep);
    this.materials.push(sweepMaterial);
    this.root.add(this.arc);
    // The high bamboos (an arena without its own: the debug's)
    if (!ownPerches) {
      const pole = new CylinderGeometry(1.1, 1.4, 1, 6);
      pole.rotateX(Math.PI / 2);
      pole.translate(0, 0, 0.5);
      const poleMaterial = new MeshToonMaterial({
        color: "#6fae3a",
        gradientMap: ramps().cloth,
      });
      const perches = wukong.perches;
      this.poles = new InstancedMesh(pole, poleMaterial, perches.length);
      const matrix = new Matrix4();
      for (const [i, perch] of perches.entries()) {
        matrix.compose(
          new Vector3(perch.x, -perch.y, this.heightAt(perch.x, perch.y)),
          new Quaternion(),
          new Vector3(1, 1, perch.h)
        );
        this.poles.setMatrixAt(i, matrix);
      }
      this.poles.castShadow = true;
      this.geometries.push(pole);
      this.materials.push(poleMaterial);
      this.root.add(this.poles);
    }
    scene.add(this.root);
    this.play("idle_cloud", true);
    this.render(wukong.since, null);
  }

  /** A model made: upright (glTF's y up to the world's z), to his px */
  private upright(model: Object3D, scale: number): Group {
    const group = new Group();
    model.rotation.x = Math.PI / 2;
    model.scale.setScalar(scale);
    group.add(model);
    return group;
  }

  private body(gltf: GLTF, shared: Map<string, Material>, scale: number): Body {
    const model = SkeletonUtils.clone(gltf.scene);
    toonify(model, shared);
    const root = this.upright(model, scale);
    const mixer = new AnimationMixer(model);
    const actions = new Map<string, AnimationAction>();
    for (const clip of gltf.animations) {
      actions.set(clip.name, mixer.clipAction(clip));
    }
    const find = (name: string) =>
      named(model, name) ?? named(model, name + "_far");
    const body: Body = {
      root,
      mixer,
      actions,
      faces: {
        calm: find("Wukong_face_calm"),
        fierce: find("Wukong_face_fierce"),
      },
      staffs: { hand: find("Wukong_staff"), back: find("Wukong_staff_back") },
    };
    // (one face, one staff: the others hidden at once, the file keeps no hidden state)
    this.dress(body, false);
    return body;
  }

  /** Calm, staff in hand; fierce (levitating): his fierce face, his staff on his back */
  private dress(body: Body, fierce: boolean) {
    const { faces, staffs } = body;
    if (faces.calm) {
      faces.calm.visible = !fierce;
    }
    if (faces.fierce) {
      faces.fierce.visible = fierce;
    }
    if (staffs.hand) {
      staffs.hand.visible = !fierce;
    }
    if (staffs.back) {
      staffs.back.visible = fierce;
    }
  }

  private boltDraw(
    disc: BufferGeometry,
    edge: BufferGeometry,
    thin: BufferGeometry,
    column: BufferGeometry,
    sign: Texture
  ): BoltDraw {
    const flat = (geometry: BufferGeometry, color: string, order: number) => {
      const material = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
      });
      this.materials.push(material);
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = order;
      return mesh;
    };
    const zone = new Group();
    const fill = flat(disc, BOLT_COLOR, 2);
    const edgeMesh = flat(edge, BOLT_COLOR, 3);
    const ring = flat(thin, "#fff3b0", 3);
    const signMaterial = new SpriteMaterial({
      map: sign,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    this.materials.push(signMaterial);
    const signSprite = new Sprite(signMaterial);
    signSprite.scale.setScalar(10 / BOLT_RADIUS);
    signSprite.position.z = 16 / BOLT_RADIUS;
    signSprite.renderOrder = 6;
    const flash = flat(thin, "#ffffff", 3);
    zone.add(fill, edgeMesh, ring, signSprite, flash);
    zone.scale.setScalar(BOLT_RADIUS);
    const columnMaterial = new MeshBasicMaterial({
      color: "#fff6c8",
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(columnMaterial);
    const columnMesh = new Mesh(column, columnMaterial);
    columnMesh.scale.set(BOLT_RADIUS, BOLT_RADIUS, COLUMN_HEIGHT);
    columnMesh.renderOrder = 5;
    this.root.add(zone, columnMesh);
    return {
      zone,
      fill,
      edge: edgeMesh,
      ring,
      sign: signSprite,
      column: columnMesh,
      flash,
    };
  }

  private glow(texture: Texture, size: number): Sprite {
    const material = new SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(material);
    const sprite = new Sprite(material);
    sprite.scale.setScalar(size);
    sprite.renderOrder = 7;
    this.root.add(sprite);
    return sprite;
  }

  /** His action now (crossfaded from the last); `loop` or played once, held */
  private play(name: string, loop: boolean, speed = 1) {
    if (name === this.action) {
      return;
    }
    const last = this.action;
    this.action = name;
    for (const body of [this.near, this.far]) {
      const next = body.actions.get(name);
      if (!next) {
        continue;
      }
      next.reset();
      next.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
      next.clampWhenFinished = !loop;
      next.timeScale = speed;
      next.play();
      const previous = last ? body.actions.get(last) : undefined;
      if (previous && previous !== next) {
        previous.crossFadeTo(next, FADE, false);
      }
    }
  }

  /** His action for what he does (wukong.ts's state) */
  private actionOf(now: number): {
    name: string;
    loop: boolean;
    speed?: number;
  } {
    const wukong = this.wukong;
    const levitating = wukong.phaseInfo.form === "levitate";
    if (wukong.state === "dead") {
      return { name: "defeat", loop: false };
    }
    if (now - wukong.hurtAt < 450) {
      return { name: "hit", loop: false };
    }
    switch (wukong.state) {
      case "cast": {
        return { name: "cast", loop: false };
      }
      case "perched": {
        return { name: "perch", loop: true };
      }
      case "ready": {
        return { name: "staff_ready", loop: true };
      }
      case "swing": {
        return {
          name: "staff_swing",
          loop: false,
          speed: SWING_BLOW / (STAFF_HIT / 1000),
        };
      }
      default: {
        return { name: levitating ? "levitate" : "idle_cloud", loop: true };
      }
    }
  }

  /** Every screen frame: him, his cloud, his bolts, his staff's glint and arc */
  render(now: number, camera: { x: number; y: number; z: number } | null) {
    const wukong = this.wukong;
    const dt =
      this.lastRender < 0 ? 0 : Math.min(0.1, (now - this.lastRender) / 1000);
    this.lastRender = now;
    const action = this.actionOf(now);
    this.play(action.name, action.loop, action.speed);
    const fierce = wukong.phaseInfo.form === "levitate";
    const ground = this.heightAt(wukong.x, wukong.y);
    // (his height over the ground under him: on a perch, its top)
    const z = ground + wukong.z;
    // Near or far
    let far = false;
    if (camera) {
      this.camera.set(camera.x, camera.y, camera.z);
      far =
        this.camera.distanceTo(this.at.set(wukong.x, -wukong.y, z)) >
        FAR_DISTANCE;
    }
    for (const [body, shown] of [
      [this.near, !far],
      [this.far, far],
    ] as const) {
      body.root.visible = shown;
      body.root.position.set(wukong.x, -wukong.y, z);
      body.root.rotation.z = wukong.facing;
      this.dress(body, fierce);
      body.mixer.update(dt);
    }
    // His cloud under his feet (bobbing), not on a perch nor levitating
    const onCloud = wukong.onCloud;
    const bob = Math.sin(now / 420) * 0.4;
    for (const [cloud, shown] of [
      [this.cloud, onCloud && !far],
      [this.cloudFar, onCloud && far],
    ] as const) {
      cloud.visible = shown;
      cloud.position.set(wukong.x, -wukong.y, z + bob);
      cloud.rotation.z = wukong.facing;
    }
    this.renderBolts(now);
    // His raised staff's glint: over his right shoulder, pulsing
    const ready = wukong.readyWarning(now);
    const glintMaterial = this.glint.material;
    if (ready === null) {
      glintMaterial.opacity = 0;
    } else {
      const side = wukong.facing - Math.PI / 2;
      this.glint.position.set(
        wukong.x + Math.sin(side) * 4,
        -(wukong.y + Math.cos(side) * 4),
        z + WUKONG_HEIGHT * 1.05
      );
      glintMaterial.opacity = 0.55 + 0.45 * Math.sin(now / 70);
      this.glint.scale.setScalar(6 + 4 * ready);
    }
    // The sweep's arc, a moment as the staff goes through
    const arcMaterial = this.arc.material as MeshBasicMaterial;
    const sweep = wukong.state === "swing" ? now - wukong.since : -1;
    if (sweep < 0 || sweep > STAFF_SWING) {
      arcMaterial.opacity = 0;
      this.arc.position.z = HIDDEN;
    } else {
      const t = sweep / STAFF_SWING;
      arcMaterial.opacity = sweep < STAFF_HIT ? 0.2 : 0.5 * (1 - t);
      this.arc.position.set(wukong.x, -wukong.y, ground + wukong.z + 4);
      // (its middle along his facing: the ring's +y turned to the world's
      // (sin, -cos) of it)
      this.arc.rotation.z = wukong.facing + Math.PI;
    }
    // His parry's spark (on his staff, in front of him)
    const parry = now - wukong.parriedAt;
    const sparkMaterial = this.spark.material;
    if (parry >= 0 && parry < 350) {
      this.spark.position.set(
        wukong.x + Math.sin(wukong.facing) * 3,
        -(wukong.y + Math.cos(wukong.facing) * 3),
        z + WUKONG_HEIGHT * 0.55
      );
      sparkMaterial.opacity = 1 - parry / 350;
      this.spark.scale.setScalar(10 + 14 * (parry / 350));
    } else {
      sparkMaterial.opacity = 0;
    }
  }

  /** The bolts: their zones closing in, then their light falling */
  private renderBolts(now: number) {
    const wukong = this.wukong;
    const set = (mesh: Mesh | Sprite, value: number) => {
      (mesh.material as MeshBasicMaterial).opacity = value;
    };
    for (const [i, draw] of this.bolts.entries()) {
      const bolt = wukong.bolts[i];
      if (!bolt) {
        for (const mesh of [
          draw.fill,
          draw.edge,
          draw.ring,
          draw.sign,
          draw.column,
          draw.flash,
        ]) {
          set(mesh, 0);
        }
        continue;
      }
      const ground = this.heightAt(bolt.x, bolt.y);
      draw.zone.position.set(bolt.x, -bolt.y, ground + 0.8);
      draw.column.position.set(bolt.x, -bolt.y, ground);
      const warning = wukong.boltWarning(bolt, now);
      if (warning !== null) {
        const pulse = 0.5 + 0.5 * Math.sin(now / (50 + 90 * (1 - warning)));
        set(draw.fill, 0.28 + 0.14 * pulse);
        set(draw.edge, 0.85 + 0.15 * pulse);
        // (closing in: it reaches the middle as the bolt falls)
        draw.ring.scale.setScalar(Math.max(0.04, 1 - warning));
        set(draw.ring, 1);
        set(draw.sign, 1);
        set(draw.column, warning > 0.85 ? 0.15 : 0);
        draw.column.scale.set(0.3, 0.3, COLUMN_HEIGHT);
        set(draw.flash, 0);
        continue;
      }
      // (fallen: the light, the flash ring widening)
      const t = Math.min(1, (now - bolt.at) / BOLT_SHOW);
      set(draw.fill, 0.5 * (1 - t));
      set(draw.edge, 1 - t);
      set(draw.ring, 0);
      set(draw.sign, 0);
      set(draw.column, 0.95 * (1 - t));
      draw.column.scale.set(
        BOLT_RADIUS * (0.6 + 0.4 * (1 - t)),
        BOLT_RADIUS * (0.6 + 0.4 * (1 - t)),
        COLUMN_HEIGHT
      );
      draw.flash.scale.setScalar(1 + 0.8 * t);
      set(draw.flash, 1 - t);
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const body of [this.near, this.far]) {
      body.mixer.stopAllAction();
      body.mixer.uncacheRoot(body.mixer.getRoot());
    }
    this.poles?.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
    for (const texture of this.textures) {
      texture.dispose();
    }
  }
}
