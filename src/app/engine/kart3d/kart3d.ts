/**
 * The 3D vehicles and pilots modelled in Blender (design/vehicles/blender), exported
 * as .glb (assets/models) and shown in toon shading: a pilot in its vehicle, on its
 * wheels, with its accessory and its effects (exhaust flame, neon, boost trails).
 *
 * Ported from the configurator (design/vehicles/glb-pilots.js, glb-vehicles.js).
 * Units: 1 = about a metre; y up, the vehicle faces +z, the ground at y = 0.
 *
 * Pilots: one skinned mesh (bones root, spine, chest, head, upperarm/forearm/hand
 * .L/.R, cape_1…4, ear.L/R). Vehicles: materials named *_paint, *_stripe, *_pin,
 * *_accent take the pilot's livery, *_emblem its emblem, the wheels' *_rim a steel;
 * empties for the mounts (m_seat, m_steer, m_wing, m_exhaust_R/L, m_bumper,
 * m_antenna) and the wheels (w_front_R/L, w_rear_R/L; an empty's scale: its wheel's
 * width and radius, the tractor's big ones; the rover's two more, w_mid_R/L). The
 * body's extras: its footprint, a motorbike's « straddle » (the pilot's thighs opened)
 * and « lean » (into the turns), a sleigh's « skis » (runners, no wheels), a cloud's
 * « hover » (it floats, no wheels). Both front mounts on the axis: one front wheel (the
 * rocket). An exhaust mount's scale: how much bigger its flame is.
 */
import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  Bone,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  Euler,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  LIGHT_PARTS,
  LIGHT_PILOTS,
  LEGEND_LIVERY,
  GABARIT_SCALE,
  pilotLook,
} from "./kart3d-looks";
import { Grip, gripOf, Hold, holdOf, wheelTurn } from "./kart-grip";
import { DriftFx, driftFlame, setDriftFlame } from "./drift-fx";
import { buildSail, setSail } from "./kart-sail";
import { buildClaws, setClaws } from "./kart-claws";
import { buildStuds, setStuds } from "./kart-studs";
import { buildObsidian, setObsidian } from "./kart-obsidian";
import { Rotor, buildRotors, setRotors } from "./kart-rotors";
import { buildRuneGlow, buildRunes, setRuneGlow } from "./kart-runes";
import { buildLantern, Lantern, setLantern } from "./kart-lantern";
import { mergeSkinned, mergeStatic } from "./kart3d-merge";
import {
  PAINT_HUES,
  dropPaint,
  isPaint,
  isStarry,
  paintBody,
  shineOver,
  shiningSheet,
  takePaint,
} from "./kart-paint";

const MODELS = "assets/models/";
const EMBLEMS = "assets/img/emblems/";

/** Wheels: their radius (the body rises with bigger ones) */
const WHEEL_RADIUS: Record<string, number> = {
  slick: 0.2,
  classique: 0.22,
  "tout-terrain": 0.27,
  "flancs-blancs": 0.22,
  pleine: 0.21,
  rayons: 0.25,
};
const BASE_WHEEL_R = 0.22;
/** The accessories' mount points (the exhaust: one on each exhaust mount) */
const ACC_MOUNT: Record<string, string> = {
  aileron: "wing",
  "pare-choc": "bumper",
  antenne: "antenna",
  cle: "wing",
  malle: "wing",
  fer: "bumper",
  reacteur: "wing",
  ancre: "wing",
  parapluie: "wing",
  crete: "wing",
};
/** Ceux qui prennent la place de l'aileron d'origine d'un véhicule */
const NO_STOCK_WING = new Set([
  "aileron",
  "malle",
  "cle",
  "reacteur",
  "ancre",
  "parapluie",
  "crete",
]);
/** A touch smaller than modelled, to sit in the vehicles */
const PILOT_SCALE = 0.88;
const PILOT_METALS = /steel|gold|shine/;
const VEHICLE_METALS = /steel|chrome|engine|rim|hub/;
const STEEL = "#9aa3ae";

/** What a kart looks like: the driver, the vehicle and its parts (model ids) */
export interface Kart3dLook {
  driver: string;
  vehicle: string;
  /** Wheel model (classique, slick, tout-terrain) */
  wheel: string;
  /** Accessory model (aileron, echappement, pare-choc, antenne), null: none */
  accessory: string | null;
  /** La teinte de son accessoire (chez un marchand de zone), à la place de celle du pilote */
  tint?: string;
  /** Un autocollant d'animal rare à la place de l'emblème (stickers.ts) */
  sticker?: string;
  /** La livrée légendaire à la place de celle du pilote (kart3d-looks.ts) */
  legend?: boolean;
  /** Sa peinture (kart-paint.ts), à la place de la livrée du pilote */
  paint?: string;
  /** Les roues runiques (kart-runes.ts) */
  runes?: boolean;
  /** Sa lanterne spectrale cachée, même allumée (kart-lantern.ts) */
  noLantern?: boolean;
  /** Le modèle de sa tenue (menu/outfits.ts), à la place de celui du pilote */
  outfit?: string;
  effects: {
    flame: { on: boolean; color: string };
    neon: { on: boolean; color: string };
    trail: { on: boolean; color: string };
  };
}

/** Le détail d'un pilote et de son kart : entier, économique (petits appareils), de loin */
export type PilotDetail = "full" | "eco" | "mini";
const DETAIL_FILES: Record<PilotDetail, string> = {
  full: "",
  eco: "-eco",
  mini: "-mini",
};

// ---- loading (each file once) ----

const loader = new GLTFLoader();
const gltfs = new Map<string, Promise<GLTF | null>>();
const emblems = new Map<string, Promise<Texture | null>>();

function loadModel(name: string): Promise<GLTF | null> {
  if (!gltfs.has(name)) {
    gltfs.set(
      name,
      loader.loadAsync(MODELS + name + ".glb").catch(() => null)
    );
  }
  return gltfs.get(name);
}

/** Un véhicule, une roue : son modèle léger s'il existe, sinon l'original */
async function loadPart(
  name: string,
  detail: PilotDetail
): Promise<GLTF | null> {
  const end = DETAIL_FILES[detail];
  const light =
    end && LIGHT_PARTS.has(name) ? await loadModel(name + end) : null;
  return light ?? loadModel(name);
}

/** Le pilote dans sa tenue ; sans tenue, ou son fichier absent : l'original */
async function loadPilot(
  look: Kart3dLook,
  detail: PilotDetail
): Promise<GLTF | null> {
  // (le modèle économique, celui de loin, s'il existe)
  const end = DETAIL_FILES[detail];
  for (const name of look.outfit ? [look.outfit, look.driver] : [look.driver]) {
    const model =
      (end && LIGHT_PILOTS.has(look.driver)
        ? await loadModel(name + end)
        : null) ?? (await loadModel(name));
    if (model) {
      return model;
    }
  }
  return null;
}

/** Le pilote de loin, dans sa tenue ; null : il n'en a pas, ou il l'est déjà */
async function loadFarPilot(
  look: Kart3dLook,
  detail: PilotDetail
): Promise<GLTF | null> {
  return detail === "mini" || !LIGHT_PILOTS.has(look.driver)
    ? null
    : loadModel((look.outfit ?? look.driver) + DETAIL_FILES.mini);
}

function loadEmblem(id: string): Promise<Texture | null> {
  if (!emblems.has(id)) {
    emblems.set(
      id,
      new TextureLoader()
        .loadAsync(EMBLEMS + id + ".png")
        .then((t) => {
          t.magFilter = NearestFilter;
          t.colorSpace = SRGBColorSpace;
          return t;
        })
        .catch(() => null)
    );
  }
  return emblems.get(id);
}

// ---- toon shading ----

let RAMPS: { cloth: DataTexture; metal: DataTexture } | null = null;

/** Light ramps: two flat steps for cloth and skin, a third, bright one for metals */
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

type Paint = Partial<
  Record<"paint" | "stripe" | "pin" | "accent" | "rim", string>
>;

/** Toon materials for a cloned vehicle part; `paint` maps a material's role to a colour */
function toonify(model: Object3D, paint: Paint, emblem: Texture | null) {
  const r = ramps();
  model.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) {
      return;
    }
    mesh.castShadow = true;
    const src = mesh.material as MeshToonMaterial;
    const role = (src.name.match(/_(paint|stripe|pin|accent|emblem|rim)$/) ??
      [])[1];
    if (role === "emblem") {
      if (!emblem) {
        mesh.visible = false;
        return;
      }
      mesh.material = new MeshToonMaterial({
        map: emblem,
        gradientMap: r.cloth,
        alphaTest: 0.5,
      });
      return;
    }
    mesh.material = new MeshToonMaterial({
      name: src.name,
      color: role && paint[role] ? new Color(paint[role]) : src.color,
      gradientMap: VEHICLE_METALS.test(src.name) ? r.metal : r.cloth,
    });
  });
}

/** Blender's names are unique across its scene ("body.001"), three.js drops the dot */
function find(model: Object3D, n: string): Object3D | null {
  let hit: Object3D | null = null;
  const re = new RegExp(`^${n}\\.?\\d{3}$`);
  model.traverse((o) => {
    if (!hit && (o.name === n || re.test(o.name))) {
      hit = o;
    }
  });
  return hit;
}

// ---- the vehicle ----

interface Mounts {
  seat: Vector3;
  steer: Vector3;
  wing: Vector3;
  bumper: Vector3;
  antenna: Vector3;
  exhaust: Vector3[];
  /** How much bigger the flames are there than an ordinary exhaust's */
  flame: number;
  wheels: {
    x: number;
    z: number;
    front: boolean;
    rear: boolean;
    /** The wheel's width and radius there, as shares of the ordinary wheel's */
    width: number;
    radius: number;
  }[];
}

interface Vehicle {
  root: Group;
  body: Group;
  steer: Object3D;
  /** (the last pair: the smoke, the trails, the drift's flames; the others only turn) */
  wheels: {
    pivot: Group;
    wheel: Group;
    front: boolean;
    rear: boolean;
    r: number;
  }[];
  mounts: Mounts;
  foot: { w: number; l: number; h: number };
  lift: number;
  /** A motorbike: its pilot's thighs opened (rad), its lean into the turns (0…1) */
  straddle: number;
  lean: number;
  /**
   * On runners (the sleigh): half the distance between them, 0 on wheels. Its wheels
   * are bare pivots (nothing drawn, whatever the tyres), its body never raised
   */
  skis: number;
  /** Floating (the cloud): how far it bobs (m), 0: on the ground. As bare as on runners */
  hover: number;
  /** La carrosserie au motif de sa peinture (sa géométrie à elle : à rendre) */
  painted: Mesh | null;
}

function buildVehicle(
  gltf: GLTF,
  wheelGltf: GLTF,
  wheel: string,
  colors: [string, string, string],
  accent: string,
  emblem: Texture | null,
  accessory: string | null,
  coat: Texture | null = null
): Vehicle {
  const model = gltf.scene.clone(true);
  const ex = find(model, "body")?.userData ?? {};
  const skis: number = ex.skis ?? 0;
  const hover: number = ex.hover ?? 0;
  const bare = skis > 0 || hover > 0;
  const r = bare ? BASE_WHEEL_R : (WHEEL_RADIUS[wheel] ?? BASE_WHEEL_R);
  const lift = r - BASE_WHEEL_R;
  const root = new Group();
  const body = new Group();
  body.position.y = lift;
  root.add(body);
  const [paint, stripe, pin] = colors;
  toonify(model, { paint, stripe, pin, accent }, emblem);
  body.add(model);

  const at = (n: string) => find(model, n)?.position.clone() ?? new Vector3();
  // (both front wheels at the same place: one is enough)
  const three = Math.abs(at("w_front_R").x) < 0.01;
  const mounts: Mounts = {
    seat: at("m_seat"),
    steer: at("m_steer"),
    wing: at("m_wing"),
    bumper: at("m_bumper"),
    antenna: at("m_antenna"),
    exhaust: [at("m_exhaust_R"), at("m_exhaust_L")],
    flame: find(model, "m_exhaust_R")?.scale.x ?? 1,
    wheels: [
      "w_front_R",
      ...(three ? [] : ["w_front_L"]),
      "w_rear_R",
      "w_rear_L",
      ...(find(model, "w_mid_R") ? ["w_mid_R", "w_mid_L"] : []),
    ].map((n) => {
      const p = at(n);
      const scale = find(model, n)?.scale;
      return {
        x: p.x,
        z: p.z,
        front: n.includes("front"),
        rear: n.includes("rear"),
        width: scale?.x ?? 1,
        radius: scale?.y ?? 1,
      };
    }),
  };
  const foot = { w: ex.foot_w ?? 1.4, l: ex.foot_l ?? 1.9, h: ex.foot_h ?? 1 };

  // the stock exhausts give way to the accessory's bigger ones
  const stock = find(model, "exhaust_stock");
  if (stock) {
    stock.visible = accessory !== "echappement";
  }
  // (a rear wing of its own: the same)
  const wing = find(model, "wing_stock");
  if (wing) {
    wing.visible = !NO_STOCK_WING.has(accessory);
  }
  // the planks over the wheels (the drakkar) rise with bigger wheels
  const cover = find(model, "wheel_cover");
  if (cover) {
    cover.position.y += lift;
  }
  // the steering wheel: turned about its own z
  const steer = find(model, "steer") ?? new Object3D();
  steer.userData["base"] = steer.rotation.x;
  const painted = coat
    ? paintBody(model, body, [steer], coat, ramps().cloth)
    : null;

  // the wheels; the front ones in a pivot that steers; the outer side out
  const wheels: Vehicle["wheels"] = [];
  for (const wm of mounts.wheels) {
    const pivot = new Group();
    // (a bigger wheel: the tyre's extra radius, `lift`, the same for all of them)
    const wr = BASE_WHEEL_R * wm.radius + lift;
    pivot.position.set(wm.x, wr, wm.z);
    const w = new Group();
    if (!bare) {
      const m = wheelGltf.scene.clone(true);
      toonify(m, { rim: STEEL, accent }, null);
      m.scale.set(wm.x < 0 ? -wm.width : wm.width, wr / r, wr / r);
      w.add(m);
    }
    pivot.add(w);
    root.add(pivot);
    wheels.push({ pivot, wheel: w, front: wm.front, rear: wm.rear, r: wr });
  }
  for (const v of [
    mounts.seat,
    mounts.steer,
    mounts.wing,
    mounts.bumper,
    mounts.antenna,
    ...mounts.exhaust,
  ]) {
    v.y += lift;
  }
  return {
    root,
    body,
    steer,
    wheels,
    mounts,
    foot,
    lift,
    straddle: ex.straddle ?? 0,
    lean: ex.lean ?? 0,
    skis,
    hover,
    painted,
  };
}

/** The accessory on its mounts; the exhausts' tips when it moves them */
function buildAccessory(
  gltf: GLTF,
  id: string,
  mounts: Mounts,
  color: string
): { group: Group; exhaust: Vector3[] | null; flag: Object3D | null } {
  const group = new Group();
  const place = (p: Vector3) => {
    const m = gltf.scene.clone(true);
    toonify(m, { accent: color }, null);
    m.position.copy(p);
    group.add(m);
    return m;
  };
  if (id === "echappement") {
    const exhaust = mounts.exhaust.map((e) =>
      e.clone().add(find(place(e), "tip")?.position ?? new Vector3())
    );
    return { group, exhaust, flag: null };
  }
  const m = place(mounts[ACC_MOUNT[id]] ?? mounts.wing);
  const flag = find(m, "flag");
  if (flag) {
    flag.position.add(m.position);
    group.add(flag);
  }
  return { group, exhaust: null, flag };
}

/**
 * Le kart de loin (son modèle léger et ses roues `far`, son accessoire) : un seul maillage,
 * plus sa carrosserie peinte. Ses roues ne tournent plus : à cette distance, rien ne s'y
 * voit. À poser dans la carrosserie de celui de près, dont il suit les mouvements.
 */
function buildFarVehicle(
  far: Vehicle,
  accessory: Group | null
): { root: Group; merged: Mesh[] } {
  const { root, body, painted } = far;
  if (accessory) {
    body.add(accessory);
  }
  const cloth = ramps().cloth;
  root.traverse((o) => {
    const material = (o as Mesh).material;
    // (les métaux sur la rampe des tissus : tout se fond en un seul)
    if (material instanceof MeshToonMaterial) {
      material.gradientMap = cloth;
    }
  });
  const merged = mergeStatic(root, [root]);
  root.position.y = -far.lift;
  root.visible = false;
  return { root, merged: painted ? [...merged, painted] : merged };
}

/** Les maillages montrés sous `root`, sans ceux des branches `apart` */
function meshesOf(root: Object3D, apart: readonly (Object3D | null)[]) {
  const made: Object3D[] = [];
  const look = (o: Object3D) => {
    if (!o.visible || apart.includes(o)) {
      return;
    }
    if ((o as Mesh).isMesh) {
      made.push(o);
    }
    for (const child of o.children) {
      look(child);
    }
  };
  look(root);
  return made;
}

// ---- the pilot ----

interface PilotRig {
  root: Group;
  spine: Bone;
  head: Bone;
  arms: {
    upper: Bone;
    fore: Bone;
    hand: Bone;
    side: number;
    /** Its hand at rest (the pilot's axes), its hold on the wheel */
    rest: Quaternion;
    hold: Hold;
  }[];
  grip: Grip;
  cape: Bone[];
  ears: Bone[];
  rest: Map<Bone, Quaternion>;
  /** The shoulders at rest: moved forward to reach far (reach) */
  shoulders: [Bone, Vector3][];
  steer: Vector3;
}

/** The bone named n (three.js drops the dots of Blender's names) */
function bone(root: Object3D, n: string): Bone | null {
  return (root.getObjectByName(n) ??
    root.getObjectByName(n.replace(/\./g, ""))) as Bone | null;
}

/** Un pilote chargé, dans les matières dessinées du jeu */
function drawPilot(model: Object3D) {
  const r = ramps();
  model.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) {
      return;
    }
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    const toon = (m: Material) => {
      const src = m as MeshToonMaterial;
      const glass = src.transparent || src.opacity < 1;
      return new MeshToonMaterial({
        name: src.name,
        color: src.color,
        gradientMap: PILOT_METALS.test(src.name) ? r.metal : r.cloth,
        transparent: glass,
        opacity: src.opacity,
        depthWrite: !glass,
      });
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(toon)
      : toon(mesh.material);
  });
}

/**
 * Le pilote de loin (<id>-mini.glb), en une ou deux pièces cachées, posé sur les os de
 * celui de près (`root`) : rien de plus à animer
 */
function buildFarPilot(root: Object3D, gltf: GLTF): SkinnedMesh[] {
  const model = SkeletonUtils.clone(gltf.scene);
  drawPilot(model);
  const bones = new Map<string, Bone>();
  let near: SkinnedMesh | null = null;
  root.traverse((o) => {
    if ((o as Bone).isBone) {
      bones.set(o.name, o as Bone);
    } else if ((o as SkinnedMesh).isSkinnedMesh) {
      near ??= o as SkinnedMesh;
    }
  });
  const parent = (near as SkinnedMesh | null)?.parent;
  mergeSkinned(model);
  const made: SkinnedMesh[] = [];
  model.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) {
      made.push(o as SkinnedMesh);
    }
  });
  const own = made[0]?.skeleton.bones.map(({ name }) => bones.get(name));
  if (!parent || !own?.every((bone) => bone)) {
    return [];
  }
  const skeleton = new Skeleton(own, made[0].skeleton.boneInverses);
  for (const mesh of made) {
    parent.add(mesh);
    mesh.bind(skeleton, mesh.bindMatrix);
    mesh.visible = false;
  }
  return made;
}

/**
 * A pilot sitting at the origin (the seat), hands for the wheel at `steer`; astride: its
 * thighs opened by `straddle` (rad)
 */
function buildPilot(
  gltf: GLTF,
  steer: Vector3,
  grip: Grip,
  straddle = 0
): PilotRig {
  const root = new Group();
  const model = SkeletonUtils.clone(gltf.scene);
  model.scale.setScalar(PILOT_SCALE);
  root.add(model);
  drawPilot(model);
  const all: Bone[] = [];
  model.traverse((o) => {
    if ((o as Bone).isBone) {
      all.push(o as Bone);
    }
  });
  if (straddle) {
    root.updateMatrixWorld(true);
    for (const [name, side] of [
      ["thigh.L", 1],
      ["thigh.R", -1],
    ] as const) {
      const thigh = bone(model, name);
      if (thigh) {
        turnWorld(thigh, pilotEuler(root, 0, side * straddle, 0));
      }
    }
  }
  root.updateMatrixWorld(true);
  const toRoot = root.getWorldQuaternion(new Quaternion()).invert();
  const rig: PilotRig = {
    root,
    spine: bone(model, "spine"),
    head: bone(model, "head"),
    arms: (["L", "R"] as const).map((s) => {
      const hand = bone(model, "hand." + s);
      const side = s === "L" ? 1 : -1;
      return {
        upper: bone(model, "upperarm." + s),
        fore: bone(model, "forearm." + s),
        hand,
        side,
        rest: toRoot
          .clone()
          .multiply(
            hand?.getWorldQuaternion(new Quaternion()) ?? new Quaternion()
          ),
        hold: holdOf(grip, side, PILOT_SCALE),
      };
    }),
    grip,
    cape: [1, 2, 3, 4].map((i) => bone(model, "cape_" + i)).filter(Boolean),
    ears: ["L", "R"].map((s) => bone(model, "ear." + s)).filter(Boolean),
    rest: new Map(all.map((b) => [b, b.quaternion.clone()])),
    steer: steer.clone(),
    shoulders: [],
  };
  rig.shoulders = rig.arms
    .filter(({ upper }) => upper)
    .map(({ upper }) => [upper, upper.position.clone()]);
  root.updateMatrixWorld(true);
  return rig;
}

/** Turns a bone by q, a rotation given in world space, about its own pivot */
function turnWorld(b: Object3D, q: Quaternion) {
  const pw = b.parent.getWorldQuaternion(new Quaternion());
  const local = pw.clone().invert().multiply(q).multiply(pw);
  b.quaternion.premultiply(local);
  b.updateMatrixWorld(true);
}

/** A rotation by an Euler given in the pilot's axes, as a world rotation */
function pilotEuler(root: Object3D, x: number, y: number, z: number) {
  const rq = root.getWorldQuaternion(new Quaternion());
  const e = new Quaternion().setFromEuler(new Euler(x, y, z, "YXZ"));
  return rq.clone().multiply(e).multiply(rq.clone().invert());
}

/** How far a shoulder comes forward to reach (a share of the arm's length) */
const SHOULDER = 0.2;

/** Two-bone IK: the hand of `arm` onto `target` (world), the elbow kept on its side */
function reach(arm: PilotRig["arms"][number], target: Vector3) {
  const { upper, fore, hand } = arm;
  if (!upper || !fore || !hand) {
    return;
  }
  const S = upper.getWorldPosition(new Vector3());
  const E = fore.getWorldPosition(new Vector3());
  const W = hand.getWorldPosition(new Vector3());
  const a = S.distanceTo(E);
  const b = E.distanceTo(W);
  // (too far for the arm: the shoulder comes forward, a little)
  const short = S.distanceTo(target) - (a + b) * 0.985;
  if (short > 0) {
    const step = target
      .clone()
      .sub(S)
      .setLength(Math.min(short, (a + b) * SHOULDER));
    S.add(step);
    upper.parent.worldToLocal(upper.position.copy(S));
    upper.updateMatrixWorld(true);
    E.add(step);
    W.add(step);
  }
  const toT = target.clone().sub(S);
  const d = Math.min(
    Math.max(toT.length(), Math.abs(a - b) + 1e-3),
    a + b - 1e-3
  );
  const n = toT.normalize();
  const pole = E.clone().sub(S);
  pole.sub(n.clone().multiplyScalar(pole.dot(n)));
  if (pole.lengthSq() < 1e-8) {
    pole.set(0, -1, 0);
  }
  pole.normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const E2 = S.clone()
    .add(n.clone().multiplyScalar(a * cosA))
    .add(pole.multiplyScalar(a * sinA));
  turnWorld(
    upper,
    new Quaternion().setFromUnitVectors(
      E.clone().sub(S).normalize(),
      E2.clone().sub(S).normalize()
    )
  );
  const E3 = fore.getWorldPosition(new Vector3());
  const W3 = hand.getWorldPosition(new Vector3());
  const T2 = S.clone().add(n.clone().multiplyScalar(d));
  turnWorld(
    fore,
    new Quaternion().setFromUnitVectors(
      W3.sub(E3).normalize(),
      T2.sub(E3).normalize()
    )
  );
}

const RIM_TURN = new Quaternion();
const HAND_TURN = new Quaternion();
const HAND_PARENT = new Quaternion();

/** The hand turned to hold the wheel (`free` 0…1: raised, it follows its arm again) */
function holdWheel(
  root: Object3D,
  arm: PilotRig["arms"][number],
  turn: Quaternion,
  free: number
) {
  if (!arm.hand || free >= 1) {
    return;
  }
  // (root → the wheel → the hold → the hand at rest, back under its forearm)
  root
    .getWorldQuaternion(HAND_TURN)
    .multiply(turn)
    .multiply(arm.hold.turn)
    .multiply(arm.rest);
  arm.hand.parent.getWorldQuaternion(HAND_PARENT).invert();
  arm.hand.quaternion.slerp(HAND_PARENT.multiply(HAND_TURN), 1 - free);
  arm.hand.updateMatrixWorld(true);
}

/** Un bras levé, depuis l'épaule : sa part de côté, vers le haut, vers l'avant */
const RAISED = [0.56, 0.8, 0.1] as const;
/** Le salut : la main va et vient de côté (la part du bras) */
const WAVE = 0.2;

/**
 * La main levée, `at` (le volant, axes du pilote) déplacé d'autant : le bras presque
 * tendu, assez écarté pour passer à côté d'un casque ou d'un chapeau à larges bords
 */
function raised(
  root: Object3D,
  arm: PilotRig["arms"][number],
  wave: number,
  at: Vector3,
  up: number
) {
  if (!arm.upper || !arm.fore || !arm.hand) {
    return;
  }
  const [S, E, W] = [arm.upper, arm.fore, arm.hand].map((bone) =>
    root.worldToLocal(bone.getWorldPosition(new Vector3()))
  );
  const length = (S.distanceTo(E) + E.distanceTo(W)) * 0.97;
  const [side, high, ahead] = RAISED;
  S.x += arm.side * (side + WAVE * wave) * length;
  S.y += high * length;
  S.z += ahead * length;
  at.lerp(S, up);
}

export interface PilotPose {
  /** Torso and head Eulers [x, y, z] in the pilot's axes */
  torso: [number, number, number];
  head: [number, number, number];
  /** 0…1: arms up (victory) */
  armsUp: number;
  /** 0…1: only the right arm up (a fist, a wave) */
  arm?: number;
  /** Time (s): waves, flapping */
  time: number;
  /** Speed (m/s): the cape lifts with it */
  speed: number;
  /** The steering wheel's turn: the hands follow its rim */
  wheel: number;
}

function posePilot(p: PilotRig, o: PilotPose) {
  for (const [b, q] of p.rest) {
    b.quaternion.copy(q);
  }
  for (const [b, at] of p.shoulders) {
    b.position.copy(at);
  }
  const root = p.root;
  root.updateMatrixWorld(true);
  if (p.spine) {
    turnWorld(p.spine, pilotEuler(root, ...o.torso));
  }
  if (p.head) {
    turnWorld(p.head, pilotEuler(root, ...o.head));
  }
  const turn = wheelTurn(p.grip, o.wheel, RIM_TURN);
  for (const arm of p.arms) {
    const local = arm.hold.wrist.clone().applyQuaternion(turn).add(p.steer);
    const up = Math.max(o.armsUp, arm.side > 0 ? (o.arm ?? 0) : 0);
    if (up > 0) {
      raised(root, arm, Math.sin(o.time * (o.armsUp > 0 ? 24 : 9)), local, up);
    }
    reach(arm, root.localToWorld(local));
    holdWheel(root, arm, turn, up);
  }
  p.ears.forEach((b, i) =>
    turnWorld(
      b,
      pilotEuler(
        root,
        -0.15 - Math.min(0.5, o.speed * 0.03) + Math.sin(o.time * 7 + i) * 0.08,
        0,
        0
      )
    )
  );
  const lift = Math.min(1, o.speed / 14);
  p.cape.forEach((b, i) => {
    const flap =
      Math.sin(o.time * (6 + lift * 8) - i * 0.9) *
      (0.06 + 0.16 * lift) *
      (0.6 + i * 0.3);
    const roll = Math.sin(o.time * 4.3 - i * 1.3) * 0.08 * (0.5 + lift);
    turnWorld(
      b,
      pilotEuler(root, -(i === 0 ? 0.55 : 0.3) * (1 - lift) + flap, 0, roll)
    );
  });
}

// ---- the effects' textures ----

let FX: { glow: Texture; shadow: Texture; trail: Texture } | null = null;

function fxTextures() {
  if (FX) {
    return FX;
  }
  const radial = (inner: string, outer: string) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const x = cv.getContext("2d");
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, inner);
    gr.addColorStop(1, outer);
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    const t = new CanvasTexture(cv);
    t.colorSpace = SRGBColorSpace;
    return t;
  };
  const cv = document.createElement("canvas");
  cv.width = 8;
  cv.height = 128;
  const x = cv.getContext("2d");
  const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 8, 128);
  FX = {
    glow: radial("rgba(255,255,255,1)", "rgba(255,255,255,0)"),
    shadow: radial("rgba(0,0,0,.45)", "rgba(0,0,0,0)"),
    trail: new CanvasTexture(cv),
  };
  return FX;
}

const additive = (color: string, opacity = 1, map: Texture | null = null) =>
  new MeshBasicMaterial({
    color,
    map,
    transparent: true,
    opacity,
    blending: AdditiveBlending,
    depthWrite: false,
  });

// ---- the floats (the amphibious kart: hub/progression/amphibious.ts) ----

const FLOAT_YELLOW = "#ffc12e";
const FLOAT_DARK = "#3a3f4a";
/** A float's sides (low poly) */
const FLOAT_SIDES = 8;

/**
 * Two inflated floats along the vehicle's sides, sized from its footprint: a yellow
 * tube with pointed ends, two dark straps to the body. Each a group whose scale
 * inflates it (setFloats); merged by colour (kart3d-merge.ts), hidden folded
 */
function buildFloats(foot: { w: number; l: number }): Group {
  const cloth = ramps().cloth;
  const yellow = new MeshToonMaterial({
    name: "float",
    color: FLOAT_YELLOW,
    gradientMap: cloth,
  });
  const dark = new MeshToonMaterial({
    name: "float-strap",
    color: FLOAT_DARK,
    gradientMap: cloth,
  });
  const floats = new Group();
  const r = foot.w * 0.15;
  const tube = foot.l * 0.78;
  const tip = foot.l * 0.2;
  for (const side of [-1, 1]) {
    const float = new Group();
    float.position.set(side * (foot.w * 0.5 + r * 0.7), r * 0.75, 0);
    const add = (
      geometry: BoxGeometry | CylinderGeometry,
      material: MeshToonMaterial,
      x: number,
      y: number,
      z: number,
      turn: number
    ) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.rotation.x = turn;
      mesh.castShadow = true;
      float.add(mesh);
    };
    const lying = Math.PI / 2;
    add(new CylinderGeometry(r, r, tube, FLOAT_SIDES), yellow, 0, 0, 0, lying);
    add(
      new CylinderGeometry(r * 0.3, r, tip, FLOAT_SIDES),
      yellow,
      0,
      0,
      (tube + tip) / 2,
      lying
    );
    add(
      new CylinderGeometry(r, r * 0.45, tip * 0.6, FLOAT_SIDES),
      yellow,
      0,
      0,
      -(tube + tip * 0.6) / 2,
      lying
    );
    for (const z of [-0.24, 0.24]) {
      add(
        new CylinderGeometry(r * 1.06, r * 1.06, r * 0.5, FLOAT_SIDES),
        dark,
        0,
        0,
        tube * z,
        lying
      );
      add(
        new BoxGeometry(foot.w * 0.3, r * 0.3, r * 0.4),
        dark,
        -side * foot.w * 0.17,
        r * 0.6,
        tube * z,
        0
      );
    }
    floats.add(float);
  }
  floats.visible = false;
  return floats;
}

/** The floats inflated to `k` (0..1): from flat against the sides to round */
function setFloats(floats: Group, k: number) {
  floats.visible = k > 0.02;
  // (a little over its size on the way: a puff of air)
  const round = k + Math.sin(k * Math.PI) * 0.15;
  for (const float of floats.children) {
    float.scale.set(round, round, 0.55 + 0.45 * k);
  }
}

// ---- the whole kart ----

export interface Kart3dState {
  /** Speed (m/s): the wheels turn, the flames burn, the cape lifts */
  speed: number;
  /** -1…1, right positive */
  steer: number;
  /** 0…1: a boost (longer flames, trails) */
  boost: number;
  /** Drifting: to the left (-1) or right (1), 0: not */
  drift?: number;
  /** The drift's mini-turbo: 0 none, 1 blue, 2 orange (flames, sparks) */
  fire?: number;
  /** 0…1: one arm raised (the scores' fist, a wave) */
  arm?: number;
  /** 0 folded (hidden) … 1 inflated: the amphibious kart's two floats */
  float?: number;
  /** 0 folded (hidden) … 1 open: the glider's sail (kart-sail.ts) */
  sail?: number;
  /** 0 drawn in (hidden) … 1 out: the climber's claws on its wheels (kart-claws.ts) */
  claws?: number;
  /** 0 drawn in (hidden) … 1 out: the ice studs on its wheels (kart-studs.ts) */
  studs?: number;
  /** 0 … 1: its wheels of obsidian, black, their veins aglow (kart-obsidian.ts) */
  obsidian?: number;
  /** 0 put away … 1: the spectral lantern hung out, lit (kart-lantern.ts) */
  lantern?: number;
  /** 0 stowed … 1: its wheels laid flat, turning as rotors (kart-rotors.ts) */
  rotors?: number;
  /** Les roues en l'air : une peinture étoilée sème ses étoiles (kart-paint.ts) */
  airborne?: boolean;
}

/**
 * The puffs and sparks keep this share of the kart's speed as they leave it (the
 * drag slows them after): a trail behind it, not a cloud left far back at speed
 */
const PUFF_CARRY = 0.9;
const SPARK_CARRY = 0.8;
/** The puffs a little bigger than in the garage: seen from the chase camera */
const PUFF_SIZE = 1.6;

/** How far the wheel turns (rad), a motorbike's bar: as far as the arms follow */
const WHEEL_LOCK = 1.3;
const BAR_LOCK = 0.4;

/** Seen from afar: its pilot posed one frame in this many */
const FAR_POSE_EVERY = 4;

/** The cloud's vapour: from this speed (m/s), one wisp every (s), its share of the speed */
const VAPOUR_FROM = 3;
const VAPOUR_EVERY = 0.16;
const VAPOUR_CARRY = 0.72;

/** Smoke puffs and sparks: one every this many seconds per rear wheel */
const PUFF_EVERY = 0.11;
const SPARK_EVERY = 0.03;
/** Les étoiles d'un saut : après (s) en l'air (pas au saut du dérapage), une toutes les */
const STARS_FROM = 0.3;
const STAR_EVERY = 0.03;
/** La part de la vitesse du kart qu'elles gardent */
const STAR_CARRY = 0.86;

/** A pilot in its vehicle, ready to put in a scene: `group`, then `update` each frame */
export class Kart3d {
  readonly group = new Group();
  private time = 0;
  /** Ses hélices, à la dernière image */
  private spread = 0;

  private constructor(
    private readonly look: Kart3dLook,
    private readonly vehicle: Vehicle,
    private readonly pilot: PilotRig | null,
    private readonly flag: Object3D | null,
    private readonly flames: Group[],
    private readonly neon: Mesh,
    private readonly shadow: Mesh,
    private readonly trails: Mesh[],
    private readonly driftFlames: Group[],
    private readonly floats: Group,
    private readonly sail: Group,
    private readonly claws: readonly Group[],
    private readonly studs: readonly Group[],
    private readonly obsidian: readonly Group[],
    private readonly lantern: Lantern,
    /** Its pieces merged (kart3d-merge.ts): their geometries its own */
    private readonly merged: Mesh[] = [],
    /** Les lueurs des roues runiques (aucune : il ne les porte pas) */
    private readonly runes: readonly Mesh[] = [],
    /** Sa peinture, comptée comme portée jusqu'à `dispose` (kart-paint.ts) */
    private paint: string | null = null,
    /** Ce qui se dessine de lui de près, et de loin (rien : toujours de près) */
    private readonly bodies: {
      near: readonly Object3D[];
      distant: readonly Object3D[];
    } = { near: [], distant: [] },
    /** Les hélices du vol */
    private readonly rotors: readonly Rotor[] = [],
    /** Ce qui brille la nuit sur sa carrosserie, et la planche portée */
    private readonly shine: Mesh | null = null,
    private shineSheet: string | null = null
  ) {}

  private frames = 0;
  private puffClock = 0;
  private sparkClock = 0;
  /** En l'air depuis (s), et ses étoiles semées */
  private aloft = 0;
  private starClock = 0;
  private stars = 0;
  private readonly was = new Vector3();
  private readonly pace = new Vector3();
  private readonly at = new Vector3();
  private readonly dir = new Vector3();
  private readonly out = new Vector3();
  private readonly back = new Vector3();

  /**
   * Loads what the look needs (cached) and builds it; null if the vehicle is missing.
   * `detail`: its pilot's and its vehicle's models (the small devices: the economical ones)
   */
  static async create(
    look: Kart3dLook,
    detail: PilotDetail = "full"
  ): Promise<Kart3d | null> {
    const paint = isPaint(look.paint) ? look.paint : null;
    const glowing = look.legend ? null : shiningSheet(paint);
    // (de loin : le plus léger des modèles, s'il existe)
    const light = LIGHT_PARTS.has(look.vehicle);
    const [
      veh,
      wheel,
      farVeh,
      farWheel,
      acc,
      pilot,
      farPilot,
      emblem,
      coat,
      lit,
    ] = await Promise.all([
      loadPart(look.vehicle, detail),
      loadPart("wheel-" + look.wheel, detail),
      light ? loadPart(look.vehicle, "mini") : null,
      light ? loadPart("wheel-" + look.wheel, "mini") : null,
      look.accessory ? loadModel("acc-" + look.accessory) : null,
      loadPilot(look, detail),
      loadFarPilot(look, detail),
      loadEmblem(look.sticker ? "rares/" + look.sticker : look.driver),
      paint ? takePaint(paint) : null,
      glowing ? takePaint(glowing) : null,
    ]);
    const wheelGltf = wheel ?? (await loadPart("wheel-classique", detail));
    if (!veh || !wheelGltf) {
      if (paint) {
        dropPaint(paint);
      }
      if (glowing) {
        dropPaint(glowing);
      }
      return null;
    }
    const pl = pilotLook(look.driver);
    // (sa planche absente : la livrée du pilote)
    const hues = coat ? PAINT_HUES[paint] : pl.livery;
    const vehicleOf = (body: GLTF, tyres: GLTF, sticker: Texture | null) =>
      buildVehicle(
        body,
        tyres,
        wheel ? look.wheel : "classique",
        look.legend ? LEGEND_LIVERY : hues,
        pl.color,
        sticker,
        acc ? look.accessory : null,
        look.legend ? null : coat
      );
    const v = vehicleOf(veh, wheelGltf, emblem);
    let rig: PilotRig | null = null;
    if (pilot) {
      rig = buildPilot(
        pilot,
        v.mounts.steer.clone().sub(v.mounts.seat),
        gripOf(v.steer, v.straddle > 0),
        v.straddle
      );
      rig.root.position.copy(v.mounts.seat);
      v.body.add(rig.root);
    }
    let exhausts = v.mounts.exhaust;
    let flag: Object3D | null = null;
    const accessoryOn = (mounts: Mounts) =>
      acc
        ? buildAccessory(acc, look.accessory, mounts, look.tint ?? pl.color)
        : null;
    const a = accessoryOn(v.mounts);
    if (a) {
      v.body.add(a.group);
      exhausts = a.exhaust ?? exhausts;
      flag = a.flag;
    }
    // (celui de loin ; ce qu'il remplace : le véhicule, ses roues, son accessoire)
    let farVehicle: ReturnType<typeof buildFarVehicle> | null = null;
    if (farVeh) {
      const far = vehicleOf(farVeh, farWheel ?? wheelGltf, null);
      const carried = accessoryOn(far.mounts);
      // (le drapeau de l'antenne : celui de près, qui flotte)
      carried?.flag?.removeFromParent();
      farVehicle = buildFarVehicle(far, carried?.group ?? null);
    }
    const replaced = farVehicle
      ? meshesOf(v.root, [rig?.root ?? null, flag])
      : [];
    const fx = fxTextures();
    const e = look.effects;
    // flames at the exhausts
    // (the pipes of an accessory: ordinary flames)
    const big = a?.exhaust ? 1 : v.mounts.flame;
    const flames = exhausts.map((p) => {
      const f = new Group();
      f.userData["big"] = big;
      f.position.copy(p);
      const outer = new Mesh(
        new ConeGeometry(0.06, 0.32, 7),
        additive(e.flame.color, 0.9)
      );
      const inner = new Mesh(
        new ConeGeometry(0.03, 0.18, 6),
        additive("#ffffff", 0.9)
      );
      for (const m of [outer, inner]) {
        m.rotation.x = -Math.PI / 2;
        m.position.z = -0.15;
        f.add(m);
      }
      inner.position.z = -0.08;
      f.visible = e.flame.on;
      v.body.add(f);
      return f;
    });
    const group = new Group();
    group.add(v.root);
    // neon under, the soft shadow, the trails behind the rear wheels
    const foot = v.foot;
    const neon = new Mesh(
      new PlaneGeometry(foot.w * 1.25, foot.l * 1.1),
      additive(e.neon.color, 0.85, fx.glow)
    );
    neon.rotation.x = -Math.PI / 2;
    neon.position.y = 0.012;
    neon.visible = e.neon.on;
    group.add(neon);
    const shadow = new Mesh(
      new PlaneGeometry(foot.w * 1.1, foot.l * 1.05),
      new MeshBasicMaterial({
        map: fx.shadow,
        transparent: true,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    group.add(shadow);
    const trails = v.wheels
      .filter((w) => w.rear)
      .map((w) => {
        const m = new Mesh(
          new PlaneGeometry(0.13, 2.6),
          additive(e.trail.color, 0.9, fx.trail)
        );
        m.rotation.x = -Math.PI / 2;
        m.position.set(w.pivot.position.x, 0.03, w.pivot.position.z - 1.35);
        m.visible = false;
        group.add(m);
        return m;
      });
    // drift flames: three tongues behind each rear wheel, on the ground
    const driftFlames = v.wheels
      .filter((w) => w.rear)
      .map((w) => {
        const g = driftFlame();
        g.position.set(w.pivot.position.x * 1.04, 0, w.pivot.position.z - 0.12);
        v.root.add(g);
        return g;
      });
    const floats = buildFloats(foot);
    v.root.add(floats);
    const sail = buildSail(foot, ramps().cloth);
    v.body.add(sail);
    // (turning with each wheel, drawn in: hidden; none on runners, none on a cloud)
    const rolling = v.skis || v.hover ? [] : v.wheels;
    const claws = rolling.map(({ wheel: turning, r }) => {
      const crown = buildClaws(r, foot.w * 0.17, ramps().cloth);
      turning.add(crown);
      return crown;
    });
    const studs = rolling.map(({ wheel: turning, r }) => {
      const nails = buildStuds(r, foot.w * 0.17, ramps().cloth);
      turning.add(nails);
      return nails;
    });
    const obsidian = rolling.map(({ wheel: turning, r }) => {
      // (à la largeur de son vrai pneu, qu'elle recouvre)
      const tread = new Box3().setFromObject(turning.children[0]);
      const tyre = buildObsidian(r, tread.max.x - tread.min.x, ramps().cloth);
      tyre.position.x =
        (tread.max.x + tread.min.x) / 2 -
        turning.getWorldPosition(new Vector3()).x;
      turning.add(tyre);
      return tyre;
    });
    // (les roues runiques : à la largeur du pneu, la lueur sur le flanc du dehors)
    const runes = look.runes
      ? rolling.map(({ wheel: turning, pivot, r }) => {
          const tread = new Box3().setFromObject(turning.children[0]);
          const wide = tread.max.x - tread.min.x;
          const middle =
            (tread.max.x + tread.min.x) / 2 -
            turning.getWorldPosition(new Vector3()).x;
          const rune = buildRunes(r, wide, ramps().cloth);
          rune.position.x = middle;
          turning.add(rune);
          const glow = buildRuneGlow(r, wide, pivot.position.x, fx.glow);
          glow.position.x += middle;
          pivot.add(glow);
          return glow;
        })
      : [];
    // (le vol : une hélice par roue, ou aux quatre coins)
    const rotors = buildRotors(
      v.wheels,
      v.skis > 0 || v.hover > 0,
      foot,
      ramps().cloth
    );
    v.root.add(...rotors.map(({ mount }) => mount));
    const lantern = buildLantern(foot, ramps().cloth);
    v.body.add(lantern.group);
    // (its pieces moving together, alike but for their colour: one mesh each, ~60
    // drawn down to ~8; kart3d-merge.ts)
    const pieces = mergeStatic(v.root, [
      v.body,
      v.steer,
      ...v.wheels.map((w) => w.wheel),
      ...floats.children,
      ...sail.children,
      ...claws,
      ...studs,
      ...obsidian,
      ...rotors.flatMap(({ mount, blades }) => [mount, blades]),
      lantern.group,
      lantern.lamp,
      ...(flag ? [flag] : []),
    ]);
    const merged: Mesh[] = [
      ...(v.painted ? [v.painted] : []),
      ...pieces,
      ...(rig ? mergeSkinned(rig.root) : []),
      ...(farVehicle?.merged ?? []),
    ];
    const shine = v.painted && lit ? shineOver(v.painted, lit) : null;
    if (shine) {
      v.body.add(shine);
    }
    // (its pilot from afar: hidden, on the same bones; Kart3d.update shows one or the other)
    const near: Object3D[] = [];
    rig?.root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) {
        near.push(o);
      }
    });
    const pilots = rig && farPilot ? buildFarPilot(rig.root, farPilot) : [];
    // (les pièces restées seules gardent la géométrie du fichier, partagée)
    merged.push(...pilots.filter(({ name }) => name === "merged"));
    if (pilots.length === 0) {
      near.length = 0;
    }
    const distant: Object3D[] = [...pilots];
    if (farVehicle) {
      const moving = new Set<Object3D | null>([
        v.body,
        v.steer,
        ...v.wheels.map((w) => w.wheel),
      ]);
      near.push(
        ...replaced.filter((o) => o.parent),
        ...pieces.filter((o) => moving.has(o.parent))
      );
      distant.push(farVehicle.root);
      v.body.add(farVehicle.root);
    }
    // (merged spread out, folded from the start)
    setSail(sail, 0, 0);
    for (const crown of claws) {
      setClaws(crown, 0);
    }
    for (const nails of studs) {
      setStuds(nails, 0);
    }
    for (const tyre of obsidian) {
      setObsidian(tyre, 0);
    }
    setLantern(lantern, 0, 0);
    setRotors(rotors, 0, 0);
    const kart = new Kart3d(
      look,
      v,
      rig,
      flag,
      flames,
      neon,
      shadow,
      trails,
      driftFlames,
      floats,
      sail,
      claws,
      studs,
      obsidian,
      lantern,
      merged,
      runes,
      paint,
      { near, distant },
      rotors,
      shine,
      glowing
    );
    kart.group.add(group);
    group.scale.setScalar(GABARIT_SCALE[pl.gabarit]);
    kart.update(0, { speed: 0, steer: 0, boost: 0 });
    return kart;
  }

  /** Its footprint (scaled): width and length */
  get footprint() {
    const s = GABARIT_SCALE[pilotLook(this.look.driver).gabarit];
    return { w: this.vehicle.foot.w * s, l: this.vehicle.foot.l * s };
  }

  /** Where its pilot's neck is (m, its own axes: +z ahead); null: nobody aboard */
  headAt(out: Vector3): Vector3 | null {
    if (!this.pilot) {
      return null;
    }
    this.pilot.head.getWorldPosition(out);
    return this.group.worldToLocal(out);
  }

  /**
   * One frame: wheels, steering, pilot, flag, effects. `far`: seen from afar (a few
   * px on screen): its effects not drawn (flames, neon, shadow, trails, drift's
   * flames, smoke and sparks), its pilot posed one frame in FAR_POSE_EVERY
   */
  update(dt: number, s: Kart3dState, fx?: DriftFx, far = false) {
    this.time += dt;
    this.frames++;
    const t = this.time;
    const v = this.vehicle;
    const drift = s.drift ?? 0;
    for (const w of v.wheels) {
      w.wheel.rotation.x += (s.speed * dt) / w.r;
      if (w.front) {
        // drifting: the front wheels counter-steer
        w.pivot.rotation.y = drift ? drift * 0.3 : -s.steer * 0.42;
      }
    }
    const spread = s.rotors ?? 0;
    if (spread > 0 || this.spread > 0) {
      setRotors(this.rotors, spread, t);
      this.spread = spread;
    }
    if (v.lean) {
      // a motorbike: all of it leans into the turn, its wheels too
      const into = (drift ? drift * 0.42 : s.steer * 0.3) * v.lean;
      v.root.rotation.z += (into - v.root.rotation.z) * Math.min(1, dt * 9);
    } else {
      // drifting: the body rolls out of the turn
      v.body.rotation.z = drift ? -drift * 0.1 : 0;
    }
    const fire = drift ? (s.fire ?? 0) : 0;
    this.driftFlames.forEach((g, i) => {
      setDriftFlame(g, far ? 0 : fire, t, i);
    });
    if (fx && !far) {
      this.emitDrift(fx, dt, drift, fire, s.speed);
      this.emitStars(fx, dt, s.airborne ?? false);
    }
    if (this.shine) {
      const night = fx?.night ?? 0;
      this.shine.visible = night > 0.02 && !far;
      (this.shine.material as MeshBasicMaterial).opacity =
        night * (0.8 + Math.sin(t * 1.8) * 0.2);
    }
    setFloats(this.floats, s.float ?? 0);
    setSail(this.sail, s.sail ?? 0, t);
    for (const crown of this.claws) {
      setClaws(crown, s.claws ?? 0);
    }
    for (const nails of this.studs) {
      setStuds(nails, s.studs ?? 0);
    }
    for (const tyre of this.obsidian) {
      setObsidian(tyre, s.obsidian ?? 0);
    }
    setLantern(
      this.lantern,
      this.look.noLantern ? 0 : (s.lantern ?? 0),
      t,
      s.steer
    );
    for (let k = 0; k < this.runes.length; k++) {
      setRuneGlow(this.runes[k], t, k, far);
    }
    const lock = v.straddle ? BAR_LOCK : WHEEL_LOCK;
    v.steer.rotation.set(v.steer.userData["base"] ?? 0, 0, -s.steer * lock);
    v.body.rotation.x = -s.boost * 0.05;
    v.body.position.y = v.lift + (s.speed > 0 ? Math.sin(t * 17) * 0.007 : 0);
    if (v.skis) {
      // (it tips up on a runner, on their tails: never one of them into the ground)
      v.body.position.y +=
        Math.abs(v.body.rotation.z) * v.skis + s.boost * 0.05 * v.foot.l * 0.45;
    }
    if (v.hover) {
      v.body.position.y += Math.sin(t * 2.1) * v.hover;
    }
    const { near, distant } = this.bodies;
    if (distant.length > 0 && distant[0].visible !== far) {
      for (const o of near) {
        o.visible = !far;
      }
      for (const o of distant) {
        o.visible = far;
      }
    }
    if (this.pilot && (!far || this.frames % FAR_POSE_EVERY === 0)) {
      posePilot(this.pilot, {
        torso: [-s.boost * 0.12, 0, s.steer * 0.18],
        // idle: a look around now and then
        head: [0, -s.steer * 0.3 + (s.speed ? 0 : Math.sin(t * 0.7) * 0.25), 0],
        armsUp: 0,
        arm: s.arm ?? 0,
        time: t,
        speed: s.speed,
        wheel: s.steer * lock,
      });
    }
    if (this.flag) {
      this.flag.rotation.y = Math.sin(t * 9) * 0.45 + s.speed * 0.03;
    }
    const e = this.look.effects;
    this.flames.forEach((f, i) => {
      // standing still: a small pilot flame, so it shows in the garage
      const k =
        (0.7 + Math.sin(t * 40 + i * 2) * 0.15 + Math.random() * 0.15) *
        (1 + s.boost * 1.2) *
        (s.speed > 0 || s.boost > 0 ? 1 : 0.7);
      f.visible = e.flame.on && !far;
      // (a rocket's: fat, and fatter in a boost)
      const big: number = f.userData["big"];
      const wide = big > 1 ? big * (1 + s.boost * 0.3) : 1;
      f.scale.set(wide, wide, k * big);
    });
    this.neon.visible = e.neon.on && !far;
    this.shadow.visible = !far;
    (this.neon.material as MeshBasicMaterial).opacity =
      0.7 + Math.sin(t * 3) * 0.15;
    for (const m of this.trails) {
      m.visible = e.trail.on && s.boost > 0.05 && !far;
      (m.material as MeshBasicMaterial).opacity = 0.9 * s.boost;
    }
  }

  /** Smoke from the rear wheels while drifting, sparks once its mini-turbo is hot */
  private emitDrift(
    fx: DriftFx,
    dt: number,
    drift: number,
    fire: number,
    speed: number
  ) {
    this.puffClock += dt;
    this.sparkClock += dt;
    if (!drift) {
      if (this.vehicle.hover) {
        this.emitVapour(fx, speed);
      }
      return;
    }
    const puff = this.puffClock > PUFF_EVERY;
    const spark = fire > 0 && this.sparkClock > SPARK_EVERY;
    if (!puff && !spark) {
      return;
    }
    if (puff) {
      this.puffClock = 0;
    }
    if (spark) {
      this.sparkClock = 0;
    }
    const root = this.vehicle.root;
    root.updateWorldMatrix(true, false);
    // (world units per metre: the kart's size in the scene)
    const sc = root.getWorldScale(this.dir).x;
    const up = fx.up;
    this.back.set(0, 0, -1).transformDirection(root.matrixWorld);
    const away = Math.min(2, 0.4 + speed * 0.12);
    // (the kart's own velocity, world units/s: ahead, opposite to back)
    const ahead = speed * sc;
    for (const w of this.vehicle.wheels) {
      if (!w.rear) {
        continue;
      }
      w.pivot.getWorldPosition(this.at);
      this.out
        .set(Math.sign(w.pivot.position.x) || 1, 0, 0)
        .transformDirection(root.matrixWorld);
      if (puff) {
        const pos = this.at.clone().addScaledVector(up, -w.r * sc * 0.6);
        const vel = new Vector3()
          .addScaledVector(this.out, (0.3 + Math.random() * 0.5) * sc)
          .addScaledVector(up, (0.35 + Math.random() * 0.4) * sc)
          .addScaledVector(this.back, (away + Math.random()) * sc)
          .addScaledVector(this.back, -ahead * PUFF_CARRY);
        fx.puff(
          pos,
          vel,
          0.8 + Math.random() * 0.4,
          (0.34 + Math.random() * 0.26) * sc * PUFF_SIZE
        );
      }
      if (spark) {
        const pos = this.at.clone().addScaledVector(up, -w.r * sc * 0.75);
        const vel = new Vector3()
          .addScaledVector(this.out, (Math.random() - 0.5) * 2.4 * sc)
          .addScaledVector(up, (1.2 + Math.random() * 1.6) * sc)
          .addScaledVector(this.back, (1 + Math.random() * 2) * sc)
          .addScaledVector(this.back, -ahead * SPARK_CARRY);
        fx.spark(
          pos,
          vel,
          0.35 + Math.random() * 0.2,
          (0.11 + Math.random() * 0.07) * sc,
          fire
        );
      }
    }
  }

  /** Une peinture étoilée, dans un vrai saut : des étoiles laissées derrière elle */
  private emitStars(fx: DriftFx, dt: number, airborne: boolean) {
    this.aloft = airborne ? this.aloft + dt : 0;
    if (!airborne || dt <= 0 || !isStarry(this.paint)) {
      return;
    }
    // (sa vraie vitesse, montée comprise : elles en gardent une part)
    this.group.getWorldPosition(this.at);
    this.pace.subVectors(this.at, this.was).divideScalar(dt);
    this.was.copy(this.at);
    if (this.aloft < STARS_FROM) {
      return;
    }
    this.starClock += dt;
    if (this.starClock < STAR_EVERY) {
      return;
    }
    this.starClock = 0;
    const { root, foot } = this.vehicle;
    root.updateWorldMatrix(true, false);
    const sc = root.getWorldScale(this.dir).x;
    this.at
      .set(
        (Math.random() - 0.5) * foot.w * 1.1,
        0.1 + Math.random() * 0.5,
        -foot.l * 0.5
      )
      .applyMatrix4(root.matrixWorld);
    // (elles traînent derrière lui, puis s'éteignent)
    this.out
      .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
      .multiplyScalar(1.4 * sc)
      .addScaledVector(this.pace, STAR_CARRY);
    this.stars++;
    fx.star(
      this.at,
      this.out,
      0.8 + Math.random() * 0.5,
      (0.2 + Math.random() * 0.16) * sc,
      this.stars
    );
  }

  /** A cloud on its way: a small wisp behind it now and then */
  private emitVapour(fx: DriftFx, speed: number) {
    if (speed < VAPOUR_FROM || this.puffClock < VAPOUR_EVERY) {
      return;
    }
    this.puffClock = 0;
    const { root, foot } = this.vehicle;
    root.updateWorldMatrix(true, false);
    const sc = root.getWorldScale(this.dir).x;
    this.at
      .set((Math.random() - 0.5) * foot.w * 0.4, 0.3, -foot.l * 0.55)
      .applyMatrix4(root.matrixWorld);
    this.back.set(0, 0, 1).transformDirection(root.matrixWorld);
    this.out
      .copy(this.back)
      .multiplyScalar(speed * sc * VAPOUR_CARRY)
      .addScaledVector(fx.up, 0.25 * sc);
    fx.puff(this.at, this.out, 0.45, (0.26 + Math.random() * 0.12) * sc);
  }

  /**
   * Frees its materials and the effects' geometries (the models' geometries are
   * shared with the cached .glb: kept)
   */
  dispose() {
    for (const m of [
      ...this.flames.flatMap((f) => f.children),
      this.neon,
      ...this.runes,
      ...this.trails,
      ...this.driftFlames.flatMap((g) => g.children[0].children),
      ...this.merged,
    ]) {
      (m as Mesh).geometry?.dispose();
    }
    this.group.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) {
        return;
      }
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const m of mats) {
        m?.dispose();
      }
    });
    if (this.paint) {
      dropPaint(this.paint);
      this.paint = null;
    }
    if (this.shineSheet) {
      dropPaint(this.shineSheet);
      this.shineSheet = null;
    }
  }
}
