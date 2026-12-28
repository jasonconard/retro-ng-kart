/**
 * Les vrais karts du jeu (Kart3d : mêmes .glb, mêmes peintures) dessinés hors ligne, sans
 * navigateur ni carte graphique : un petit traceur de triangles à deux tons, comme le
 * rendu toon du jeu. Lancé par render_paints.py, qui lui donne la liste des vues.
 */
import {
  Color,
  LoaderUtils,
  Mesh,
  MeshToonMaterial,
  Object3D,
  SkinnedMesh,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Kart3d, Kart3dLook, Kart3dState } from "../../src/app/engine/kart3d/kart3d";

declare const require: (name: string) => any;
declare const process: { argv: string[] };
const fs = require("node:fs");

interface View {
  out: string;
  look: Partial<Kart3dLook> & { driver: string; vehicle: string };
  /** L'angle autour du kart (0 : de face) et la hauteur du regard, en degrés */
  yaw: number;
  pitch: number;
  w: number;
  h: number;
  /** Mètres dans la largeur de l'image */
  wide: number;
  /** Sans son pilote */
  alone?: boolean;
  /** Le milieu de l'image, au-dessus du sol (m) */
  at?: number;
  /** Ce qu'il fait (roues tournées, turbo, voile, flotteurs…), et vu de loin */
  state?: Partial<Kart3dState>;
  far?: boolean;
}

const [, , listFile, pixels] = process.argv;
const views: View[] = JSON.parse(fs.readFileSync(listFile, "utf8"));

// (les canevas des effets : jamais dessinés ici)
const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop: () => undefined }), set: () => true }
);
(globalThis as any).document = {
  createElement: () => ({ width: 1, height: 1, getContext: () => context }),
  createElementNS: () => ({ width: 1, height: 1, getContext: () => context }),
};
(globalThis as any).self ??= globalThis;
LoaderUtils.extractUrlBase = () => "";
(GLTFLoader.prototype as any).loadAsync = function (url: string) {
  const data = new Uint8Array(fs.readFileSync("src/" + url)).buffer;
  return new Promise((done, fail) => this.parse(data, "", done, fail));
};
// (les images, déjà décodées par render_paints.py : largeur, hauteur, RGBA)
(TextureLoader.prototype as any).loadAsync = async (url: string) => {
  const name = pixels + "/" + url.replaceAll("/", "_") + ".rgba";
  if (!fs.existsSync(name)) {
    throw new Error("absente : " + url);
  }
  const raw: Uint8Array = fs.readFileSync(name);
  const head = new DataView(raw.buffer, raw.byteOffset, 8);
  const image = {
    width: head.getUint32(0, true),
    height: head.getUint32(4, true),
    data: raw.subarray(8),
  };
  return new Texture(image as any);
};

const EFFECTS = {
  flame: { on: false, color: "#ffffff" },
  neon: { on: false, color: "#ffffff" },
  trail: { on: false, color: "#ffffff" },
};
const toLinear = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const toSrgb = (c: number) =>
  255 *
  (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.min(1, c) ** (1 / 2.4) - 0.055);

const SS = 2;

async function draw(view: View) {
  const kart = await Kart3d.create({
    wheel: "classique",
    accessory: null,
    effects: EFFECTS,
    ...view.look,
  } as Kart3dLook);
  if (!kart) {
    throw new Error("pas de kart : " + view.look.vehicle);
  }
  if (view.state || view.far) {
    const state = { speed: 0, steer: 0, boost: 0, ...view.state };
    // (de loin, le pilote n'est posé qu'une image sur quatre)
    for (let k = 0; k < 4; k++) {
      kart.update(0, state, undefined, view.far);
    }
  }
  kart.group.updateMatrixWorld(true);
  const W = view.w * SS;
  const H = view.h * SS;
  const image = new Float32Array(W * H * 4);
  const depth = new Float32Array(W * H).fill(-Infinity);
  const yaw = (view.yaw * Math.PI) / 180;
  const pitch = (view.pitch * Math.PI) / 180;
  // (l'œil : devant, tourné de `yaw`, levé de `pitch`)
  const eye = new Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch)
  );
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = new Vector3().crossVectors(eye, right);
  const sun = right
    .clone()
    .multiplyScalar(-0.45)
    .addScaledVector(eye, 0.45)
    .add(new Vector3(0, 0.85, 0))
    .normalize();
  const scale = W / view.wide;
  const middle = view.at ?? 0.6;
  const a = new Vector3();
  const pts = [new Vector3(), new Vector3(), new Vector3()];
  const nor = [new Vector3(), new Vector3(), new Vector3()];
  const face = new Vector3();
  const edge = new Vector3();
  const visible = (o: Object3D | null): boolean =>
    !o || (o.visible && visible(o.parent));
  kart.group.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !visible(mesh)) {
      return;
    }
    const skinned = (mesh as SkinnedMesh).isSkinnedMesh;
    if (skinned && view.alone) {
      return;
    }
    const material = mesh.material as MeshToonMaterial;
    if (
      Array.isArray(material) ||
      !material.isMeshToonMaterial ||
      !material.visible ||
      material.transparent
    ) {
      return;
    }
    const g = mesh.geometry;
    const pos = g.getAttribute("position");
    const color = material.vertexColors ? g.getAttribute("color") : null;
    const uv = material.map ? g.getAttribute("uv") : null;
    const map = material.map?.image as any;
    const metal = (material.gradientMap?.image as any)?.width === 4;
    const count = g.index ? g.index.count : pos.count;
    const tint = material.color as Color;
    for (let t = 0; t + 2 < count; t += 3) {
      const ids = [0, 1, 2].map((k) =>
        g.index ? g.index.getX(t + k) : t + k
      );
      ids.forEach((id, k) => {
        mesh.getVertexPosition(id, pts[k]);
        pts[k].applyMatrix4(mesh.matrixWorld);
      });
      face
        .subVectors(pts[1], pts[0])
        .cross(edge.subVectors(pts[2], pts[0]))
        .normalize();
      const normals = g.getAttribute("normal");
      ids.forEach((id, k) => {
        if (skinned) {
          nor[k].copy(face);
        } else {
          nor[k]
            .fromBufferAttribute(normals, id)
            .transformDirection(mesh.matrixWorld);
        }
      });
      // (le dos des triangles : pas dessiné, comme dans le jeu)
      if (face.dot(eye) <= 0) {
        continue;
      }
      const sx = pts.map((p) => W / 2 + p.dot(right) * scale);
      const sy = pts.map(
        (p) => H / 2 - a.copy(p).setY(p.y - middle).dot(up) * scale
      );
      const sz = pts.map((p) => p.dot(eye));
      const area =
        (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0]);
      if (Math.abs(area) < 1e-9) {
        continue;
      }
      const x0 = Math.max(0, Math.floor(Math.min(...sx)));
      const x1 = Math.min(W - 1, Math.ceil(Math.max(...sx)));
      const y0 = Math.max(0, Math.floor(Math.min(...sy)));
      const y1 = Math.min(H - 1, Math.ceil(Math.max(...sy)));
      const lit = nor.map((n) => n.dot(sun));
      const r = tint.r * (color ? color.getX(ids[0]) : 1);
      const gr = tint.g * (color ? color.getY(ids[0]) : 1);
      const b = tint.b * (color ? color.getZ(ids[0]) : 1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w1 =
            ((px - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (py - sy[0])) /
            area;
          const w2 =
            ((sx[1] - sx[0]) * (py - sy[0]) - (px - sx[0]) * (sy[1] - sy[0])) /
            area;
          const w0 = 1 - w1 - w2;
          if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) {
            continue;
          }
          const z = sz[0] * w0 + sz[1] * w1 + sz[2] * w2;
          const at = y * W + x;
          if (z <= depth[at]) {
            continue;
          }
          let cr = r;
          let cg = gr;
          let cb = b;
          if (uv && map) {
            const u =
              uv.getX(ids[0]) * w0 +
              uv.getX(ids[1]) * w1 +
              uv.getX(ids[2]) * w2;
            let v =
              uv.getY(ids[0]) * w0 +
              uv.getY(ids[1]) * w1 +
              uv.getY(ids[2]) * w2;
            v = material.map!.flipY ? 1 - v : v;
            const mx = Math.floor(u * map.width);
            const my = Math.floor(v * map.height);
            const m =
              (Math.min(map.height - 1, Math.max(0, my)) * map.width +
                Math.min(map.width - 1, Math.max(0, mx))) *
              4;
            if (map.data[m + 3] < 128) {
              continue;
            }
            cr *= toLinear[map.data[m]];
            cg *= toLinear[map.data[m + 1]];
            cb *= toLinear[map.data[m + 2]];
          }
          depth[at] = z;
          const l = lit[0] * w0 + lit[1] * w1 + lit[2] * w2;
          const ramp = metal ? (l < 0 ? 0.43 : 1) : l < 0.12 ? 0.47 : 1;
          const light = 0.3 + 0.75 * ramp;
          image[at * 4] = cr * light;
          image[at * 4 + 1] = cg * light;
          image[at * 4 + 2] = cb * light;
          image[at * 4 + 3] = 1;
        }
      }
    }
  });
  const out = new Uint8Array(view.w * view.h * 4);
  for (let y = 0; y < view.h; y++) {
    for (let x = 0; x < view.w; x++) {
      const sum = [0, 0, 0, 0];
      for (let k = 0; k < SS * SS; k++) {
        const at = ((y * SS + (k >> 1)) * W + x * SS + (k & 1)) * 4;
        for (let c = 0; c < 4; c++) {
          sum[c] += image[at + c];
        }
      }
      const to = (y * view.w + x) * 4;
      for (let c = 0; c < 3; c++) {
        out[to + c] = sum[3] ? toSrgb(sum[c] / sum[3]) : 0;
      }
      out[to + 3] = (255 * sum[3]) / (SS * SS);
    }
  }
  fs.writeFileSync(view.out, out);
  kart.dispose();
}

(async () => {
  for (const view of views) {
    await draw(view);
  }
})();
