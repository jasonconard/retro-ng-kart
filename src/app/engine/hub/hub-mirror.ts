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
import type { FaunaSpot } from "./carnet/carnet-detect";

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
/** Its camera kept this high over the ground at least */
const CLEARANCE = 3;

/**
 * Per animal prop: the height looked at, the camera's distance and height over it
 * (model units, times the prop's scale), wide enough for its motion (hub-props.ts
 * FAUNA: the flock circling 40 to 76 round its foot, the swarm within 10...)
 */
export const MIRROR_FOCUS: Record<
  string,
  { z: number; distance: number; rise: number }
> = {
  livestock: { z: 4, distance: 26, rise: 0.35 },
  birds: { z: 70, distance: 90, rise: -0.3 },
  butterflies: { z: 4, distance: 30, rise: 0.4 },
  fish: { z: 4, distance: 34, rise: 0.35 },
  crabs: { z: 1.5, distance: 16, rise: 0.5 },
  wisps: { z: 5, distance: 50, rise: 0.3 },
};
const DEFAULT_FOCUS = { z: 4, distance: 30, rise: 0.35 };

/** The mirror's look at an animal, its camera's place (world: x, -y, z up) */
export function mirrorView(
  spot: FaunaSpot,
  angle: number,
  ground: number,
  groundAt: (x: number, y: number) => number,
  position: Vector3,
  target: Vector3
) {
  const focus = MIRROR_FOCUS[spot.prop] ?? DEFAULT_FOCUS;
  const scale = spot.scale || 1;
  const distance = focus.distance * scale;
  target.set(spot.x, -spot.y, ground + focus.z * scale);
  const flat = distance * Math.cos(focus.rise);
  position.set(
    target.x + Math.cos(angle) * flat,
    target.y + Math.sin(angle) * flat,
    target.z + distance * Math.sin(focus.rise)
  );
  position.z = Math.max(
    position.z,
    groundAt(position.x, -position.y) + CLEARANCE
  );
}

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
 * target (160 × 100) every `every` frames, by a camera turning slowly round the animal;
 * the image put each frame into the toast's frame (its box on the canvas: one quad,
 * its corners rounded, faded in and out).
 */
export class HubMirror {
  readonly camera = new PerspectiveCamera(
    48,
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

  private spot: FaunaSpot | null = null;
  private start = 0;
  private end = 0;
  private angle = 0;
  private ground = 0;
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
    return this.spot !== null;
  }

  /**
   * Watches an animal from now for `time` ms, its camera first on the kart's side
   * (the kart at (kartX, kartY), map px), its ground's height `ground`
   */
  watch(
    spot: FaunaSpot,
    now: number,
    time: number,
    kartX: number,
    kartY: number,
    ground: number
  ) {
    this.spot = spot;
    this.start = now;
    this.end = now + time;
    this.ground = ground;
    // (world y = -map y)
    this.angle = Math.atan2(spot.y - kartY, kartX - spot.x);
    this.frames = 0;
    this.drawn = false;
  }

  stop() {
    this.spot = null;
    this.drawn = false;
  }

  /**
   * After the main passes: the image drawn again (its turn come, `fresh`: the device
   * keeping up, else the last one kept), then put into `slot` (the toast's frame, CSS
   * px) over the canvas
   */
  render(
    renderer: WebGLRenderer,
    scene: Scene,
    sky: Color,
    slot: DOMRect | null,
    canvas: DOMRect,
    now: number,
    delta: number,
    fresh: boolean,
    groundAt: (x: number, y: number) => number
  ) {
    const spot = this.spot;
    if (!spot) {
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
      mirrorView(
        spot,
        this.angle,
        this.ground,
        groundAt,
        camera.position,
        this.look
      );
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
