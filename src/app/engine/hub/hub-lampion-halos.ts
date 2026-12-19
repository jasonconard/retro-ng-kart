import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Points,
  PointsMaterial,
  Texture,
} from "three";
import { BAMBOO_GROVE, groveLampionSpots } from "./hub-props";
import { propGround } from "./hub-tunnels";
import type { Island } from "./island";

/** The paper lanterns' type (Wukong's bamboo grove, tools/hub/bamboo_grove.py) */
const LAMPION_TYPE = "bamboogrove";
/** Its variants carrying lanterns */
const LAMPION_BITS = [
  BAMBOO_GROVE.bits.garland,
  BAMBOO_GROVE.bits.post,
  BAMBOO_GROVE.bits.shrine,
] as const;
/** Halos drawn at most (the grove has ~240 lanterns) */
const MAX_HALOS = 512;
/** A halo's size (px, world: shrunk with the distance as any point) */
export const HALO_SIZE = 26;
/** Its opacity at full night (additive: the lantern's warm glow round it) */
export const HALO_STRENGTH = 0.85;
/** Off below this night (dusk: they come on with the windows) */
const HALO_FROM = 0.02;
/** Its warm colours: a red lantern's, an orange one's */
const HALO_RED = new Color(0xff_6a_3a);
const HALO_ORANGE = new Color(0xff_a0_48);
/** The lanterns looked up again when the camera moved this far, or after this long (s) */
const LOOK_STEP = 48;
const LOOK_EVERY = 0.5;

let haloTexture: Texture | null = null;

/** A soft round glow (white: tinted by the vertex colours), fading to nothing */
function haloDot(): Texture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const half = size / 2;
    const gradient = context.createRadialGradient(
      half,
      half,
      0,
      half,
      half,
      half
    );
    gradient.addColorStop(0, "rgba(255,255,255,0.9)");
    gradient.addColorStop(0.18, "rgba(255,255,255,0.55)");
    gradient.addColorStop(0.5, "rgba(255,255,255,0.16)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

/**
 * The paper lanterns' soft halos at night (Wukong's bamboo grove): one point each,
 * a warm glow round its paper, all in one draw (additive, no depth written: hidden
 * behind the canes, never hiding anything), within the props' range (the profile's
 * `propRange`: no halo where the lantern itself is not drawn). Off by day (none drawn),
 * fading in at dusk with the night. The lanterns' places are read from the loaded
 * regions' props (their model's middles, hub-props.ts groveLampionSpots) round the
 * camera now and then; no light of three's.
 */
export class HubLampionHalos {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly type: number;
  private readonly positions = new Float32Array(MAX_HALOS * 3);
  private readonly colors = new Float32Array(MAX_HALOS * 3);
  private count = 0;
  private lookX = Number.POSITIVE_INFINITY;
  private lookY = Number.POSITIVE_INFINITY;
  private lookTimer = 0;

  constructor(
    private readonly island: Island,
    /** The props' range (px): the lanterns looked up within it */
    private readonly reach: number
  ) {
    this.type = island.info.propTypes.indexOf(LAMPION_TYPE);
    haloTexture ??= haloDot();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new BufferAttribute(this.colors, 3));
    geometry.setDrawRange(0, 0);
    this.points = new Points(
      geometry,
      new PointsMaterial({
        size: HALO_SIZE,
        sizeAttenuation: true,
        map: haloTexture,
        vertexColors: true,
        transparent: true,
        opacity: HALO_STRENGTH,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
      })
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  /** Whether the island has lanterns at all */
  get present(): boolean {
    return this.type >= 0;
  }

  /** Each frame: the camera's map place (x, y), the night (0..1) */
  update(dt: number, x: number, y: number, night: number) {
    if (this.type < 0 || night < HALO_FROM) {
      this.points.visible = false;
      return;
    }
    this.lookTimer -= dt;
    if (
      this.lookTimer <= 0 ||
      Math.hypot(x - this.lookX, y - this.lookY) > LOOK_STEP
    ) {
      this.look(x, y);
    }
    this.points.material.opacity = HALO_STRENGTH * Math.min(1, night);
    this.points.visible = this.count > 0;
  }

  /** The lanterns of the regions loaded round map (x, y): their halos' places */
  private look(x: number, y: number) {
    this.lookX = x;
    this.lookY = y;
    this.lookTimer = LOOK_EVERY;
    const bits = LAMPION_BITS.reduce((all, bit) => all | bit, 0);
    let n = 0;
    for (const prop of this.island.propsNear(
      this.type,
      bits,
      x,
      y,
      this.reach
    )) {
      const variant = prop.hue ?? 0;
      const spots = LAMPION_BITS.includes(variant as never)
        ? groveLampionSpots(variant)
        : [];
      if (spots.length === 0) {
        continue;
      }
      const cos = Math.cos(prop.rotation);
      const sin = Math.sin(prop.rotation);
      const s = prop.scale;
      const ground = propGround(this.island, prop);
      spots.forEach(([mx, my, mz], k) => {
        if (n >= MAX_HALOS) {
          return;
        }
        this.positions[n * 3] = prop.x + s * (mx * cos - my * sin);
        this.positions[n * 3 + 1] = -prop.y + s * (mx * sin + my * cos);
        this.positions[n * 3 + 2] = ground + s * mz;
        // (a garland's lanterns red and orange in turn, as drawn; the others red but
        // the posts' orange)
        const orange =
          variant === BAMBOO_GROVE.bits.post ||
          (variant === BAMBOO_GROVE.bits.garland && k % 2 === 1);
        (orange ? HALO_ORANGE : HALO_RED).toArray(this.colors, n * 3);
        n++;
      });
    }
    this.count = n;
    const geometry = this.points.geometry;
    geometry.getAttribute("position").needsUpdate = true;
    geometry.getAttribute("color").needsUpdate = true;
    geometry.setDrawRange(0, n);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
