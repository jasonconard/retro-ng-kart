import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SRGBColorSpace,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { LowPolyBuilder } from "../../world/lowpoly";
import { type FolkSpecies, folkDriver, folkDriverHead } from "./folk-models";

/**
 * LES KARTS DES HABITANTS (2026-12-29) : les vrais véhicules du garage (leurs modèles
 * économiques, design/vehicles/blender), aux couleurs du champion, un habitant de son
 * peuple au volant. Tout est fondu dans la géométrie des décors de l'île : un seul
 * matériau, rien à compiler. Le devant vers +y, posé à z = 0, en px.
 */
/** Un mètre des modèles du garage (px) : la taille du kart du joueur */
const METRE = 7.4;
/** Un habitant assis : une unité de folk-models.ts (m) */
const SEATED = 0.135;
/** Son cou au-dessus du siège (unités de folk-models.ts) */
const NECK = 2.9;
const BASE_WHEEL = 0.22;
/** Les roues d'une autre taille (kart3d.ts) : tout le kart s'élève d'autant */
export const WHEEL_RADIUS: Readonly<Partial<Record<string, number>>> = {
  slick: 0.2,
  "tout-terrain": 0.27,
  rayons: 0.25,
};
const STEEL = "#9aa3ae";

export interface Mount {
  vehicle: string;
  wheel: string;
}

/** La monture de chaque champion, par l'id de son duel */
const MOUNTS: Readonly<Record<string, Mount>> = {
  "duel-ville": { vehicle: "monoplace", wheel: "slick" },
  "duel-campagne": { vehicle: "tracteur", wheel: "tout-terrain" },
  "duel-sakura": { vehicle: "tsubame", wheel: "rayons" },
  "duel-bambou": { vehicle: "nuage", wheel: "slick" },
  "duel-nord": { vehicle: "carotte", wheel: "tout-terrain" },
  "duel-toundra": { vehicle: "kaminari", wheel: "tout-terrain" },
  "duel-montagne": { vehicle: "kart", wheel: "tout-terrain" },
  "duel-volcan": { vehicle: "fusee", wheel: "slick" },
  "duel-basalte": { vehicle: "tsubame", wheel: "flancs-blancs" },
  "duel-gres": { vehicle: "carpe", wheel: "rayons" },
  "duel-desert": { vehicle: "rover", wheel: "tout-terrain" },
  "duel-sud": { vehicle: "kart", wheel: "slick" },
  "duel-cote": { vehicle: "drakkar", wheel: "classique" },
  // (le pilleur du désert)
  "chase-desert": { vehicle: "rover", wheel: "tout-terrain" },
};
const ORDINARY: Mount = { vehicle: "kart", wheel: "classique" };

export const mountOf = (id: string): Mount => MOUNTS[id] ?? ORDINARY;

export interface KartCoat {
  /** La carrosserie, sa bande, son filet et son casque */
  body: string;
  dark: string;
  hat: string;
}

export interface KartParts {
  /** D'un seul tenant, à l'arrêt */
  whole: BufferGeometry;
  /** En pièces : la caisse et son pilote ; sa tête ; ses roues */
  body: BufferGeometry;
  head: BufferGeometry;
  neck: Vector3;
  wheels: {
    geometry: BufferGeometry;
    at: Vector3;
    r: number;
    front: boolean;
  }[];
  /** Il flotte (le nuage) */
  hover: boolean;
}

interface Piece {
  positions: number[];
  colors: number[];
}

const point = new Vector3();
const tint = new Color();

/** Le nom de ce morceau, celui de Blender (three.js ôte le point : « w_front_R001 ») */
function find(model: Object3D, name: string): Object3D | null {
  const re = new RegExp(`^${name}\\.?(\\d{3})?$`);
  let hit: Object3D | null = null;
  model.traverse((object) => {
    if (!hit && re.test(object.name)) {
      hit = object;
    }
  });
  return hit;
}

/** Les triangles d'un modèle (y en haut, devant z), à leur place, à leurs couleurs */
function bake(
  model: Object3D,
  paint: Readonly<Partial<Record<string, string>>>,
  place: (p: Vector3) => void,
  into: Piece
) {
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const { name, color } = mesh.material as MeshStandardMaterial;
    const role = /_(paint|stripe|pin|accent|emblem|rim)$/.exec(name)?.[1];
    if (role === "emblem") {
      return;
    }
    // (les couleurs de l'île : telles qu'à l'écran)
    const own = role ? paint[role] : undefined;
    const shown = (own ? tint.set(own) : color).getRGB(
      { r: 0, g: 0, b: 0 },
      SRGBColorSpace
    );
    const { position } = mesh.geometry.attributes;
    const { index } = mesh.geometry;
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i++) {
      point
        .fromBufferAttribute(
          position as BufferAttribute,
          index ? index.getX(i) : i
        )
        .applyMatrix4(mesh.matrixWorld);
      place(point);
      into.positions.push(-point.x * METRE, point.z * METRE, point.y * METRE);
      into.colors.push(shown.r, shown.g, shown.b);
    }
  });
}

function drawn(draw: (b: LowPolyBuilder) => void): Piece {
  const b = new LowPolyBuilder(() => 0, 23);
  b.albedo = true;
  draw(b);
  const mesh = b.mesh();
  if (!mesh) {
    return { positions: [], colors: [] };
  }
  (mesh.material as Material).dispose();
  const { position, color } = mesh.geometry.attributes;
  return {
    positions: [...position.array],
    colors: [...color.array],
  };
}

const moved = (piece: Piece, [x, y, z]: Vector3Like, scale = 1): Piece => ({
  colors: piece.colors,
  positions: piece.positions.map(
    (value, i) => value * scale + [x, y, z][i % 3]
  ),
});
type Vector3Like = readonly [number, number, number];

function geometryOf(...pieces: Piece[]): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, key] of [
    ["position", "positions"],
    ["color", "colors"],
  ] as const) {
    const all = new Float32Array(
      pieces.reduce((sum, piece) => sum + piece[key].length, 0)
    );
    let at = 0;
    for (const piece of pieces) {
      all.set(piece[key], at);
      at += piece[key].length;
    }
    geometry.setAttribute(name, new BufferAttribute(all, 3));
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** Le kart fait de ces deux modèles, son pilote au volant */
export function buildKart(
  vehicle: GLTF,
  wheel: GLTF,
  coat: KartCoat,
  species: FolkSpecies,
  /** Le rayon de ses roues (m) */
  radius = BASE_WHEEL
): KartParts {
  const model = vehicle.scene;
  model.updateMatrixWorld(true);
  const paint = {
    paint: coat.body,
    stripe: coat.hat,
    pin: coat.dark,
    accent: coat.hat,
    rim: STEEL,
  };
  const spot = (name: string) => {
    const hit = find(model, name);
    return hit ? hit.getWorldPosition(new Vector3()) : null;
  };
  const extras = find(model, "body")?.userData ?? {};
  const hover = Number(extras["hover"] ?? 0) > 0;
  const bare = hover || Number(extras["skis"] ?? 0) > 0;

  // (de plus grandes roues lèvent le kart)
  const lift = bare ? 0 : radius - BASE_WHEEL;
  const shell: Piece = { positions: [], colors: [] };
  bake(model, paint, (p) => (p.y += lift), shell);

  // Le pilote, assis : ses mains sur le volant
  const seat = spot("m_seat") ?? new Vector3(0, 0.24, -0.14);
  const steer = spot("m_steer") ?? new Vector3(0, 0.5, 0.22);
  seat.y += lift;
  steer.y += lift;
  const look = {
    tunic: coat.body,
    tunicDark: coat.dark,
    hat: coat.hat,
    hatDark: coat.dark,
  };
  const reach: [number, number] = [
    (steer.z - seat.z) / SEATED,
    (steer.y - seat.y) / SEATED,
  ];
  const k = SEATED * METRE;
  const at: Vector3Like = [-seat.x * METRE, seat.z * METRE, seat.y * METRE];
  const torso = moved(
    drawn((b) => folkDriver(b, species, look, reach)),
    at,
    k
  );
  const head = moved(
    drawn((b) => folkDriverHead(b, species, look)),
    [0, 0, 0],
    k
  );
  const neck = new Vector3(at[0], at[1], at[2] + NECK * k);

  // Les roues : le dehors du bon côté ; devant au milieu, une seule
  const wheels: { piece: Piece; at: Vector3; r: number; front: boolean }[] = [];
  const front = spot("w_front_R");
  const single = !!front && Math.abs(front.x) < 0.01;
  for (const name of bare
    ? []
    : [
        "w_front_R",
        ...(single ? [] : ["w_front_L"]),
        "w_mid_R",
        "w_mid_L",
        "w_rear_R",
        "w_rear_L",
      ]) {
    const mount = find(model, name);
    const where = spot(name);
    if (!mount || !where) {
      continue;
    }
    const piece: Piece = { positions: [], colors: [] };
    const width = where.x < 0 ? -mount.scale.x : mount.scale.x;
    const tall = BASE_WHEEL * mount.scale.y + lift;
    const high = tall / radius;
    bake(
      wheel.scene,
      paint,
      (p) => p.set(p.x * width, p.y * high, p.z * high),
      piece
    );
    const r = tall * METRE;
    wheels.push({
      piece,
      at: new Vector3(-where.x * METRE, where.z * METRE, r),
      r,
      front: name.includes("front"),
    });
  }
  return {
    whole: geometryOf(
      shell,
      torso,
      moved(head, neck.toArray()),
      ...wheels.map((one) => moved(one.piece, one.at.toArray()))
    ),
    body: geometryOf(shell, torso),
    head: geometryOf(head),
    neck,
    wheels: wheels.map(({ piece, ...one }) => ({
      ...one,
      geometry: geometryOf(piece),
    })),
    hover,
  };
}

const loader = new GLTFLoader();
const files = new Map<string, Promise<GLTF>>();
function load(name: string): Promise<GLTF> {
  let file = files.get(name);
  if (!file) {
    file = loader.loadAsync(`assets/models/${name}-eco.glb`);
    files.set(name, file);
  }
  return file;
}

/** Son kart ; null : ses modèles manquent, il garde le kart simple */
export async function loadKart(
  { vehicle, wheel }: Mount,
  coat: KartCoat,
  species: FolkSpecies
): Promise<KartParts | null> {
  try {
    const [body, tyre] = await Promise.all([
      load(vehicle),
      load(`wheel-${wheel}`),
    ]);
    return buildKart(body, tyre, coat, species, WHEEL_RADIUS[wheel]);
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** Ce que la caisse penche dans un virage, au plus (rad), pour ce cap changé (rad/s) */
const LEAN = 0.13;
const LEAN_PER_TURN = 0.075;
/** ...et les roues, et la tête, qui regarde plus loin */
const STEER = 0.42;
const LOOK = 0.55;

/** Un kart qui roule : ses roues tournent et braquent, sa caisse penche, il regarde */
export class RollingKart {
  readonly root = new Group();
  private readonly body: Mesh;
  private readonly head: Mesh;
  private readonly wheels: Mesh[] = [];
  private parts: KartParts | null = null;
  private last: { x: number; y: number; turn: number; t: number } | null = null;
  private turning = 0;
  private spin = 0;

  constructor(
    private readonly material: Material,
    /** Montré tant que les pièces ne sont pas là */
    private readonly plain: BufferGeometry
  ) {
    this.body = this.mesh(plain);
    this.head = this.mesh(plain);
    this.head.visible = false;
    for (let i = 0; i < 6; i++) {
      const wheel = this.mesh(plain);
      wheel.visible = false;
      // (braquée puis tournée sur son axe, x)
      wheel.rotation.order = "ZYX";
      this.wheels.push(wheel);
    }
  }

  private mesh(geometry: BufferGeometry): Mesh {
    const mesh = new Mesh(geometry, this.material);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Ses pièces ; null : le kart simple */
  wear(parts: KartParts | null) {
    if (parts === this.parts) {
      return;
    }
    this.parts = parts;
    this.body.geometry = parts?.body ?? this.plain;
    this.head.visible = !!parts;
    if (parts) {
      this.head.geometry = parts.head;
    }
    this.wheels.forEach((mesh, i) => {
      const wheel = parts?.wheels[i];
      mesh.visible = !!wheel;
      if (wheel) {
        mesh.geometry = wheel.geometry;
        mesh.position.copy(wheel.at);
      }
    });
  }

  /** Hors de la route : son allure repart de zéro la fois suivante */
  hide() {
    this.root.visible = false;
    this.last = null;
  }

  /** Une image : sa place (px, repère du monde), son cap (rad), l'heure (s) */
  place(x: number, y: number, z: number, turn: number, t: number) {
    const { root, last } = this;
    root.visible = true;
    root.position.set(x, y, z);
    root.rotation.z = turn;
    const dt = last ? t - last.t : 0;
    if (last && dt > 0 && dt < 0.5) {
      const gap = turn - last.turn;
      const rate = Math.atan2(Math.sin(gap), Math.cos(gap)) / dt;
      this.turning += (rate - this.turning) * Math.min(1, dt * 7);
      this.spin += Math.hypot(x - last.x, y - last.y);
    } else {
      this.turning = 0;
    }
    this.last ??= { x, y, turn, t };
    Object.assign(this.last, { x, y, turn, t });
    const { parts } = this;
    if (!parts) {
      return;
    }
    const k = Math.max(-1, Math.min(1, (this.turning * LEAN_PER_TURN) / LEAN));
    // (la caisse part vers l'extérieur du virage, et tremble un peu : le moteur)
    const buzz = Math.sin(t * 47) * 0.06;
    this.body.rotation.y = LEAN * k;
    this.body.position.z = parts.hover
      ? 1.6 + Math.sin(t * 2.6) * 0.7
      : buzz + 0.06;
    this.head.position.copy(parts.neck).applyEuler(this.body.rotation);
    this.head.position.z += this.body.position.z;
    this.head.rotation.set(0, -LEAN * 0.8 * k, LOOK * k);
    parts.wheels.forEach((wheel, i) => {
      this.wheels[i].rotation.set(
        -this.spin / wheel.r,
        0,
        wheel.front ? STEER * k : 0
      );
    });
  }
}
