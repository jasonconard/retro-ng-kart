import {
  AdditiveBlending,
  AnimationAction,
  AnimationMixer,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  FrontSide,
  Group,
  IcosahedronGeometry,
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
  SphereGeometry,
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
  BOULDER_FALL,
  BOULDER_RADIUS,
  BOULDER_SHOW,
  BOULDER_WARN,
  BURN_RADIUS,
  BURN_TIME,
  BURN_WARN,
  PUFF_TIME,
  SPIKE_RADIUS,
  SPIKE_SINK,
  SPIKE_WARN,
  STAFF_ARC,
  STAFF_HIT,
  STAFF_REACH,
  STAFF_SWING,
  WUKONG_HEIGHT,
  Wukong,
  WukongBody,
  spikePoints,
} from "./wukong";
import { SurfMotion, stepSurf, surfMotion, turnTo } from "./wukong-surf";
import { frameStep } from "./frame-step";

/**
 * Wukong drawn (wukong.ts tells where he is and what he does), the Pencil mock-ups
 * « 12 · Boss Wukong » (its indicators' board, frames 3a-4b):
 *
 * - his model (assets/models/boss-wukong.glb, design/boss/blender/wukong_kit.py: a
 *   skeleton and its actions, idle_cloud, perch, staff_ready, staff_swing, cast,
 *   levitate, hit, defeat), in the pilots' toon shading (MeshToonMaterial, two light
 *   steps, a third bright one for the golds: kart3d.ts), ~5 m = WUKONG_HEIGHT px; its
 *   far version (boss-wukong-far.glb, a third of the triangles) past FAR_DISTANCE;
 *   one face shown (calm; fierce when levitating), one staff (in his hand; on his
 *   back while levitating, in his hand again to strike): the others hidden;
 * - BODIES_MAX of him made at once (phase 4: the true one and his two clones, each
 *   his own skeleton and mixer, the materials and geometries shared): the clones
 *   hidden until they show up, compiled with the rest;
 * - his cloud under his feet (boss-wukong-cloud.glb, its far version);
 * - the ground's warnings (the indicators' board): the bolts' (yellow, a ring closing
 *   in, a sign with a bolt, then the light falling), the embers' (orange, smouldering
 *   then burning, flames and a timer over them), the rock spikes' (a cracked brown
 *   circle, then the spikes bursting out, standing, sinking), the boulders' (a shadow
 *   growing in a red circle, the boulder falling, its burst);
 * - his raised staff's golden glint (no mark on the ground: his posture is the
 *   warning), his sweep's arc a moment, a spark as he parries; the TOUCHABLE ring on
 *   the ground under him while he can be hurt there;
 * - smoke puffs (a teleport, a swap; violet: a clone vanishing);
 * - the high bamboos he lands on, when the arena has none of its own (the debug's).
 *
 * Everything made at the fight's start (compiled with the race's objects, hub.service.ts
 * raceAdded; the models loaded before: `WukongView.load`), nothing made afterwards:
 * the hidden parts are hidden, never added or removed. About 12 000 triangles near a
 * body (4 600 far).
 */

const MODELS = "assets/models/";
/** His model's height (m), so its scale to his px */
const MODEL_HEIGHT = 4.82;
/** Past this far from the camera (px): his far models */
export const FAR_DISTANCE = 170;
/** His bodies drawn at most (the true one and two clones) */
const BODIES_MAX = 3;
/** The ground's warnings drawn at most at once, of each kind */
const BOLTS_MAX = 6;
const BURNS_MAX = 4;
const SPIKES_MAX = 3;
const BOULDERS_MAX = 4;
const PUFFS_MAX = 10;
/** The light's column (px high), a boulder's fall (px high) */
const COLUMN_HEIGHT = 110;
const FALL_HEIGHT = 120;
/** The indicators' colours (the mock-up's board) */
const BOLT_COLOR = "#ffd84a";
const GOLD = "#ffd23a";
const SPIKE_COLOR = "#c98a4b";
const BURN_COLOR = "#ff7a1a";
const BOULDER_COLOR = "#ff4f5e";
const WEAK_COLOR = "#35d6ff";
/** The crossfade between two actions (s) */
const FADE = 0.18;
/** His drawn yaw turned to his way (surfing) or his facing at most this fast (rad a s) */
const YAW_TURN = 7;
/** The sweep's action: its blow's frame (s at 24 fps, f9) brought to STAFF_HIT */
const SWING_BLOW = 9 / 24;
/** A spike's size (px): its foot's radius, its height */
const SPIKE_FOOT = 2.6;
const SPIKE_HEIGHT = 9;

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
export function ramps() {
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

/** The two flat tones of the toon models (the Kraken's vertex-coloured ones too) */
export const clothRamp = (): Texture => ramps().cloth;

const METALS = /_(armor_gold|staff_gold|cloud_gold|eye_fierce_gold)$/;
const CLOUDS = /_cloud(_gold)?$/;

/** A model's materials made toon (one per material of the file, shared) */
export function toonify(model: Object3D, materials: Map<string, Material>) {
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

/** A 64 px canvas drawn by `draw`, as a texture */
function canvasTexture(
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D) => void
): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  if (g) {
    draw(g);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = "srgb";
  return texture;
}

/** A sign's picture: a disc of the warning's colour, a white rim, its pictogram */
function sign(color: string, pictogram: (g: CanvasRenderingContext2D) => void) {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = color;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 4.3;
    g.beginPath();
    g.arc(32, 32, 29, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.lineWidth = 4;
    g.lineJoin = "round";
    g.lineCap = "round";
    g.beginPath();
    pictogram(g);
    g.stroke();
  });
}

/** The pictograms (lucide's: zap, mountain, flame, bomb) */
const PICTOGRAMS = {
  bolt: (g: CanvasRenderingContext2D) => {
    g.moveTo(35, 14);
    g.lineTo(20, 35);
    g.lineTo(32, 35);
    g.lineTo(29, 50);
    g.lineTo(44, 29);
    g.lineTo(32, 29);
    g.closePath();
  },
  spikes: (g: CanvasRenderingContext2D) => {
    g.moveTo(16, 44);
    g.lineTo(27, 22);
    g.lineTo(33, 32);
    g.lineTo(38, 26);
    g.lineTo(48, 44);
    g.closePath();
  },
  burn: (g: CanvasRenderingContext2D) => {
    g.moveTo(32, 14);
    g.bezierCurveTo(40, 24, 46, 30, 44, 39);
    g.bezierCurveTo(42, 47, 36, 50, 32, 50);
    g.bezierCurveTo(26, 50, 20, 46, 20, 38);
    g.bezierCurveTo(20, 32, 24, 30, 26, 26);
    g.bezierCurveTo(28, 31, 30, 33, 32, 34);
    g.bezierCurveTo(32, 26, 30, 20, 32, 14);
  },
  boulder: (g: CanvasRenderingContext2D) => {
    g.arc(30, 36, 12, 0, Math.PI * 2);
    g.moveTo(38, 27);
    g.lineTo(43, 21);
    g.moveTo(45, 15);
    g.lineTo(47, 13);
  },
} as const;

/** A soft star of light (the staff's glint, the parry's spark) */
function glintTexture(): Texture {
  return canvasTexture(64, 64, (g) => {
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.25, "rgba(255,226,122,0.9)");
    glow.addColorStop(1, "rgba(255,200,61,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "rgba(255,255,255,0.95)";
    for (const [w, h] of [
      [3, 30],
      [30, 3],
    ]) {
      g.fillRect(32 - w / 2, 32 - h / 2, w, h);
    }
  });
}

/** A smoke puff's picture: soft white balls (tinted by its material) */
function smokeTexture(): Texture {
  return canvasTexture(64, 64, (g) => {
    for (const [x, y, r] of [
      [32, 36, 20],
      [20, 30, 13],
      [44, 30, 13],
      [32, 20, 14],
    ]) {
      const ball = g.createRadialGradient(x, y, 0, x, y, r);
      ball.addColorStop(0, "rgba(255,255,255,0.95)");
      ball.addColorStop(0.7, "rgba(235,235,240,0.7)");
      ball.addColorStop(1, "rgba(220,220,230,0)");
      g.fillStyle = ball;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** The embers' flames: a row of tongues of fire, their feet glowing */
function flamesTexture(): Texture {
  return canvasTexture(128, 64, (g) => {
    const glow = g.createLinearGradient(0, 64, 0, 0);
    glow.addColorStop(0, "rgba(255,210,90,0.95)");
    glow.addColorStop(0.45, "rgba(255,122,26,0.85)");
    glow.addColorStop(1, "rgba(255,60,20,0)");
    g.fillStyle = glow;
    for (const [x, w, h] of [
      [14, 12, 34],
      [34, 16, 52],
      [56, 12, 40],
      [76, 18, 58],
      [98, 12, 38],
      [116, 10, 28],
    ]) {
      g.beginPath();
      g.moveTo(x - w, 64);
      g.quadraticCurveTo(x - w * 0.6, 64 - h * 0.5, x, 64 - h);
      g.quadraticCurveTo(x + w * 0.6, 64 - h * 0.5, x + w, 64);
      g.closePath();
      g.fill();
    }
  });
}

/** The spikes' cracked ground: a brown disc, dark cracks out of its middle */
function crackTexture(): Texture {
  return canvasTexture(128, 128, (g) => {
    g.fillStyle = "rgba(201,138,75,0.95)";
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(50,24,8,1)";
    g.lineWidth = 4;
    g.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      g.beginPath();
      g.moveTo(64, 64);
      let x = 64;
      let y = 64;
      for (let k = 1; k <= 4; k++) {
        const bend = a + Math.sin(i * 3 + k) * 0.35;
        x += Math.cos(bend) * 14;
        y += Math.sin(bend) * 14;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
}

/** The embers' timer (the mock-up's: a dark pill, an orange rim, a flame, its seconds) */
function timerTexture(seconds: number): Texture {
  return canvasTexture(96, 64, (g) => {
    g.fillStyle = "rgba(8,18,29,0.9)";
    g.strokeStyle = BURN_COLOR;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(4, 8, 88, 48, 22);
    g.fill();
    g.stroke();
    g.fillStyle = BURN_COLOR;
    g.beginPath();
    g.moveTo(28, 18);
    g.bezierCurveTo(36, 26, 38, 32, 36, 38);
    g.bezierCurveTo(34, 45, 22, 46, 20, 38);
    g.bezierCurveTo(19, 32, 24, 28, 28, 18);
    g.fill();
    g.fillStyle = "#ffffff";
    g.font = "900 30px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(seconds), 62, 33);
  });
}

/** One of his models (near or far): its root, its mixer, its actions, its parts */
interface Body {
  root: Group;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
  faces: { calm: Object3D | null; fierce: Object3D | null };
  staffs: { hand: Object3D | null; back: Object3D | null };
}

/** One of him drawn: his near and far models, his cloud, his action now */
interface BodyDraw {
  near: Body;
  far: Body;
  cloud: Object3D;
  cloudFar: Object3D;
  action: string;
  /** On his cloud: his true way, his speed, surfing or not, his lean */
  surf: SurfMotion;
  /** His drawn yaw (rad: his facing, or his way while he surfs, turned to softly) */
  yaw: number | null;
  /** His TOUCHABLE ring on the ground */
  weak: Group;
}

/** A warning on the ground: its fill, its edge, its ring closing in, its sign */
interface ZoneDraw {
  zone: Group;
  fill: Mesh;
  edge: Mesh;
  ring: Mesh;
  sign: Sprite | null;
}

/** A bolt's drawing: its zone on the ground, its light */
interface BoltDraw extends ZoneDraw {
  column: Mesh;
  flash: Mesh;
}

/** Embers: their zone, their flames, their timer (a sprite a second: one shown) */
interface BurnDraw extends ZoneDraw {
  flames: Sprite;
  timer: Sprite[];
}

/** A boulder: its zone, its shadow, the rock, its burst */
interface BoulderDraw extends ZoneDraw {
  shadow: Mesh;
  rock: Mesh;
  blast: Mesh;
}

export class WukongView {
  readonly root = new Group();
  private readonly draws: BodyDraw[] = [];
  private readonly bolts: BoltDraw[] = [];
  private readonly burnDraws: BurnDraw[] = [];
  private readonly spikeZones: ZoneDraw[] = [];
  private readonly spikeMeshes: InstancedMesh;
  private readonly boulderDraws: BoulderDraw[] = [];
  private readonly puffDraws: Sprite[] = [];
  private readonly timers: SpriteMaterial[] = [];
  private readonly glint: Sprite;
  private readonly spark: Sprite;
  private readonly arc: Mesh;
  private readonly poles: InstancedMesh | null = null;
  private lastRender = -1;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly textures: Texture[] = [];
  private readonly camera = new Vector3();
  private readonly at = new Vector3();
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();
  private readonly spot = new Vector3();
  private readonly violet = new Color("#b9a6ff");
  private readonly grey = new Color("#e8e4ee");
  /** The shared shapes of the ground's warnings */
  private readonly shapes: {
    disc: BufferGeometry;
    edge: BufferGeometry;
    thin: BufferGeometry;
  };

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
    const disc = new CircleGeometry(1, 32);
    const edge = new RingGeometry(0.9, 1, 40);
    const thin = new RingGeometry(0.86, 1, 40);
    this.shapes = { disc, edge, thin };
    this.geometries.push(disc, edge, thin);
    for (let i = 0; i < BODIES_MAX; i++) {
      const cloud = this.upright(
        SkeletonUtils.clone(models.cloud.scene),
        scale
      );
      const cloudFar = this.upright(
        SkeletonUtils.clone(models.cloudFar.scene),
        scale
      );
      toonify(cloud, shared);
      toonify(cloudFar, shared);
      const draw: BodyDraw = {
        near: this.body(models.near, shared, scale),
        far: this.body(models.far, shared, scale),
        cloud,
        cloudFar,
        action: "",
        surf: surfMotion(),
        yaw: null,
        weak: this.zoneDraw(WEAK_COLOR, null, 1.6).zone,
      };
      // (his lean about his way, then his yaw: rotation.y before rotation.z)
      for (const part of [draw.near.root, draw.far.root, cloud, cloudFar]) {
        part.rotation.order = "ZXY";
      }
      this.root.add(draw.near.root, draw.far.root, cloud, cloudFar);
      this.draws.push(draw);
      this.play(draw, "idle_cloud", true);
    }
    this.materials.push(...shared.values());
    // The bolts' zones and lights
    const column = new CylinderGeometry(0.22, 0.32, 1, 10, 1, true);
    // (up the world's z, its foot at 0)
    column.rotateX(Math.PI / 2);
    column.translate(0, 0, 0.5);
    this.geometries.push(column);
    const boltSign = sign(BOLT_COLOR, PICTOGRAMS.bolt);
    this.textures.push(boltSign);
    for (let i = 0; i < BOLTS_MAX; i++) {
      this.bolts.push(this.boltDraw(column, boltSign));
    }
    // The embers: their zone, their flames, their timer (one picture a second)
    const burnSign = sign(BURN_COLOR, PICTOGRAMS.burn);
    const flames = flamesTexture();
    this.textures.push(burnSign, flames);
    for (let s = 1; s <= BURN_TIME / 1000; s++) {
      const texture = timerTexture(s);
      this.textures.push(texture);
      const material = new SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      this.materials.push(material);
      this.timers.push(material);
    }
    for (let i = 0; i < BURNS_MAX; i++) {
      this.burnDraws.push(this.burnDraw(burnSign, flames));
    }
    // The rock spikes: their cracked circle, the spikes (one draw for all)
    const spikeSign = sign(SPIKE_COLOR, PICTOGRAMS.spikes);
    const crack = crackTexture();
    this.textures.push(spikeSign, crack);
    for (let i = 0; i < SPIKES_MAX; i++) {
      const zone = this.zoneDraw(SPIKE_COLOR, spikeSign, SPIKE_RADIUS);
      const fill = zone.fill.material as MeshBasicMaterial;
      fill.map = crack;
      fill.color.set("#ffffff");
      this.spikeZones.push(zone);
    }
    const spike = new ConeGeometry(SPIKE_FOOT, SPIKE_HEIGHT, 5);
    spike.rotateX(Math.PI / 2);
    spike.translate(0, 0, SPIKE_HEIGHT / 2);
    const rockMaterial = new MeshToonMaterial({
      color: "#8a6a4a",
      gradientMap: ramps().cloth,
    });
    this.geometries.push(spike);
    this.materials.push(rockMaterial);
    this.spikeMeshes = new InstancedMesh(spike, rockMaterial, SPIKES_MAX * 5);
    this.spikeMeshes.castShadow = true;
    this.spikeMeshes.frustumCulled = false;
    this.root.add(this.spikeMeshes);
    // The boulders: their zone, their shadow, the rock, its burst
    const boulderSign = sign(BOULDER_COLOR, PICTOGRAMS.boulder);
    this.textures.push(boulderSign);
    const rock = new IcosahedronGeometry(5, 0);
    const ball = new SphereGeometry(1, 16, 10);
    this.geometries.push(rock, ball);
    for (let i = 0; i < BOULDERS_MAX; i++) {
      this.boulderDraws.push(this.boulderDraw(boulderSign, rock, ball));
    }
    // The smoke puffs
    const smoke = smokeTexture();
    this.textures.push(smoke);
    for (let i = 0; i < PUFFS_MAX; i++) {
      const material = new SpriteMaterial({
        map: smoke,
        transparent: true,
        depthWrite: false,
      });
      this.materials.push(material);
      const puff = new Sprite(material);
      puff.renderOrder = 7;
      puff.visible = false;
      this.root.add(puff);
      this.puffDraws.push(puff);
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
      opacity: 0.4,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.arc = new Mesh(sweep, sweepMaterial);
    this.arc.scale.setScalar(STAFF_REACH);
    this.arc.renderOrder = 4;
    this.arc.visible = false;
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
      for (const [i, perch] of perches.entries()) {
        this.matrix.compose(
          new Vector3(perch.x, -perch.y, this.heightAt(perch.x, perch.y)),
          new Quaternion(),
          new Vector3(1, 1, perch.h)
        );
        this.poles.setMatrixAt(i, this.matrix);
      }
      this.poles.castShadow = true;
      this.geometries.push(pole);
      this.materials.push(poleMaterial);
      this.root.add(this.poles);
    }
    scene.add(this.root);
    // (everything hidden at once, as the first frame has it; compiled hidden all the same)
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
    this.dress(body, false, true);
    return body;
  }

  /** His face (calm, fierce: levitating), his staff (in his hand, on his back) */
  private dress(body: Body, fierce: boolean, inHand: boolean) {
    const { faces, staffs } = body;
    if (faces.calm) {
      faces.calm.visible = !fierce;
    }
    if (faces.fierce) {
      faces.fierce.visible = fierce;
    }
    if (staffs.hand) {
      staffs.hand.visible = inHand;
    }
    if (staffs.back) {
      staffs.back.visible = !inHand;
    }
  }

  private flat(
    geometry: BufferGeometry,
    color: string,
    order: number,
    opacity = 1,
    additive = false
  ): Mesh {
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
      ...(additive ? { blending: AdditiveBlending } : {}),
    });
    this.materials.push(material);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    return mesh;
  }

  /** A warning on the ground of `radius` (px): fill, edge, closing ring, its sign */
  private zoneDraw(
    color: string,
    signTexture: Texture | null,
    radius: number
  ): ZoneDraw {
    const { disc, edge, thin } = this.shapes;
    const zone = new Group();
    const fill = this.flat(disc, color, 2, 0.3);
    const edgeMesh = this.flat(edge, color, 3, 0.9);
    const ring = this.flat(thin, "#ffffff", 3, 0.75);
    zone.add(fill, edgeMesh, ring);
    let signSprite: Sprite | null = null;
    if (signTexture) {
      const material = new SpriteMaterial({
        map: signTexture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      this.materials.push(material);
      signSprite = new Sprite(material);
      signSprite.scale.setScalar(10 / radius);
      signSprite.position.z = 16 / radius;
      signSprite.renderOrder = 6;
      zone.add(signSprite);
    }
    zone.scale.setScalar(radius);
    zone.visible = false;
    this.root.add(zone);
    return { zone, fill, edge: edgeMesh, ring, sign: signSprite };
  }

  private boltDraw(column: BufferGeometry, signTexture: Texture): BoltDraw {
    const zone = this.zoneDraw(BOLT_COLOR, signTexture, BOLT_RADIUS);
    (zone.ring.material as MeshBasicMaterial).color.set("#fff3b0");
    const flash = this.flat(this.shapes.thin, "#ffffff", 3);
    zone.zone.add(flash);
    const columnMesh = this.flat(column, "#fff6c8", 5, 0.9, true);
    (columnMesh.material as MeshBasicMaterial).side = FrontSide;
    columnMesh.scale.set(BOLT_RADIUS, BOLT_RADIUS, COLUMN_HEIGHT);
    columnMesh.visible = false;
    this.root.add(columnMesh);
    return { ...zone, column: columnMesh, flash };
  }

  private burnDraw(signTexture: Texture, flames: Texture): BurnDraw {
    const zone = this.zoneDraw(BURN_COLOR, signTexture, BURN_RADIUS);
    const flameMaterial = new SpriteMaterial({
      map: flames,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(flameMaterial);
    const flameSprite = new Sprite(flameMaterial);
    flameSprite.center.set(0.5, 0);
    flameSprite.renderOrder = 5;
    flameSprite.visible = false;
    // (one sprite a second, shown in turn: no material changed as it counts down)
    const timer = this.timers.map((material) => {
      const sprite = new Sprite(material);
      sprite.scale.set(10.5, 7, 1);
      sprite.renderOrder = 8;
      sprite.visible = false;
      this.root.add(sprite);
      return sprite;
    });
    this.root.add(flameSprite);
    return { ...zone, flames: flameSprite, timer };
  }

  private boulderDraw(
    signTexture: Texture,
    rock: BufferGeometry,
    ball: BufferGeometry
  ): BoulderDraw {
    const zone = this.zoneDraw(BOULDER_COLOR, signTexture, BOULDER_RADIUS);
    const shadow = this.flat(this.shapes.disc, "#10060a", 2, 0.45);
    shadow.visible = false;
    const rockMaterial = new MeshToonMaterial({
      color: "#6b5a52",
      emissive: "#3a0c08",
      gradientMap: ramps().cloth,
    });
    this.materials.push(rockMaterial);
    const rockMesh = new Mesh(rock, rockMaterial);
    rockMesh.castShadow = true;
    rockMesh.visible = false;
    const blast = this.flat(ball, "#ffb04a", 6, 0.8, true);
    blast.visible = false;
    this.root.add(shadow, rockMesh, blast);
    return { ...zone, shadow, rock: rockMesh, blast };
  }

  private glow(texture: Texture, size: number): Sprite {
    const material = new SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(material);
    const sprite = new Sprite(material);
    sprite.scale.setScalar(size);
    sprite.renderOrder = 7;
    sprite.visible = false;
    this.root.add(sprite);
    return sprite;
  }

  /** One of him's action now (crossfaded from the last); `loop` or played once, held */
  private play(draw: BodyDraw, name: string, loop: boolean, speed = 1) {
    if (name === draw.action) {
      return;
    }
    const last = draw.action;
    draw.action = name;
    for (const body of [draw.near, draw.far]) {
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
  private actionOf(
    body: WukongBody,
    now: number,
    surfing: boolean
  ): { name: string; loop: boolean; speed?: number } {
    const levitating = this.wukong.phaseInfo.form === "levitate";
    if (body.state === "dead") {
      return { name: "defeat", loop: false };
    }
    if (now - body.hurtAt < 450) {
      return { name: "hit", loop: false };
    }
    switch (body.state) {
      case "cast": {
        return { name: "cast", loop: false };
      }
      case "perched":
      case "grounded": {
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
        if (levitating) {
          return { name: "levitate", loop: true };
        }
        // (on his cloud, moving: riding it as a board)
        return { name: surfing ? "surf_cloud" : "idle_cloud", loop: true };
      }
    }
  }

  /** Every screen frame: him (his clones), his cloud, the ground's warnings, his staff */
  render(now: number, camera: { x: number; y: number; z: number } | null) {
    const wukong = this.wukong;
    const dt = frameStep(now, this.lastRender, 0.1);
    this.lastRender = now;
    if (camera) {
      this.camera.set(camera.x, camera.y, camera.z);
    }
    const fierce = wukong.phaseInfo.form === "levitate";
    for (const [i, draw] of this.draws.entries()) {
      this.renderBody(draw, wukong.bodies[i] ?? null, now, dt, fierce, camera);
    }
    this.renderBolts(now);
    this.renderBurns(now);
    this.renderSpikes(now);
    this.renderBoulders(now);
    this.renderPuffs(now);
    this.renderStaff(now);
  }

  private renderBody(
    draw: BodyDraw,
    body: WukongBody | null,
    now: number,
    dt: number,
    fierce: boolean,
    camera: unknown
  ) {
    if (!body?.present) {
      for (const part of [
        draw.near.root,
        draw.far.root,
        draw.cloud,
        draw.cloudFar,
        draw.weak,
      ]) {
        part.visible = false;
      }
      draw.surf.x = draw.surf.y = null;
      draw.yaw = null;
      return;
    }
    // On his cloud, moving: he surfs, side-on to his true way (turned to it, leaning
    // into the turns); else turned to his facing (the kart)
    const onCloud = this.wukong.cloudUnder(body);
    const surf = stepSurf(draw.surf, body.x, body.y, dt);
    const action = this.actionOf(body, now, onCloud && surf.surfing);
    this.play(draw, action.name, action.loop, action.speed);
    const surfing = action.name === "surf_cloud";
    if (draw.yaw === null) {
      draw.yaw = body.facing;
    }
    draw.yaw = turnTo(draw.yaw, surfing ? surf.way : body.facing, YAW_TURN, dt);
    const lean = surfing ? surf.lean : 0;
    const ground = this.heightAt(body.x, body.y);
    // (his height over the ground under him: on a perch, its top)
    const z = ground + body.z;
    const far =
      camera !== null &&
      this.camera.distanceTo(this.at.set(body.x, -body.y, z)) > FAR_DISTANCE;
    const inHand = !fierce || body.staffInHand;
    for (const [model, shown] of [
      [draw.near, !far],
      [draw.far, far],
    ] as const) {
      model.root.visible = shown;
      if (!shown) {
        continue;
      }
      model.root.position.set(body.x, -body.y, z);
      model.root.rotation.z = draw.yaw;
      model.root.rotation.y = lean;
      this.dress(model, fierce, inHand);
      model.mixer.update(dt);
    }
    // His cloud under his feet (bobbing, turned and leaning with him: his board),
    // not on a perch nor levitating
    const bob = Math.sin(now / 420) * 0.4;
    for (const [cloud, shown] of [
      [draw.cloud, onCloud && !far],
      [draw.cloudFar, onCloud && far],
    ] as const) {
      cloud.visible = shown;
      cloud.position.set(body.x, -body.y, z + bob);
      cloud.rotation.z = draw.yaw;
      cloud.rotation.y = lean;
    }
    // His TOUCHABLE ring on the ground (out of breath, landed)
    const weakRing =
      body.weak() && body.state !== "perched" && this.wukong.hp > 0;
    draw.weak.visible = weakRing;
    if (weakRing) {
      const left = body.weakLeft(now) ?? 0;
      draw.weak.position.set(body.x, -body.y, ground + 0.6);
      draw.weak.scale.setScalar(7 + Math.sin(now / 120) * 0.4);
      const ring = draw.weak.children[2] as Mesh;
      ring.scale.setScalar(Math.max(0.05, left));
    }
  }

  /** A warning's zone at (x, y): shown, its ring closing in (`warning` 0..1), pulsing */
  private showZone(
    draw: ZoneDraw,
    x: number,
    y: number,
    warning: number,
    now: number
  ) {
    draw.zone.visible = true;
    draw.zone.position.set(x, -y, this.heightAt(x, y) + 0.8);
    const pulse = 0.5 + 0.5 * Math.sin(now / (50 + 90 * (1 - warning)));
    (draw.fill.material as MeshBasicMaterial).opacity = 0.28 + 0.14 * pulse;
    (draw.edge.material as MeshBasicMaterial).opacity = 0.85 + 0.15 * pulse;
    draw.ring.visible = true;
    draw.ring.scale.setScalar(Math.max(0.04, 1 - warning));
    if (draw.sign) {
      draw.sign.visible = true;
    }
  }

  /** The bolts: their zones closing in, then their light falling */
  private renderBolts(now: number) {
    const wukong = this.wukong;
    for (const [i, draw] of this.bolts.entries()) {
      const bolt = wukong.bolts[i];
      if (!bolt) {
        draw.zone.visible = false;
        draw.column.visible = false;
        continue;
      }
      const ground = this.heightAt(bolt.x, bolt.y);
      draw.column.position.set(bolt.x, -bolt.y, ground);
      const warning = wukong.boltWarning(bolt, now);
      if (warning !== null) {
        this.showZone(draw, bolt.x, bolt.y, warning, now);
        draw.column.visible = warning > 0.85;
        (draw.column.material as MeshBasicMaterial).opacity = 0.15;
        draw.column.scale.set(0.3, 0.3, COLUMN_HEIGHT);
        draw.flash.visible = false;
        continue;
      }
      // (fallen: the light, the flash ring widening)
      const t = Math.min(1, (now - bolt.at) / BOLT_SHOW);
      draw.zone.visible = true;
      (draw.fill.material as MeshBasicMaterial).opacity = 0.5 * (1 - t);
      (draw.edge.material as MeshBasicMaterial).opacity = 1 - t;
      draw.ring.visible = false;
      draw.sign!.visible = false;
      draw.column.visible = true;
      (draw.column.material as MeshBasicMaterial).opacity = 0.95 * (1 - t);
      draw.column.scale.set(
        BOLT_RADIUS * (0.6 + 0.4 * (1 - t)),
        BOLT_RADIUS * (0.6 + 0.4 * (1 - t)),
        COLUMN_HEIGHT
      );
      draw.flash.visible = true;
      draw.flash.scale.setScalar(1 + 0.8 * t);
      (draw.flash.material as MeshBasicMaterial).opacity = 1 - t;
    }
  }

  /** The embers: smouldering (their ring closing in), burning (flames, their timer) */
  private renderBurns(now: number) {
    const burns = this.wukong.burns;
    for (const [i, draw] of this.burnDraws.entries()) {
      const burn = burns[i];
      if (!burn) {
        draw.zone.visible = draw.flames.visible = false;
        this.showTimer(draw, -1);
        continue;
      }
      const ground = this.heightAt(burn.x, burn.y);
      if (now < burn.at) {
        this.showZone(
          draw,
          burn.x,
          burn.y,
          1 - (burn.at - now) / BURN_WARN,
          now
        );
        draw.flames.visible = false;
        this.showTimer(draw, -1);
        continue;
      }
      this.showZone(draw, burn.x, burn.y, 1, now);
      draw.ring.visible = false;
      draw.sign!.visible = false;
      // (burning: brighter, flickering; its last seconds fading)
      const left = burn.until - now;
      const fade = Math.min(1, left / 800);
      const flicker = 0.5 + 0.5 * Math.sin(now / 60 + i * 2);
      (draw.fill.material as MeshBasicMaterial).opacity =
        (0.45 + 0.15 * flicker) * fade;
      draw.flames.visible = true;
      draw.flames.position.set(burn.x, -burn.y, ground + 0.2);
      draw.flames.scale.set(
        BURN_RADIUS * 1.9,
        BURN_RADIUS * (0.7 + 0.12 * flicker),
        1
      );
      draw.flames.material.opacity = 0.9 * fade;
      const second = Math.max(
        0,
        Math.min(this.timers.length - 1, Math.ceil(left / 1000) - 1)
      );
      this.showTimer(draw, second);
      draw.timer[second].position.set(burn.x, -burn.y, ground + 11);
    }
  }

  /** The embers' timer showing `second` (its index; -1: none) */
  private showTimer(draw: BurnDraw, second: number) {
    for (const [i, sprite] of draw.timer.entries()) {
      sprite.visible = i === second;
    }
  }

  /** The rock spikes: their cracked circle, then bursting out, standing, sinking */
  private renderSpikes(now: number) {
    const spikes = this.wukong.spikes;
    let n = 0;
    for (const [i, zone] of this.spikeZones.entries()) {
      const one = spikes[i];
      if (!one) {
        zone.zone.visible = false;
        continue;
      }
      const ground = this.heightAt(one.x, one.y);
      if (now < one.at) {
        this.showZone(zone, one.x, one.y, 1 - (one.at - now) / SPIKE_WARN, now);
        // (its cracked ground plain to see)
        (zone.fill.material as MeshBasicMaterial).opacity = 0.85;
        continue;
      }
      zone.zone.visible = true;
      zone.ring.visible = false;
      zone.sign!.visible = false;
      (zone.fill.material as MeshBasicMaterial).opacity = 0.85;
      (zone.edge.material as MeshBasicMaterial).opacity = 0.5;
      // (out in 120 ms, down over SPIKE_SINK)
      const rise = Math.min(1, (now - one.at) / 120);
      const sink = Math.min(1, Math.max(0, (one.until - now) / SPIKE_SINK));
      const height = Math.min(rise, sink);
      for (const [k, point] of spikePoints(one).entries()) {
        const tall = k === 0 ? 1.25 : 0.85 + ((k * 37) % 10) / 40;
        this.turn.setFromAxisAngle(
          this.spot.set(Math.cos(k * 2.1), Math.sin(k * 2.1), 0),
          k === 0 ? 0 : 0.22
        );
        this.matrix.compose(
          this.at.set(point.x, -point.y, ground - 0.5),
          this.turn,
          this.size.set(1, 1, Math.max(0.01, height * tall))
        );
        this.spikeMeshes.setMatrixAt(n++, this.matrix);
      }
    }
    this.spikeMeshes.count = n;
    this.spikeMeshes.visible = n > 0;
    this.spikeMeshes.instanceMatrix.needsUpdate = true;
  }

  /** The boulders: a shadow growing in a red circle, the fall, the burst */
  private renderBoulders(now: number) {
    const boulders = this.wukong.boulders;
    for (const [i, draw] of this.boulderDraws.entries()) {
      const boulder = boulders[i];
      if (!boulder) {
        draw.zone.visible = false;
        draw.shadow.visible = draw.rock.visible = draw.blast.visible = false;
        continue;
      }
      const ground = this.heightAt(boulder.x, boulder.y);
      if (!boulder.fallen) {
        const warning = 1 - (boulder.at - now) / BOULDER_WARN;
        this.showZone(draw, boulder.x, boulder.y, warning, now);
        draw.shadow.visible = true;
        draw.shadow.position.set(boulder.x, -boulder.y, ground + 0.7);
        draw.shadow.scale.setScalar(BOULDER_RADIUS * (0.15 + 0.5 * warning));
        // (falling, its last BOULDER_FALL)
        const fall = (boulder.at - now) / BOULDER_FALL;
        draw.rock.visible = fall < 1;
        draw.rock.position.set(
          boulder.x,
          -boulder.y,
          ground + 5 + Math.max(0, fall) * FALL_HEIGHT
        );
        draw.rock.rotation.set(now / 200, now / 300, 0);
        draw.blast.visible = false;
        continue;
      }
      // (burst: a ball of fire widening, the zone fading)
      const t = Math.min(1, (now - boulder.at) / BOULDER_SHOW);
      draw.zone.visible = true;
      draw.ring.visible = false;
      draw.sign!.visible = false;
      (draw.fill.material as MeshBasicMaterial).opacity = 0.5 * (1 - t);
      (draw.edge.material as MeshBasicMaterial).opacity = 1 - t;
      draw.shadow.visible = draw.rock.visible = false;
      draw.blast.visible = true;
      draw.blast.position.set(boulder.x, -boulder.y, ground + 3);
      draw.blast.scale.setScalar(BOULDER_RADIUS * (0.4 + 0.7 * t));
      (draw.blast.material as MeshBasicMaterial).opacity = 0.85 * (1 - t);
    }
  }

  /** The smoke puffs: swelling, rising, fading (violet: a clone gone) */
  private renderPuffs(now: number) {
    const puffs = this.wukong.puffs;
    for (const [i, sprite] of this.puffDraws.entries()) {
      const puff = puffs[puffs.length - 1 - i];
      if (!puff) {
        sprite.visible = false;
        continue;
      }
      const t = Math.min(1, (now - puff.at) / PUFF_TIME);
      sprite.visible = true;
      sprite.position.set(
        puff.x,
        -puff.y,
        this.heightAt(puff.x, puff.y) + puff.z + WUKONG_HEIGHT * 0.5 + 4 * t
      );
      sprite.scale.setScalar(WUKONG_HEIGHT * (0.9 + 0.9 * t));
      sprite.material.color.copy(puff.violet ? this.violet : this.grey);
      sprite.material.opacity = 0.95 * (1 - t * t);
    }
  }

  /** The raised staffs' glint, the sweep's arc, the parry's spark */
  private renderStaff(now: number) {
    const bodies = this.wukong.present();
    const raised = bodies.find((body) => body.readyWarning(now) !== null);
    this.glint.visible = !!raised;
    if (raised) {
      const ready = raised.readyWarning(now)!;
      const z = this.heightAt(raised.x, raised.y) + raised.z;
      const side = raised.facing - Math.PI / 2;
      this.glint.position.set(
        raised.x + Math.sin(side) * 4,
        -(raised.y + Math.cos(side) * 4),
        z + WUKONG_HEIGHT * 1.05
      );
      this.glint.material.opacity = 0.55 + 0.45 * Math.sin(now / 70);
      this.glint.scale.setScalar(6 + 4 * ready);
    }
    // The sweep's arc, a moment as the staff goes through
    const swinging = bodies.find(
      (body) => body.state === "swing" && now - body.since <= STAFF_SWING
    );
    this.arc.visible = !!swinging;
    if (swinging) {
      const sweep = now - swinging.since;
      const t = sweep / STAFF_SWING;
      (this.arc.material as MeshBasicMaterial).opacity =
        sweep < STAFF_HIT ? 0.2 : 0.5 * (1 - t);
      this.arc.position.set(
        swinging.x,
        -swinging.y,
        this.heightAt(swinging.x, swinging.y) + swinging.z + 4
      );
      // (its middle along his facing: the ring's +y turned to the world's
      // (sin, -cos) of it)
      this.arc.rotation.z = swinging.facing + Math.PI;
    }
    // His parry's spark (on his staff, in front of him)
    let parried: WukongBody | null = null;
    for (const body of bodies) {
      if (now - body.parriedAt >= 0 && now - body.parriedAt < 350) {
        parried = body;
      }
    }
    this.spark.visible = !!parried;
    if (parried) {
      const parry = now - parried.parriedAt;
      this.spark.position.set(
        parried.x + Math.sin(parried.facing) * 3,
        -(parried.y + Math.cos(parried.facing) * 3),
        this.heightAt(parried.x, parried.y) + parried.z + WUKONG_HEIGHT * 0.55
      );
      this.spark.material.opacity = 1 - parry / 350;
      this.spark.scale.setScalar(10 + 14 * (parry / 350));
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const draw of this.draws) {
      for (const body of [draw.near, draw.far]) {
        body.mixer.stopAllAction();
        body.mixer.uncacheRoot(body.mixer.getRoot());
      }
    }
    this.poles?.dispose();
    this.spikeMeshes.dispose();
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
