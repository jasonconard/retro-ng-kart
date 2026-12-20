import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
} from "three";
import { Racer } from "../models/racer";
import { LowPolyBuilder } from "../world/lowpoly";
import { Volcano } from "../world/volcano";
import {
  BOMB_BLAST,
  BOMB_FLIGHT,
  BOMB_STAGGER,
  BombsTrap,
  eruptionAt,
  eruptionStart,
  eruptionTargets,
  inLadleBand,
  LADLE_MODEL,
  LADLE_SCALE,
  LADLE_TIPPED,
  ladleBand,
  ladleReach,
  LadleState,
  ladleState,
  LadleTrap,
  LavaTrap,
  LEVEL_REACH,
  onLevel,
  rayLadleBand,
  spoutState,
  SpoutTrap,
} from "./lava-trap";
import { Point2, rayCircle } from "./trap";
import {
  colorBox,
  crossing,
  disposeTree,
  Eta,
  merge,
  Runner,
  TrapCrossing,
  TrapFx,
} from "./traps";

/**
 * Lava Works' dangers in the race (lava-trap.ts: their logic): the ladles pouring over
 * the high deck, the lava spouts by the track, the lake's chimney's bombs
 * (world/volcano.ts's, on a fixed rhythm). Each one warns before it burns (a ladle's
 * pot shivers and glows, an orange shadow on the road; a spout's vent bubbles; a
 * bomb's shadow grows where it falls) and can be dodged: the AIs wait for it as for a
 * laser, on its level only. A kart caught spins out (the traps' hit).
 */
export function lavaRunner(trap: LavaTrap, fx: TrapFx): Runner {
  switch (trap.type) {
    case "ladle": {
      return new Ladle(trap, fx);
    }
    case "spout": {
      return new Spout(trap, fx);
    }
    case "bombs": {
      return new Bombs(trap, fx);
    }
  }
}

const LAVA = new Color("#ff6a1a");
const LAVA_HOT = new Color("#ffb03a");
const SHADOW = new Color("#ff5a10");
const CRUST = new Color("#3a2420");
const RUST = new Color("#53301f");
/** The road's marks lifted off it (world units) */
const MARK_LIFT = 0.6;
/**
 * A ladle's warning read from a low camera: its band's mark this much wider each way
 * (px), a glowing fence round it this high (px), fading upward
 */
const WARN_MARGIN = 3;
const WARN_FENCE = 7;
/** A pour's splashes: one every this long (ms), how long they fly */
const SPLASH_EVERY = 90;
const SPLASH_LIFE = 520;

/**
 * A pour's curtain: its opacity (pulsing round it), its width at the lip and at the
 * road (shares of the band's half width). A camera this near it (px: inside it, behind
 * the kart it burns) sees it faded to CURTAIN_INSIDE of it, fully from CURTAIN_FAR on:
 * a sheet of glow over the whole screen otherwise
 */
const CURTAIN_OPACITY = 0.6;
const CURTAIN_PULSE = 0.12;
const CURTAIN_LIP = 0.35;
const CURTAIN_ROAD = 0.8;
const CURTAIN_NEAR = 10;
const CURTAIN_FAR = 50;
const CURTAIN_INSIDE = 0.1;

/** A pour's curtain's opacity's share seen from `distance` px of it */
export function curtainFade(distance: number): number {
  const t = Math.min(
    1,
    Math.max(0, (distance - CURTAIN_NEAR) / (CURTAIN_FAR - CURTAIN_NEAR))
  );
  return CURTAIN_INSIDE + (1 - CURTAIN_INSIDE) * t * t * (3 - 2 * t);
}

/** A material glowing over the scene (additive), one color */
function glow(color: Color, opacity = 0): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
}

/** A mark on the road (its shadow, its puddle), one color, transparent */
function mark(color: Color): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  material.userData["glow"] = true;
  return material;
}

/**
 * A glowing fence round a unit square (x, y -0.5..0.5; z 0..1), open on top, its
 * glow fading upward (vertex colors: white at its foot, black at its top, added)
 */
function fenceGeometry(): BufferGeometry {
  const corners: Point2[] = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  corners.forEach(([x0, y0], k) => {
    const [x1, y1] = corners[(k + 1) % 4];
    const base = k * 4;
    position.push(x0, y0, 0, x1, y1, 0, x1, y1, 1, x0, y0, 1);
    color.push(1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0);
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(position), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(color), 3)
  );
  geometry.setIndex(index);
  return geometry;
}

/** Blink faster as `p` (0..1) comes to 1: on or off */
function blink(now: number, p: number): boolean {
  return Math.sin(now / (40 + 140 * (1 - p))) > 0;
}

// ---- The ladle ----

/**
 * A ladle on its portal straddling the road (the factory's model, hub-props.ts
 * LAVA_WORKS.ladle, its legs down to the ground beside the road), its pot on its tilt
 * axis: it shivers and glows, its shadow on the road; it tips, a curtain of molten
 * iron falls on its band (half the road or all of it), splashing; it rights itself,
 * the puddle cooling
 */
class Ladle implements Runner {
  private readonly root = new Group();
  private readonly pivot = new Group();
  private readonly mouth: MeshBasicMaterial;
  private readonly shadow: Mesh;
  private readonly shadowMaterial: MeshBasicMaterial;
  private readonly fence: Mesh;
  private readonly fenceMaterial: MeshBasicMaterial;
  private readonly curtain: Mesh;
  private readonly curtainMaterial: MeshBasicMaterial;
  private readonly corners = new Float32Array(12);
  /** The curtain as drawn last (the ladle's frame): its opacity, its box */
  private readonly sheet = {
    opacity: 0,
    along: 0,
    middle: 0,
    half: 0,
    low: 0,
    high: 0,
  };
  private readonly eye = new Vector3();
  private splashAt = 0;

  constructor(
    private readonly trap: LadleTrap,
    private readonly fx: TrapFx
  ) {
    const { x, y, z, angle } = trap;
    this.root.position.set(x, -y, z);
    // (its local x the road's way, its y the way's left; world y the map's -y)
    this.root.rotation.z = (-angle * Math.PI) / 180;
    const model = new Group();
    model.scale.setScalar(LADLE_SCALE);
    const pieces = fx.host.ladle?.();
    const [px, pz] = LADLE_MODEL.pivot;
    this.pivot.position.set(px, 0, pz);
    if (pieces) {
      model.add(
        new Mesh(
          pieces.portal,
          new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
        )
      );
      this.pivot.add(
        new Mesh(
          pieces.pot,
          new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
        )
      );
    }
    // (the molten top of its pot glowing, more as it warns)
    this.mouth = glow(LAVA_HOT);
    const top = new Mesh(new CircleGeometry(13.5, 10), this.mouth);
    top.position.set(0, 0, 45.8 - pz);
    this.pivot.add(top);
    model.add(this.pivot);
    this.root.add(model);
    // Its legs on down to the ground beside the road (the island's: the lava, the
    // floor under the deck)
    const { left } = this.frame();
    const legs: BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const across = side * LADLE_MODEL.legs * LADLE_SCALE;
      const ground = fx.host.heightAt(
        x + left[0] * across,
        y + left[1] * across
      );
      const drop = z - ground;
      if (drop > 1) {
        legs.push(
          colorBox(
            4 * LADLE_SCALE,
            4 * LADLE_SCALE,
            drop,
            RUST,
            0,
            across,
            -drop / 2
          ),
          colorBox(
            8 * LADLE_SCALE,
            6 * LADLE_SCALE,
            3,
            CRUST,
            0,
            across,
            -drop + 1.5
          )
        );
      }
    }
    if (legs.length > 0) {
      this.root.add(
        new Mesh(merge(legs), new MeshBasicMaterial({ vertexColors: true }))
      );
    }
    // Its shadow on the road, then its puddle (a band in the road's frame)
    this.shadowMaterial = mark(SHADOW);
    this.shadow = new Mesh(new PlaneGeometry(1, 1), this.shadowMaterial);
    this.shadow.visible = false;
    this.root.add(this.shadow);
    // (its warning's fence round it, glowing up from the road: seen edge on)
    this.fenceMaterial = glow(SHADOW);
    this.fenceMaterial.vertexColors = true;
    this.fence = new Mesh(fenceGeometry(), this.fenceMaterial);
    this.fence.scale.z = WARN_FENCE;
    this.fence.visible = false;
    this.shadow.add(this.fence);
    // The curtain of molten iron, from the lip to the band
    const geometry = new BufferGeometry();
    const attribute = new BufferAttribute(this.corners, 3);
    attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", attribute);
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.curtainMaterial = glow(LAVA);
    this.curtain = new Mesh(geometry, this.curtainMaterial);
    this.curtain.frustumCulled = false;
    this.curtain.visible = false;
    // (faded for a camera in it or near it: each camera's own, the others still see
    // it whole)
    this.curtain.onBeforeRender = (...args: unknown[]) => {
      this.fadeCurtain(args[2] as Camera);
    };
    this.root.add(this.curtain);
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[]) {
    const state = ladleState(this.trap, t);
    if (state.stage !== "pouring") {
      return;
    }
    const z = ladleBand(this.trap, state.side).z;
    for (const racer of racers) {
      if (
        inLadleBand(this.trap, state.side, racer.x, racer.y) &&
        onLevel(racer.h, z)
      ) {
        this.fx.host.hit(racer, now);
      }
    }
  }

  render(now: number, t: number) {
    const state = ladleState(this.trap, t);
    // (the pot: shivering as it warns, tipped as it pours)
    let shiver = 0;
    if (state.stage === "warning") {
      shiver = Math.sin(now / 32) * 0.035 * state.progress;
    } else if (state.stage === "pouring") {
      shiver = Math.sin(now / 55) * 0.012;
    }
    this.pivot.rotation.y = state.tilt * LADLE_TIPPED + shiver;
    this.mouth.opacity = this.mouthGlow(state, now);
    this.renderBand(state, now);
    this.renderCurtain(state, now);
  }

  threat(
    o: Point2,
    d: Point2,
    eta: Eta,
    t: number,
    h?: number
  ): TrapCrossing | null {
    const z = ladleBand(this.trap, 0).z;
    if (h !== undefined && Math.abs(h - z) > LEVEL_REACH) {
      return null;
    }
    const whole = rayLadleBand(this.trap, 0, o, d);
    if (!whole) {
      return null;
    }
    const spans = new Map(
      [-1, 0, 1].map((side) => [side, rayLadleBand(this.trap, side, o, d)])
    );
    return crossing(whole[0], whole[1], eta, t, (at) => {
      const state = ladleState(this.trap, at);
      return (
        (state.stage === "pouring" ||
          (state.stage === "tilting" && state.progress > 0.7)) &&
        !!spans.get(state.side)
      );
    });
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }

  private frame() {
    const a = (this.trap.angle * Math.PI) / 180;
    return {
      way: [Math.cos(a), Math.sin(a)] as Point2,
      left: [Math.sin(a), -Math.cos(a)] as Point2,
    };
  }

  private mouthGlow(state: LadleState, now: number): number {
    switch (state.stage) {
      case "warning": {
        return blink(now, state.progress)
          ? 0.25 + 0.6 * state.progress
          : 0.2 + 0.2 * state.progress;
      }
      case "tilting":
      case "pouring": {
        return 0.9;
      }
      case "righting": {
        return 0.9 - 0.6 * state.progress;
      }
      default: {
        return 0.25;
      }
    }
  }

  /** The band: its shadow as it warns, its puddle as it pours, cooling after */
  private renderBand(state: LadleState, now: number) {
    const band = ladleBand(this.trap, state.side);
    const width = band.left + band.right;
    this.shadow.position.set(
      (band.from + band.to) / 2,
      (band.left - band.right) / 2,
      band.z - this.trap.z + MARK_LIFT
    );
    // (wider as it warns: a band read from afar, edge on)
    const warning = state.stage === "warning" || state.stage === "tilting";
    const margin = warning ? WARN_MARGIN * 2 : 0;
    this.shadow.scale.set(band.to - band.from + margin, width + margin, 1);
    // (along the road's slope)
    this.shadow.rotation.y = -Math.atan(this.trap.grade ?? 0);
    const material = this.shadowMaterial;
    let fence = 0;
    switch (state.stage) {
      case "warning": {
        const on = blink(now, state.progress);
        material.color.copy(SHADOW).lerp(LAVA_HOT, on ? 0.45 : 0);
        material.opacity = (on ? 0.95 : 0.6) * Math.sqrt(state.progress);
        fence = (on ? 0.85 : 0.45) * state.progress;
        break;
      }
      case "tilting": {
        material.color.copy(SHADOW).lerp(LAVA_HOT, 0.45);
        material.opacity = 0.95;
        fence = 0.85;
        break;
      }
      case "pouring": {
        material.color
          .copy(LAVA_HOT)
          .lerp(LAVA, 0.5 + 0.5 * Math.sin(now / 90));
        material.opacity = 0.85;
        break;
      }
      case "righting": {
        material.color.copy(LAVA).lerp(CRUST, state.progress);
        material.opacity = 0.85 * (1 - state.progress);
        break;
      }
      default: {
        material.opacity = 0;
      }
    }
    this.shadow.visible = material.opacity > 0.01;
    this.fenceMaterial.opacity = fence;
    this.fence.visible = fence > 0.01;
  }

  /** The curtain's opacity for this camera: faded as it comes near it, inside it */
  private fadeCurtain(camera: Camera) {
    const sheet = this.sheet;
    const eye = this.root.worldToLocal(
      this.eye.setFromMatrixPosition(camera.matrixWorld)
    );
    const across = Math.max(0, Math.abs(eye.y - sheet.middle) - sheet.half);
    const up = Math.max(0, sheet.low - eye.z, eye.z - sheet.high);
    const distance = Math.hypot(eye.x - sheet.along, across, up);
    this.curtainMaterial.opacity = sheet.opacity * curtainFade(distance);
  }

  /** The curtain of molten iron from the lip down to the band, its splashes */
  private renderCurtain(state: LadleState, now: number) {
    const pouring =
      state.stage === "pouring" ||
      (state.stage === "tilting" && state.progress > 0.75) ||
      (state.stage === "righting" && state.progress < 0.25);
    this.curtain.visible = pouring;
    if (!pouring) {
      return;
    }
    const band = ladleBand(this.trap, state.side);
    const lip = ladleReach(state.tilt);
    const middle = (band.left - band.right) / 2;
    const width = band.left + band.right;
    // (narrow at the lip, the band's width on the road; thinning as it stops)
    const thin = state.stage === "righting" ? 1 - state.progress * 4 : 1;
    const top = Math.min(width, 34) * CURTAIN_LIP * thin;
    const bottom = width * 0.5 * CURTAIN_ROAD * Math.max(0.3, thin);
    const lipZ = lip.height;
    const roadZ = band.z - this.trap.z + MARK_LIFT;
    const along = (band.from + band.to) / 2;
    const c = this.corners;
    c.set([lip.along, middle * 0.4 - top, lipZ], 0);
    c.set([lip.along, middle * 0.4 + top, lipZ], 3);
    c.set([along, middle + bottom, roadZ], 6);
    c.set([along, middle - bottom, roadZ], 9);
    this.curtain.geometry.getAttribute("position").needsUpdate = true;
    const sheet = this.sheet;
    sheet.opacity = CURTAIN_OPACITY + CURTAIN_PULSE * Math.sin(now / 45);
    sheet.along = along;
    sheet.middle = middle;
    sheet.half = bottom;
    sheet.low = roadZ;
    sheet.high = lipZ;
    this.curtainMaterial.opacity = sheet.opacity;
    if (state.stage === "pouring" && now - this.splashAt > SPLASH_EVERY) {
      this.splashAt = now;
      // (a splash on the band, somewhere across it: the world's frame)
      const across = middle + (Math.random() - 0.5) * width * 0.9;
      const p = this.root.localToWorld(
        this.shadow.position.clone().set(along, across, roadZ + 1)
      );
      const a = Math.random() * Math.PI * 2;
      this.fx.puffs.puff(
        now,
        "fire",
        [p.x, p.y, p.z],
        [Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.03 + Math.random() * 0.02],
        1.6 + Math.random(),
        -0.0002,
        SPLASH_LIFE
      );
    }
  }
}

// ---- The spout ----

/** The jet's blobs of lava along its arc, its arc's height (world units) */
const JET_BLOBS = 10;
const JET_APEX = 26;
/** A blob's run along the arc (ms) */
const JET_RUN = 520;

/**
 * A vent by the road's edge (a crusted cone, its lava glowing): it bubbles, the
 * shadow of its lava on the road; it throws an arc of lava blobs over the road's edge
 * (one instanced mesh), its splash burning there
 */
class Spout implements Runner {
  private readonly root = new Group();
  private readonly ventGlow: MeshBasicMaterial;
  private readonly splash: Mesh;
  private readonly splashMaterial: MeshBasicMaterial;
  private readonly jet: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly ground: number;
  /** The vent's top over the ground under it */
  private readonly rise: number;
  private bubbleAt = 0;

  constructor(
    private readonly trap: SpoutTrap,
    private readonly fx: TrapFx
  ) {
    const [vx, vy] = trap.vent;
    const [tx, ty] = trap.to;
    this.ground = fx.host.heightAt(vx, vy);
    const cone = new LowPolyBuilder(() => 0, 23);
    const rise = Math.max(4, trap.z + 2 - this.ground);
    cone.prism(
      [vx, -vy, this.ground - 1],
      [vx, -vy, this.ground + rise],
      10,
      6,
      7,
      "#3a2420",
      "#ff6a1a"
    );
    cone.blob([vx, -vy, this.ground + rise], 5.2, 1.4, "#ffb03a", 0.2, true);
    const vent = cone.mesh();
    if (vent) {
      this.root.add(vent);
    }
    this.ventGlow = glow(LAVA_HOT);
    const halo = new Mesh(new CircleGeometry(9, 10), this.ventGlow);
    halo.position.set(vx, -vy, this.ground + rise + 0.6);
    this.root.add(halo);
    this.splashMaterial = mark(SHADOW);
    this.splash = new Mesh(
      new CircleGeometry(trap.radius, 14),
      this.splashMaterial
    );
    this.splash.position.set(tx, -ty, trap.z + MARK_LIFT);
    this.splash.visible = false;
    this.root.add(this.splash);
    const blob = new LowPolyBuilder(() => 0, 29);
    blob.blob([0, 0, 0], 3, 3, "#ffb03a", 0.3, true);
    const blobMesh = blob.mesh();
    this.jet = new InstancedMesh(
      blobMesh?.geometry ?? new BufferGeometry(),
      glow(new Color(1, 1, 1), 0.95),
      JET_BLOBS
    );
    (this.jet.material as MeshBasicMaterial).vertexColors = true;
    this.jet.frustumCulled = false;
    this.jet.visible = false;
    this.root.add(this.jet);
    this.rise = rise;
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[]) {
    if (!spoutState(this.trap, t).firing) {
      return;
    }
    const [tx, ty] = this.trap.to;
    for (const racer of racers) {
      if (
        Math.hypot(racer.x - tx, racer.y - ty) < this.trap.radius - 1 &&
        onLevel(racer.h, this.trap.z)
      ) {
        this.fx.host.hit(racer, now);
      }
    }
  }

  render(now: number, t: number) {
    const state = spoutState(this.trap, t);
    const [vx, vy] = this.trap.vent;
    const material = this.splashMaterial;
    if (state.firing) {
      this.ventGlow.opacity = 0.9;
      material.color.copy(LAVA_HOT).lerp(LAVA, 0.5 + 0.5 * Math.sin(now / 80));
      material.opacity = 0.9;
      this.renderJet(now);
    } else {
      this.jet.visible = false;
      const w = state.warning;
      this.ventGlow.opacity =
        w > 0 ? (blink(now, w) ? 0.3 + 0.6 * w : 0.25) : 0.2;
      material.color.copy(SHADOW);
      material.opacity =
        w > 0 ? (blink(now, w) ? 0.8 : 0.45) * Math.sqrt(w) : 0;
      // (bubbling as it comes)
      if (w > 0.3 && now - this.bubbleAt > 140 - 80 * w) {
        this.bubbleAt = now;
        this.fx.puffs.puff(
          now,
          "fire",
          [
            vx + (Math.random() - 0.5) * 6,
            -vy + (Math.random() - 0.5) * 6,
            this.ground + this.rise + 1,
          ],
          [0, 0, 0.02 + 0.03 * w],
          1 + Math.random(),
          -0.0002,
          500
        );
      }
    }
    this.splash.visible = material.opacity > 0.01;
  }

  threat(
    o: Point2,
    d: Point2,
    eta: Eta,
    t: number,
    h?: number
  ): TrapCrossing | null {
    if (h !== undefined && Math.abs(h - this.trap.z) > LEVEL_REACH) {
      return null;
    }
    const span = rayCircle(o, d, this.trap.to, this.trap.radius + 3);
    return span
      ? crossing(
          span[0],
          span[1],
          eta,
          t,
          (at) => spoutState(this.trap, at).firing
        )
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
  }

  /** The blobs along the arc from the vent to the road, running down it */
  private renderJet(now: number) {
    const [vx, vy] = this.trap.vent;
    const [tx, ty] = this.trap.to;
    const z0 = this.ground + this.rise;
    const z1 = this.trap.z + 1;
    for (let i = 0; i < JET_BLOBS; i++) {
      const u = (i / JET_BLOBS + now / JET_RUN) % 1;
      const s = 0.7 + 0.6 * Math.sin(u * Math.PI);
      this.matrix.makeScale(s, s, s);
      this.matrix.setPosition(
        vx + (tx - vx) * u,
        -(vy + (ty - vy) * u),
        z0 + (z1 - z0) * u + 4 * JET_APEX * u * (1 - u)
      );
      this.jet.setMatrixAt(i, this.matrix);
    }
    this.jet.instanceMatrix.needsUpdate = true;
    this.jet.visible = true;
    if (now - this.bubbleAt > SPLASH_EVERY) {
      this.bubbleAt = now;
      const a = Math.random() * Math.PI * 2;
      this.fx.puffs.puff(
        now,
        "fire",
        [tx, -ty, z1 + 1],
        [Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.03 + Math.random() * 0.02],
        1.4 + Math.random(),
        -0.0002,
        SPLASH_LIFE
      );
    }
  }
}

// ---- The bombs ----

/** A target's height is the track's this close to it (map px) */
const TARGET_NEAR = 40;
/** A bomb is dangerous this long either side of its landing (ms) */
const BOMB_DANGER = 220;
/** The chimney's smoke and fire puffs at most at once (a phone's budget) */
const BOMB_PUFFS = 60;

/**
 * The lake's chimney throwing bombs (world/volcano.ts: its bombs, their shadows
 * blinking where they fall, its smoke), its eruptions on the trap's rhythm (the race's
 * clock: the same for every kart, every race), not the volcano's own draw
 */
class Bombs implements Runner {
  private readonly volcano: Volcano;
  /** The last eruption played (its index) */
  private last = Number.NEGATIVE_INFINITY;
  private readonly points: [number, number, number][];

  constructor(
    private readonly trap: BombsTrap,
    private readonly fx: TrapFx
  ) {
    const [x, y] = trap.vent;
    this.points = [];
    for (let i = 0; i + 2 < trap.targets.length; i += 3) {
      this.points.push([
        trap.targets[i],
        trap.targets[i + 1],
        trap.targets[i + 2],
      ]);
    }
    this.volcano = new Volcano(
      fx.scene,
      {
        x,
        y,
        craterRadius: trap.mouth,
        lavaHeight: trap.top - 2,
        rimHeight: trap.top + 4,
        every: [trap.period, trap.period],
        bombs: trap.zones.length,
        targets: [],
      },
      {
        // (the track's height at a target: a deck's roadway, not the ground under it)
        heightAt: (px, py) => this.trackHeight(px, py),
        hit: (racer, now) => {
          if (onLevel(racer.h, this.trackHeight(racer.x, racer.y))) {
            fx.host.hit(racer, now);
          }
        },
      },
      { lake: false, puffs: BOMB_PUFFS, remote: true, bold: true }
    );
    // (its bombs, marks and puffs compiled with the traps (the island's warm-up),
    // hidden; let go with the volcano)
    fx.scene.add(...this.volcano.samples());
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const k = eruptionAt(this.trap, t);
    if (k < this.last) {
      // (the clock went back: a race started)
      this.last = k;
    }
    for (let e = Math.max(this.last + 1, k, 0); e <= k; e++) {
      this.volcano.play({
        at: now - (t - eruptionStart(this.trap, e)),
        targets: eruptionTargets(this.trap, e).map(([px, py]) => [px, py]),
      });
    }
    this.last = Math.max(this.last, k);
    this.volcano.tick(now, racers, player);
  }

  render(now: number) {
    this.volcano.render(now);
  }

  threat(
    o: Point2,
    d: Point2,
    eta: Eta,
    t: number,
    h?: number
  ): TrapCrossing | null {
    let found: TrapCrossing | null = null;
    const k = eruptionAt(this.trap, t);
    for (let e = Math.max(0, k - 1); e <= k + 1; e++) {
      const start = eruptionStart(this.trap, e);
      eruptionTargets(this.trap, e).forEach(([x, y, z], i) => {
        const land = start + i * BOMB_STAGGER + BOMB_FLIGHT;
        if (
          land < t - BOMB_DANGER ||
          land > t + BOMB_FLIGHT + 1000 ||
          (h !== undefined && Math.abs(h - z) > LEVEL_REACH)
        ) {
          return;
        }
        const span = rayCircle(o, d, [x, y], BOMB_BLAST + 3);
        if (!span) {
          return;
        }
        const crossed = crossing(
          span[0],
          span[1],
          eta,
          t,
          (at) => Math.abs(at - land) < BOMB_DANGER
        );
        if (
          crossed &&
          (!found ||
            (crossed.danger && !found.danger) ||
            (crossed.danger === found.danger && crossed.from < found.from))
        ) {
          found = crossed;
        }
      });
    }
    return found;
  }

  dispose() {
    this.volcano.dispose();
  }

  /** The track's height by a target (the ground elsewhere) */
  private trackHeight(x: number, y: number): number {
    let best = TARGET_NEAR;
    let z: number | null = null;
    for (const [px, py, pz] of this.points) {
      const distance = Math.hypot(px - x, py - y);
      if (distance < best) {
        best = distance;
        z = pz;
      }
    }
    return z ?? this.fx.host.heightAt(x, y);
  }
}
