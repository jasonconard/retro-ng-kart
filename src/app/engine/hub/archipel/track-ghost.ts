/**
 * Ce qui se dessine par-dessus la piste pendant la construction : la pièce tenue (en
 * bleu où elle se pose, en rouge où elle ne va pas), la pièce choisie (en orange),
 * les bouts libres (des flèches). Des tampons gardés, deux matériaux préparés au
 * chargement : rien à compiler en construisant.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Scene,
} from "three";
import { bendOnRibbon, prepareRibbon } from "../../world/antigravity";
import { Piece, TRACK_HALF, TRACK_RIM, limbsOf } from "./pieces";
import { TrackEnd, trackPath } from "./track";
import { ribbonOf } from "./track-extras";
import { PlotBase, levelHeight } from "./track-line";

export type GhostTone = "ok" | "bad" | "chosen" | "link";

export const TONES: Record<GhostTone, readonly [number, number, number]> = {
  ok: [0.21, 0.84, 1],
  bad: [1, 0.24, 0.2],
  chosen: [1, 0.66, 0.15],
  link: [0.45, 1, 0.55],
};
/** Les points d'un tracé, au plus (un looping, par pas de 8 px : 70 ; une fourche : 43) */
const POINTS = 80;
const ENDS = 64;
const WIDE = TRACK_HALF + TRACK_RIM;
const EDGE = 7;
/** Au-dessus du tablier (px) */
const LIFT = 2;
const ARROW = { from: 18, long: 46, half: 30 };

type Bands = readonly (readonly [number, number])[];
const FILL: Bands = [[-WIDE, WIDE]];
const EDGES: Bands = [
  [WIDE - EDGE, WIDE],
  [-WIDE, EDGE - WIDE],
];

export const ghostMaterial = (opacity: number) =>
  new MeshBasicMaterial({
    transparent: true,
    opacity,
    side: DoubleSide,
    depthWrite: false,
    fog: false,
  });

/** Un tampon de triangles, gardé, dessiné jusqu'où il est rempli */
export class Triangles {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly positions: Float32Array;

  constructor(triangles: number, look: MeshBasicMaterial, order: number) {
    const geometry = new BufferGeometry();
    const attribute = new Float32BufferAttribute(triangles * 9, 3);
    this.positions = attribute.array as Float32Array;
    geometry.setAttribute("position", attribute);
    geometry.setDrawRange(0, 0);
    this.mesh = new Mesh(geometry, look);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }

  /** Une bande par paire d'écarts à l'axe, le long du tracé */
  ribbon(piece: Piece, base: PlotBase, bands: Bands) {
    let n = 0;
    for (const limb of limbsOf(piece)) {
      n = this.strip(limb, base, bands, n);
    }
    this.filled(n);
  }

  /** ...d'un seul tracé, à partir de ce nombre ; rend le suivant */
  private strip(piece: Piece, base: PlotBase, bands: Bands, n: number): number {
    const path = trackPath(piece);
    const out = this.positions;
    const bent = ribbonOf(piece, base);
    const ribbon = bent && prepareRibbon(bent);
    const spot = [0, 0, 0];
    for (const [from, to] of bands) {
      for (let k = 1; k < Math.min(path.length, POINTS); k++) {
        const corner = (index: number, off: number) => {
          const point = path[index];
          const angle = (point.dir * Math.PI) / 180;
          spot[0] = base.x + point.x + Math.cos(angle) * off;
          spot[1] = -(base.y + point.y - Math.sin(angle) * off);
          spot[2] = levelHeight(base, point.level) + LIFT;
          if (ribbon) {
            bendOnRibbon(ribbon, spot);
          }
          out[n++] = spot[0];
          out[n++] = spot[1];
          out[n++] = spot[2];
        };
        corner(k - 1, from);
        corner(k, from);
        corner(k, to);
        corner(k - 1, from);
        corner(k, to);
        corner(k - 1, to);
      }
    }
    return n;
  }

  /** Une flèche à chaque bout libre, vers l'extérieur */
  arrows(ends: readonly TrackEnd[], base: PlotBase) {
    const out = this.positions;
    let n = 0;
    for (const { pose } of ends.slice(0, ENDS)) {
      const angle = (pose.dir * Math.PI) / 180;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const z = levelHeight(base, pose.level) + LIFT;
      for (const [ahead, off] of [
        [ARROW.from, ARROW.half],
        [ARROW.from, -ARROW.half],
        [ARROW.from + ARROW.long, 0],
      ]) {
        out[n++] = base.x + pose.x + sin * ahead + cos * off;
        out[n++] = -(base.y + pose.y + cos * ahead - sin * off);
        out[n++] = z;
      }
    }
    this.filled(n);
  }

  hide() {
    this.mesh.visible = false;
  }

  /** Rempli jusque-là (nombres) */
  filled(count: number) {
    const { geometry } = this.mesh;
    geometry.setDrawRange(0, count / 3);
    // (ce qui est rempli seulement part vers la carte graphique)
    const { position } = geometry.attributes as { position: BufferAttribute };
    position.clearUpdateRanges();
    position.addUpdateRange(0, count);
    position.needsUpdate = true;
    this.mesh.visible = count > 0;
  }
}

/** Une pièce peinte en transparence, son bord plus vif */
class Painted {
  private readonly fill = ghostMaterial(0.42);
  private readonly edge = ghostMaterial(0.95);
  private readonly inside: Triangles;
  private readonly border: Triangles;

  constructor(order: number) {
    this.inside = new Triangles(POINTS * 2, this.fill, order);
    this.border = new Triangles(POINTS * 4, this.edge, order + 1);
  }

  get meshes(): Object3D[] {
    return [this.inside.mesh, this.border.mesh];
  }

  show(piece: Piece | null, tone: GhostTone, base: PlotBase) {
    if (!piece) {
      this.inside.hide();
      this.border.hide();
      return;
    }
    for (const look of [this.fill, this.edge]) {
      look.color.setRGB(...TONES[tone], LinearSRGBColorSpace);
    }
    this.inside.ribbon(piece, base, FILL);
    this.border.ribbon(piece, base, EDGES);
  }

  dispose() {
    this.fill.dispose();
    this.edge.dispose();
  }
}

export class TrackGhost {
  private readonly held = new Painted(20);
  private readonly picked = new Painted(16);
  private readonly endLook = ghostMaterial(0.9);
  private readonly ends = new Triangles(ENDS, this.endLook, 14);

  constructor(
    scene: Scene,
    /** L'île qu'on construit */
    public base: PlotBase
  ) {
    this.endLook.color = new Color().setRGB(1, 0.82, 0.2, LinearSRGBColorSpace);
    scene.add(...this.meshes);
  }

  get meshes(): Object3D[] {
    return [...this.held.meshes, ...this.picked.meshes, this.ends.mesh];
  }

  hold(piece: Piece | null, tone: GhostTone) {
    this.held.show(piece, tone, this.base);
  }

  choose(piece: Piece | null) {
    this.picked.show(piece, "chosen", this.base);
  }

  free(ends: readonly TrackEnd[]) {
    this.ends.arrows(ends, this.base);
  }

  hide() {
    this.hold(null, "ok");
    this.choose(null);
    this.free([]);
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      (mesh as Mesh).geometry.dispose();
    }
    this.held.dispose();
    this.picked.dispose();
    this.endLook.dispose();
  }
}
