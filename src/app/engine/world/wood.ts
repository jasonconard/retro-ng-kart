import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  RepeatWrapping,
  Vector3,
} from "three";
import { AMBIENT, DIFFUSE, SUN } from "./lowpoly";

type Vec = [number, number, number];

/** World units for one repeat of the wood texture */
const GRAIN_TILE = 10;
/** The planks' shades (one in two a bit darker), the frame's, the inside's */
const PLANK = [1, 0.86];
const FRAME = 0.72;
const BRACE = 0.8;
const INSIDE = 0.4;

/**
 * Wooden props with real planks (crates): boxes with a pixel-art wood texture, the
 * grain along each board, their flat shading in their vertex colors (as the other
 * low-poly props: the sun from the south-west).
 */
export class WoodBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];
  private random: () => number;

  constructor(seed = 3) {
    let state = seed >>> 0 || 1;
    this.random = () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4_294_967_296;
    };
  }

  /**
   * A crate standing on `o` (world), turned by `r` (radians), `size` wide: planks on
   * its sides and top, a frame of boards round each face, a diagonal brace
   */
  crate(o: Vec, size: number, r: number) {
    const X = new Vector3(Math.cos(r), Math.sin(r), 0);
    const Y = new Vector3(-Math.sin(r), Math.cos(r), 0);
    const Z = new Vector3(0, 0, 1);
    const at = (x: number, y: number, z: number) =>
      new Vector3(o[0], o[1], o[2])
        .addScaledVector(X, x)
        .addScaledVector(Y, y)
        .addScaledVector(Z, z);
    const h = size / 2;
    const board = Math.max(1.2, size * 0.14);
    const planks = 4;

    // The inside (seen through the gaps between the planks)
    this.box(at(0, 0, h), [X, Y, Z], [h - 0.45, h - 0.45, h - 0.45], INSIDE);

    // Each side: horizontal planks, its frame, a brace
    for (const [n, t] of [
      [X, Y],
      [Y, X.clone().negate()],
      [X.clone().negate(), Y.clone().negate()],
      [Y.clone().negate(), X],
    ] as [Vector3, Vector3][]) {
      const face = (along: number, up: number, out: number) =>
        at(0, 0, 0)
          .addScaledVector(n, out)
          .addScaledVector(t, along)
          .addScaledVector(Z, up);
      const height = (size - 0.4) / planks;
      for (let k = 0; k < planks; k++) {
        this.box(
          face(0, 0.2 + (k + 0.5) * height, h - 0.3),
          [t, Z, n],
          [h - 0.15, height / 2 - 0.22, 0.3],
          PLANK[k % 2]
        );
      }
      // The frame: two uprights, two crosspieces
      for (const side of [-1, 1]) {
        this.box(
          face(side * (h - board / 2), h, h + 0.05),
          [Z, t, n],
          [h, board / 2, 0.35],
          FRAME
        );
        this.box(
          face(0, side < 0 ? board / 2 : size - board / 2, h + 0.05),
          [t, Z, n],
          [h - board, board / 2, 0.35],
          FRAME
        );
      }
      // The brace, corner to corner inside the frame
      const span = size - 2 * board;
      const angle = Math.atan2(span, span);
      const along = t
        .clone()
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(Z, Math.sin(angle));
      const across = new Vector3().crossVectors(n, along).normalize();
      this.box(
        face(0, h, h + 0.1),
        [along, across, n],
        [Math.hypot(span, span) / 2 - 0.3, board * 0.42, 0.3],
        BRACE
      );
    }

    // The top: planks, a frame round them
    const width = (size - 0.4) / planks;
    for (let k = 0; k < planks; k++) {
      this.box(
        at(0, -h + 0.2 + (k + 0.5) * width, size - 0.3),
        [X, Y, Z],
        [h - 0.15, width / 2 - 0.22, 0.3],
        PLANK[k % 2]
      );
    }
    for (const side of [-1, 1]) {
      this.box(
        at(0, side * (h - board / 2), size + 0.05),
        [X, Y, Z],
        [h, board / 2, 0.35],
        FRAME
      );
      this.box(
        at(side * (h - board / 2), 0, size + 0.05),
        [Y, X, Z],
        [h - board, board / 2, 0.35],
        FRAME
      );
    }
  }

  mesh(): Mesh | null {
    if (this.positions.length === 0) {
      return null;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(this.positions, 3)
    );
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.computeBoundingSphere();
    const material = new MeshBasicMaterial({
      map: WoodBuilder.texture(),
      vertexColors: true,
    });
    return new Mesh(geometry, material);
  }

  /**
   * A box: its middle, its axes (the first one: its length, the grain's way), its
   * half sizes along them, the shade of its wood
   */
  private box(
    center: Vector3,
    axes: [Vector3, Vector3, Vector3],
    half: [number, number, number],
    tint: number
  ) {
    // (each board its own part of the grain)
    const offset = [this.random() * GRAIN_TILE, this.random() * GRAIN_TILE];
    for (let i = 0; i < 3; i++) {
      for (const sign of [-1, 1]) {
        // The face: its normal along axis i, the two others across it
        const j = (i + 1) % 3;
        const k = (i + 2) % 3;
        // (the grain along the length: axis 0, else the longest one)
        const [ua, va] =
          j === 0 || (k !== 0 && half[j] >= half[k]) ? [j, k] : [k, j];
        const normal = axes[i].clone().multiplyScalar(sign);
        const corner = (su: number, sv: number): Vec => {
          const p = center
            .clone()
            .addScaledVector(axes[i], sign * half[i])
            .addScaledVector(axes[ua], su * half[ua])
            .addScaledVector(axes[va], sv * half[va]);
          return [p.x, p.y, p.z];
        };
        const uv = (su: number, sv: number): [number, number] => [
          (offset[0] + su * half[ua]) / GRAIN_TILE,
          (offset[1] + sv * half[va]) / GRAIN_TILE,
        ];
        const quad: [number, number][] = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ];
        const shade = (AMBIENT + DIFFUSE * Math.max(0, normal.dot(SUN))) * tint;
        for (const [a, b, c] of [
          [0, 1, 2],
          [0, 2, 3],
        ]) {
          for (const index of [a, b, c]) {
            const [su, sv] = quad[index];
            this.positions.push(...corner(su, sv));
            this.uvs.push(...uv(su, sv));
            this.colors.push(shade, shade, shade);
          }
        }
      }
    }
  }

  /**
   * Wood, pixel art: boards of grain along u (wavy dark lines, light streaks), a
   * few knots; it tiles
   */
  private static texture(): CanvasTexture {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#b07a40";
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const wave = Math.sin((x / size) * Math.PI * 2 + y * 0.9) * 1.2;
          const ring = (y + wave + 64) % 6;
          if (ring < 1) {
            ctx.fillStyle = "#8a5a2c";
            ctx.fillRect(x, y, 1, 1);
          } else if (ring > 4.6) {
            ctx.fillStyle = "#c48e52";
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      // Knots
      for (const [kx, ky] of [
        [9, 12],
        [25, 27],
      ]) {
        ctx.fillStyle = "#6e4420";
        ctx.fillRect(kx - 2, ky - 1, 4, 2);
        ctx.fillRect(kx - 1, ky - 2, 2, 4);
        ctx.fillStyle = "#4e2e14";
        ctx.fillRect(kx - 1, ky - 1, 2, 2);
      }
    }
    const texture = new CanvasTexture(canvas);
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    return texture;
  }
}
