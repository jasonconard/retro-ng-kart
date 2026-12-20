import {
  Camera,
  Color,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RenderTarget,
  Scene,
  Vector2,
  Vector3,
} from "three";
import type { FaunaFocus } from "./hub-fauna-track";
import { likeScreen } from "../render/screen-like-target";
import { PHOTO_HEIGHT, PHOTO_WIDTH } from "./carnet/carnet-photos";
import {
  HubRenderer,
  HubUniformsMaterial,
  MirrorUniforms,
  hubNodes,
  untranslated,
} from "./hub-node-materials";

/** The mirror's image (px): small, drawn at once and blown up crisp (the retro pixels) */
export const MIRROR_WIDTH = 160;
export const MIRROR_HEIGHT = 100;
/**
 * Its image's size for a frame of this shape (width / height): as many pixels as
 * MIRROR_WIDTH × MIRROR_HEIGHT, never stretched (a square frame on a phone on its side,
 * a wide one elsewhere)
 */
export function mirrorSize(aspect: number): { width: number; height: number } {
  const shape = Math.min(4, Math.max(0.25, aspect || 1));
  const height = Math.floor(Math.sqrt((MIRROR_WIDTH * MIRROR_HEIGHT) / shape));
  return { width: Math.floor(height * shape), height };
}

/** Its corners' radius (CSS px, as the toast's frame) */
const MIRROR_RADIUS = 10;
/** Its fade in and out (ms) */
const FADE_IN = 250;
const FADE_OUT = 450;
/** Its camera turning slowly round the animal (radians a second) */
const ORBIT_SPEED = 0.16;
/** Its camera kept this high over the ground at least (at most: a share of its distance) */
const CLEARANCE = 3;
const CLEARANCE_SHARE = 0.25;
/** Its camera's view (degrees, across its height) */
const MIRROR_FOV = 48;
/** The animal fills the image's height but for this margin (1: edge to edge) */
const MIRROR_MARGIN = 1.15;
/** Its camera's height over the animal (radians up from the level) */
const MIRROR_RISE = 0.3;

/** A place's view: the relief between kept this far under its line of sight (px) */
const SIGHT_MARGIN = 4;
/**
 * ...checked at this many points along it, from this share of the way on (its aim's
 * own ground, near it, not counted)
 */
const SIGHT_STEPS = 12;
const SIGHT_FROM = 0.25;
/** A camera standing in a tunnel: this share of the way to its aim gone by its end */
const EYE_TRAVEL = 0.18;
/** ...its near plane no further than this (px: the walls close by) */
const EYE_NEAR = 2;
/** A place's view's first angle: so many tried round it */
const SIGHT_ANGLES = 16;
/** A solid (a tree, a house) under its line of sight by less than this hides it (px) */
const OCCLUDER = 45;

/** The camera's distance for a sphere of `radius` to fill the image, its margin kept */
export function mirrorDistance(radius: number): number {
  return (radius * MIRROR_MARGIN) / Math.sin((MIRROR_FOV * Math.PI) / 360);
}

/**
 * The mirror's look at an animal (`focus`: where it is now and its size, world: x, -y,
 * z up), its camera's place at `angle` round it; the camera's distance
 */
export function mirrorView(
  focus: FaunaFocus,
  angle: number,
  groundAt: (x: number, y: number) => number,
  position: Vector3,
  target: Vector3,
  /** The share of its time gone (0..1: a camera standing in a tunnel moves on) */
  travel = 0
): number {
  const distance = mirrorDistance(focus.radius);
  target.set(focus.x, focus.y, focus.z);
  const eye = focus.eye;
  if (eye) {
    // (a tunnel's inside: standing in it, gliding a little towards its aim)
    const k = EYE_TRAVEL * Math.max(0, Math.min(1, travel));
    position.set(
      eye.x + (target.x - eye.x) * k,
      eye.y + (target.y - eye.y) * k,
      eye.z + (target.z - eye.z) * k
    );
    return position.distanceTo(target);
  }
  const rise = focus.rise ?? MIRROR_RISE;
  const flat = distance * Math.cos(rise);
  position.set(
    target.x + Math.cos(angle) * flat,
    target.y + Math.sin(angle) * flat,
    target.z + distance * Math.sin(rise)
  );
  const hall = focus.hall;
  if (hall) {
    // (the mine's bats: in their gallery, never over the rock (the island's ground
    // there) nor through a wall: the place kept within its box)
    const dx = position.x - hall.x;
    const dy = position.y - hall.y;
    const along = clamp(
      dx * hall.cos + dy * hall.sin,
      hall.along[0],
      hall.along[1]
    );
    const across = clamp(
      -dx * hall.sin + dy * hall.cos,
      -hall.across,
      hall.across
    );
    position.set(
      hall.x + along * hall.cos - across * hall.sin,
      hall.y + along * hall.sin + across * hall.cos,
      clamp(position.z, hall.z[0], hall.z[1])
    );
    return position.distanceTo(target);
  }
  position.z = Math.max(
    position.z,
    groundAt(position.x, -position.y) +
      Math.min(CLEARANCE, distance * CLEARANCE_SHARE)
  );
  if (!focus.sight) {
    return distance;
  }
  // (a place's view: lifted until no hill, no cliff hides it)
  let z = position.z;
  for (let k = 1; k < SIGHT_STEPS; k++) {
    const s = k / SIGHT_STEPS;
    if (s < SIGHT_FROM) {
      continue;
    }
    const ground =
      groundAt(
        target.x + (position.x - target.x) * s,
        -(target.y + (position.y - target.y) * s)
      ) + SIGHT_MARGIN;
    if (target.z + (z - target.z) * s < ground) {
      z = target.z + (ground - target.z) / s;
    }
  }
  position.z = z;
  return position.distanceTo(target);
}

/**
 * A place's view's first angle round it (world): the kart's side (`preferred`) unless
 * the relief there lifts the camera much higher, or it stands in a building's
 * footprint (`blocked`, map px)
 */
export function mirrorAngle(
  focus: FaunaFocus,
  preferred: number,
  groundAt: (x: number, y: number) => number,
  blocked: (x: number, y: number) => boolean = () => false
): number {
  if (!focus.sight || focus.eye) {
    return preferred;
  }
  const position = new Vector3();
  const target = new Vector3();
  const height =
    mirrorDistance(focus.radius) * Math.sin(focus.rise ?? MIRROR_RISE);
  let best = preferred;
  let bestCost = Infinity;
  for (let k = 0; k < SIGHT_ANGLES; k++) {
    const turn = (k / SIGHT_ANGLES) * Math.PI * 2;
    const angle = preferred + turn;
    const distance = mirrorView(focus, angle, groundAt, position, target);
    // (lifted: a share of its height over the aim; away from the kart's side: a little)
    const lift = (position.z - target.z - height) / Math.max(1, distance);
    const away = Math.min(turn, Math.PI * 2 - turn) / Math.PI;
    // (a trunk, a wall low under its line of sight: a tree's crown, a house between)
    let hidden = 0;
    for (let s = 0.15; s < 0.95; s += 0.1) {
      const x = target.x + (position.x - target.x) * s;
      const y = -(target.y + (position.y - target.y) * s);
      const z = target.z + (position.z - target.z) * s;
      if (z - groundAt(x, y) < OCCLUDER && blocked(x, y)) {
        hidden++;
      }
    }
    const cost =
      Math.max(0, lift) +
      away * 0.25 +
      hidden * 0.4 +
      (blocked(position.x, -position.y) ? 4 : 0);
    if (cost < bestCost - 1e-6) {
      bestCost = cost;
      best = angle;
    }
  }
  return best;
}

/** An animal's photo: so many angles tried round it for one in clear view */
const PHOTO_ANGLES = 12;

/**
 * Is the line of sight from `position` to `target` (world) crossed low by a solid (a
 * trunk, a wall: `blocked`, map px), its two ends' own ground apart
 */
export function sightHidden(
  position: Vector3,
  target: Vector3,
  groundAt: (x: number, y: number) => number,
  blocked: (x: number, y: number) => boolean
): boolean {
  for (let s = 0.1; s < 0.96; s += 0.05) {
    const x = target.x + (position.x - target.x) * s;
    const y = -(target.y + (position.y - target.y) * s);
    const z = target.z + (position.z - target.z) * s;
    if (z - groundAt(x, y) < OCCLUDER && blocked(x, y)) {
      return true;
    }
  }
  return false;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

/** The mirror's opacity at `now` (fading in from `start`, out before `end`) */
export function mirrorAlpha(now: number, start: number, end: number): number {
  return Math.max(
    0,
    Math.min(1, (now - start) / FADE_IN, (end - now) / FADE_OUT)
  );
}

/**
 * The discovery's rear-view mirror: a small live view of the animal found, drawn by
 * the hub's own renderer (no second GPU context). Its near scene drawn into a small
 * target (160 × 100) every `every` frames, by a camera turning slowly round the animal
 * itself (hub-fauna-track.ts: the one bird, not its flock's centre), near enough for it
 * to fill the image whatever its size, following it as it moves; a place found
 * (hub-place-view.ts) the same way, higher and further by its size, kept in sight of
 * it over the relief, or from inside its tunnel;
 * the image put each frame into the toast's frame (its box on the canvas: one quad,
 * its corners rounded, faded in and out). Its target a RenderTarget, its quad in TSL
 * (tsl/hub-materials.tsl.ts mirrorQuadMaterial).
 */
export class HubMirror {
  readonly camera = new PerspectiveCamera(
    MIRROR_FOV,
    MIRROR_WIDTH / MIRROR_HEIGHT,
    1,
    4000
  );
  // (a stencil like the screen's: the trapdoors' pits drawn the same, their
  // pipelines made for a depth-stencil format, castle-traps.ts)
  private readonly target = new RenderTarget(MIRROR_WIDTH, MIRROR_HEIGHT, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: true,
    stencilBuffer: true,
  });
  /**
   * The discovery's photo (the notebook's, 360 × 240): drawn once by the same camera,
   * its view settled, then read back (the hub's), apart from the mirror's image
   */
  private readonly photo = new RenderTarget(PHOTO_WIDTH, PHOTO_HEIGHT, {
    depthBuffer: true,
    stencilBuffer: true,
  });
  /** Its photo to take: from this time on (ms), handed over when drawn */
  private photoDue: {
    at: number;
    taken: (target: RenderTarget) => void;
  } | null = null;
  private readonly quad: Mesh<
    PlaneGeometry,
    HubUniformsMaterial<MirrorUniforms>
  >;
  private readonly quadScene = new Scene();
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly look = new Vector3();
  private readonly clearColor = new Color();
  private readonly size = new Vector2();

  private watching = false;
  private start = 0;
  private end = 0;
  private angle = 0;
  /** Its last image's angle */
  private drawnAngle = 0;
  private frames = 0;
  /** An image drawn for this animal (else nothing shown yet) */
  private drawn = false;

  constructor(
    /** Its image drawn again every this many frames (1: each one) */
    private readonly every: number
  ) {
    this.camera.up.set(0, 0, 1);
    const uniforms: MirrorUniforms = {
      tMap: { value: this.target.texture },
      uSize: { value: new Vector2(MIRROR_WIDTH, MIRROR_HEIGHT) },
      uRadius: { value: MIRROR_RADIUS },
      uAlpha: { value: 1 },
    };
    this.quad = new Mesh(
      new PlaneGeometry(2, 2),
      hubNodes()?.mirrorQuad(uniforms) ?? untranslated(uniforms)
    );
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Its image (the island's materials compiled for it too: its own pipelines) */
  /**
   * Its targets drawn like the screen (render/screen-like-target.ts: the screen's
   * pipelines, none of their own), before they are first drawn; true: the photo's
   * pixels come in BGRA order
   */
  likeScreen(renderer: Parameters<typeof likeScreen>[1]): boolean {
    likeScreen(this.target, renderer);
    this.photoBgra = likeScreen(this.photo, renderer);
    return this.photoBgra;
  }

  /** The photo's pixels in BGRA order (read back: red and blue swapped) */
  photoBgra = false;

  get renderTarget(): RenderTarget {
    return this.target;
  }

  /** The discovery's photo (compiled for at the load too) */
  get photoTarget(): RenderTarget {
    return this.photo;
  }

  /**
   * The thing watched photographed once, from `at` (ms) on (its view settled, the
   * mirror's image drawn): drawn into the photo's target instead of the mirror's image
   * that frame, `taken` told (the target to read back). Forgotten if it stops first.
   */
  takePhoto(at: number, taken: (target: RenderTarget) => void) {
    this.photoDue = { at, taken };
  }

  /** A photo to take (not taken yet) */
  get photoPending(): boolean {
    return this.photoDue !== null;
  }

  /** Its photo not taken (a race started) */
  cancelPhoto() {
    this.photoDue = null;
  }

  /** Its frame's quad and camera (compiled with the island's, at its load) */
  get framePass(): { scene: Scene; camera: OrthographicCamera } {
    return { scene: this.quadScene, camera: this.quadCamera };
  }

  /**
   * Drawn once, from `from`'s point of view, its frame invisible: its image and its
   * frame's resources made on the GPU (at the island's load: not at the first
   * discovery)
   */
  prime(renderer: HubRenderer, scene: Scene, from: Camera) {
    this.camera.position.copy(from.position);
    this.camera.quaternion.copy(from.quaternion);
    this.camera.updateMatrixWorld();
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(this.photo);
    renderer.clear();
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(before);
    const material = this.quad.material;
    const alpha = material.uniforms["uAlpha"].value;
    material.uniforms["uAlpha"].value = 0;
    renderer.getSize(this.size);
    renderer.setViewport(0, 0, 1, 1);
    renderer.render(this.quadScene, this.quadCamera);
    renderer.setViewport(0, 0, this.size.x, this.size.y);
    material.uniforms["uAlpha"].value = alpha;
  }

  /** Is an animal watched */
  get active(): boolean {
    return this.watching;
  }

  /**
   * Watches an animal from now for `time` ms, its camera first on the kart's side
   * (`angle`: from the animal to the kart, world)
   */
  watch(now: number, time: number, angle: number) {
    this.watching = true;
    this.start = now;
    this.end = now + time;
    this.angle = angle;
    this.drawnAngle = angle;
    this.frames = 0;
    this.drawn = false;
    this.photoDue = null;
  }

  stop() {
    this.watching = false;
    this.drawn = false;
    this.photoDue = null;
  }

  /**
   * After the main passes: the image drawn again (its turn come, `fresh`: the device
   * keeping up, else the last one kept) round `focus` (the animal now), then put into
   * `slot` (the toast's frame, CSS px) over the canvas
   */
  render(
    renderer: HubRenderer,
    scene: Scene,
    sky: Color,
    focus: FaunaFocus,
    slot: DOMRect | null,
    canvas: DOMRect,
    now: number,
    delta: number,
    fresh: boolean,
    groundAt: (x: number, y: number) => number,
    /** A building's footprint at (x, y) (map px): a place's camera not turned into it */
    blocked?: (x: number, y: number) => boolean,
    /** Told when its image is drawn (the slow frames' detail: the image, the frame) */
    drawn?: () => void
  ) {
    if (!this.watching) {
      return;
    }
    if (now >= this.end) {
      this.stop();
      return;
    }
    // (no frame on the screen: nothing drawn at all)
    if (!slot || slot.width < 2 || slot.height < 2) {
      return;
    }
    this.angle += (ORBIT_SPEED * Math.min(delta, 100)) / 1000;
    const camera = this.camera;
    // (the frame's shape: its image and its camera the same, not stretched)
    const size = mirrorSize(slot.width / slot.height);
    if (
      size.width !== this.target.width ||
      size.height !== this.target.height
    ) {
      this.target.setSize(size.width, size.height);
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
      this.drawn = false;
    }
    const photo = this.photoDue;
    // (its photo: once its view is on screen, the device keeping up or not)
    const snap = !!photo && this.drawn && now >= photo.at;
    if (snap || !this.drawn || (fresh && this.frames % this.every === 0)) {
      const travel = (now - this.start) / (this.end - this.start);
      let distance = mirrorView(
        focus,
        this.angle,
        groundAt,
        camera.position,
        this.look,
        travel
      );
      // (a place's camera turning into a building: held where it was)
      if (
        this.drawn &&
        focus.sight &&
        blocked?.(camera.position.x, -camera.position.y)
      ) {
        this.angle = this.drawnAngle;
        distance = mirrorView(
          focus,
          this.angle,
          groundAt,
          camera.position,
          this.look,
          travel
        );
      }
      this.drawnAngle = this.angle;
      // (a crab a few px away, a cow further: its near plane with it; in a tunnel,
      // its walls close by)
      const near = Math.max(
        0.05,
        focus.eye ? Math.min(EYE_NEAR, distance * 0.1) : distance * 0.1
      );
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(this.look);
      camera.updateMatrixWorld();
      renderer.getClearColor(this.clearColor);
      const clearAlpha = renderer.getClearAlpha();
      renderer.setClearColor(sky, 1);
      if (snap && photo) {
        // (an animal behind a trunk, a wall from here: the photo from the first
        // angle round it in clear view; the mirror's own back next frame)
        if (
          blocked &&
          !focus.sight &&
          !focus.eye &&
          !focus.hall &&
          sightHidden(camera.position, this.look, groundAt, blocked)
        ) {
          let clear = false;
          for (let k = 1; k < PHOTO_ANGLES && !clear; k++) {
            const angle = this.angle + (k / PHOTO_ANGLES) * Math.PI * 2;
            mirrorView(focus, angle, groundAt, camera.position, this.look);
            clear = !sightHidden(camera.position, this.look, groundAt, blocked);
          }
          // (none clear: the mirror's own view)
          if (!clear) {
            mirrorView(focus, this.angle, groundAt, camera.position, this.look);
          }
          camera.lookAt(this.look);
          camera.updateMatrixWorld();
        }
        // (the photo's shape for once, the mirror's last image kept this frame)
        const aspect = camera.aspect;
        camera.aspect = PHOTO_WIDTH / PHOTO_HEIGHT;
        camera.updateProjectionMatrix();
        renderer.setRenderTarget(this.photo);
        renderer.clear();
        renderer.render(scene, camera);
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        this.photoDue = null;
      } else {
        renderer.setRenderTarget(this.target);
        renderer.clear();
        renderer.render(scene, camera);
      }
      renderer.setRenderTarget(null);
      renderer.setClearColor(this.clearColor, clearAlpha);
      if (snap && photo) {
        photo.taken(this.photo);
      } else {
        this.drawn = true;
      }
      drawn?.();
    }
    this.frames++;

    // The image into the frame's box (three's viewport: CSS px, from the top)
    const x = slot.left - canvas.left;
    const y = slot.top - canvas.top;
    const material = this.quad.material;
    material.uniforms["uSize"].value.set(slot.width, slot.height);
    material.uniforms["uAlpha"].value = mirrorAlpha(now, this.start, this.end);
    renderer.getSize(this.size);
    renderer.setViewport(x, y, slot.width, slot.height);
    renderer.render(this.quadScene, this.quadCamera);
    renderer.setViewport(0, 0, this.size.x, this.size.y);
  }

  dispose() {
    this.target.dispose();
    this.photo.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
