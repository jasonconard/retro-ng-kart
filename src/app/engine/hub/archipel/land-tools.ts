/**
 * Les outils du terrain d'une île construite (onglets Relief et Biomes) : poser, tourner,
 * régler une forme ; adoucir ; peindre, remplir, prélever, lisser. Un geste entier (un
 * glisser, un curseur tiré) se voit au fur et à mesure et s'annule d'un coup. Ce qui
 * est posé, l'historique, l'enregistrement : archipel.service.ts (LandHost).
 */
import { Signal, computed, signal } from "@angular/core";
import { GRASS, LAND_TOP, Land } from "./land";
import {
  Brush,
  LandGrid,
  PAINTS,
  Paint,
  emptyGrid,
  evenStroke,
  fill,
  gridAt,
  isEmpty,
  paintIndex,
  paintStroke,
  softStroke,
} from "./paint";
import { LEVEL_HEIGHT } from "./pieces";
import { type Coast, offShore, shoreDistance } from "./plot-shape";
import {
  MAX_SHAPES,
  Shape,
  ShapeFault,
  ShapeKind,
  clampShape,
  newShape,
  shapeAt,
  shapeFault,
} from "./shapes";
import type { Aim } from "./track";
import { TRACK_LIFT } from "./track-line";

export type ReliefTool = "place" | "pick" | "soften" | "erase";
export type BiomeTool = "paint" | "fill" | "sample" | "even";
export type LandTab = "relief" | "biomes";

export interface Place {
  x: number;
  y: number;
}

/** Ce que les outils changent */
export interface LandSave {
  shapes: readonly Shape[];
  soft: LandGrid | null;
  paint: LandGrid | null;
}

/** Ce que montre l'île pendant un geste (HubArchipel) */
export interface LandView {
  /** La forme tenue sous le pointeur ; `bad` : elle ne va pas là */
  holdShape(shape: Shape | null, bad?: boolean): void;
  chooseShape(shape: Shape | null): void;
  /** Le tour du pinceau */
  brushAt(place: Place | null, radius: number): void;
  /** Les courbes de niveau */
  showLevels(shown: boolean): void;
}

export interface LandHost {
  readonly save: Signal<LandSave>;
  /** La côte de l'île de maintenant (plot-shape.ts) */
  coast(): Coast;
  /** Le sol montré */
  land(): Land;
  view(): LandView | null;
  /** Montré, pas encore gardé (un geste en cours) */
  preview(change: Partial<LandSave>): void;
  /** Gardé : une étape de l'historique */
  apply(change: Partial<LandSave>): void;
  /** Les biomes découverts sur l'île principale */
  readonly known: Signal<ReadonlySet<Paint>>;
}

/** Les réglages d'une forme (px, degrés ; rondeur de 0 à 1) */
export type Tuning = Partial<Pick<Shape, "size" | "height" | "round" | "dir">>;

const SETTINGS = ["size", "height", "round", "dir"] as const;

/** Un pinceau, du plus petit au plus grand rayon (px) */
export const BRUSH_RADIUS = [24, 360] as const;
/** Tourner, agrandir, monter d'un cran (touches, manette) */
const TURN_STEP = 15;
const GROW_STEP = 1.1;
const LIFT_STEP = 6;
/** Un toucher, un trait du pinceau qui adoucit : autant à chaque passage */
const SOFT_FORCE = 0.25;
/** Une crique visée d'aussi près de la côte (px) s'y met */
const COAST_REACH = 260;

const towards = (x: number, y: number) =>
  ((Math.atan2(-x, -y) * 180) / Math.PI + 360) % 360;

/**
 * Le point du sol visé : le premier, le long du regard, où le terrain monte jusqu'à lui.
 * Sans relief devant, celui du niveau de la mer ; null : le ciel
 */
export function groundPoint(
  aim: Aim,
  height: (x: number, y: number) => number
): Place | null {
  const at = (h: number) => aim((h - GRASS - TRACK_LIFT) / LEVEL_HEIGHT);
  const under = (h: number) => {
    const place = at(h);
    return !!place && height(place.x, place.y) >= h;
  };
  const step = 12;
  for (let h = LAND_TOP; h > 0; h -= step) {
    if (!under(h)) {
      continue;
    }
    let [low, high] = [h, h + step];
    for (let k = 0; k < 5; k++) {
      const middle = (low + high) / 2;
      if (under(middle)) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return at(low);
  }
  return at(0);
}

export class LandTools {
  readonly shapes = computed(() => this.host.save().shapes);
  readonly limit = MAX_SHAPES;
  readonly known: Signal<ReadonlySet<Paint>>;

  // ---- Le relief ----

  readonly reliefTool = signal<ReliefTool>("place");
  readonly kind = signal<ShapeKind>("hill");
  /** Les réglages de la prochaine forme posée */
  private readonly model = signal<Shape>(newShape("hill", 0, 0, 0));
  /** Tournée à la main : elle garde son cap ; sinon, vers le milieu de l'île */
  private turned = false;
  private readonly chosenId = signal<number | null>(null);
  readonly chosen = computed(
    () => this.shapes().find(({ id }) => id === this.chosenId()) ?? null
  );
  /** Ce que règle le panneau : la forme choisie, sinon la prochaine posée */
  readonly tuned = computed(() => this.chosen() ?? this.model());
  /** La forme sous le pointeur ; pourquoi elle ne va pas là */
  readonly held = signal<Shape | null>(null);
  readonly fault = signal<ShapeFault | null>(null);
  readonly softBrush = signal<Brush>({ radius: 90, edge: 0.8 });

  // ---- Les biomes ----

  readonly biomeTool = signal<BiomeTool>("paint");
  readonly paint = signal<Paint>("meadow");
  readonly brush = signal<Brush>({ radius: 90, edge: 0.5 });

  private tab: LandTab | null = null;
  private at: Place | null = null;
  /** Le geste en cours : un trait, une forme déplacée, un curseur */
  private gesture: "stroke" | "move" | "tune" | null = null;
  private last: Place = { x: 0, y: 0 };
  /** Déplacée : l'écart du doigt à son milieu */
  private grip: Place = { x: 0, y: 0 };
  private changed: Partial<LandSave> = {};

  constructor(private readonly host: LandHost) {
    this.known = host.known;
  }

  /** L'onglet montré (null : un autre) ; ce qu'on tenait est rangé */
  show(tab: LandTab | null) {
    this.release();
    this.tab = tab;
    this.host.view()?.showLevels(tab === "relief");
    this.pick(null);
    this.point(null);
  }

  /** Annulé, refait : la forme choisie a pu changer, ou n'être plus là */
  restored() {
    if (this.chosenId() !== null) {
      this.pick(this.chosen());
    }
  }

  setReliefTool(tool: ReliefTool) {
    this.release();
    this.reliefTool.set(tool);
    if (tool !== "pick") {
      this.pick(null);
    }
    this.refresh();
  }

  setBiomeTool(tool: BiomeTool) {
    this.release();
    this.biomeTool.set(tool);
    this.refresh();
  }

  /** Une forme du tiroir, prête à poser */
  take(kind: ShapeKind) {
    if (kind !== this.model().kind) {
      this.model.set(newShape(kind, 0, 0, 0));
      this.turned = false;
    }
    this.kind.set(kind);
    this.setReliefTool("place");
  }

  /** Un biome du tiroir ; false : pas encore découvert */
  takePaint(paint: Paint): boolean {
    if (!this.known().has(paint)) {
      return false;
    }
    this.paint.set(paint);
    if (this.biomeTool() !== "fill") {
      this.setBiomeTool("paint");
    }
    return true;
  }

  setBrush(change: Partial<Brush>) {
    const brush = this.tab === "relief" ? this.softBrush : this.brush;
    const next = { ...brush(), ...change };
    const [min, max] = BRUSH_RADIUS;
    brush.set({
      radius: Math.max(min, Math.min(max, next.radius)),
      edge: Math.max(0, Math.min(1, next.edge)),
    });
    this.refresh();
  }

  // ---- Régler une forme ----

  /** Un curseur tiré : montré tout de suite, gardé par `release` */
  tune(change: Tuning) {
    const chosen = this.chosen();
    if (!chosen) {
      this.turned ||= change.dir !== undefined;
      this.model.set(clampShape({ ...this.model(), ...change }));
      this.refresh();
      return;
    }
    const next = clampShape({ ...chosen, ...change });
    if (SETTINGS.every((key) => next[key] === chosen[key])) {
      return; // (déjà à sa borne)
    }
    this.gesture = "tune";
    this.reshape(next);
  }

  turn(way: 1 | -1 = 1) {
    this.step({ dir: (this.tuned().dir + way * TURN_STEP + 360) % 360 });
  }

  grow(way: 1 | -1) {
    this.step({ size: this.tuned().size * GROW_STEP ** way });
  }

  lift(way: 1 | -1) {
    this.step({ height: this.tuned().height + way * LIFT_STEP });
  }

  /** Un cran, gardé aussitôt ; refusé, son motif reste jusqu'au geste suivant */
  private step(change: Tuning) {
    this.tune(change);
    const fault = this.fault();
    this.release();
    this.fault.set(fault);
  }

  removeChosen() {
    const chosen = this.chosen();
    if (chosen) {
      this.erase(chosen);
    }
  }

  // ---- Le pointeur ----

  /** Le pointeur bouge (null : hors de l'île, un bouton) */
  point(aim: Aim | null) {
    this.at = aim && this.tab ? this.ground(aim) : null;
    if (!this.gesture) {
      this.refresh();
    }
  }

  /** Un clic, un toucher : l'outil choisi, là. True : quelque chose a changé */
  use(aim: Aim): boolean {
    this.point(aim);
    const { at } = this;
    if (!at) {
      return false;
    }
    return this.tab === "relief" ? this.useRelief(at) : this.useBiome(at);
  }

  /** Un doigt qui glisse depuis là : à l'outil (true), ou à la vue (false) */
  grab(aim: Aim): boolean {
    const at = this.tab ? this.ground(aim) : null;
    if (!at) {
      return false;
    }
    this.release();
    const tool = this.tab === "relief" ? this.reliefTool() : this.biomeTool();
    if (tool === "soften" || tool === "paint" || tool === "even") {
      this.gesture = "stroke";
      this.last = at;
      this.stroke(at);
      return true;
    }
    if (tool !== "pick") {
      return false;
    }
    const chosen = this.chosen();
    const under =
      chosen && shapeAt([chosen], at.x, at.y)
        ? chosen
        : shapeAt(this.shapes(), at.x, at.y);
    if (!under) {
      return false;
    }
    this.pick(under);
    this.gesture = "move";
    this.grip = { x: under.x - at.x, y: under.y - at.y };
    return true;
  }

  /** Le doigt tenu glisse jusque-là */
  pull(aim: Aim) {
    const at = this.ground(aim);
    if (!at) {
      return;
    }
    this.at = at;
    if (this.gesture === "stroke") {
      this.stroke(at);
      this.refresh();
    } else if (this.gesture === "move") {
      const chosen = this.chosen();
      if (chosen) {
        this.reshape(
          this.settled(chosen, at.x + this.grip.x, at.y + this.grip.y)
        );
      }
    }
  }

  /** Le geste fini (le doigt levé, le curseur lâché) : gardé en une fois */
  release() {
    const { gesture, changed } = this;
    this.gesture = null;
    this.changed = {};
    if (gesture && Object.keys(changed).length > 0) {
      const id = this.chosenId();
      this.host.apply(changed);
      this.chosenId.set(id);
      this.host.view()?.chooseShape(this.chosen());
    }
    this.fault.set(null);
  }

  // ---- ----

  private ground(aim: Aim): Place | null {
    const { heights } = this.host.land();
    return groundPoint(aim, (x, y) => heights[gridAt(x, y)] ?? 0);
  }

  private useRelief(at: Place): boolean {
    const under = shapeAt(this.shapes(), at.x, at.y);
    switch (this.reliefTool()) {
      case "place": {
        const shape = this.held();
        if (!shape || this.fault()) {
          return false;
        }
        this.host.apply({ shapes: [...this.shapes(), shape] });
        // (posée : aussitôt réglable, déplaçable)
        this.setReliefTool("pick");
        this.pick(shape);
        return true;
      }
      case "pick": {
        this.pick(under);
        return false;
      }
      case "erase": {
        if (under) {
          this.erase(under);
        }
        return !!under;
      }
      case "soften": {
        return this.dab(at);
      }
    }
  }

  private useBiome(at: Place): boolean {
    switch (this.biomeTool()) {
      case "paint":
      case "even": {
        return this.dab(at);
      }
      case "sample": {
        const value = this.host.land().biomes[gridAt(at.x, at.y)] ?? 0;
        if (value > 0 && this.known().has(PAINTS[value - 1])) {
          this.paint.set(PAINTS[value - 1]);
          this.setBiomeTool("paint");
        }
        return false;
      }
      case "fill": {
        const grid = this.host.save().paint ?? emptyGrid();
        const next = fill(
          grid,
          this.shown(grid),
          gridAt(at.x, at.y),
          paintIndex(this.paint())
        );
        if (next === grid) {
          return false;
        }
        this.host.apply({ paint: next });
        return true;
      }
    }
  }

  /** Un toucher de pinceau, gardé aussitôt */
  private dab(at: Place): boolean {
    this.gesture = "stroke";
    this.last = at;
    this.stroke(at);
    const touched = Object.keys(this.changed).length > 0;
    this.release();
    return touched;
  }

  private stroke(to: Place) {
    const from = this.last;
    this.last = to;
    const save = this.host.save();
    if (this.tab === "relief") {
      const grid = save.soft ?? emptyGrid();
      const next = softStroke(grid, from, to, this.softBrush(), SOFT_FORCE);
      this.change(next === grid ? {} : { soft: next });
      return;
    }
    const grid = save.paint ?? emptyGrid();
    const next =
      this.biomeTool() === "even"
        ? evenStroke(grid, this.shown(grid), from, to, this.brush())
        : paintStroke(grid, from, to, this.brush(), paintIndex(this.paint()));
    this.change(next === grid ? {} : { paint: next });
  }

  /** Les biomes montrés, un trait tout juste peint compris */
  private shown(grid: LandGrid): LandGrid {
    const { biomes } = this.host.land();
    return isEmpty(grid)
      ? biomes
      : biomes.map((value, k) => (value > 0 && grid[k] > 0 ? grid[k] : value));
  }

  private change(change: Partial<LandSave>) {
    if (Object.keys(change).length > 0) {
      this.changed = { ...this.changed, ...change };
      this.host.preview(change);
    }
  }

  /** La forme choisie, changée sur place ; refusée, elle reste comme elle était */
  private reshape(shape: Shape) {
    const fault = shapeFault(this.shapes(), shape, this.host.coast());
    this.fault.set(fault);
    if (fault) {
      return;
    }
    this.change({
      shapes: this.shapes().map((one) => (one.id === shape.id ? shape : one)),
    });
    this.host.view()?.chooseShape(shape);
  }

  private pick(shape: Shape | null) {
    this.chosenId.set(shape?.id ?? null);
    this.host.view()?.chooseShape(shape);
  }

  private erase(shape: Shape) {
    this.host.apply({
      shapes: this.shapes().filter(({ id }) => id !== shape.id),
    });
    this.pick(null);
  }

  /** Une forme mise là ; une crique : sur la côte, tournée vers l'île */
  private settled(shape: Shape, x: number, y: number): Shape {
    const coast = this.host.coast();
    const near = Math.abs(shoreDistance(coast, x, y)) < COAST_REACH;
    if (shape.kind !== "cove" || !near) {
      return clampShape({ ...shape, x, y });
    }
    const at = offShore(coast, Math.atan2(y, x), 0);
    const kept = shape.dir - towards(shape.x, shape.y);
    return clampShape({ ...shape, ...at, dir: towards(at.x, at.y) + kept });
  }

  /** Ce qu'on tient suit le pointeur */
  private refresh() {
    const { at, tab } = this;
    const view = this.host.view();
    const placing = tab === "relief" && this.reliefTool() === "place" && at;
    let held: Shape | null = null;
    if (placing) {
      const id = this.shapes().reduce((top, one) => Math.max(top, one.id), 0);
      const model = this.model();
      held = this.settled(
        {
          ...model,
          id: id + 1,
          x: at.x,
          y: at.y,
          dir: this.turned ? model.dir : towards(at.x, at.y),
        },
        at.x,
        at.y
      );
    }
    this.held.set(held);
    this.fault.set(
      held ? shapeFault(this.shapes(), held, this.host.coast()) : null
    );
    view?.holdShape(held, !!this.fault());
    const brush =
      tab === "relief" && this.reliefTool() === "soften"
        ? this.softBrush()
        : tab === "biomes" &&
            (this.biomeTool() === "paint" || this.biomeTool() === "even")
          ? this.brush()
          : null;
    view?.brushAt(brush && at, brush?.radius ?? 0);
  }
}
