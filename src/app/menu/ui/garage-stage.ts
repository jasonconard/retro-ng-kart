import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
} from "three";

/**
 * Le décor de la vitrine du garage : le podium à anneau doré (partout), et sur les
 * configurations solides le garage lui-même (murs sombres, néons turquoise, damiers,
 * projecteurs), d'après assets/img/roam/workshop.webp. Sans lumière à calculer : ses
 * couleurs sont peintes par sommet, le tout en deux dessins.
 *
 * La caméra regarde vers -z, le kart au milieu ; la salle se resserre vers le fond.
 */

type Rgb = readonly [number, number, number];

/** Une couleur hexadécimale en lumière (le rendu la remet en sRGB), `k` fois plus vive */
function rgb(hex: string, k = 1): Rgb {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return (v <= 0.040_45 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * k;
  });
  return [r, g, b];
}

/** La même pour un matériau : ses composantes telles quelles */
export function lightOf(hex: string): Color {
  const [r, g, b] = rgb(hex);
  const color = new Color();
  color.r = r;
  color.g = g;
  color.b = b;
  return color;
}

/** Des quadrilatères colorés, réunis en une seule géométrie */
class Painter {
  private readonly at: number[] = [];
  private readonly colors: number[] = [];

  /** Quatre coins (dans le sens contraire des aiguilles, vus de devant), une teinte chacun */
  quad(corners: readonly Rgb[], tints: readonly Rgb[]) {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.at.push(...corners[k]);
      this.colors.push(...tints[k % tints.length]);
    }
  }

  /**
   * Ses quadrilatères en un dessin. `glow` : des lueurs, dont la force devient de la
   * transparence (une addition de lumière salirait le fond transparent de la vitrine).
   */
  mesh(glow = false): Mesh {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.at, 3));
    geometry.setAttribute(
      "color",
      glow
        ? new Float32BufferAttribute(this.veils(), 4)
        : new Float32BufferAttribute(this.colors, 3)
    );
    const material = new MeshBasicMaterial({
      vertexColors: true,
      transparent: glow,
      depthWrite: !glow,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = glow ? 1 : 0;
    return mesh;
  }

  /** Chaque triangle : la teinte de son sommet le plus vif, la force de chacun en alpha */
  private veils(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.colors.length; i += 9) {
      const force = [0, 3, 6].map((k) =>
        Math.max(...this.colors.slice(i + k, i + k + 3))
      );
      const top = Math.max(...force, 1e-6);
      const at = i + force.indexOf(top) * 3;
      const tint = this.colors.slice(at, at + 3).map((c) => c / top);
      for (const alpha of force) {
        out.push(...tint, Math.min(1, alpha));
      }
    }
    return out;
  }
}

/** Un mur : `u` le long (0..1), `v` la hauteur (m), `out` devant lui (m) */
type Wall = (u: number, v: number, out?: number) => Rgb;

function wall(from: readonly [number, number], to: readonly [number, number]) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const length = Math.hypot(dx, dz);
  // (la salle est à gauche quand on va de `from` à `to`)
  const nx = -dz / length;
  const nz = dx / length;
  const place: Wall = (u, v, out = 0) => [
    from[0] + dx * u + nx * out,
    v,
    from[1] + dz * u + nz * out,
  ];
  return { place, length };
}

const FLOOR = -0.14;
const CEILING = 4.6;
const NEON = "#4fe3e8";

/** Un rectangle sur un mur, plus clair en bas ou en haut selon ses deux teintes */
function panel(
  painter: Painter,
  place: Wall,
  [u0, u1, v0, v1]: readonly [number, number, number, number],
  low: Rgb,
  high = low,
  out = 0
) {
  painter.quad(
    [
      place(u0, v0, out),
      place(u1, v0, out),
      place(u1, v1, out),
      place(u0, v1, out),
    ],
    [low, low, high, high]
  );
}

/** Un mur du garage : ses montants, ses néons, ses panneaux (damier, circuits, étagère) */
function dressWall(
  solid: Painter,
  glow: Painter,
  { place, length }: ReturnType<typeof wall>,
  panels: readonly ("checker" | "circuit" | "shelf" | "door")[],
  light: number
) {
  panel(
    solid,
    place,
    [0, 1, FLOOR, CEILING],
    rgb("#0f2a33", light),
    rgb("#081419", light)
  );
  const n = panels.length;
  const m = 1 / length;
  for (const [k, kind] of panels.entries()) {
    const u0 = k / n;
    const u1 = (k + 1) / n;
    // (un montant épais entre deux panneaux, son néon le long)
    panel(
      solid,
      place,
      [u0, u0 + 0.34 * m, FLOOR, CEILING],
      rgb("#16323b", light),
      rgb("#0b1b21", light),
      0.16
    );
    panel(
      solid,
      place,
      [u0 + 0.38 * m, u0 + 0.45 * m, 0.1, CEILING - 0.5],
      rgb(NEON, light * 0.95),
      rgb("#1f8f98", light),
      0.1
    );
    panel(
      glow,
      place,
      [u0 + 0.1 * m, u0 + 1.5 * m, 0, CEILING - 0.4],
      rgb(NEON, light * 0.05),
      rgb(NEON, light * 0.02),
      0.2
    );
    const a = u0 + 0.8 * m;
    const b = u1 - 0.3 * m;
    // (le cadre du panneau)
    panel(
      solid,
      place,
      [a, b, 0.7, 3.1],
      rgb("#0a1a20", light),
      undefined,
      0.05
    );
    switch (kind) {
      case "checker": {
        const columns = 8;
        const rows = 6;
        for (let i = 0; i < columns * rows; i++) {
          const c = i % columns;
          const r = Math.floor(i / columns);
          if ((c + r) % 2 === 0) {
            const w = (b - a - 0.16 * m) / columns;
            const h = 2.24 / rows;
            const u = a + 0.08 * m + c * w;
            const v = 0.78 + r * h;
            panel(
              solid,
              place,
              [u, u + w, v, v + h],
              rgb("#b9cdc9", light * (0.45 + r * 0.05)),
              undefined,
              0.07
            );
          }
        }

        break;
      }
      case "circuit": {
        for (const [i, [x, y, w]] of (
          [
            [0.08, 1, 0.5],
            [0.3, 1.35, 0.62],
            [0.12, 1.7, 0.4],
            [0.42, 2.05, 0.5],
            [0.1, 2.4, 0.66],
            [0.36, 2.75, 0.4],
          ] as const
        ).entries()) {
          const tint = rgb(i % 3 === 1 ? NEON : "#227f88", light * 0.8);
          const u = a + (b - a) * x;
          const end = a + (b - a) * (x + w);
          panel(solid, place, [u, end, y, y + 0.035], tint, tint, 0.07);
          panel(
            solid,
            place,
            [end, end + 0.035 * m, y - 0.3, y + 0.035],
            tint,
            tint,
            0.07
          );
        }

        break;
      }
      case "shelf": {
        const boxes = ["#2c5560", "#7a4a26", "#21424c", "#8f8a5a", "#24505c"];
        for (let row = 0; row < 3; row++) {
          const v = 0.82 + row * 0.78;
          panel(
            solid,
            place,
            [a, b, v - 0.06, v],
            rgb("#2a545f", light),
            undefined,
            0.3
          );
          for (let i = 0; i < 5; i++) {
            const w = (b - a) / 5;
            const u = a + i * w + w * 0.12;
            const h = 0.28 + (((i * 7 + row * 5) % 4) / 4) * 0.28;
            panel(
              solid,
              place,
              [u, u + w * 0.72, v, v + h],
              rgb(boxes[(i + row * 2) % boxes.length], light * 0.55),
              rgb(boxes[(i + row * 2) % boxes.length], light * 0.8),
              0.25
            );
          }
        }

        break;
      }
      default: {
        // (la grande porte du fond : un cadre lumineux, un filet orange)
        panel(
          solid,
          place,
          [a, b, FLOOR, 3.3],
          rgb("#0d2129", light),
          rgb("#071116", light),
          0.08
        );
        const t = 0.07 * m;
        const lit = rgb(NEON, light);
        panel(solid, place, [a, a + t, FLOOR, 3.3], lit, lit, 0.1);
        panel(solid, place, [b - t, b, FLOOR, 3.3], lit, lit, 0.1);
        panel(solid, place, [a, b, 3.23, 3.3], lit, lit, 0.1);
        panel(
          solid,
          place,
          [a + t * 3, b - t * 3, 2.3, 2.35],
          rgb("#e08a3c", light),
          undefined,
          0.1
        );
        for (let i = 1; i < 6; i++) {
          const v = i * 0.42 - 0.1;
          panel(
            solid,
            place,
            [a + t * 2, b - t * 2, v, v + 0.03],
            rgb("#1c3f49", light),
            undefined,
            0.09
          );
        }
        panel(
          glow,
          place,
          [a - m, b + m, FLOOR, 3.9],
          rgb(NEON, light * 0.12),
          rgb(NEON, light * 0.03),
          0.3
        );
      }
    }
  }
  // (une ligne de lumière au pied du mur, un caisson en haut)
  panel(
    solid,
    place,
    [0, 1, 0.02, 0.07],
    rgb("#2aa3ad", light),
    undefined,
    0.12
  );
  panel(
    solid,
    place,
    [0, 1, 3.45, 3.95],
    rgb("#16343d", light),
    rgb("#0c1d23", light),
    0.35
  );
  panel(
    solid,
    place,
    [0, 1, 3.42, 3.46],
    rgb("#d38b45", light * 0.8),
    undefined,
    0.36
  );
}

/** Le garage autour du podium */
export function buildRoom(): Group {
  const solid = new Painter();
  const glow = new Painter();
  // (le sol : clair sous le kart, noir au loin, les néons s'y reflètent)
  const cell = 1.25;
  for (let x = -9; x < 9; x++) {
    for (let z = -8; z < 6; z++) {
      const corners = [
        [x, z + 1],
        [x + 1, z + 1],
        [x + 1, z],
        [x, z],
      ].map(([i, j]) => [i * cell, FLOOR, j * cell] as Rgb);
      solid.quad(
        corners,
        corners.map(([px, , pz]) => {
          const near = Math.exp(-(px * px + pz * pz) / 16);
          const seam = (x + z) % 2 === 0 ? 1 : 0.88;
          return rgb("#2d6570", (0.05 + near * 0.3) * seam);
        })
      );
    }
  }
  const half = { far: 5.4, near: 8.6, back: -8.2, front: 5 };
  const back = wall([-half.far, half.back], [half.far, half.back]);
  const left = wall([-half.near, half.front], [-half.far, half.back]);
  const right = wall([half.far, half.back], [half.near, half.front]);
  dressWall(solid, glow, back, ["shelf", "door", "circuit"], 0.7);
  dressWall(solid, glow, left, ["circuit", "checker", "checker"], 1);
  dressWall(solid, glow, right, ["checker", "checker", "circuit"], 1);
  // (les reflets des néons du fond sur le sol)
  for (const x of [-4.9, -1.75, 1.75, 4.9]) {
    const lit = rgb(NEON, 0.16);
    const out: Rgb = [0, 0, 0];
    glow.quad(
      [
        [x * 1.25 - 0.22, FLOOR + 0.01, -2],
        [x * 1.25 + 0.22, FLOOR + 0.01, -2],
        [x + 0.12, FLOOR + 0.01, half.back + 0.3],
        [x - 0.12, FLOOR + 0.01, half.back + 0.3],
      ],
      [out, out, lit, lit]
    );
  }
  // (les projecteurs et leurs faisceaux, jusqu'au podium)
  for (const x of [-2.6, 0, 2.6]) {
    const lamp = rgb("#cfeff0", 0.9);
    const y = 3.75;
    const z = -3.4;
    solid.quad(
      [
        [x - 0.2, y, z],
        [x + 0.2, y, z],
        [x + 0.2, y + 0.1, z],
        [x - 0.2, y + 0.1, z],
      ],
      [lamp]
    );
    const top = rgb("#a9e4e6", 0.2);
    const end: Rgb = [0, 0, 0];
    glow.quad(
      [
        [x * 0.6 - 1.2, 0.2, z],
        [x * 0.6 + 1.2, 0.2, z],
        [x + 0.16, y, z],
        [x - 0.16, y, z],
      ],
      [end, end, top, top]
    );
  }
  const room = new Group();
  room.add(solid.mesh(), glow.mesh(true));
  return room;
}

/** Le podium : un disque sombre, son anneau doré et sa lueur ; rayon 1, au ras du sol */
export function buildPodium(): Group {
  const podium = new Group();
  const flat = new Matrix4().makeRotationX(-Math.PI / 2);
  const disc = new Mesh(
    new CylinderGeometry(1, 1.03, 0.14, 56).translate(0, -0.075, 0),
    new MeshBasicMaterial({ color: lightOf("#1a2633") })
  );
  const ring = new Mesh(
    new RingGeometry(0.985, 1.012, 72).applyMatrix4(flat),
    new MeshBasicMaterial({ color: lightOf("#ffc83d") })
  );
  const halo = new Painter();
  const steps = 48;
  const gold = rgb("#ffb02e", 0.3);
  const none: Rgb = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const at = (k: number, r: number): Rgb => {
      const angle = (k / steps) * Math.PI * 2;
      return [Math.cos(angle) * r, 0, -Math.sin(angle) * r];
    };
    halo.quad(
      [at(i, 1), at(i, 1.12), at(i + 1, 1.12), at(i + 1, 1)],
      [gold, none, none, gold]
    );
    halo.quad(
      [at(i, 0.9), at(i, 1), at(i + 1, 1), at(i + 1, 0.9)],
      [none, gold, gold, none]
    );
  }
  podium.add(disc, ring, halo.mesh(true));
  return podium;
}

/** Une lueur derrière une silhouette (face à la caméra) */
export function buildBacklight(): Mesh {
  const painter = new Painter();
  const steps = 40;
  const core = rgb("#2f8fc4", 0.75);
  const none: Rgb = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const at = (k: number, r: number): Rgb => {
      const angle = (k / steps) * Math.PI * 2;
      return [Math.cos(angle) * r, Math.sin(angle) * r, 0];
    };
    const half = rgb("#2f8fc4", 0.32);
    painter.quad(
      [at(i, 0), at(i, 0.5), at(i + 1, 0.5), at(i + 1, 0)],
      [core, half, half, core]
    );
    painter.quad(
      [at(i, 0.5), at(i, 1), at(i + 1, 1), at(i + 1, 0.5)],
      [half, none, none, half]
    );
  }
  return painter.mesh(true);
}

/** Tout rendre à la carte graphique */
export function disposeStage(group: Group | Mesh) {
  group.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
  });
}
