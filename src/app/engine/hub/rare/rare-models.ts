import { BufferGeometry, MeshBasicMaterial } from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { bigEgg, egg, tube } from "../hub-wildlife";

/**
 * Les modèles des animaux rares (rare-animals.ts), tournés vers +x, leurs pieds en
 * z = 0, en px du jeu. Low-poly, une couleur par facette, éclairés par l'île ; ce qui
 * bouge est à part, son pivot à l'origine.
 */
export function build(
  draw: (b: LowPolyBuilder) => void,
  seed = 3
): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed);
  b.albedo = true;
  draw(b);
  const mesh = b.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  return mesh.geometry;
}

export const INK = "#1d1f2b";

// ---- Le mouton nuage : son nuage autour de l'origine (il flotte) ----

const CLOUD = "#f7fbff";
const CLOUD_SHADE = "#d3deec";

export function cloudSheep(): BufferGeometry {
  return build((b) => {
    // (sa laine claire même à l'ombre, vue d'en dessous : un vrai nuage)
    egg(b, [-0.5, 0, 0.6], 6.4, 3.8, 3.6, CLOUD_SHADE, CLOUD, true);
    for (const [x, y, z, r] of [
      [-4.6, 2.2, 1.6, 2.5],
      [-4.4, -2.3, 1.4, 2.6],
      [-1.4, 2.9, 2.6, 2.8],
      [-1, -3, 2.5, 2.7],
      [2.4, 2.4, 2, 2.4],
      [2.6, -2.3, 2.1, 2.4],
      [-2.6, 0, 4, 2.7],
      [1, 0, 4, 2.5],
      [-7, 0, 1.8, 1.7],
    ]) {
      egg(b, [x, y, z], r, r, r * 0.86, CLOUD_SHADE, CLOUD, true);
    }
    // (sa tête, ses oreilles, sa houppette)
    egg(b, [6.4, 0, 2.2], 2.1, 1.35, 1.5, INK);
    egg(b, [5.6, 0, 3.9], 1.5, 1.5, 1.1, CLOUD_SHADE, CLOUD, true);
    for (const y of [-1, 1]) {
      b.tri(
        [5.6, y * 1, 2.9],
        [6.3, y * 1.1, 2.6],
        [5.5, y * 3, 2.3],
        INK,
        true
      );
      egg(b, [7.3, y * 0.85, 2.8], 0.42, 0.36, 0.5, "#ffffff");
      egg(b, [7.6, y * 0.9, 2.8], 0.2, 0.2, 0.26, INK);
      for (const x of [-3.2, 2.6]) {
        tube(
          b,
          [
            [x, y * 1.7, -1.2],
            [x, y * 1.7, -5],
          ],
          [0.62, 0.5],
          INK,
          5
        );
      }
    }
  });
}

/** Ses trois gouttes, vexé : sous lui */
export function rainDrops(): BufferGeometry {
  return build((b) => {
    for (const [x, y, z] of [
      [-3, 1, 0],
      [0.5, -1.4, -3.4],
      [3, 0.8, -1.2],
    ]) {
      egg(b, [x, y, z], 0.85, 0.85, 1, "#58b8f2", "#9fdcff", true);
      b.pyramid([x, y, z + 0.6], 1.1, 1.8, 0.4, "#58b8f2");
    }
  });
}

// ---- Le yéti timide ----

// (chauds : l'ombre de la neige les bleuit)
const FUR = "#fffaf0";
const FUR_SHADE = "#fbeedd";
const SKIN = "#a9b8d0";
const BLUSH = "#f59ab0";

export function yetiBody(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 9.6], 7, 8.4, 8, FUR_SHADE, "z", FUR);
    bigEgg(b, [0.6, 0, 18], 5.4, 6.2, 5, FUR_SHADE, "z", FUR);
    egg(b, [2.6, 0, 9.6], 5, 5.4, 5.6, "#fff3e2", FUR);
    // (son visage, ses joues, sa bouche en rond, ses yeux écarquillés)
    egg(b, [3.8, 0, 17.6], 2.4, 4.1, 3, SKIN);
    egg(b, [6, 0, 15.9], 0.5, 0.9, 0.7, INK);
    for (const y of [-1, 1]) {
      egg(b, [5.5, y * 1.6, 18.6], 0.8, 1.05, 1.25, "#ffffff");
      egg(b, [6.15, y * 1.5, 18.5], 0.35, 0.5, 0.65, INK);
      egg(b, [5.2, y * 3, 16.6], 0.8, 1, 0.75, BLUSH);
      // (ses jambes, ses gros pieds)
      egg(b, [0, y * 3.7, 2.6], 3, 3, 3.2, FUR_SHADE);
      egg(b, [1.6, y * 3.9, 0.9], 3.4, 2.4, 1.2, SKIN);
      // (deux petites cornes)
      tube(
        b,
        [
          [0.6, y * 4.2, 21.2],
          [0.6, y * 6, 22.6],
          [0.8, y * 6.2, 24.6],
        ],
        [0.9, 0.7, 0],
        "#e6cfa0",
        5
      );
    }
    // (sa mèche)
    for (const [y, z] of [
      [-0.9, 25.4],
      [0.6, 26.4],
      [1.8, 25],
    ]) {
      b.tri(
        [0.4, y - 0.9, 22.4],
        [0.4, y + 0.9, 22.4],
        [-0.6, y * 1.4, z],
        FUR,
        true
      );
    }
  });
}

/** Un bras, de l'épaule (l'origine) vers +y ; sa main au bout */
export function yetiArm(): BufferGeometry {
  return build((b) => {
    tube(
      b,
      [
        [0, -1, 0],
        [0.4, 4, -0.6],
        [0.8, 8.4, 0],
      ],
      [2.5, 2.4, 1.9],
      [FUR_SHADE, FUR],
      6
    );
    egg(b, [1, 9.8, 0.2], 1.5, 2.1, 2.1, SKIN);
    for (const z of [-1.3, 0.2, 1.7]) {
      egg(b, [1.1, 11.7, z], 0.7, 1.1, 0.66, SKIN);
    }
  });
}

// ---- Le macareux pirate ----

export function pirateCoin(): BufferGeometry {
  return build((b) => {
    // (debout, sa face vers x)
    b.prism([-0.16, 0, 0], [0.16, 0, 0], 0.95, 0.95, 10, "#ffd23f");
    b.prism([-0.22, 0, 0], [0.22, 0, 0], 0.55, 0.55, 8, "#e8a92c");
  });
}

export function piratePuffin(): BufferGeometry {
  return build((b) => {
    const black = "#20222c";
    bigEgg(b, [0, 0, 2.5], 1.6, 1.55, 2.1, "#f4f2ea", "z");
    bigEgg(b, [-0.62, 0, 2.7], 1.45, 1.62, 2.05, black, "z");
    b.tri([-1.6, -0.6, 1.7], [-1.6, 0.6, 1.7], [-3, 0, 1], black, true);
    egg(b, [0.45, 0, 5], 1.35, 1.25, 1.25, black);
    for (const y of [-1, 1]) {
      egg(b, [0.95, y * 0.62, 4.95], 0.75, 0.66, 0.78, "#dedbd2");
      // (ses pattes, écartées comme un vieux loup de mer)
      b.tri(
        [0.2, y * 0.6, 0.7],
        [0.2, y * 1, 0.7],
        [0.3, y * 0.85, 0.05],
        "#f0762c",
        true
      );
      b.tri(
        [0, y * 0.5, 0.08],
        [0, y * 1.3, 0.08],
        [1.3, y * 0.95, 0.08],
        "#f0762c",
        true
      );
    }
    // (un œil, et son bandeau)
    egg(b, [1.6, -0.62, 5.15], 0.16, 0.22, 0.26, INK);
    egg(b, [1.5, 0.66, 5.15], 0.24, 0.42, 0.44, INK);
    tube(
      b,
      [
        [1.55, 0.2, 5.6],
        [0.6, -1.2, 5.9],
        [-0.8, -0.8, 5.9],
      ],
      [0.12, 0.12, 0.12],
      INK,
      4
    );
    // (son gros bec rayé)
    for (const [x0, x1, h0, h1, c] of [
      [1.55, 2.1, 0.95, 0.8, "#4a5f8c"],
      [2.1, 2.6, 0.8, 0.5, "#f7c53a"],
      [2.6, 3.15, 0.5, 0.06, "#f0662c"],
    ] as const) {
      const at = (x: number, h: number, y: number): Vec => [
        x,
        y * 0.34,
        4.6 + h,
      ];
      for (const y of [-1, 1]) {
        b.tri(
          at(x0, -h0 * 0.8, y),
          at(x1, -h1 * 0.8, y),
          at(x1, h1, y),
          c,
          true
        );
        b.tri(at(x0, -h0 * 0.8, y), at(x1, h1, y), at(x0, h0, y), c, true);
      }
      b.tri(at(x0, h0, -1), at(x1, h1, -1), at(x1, h1, 1), c, true);
      b.tri(at(x0, h0, -1), at(x1, h1, 1), at(x0, h0, 1), c, true);
    }
    // (son tricorne, un galon d'or, un os)
    const corner = (k: number, r: number, z: number): Vec => {
      const a = (k / 6) * Math.PI * 2;
      return [0.3 + Math.cos(a) * r, Math.sin(a) * r, z];
    };
    for (let k = 0; k < 6; k++) {
      const out = (n: number) => corner(n, n % 2 ? 1.5 : 2.5, n % 2 ? 7 : 6.5);
      const low = (n: number) => corner(n, 1.15, 6);
      b.tri(low(k), low(k + 1), out(k + 1), "#2a2436", true);
      b.tri(low(k), out(k + 1), out(k), "#2a2436", true);
      const rim = (n: number): Vec => {
        const [x, y, z] = out(n);
        return [x, y, z + 0.24];
      };
      b.tri(out(k), out(k + 1), rim(k + 1), "#d9a53a", true);
      b.tri(out(k), rim(k + 1), rim(k), "#d9a53a", true);
    }
    egg(b, [0.3, 0, 6.3], 1.15, 1.15, 0.95, "#2a2436");
  });
}

/** Une aile, de l'épaule (l'origine) vers +y */
export function puffinWing(): BufferGeometry {
  return build((b) => {
    const black = "#20222c";
    b.tri([0.7, 0, 0], [-0.7, 0, 0], [-0.4, 2.7, 0], black, true);
    b.tri([0.7, 0, 0], [-0.4, 2.7, 0], [0.4, 1.9, 0.08], "#343848", true);
  });
}

// ---- Le bébé dinosaure ----

const SCALE = "#9be57f";
const SCALE_DARK = "#74c463";
const BELLY = "#f0e7b0";
const SHELL = "#f3e9cf";

export function dinoBody(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0, 0, 3.6], 2.7, 2.3, 2.5, SCALE, "z", SCALE);
    egg(b, [0.9, 0, 3.2], 2.1, 1.8, 2, BELLY);
    tube(
      b,
      [
        [-1.6, 0, 3],
        [-3.8, 0, 2],
        [-6, 0, 2.3],
        [-7.2, 0, 3.2],
      ],
      [1.5, 1, 0.5, 0],
      [SCALE, SCALE_DARK, SCALE],
      6
    );
    for (const [x, z] of [
      [-2, 5.6],
      [-3, 3.9],
      [-4.4, 3.1],
    ]) {
      b.pyramid([x, 0, z - 0.5], 1, 1.3, 0.7, "#f08a4a");
    }
    for (const y of [-1, 1]) {
      // (ses petits bras)
      tube(
        b,
        [
          [1.4, y * 1.7, 4.5],
          [2.8, y * 1.9, 4],
        ],
        [0.5, 0.36],
        SCALE_DARK,
        5
      );
    }
  });
}

/** Sa tête (l'origine : son cou), son bout de coquille */
export function dinoHead(): BufferGeometry {
  return build((b) => {
    bigEgg(b, [0.7, 0, 1.6], 2.5, 2.15, 2, SCALE, "x", SCALE);
    egg(b, [2.7, 0, 1], 1.5, 1.6, 1.1, SCALE);
    egg(b, [2.6, 0, 0.45], 1.45, 1.35, 0.7, BELLY);
    for (const y of [-1, 1]) {
      egg(b, [1.9, y * 1.55, 2.2], 0.7, 0.55, 0.85, "#ffffff");
      egg(b, [2.25, y * 1.8, 2.2], 0.45, 0.35, 0.6, INK);
      egg(b, [2.45, y * 2, 2.5], 0.14, 0.14, 0.18, "#ffffff", "#ffffff", true);
      egg(b, [2.5, y * 1.45, 1], 0.36, 0.36, 0.3, BLUSH);
      egg(b, [4.05, y * 0.5, 1.4], 0.16, 0.16, 0.16, INK);
    }
    // (sa coquille : une calotte en dents de scie)
    const n = 8;
    const rim = (k: number): Vec => {
      const a = (k / n) * Math.PI * 2;
      return [Math.cos(a) * 2.35 - 0.1, Math.sin(a) * 2.35, k % 2 ? 2.3 : 3.2];
    };
    const mid = (k: number): Vec => {
      const a = (k / n) * Math.PI * 2;
      return [Math.cos(a) * 1.6 - 0.2, Math.sin(a) * 1.6, 4.4];
    };
    for (let k = 0; k < n; k++) {
      const c = k % 3 === 0 ? "#c08a5a" : SHELL;
      b.tri(rim(k), rim(k + 1), mid(k + 1), c, true);
      b.tri(rim(k), mid(k + 1), mid(k), SHELL, true);
      b.tri(mid(k), mid(k + 1), [-0.3, 0, 5.1], SHELL, true);
    }
  });
}

/** Une patte (l'origine : sa hanche) */
export function dinoLeg(): BufferGeometry {
  return build((b) => {
    egg(b, [0, 0, -0.6], 1.15, 0.95, 1.25, SCALE_DARK);
    egg(b, [0.55, 0, -1.9], 1.25, 0.85, 0.5, SCALE_DARK);
  });
}
