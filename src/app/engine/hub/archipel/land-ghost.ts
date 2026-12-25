/**
 * Ce qui se dessine sur le terrain pendant la construction : la forme tenue (en bleu où
 * elle se pose, en rouge où elle ne va pas), l'anneau doré de la forme choisie, le tour
 * du pinceau. Les tampons et les matériaux de track-ghost.ts : rien à compiler.
 */
import { LinearSRGBColorSpace, Mesh, Object3D, Scene } from "three";
import { contours } from "./contours";
import { GRASS, Land, heightOf } from "./land";
import type { Place } from "./land-tools";
import { Shape, liftOf, outlineOf } from "./shapes";
import { GhostTone, TONES, Triangles, ghostMaterial } from "./track-ghost";
import type { PlotBase } from "./track-line";

/** Un contour, au plus : les deux rives de la plus longue rivière */
const OUTLINE = 264;
/** Du milieu au bord d'une forme tenue : autant de bandes */
const BANDS = 8;
/** L'épaisseur d'un anneau, celle du pinceau (px) */
const RING = 9;
const BRUSH = 5;
const DECOR_RING = 4;
const BRUSH_POINTS = 64;
/** Au-dessus du sol (px) */
const LIFT = 3;

class Painted {
  private readonly look: ReturnType<typeof ghostMaterial>;
  private readonly triangles: Triangles;

  constructor(count: number, opacity: number, order: number, over: boolean) {
    this.look = ghostMaterial(opacity);
    // (un anneau se voit aussi derrière une montagne)
    this.look.depthTest = !over;
    this.triangles = new Triangles(count, this.look, order);
  }

  get mesh(): Mesh {
    return this.triangles.mesh;
  }

  tone(tone: GhostTone) {
    this.look.color.setRGB(...TONES[tone], LinearSRGBColorSpace);
  }

  hide() {
    this.triangles.hide();
  }

  /** Un anneau posé sur le sol, le long d'un contour fermé */
  ring(outline: readonly Place[], wide: number, base: PlotBase, land: Land) {
    const out = this.triangles.positions;
    const count = Math.min(outline.length, OUTLINE);
    let n = 0;
    const put = (x: number, y: number) => {
      out[n++] = base.x + x;
      out[n++] = -(base.y + y);
      out[n++] = base.h - GRASS + heightOf(land, x, y) + LIFT;
    };
    // (chaque point, écarté de part et d'autre du contour)
    const side = (k: number, way: number): Place => {
      const at = outline[k % count];
      const next = outline[(k + 1) % count];
      const back = outline[(k + count - 1) % count];
      const long = Math.hypot(next.x - back.x, next.y - back.y) || 1;
      const off = (way * wide) / 2 / long;
      return {
        x: at.x + (next.y - back.y) * off,
        y: at.y - (next.x - back.x) * off,
      };
    };
    for (let k = 0; k < count; k++) {
      const [a, b] = [side(k, 1), side(k, -1)];
      const [c, d] = [side(k + 1, 1), side(k + 1, -1)];
      for (const { x, y } of [a, c, d, a, d, b]) {
        put(x, y);
      }
    }
    this.triangles.filled(n);
  }

  /** Les courbes de niveau, posées sur les facettes du sol */
  contours(base: PlotBase, land: Land) {
    const out = this.triangles.positions;
    const lift = base.h - GRASS + CONTOUR_LIFT;
    let n = 0;
    contours(land, (x0, y0, x1, y1, height, strong) => {
      if (n + 18 > out.length) {
        return;
      }
      const long = Math.hypot(x1 - x0, y1 - y0) || 1;
      const wide = (strong ? STRONG : THIN) / long;
      const [ox, oy] = [(y1 - y0) * wide, (x0 - x1) * wide];
      const z = height + lift;
      const put = (x: number, y: number) => {
        out[n++] = base.x + x;
        out[n++] = -(base.y + y);
        out[n++] = z;
      };
      put(x0 + ox, y0 + oy);
      put(x1 + ox, y1 + oy);
      put(x1 - ox, y1 - oy);
      put(x0 + ox, y0 + oy);
      put(x1 - ox, y1 - oy);
      put(x0 - ox, y0 - oy);
    });
    this.triangles.filled(n);
  }

  /** Une forme telle qu'elle sera : son relief sur le sol d'ici */
  shape(shape: Shape, outline: readonly Place[], base: PlotBase, land: Land) {
    const out = this.triangles.positions;
    const river = shape.kind === "river";
    // (une rivière : d'une rive à l'autre ; sinon, du milieu au bord)
    const count = river ? outline.length / 2 : outline.length;
    const bands = river ? 2 : BANDS;
    let n = 0;
    const put = (k: number, share: number) => {
      const to = outline[k % outline.length];
      const from = river ? outline[outline.length - 1 - k] : shape;
      const x = from.x + (to.x - from.x) * share;
      const y = from.y + (to.y - from.y) * share;
      out[n++] = base.x + x;
      out[n++] = -(base.y + y);
      out[n++] =
        base.h -
        GRASS +
        heightOf(land, x, y) +
        Math.max(0, liftOf(shape, x, y)) +
        LIFT;
    };
    for (let k = 0; k < (river ? count - 1 : count); k++) {
      for (let band = 0; band < bands; band++) {
        const [near, far] = [band / bands, (band + 1) / bands];
        put(k, near);
        put(k, far);
        put(k + 1, far);
        put(k, near);
        put(k + 1, far);
        put(k + 1, near);
      }
    }
    this.triangles.filled(n);
  }

  dispose() {
    this.triangles.mesh.removeFromParent();
    this.triangles.mesh.geometry.dispose();
    this.look.dispose();
  }
}

/** Les courbes de niveau : leurs traits au plus, leur demi-largeur (px) */
const CONTOURS = 14_000;
const THIN = 1.1;
const STRONG = 2.3;
const CONTOUR_LIFT = 1.5;

export class LandGhost {
  private readonly inside = new Painted(OUTLINE * BANDS, 0.42, 20, false);
  private readonly border = new Painted(OUTLINE * 2, 0.95, 22, true);
  private readonly picked = new Painted(OUTLINE * 2, 0.95, 21, true);
  private readonly brushed = new Painted(OUTLINE * 2, 0.95, 23, true);
  /** (leur tampon, le plus gros : fait à la première ouverture de l'onglet) */
  private lines: Painted | null = null;

  private readonly scene: Scene;

  constructor(
    scene: Scene,
    /** L'île qu'on construit */
    public base: PlotBase
  ) {
    this.scene = scene;
    this.picked.tone("chosen");
    this.brushed.tone("ok");
    scene.add(...this.meshes);
  }

  get meshes(): Object3D[] {
    return [this.inside, this.border, this.picked, this.brushed].map(
      ({ mesh }) => mesh
    );
  }

  hold(shape: Shape | null, bad: boolean, land: Land) {
    if (!shape) {
      this.inside.hide();
      this.border.hide();
      return;
    }
    const outline = outlineOf(shape);
    for (const one of [this.inside, this.border]) {
      one.tone(bad ? "bad" : "ok");
    }
    this.inside.shape(shape, outline, this.base, land);
    this.border.ring(outline, RING, this.base, land);
  }

  choose(shape: Shape | null, land: Land) {
    if (shape) {
      this.picked.ring(outlineOf(shape), RING, this.base, land);
    } else {
      this.picked.hide();
    }
  }

  /** Le tour d'un décor tenu, d'un décor choisi */
  outline(points: readonly Place[] | null, tone: GhostTone, land: Land) {
    const one = tone === "chosen" ? this.picked : this.border;
    if (points) {
      one.tone(tone);
      one.ring(points, DECOR_RING, this.base, land);
    } else {
      one.hide();
    }
  }

  brush(place: Place | null, radius: number, land: Land) {
    if (!place) {
      this.brushed.hide();
      return;
    }
    const outline = Array.from({ length: BRUSH_POINTS }, (_, k) => {
      const angle = (k / BRUSH_POINTS) * 2 * Math.PI;
      return {
        x: place.x + radius * Math.cos(angle),
        y: place.y + radius * Math.sin(angle),
      };
    });
    this.brushed.ring(outline, BRUSH, this.base, land);
  }

  /** Les courbes de niveau de ce sol ; null : rangées */
  levels(land: Land | null) {
    if (!land) {
      this.lines?.hide();
      return;
    }
    if (!this.lines) {
      this.lines = new Painted(CONTOURS * 2, 0.5, 12, false);
      this.scene.add(this.lines.mesh);
    }
    this.lines.contours(this.base, land);
  }

  hide() {
    for (const one of [this.inside, this.border, this.picked, this.brushed]) {
      one.hide();
    }
    this.lines?.hide();
  }

  dispose() {
    for (const one of [this.inside, this.border, this.picked, this.brushed]) {
      one.dispose();
    }
    this.lines?.dispose();
  }
}
