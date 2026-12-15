import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from "three";
import {
  HubUniformsMaterial,
  ShaftRayUniforms,
  hubNodes,
  untranslated,
} from "./hub-node-materials";
import { GORGE_MINE } from "./hub-props";

/**
 * The daylight down the mine's air shaft (GORGE_MINE.shaft, its segment `shaft`): the
 * sky at the shaft's top, a soft ray falling from the hole to the floor (a cone, its
 * light fading as it goes down and toward its edges as seen), its pool on the floor
 * and a little dust floating in it. Light only (added to what is behind, no depth
 * written), its strength the hour's (hub-lamps.ts: the sun's, a faint glow by
 * moonlight). Model units (the shaft's piece: 1.5 px at scale 100), placed on it.
 */
export const SHAFT_RAY = {
  /** The cone's sides; its half-width at the top (in the shaft), on the floor */
  sides: 10,
  top: 5.4,
  foot: 8.5,
  /** The pool's radius on the floor */
  pool: 10,
  /** The dust's motes, their size */
  motes: 22,
  mote: 0.2,
  /** The sky's color at the shaft's top, the ray's (its strength 1) */
  sky: [0.78, 0.88, 1] as const,
  ray: [0.86, 0.92, 1] as const,
} as const;

/** The ray's geometry: its parts' alpha, how much the view softens them, the motes */
export function shaftRayGeometry(): BufferGeometry {
  const { hole, top, foot } = GORGE_MINE.shaft;
  const { roof } = GORGE_MINE;
  const { sides, pool, motes, mote } = SHAFT_RAY;
  const positions: number[] = [];
  const normals: number[] = [];
  const alphas: number[] = [];
  const soft: number[] = [];
  const dust: number[] = [];
  const vertex = (
    p: [number, number, number],
    n: [number, number, number],
    alpha: number,
    view: number,
    m: [number, number, number, number] = [0, 0, 0, 0]
  ) => {
    positions.push(...p);
    normals.push(...n);
    alphas.push(alpha);
    soft.push(view);
    dust.push(...m);
  };
  // (the sky at the shaft's top, just under its dark top)
  const sky = top - 0.15;
  for (const [x, y] of [
    [-hole, -hole],
    [hole, -hole],
    [hole, hole],
    [-hole, -hole],
    [hole, hole],
    [-hole, hole],
  ]) {
    vertex([x, y, sky], [0, 0, -1], -1, 0);
  }
  // (the cone: from the top of the shaft to the floor round the foot, in two rows:
  // through the shaft, then down the gallery, fading to nothing on the floor)
  const rows: [number, number, number, number, number][] = [
    // (height, half-width, offset toward the foot, alpha)
    [top - 0.5, SHAFT_RAY.top, 0, 0.55, 0],
    [roof, SHAFT_RAY.top + 0.6, 0.12, 0.8, 0],
    [0.2, SHAFT_RAY.foot, 1, 0, 0],
  ];
  const ring = (k: number, row: number): [number, number, number] => {
    const [z, r, t] = rows[row];
    const a = (k / sides) * Math.PI * 2;
    return [foot[0] * t + Math.cos(a) * r, foot[1] * t + Math.sin(a) * r, z];
  };
  for (let row = 0; row + 1 < rows.length; row++) {
    for (let k = 0; k < sides; k++) {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      const n: [number, number, number] = [Math.cos(a), Math.sin(a), 0];
      const p00 = ring(k, row);
      const p01 = ring(k + 1, row);
      const p10 = ring(k, row + 1);
      const p11 = ring(k + 1, row + 1);
      const a0 = rows[row][3];
      const a1 = rows[row + 1][3];
      vertex(p00, n, a0, 1);
      vertex(p10, n, a1, 1);
      vertex(p11, n, a1, 1);
      vertex(p00, n, a0, 1);
      vertex(p11, n, a1, 1);
      vertex(p01, n, a0, 1);
    }
  }
  // (its pool on the floor: bright in its middle, nothing at its rim)
  const segments = 12;
  for (let k = 0; k < segments; k++) {
    const a0 = (k / segments) * Math.PI * 2;
    const a1 = ((k + 1) / segments) * Math.PI * 2;
    vertex([foot[0], foot[1], 0.3], [0, 0, 1], 0.9, 0);
    vertex(
      [foot[0] + Math.cos(a0) * pool, foot[1] + Math.sin(a0) * pool, 0.3],
      [0, 0, 1],
      0,
      0
    );
    vertex(
      [foot[0] + Math.cos(a1) * pool, foot[1] + Math.sin(a1) * pool, 0.3],
      [0, 0, 1],
      0,
      0
    );
  }
  // (the dust: small squares facing the camera, each drifting down the ray on its own
  // (its place across the ray, its phase), the corner of each in `position`)
  for (let k = 0; k < motes; k++) {
    const h = (n: number) => {
      const s = Math.sin(k * 12.9898 + n * 78.233) * 43_758.5453;
      return s - Math.floor(s);
    };
    const m: [number, number, number, number] = [
      (h(1) - 0.5) * 1.4,
      (h(2) - 0.5) * 1.4,
      h(3),
      1 + h(4) * 6.28,
    ];
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      vertex([x * mote, y * mote, 0], [0, 0, 1], 0.6, 0, m);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("rayAlpha", new Float32BufferAttribute(alphas, 1));
  geometry.setAttribute("raySoft", new Float32BufferAttribute(soft, 1));
  geometry.setAttribute("rayDust", new Float32BufferAttribute(dust, 4));
  return geometry;
}

/**
 * The ray's material: light added, by the hour (uStrength), the dust on uTime (in
 * TSL: tsl/hub-materials.tsl.ts shaftRayMaterial)
 */
export function shaftRayMaterial(): HubUniformsMaterial<ShaftRayUniforms> {
  const { foot } = GORGE_MINE.shaft;
  const { roof } = GORGE_MINE;
  const uniforms: ShaftRayUniforms = {
    uStrength: { value: 0 },
    uTime: { value: 0 },
    uSky: { value: new Color(...SHAFT_RAY.sky) },
  };
  const nodes = hubNodes();
  if (nodes) {
    return nodes.shaftRay(uniforms, {
      foot: [foot[0], foot[1]],
      roof,
      ray: SHAFT_RAY.ray,
    });
  }
  return untranslated(uniforms);
}

/** The ray as a mesh (hidden until placed on a shaft) */
export function shaftRay(): Mesh<
  BufferGeometry,
  HubUniformsMaterial<ShaftRayUniforms>
> {
  const mesh = new Mesh(shaftRayGeometry(), shaftRayMaterial());
  mesh.visible = false;
  mesh.frustumCulled = false;
  // (after the opaque world, as the other light effects)
  mesh.renderOrder = 5;
  return mesh;
}
