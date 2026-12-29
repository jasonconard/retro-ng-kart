import { type Tilt, easeTilt } from "./kart-tilt";
import {
  CanvasTexture,
  Color,
  LinearFilter,
  Object3D,
  PerspectiveCamera,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import { firstValueFrom } from "rxjs";
import { Driver } from "../models/driver";
import {
  DriftFire,
  Racer,
  RacerStatus,
  RotateDirection,
} from "../models/racer";
import { opponentDriftPic, viewPic } from "../models/racer";
import { ROAM_CLASS } from "../models/rules";
import { gridRacer } from "../race/starting-grid";
import { kartMass } from "../race/kart-bumps";
import { bumpTaken, driftCharge, shadesAt, shockTaken } from "../race/talents";
import { RacerService } from "../services/racer.service";
import { normalizeAngle } from "../ai/ai-driver";
import { KartBuffer, KartSample } from "../multi/kart-buffer";
import { KART_FLAGS, KartLook } from "../multi/multi-protocol";
import { RemotePlayer } from "../multi/multi-session";
import { EMOTE_TIME, Emote } from "../multi/emotes";
import { EmoteShown } from "../multi/multi.service";
import { Kart3dLook } from "../kart3d/kart3d";
import { DriftFx } from "../kart3d/drift-fx";
import { DRIFT_BLUE_TIME, DRIFT_RED_TIME } from "../models/racer";
import { HubKart3d, SPRITE_BACK } from "./hub-kart3d";
import { easeSize } from "./progression/kart-shrink";

/** The sprite's view turn when leaning fully (deg, as the hub draws the player's) */
const LEAN_ANGLE = 45;
/** Above this view turn (deg): a spin or a trick, shown whole */
const SPIN_TURN = 60;

/**
 * The other players' karts on the island (an online party): their driver's sprite
 * as the race's opponents are drawn, where their states say
 * (KartBuffer: a little in the past, smooth), their pseudo over them (a crown for the
 * host; « hors ligne » while the host is tried again), their emote a moment in a
 * bubble over it (this player's own over its kart too). Hidden while they race or
 * pause long. Each one pushes the player's kart away softly (`push`, computed here
 * only: the other does the same on its side). 3 sprites, 3 labels and 4 bubbles at
 * most: a few draw calls; the bubbles' textures made once per emote.
 */

/** The label's canvas (px) and its height in the scene near the camera (world units) */
const LABEL_W = 256;
const LABEL_H = 64;
const LABEL_HEIGHT = 1.9;
/** ...never smaller on screen than at this distance, nor drawn beyond that one */
const LABEL_NEAR = 50;
const LABEL_FAR = 1600;
/** Over the kart's foot (world units) */
const LABEL_LIFT = 6.5;
/** The emote's bubble: its canvas (px), its height near the camera (world units) */
const BUBBLE_PX = 128;
const BUBBLE_HEIGHT = 2.6;
/** ...its pop (ms) as it shows, its fading at the end (ms) */
const BUBBLE_POP = 180;
const BUBBLE_FADE = 300;
/** The kart's sprite is never darker than this (night) */
const MIN_KART_LIGHT = 0.32;
/** The soft bump: two karts closer than this (px) are pushed apart... */
const BUMP_RADIUS = 6;
/** ...by this share of the overlap each step, when within this height (px) */
const BUMP_PUSH = 0.35;
const BUMP_HEIGHT = 6;
/** ...and slowed by this factor driving into the other */
const BUMP_SLOW = 0.96;

interface RemoteKart {
  player: RemotePlayer;
  racer: Racer;
  /** Its look as loaded (a new one: loaded again) */
  lookKey: string;
  loaded: boolean;
  label: Sprite;
  labelKey: string;
  /** Its emote's bubble (its material: the emote's, shared) */
  bubble: Sprite;
  /** Its kart in 3D (its garage's look) over the sprite */
  kart3d: HubKart3d;
  /** Since when it drifts (ms; -1: not): its fire, as the races time it */
  driftSince: number;
  /** Where it is drawn now (valid: shown) */
  at: KartSample;
  shown: boolean;
  /** Its tilt on the ground as shown */
  tilt: Tilt;
  /** Ses hélices (progression/flight.ts : 0 rangées … 1 lancées) */
  rotors: number;
  /** Its size as shown (progression/shrink.ts) */
  size: number;
}

/**
 * What the kart is rebuilt for when it changes: all that is seen of it. A new field of
 * the look counts by itself; one missing or put out reads the same.
 */
export function lookKey(look: KartLook): string {
  return JSON.stringify(
    Object.entries(look)
      .filter(([, value]) => value !== undefined && value !== false)
      .sort(([a], [b]) => a.localeCompare(b))
  );
}

/** The label: a dark pill, the pseudo (a crown first for the host), its colour's edge */
function drawLabel(
  name: string,
  host: boolean,
  color: string,
  offline = false
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const g = canvas.getContext("2d");
  if (!g) {
    return canvas;
  }
  const shown = host ? `♛ ${name}` : name;
  const text = offline ? `${name} · hors ligne` : shown;
  g.font = `700 ${offline ? 24 : 30}px 'Space Grotesk', system-ui, sans-serif`;
  const width = Math.min(LABEL_W - 8, g.measureText(text).width + 36);
  const x = (LABEL_W - width) / 2;
  g.globalAlpha = offline ? 0.7 : 1;
  g.beginPath();
  g.roundRect(x, 8, width, LABEL_H - 16, 22);
  g.fillStyle = "rgba(10, 10, 18, 0.82)";
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = offline ? "#8a8696" : color;
  g.stroke();
  const ink = host ? "#ffc83d" : "#f5f2fa";
  g.fillStyle = offline ? "#c9c5d3" : ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, LABEL_W / 2, LABEL_H / 2 + 1, LABEL_W - 40);
  return canvas;
}

/** An emote's bubble: a white disc, its emoji (the system's) */
function drawBubble(emote: Emote): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = BUBBLE_PX;
  canvas.height = BUBBLE_PX;
  const g = canvas.getContext("2d");
  if (!g) {
    return canvas;
  }
  const c = BUBBLE_PX / 2;
  g.beginPath();
  g.arc(c, c, c - 6, 0, Math.PI * 2);
  g.fillStyle = "#fbfaff";
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = "rgba(20, 12, 30, 0.35)";
  g.stroke();
  g.font =
    "64px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(emote.icon, c, c + 4);
  return canvas;
}

/** A bubble's size at `age` (ms): a pop, then still, then shrinking away */
function bubbleScale(age: number): number {
  if (age < BUBBLE_POP) {
    const k = age / BUBBLE_POP;
    return 0.4 + 0.75 * k - 0.15 * k * k;
  }
  const left = EMOTE_TIME - age;
  return left < BUBBLE_FADE ? Math.max(0, left / BUBBLE_FADE) : 1;
}

export class HubRemoteKarts {
  private readonly karts = new Map<string, RemoteKart>();
  private readonly color = new Color();
  /** The bubbles' materials, one per emote (made at its first showing) */
  private readonly bubbles = new Map<string, SpriteMaterial>();
  /** This player's own bubble */
  private readonly own: Sprite;
  private readonly spot = new Vector3();
  /** The last frame drawn (the 3D karts' animation step) */
  private lastNow = 0;

  constructor(
    private readonly scene: Scene,
    private readonly racers: RacerService,
    /** A player's driver as it looks */
    private readonly driverOf: (look: KartLook) => Driver,
    /** A player's states */
    private readonly buffer: (id: string) => KartBuffer | undefined,
    private readonly colorOf: (id: string) => string,
    /** A player's emote now (null: none) */
    private readonly emoteOf: (id: string, now: number) => EmoteShown | null,
    /** A player's kart in 3D from its look (none: its sprite) */
    private readonly lookOf?: (look: KartLook) => Kart3dLook,
    /** The scene's drift smoke and sparks (none yet: no smoke) */
    private readonly driftFx?: () => DriftFx | null,
    /** Un kart en (x, y) est sur l'eau : le sien est amphibie, ses bouées sorties */
    private readonly afloat?: (x: number, y: number) => boolean,
    /** A kart climbing at (x, y, z): its object laid on the marked wall there */
    private readonly onWall?: (
      obj: Object3D,
      x: number,
      y: number,
      z: number
    ) => void,
    /** The ground's slope under a kart there (null: level) */
    private readonly slopeAt?: (
      x: number,
      y: number,
      z: number,
      rotation: number,
      flags: number
    ) => Tilt | null
  ) {
    this.own = new Sprite();
    this.own.visible = false;
    this.own.renderOrder = 11;
    this.scene.add(this.own);
  }

  /** The other players' karts shown (their engines heard) */
  kartRacers(): Racer[] {
    return [...this.karts.values()].filter((k) => k.shown).map((k) => k.racer);
  }

  /** The players now: karts added, changed (driver, vehicle) or removed */
  sync(players: readonly RemotePlayer[]) {
    for (const [id, kart] of this.karts) {
      if (!players.some((player) => player.id === id)) {
        this.remove(kart);
        this.karts.delete(id);
      }
    }
    for (const player of players) {
      const kart = this.karts.get(player.id);
      if (!kart) {
        this.add(player);
        continue;
      }
      kart.player = player;
      if (kart.lookKey !== lookKey(player.look)) {
        this.remove(kart);
        this.karts.delete(player.id);
        this.add(player);
        continue;
      }
      const labelKey = HubRemoteKarts.labelKey(player, this.colorOf(player.id));
      if (kart.labelKey !== labelKey) {
        this.paintLabel(kart);
      }
    }
  }

  /**
   * Every kart where it is now: its sprite turned to the camera (its view by its
   * angle to the camera's), lit as the player's, its label over it
   */
  render(
    now: number,
    cameraRotation: number,
    camera: PerspectiveCamera,
    light: Color,
    ticks: number,
    hidden: boolean
  ) {
    const facing = ((cameraRotation - 180) * Math.PI) / 180;
    this.color.setRGB(
      Math.min(1, Math.max(MIN_KART_LIGHT, light.r * 1.05)),
      Math.min(1, Math.max(MIN_KART_LIGHT, light.g * 1.05)),
      Math.min(1, Math.max(MIN_KART_LIGHT, light.b * 1.05))
    );
    const dt = Math.min(0.1, Math.max(0, now - this.lastNow) / 1000);
    this.lastNow = now;
    for (const kart of this.karts.values()) {
      const obj = kart.racer.design?.obj;
      const buffer = this.buffer(kart.player.id);
      const present =
        !hidden &&
        kart.loaded &&
        !!obj &&
        kart.player.presence === "island" &&
        !!buffer?.sample(now, kart.at) &&
        (kart.at.flags & KART_FLAGS.hidden) === 0;
      kart.shown = present;
      if (obj) {
        obj.visible = present;
      }
      kart.label.visible = false;
      kart.bubble.visible = false;
      if (!present) {
        continue;
      }
      const { racer, at } = kart;
      racer.x = racer.prevX = at.x;
      racer.y = racer.prevY = at.y;
      racer.rotation = racer.prevRotation = at.rotation;
      racer.speed = at.speed;
      obj.position.set(at.x, -at.y, at.z + racer.zBeforeJump);
      obj.quaternion.identity();
      racer.design.material.color.copy(this.color);
      racer.design.plane.rotation.set(Math.PI / 2, facing, 0);
      const drift = at.flags & (KART_FLAGS.driftLeft | KART_FLAGS.driftRight);
      racer.status = drift ? RacerStatus.drifting : RacerStatus.normal;
      if (at.flags & KART_FLAGS.driftLeft) {
        racer.driftDirection = RotateDirection.left;
      } else if (at.flags & KART_FLAGS.driftRight) {
        racer.driftDirection = RotateDirection.right;
      } else {
        racer.driftDirection = RotateDirection.front;
      }
      const relative = normalizeAngle(at.rotation + at.turn - cameraRotation);
      this.racers.updateRacerPic(
        racer,
        opponentDriftPic(racer, relative, now, DriftFire.none, ticks) ??
          viewPic(relative, racer.driver.turntable)
      );
      // Its 3D kart: turned as the player's own is (less than the sprite's view
      // when steering, a spin or a trick whole), its wheels at its speed
      racer.speed = at.speed;
      const lean =
        (at.flags & KART_FLAGS.barrel) === 0
          ? Math.max(-1, Math.min(1, at.turn / LEAN_ANGLE))
          : 0;
      const barrel = (at.flags & KART_FLAGS.barrel) !== 0;
      let turn = 0;
      if (!barrel) {
        turn =
          Math.abs(at.turn) > SPIN_TURN
            ? at.turn
            : at.turn * (drift ? 0.65 : 0.2);
      }
      const spread = (at.flags & KART_FLAGS.fly) === 0 ? -dt : dt;
      kart.rotors = Math.min(1, Math.max(0, kart.rotors + spread * 2.4));
      let side = 0;
      if (at.flags & KART_FLAGS.driftLeft) {
        side = -1;
      } else if (at.flags & KART_FLAGS.driftRight) {
        side = 1;
      }
      if (!side) {
        kart.driftSince = -1;
      } else if (kart.driftSince < 0) {
        kart.driftSince = now;
      }
      const drifted = side ? (now - kart.driftSince) / driftCharge(racer) : 0;
      let fire = 0;
      if (drifted > DRIFT_RED_TIME) {
        fire = 2;
      } else if (drifted > DRIFT_BLUE_TIME) {
        fire = 1;
      }
      easeTilt(
        kart.tilt,
        this.slopeAt?.(at.x, at.y, at.z, at.rotation, at.flags) ?? null,
        dt * 1000
      );
      kart.size = easeSize(kart.size, !!(at.flags & KART_FLAGS.small), dt);
      racer.size = kart.size;
      racer.airborne = (at.flags & KART_FLAGS.air) !== 0;
      kart.kart3d.update(
        racer,
        dt,
        ((at.rotation - 90) * Math.PI) / 180,
        SPRITE_BACK,
        turn,
        lean,
        {
          boost: (at.flags & KART_FLAGS.boost) !== 0,
          drift: side,
          fire,
          fx: this.driftFx?.() ?? undefined,
          // (over the sea under its sail: no floats)
          float:
            (at.flags & (KART_FLAGS.glide | KART_FLAGS.fly)) === 0 &&
            this.afloat?.(at.x, at.y)
              ? 1
              : 0,
          sail: (at.flags & KART_FLAGS.glide) === 0 ? 0 : 1,
          rotors: kart.rotors,
          barrel: barrel ? (at.turn * Math.PI) / 180 : 0,
          claws: (at.flags & KART_FLAGS.climb) === 0 ? 0 : 1,
          obsidian: (at.flags & KART_FLAGS.lava) === 0 ? 0 : 1,
          lantern: (at.flags & KART_FLAGS.lantern) === 0 ? 0 : 1,
          pitch: kart.tilt.pitch,
          roll: kart.tilt.roll,
          size: kart.size,
        }
      );
      // (up a marked wall: laid on it, as the player's own)
      if (at.flags & KART_FLAGS.climb) {
        this.onWall?.(obj, at.x, at.y, at.z);
      }
      // The label: over the kart, never too small, not drawn far away
      const distance = camera.position.distanceTo(obj.position);
      if (distance < LABEL_FAR) {
        const label = kart.label;
        const height = LABEL_HEIGHT * Math.max(1, distance / LABEL_NEAR);
        label.scale.set((height * LABEL_W) / LABEL_H, height, 1);
        label.position.set(
          obj.position.x,
          obj.position.y,
          obj.position.z + LABEL_LIFT + height * 0.65
        );
        label.visible = true;
        // Its emote: a bubble over the label
        const shown = this.emoteOf(kart.player.id, now);
        if (shown) {
          this.placeBubble(
            kart.bubble,
            shown,
            now,
            label.position,
            distance,
            height * 0.65
          );
        }
      }
    }
  }

  /**
   * This player's own emote over its kart (its reminder): `at` its sprite's place,
   * null without one
   */
  renderOwn(
    at: Vector3 | null,
    shown: EmoteShown | null,
    now: number,
    camera: PerspectiveCamera
  ) {
    this.own.visible = false;
    if (!at || !shown || now - shown.at > EMOTE_TIME) {
      return;
    }
    const distance = camera.position.distanceTo(at);
    this.spot.set(at.x, at.y, at.z + LABEL_LIFT * 0.6);
    this.placeBubble(this.own, shown, now, this.spot, distance, 0);
    this.own.scale.multiplyScalar(0.8);
  }

  /** A bubble over a point (its emote's texture), popping in, shrinking away */
  private placeBubble(
    bubble: Sprite,
    shown: EmoteShown,
    now: number,
    over: Vector3,
    distance: number,
    lift: number
  ) {
    const scale = bubbleScale(now - shown.at);
    if (scale <= 0) {
      return;
    }
    bubble.material = this.bubbleMaterial(shown.emote);
    const height =
      BUBBLE_HEIGHT *
      Math.max(1, distance / LABEL_NEAR) *
      Math.max(0.05, scale);
    bubble.scale.set(height, height, 1);
    bubble.position.set(over.x, over.y, over.z + lift + height * 0.75);
    bubble.visible = true;
  }

  private bubbleMaterial(emote: Emote): SpriteMaterial {
    let material = this.bubbles.get(emote.id);
    if (!material) {
      const texture = new CanvasTexture(drawBubble(emote));
      texture.minFilter = LinearFilter;
      material = new SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        fog: false,
      });
      this.bubbles.set(emote.id, material);
    }
    return material;
  }

  private static labelKey(player: RemotePlayer, color: string): string {
    return `${player.name}/${player.host}/${color}/${!!player.offline}`;
  }

  /**
   * The player's kart pushed out of the others softly (each step of the physics):
   * `move` moves it (never into a wall)
   */
  push(player: Racer, height: number, move: (dx: number, dy: number) => void) {
    for (const kart of this.karts.values()) {
      if (!kart.shown) {
        continue;
      }
      const at = kart.at;
      // (rapetissé, l'un ou l'autre : ils se frôlent de plus près)
      const near = (BUMP_RADIUS * ((player.size ?? 1) + kart.size)) / 2;
      const dx = player.x - at.x;
      const dy = player.y - at.y;
      const distance = Math.hypot(dx, dy);
      if (
        distance >= near ||
        Math.abs(height - at.z) > BUMP_HEIGHT ||
        distance < 1e-3
      ) {
        continue;
      }
      // (the talents, as in the races: Rex pushes harder, Loki holds: talents.ts)
      const mass = kartMass(player);
      const taken = bumpTaken(player, mass, kart.racer, kartMass(kart.racer));
      const overlap = (near - distance) * BUMP_PUSH * taken;
      const nx = dx / distance;
      const ny = dy / distance;
      move(nx * overlap, ny * overlap);
      // (driving into it: slowed a little)
      const ahead = Math.sin(player.angle) * -nx + Math.cos(player.angle) * -ny;
      if (ahead > 0 && player.speed > 0) {
        const slow = 1 - (1 - BUMP_SLOW) * shockTaken(player);
        player.speed *= slow;
        player.accelerationLevel *= slow;
      }
    }
  }

  /** The player's kart in the shade of a friend's Dark Bald (race/talents.ts) */
  shades(player: Racer): boolean {
    for (const { shown, racer, at } of this.karts.values()) {
      if (
        shown &&
        Math.abs(player.h - at.z) < BUMP_HEIGHT &&
        shadesAt(racer, at.x - player.x, at.y - player.y, player)
      ) {
        return true;
      }
    }
    return false;
  }

  dispose() {
    for (const kart of this.karts.values()) {
      this.remove(kart);
    }
    this.karts.clear();
    this.own.removeFromParent();
    for (const material of this.bubbles.values()) {
      material.map?.dispose();
      material.dispose();
    }
    this.bubbles.clear();
  }

  private add(player: RemotePlayer) {
    const driver = this.driverOf(player.look);
    const racer = gridRacer([], ROAM_CLASS, driver, { x: 0, y: 0 }, 0, {
      name: player.name,
      ai: null,
      tint: null,
    });
    const material = new SpriteMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const label = new Sprite(material);
    label.visible = false;
    label.renderOrder = 10;
    this.scene.add(label);
    const bubble = new Sprite();
    bubble.visible = false;
    bubble.renderOrder = 11;
    this.scene.add(bubble);
    const kart: RemoteKart = {
      player,
      racer,
      lookKey: lookKey(player.look),
      loaded: false,
      label,
      labelKey: "",
      bubble,
      at: { x: 0, y: 0, z: 0, rotation: 0, speed: 0, turn: 0, flags: 0 },
      shown: false,
      kart3d: new HubKart3d(),
      driftSince: -1,
      tilt: { pitch: 0, roll: 0 },
      rotors: 0,
      size: 1,
    };
    this.paintLabel(kart);
    this.karts.set(player.id, kart);
    void firstValueFrom(this.racers.loadDesignElement(racer)).then(
      (design) => {
        if (this.karts.get(player.id) !== kart) {
          design.material.dispose();
          return;
        }
        design.obj.visible = false;
        this.scene.add(design.obj);
        kart.loaded = true;
        if (this.lookOf) {
          void kart.kart3d.show(racer, this.lookOf(player.look));
        }
      },
      () => undefined
    );
  }

  private paintLabel(kart: RemoteKart) {
    const { player } = kart;
    const color = this.colorOf(player.id);
    kart.labelKey = HubRemoteKarts.labelKey(player, color);
    const material = kart.label.material;
    material.map?.dispose();
    const texture = new CanvasTexture(
      drawLabel(player.name, player.host, color, player.offline)
    );
    texture.minFilter = LinearFilter;
    material.map = texture;
    material.needsUpdate = true;
  }

  private remove(kart: RemoteKart) {
    kart.kart3d.dispose();
    const design = kart.racer.design;
    if (design) {
      design.obj.removeFromParent();
      design.material.dispose();
    }
    kart.label.removeFromParent();
    kart.label.material.map?.dispose();
    kart.label.material.dispose();
    // (its material: the emote's, shared, kept)
    kart.bubble.removeFromParent();
  }
}
