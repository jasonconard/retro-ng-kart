import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  NormalBlending,
  Object3D,
  RepeatWrapping,
  RingGeometry,
  Vector3,
} from "three";
import { Racer } from "../models/racer";
import { LowPolyBuilder } from "./lowpoly";

/**
 * A volcano: its crater's lava lake, the smoke going up, and now and then an eruption:
 * lava bombs flying out and falling on the track (their shadow tells where), spinning
 * out the karts they land next to.
 */
export interface CircuitVolcano {
  /** The crater's middle (map pixels) */
  x: number;
  y: number;
  /** The lava lake's radius (map pixels) and height (world units) */
  craterRadius: number;
  lavaHeight: number;
  /** Where the smoke and the bombs come out (world units) */
  rimHeight: number;
  /** Time between two eruptions (ms): from, to */
  every: [number, number];
  /** Bombs of an eruption */
  bombs: number;
  /** Where they may fall: points of the track (map pixels) */
  targets: [number, number][];
}

/** An eruption: when it starts (ms), where its bombs fall one after the other (map px) */
export interface Eruption {
  at: number;
  targets: [number, number][];
}

export interface VolcanoHost {
  heightAt(x: number, y: number): number;
  /** A bomb landed next to the kart */
  hit(racer: Racer, now: number): void;
  /** An eruption drawn here (a race together's host: told to the others) */
  erupted?(eruption: Eruption): void;
}

/**
 * How the volcano is drawn where it stands: its own lava lake or not (the island's
 * crater has its own lava: hub/race), the bombs' marks laid on a relief (tilted to
 * the slope under them, drawn over its low-poly faces), the smoke and fire puffs at
 * most at once (a phone's budget)
 */
export interface VolcanoOptions {
  lake?: boolean;
  relief?: boolean;
  puffs?: number;
  /**
   * Its eruptions come from elsewhere (a race together's guest: `play`), none drawn
   * here
   */
  remote?: boolean;
  /** An eruption drawn starts this long after (ms: the others told in time) */
  lead?: number;
  /**
   * The bombs' marks big from their launch, pulsing, shrinking onto their blast as
   * they come (Lava Works' chimney: read from a low camera on a busy track), not
   * growing from a dot
   */
  bold?: boolean;
}

/** A bomb's flight, the time between two of an eruption (ms), its blast's reach (px) */
export const BOMB_FLIGHT = 2600;
export const BOMB_STAGGER = 260;
const BOMB_APEX = 150;
export const BOMB_BLAST = 17;
/** Above the ground, a kart is out of reach (jumping over) */
const BOMB_REACH_HEIGHT = 7;
/** Share of the bombs aimed near the player (when on the volcano) */
const BOMBS_AT_PLAYER = 0.5;
const PLAYER_AIM_RANGE = 260;
const MARKER_RADIUS = 15;
/** A bold mark's size at the launch, at the landing; its pulse (share, ms) */
const BOLD_FROM = 1.4;
const BOLD_PULSE = 0.12;
const BOLD_BEAT = 110;
const BLAST_TIME = 450;
const SMOKE_PUFFS = 18;
const SMOKE_EVERY = 280;
const SMOKE_LIFE = 5200;
const TRAIL_LIFE = 700;
const DEBRIS = 7;
const RUMBLE_TIME = 1400;
/** On a relief: the slope measured this far each way (px), the mark lifted off it */
const RELIEF_REACH = 6;
const RELIEF_LIFT = 1;
const UP = new Vector3(0, 0, 1);
const LAVA_PALETTE = ["#7a1606", "#b8300a", "#e85a10", "#ff9a26", "#ffd25a"];

interface Bomb {
  launch: number;
  from: [number, number, number];
  to: [number, number, number];
  mesh: Mesh;
  marker: Mesh;
  landed: boolean;
  trailAt: number;
}

interface Puff {
  mesh: Mesh;
  material: MeshBasicMaterial;
  born: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  grow: number;
}

export class Volcano {
  private readonly lava: Mesh | null = null;
  private readonly lavaTexture: CanvasTexture | null = null;
  private readonly relief: boolean;
  private readonly maxPuffs: number;
  private readonly remote: boolean;
  private readonly bold: boolean;
  private readonly lead: number;
  /** The eruptions drawn or heard of, not started yet */
  private readonly pending: Eruption[] = [];
  private readonly bombGeometry: BufferGeometry;
  private readonly puffGeometry: BufferGeometry;
  private readonly fireGeometry: BufferGeometry;
  private readonly bombs: Bomb[] = [];
  private readonly puffs: Puff[] = [];
  /** A bomb, its marks, a puff of each kind, made to be compiled (samples) */
  private readonly sampleMeshes: Mesh[] = [];
  private nextEruption = -1;
  private lastSmoke = 0;
  private rumbleUntil = -1;
  private impactAt = -1;
  private impactX = 0;
  private impactY = 0;

  constructor(
    private readonly scene: Object3D,
    private readonly config: CircuitVolcano,
    private readonly host: VolcanoHost,
    options: VolcanoOptions = {}
  ) {
    this.relief = options.relief ?? false;
    this.maxPuffs = options.puffs ?? SMOKE_PUFFS * 10;
    this.remote = options.remote ?? false;
    this.bold = options.bold ?? false;
    this.lead = options.lead ?? 0;
    if (options.lake ?? true) {
      // The lava lake: a low-poly disc, its texture flowing
      this.lavaTexture = Volcano.lavaTexture();
      this.lava = new Mesh(
        new CircleGeometry(config.craterRadius, 14),
        new MeshBasicMaterial({ map: this.lavaTexture })
      );
      this.lava.position.set(config.x, -config.y, config.lavaHeight);
      this.scene.add(this.lava);
    }

    // A bomb: a dark rock, burning through
    const bomb = new LowPolyBuilder(() => 0, 3);
    bomb.blob([0, 0, 0], 6.5, 6.5, "#3a2a26", 0.3);
    bomb.blob([0.8, 0.5, 0.4], 5.6, 5.6, "#ff7a1a", 0.35, true);
    this.bombGeometry = bomb.mesh()?.geometry ?? new BufferGeometry();
    const puff = new LowPolyBuilder(() => 0, 5);
    puff.blob([0, 0, 0], 1, 1, "#8a8590", 0.2);
    this.puffGeometry = puff.mesh()?.geometry ?? new BufferGeometry();
    const fire = new LowPolyBuilder(() => 0, 9);
    fire.blob([0, 0, 0], 1, 1, "#ffb040", 0.25, true);
    this.fireGeometry = fire.mesh()?.geometry ?? new BufferGeometry();
  }

  /** Physics step: eruptions start, the bombs land (and hit) */
  tick(now: number, racers: Racer[], player: Racer) {
    if (!this.remote) {
      if (this.nextEruption < 0) {
        this.nextEruption = now + this.delay();
      }
      if (now >= this.nextEruption) {
        const eruption = { at: now + this.lead, targets: this.draw(player) };
        this.host.erupted?.(eruption);
        this.pending.push(eruption);
        this.erupts(now);
        this.nextEruption = now + this.delay();
      }
    }
    this.erupts(now);
    for (const bomb of this.bombs) {
      if (!bomb.landed && now >= bomb.launch + BOMB_FLIGHT) {
        bomb.landed = true;
        this.land(bomb, now, racers);
      }
    }
  }

  /**
   * An eruption heard of (a race together's guest: the host's), started when its
   * time comes (late: its bombs already landed left out)
   */
  play(eruption: Eruption) {
    this.pending.push(eruption);
  }

  /** Every frame: the lava flows, the smoke rises, the bombs fly */
  render(now: number) {
    this.lavaTexture?.offset.set((now / 9000) % 1, (now / 13_000) % 1);

    // Smoke out of the crater, more during an eruption
    const every = now < this.rumbleUntil ? SMOKE_EVERY / 3 : SMOKE_EVERY;
    if (now - this.lastSmoke > every) {
      this.lastSmoke = now;
      this.smoke(now);
    }

    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      const t = (now - bomb.launch) / BOMB_FLIGHT;
      if (t < 0) {
        bomb.mesh.visible = false;
        bomb.marker.visible = false;
        continue;
      }
      if (bomb.landed) {
        this.removeBomb(bomb);
        this.bombs.splice(i, 1);
        continue;
      }
      const [x0, y0, z0] = bomb.from;
      const [x1, y1, z1] = bomb.to;
      bomb.mesh.visible = true;
      bomb.mesh.position.set(
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t,
        z0 + (z1 - z0) * t + 4 * BOMB_APEX * t * (1 - t)
      );
      bomb.mesh.rotation.set(now / 160, now / 230, 0);
      // The shadow on the ground grows and blinks faster as it comes
      bomb.marker.visible = true;
      const size = this.bold
        ? (BOLD_FROM + (1 - BOLD_FROM) * t) *
          (1 + BOLD_PULSE * Math.sin(now / (BOLD_BEAT * (1 - 0.5 * t))))
        : 0.25 + 0.75 * t;
      bomb.marker.scale.set(size, size, 1);
      const on = Math.sin(now / (60 + 140 * (1 - t))) > 0;
      // (a bold mark brighter)
      const [high, low] = this.bold ? [0.95, 0.6] : [0.75, 0.35];
      (bomb.marker.material as MeshBasicMaterial).opacity = on ? high : low;
      if (now - bomb.trailAt > 45) {
        bomb.trailAt = now;
        const p = bomb.mesh.position;
        this.puff(
          now,
          p.x,
          p.y,
          p.z,
          0,
          0,
          0.004,
          3.4,
          0.003,
          TRAIL_LIFE,
          true
        );
      }
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i];
      const age = now - puff.born;
      if (age > puff.life) {
        this.scene.remove(puff.mesh);
        puff.material.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      const t = age / puff.life;
      puff.mesh.position.set(
        puff.x + puff.vx * age,
        puff.y + puff.vy * age,
        puff.z + puff.vz * age - (puff.grow < 0 ? 0.000_04 * age * age : 0)
      );
      const size = Math.max(0.1, puff.size + Math.abs(puff.grow) * age);
      puff.mesh.scale.setScalar(size);
      puff.mesh.rotation.z = age / 900;
      const fadeIn = t < 0.1 ? t * 10 : 1;
      puff.material.opacity = Math.min(0.8, (1 - t) * 1.2) * fadeIn;
    }
  }

  /** The game paused `waited` ms: every clock moved on by it */
  shift(waited: number) {
    if (this.nextEruption >= 0) {
      this.nextEruption += waited;
    }
    this.lastSmoke += waited;
    this.rumbleUntil += waited;
    this.impactAt += waited;
    for (const eruption of this.pending) {
      eruption.at += waited;
    }
    for (const bomb of this.bombs) {
      bomb.launch += waited;
      bomb.trailAt += waited;
    }
    for (const puff of this.puffs) {
      puff.born += waited;
    }
  }

  /** Camera shake (world units): the rumble of an eruption, a bomb landing close */
  shake(now: number, x: number, y: number): number {
    let amount = 0;
    if (now < this.rumbleUntil) {
      amount = 0.35 * ((this.rumbleUntil - now) / RUMBLE_TIME);
    }
    const since = now - this.impactAt;
    if (since >= 0 && since < 400) {
      const distance = Math.hypot(this.impactX - x, this.impactY - y);
      const near = Math.max(0, 1 - distance / 220);
      amount += 1.4 * near * (1 - since / 400);
    }
    return amount;
  }

  dispose() {
    for (const bomb of this.bombs) {
      this.removeBomb(bomb);
    }
    this.bombs.length = 0;
    this.pending.length = 0;
    for (const puff of this.puffs) {
      this.scene.remove(puff.mesh);
      puff.material.dispose();
    }
    if (this.lava) {
      this.scene.remove(this.lava);
      this.lava.geometry.dispose();
      (this.lava.material as MeshBasicMaterial).dispose();
    }
    this.lavaTexture?.dispose();
    Volcano.disposeMeshes(this.sampleMeshes, [
      this.bombGeometry,
      this.puffGeometry,
      this.fireGeometry,
    ]);
    this.sampleMeshes.length = 0;
    this.bombGeometry.dispose();
    this.puffGeometry.dispose();
    this.fireGeometry.dispose();
  }

  // ----

  /** A bomb taken off the scene, its marks' materials let go (its shadow's too) */
  private removeBomb(bomb: Bomb) {
    this.scene.remove(bomb.mesh, bomb.marker);
    (bomb.mesh.material as MeshBasicMaterial).dispose();
    bomb.marker.traverse((mark) => {
      if (mark instanceof Mesh) {
        (mark.material as MeshBasicMaterial).dispose();
        mark.geometry.dispose();
      }
    });
  }

  private delay(): number {
    const [from, to] = this.config.every;
    return from + Math.random() * (to - from);
  }

  /** The eruptions whose time has come: started */
  private erupts(now: number) {
    for (let i = 0; i < this.pending.length;) {
      const eruption = this.pending[i];
      if (eruption.at <= now) {
        this.pending.splice(i, 1);
        this.erupt(eruption, now);
      } else {
        i++;
      }
    }
  }

  /** Where an eruption's bombs fall: half of them near the player (when on the volcano) */
  private draw(player: Racer): [number, number][] {
    const { targets } = this.config;
    const drawn: [number, number][] = [];
    if (targets.length === 0) {
      return drawn;
    }
    const near = targets.filter(
      ([x, y]) => Math.hypot(x - player.x, y - player.y) < PLAYER_AIM_RANGE
    );
    const used = new Set<number>();
    for (let i = 0; i < this.config.bombs; i++) {
      const pool =
        near.length > 0 && Math.random() < BOMBS_AT_PLAYER ? near : targets;
      let target = pool[Math.floor(Math.random() * pool.length)];
      // (not twice the same spot)
      for (
        let tries = 0;
        tries < 6 && used.has(targets.indexOf(target));
        tries++
      ) {
        target = pool[Math.floor(Math.random() * pool.length)];
      }
      used.add(targets.indexOf(target));
      drawn.push([target[0], target[1]]);
    }
    return drawn;
  }

  private erupt({ at, targets }: Eruption, now: number) {
    this.rumbleUntil = at + RUMBLE_TIME;
    if (targets.length === 0) {
      return;
    }
    targets.forEach(([x, y], i) => {
      const launch = at + i * BOMB_STAGGER;
      // (heard of too late: landed already)
      if (launch + BOMB_FLIGHT > now) {
        this.launch(launch, x, y);
      }
    });
    // A burst of fire out of the crater
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.01 + Math.random() * 0.02;
      this.puff(
        at,
        this.config.x,
        -this.config.y,
        this.config.rimHeight,
        Math.cos(a) * v,
        Math.sin(a) * v,
        0.03 + Math.random() * 0.03,
        4 + Math.random() * 3,
        0.003,
        1400,
        true
      );
    }
  }

  private launch(at: number, x: number, y: number) {
    const ground = this.host.heightAt(x, y);
    const mesh = this.bombMesh();
    mesh.visible = false;
    // (a dark shadow, a red ring around it)
    const marker = this.markerMesh();
    marker.position.set(x, -y, ground + 1.6);
    if (this.relief) {
      // (tilted to the slope under it; world y is the map's -y)
      const r = RELIEF_REACH;
      const at = (px: number, py: number) => this.host.heightAt(px, py);
      const normal = new Vector3(
        (at(x - r, y) - at(x + r, y)) / (2 * r),
        (at(x, y + r) - at(x, y - r)) / (2 * r),
        1
      ).normalize();
      marker.quaternion.setFromUnitVectors(UP, normal);
      marker.position.set(x, -y, ground).addScaledVector(normal, RELIEF_LIFT);
    }
    marker.visible = false;
    this.scene.add(mesh, marker);
    this.bombs.push({
      launch: at,
      from: [this.config.x, -this.config.y, this.config.rimHeight],
      to: [x, -y, ground + 2],
      mesh,
      marker,
      landed: false,
      trailAt: 0,
    });
  }

  private land(bomb: Bomb, now: number, racers: Racer[]) {
    const [x, y, z] = bomb.to;
    this.impactAt = now;
    this.impactX = x;
    this.impactY = -y;
    // The blast, and rocks flying out
    this.puff(now, x, y, z + 2, 0, 0, 0.004, 3, 0.04, BLAST_TIME, true);
    for (let i = 0; i < DEBRIS; i++) {
      const a = (i / DEBRIS) * Math.PI * 2 + Math.random();
      const v = 0.02 + Math.random() * 0.03;
      this.puff(
        now,
        x,
        y,
        z + 2,
        Math.cos(a) * v,
        Math.sin(a) * v,
        0.03 + Math.random() * 0.03,
        1 + Math.random(),
        -0.0002,
        900,
        true
      );
    }
    this.puff(now, x, y, z + 3, 0, 0, 0.006, 5, 0.006, 1600, false);
    for (const racer of racers) {
      const close = Math.hypot(racer.x - x, racer.y + y) < BOMB_BLAST;
      const low =
        racer.h - this.host.heightAt(racer.x, racer.y) < BOMB_REACH_HEIGHT;
      if (close && low && racer.fallStart < 0) {
        this.host.hit(racer, now);
      }
    }
  }

  private smoke(now: number) {
    if (this.puffs.length > 120) {
      return;
    }
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * this.config.craterRadius * 0.6;
    this.puff(
      now,
      this.config.x + Math.cos(a) * d,
      -this.config.y + Math.sin(a) * d,
      this.config.lavaHeight + 4,
      0.004 + Math.random() * 0.003,
      0.002,
      0.022 + Math.random() * 0.01,
      5 + Math.random() * 4,
      0.004,
      SMOKE_LIFE,
      false
    );
  }

  /**
   * A puff of smoke or fire (flat-shaded ball): moving (units per ms), growing (or
   * falling, a negative growth: debris), fading
   */
  private puff(
    now: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    grow: number,
    life: number,
    fire: boolean
  ) {
    if (this.puffs.length > this.maxPuffs) {
      return;
    }
    const mesh = this.puffMesh(fire);
    const material = mesh.material as MeshBasicMaterial;
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    this.scene.add(mesh);
    this.puffs.push({
      mesh,
      material,
      born: now,
      life,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      size,
      grow,
    });
  }

  /**
   * One bomb with its marks, one puff of each kind, hidden, not in the scene: to be
   * compiled with it (the island's traps' warm-up: traps.ts), not at the first
   * eruption, a hitch. Let go with the volcano.
   */
  samples(): Mesh[] {
    if (this.sampleMeshes.length === 0) {
      for (const sample of [
        this.bombMesh(),
        this.markerMesh(),
        this.puffMesh(false),
        this.puffMesh(true),
      ]) {
        sample.visible = false;
        this.sampleMeshes.push(sample);
      }
    }
    return this.sampleMeshes;
  }

  /**
   * The scene's layer on a new mesh (and its children): a group still waiting for
   * its shaders (the island's warm-up: hub.service.ts warm) hides what comes in it too
   */
  private layered<T extends Mesh>(mesh: T): T {
    const mask = this.scene.layers.mask;
    mesh.traverse((child) => {
      child.layers.mask = mask;
    });
    return mesh;
  }

  /** A bomb: a dark rock burning through */
  private bombMesh(): Mesh {
    return this.layered(
      new Mesh(this.bombGeometry, new MeshBasicMaterial({ vertexColors: true }))
    );
  }

  /** A puff of smoke or fire, its own material (it fades) */
  private puffMesh(fire: boolean): Mesh {
    return this.layered(
      new Mesh(
        fire ? this.fireGeometry : this.puffGeometry,
        new MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: fire ? AdditiveBlending : NormalBlending,
        })
      )
    );
  }

  /** Where a bomb falls: a red ring (a bold mark's thicker), a dark shadow in it */
  private markerMesh(): Mesh {
    const marker = new Mesh(
      new RingGeometry(
        MARKER_RADIUS * (this.bold ? 0.7 : 0.82),
        MARKER_RADIUS,
        20
      ),
      new MeshBasicMaterial({
        color: 0xff_30_10,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        ...this.reliefOffset(),
      })
    );
    const shadow = new Mesh(
      new CircleGeometry(MARKER_RADIUS * 0.8, 14),
      new MeshBasicMaterial({
        color: 0x00_00_00,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        ...this.reliefOffset(),
      })
    );
    marker.add(shadow);
    return this.layered(marker);
  }

  /** Meshes and their own materials and geometries let go (their children too) */
  private static disposeMeshes(
    meshes: readonly Mesh[],
    keep: BufferGeometry[]
  ) {
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.traverse((child) => {
        if (child instanceof Mesh) {
          (child.material as MeshBasicMaterial).dispose();
          if (!keep.includes(child.geometry)) {
            child.geometry.dispose();
          }
        }
      });
    }
  }

  /** On a relief: the marks drawn over its low-poly faces */
  private reliefOffset() {
    return this.relief
      ? { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }
      : {};
  }

  /** Lava, pixel art: blobs of its colors, tiling */
  private static lavaTexture(): CanvasTexture {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = LAVA_PALETTE[1];
      ctx.fillRect(0, 0, size, size);
      for (let layer = 2; layer < LAVA_PALETTE.length; layer++) {
        ctx.fillStyle = LAVA_PALETTE[layer];
        const count = 26 - layer * 4;
        for (let i = 0; i < count; i++) {
          const cx = Math.floor(Math.random() * size);
          const cy = Math.floor(Math.random() * size);
          const r = Math.max(
            1,
            Math.floor((6 - layer) * (0.6 + Math.random()))
          );
          // (wrapped: the texture tiles)
          for (const ox of [-size, 0, size]) {
            for (const oy of [-size, 0, size]) {
              ctx.beginPath();
              ctx.ellipse(cx + ox, cy + oy, r * 1.6, r, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      ctx.fillStyle = LAVA_PALETTE[0];
      for (let i = 0; i < 40; i++) {
        ctx.fillRect(
          Math.floor(Math.random() * size),
          Math.floor(Math.random() * size),
          2,
          1
        );
      }
    }
    const texture = new CanvasTexture(canvas);
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(3, 3);
    return texture;
  }
}
