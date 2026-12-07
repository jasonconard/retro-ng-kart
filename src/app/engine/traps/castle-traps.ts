import {
  AlwaysDepth,
  AlwaysStencilFunc,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  EqualStencilFunc,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ReplaceStencilOp,
} from "three";
import { Racer } from "../models/racer";
import { LowPolyBuilder } from "../world/lowpoly";
import {
  BLADE_HALF,
  CastleTrap,
  FlameTrap,
  flameHits,
  flameJet,
  flameReach,
  flameState,
  KART_HALF,
  pendulumArm,
  pendulumCrossing,
  pendulumHits,
  pendulumState,
  PendulumTrap,
  SHURIKEN_Z,
  shurikenHits,
  shurikensAt,
  shurikenWarning,
  ShurikenTrap,
  trapdoorHole,
  trapdoorState,
  trapdoorSwallows,
  TrapdoorTrap,
} from "./castle-trap";
import {
  clearsBeam,
  dangerDuring,
  KART_TOP,
  Point2,
  rayCircle,
  rayRect,
  raySegment,
} from "./trap";
import {
  AI_EARLY,
  AI_LATE,
  AI_LOOK,
  colorBox,
  disposeTree,
  glowMaterial,
  liftOf,
  merge,
  Runner,
  TrapFx,
} from "./traps";

/**
 * Dédale Ninja's traps in the race (see castle-trap.ts for their logic): swinging
 * blades, trapdoors, shuriken launchers and fire-breathing lanterns, low-poly. Each
 * one shows its rhythm (a blade always swings; a hatch rattles and glows red, a
 * launcher's eyes and a lantern's firebox blink before they act) and can be dodged:
 * the AIs wait for it as for a laser.
 */
export function castleRunner(trap: CastleTrap, fx: TrapFx): Runner {
  switch (trap.type) {
    case "pendulum": {
      return new Pendulum(trap, fx);
    }
    case "trapdoor": {
      return new Trapdoor(trap, fx);
    }
    case "shuriken": {
      return new ShurikenLauncher(trap, fx);
    }
    case "flame": {
      return new FlameLantern(trap, fx);
    }
  }
}

const STEEL = "#c4c8d0";
const STEEL_DARK = "#7c828e";
const WOOD = "#5a3c26";
const WOOD_DARK = "#3a2618";
const LACQUER = "#a82c26";
const STONE = "#8c8880";
const STONE_DARK = "#6a6660";
/** The AIs reckon on this much room round a trap (map pixels) */
const AI_MARGIN = 3;

/** Small sparks (fire puffs) where a kart was hit, `z` above the floor */
function sparks(fx: TrapFx, now: number, racer: Racer, z: number) {
  const ground = fx.host.heightAt(racer.x, racer.y);
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.02 + Math.random() * 0.03;
    fx.puffs.puff(
      now,
      "fire",
      [racer.x, -racer.y, ground + z],
      [Math.cos(a) * s, Math.sin(a) * s, 0.02 + Math.random() * 0.03],
      0.35 + Math.random() * 0.35,
      -0.0002,
      500
    );
  }
}

// ---- Pendulum ----

/**
 * A crescent blade on a long arm, hung from a beam across the ceiling: it swings
 * across the corridor all the time (its slot in the floor shows where); a kart under
 * it as it passes is spun out
 */
class Pendulum implements Runner {
  private readonly root = new Group();
  private readonly arm = new Group();
  private lastSide = 0;

  constructor(
    private readonly trap: PendulumTrap,
    private readonly fx: TrapFx
  ) {
    const floor = fx.host.heightAt(trap.x, trap.y);
    const top = trap.top ?? 30;
    const length = pendulumArm(trap);
    const a = (trap.angle * Math.PI) / 180;
    this.root.position.set(trap.x, -trap.y, floor + top);
    // (local x: the swing's way, local y: along the corridor)
    this.root.rotation.z = -a;

    // The beam across the ceiling, the pivot
    const beam = new LowPolyBuilder(() => 0, 31);
    const span = trap.reach + 14;
    beam.box([0, 0, -1.5], span * 2, 3.2, 3, 0, WOOD_DARK);
    beam.prism([0, -2.4, -1], [0, 2.4, -1], 1.6, 1.6, 6, STEEL_DARK);
    const beamMesh = beam.mesh();
    if (beamMesh) {
      this.root.add(beamMesh);
    }
    // The arm and its blade (a crescent, its edge bright)
    const blade = new LowPolyBuilder(() => 0, 37);
    const bladeTop = -length + BLADE_HALF + 1;
    blade.prism([0, 0, -0.5], [0, 0, bladeTop], 0.55, 0.45, 4, WOOD);
    blade.box([0, 0, bladeTop - 1], 3.2, 1.4, 2.2, 0, STEEL_DARK);
    const center: [number, number] = [0, bladeTop - 0.5];
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const t0 = -1.1 + (2.2 * i) / steps;
      const t1 = -1.1 + (2.2 * (i + 1)) / steps;
      const outer = (t: number): [number, number, number] => [
        Math.sin(t) * (BLADE_HALF + 1.5),
        0,
        center[1] - Math.cos(t) * (BLADE_HALF - 0.5),
      ];
      const inner = (t: number): [number, number, number] => [
        Math.sin(t) * (BLADE_HALF - 2),
        0,
        center[1] - Math.cos(t) * (BLADE_HALF - 3.5),
      ];
      blade.tri(inner(t0), outer(t0), outer(t1), STEEL, true, true);
      blade.tri(inner(t0), outer(t1), inner(t1), STEEL_DARK, true);
      blade.tri([0, 0, center[1] + 1], inner(t0), inner(t1), STEEL_DARK, true);
    }
    // (a red tassel on the arm)
    blade.prism(
      [0, 0, bladeTop + 4],
      [0, 0, bladeTop + 1.5],
      0.9,
      0.2,
      4,
      LACQUER
    );
    const bladeMesh = blade.mesh();
    if (bladeMesh) {
      this.arm.add(bladeMesh);
    }
    this.root.add(this.arm);
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const host = this.fx.host;
    for (const racer of racers) {
      if (
        pendulumHits(
          this.trap,
          t,
          [racer.x, racer.y],
          liftOf(racer, host, now)
        ) &&
        host.hit(racer, now)
      ) {
        sparks(this.fx, now, racer, 4);
        this.fx.soundAt("slam", racer.x, racer.y, player);
      }
    }
    // A whoosh as it passes the middle
    const side = Math.sign(pendulumState(this.trap, t).offset);
    if (side !== 0 && side !== this.lastSide) {
      if (this.lastSide !== 0) {
        this.fx.soundAt("whoosh", this.trap.x, this.trap.y, player);
      }
      this.lastSide = side;
    }
  }

  render(_now: number, t: number) {
    this.arm.rotation.y = -pendulumState(this.trap, t).angle;
  }

  threat(o: Point2, d: Point2, v: number, t: number): number | null {
    const crossing = pendulumCrossing(this.trap, o, d);
    if (
      !crossing ||
      crossing.distance > AI_LOOK ||
      crossing.distance < KART_HALF
    ) {
      return null;
    }
    const enter = t + (crossing.distance - KART_HALF * 2) / v - AI_EARLY;
    const exit = t + (crossing.distance + KART_HALF * 2) / v + AI_LATE;
    return dangerDuring(
      (at) => {
        const state = pendulumState(this.trap, at);
        return (
          state.height < KART_TOP &&
          Math.abs(state.offset - crossing.offset) <
            BLADE_HALF + KART_HALF + AI_MARGIN
        );
      },
      enter,
      exit
    )
      ? crossing.distance
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }
}

// ---- Trapdoor ----

/**
 * A wooden hatch of two doors in the floor: they rattle and its seam glows red
 * before they drop open; a kart on it then falls through (put back past it, as from
 * the water)
 */
class Trapdoor implements Runner {
  private readonly root = new Group();
  private readonly doors: Group[] = [];
  private readonly pit: Mesh;
  /** On a solid floor (TrapHost.solidFloor): its opening, marking the stencil */
  private readonly lid: Mesh | null = null;
  /** Its doors swing down (into its own pit) rather than up */
  private readonly down: boolean;
  private readonly seamMaterial: MeshBasicMaterial;
  private wasOpen = false;
  private wasWarning = false;

  constructor(
    private readonly trap: TrapdoorTrap,
    private readonly fx: TrapFx
  ) {
    const { x, y, width, depth } = trap;
    const floor = fx.host.heightAt(x, y);
    this.root.position.set(x, -y, floor);
    this.down = fx.host.solidFloor === true;
    if (this.down) {
      // The hub's island: no hole in its ground. Its opening marks the stencil where
      // it is seen; its pit (walls and bottom, facing in) is drawn there over the ground
      const { lid, pit } = solidFloorPit(width, depth, nextPitRef());
      this.lid = lid;
      this.pit = pit;
      this.lid.visible = false;
      this.root.add(this.lid);
    } else {
      // The pit under it: black
      this.pit = new Mesh(
        new PlaneGeometry(width, depth),
        new MeshBasicMaterial({ color: 0x07_05_05 })
      );
      this.pit.position.z = 0.12;
    }
    this.pit.visible = false;
    this.root.add(this.pit);
    // Two doors hinged on the long sides (along x), planks and iron bands
    const wood = new Color(WOOD);
    const plank = new Color(WOOD_DARK);
    const iron = new Color("#2a2a2e");
    for (const side of [-1, 1]) {
      const hinge = new Group();
      // (world y up: the map's top side is +depth/2)
      hinge.position.set(
        0,
        side * (depth / 2),
        this.down ? PIT_LID - 0.5 : 0.35
      );
      const leaf = depth / 2;
      const parts = [
        colorBox(width, leaf, 0.8, wood, 0, -side * (leaf / 2), 0),
      ];
      const planks = Math.max(2, Math.round(width / 5));
      for (let i = 1; i < planks; i++) {
        parts.push(
          colorBox(
            0.5,
            leaf,
            0.9,
            plank,
            -width / 2 + (width * i) / planks,
            -side * (leaf / 2),
            0.05
          )
        );
      }
      for (const band of [-0.32, 0.32]) {
        parts.push(
          colorBox(1.2, leaf, 1, iron, band * width, -side * (leaf / 2), 0.1)
        );
      }
      const door = new Mesh(
        merge(parts.map((part) => (part.index ? part.toNonIndexed() : part))),
        new MeshBasicMaterial({ vertexColors: true })
      );
      // (in its pit: drawn after it, in front of its walls)
      door.renderOrder = this.down ? PIT_ORDER + 1 : 0;
      hinge.add(door);
      this.doors.push(hinge);
      this.root.add(hinge);
    }
    if (this.down) {
      // Its frame: dark sills round the hatch, readable shut
      const sill = new Color(STONE_DARK).multiplyScalar(0.55);
      const w = PIT_SILL;
      this.root.add(
        new Mesh(
          merge(
            [
              colorBox(
                width + 2 * w,
                w,
                PIT_CURB,
                sill,
                0,
                (depth + w) / 2,
                PIT_CURB / 2
              ),
              colorBox(
                width + 2 * w,
                w,
                PIT_CURB,
                sill,
                0,
                -(depth + w) / 2,
                PIT_CURB / 2
              ),
              colorBox(
                w,
                depth,
                PIT_CURB,
                sill,
                (width + w) / 2,
                0,
                PIT_CURB / 2
              ),
              colorBox(
                w,
                depth,
                PIT_CURB,
                sill,
                -(width + w) / 2,
                0,
                PIT_CURB / 2
              ),
            ].map((part) => (part.index ? part.toNonIndexed() : part))
          ),
          new MeshBasicMaterial({ vertexColors: true })
        )
      );
    }
    // The seam: a red glow before it opens
    this.seamMaterial = glowMaterial(0);
    const seam = new Mesh(
      colorBox(width, 1.6, 0.2, new Color(1, 0.2, 0.08)),
      this.seamMaterial
    );
    seam.position.z = 0.9;
    this.root.add(seam);
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const state = trapdoorState(this.trap, t);
    const open = state.stage === "open";
    if (open && !this.wasOpen) {
      this.fx.soundAt("clank", this.trap.x, this.trap.y, player);
    }
    const warning = state.stage === "warning";
    if (warning && !this.wasWarning) {
      this.fx.soundAt("charge", this.trap.x, this.trap.y, player);
    }
    this.wasOpen = open;
    this.wasWarning = warning;
    if (!open) {
      return;
    }
    const host = this.fx.host;
    for (const racer of racers) {
      if (
        trapdoorSwallows(
          this.trap,
          t,
          [racer.x, racer.y],
          liftOf(racer, host, now)
        ) &&
        host.fall
      ) {
        // (put back past the hatch)
        racer.lastDryX = this.trap.exit[0];
        racer.lastDryY = this.trap.exit[1];
        host.fall(racer, now);
      }
    }
  }

  render(now: number, t: number) {
    const state = trapdoorState(this.trap, t);
    let angle = state.open * 1.65;
    if (state.stage === "warning") {
      // (rattling, more and more)
      angle = Math.sin(now / 28) * 0.06 * state.warning;
      const blink = Math.sin(now / (30 + 60 * (1 - state.warning))) > 0;
      this.seamMaterial.opacity = (blink ? 0.9 : 0.3) * state.warning;
    } else {
      this.seamMaterial.opacity = 0;
    }
    // (on a solid floor: down into its pit, hanging along its walls at most)
    const turn = this.down ? -Math.min(angle, PIT_HANG) : angle;
    this.doors[0].rotation.x = turn;
    this.doors[1].rotation.x = -turn;
    this.pit.visible = state.open > 0;
    if (this.lid) {
      this.lid.visible = state.open > 0;
    }
  }

  threat(o: Point2, d: Point2, v: number, t: number): number | null {
    const span = rayRect(o, d, this.trap, KART_HALF);
    if (!span || span[0] <= 0 || span[0] > AI_LOOK) {
      return null;
    }
    const enter = t + span[0] / v - AI_EARLY;
    const exit = t + span[1] / v + AI_LATE;
    return dangerDuring((at) => trapdoorHole(this.trap, at), enter, exit)
      ? span[0]
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }
}

/** The pits' passes: their openings, then their insides (after the opaque world) */
const PIT_ORDER = 30;
/** A pit's depth under the floor (map px): deeper than a door's leaf */
const PIT_DEPTH = 18;
/** A door hangs down this far at most (rad): along its pit's wall */
const PIT_HANG = 1.5;
/** The sills round a hatch on a solid floor (map px) */
const PIT_SILL = 1.6;
/**
 * Its opening this high over the floor (map px): over the ground as drawn (its decals
 * a little nearer, chunks.ts), its walls up to it, its doors hinged just under it
 */
const PIT_LID = 2;
/** The sills' height (map px): over its opening, hiding its edge */
const PIT_CURB = 2.2;
const PIT_TOP = new Color("#5a4232");
const PIT_BOTTOM = new Color("#050404");
let pitRefs = 0;

/** A stencil value per pit (1..255): a pit never drawn in another one's opening */
function nextPitRef(): number {
  pitRefs = (pitRefs % 255) + 1;
  return pitRefs;
}

/**
 * A trapdoor's pit on a floor that can't open (the hub's island): its opening (`lid`,
 * just over the floor, invisible) marks the stencil where it is seen (nothing nearer
 * in front of it); then its inside (`pit`: four walls and a bottom facing in, dark
 * down to black, their tops a little lighter: its edges seen in perspective) is drawn
 * there whatever the ground's depth, writing its own (its doors, drawn after it, in
 * front of its walls; the kart sinking in hidden by it)
 */
export function solidFloorPit(
  width: number,
  depth: number,
  ref: number
): { lid: Mesh; pit: Mesh } {
  const lid = new Mesh(
    new PlaneGeometry(width, depth).translate(0, 0, PIT_LID),
    new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: ref,
      stencilFunc: AlwaysStencilFunc,
      stencilZPass: ReplaceStencilOp,
    })
  );
  lid.renderOrder = PIT_ORDER - 1;
  const w = width / 2;
  const d = depth / 2;
  const z = -PIT_DEPTH;
  const top = PIT_LID;
  const positions: number[] = [];
  const colors: number[] = [];
  // (a quad, its front facing into the pit: the bottom's corners counter-clockwise
  // seen from above, a wall's clockwise seen from the middle; `top`: its corners at
  // the floor)
  const quad = (q: number[][], top: boolean[]) => {
    const wall = top.some(Boolean);
    for (const k of wall ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      positions.push(...q[k]);
      const c = top[k] ? PIT_TOP : PIT_BOTTOM;
      colors.push(c.r, c.g, c.b);
    }
  };
  const rim = [true, false, false, true];
  // (its bottom, then its walls at x = -w, x = w, y = -d, y = d)
  quad(
    [
      [-w, -d, z],
      [w, -d, z],
      [w, d, z],
      [-w, d, z],
    ],
    [false, false, false, false]
  );
  quad(
    [
      [-w, d, top],
      [-w, d, z],
      [-w, -d, z],
      [-w, -d, top],
    ],
    rim
  );
  quad(
    [
      [w, -d, top],
      [w, -d, z],
      [w, d, z],
      [w, d, top],
    ],
    rim
  );
  quad(
    [
      [-w, -d, top],
      [-w, -d, z],
      [w, -d, z],
      [w, -d, top],
    ],
    rim
  );
  quad(
    [
      [w, d, top],
      [w, d, z],
      [-w, d, z],
      [-w, d, top],
    ],
    rim
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colors), 3)
  );
  const pit = new Mesh(
    geometry,
    new MeshBasicMaterial({
      vertexColors: true,
      // (whatever is there: its own depths written, its doors drawn against them)
      depthFunc: AlwaysDepth,
      stencilWrite: true,
      stencilWriteMask: 0,
      stencilRef: ref,
      stencilFunc: EqualStencilFunc,
    })
  );
  pit.renderOrder = PIT_ORDER;
  return { lid, pit };
}

// ---- Shuriken launcher ----

/** A four-pointed star, flat, its points `radius` out (a light and a dark side each) */
function starGeometry(radius: number): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const light = new Color(STEEL);
  const dark = new Color(STEEL_DARK);
  const at = (a: number, r: number) => [Math.cos(a) * r, Math.sin(a) * r, 0];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tip = at(a, radius);
    const left = at(a + Math.PI / 4, radius * 0.32);
    const right = at(a - Math.PI / 4, radius * 0.32);
    positions.push(0, 0, 0, ...left, ...tip, 0, 0, 0, ...tip, ...right);
    for (const color of [light, light, light, dark, dark, dark]) {
      colors.push(color.r, color.g, color.b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colors), 3)
  );
  return geometry;
}

/**
 * A lacquered box in the wall, its two eyes glowing red before it throws a volley of
 * shurikens across the road (a faint line shows where); a hop clears them
 */
class ShurikenLauncher implements Runner {
  private readonly root = new Group();
  private readonly stars: Mesh[] = [];
  private readonly eyeMaterial: MeshBasicMaterial;
  private readonly aim: Mesh;
  private readonly aimMaterial: MeshBasicMaterial;
  private readonly floor: number;
  private thrown = new Set<number>();

  constructor(
    private readonly trap: ShurikenTrap,
    private readonly fx: TrapFx
  ) {
    const [ax, ay] = trap.a;
    const [bx, by] = trap.b;
    this.floor = fx.host.heightAt(ax, ay);
    const angle = Math.atan2(-(by - ay), bx - ax);
    const z = trap.z ?? SHURIKEN_Z;
    // The launcher: a dark box, a red lacquered face toward the road, its slot
    const box = new LowPolyBuilder(() => 0, 41);
    box.box([0, 0, -1], 6, 9, z + 9, 0, WOOD_DARK);
    box.box([3.1, 0, z - 2], 0.6, 8, 7, 0, LACQUER);
    box.box([3.4, 0, z - 0.4], 0.4, 6, 0.8, 0, "#141010");
    box.pyramid([0, 0, z + 8], 10, 3, 0, "#424c66");
    const boxMesh = box.mesh();
    const launcher = new Group();
    launcher.position.set(ax, -ay, this.floor);
    launcher.rotation.z = angle;
    if (boxMesh) {
      launcher.add(boxMesh);
    }
    this.eyeMaterial = new MeshBasicMaterial({ vertexColors: true });
    this.eyeMaterial.userData["glow"] = true;
    const eyes = merge(
      [-1.6, 1.6].map((side) =>
        colorBox(0.5, 1.2, 1, new Color(1, 1, 1), 3.5, side, z + 3)
      )
    );
    launcher.add(new Mesh(eyes, this.eyeMaterial));
    this.root.add(launcher);
    // The aiming line on the floor
    const length = Math.hypot(bx - ax, by - ay);
    this.aimMaterial = glowMaterial(0);
    this.aim = new Mesh(
      colorBox(length, 1.2, 0.1, new Color(1, 0.25, 0.15), length / 2),
      this.aimMaterial
    );
    this.aim.position.set(ax, -ay, this.floor + 0.3);
    this.aim.rotation.z = angle;
    this.root.add(this.aim);
    // The shurikens
    const geometry = starGeometry(2.6);
    const material = new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
    });
    const count = Math.max(1, Math.min(6, Math.round(trap.count ?? 3)));
    for (let i = 0; i < count; i++) {
      const star = new Mesh(i === 0 ? geometry : geometry.clone(), material);
      star.visible = false;
      this.stars.push(star);
      this.root.add(star);
    }
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const flying = shurikensAt(this.trap, t);
    for (const s of flying) {
      if (!this.thrown.has(s.index)) {
        this.fx.soundAt("throw", this.trap.a[0], this.trap.a[1], player);
      }
    }
    this.thrown = new Set(flying.map((s) => s.index));
    if (flying.length === 0) {
      return;
    }
    const host = this.fx.host;
    const z = this.trap.z ?? SHURIKEN_Z;
    for (const racer of racers) {
      if (
        !clearsBeam(z, liftOf(racer, host, now), racer.jumpStart >= 0) &&
        shurikenHits(this.trap, t, [racer.x, racer.y]) &&
        host.hit(racer, now)
      ) {
        sparks(this.fx, now, racer, z);
        this.fx.soundAt("slam", racer.x, racer.y, player);
      }
    }
  }

  render(now: number, t: number) {
    const flying = shurikensAt(this.trap, t);
    const z = this.trap.z ?? SHURIKEN_Z;
    for (const star of this.stars) {
      star.visible = false;
    }
    for (const s of flying) {
      const star = this.stars[s.index];
      star.visible = true;
      star.position.set(s.x, -s.y, this.fx.host.heightAt(s.x, s.y) + z);
      star.rotation.z = now / 30;
    }
    const warning = shurikenWarning(this.trap, t);
    const blink = Math.sin(now / (25 + 60 * (1 - warning))) > 0;
    let eye = 0.25;
    if (warning > 0) {
      eye = blink ? 1 : 0.35;
    } else if (flying.length > 0) {
      eye = 1;
    }
    this.eyeMaterial.color.setRGB(eye, eye * 0.12, eye * 0.06);
    this.aimMaterial.opacity =
      warning > 0 ? (blink ? 0.4 : 0.12) * (0.4 + warning) : 0;
  }

  threat(o: Point2, d: Point2, v: number, t: number): number | null {
    const distance = raySegment(o, d, this.trap.a, this.trap.b);
    if (distance === null || distance > AI_LOOK || distance < KART_HALF) {
      return null;
    }
    const p: Point2 = [o[0] + d[0] * distance, o[1] + d[1] * distance];
    const enter = t + (distance - KART_HALF * 2) / v - AI_EARLY;
    const exit = t + (distance + KART_HALF * 2) / v + AI_LATE;
    return dangerDuring(
      (at) =>
        shurikensAt(this.trap, at).some(
          (s) => Math.hypot(s.x - p[0], s.y - p[1]) < 14
        ),
      enter,
      exit
    )
      ? distance
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }
}

// ---- Flame lantern ----

/**
 * A big stone lantern by the road: its firebox glows and sputters before it breathes
 * a jet of fire across the road (a scorch mark on the floor shows where)
 */
class FlameLantern implements Runner {
  private readonly root = new Group();
  private readonly fireMaterial: MeshBasicMaterial;
  private readonly jet: Mesh;
  private readonly jetMaterial: MeshBasicMaterial;
  private readonly length: number;
  private readonly floor: number;
  private readonly mouth = 4.5;
  private firing = false;
  private puffedAt = 0;

  constructor(
    private readonly trap: FlameTrap,
    private readonly fx: TrapFx
  ) {
    const { x, y } = trap;
    this.floor = fx.host.heightAt(x, y);
    const angle = Math.atan2(-(trap.to[1] - y), trap.to[0] - x);
    this.length = Math.hypot(trap.to[0] - x, trap.to[1] - y);
    // The lantern: foot, post, firebox (its own glowing material), a wide cap
    const stone = new LowPolyBuilder(() => 0, 43);
    stone.prism([0, 0, -1], [0, 0, 1.8], 3.6, 3, 6, STONE_DARK);
    stone.prism([0, 0, 1.8], [0, 0, 2.6], 1.6, 1.6, 6, STONE);
    stone.box([0, 0, 2.6], 5.2, 5.2, 1, 0, STONE_DARK);
    stone.pyramid([0, 0, 7.4], 9, 3.4, 0, STONE);
    stone.box([0, 0, 6.6], 7, 7, 0.8, 0, STONE_DARK);
    stone.blob([0, 0, 11.2], 1.1, 1.3, STONE_DARK, 0.1);
    for (const corner of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      stone.prism(
        [corner[0] * 1.9, corner[1] * 1.9, 3.6],
        [corner[0] * 1.9, corner[1] * 1.9, 6.6],
        0.45,
        0.45,
        4,
        STONE
      );
    }
    const stoneMesh = stone.mesh();
    const lantern = new Group();
    lantern.position.set(x, -y, this.floor);
    lantern.rotation.z = angle;
    if (stoneMesh) {
      lantern.add(stoneMesh);
    }
    this.fireMaterial = new MeshBasicMaterial({ color: 0xff_80_30 });
    // (its fire's own light: not dimmed at night, Traps.setLight)
    this.fireMaterial.userData["glow"] = true;
    const box = new Mesh(
      colorBox(3, 3, 3, new Color(1, 1, 1), 0, 0, 5.1),
      this.fireMaterial
    );
    lantern.add(box);
    this.root.add(lantern);
    // The jet: a white-hot core in an orange plume (scaled along its reach)
    const core = new Color(1, 0.9, 0.55);
    const plume = new Color(1, 0.42, 0.08);
    const width = trap.width ?? 10;
    this.jetMaterial = glowMaterial(0);
    this.jet = new Mesh(
      merge(
        [
          colorBox(1, width * 0.35, 2.2, core, 0.5),
          colorBox(1, width, 5, plume, 0.5),
        ].map((part) => (part.index ? part.toNonIndexed() : part))
      ),
      this.jetMaterial
    );
    this.jet.position.set(x, -y, this.floor + this.mouth);
    this.jet.rotation.z = angle;
    this.jet.visible = false;
    this.root.add(this.jet);
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const state = flameState(this.trap, t);
    if (state.firing && !this.firing) {
      this.fx.soundAt("fire", this.trap.x, this.trap.y, player);
    }
    this.firing = state.firing;
    if (!state.firing) {
      return;
    }
    const host = this.fx.host;
    for (const racer of racers) {
      if (
        flameHits(this.trap, t, [racer.x, racer.y], liftOf(racer, host, now)) &&
        host.hit(racer, now)
      ) {
        sparks(this.fx, now, racer, 3);
      }
    }
  }

  render(now: number, t: number) {
    const state = flameState(this.trap, t);
    const reach = flameReach(this.trap, t);
    if (reach > 0) {
      const flicker = 0.85 + Math.random() * 0.3;
      this.jet.visible = true;
      this.jet.scale.set(this.length * reach, flicker, flicker);
      this.jetMaterial.opacity = 0.7 + Math.random() * 0.3;
      this.fireMaterial.color.setRGB(1, 0.9, 0.5);
      this.puff(now, reach, 2);
    } else {
      this.jet.visible = false;
      if (state.warning > 0) {
        const blink = Math.sin(now / (30 + 70 * (1 - state.warning))) > 0;
        const k = blink ? 1 : 0.45;
        this.fireMaterial.color.setRGB(k, 0.45 * k, 0.12 * k);
        this.puff(now, 0.05, 0.3 + state.warning * 0.5);
      } else {
        this.fireMaterial.color.setRGB(0.55, 0.22, 0.08);
      }
    }
  }

  threat(o: Point2, d: Point2, v: number, t: number): number | null {
    const jet = { a: [this.trap.x, this.trap.y] as Point2, b: this.trap.to };
    const width = (this.trap.width ?? 10) / 2 + KART_HALF + AI_MARGIN;
    let distance = raySegment(o, d, jet.a, jet.b);
    if (distance === null) {
      const span = rayCircle(o, d, jet.b, width);
      distance = span && span[0] > 0 ? span[0] : null;
    }
    if (distance === null || distance > AI_LOOK || distance < KART_HALF) {
      return null;
    }
    const enter = t + (distance - width) / v - AI_EARLY;
    const exit = t + (distance + width) / v + AI_LATE;
    return dangerDuring((at) => flameJet(this.trap, at) !== null, enter, exit)
      ? distance
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }

  /** Fire (or embers) along the jet now and then */
  private puff(now: number, reach: number, rate: number) {
    if (now - this.puffedAt < 70 / rate) {
      return;
    }
    this.puffedAt = now;
    const { x, y, to } = this.trap;
    const k = Math.random() * reach;
    const px = x + (to[0] - x) * k;
    const py = y + (to[1] - y) * k;
    this.fx.puffs.puff(
      now,
      reach > 0.1 ? "fire" : "smoke",
      [px, -py, this.floor + this.mouth + 1],
      [
        (Math.random() - 0.5) * 0.02,
        (Math.random() - 0.5) * 0.02,
        0.02 + Math.random() * 0.02,
      ],
      reach > 0.1 ? 2 + Math.random() * 1.5 : 0.8,
      reach > 0.1 ? 0.004 : 0.002,
      reach > 0.1 ? 420 : 600
    );
  }
}
