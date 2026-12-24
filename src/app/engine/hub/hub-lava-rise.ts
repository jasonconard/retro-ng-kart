import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
} from "three";
import { Point } from "../models/point";
import { insidePolygon } from "./race/hub-race-data";

/**
 * Lava Works' rising lava (the twisted ribbons, section 7: tools/hub/lava_track.py
 * `lava_rise`, features.json's `lavaRise` in the circuit's group): the crater's lava
 * by the ribbons rises over their low lane for a while, again and again, and goes
 * down; the twisted right lane, up its basalt ridge, stays dry.
 *
 * Its cycle (`times`, ms): low, a warning (the lava boiling and glowing brighter,
 * little spouts, the lamps on the low wall's ends flashing; its last `up` ms the
 * lava rising), high (the low lane covered: a kart on it falls in the lava, put back
 * as from the island's lava; a race's at the last checkpoint it validated), going
 * down (the lane covered through its first half). One clock for everybody: a race's
 * time since its start (the same for its players together), on the island the hub's
 * clock (HubClockService: an online party's guests follow their host's).
 *
 * Its look, for phones first: one flat sheet over the ground it floods (its polygons,
 * a cell over their edge: under the ground beside), unlit, a small crust texture
 * scrolling, raised to the level; its spouts one instanced mesh; its two lamps.
 */

/** features.json's `lavaRise` */
export interface LavaRiseData {
  /** The ground it floods at its high level: closed polygons, [x, y] map px */
  polygons: [number, number][][];
  /** Its levels (px) */
  low: number;
  high: number;
  /** Its cycle (ms): low, warning, high, going down */
  times: [number, number, number, number];
  /** The warning's last ms: the lava rising */
  up: number;
  /** The low lane's line (map px), its half width */
  lane: [number, number][];
  laneHalf: number;
  /** Its warning lamps: [x, y, z] (map px, px) */
  lamps: [number, number, number][];
  /** Its spouts' sites: [x, y] */
  spouts: [number, number][];
}

export type LavaPhase = "low" | "warn" | "high" | "down";

/** The lava at a time of its cycle */
export interface LavaState {
  phase: LavaPhase;
  /** Its level (px) */
  level: number;
  /** The low lane under it: a kart there falls in */
  covered: boolean;
  /** Boiling (the warning, the lava high): 0..1 */
  boil: number;
  /** ms before the low lane is covered (0: covered now) */
  dryFor: number;
  /** ms into its phase */
  into: number;
}

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** The lava at the time `t` (ms; not a number: the cycle's start) */
export function lavaState(
  data: Pick<LavaRiseData, "low" | "high" | "times" | "up">,
  t: number,
  forced: LavaPhase | null = null
): LavaState {
  const [low, warn, high, down] = data.times;
  const cycle = low + warn + high + down;
  const span = data.high - data.low;
  if (forced === "low") {
    return state("low", data.low, false, 0, Infinity, 0);
  }
  if (forced === "warn") {
    return state("warn", data.low, false, 1, warn, 0);
  }
  if (forced === "high" || forced === "down") {
    return state("high", data.high, true, 1, 0, 0);
  }
  const c = Number.isFinite(t) ? ((t % cycle) + cycle) % cycle : 0;
  if (c < low) {
    return state("low", data.low, false, 0, low + warn - c, c);
  }
  if (c < low + warn) {
    const into = c - low;
    const up = smooth((into - (warn - data.up)) / data.up);
    return state("warn", data.low + span * up, false, 1, low + warn - c, into);
  }
  if (c < low + warn + high) {
    return state("high", data.high, true, 1, 0, c - low - warn);
  }
  const into = c - low - warn - high;
  const covered = into < down / 2;
  return state(
    "down",
    data.high - span * smooth(into / down),
    covered,
    1 - into / down,
    covered ? 0 : cycle - c + low + warn,
    into
  );
}

function state(
  phase: LavaPhase,
  level: number,
  covered: boolean,
  boil: number,
  dryFor: number,
  into: number
): LavaState {
  return { phase, level, covered, boil, dryFor, into };
}

/** The rising lava's ground: where it floods, who falls in */
export class LavaRise {
  readonly polygons: Point[][];
  /** The polygons' bounding box: x0, y0, x1, y1 */
  private readonly box: [number, number, number, number];

  constructor(readonly data: LavaRiseData) {
    this.polygons = data.polygons.map((polygon) =>
      polygon.map(([x, y]) => ({ x, y }))
    );
    const xs = data.polygons.flat().map(([x]) => x);
    const ys = data.polygons.flat().map(([, y]) => y);
    this.box = [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
    ];
  }

  /** The lava at the time `t` (ms) */
  at(t: number, forced: LavaPhase | null = null): LavaState {
    return lavaState(this.data, t, forced);
  }

  /** Is (x, y) on the ground it floods, its ground `ground` (px) under its high level */
  floods(x: number, y: number, ground: number): boolean {
    const [x0, y0, x1, y1] = this.box;
    return (
      x >= x0 &&
      x <= x1 &&
      y >= y0 &&
      y <= y1 &&
      ground < this.data.high &&
      this.polygons.some((polygon) => insidePolygon(polygon, x, y))
    );
  }

  /** Is (x, y), its ground `ground` (px), under the lava now (`lava`): a kart there falls in */
  covers(x: number, y: number, ground: number, lava: LavaState): boolean {
    return lava.covered && ground < lava.level && this.floods(x, y, ground);
  }
}

/** The sheet's crust texture: its size (texels), px a tile, its drift (px a second) */
const CRUST = 32;
const CRUST_TILE = 72;
const DRIFT = 6;
/** The sheet this far over the lava when low and boiling (px: over the ground's) */
const BOIL_LIFT = 0.6;
/** The glow: its colour multiplied by this when boiling, pulsing this fast (Hz) */
const BOIL_GLOW = 0.55;
const BOIL_PULSE = 3;
/** The spouts: blobs each, their rise (px), their flight (ms), their size (px) */
const BLOBS = 3;
const SPOUT_RISE = 26;
const SPOUT_TIME = 900;
const BLOB = 2.6;
/** The lamps: their post's height (px), their bulb's radius (px), their flashes (Hz) */
const POST = 12;
const BULB = 3.2;
const FLASH = 2.5;
const LAMP_OFF = new Color("#3a0d08");
const LAMP_ON = new Color("#ff3a1c").multiplyScalar(2);
/** Hidden beyond this (px from the camera) */
const SEEN = 4000;

/** The rising lava drawn: its sheet, its spouts, its lamps */
export class LavaRiseView {
  private readonly group = new Group();
  private readonly sheetMaterial: MeshBasicMaterial;
  private readonly sheet: Mesh;
  private readonly crust: DataTexture;
  private readonly lava: Color;
  private readonly blobMaterial = new MeshBasicMaterial({ color: "#ffb040" });
  private readonly blobs: InstancedMesh;
  private readonly bulbMaterial = new MeshBasicMaterial({ color: LAMP_OFF });
  private readonly postMaterial = new MeshBasicMaterial({ color: "#2b2b30" });
  private readonly geometries: BufferGeometry[] = [];
  private readonly matrix = new Matrix4();
  private readonly middle: [number, number];

  constructor(
    private readonly scene: Scene,
    private readonly rise: LavaRise,
    /** The island's lava colour (linear) */
    lava: Color
  ) {
    const data = rise.data;
    this.lava = lava.clone();
    this.crust = crustTexture();
    this.crust.repeat.set(1 / CRUST_TILE, 1 / CRUST_TILE);
    // (drawn over the ground's lava it lies just above, never through it far off)
    this.sheetMaterial = new MeshBasicMaterial({
      color: this.lava.clone(),
      map: this.crust,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
    });
    const shapes = rise.polygons.map(
      (polygon) => new Shape(polygon.map((p) => new Vector2(p.x, -p.y)))
    );
    const sheetGeometry = new ShapeGeometry(shapes);
    this.geometries.push(sheetGeometry);
    this.sheet = new Mesh(sheetGeometry, this.sheetMaterial);
    this.sheet.visible = false;
    this.group.add(this.sheet);
    // The spouts: one instanced mesh, their blobs thrown up from the surface
    const blobGeometry = new BoxGeometry(BLOB, BLOB, BLOB);
    this.geometries.push(blobGeometry);
    this.blobs = new InstancedMesh(
      blobGeometry,
      this.blobMaterial,
      Math.max(1, data.spouts.length * BLOBS)
    );
    this.blobs.visible = false;
    this.group.add(this.blobs);
    // The lamps: a dark post, a bulb flashing red
    const postGeometry = new CylinderGeometry(1.2, 1.6, POST, 6);
    postGeometry.rotateX(Math.PI / 2);
    const bulbGeometry = new SphereGeometry(BULB, 8, 6);
    this.geometries.push(postGeometry, bulbGeometry);
    for (const [x, y, z] of data.lamps) {
      const post = new Mesh(postGeometry, this.postMaterial);
      post.position.set(x, -y, z - POST / 2);
      const bulb = new Mesh(bulbGeometry, this.bulbMaterial);
      bulb.position.set(x, -y, z + BULB * 0.6);
      this.group.add(post, bulb);
    }
    const xs = data.lane.map(([x]) => x);
    const ys = data.lane.map(([, y]) => y);
    this.middle = [
      (Math.min(...xs) + Math.max(...xs)) / 2,
      (Math.min(...ys) + Math.max(...ys)) / 2,
    ];
    scene.add(this.group);
  }

  /**
   * Every frame: the lava `lava` at the time `now` (ms); hidden far from the camera,
   * or out of its sight (`hidden`: Lava Works' bowl, hub-crater-cull.ts)
   */
  render(
    lava: LavaState,
    now: number,
    cameraX: number,
    cameraY: number,
    hidden = false
  ) {
    const [mx, my] = this.middle;
    this.group.visible =
      !hidden && Math.hypot(mx - cameraX, -my - cameraY) < SEEN;
    if (!this.group.visible) {
      return;
    }
    const data = this.rise.data;
    const boiling = lava.boil > 0;
    const raised = lava.level > data.low + BOIL_LIFT;
    this.sheet.visible = boiling || raised;
    if (this.sheet.visible) {
      this.sheet.position.z = Math.max(lava.level, data.low + BOIL_LIFT);
      const pulse =
        1 +
        BOIL_GLOW *
          lava.boil *
          (0.6 + 0.4 * Math.sin((now / 1000) * BOIL_PULSE * 2 * Math.PI));
      this.sheetMaterial.color.copy(this.lava).multiplyScalar(pulse);
      const drift = ((now / 1000) * DRIFT) / CRUST_TILE;
      this.crust.offset.set(drift, drift * 0.6);
    }
    // The lamps: flashing from the warning to the lava down again
    const flash =
      lava.phase !== "low" &&
      Math.sin((now / 1000) * FLASH * 2 * Math.PI) > -0.2;
    this.bulbMaterial.color.copy(flash ? LAMP_ON : LAMP_OFF);
    this.placeBlobs(lava, now);
  }

  /** The spouts' blobs: thrown up and falling back, each spout at its own time */
  private placeBlobs(lava: LavaState, now: number) {
    const spouts = this.rise.data.spouts;
    const on = lava.phase === "warn" || lava.phase === "high";
    this.blobs.visible = on && spouts.length > 0;
    if (!this.blobs.visible) {
      return;
    }
    spouts.forEach(([x, y], s) => {
      for (let b = 0; b < BLOBS; b++) {
        const t =
          (((now + s * 337 + b * 97) % SPOUT_TIME) + SPOUT_TIME) % SPOUT_TIME;
        const u = t / SPOUT_TIME;
        // (a parabola: up and back down into the lava)
        const z = lava.level + SPOUT_RISE * (0.6 + 0.2 * b) * 4 * u * (1 - u);
        const spread = (b - 1) * 3 * u;
        const size = 1 - 0.5 * u;
        this.matrix.makeScale(size, size, size);
        this.matrix.setPosition(x + spread, -y - spread * 0.5, z);
        this.blobs.setMatrixAt(s * BLOBS + b, this.matrix);
      }
    });
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.blobs.dispose();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of [
      this.sheetMaterial,
      this.blobMaterial,
      this.bulbMaterial,
      this.postMaterial,
    ]) {
      material.dispose();
    }
    this.crust.dispose();
  }
}

/** The lava's crust: dark cracked plates over a bright glow (a small tiling texture) */
export function crustTexture(): DataTexture {
  const size = CRUST;
  const pixels = new Uint8Array(size * size * 4);
  // (a few plates' middles: the texels nearest the edges between two glow)
  const cells = [
    [4, 5],
    [14, 3],
    [25, 8],
    [8, 16],
    [19, 15],
    [29, 22],
    [3, 26],
    [13, 26],
    [22, 29],
  ];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let first = Infinity;
      let second = Infinity;
      for (const [cx, cy] of cells) {
        // (wrapped: the texture tiles)
        const dx = Math.min(Math.abs(i - cx), size - Math.abs(i - cx));
        const dy = Math.min(Math.abs(j - cy), size - Math.abs(j - cy));
        const d = Math.hypot(dx, dy);
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) {
          second = d;
        }
      }
      // (the cracks bright, the plates darker)
      const crack = smooth(1 - (second - first) / 2.5);
      const shade = 0.62 + 0.38 * crack;
      const k = (j * size + i) * 4;
      pixels[k] = Math.round(255 * shade);
      pixels[k + 1] = Math.round(255 * (0.45 + 0.55 * crack));
      pixels[k + 2] = Math.round(255 * (0.4 + 0.6 * crack));
      pixels[k + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
