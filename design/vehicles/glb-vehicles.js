/**
 * Retro NG Kart — the vehicles modelled in Blender (design/vehicles/blender/vehicles.blend),
 * exported as .glb, shown in toon shading like the pilots.
 *
 * glbVehicle() returns the same handles as buildVehicle in models.js (root, body,
 * steer, wheels, mounts, foot, lift), so the pilot, the accessories and the effects
 * work the same. One model per vehicle for every pilot: its materials named *_paint,
 * *_stripe, *_pin, *_accent take the pilot's livery and colour, *_emblem the pilot's
 * PixelLab emblem; the wheels' *_rim the chosen rim colour.
 *
 * In the .glb: the body and its stickers, the steering wheel ("steer", tilted to
 * face the pilot: the game turns it about its own z), and empties for the mount
 * points (m_seat, m_steer, m_wing, m_exhaust_R/L, m_bumper, m_antenna) and the
 * wheels (w_front_R/L, w_rear_R/L); the footprint in the body's extras.
 */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { WHEELS } from "./models.js";

/** The vehicles that have a Blender model */
export const GLB_VEHICLES = ["kart", "drakkar", "carotte"];
const WHEEL_TYPES = ["slick", "classique", "tout-terrain"];
/** The accessories modelled in Blender, each built round its mount point */
const ACC_TYPES = ["aileron", "echappement", "pare-choc", "antenne"];
const ACC_MOUNT = { aileron: "wing", "pare-choc": "bumper", antenne: "antenna" };
const BASE_WHEEL_R = 0.22;

/** Loads the .glb vehicles and wheels; a missing one is skipped (the code-built stays) */
export async function loadGlbVehicles() {
  const loader = new GLTFLoader();
  const load = async (name) => {
    try {
      return await loader.loadAsync(`models/${name}.glb`);
    } catch {
      return null;
    }
  };
  const vehicles = {}, wheels = {}, accessories = {};
  await Promise.all([
    ...GLB_VEHICLES.map(async (id) => (vehicles[id] = await load(id))),
    ...WHEEL_TYPES.map(async (id) => (wheels[id] = await load("wheel-" + id))),
    ...ACC_TYPES.map(async (id) => (accessories[id] = await load("acc-" + id))),
  ]);
  for (const bag of [vehicles, accessories]) for (const k of Object.keys(bag)) if (!bag[k]) delete bag[k];
  return { vehicles, wheels, accessories };
}

let RAMPS = null;
function ramps(T) {
  const make = (levels) => {
    const t = new T.DataTexture(new Uint8Array(levels.flatMap((v) => [v, v, v, 255])), levels.length, 1);
    t.minFilter = t.magFilter = T.NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  return { cloth: make([120, 255]), metal: make([110, 230, 255, 255]) };
}
const METALS = /steel|chrome|engine|rim|hub/;
const EMBLEMS = new Map();

/** The pilot's emblem as a crisp texture (cached) */
function emblemTexture(T, img) {
  if (!img) return null;
  if (!EMBLEMS.has(img)) {
    const t = new T.Texture(img);
    t.magFilter = T.NearestFilter;
    t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    EMBLEMS.set(img, t);
  }
  return EMBLEMS.get(img);
}

/** Toon materials for a cloned model; `paint` maps a material's role to a colour */
function toonify(T, model, paint, emblem) {
  RAMPS ??= ramps(T);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const role = (o.material.name.match(/_(paint|stripe|pin|accent|emblem|rim)$/) ?? [])[1];
    if (role === "emblem") {
      if (!emblem) return void (o.visible = false);
      o.material = new T.MeshToonMaterial({ map: emblem, gradientMap: RAMPS.cloth, alphaTest: 0.5, transparent: false });
      return;
    }
    o.material = new T.MeshToonMaterial({
      name: o.material.name,
      color: role && paint[role] ? new T.Color(paint[role]) : o.material.color,
      gradientMap: METALS.test(o.material.name) ? RAMPS.metal : RAMPS.cloth,
    });
  });
}

/** Blender's names are unique across its scene ("body.001"), three.js drops the dot */
function find(model, n) {
  let hit = null;
  model.traverse((o) => {
    if (!hit && (o.name === n || new RegExp(`^${n}\\.?\\d{3}$`).test(o.name))) hit = o;
  });
  return hit;
}

/**
 * An accessory from its .glb, on the vehicle's mounts: same return as buildAccessory
 * in models.js ({ group, exhaust }: the exhausts' tips when it moves them). Its
 * *_accent parts take the pilot's colour; the antenna's flag becomes a child of the
 * group (userData.flag: the game makes it wave).
 */
export function glbAccessory(T, GLB, id, mounts, color) {
  const src = GLB.accessories[id];
  const group = new T.Group();
  const place = (p) => {
    const m = src.scene.clone(true);
    toonify(T, m, { accent: color }, null);
    m.position.copy(p);
    group.add(m);
    return m;
  };
  if (id === "echappement") {
    // one pipe on each exhaust mount; the flames at its tip
    const exhaust = mounts.exhaust.map((e) => e.clone().add(find(place(e), "tip").position));
    return { group, exhaust };
  }
  const m = place(mounts[ACC_MOUNT[id]]);
  const flag = find(m, "flag");
  if (flag) {
    flag.position.add(m.position);
    group.add(flag);
    flag.userData.flag = true;
  }
  return { group, exhaust: null };
}

/**
 * A vehicle from its .glb (unscaled, gabarit "moyen"): opts as buildVehicle's, plus
 * `colors` (the livery: base, wide stripe, thin stripe) and `emblem` (an image)
 */
export function glbVehicle(T, GLB, kind, opts) {
  const { color = "#d04050", colors = null, emblem = null, wheel = "classique", rim = "#9aa3ae" } = opts;
  const spec = WHEELS.find((w) => w.id === wheel) ?? WHEELS[1];
  const lift = spec.r - BASE_WHEEL_R;
  const root = new T.Group();
  const body = new T.Group();
  body.position.y = lift;
  root.add(body);
  const model = GLB.vehicles[kind].scene.clone(true);
  const [base, wide, thin] = colors ?? [color, "#fff6e6", "#1f2a44"];
  toonify(T, model, { paint: base, stripe: wide, pin: thin, accent: color }, emblemTexture(T, emblem));
  body.add(model);

  const named = (n) => find(model, n);
  const at = (n) => named(n)?.position.clone();
  const mounts = {
    seat: at("m_seat"), steer: at("m_steer"), wing: at("m_wing"), bumper: at("m_bumper"), antenna: at("m_antenna"),
    exhaust: [at("m_exhaust_R"), at("m_exhaust_L")],
    wheels: ["w_front_R", "w_front_L", "w_rear_R", "w_rear_L"].map((n) => {
      const p = at(n);
      return { x: p.x, z: p.z, front: n.includes("front") };
    }),
  };
  const ex = named("body")?.userData ?? {};
  const foot = { w: ex.foot_w ?? 1.4, l: ex.foot_l ?? 1.9, h: ex.foot_h ?? 1.0 };

  // the stock exhausts give way to the accessory's bigger ones
  const stock = named("exhaust_stock");
  if (stock) stock.visible = opts.accessory !== "echappement";

  // the steering wheel: the game sets rotation (base, 0, turn) each frame
  const steer = named("steer");
  // the planks over the wheels (the drakkar) rise with bigger wheels
  const cover = named("wheel_cover");
  if (cover) cover.position.y += lift;
  steer.userData.base = steer.rotation.x;
  steer.rotation.set(steer.userData.base, 0, 0);

  // the wheels; the front ones in a pivot that steers; the outer side out
  const wheels = [];
  const wglb = GLB.wheels[wheel] ?? GLB.wheels.classique;
  for (const wm of mounts.wheels) {
    const pivot = new T.Group();
    pivot.position.set(wm.x, spec.r, wm.z);
    const w = new T.Group();
    const m = wglb.scene.clone(true);
    toonify(T, m, { rim }, null);
    if (wm.x < 0) m.scale.x = -1;
    w.add(m);
    w.userData.r = spec.r;
    pivot.add(w);
    root.add(pivot);
    wheels.push({ pivot, wheel: w, front: wm.front });
  }
  for (const k of ["seat", "steer", "wing", "bumper", "antenna"]) mounts[k].y += lift;
  for (const e of mounts.exhaust) e.y += lift;
  return { root, body, steer, wheels, mounts, foot, lift };
}
