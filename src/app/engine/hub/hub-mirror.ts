import {
  Color,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import type { FaunaFocus } from "./hub-fauna-track";

/** The mirror's image (px): small, drawn at once and blown up crisp (the retro pixels) */
export const MIRROR_WIDTH = 160;
export const MIRROR_HEIGHT = 100;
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
  target: Vector3
): number {
  const distance = mirrorDistance(focus.radius);
  target.set(focus.x, focus.y, focus.z);
  const flat = distance * Math.cos(MIRROR_RISE);
  position.set(
    target.x + Math.cos(angle) * flat,
    target.y + Math.sin(angle) * flat,
    target.z + distance * Math.sin(MIRROR_RISE)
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
  return distance;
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
 * the hub's own renderer (no second WebGL context). Its near scene drawn into a small
 * target (160 × 100) every `every` frames, by a camera turning slowly round the animal
 * itself (hub-fauna-track.ts: the one bird, not its flock's centre), near enough for it
 * to fill the image whatever its size, following it as it moves;
 * the image put each frame into the toast's frame (its box on the canvas: one quad,
 * its corners rounded, faded in and out).
 */
export class HubMirror {
  readonly camera = new PerspectiveCamera(
    MIRROR_FOV,
    MIRROR_WIDTH / MIRROR_HEIGHT,
    1,
    4000
  );
  private readonly target = new WebGLRenderTarget(MIRROR_WIDTH, MIRROR_HEIGHT, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: true,
  });
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly quadScene = new Scene();
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly look = new Vector3();
  private readonly clearColor = new Color();
  private readonly size = new Vector2();

  private watching = false;
  private start = 0;
  private end = 0;
  private angle = 0;
  private frames = 0;
  /** An image drawn for this animal (else nothing shown yet) */
  private drawn = false;

  constructor(
    /** Its image drawn again every this many frames (1: each one) */
    private readonly every: number
  ) {
    this.camera.up.set(0, 0, 1);
    this.quad = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: {
          tMap: { value: this.target.texture },
          uSize: { value: new Vector2(MIRROR_WIDTH, MIRROR_HEIGHT) },
          uRadius: { value: MIRROR_RADIUS },
          uAlpha: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tMap;
          uniform vec2 uSize;
          uniform float uRadius;
          uniform float uAlpha;
          varying vec2 vUv;
          void main() {
            vec2 p = abs((vUv - 0.5) * uSize) - (uSize * 0.5 - uRadius);
            if (length(max(p, 0.0)) > uRadius) discard;
            gl_FragColor = vec4(texture2D(tMap, vUv).rgb, uAlpha);
          }`,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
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
    this.frames = 0;
    this.drawn = false;
  }

  stop() {
    this.watching = false;
    this.drawn = false;
  }

  /**
   * After the main passes: the image drawn again (its turn come, `fresh`: the device
   * keeping up, else the last one kept) round `focus` (the animal now), then put into
   * `slot` (the toast's frame, CSS px) over the canvas
   */
  render(
    renderer: WebGLRenderer,
    scene: Scene,
    sky: Color,
    focus: FaunaFocus,
    slot: DOMRect | null,
    canvas: DOMRect,
    now: number,
    delta: number,
    fresh: boolean,
    groundAt: (x: number, y: number) => number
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
    if (!this.drawn || (fresh && this.frames % this.every === 0)) {
      const distance = mirrorView(
        focus,
        this.angle,
        groundAt,
        camera.position,
        this.look
      );
      // (a crab a few px away, a cow further: its near plane with it)
      const near = Math.max(0.05, distance * 0.1);
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(this.look);
      camera.updateMatrixWorld();
      renderer.getClearColor(this.clearColor);
      const clearAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(this.target);
      renderer.setClearColor(sky, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.setClearColor(this.clearColor, clearAlpha);
      this.drawn = true;
    }
    this.frames++;

    // The image into the frame's box (three's viewport: CSS px, from the bottom)
    const x = slot.left - canvas.left;
    const y = canvas.bottom - slot.bottom;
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
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
