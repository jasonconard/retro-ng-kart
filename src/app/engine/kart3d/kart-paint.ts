/**
 * Les peintures des karts : trois teintes et un motif, posés sur la carrosserie de tous
 * les véhicules à la place de la livrée du pilote (menu/paints.ts : leurs noms, leurs
 * prix ; design/paints : leurs dessins).
 *
 * Le motif est une planche dépliée du nez à l'arrière (1 024 px), chargée seulement si
 * elle est portée. La carrosserie est réunie en un maillage, avec exactement la recette
 * de l'emblème (même matériau, mêmes attributs, mêmes filtres) : son pipeline est déjà
 * compilé, la peinture n'en ajoute aucun. Rien n'est calculé en roulant.
 */
import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { flipWinding } from "./kart3d-merge";

const PAINTS = "assets/img/paints/";

/**
 * Les teintes de chaque peinture : le fond, la bande large, le filet (lues aussi par
 * design/paints/draw_paints.py). Les identifiants sont dans les sauvegardes : ils ne
 * changent jamais.
 */
export const PAINT_HUES: Readonly<Record<string, [string, string, string]>> = {
  // (en vente partout)
  pois: ["#e8455a", "#fff6e6", "#1f2a44"],
  bonbon: ["#fff1f4", "#ff5f8f", "#4fc3d9"],
  vache: ["#f6f1e7", "#2b2630", "#f29bb2"],
  zebre: ["#f7f4ec", "#1d1b22", "#e8a53a"],
  damier: ["#f2f0ea", "#1e1c24", "#e0332c"],
  tartan: ["#b3262e", "#1f3d2e", "#f2c63c"],
  pixels: ["#1b1f4a", "#35e0c2", "#ff4fa0"],
  pasteque: ["#ee4256", "#f4f7dc", "#2a1a1c"],
  flammes: ["#1d1a20", "#ee5a1c", "#ffd23c"],
  galaxie: ["#231a52", "#b45fe0", "#ffd86b"],
  // (à gagner : les champions des zones, et les quêtes des habitants)
  "champion-ville": ["#1d56c9", "#ffd21f", "#f4f8ff"],
  "champion-campagne": ["#b9472a", "#ffcf4d", "#7a2f1c"],
  "champion-sakura": ["#fbe3ea", "#f27ea6", "#c22f63"],
  "champion-bambou": ["#f3efcf", "#63b04a", "#1d5b36"],
  "champion-nord": ["#eef4f8", "#1f7a4d", "#2b4f8c"],
  "champion-toundra": ["#2f7f9e", "#bfe9f2", "#ffffff"],
  "champion-montagne": ["#d08a38", "#5f6b7a", "#ffffff"],
  "champion-volcan": ["#241d22", "#ff5a1a", "#ffc93a"],
  "champion-basalte": ["#4a4f5e", "#43c0b2", "#8a6fd6"],
  "champion-gres": ["#86d6c6", "#e0713a", "#fffdf6"],
  "champion-desert": ["#fbe2ad", "#e2a04a", "#c9482a"],
  "champion-sud": ["#b6e02a", "#c4ccd4", "#2f3a34"],
  "champion-cote": ["#1f4f8f", "#f3f8fb", "#d8342f"],
  "quetes-ile": ["#cda26a", "#fbf3df", "#c8432f"],
  // (le carnet de fête de la kermesse)
  kermesse: ["#d8342f", "#fff3d6", "#ffc93a"],
  // (le Cratère de la météorite, sa quête et ses défis)
  meteorite: ["#5a3aa0", "#b48cff", "#e4ccff"],
  // (l'or d'une coupe)
  "coupe-neon": ["#14101f", "#ff2fa0", "#25e6ff"],
  "coupe-prestige": ["#14213f", "#f6ecd6", "#d9a63a"],
  "coupe-sauvage": ["#ff8a1f", "#2a1c14", "#5fd13a"],
  "coupe-galaxie": ["#3a2a9c", "#ffd23f", "#f4f0ff"],
  "coupe-mystere": ["#0b6f66", "#d79bff", "#ffe9a8"],
  // (chez un seul marchand : les spécialités des zones)
  "zone-ville-metro": ["#f4f2ec", "#1f7ad8", "#20222a"],
  "zone-campagne-vichy": ["#fdf8ee", "#d8342f", "#f4c430"],
  "zone-sakura-koi": ["#fdf8f0", "#f0642a", "#26222a"],
  "zone-bambou-panda": ["#9fd07a", "#26262c", "#2f7a3f"],
  "zone-nord-tricot": ["#b8242e", "#fbf6ea", "#2f7d4f"],
  "zone-toundra-aurore": ["#121c48", "#3fe0a0", "#a05fe8"],
  "zone-montagne-fromage": ["#f8cf4a", "#dc9a26", "#b5602a"],
  "zone-volcan-obsidienne": ["#1e1a2c", "#6a4a9c", "#ff7a3c"],
  "zone-basalte-vitrail": ["#2a8fb0", "#d8523c", "#f0b83a"],
  "zone-gres-ecailles": ["#1f6f5c", "#4fc09a", "#f2c14a"],
  "zone-desert-tapis": ["#a32a34", "#f0dfb8", "#e8a02e"],
  "zone-sud-chantier": ["#f8bf1e", "#26262a", "#8d969e"],
  "zone-cote-mariniere": ["#fbf8f0", "#1f3566", "#d8342f"],
  "zone-ciel-aube": ["#ffc2a8", "#ff8fa6", "#ffe08a"],
};

/** Celles qui brillent la nuit : leur seconde planche, `<id>-nuit`, claire sur du noir */
const SHINING: ReadonlySet<string> = new Set(["meteorite"]);

export function shiningSheet(paint: string | null): string | null {
  return paint && SHINING.has(paint) ? `${paint}-nuit` : null;
}

/** Celles qui sèment des étoiles dans les sauts */
export function isStarry(paint: string | null): boolean {
  return paint === "meteorite";
}

/**
 * La lueur de la carrosserie peinte `coat` : la même géométrie, à peine plus grande, sa
 * planche ajoutée. La recette du néon (kart3d.ts) : aucun pipeline de plus.
 */
export function shineOver(coat: Mesh, map: Texture): Mesh {
  const shine = new Mesh(
    coat.geometry,
    new MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  );
  shine.name = "shine";
  shine.scale.setScalar(1.004);
  shine.visible = false;
  return shine;
}

export function isPaint(id: string | undefined): id is string {
  return !!id && Object.hasOwn(PAINT_HUES, id);
}

/**
 * Les pièces qui prennent le motif : la carrosserie peinte de chaque véhicule, sa bande
 * large (elle couperait le motif en deux), et la coque de ceux qui n'ont presque pas de
 * carrosserie (les bordés du drakkar, la chair de la carotte). Le filet garde sa teinte.
 */
const COAT =
  /_(paint|stripe)$|^drakkar_(oak|oakDark)$|^carotte_(flesh|skin|ridge)$|^(rover|fusee)_shell$/;

/** Le motif penché d'autant vers l'avant en descendant : les faces avant en ont aussi */
const SLANT = 0.35;

/**
 * Le point de la planche posé en (x, y, z) sur une carrosserie de boîte `box` (nez vers
 * +z) : u de l'arrière (0) au nez (1) ; v fait le tour, du bas du flanc droit (0) au
 * milieu du dessus (0,5) puis au bas du flanc gauche (1). Continu partout sauf dessous :
 * le motif n'a aucune couture visible.
 */
export function paintUv(
  x: number,
  y: number,
  z: number,
  box: Box3
): [number, number] {
  const w = Math.max(1e-6, (box.max.x - box.min.x) / 2);
  const h = Math.max(1e-6, box.max.y - box.min.y);
  const l = Math.max(1e-6, box.max.z - box.min.z);
  const down = box.max.y - y;
  const u = (z - box.min.z + SLANT * down) / (l + SLANT * h);
  // (vu d'un axe sous la carrosserie : du dessus au flanc sans saut)
  const across = (x - (box.min.x + box.max.x) / 2) / w;
  const up = (y - box.min.y) / h / 2 + 0.5;
  const side = Math.abs(across);
  // (un quart de la planche par flanc, la moitié pour le dessus)
  const arc =
    side <= up ? (side / up) * 0.25 : 0.25 + (1 - up / side) * 2 * 0.25;
  return [
    Math.min(1, Math.max(0, u)),
    0.5 + Math.sign(across) * Math.min(0.5, arc),
  ];
}

const inverse = new Matrix4();
const relative = new Matrix4();
const point = new Vector3();

/** La pièce et tous ses parents jusqu'à `top` : visibles */
function shown(o: Object3D, top: Object3D): boolean {
  for (let p: Object3D | null = o; p && p !== top; p = p.parent) {
    if (!p.visible) {
      return false;
    }
  }
  return true;
}

/**
 * La carrosserie de `model` réunie sous `body` en un maillage au motif `map` ; ses
 * pièces enlevées. `apart` : ce qui bouge seul (le volant), laissé. Null : rien à peindre.
 */
export function paintBody(
  model: Object3D,
  body: Object3D,
  apart: readonly Object3D[],
  map: Texture,
  gradientMap: DataTexture
): Mesh | null {
  body.updateWorldMatrix(true, true);
  inverse.copy(body.matrixWorld).invert();
  const pieces: Mesh[] = [];
  const look = (o: Object3D) => {
    if (apart.includes(o)) {
      return;
    }
    const mesh = o as Mesh;
    if (
      mesh.isMesh &&
      !Array.isArray(mesh.material) &&
      COAT.test(mesh.material.name) &&
      shown(mesh, body)
    ) {
      pieces.push(mesh);
    }
    o.children.forEach((child) => look(child));
  };
  look(model);
  const box = new Box3();
  const parts = pieces.map((mesh) => {
    const flat = mesh.geometry.index
      ? mesh.geometry.toNonIndexed()
      : mesh.geometry.clone();
    for (const name of Object.keys(flat.attributes)) {
      if (name !== "position" && name !== "normal") {
        flat.deleteAttribute(name);
      }
    }
    relative.multiplyMatrices(inverse, mesh.matrixWorld);
    flat.applyMatrix4(relative);
    if (relative.determinant() < 0) {
      flipWinding(flat);
    }
    box.union(new Box3().setFromBufferAttribute(positions(flat)));
    return flat;
  });
  const count = parts.reduce((sum, part) => sum + positions(part).count, 0);
  if (count === 0) {
    return null;
  }
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let at = 0;
  for (const part of parts) {
    const from = positions(part);
    position.set(from.array, at * 3);
    normal.set((part.getAttribute("normal") as BufferAttribute).array, at * 3);
    for (let i = 0; i < from.count; i++) {
      point.fromBufferAttribute(from, i);
      uv.set(paintUv(point.x, point.y, point.z, box), (at + i) * 2);
    }
    at += from.count;
    part.dispose();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  // (la recette de l'emblème, à l'identique : kart3d.ts, toonify)
  const coat = new Mesh(
    geometry,
    new MeshToonMaterial({ map, gradientMap, alphaTest: 0.5 })
  );
  coat.name = "coat";
  coat.castShadow = true;
  for (const mesh of pieces) {
    if (mesh.children.length === 0) {
      mesh.removeFromParent();
    } else {
      (mesh.material as MeshToonMaterial).visible = false;
    }
    (mesh.material as MeshToonMaterial).dispose();
  }
  body.add(coat);
  return coat;
}

function positions(geometry: BufferGeometry): BufferAttribute {
  return geometry.getAttribute("position") as BufferAttribute;
}

// ---- les planches (chacune une fois, rendue quand plus aucun kart ne la porte) ----

const sheets = new Map<
  string,
  { worn: number; map: Promise<Texture | null> }
>();

/** La planche de la peinture, comptée comme portée ; null : absente */
export function takePaint(id: string): Promise<Texture | null> {
  let sheet = sheets.get(id);
  if (!sheet) {
    sheet = {
      worn: 0,
      map: new TextureLoader()
        .loadAsync(PAINTS + id + ".webp")
        .then((t) => {
          t.magFilter = NearestFilter;
          t.colorSpace = SRGBColorSpace;
          return t;
        })
        .catch(() => null),
    };
    sheets.set(id, sheet);
  }
  sheet.worn++;
  return sheet.map;
}

/** Un kart ne la porte plus : la dernière fois, sa mémoire rendue */
export function dropPaint(id: string) {
  const sheet = sheets.get(id);
  if (!sheet || --sheet.worn > 0) {
    return;
  }
  sheets.delete(id);
  void sheet.map.then((t) => t?.dispose());
}
