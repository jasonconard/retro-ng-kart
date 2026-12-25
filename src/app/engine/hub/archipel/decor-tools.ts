/**
 * Les outils du décor d'une île construite (onglet Décor) : poser, semer, choisir (puis
 * déplacer, tourner, agrandir), effacer. Un geste entier (un glisser, un curseur tiré)
 * se voit au fur et à mesure et s'annule d'un coup. Où tient un décor : decor.ts ; ce
 * qui est posé, l'historique, l'enregistrement : archipel.service.ts (DecorHost).
 */
import { Signal, computed, signal } from "@angular/core";
import {
  Decor,
  DecorFault,
  DecorGround,
  MAX_DECOR,
  MAX_DECOR_KINDS,
  clampDecor,
  decorAt,
  decorFault,
  decorOutline,
  decorRoom,
  newDecor,
  scatter,
  sowingRadius,
} from "./decor";
import { decorInfo } from "./decor-catalog";
import { Place, groundPoint } from "./land-tools";
import { heightOf } from "./land";
import type { Paint } from "./paint";
import { degrees } from "./pieces";
import type { Aim } from "./track";

export type DecorTool = "place" | "sow" | "pick" | "erase";

/** Ce que montre l'île pendant un geste (HubArchipel) */
export interface DecorView {
  /** Le tour du décor tenu ; `bad` : il ne va pas là */
  holdDecor(outline: readonly Place[] | null, bad?: boolean): void;
  chooseDecor(outline: readonly Place[] | null): void;
  /** Le tour de ce qu'on sème */
  brushAt(place: Place | null, radius: number): void;
}

export interface DecorHost {
  readonly save: Signal<{ decor: readonly Decor[] }>;
  /** Le sol montré, la piste */
  ground(): DecorGround;
  view(): DecorView | null;
  /** Dessinés, pas gardés (un geste en cours) ; `held` : montré même mal placé */
  show(decor: readonly Decor[], held: Decor | null): void;
  /** Gardés : une étape de l'historique */
  apply(decor: readonly Decor[]): void;
  /** Les biomes découverts sur l'île principale */
  readonly known: Signal<ReadonlySet<Paint>>;
}

export type DecorTuning = Partial<Pick<Decor, "scale" | "dir" | "variant">>;

/** Combien d'un coup, au moins, au plus, au départ */
export const SOW_COUNT = [2, 24, 8] as const;
const TURN_STEP = 15;
const GROW_STEP = 1.1;
/** Un trait qui sème : un coup de plus tous les tant de rayons */
const SOW_STEP = 1.3;

export class DecorTools {
  readonly decor = computed(() => this.host.save().decor);
  /** Les places prises, sur `limit` */
  readonly room = computed(() => decorRoom(this.decor()));
  readonly limit = MAX_DECOR;
  /** Les sortes différentes, sur `kindsLimit` */
  readonly kinds = computed(
    () => new Set(this.decor().map(({ kind }) => kind)).size
  );
  readonly kindsLimit = MAX_DECOR_KINDS;

  readonly tool = signal<DecorTool>("place");
  /** Le prochain décor posé, ses réglages */
  private readonly model = signal<Decor>(newDecor("oak", 0, 0, 0));
  readonly kind = computed(() => this.model().kind);
  /** Combien l'outil Semer en met d'un coup */
  readonly count = signal<number>(SOW_COUNT[2]);

  private readonly chosenId = signal<number | null>(null);
  /** Le décor choisi, tel que montré (un geste en cours compris) */
  readonly chosen = computed(
    () =>
      this.moving() ??
      this.decor().find(({ id }) => id === this.chosenId()) ??
      null
  );
  /** Ce que règle le panneau : le décor choisi, sinon le prochain posé */
  readonly tuned = computed(() => this.chosen() ?? this.model());
  /** Le décor sous le pointeur ; pourquoi il ne va pas là */
  readonly held = signal<Decor | null>(null);
  readonly fault = signal<DecorFault | null>(null);

  /** Le décor choisi, pendant qu'on le déplace ou qu'on le règle */
  private readonly moving = signal<Decor | null>(null);
  /** Un trait en cours : les décors de l'île tels qu'il les laisse */
  private stroke: readonly Decor[] | null = null;
  private last: Place = { x: 0, y: 0 };
  /** Déplacé : l'écart du doigt à son pied */
  private grip: Place = { x: 0, y: 0 };
  private active = false;
  private aim: Aim | null = null;
  private at: Place | null = null;
  /** Tournés à la main, les suivants gardent leur cap ; sinon un arbre prend le sien */
  private turned = false;
  /** Montré autrement que gardé : à remettre */
  private shown = false;
  private seed = Math.floor(Math.random() * 1e9);

  constructor(private readonly host: DecorHost) {}

  /** L'onglet montré, ou rangé */
  show(active: boolean) {
    this.release();
    this.active = active;
    this.pick(null);
    this.point(null);
  }

  /** Annulé, refait : le décor choisi a pu changer, ou n'être plus là */
  restored() {
    this.pick(this.chosen());
    this.refresh();
  }

  /** Ce décor-là se pose : son biome est découvert */
  open(kind: string): boolean {
    const { biome } = decorInfo(kind);
    return biome === null || this.host.known().has(biome);
  }

  setTool(tool: DecorTool) {
    this.release();
    this.tool.set(tool);
    if (tool !== "pick") {
      this.pick(null);
    }
    this.refresh();
  }

  /** Un décor du tiroir, prêt à poser ou à semer ; false : pas encore découvert */
  take(kind: string): boolean {
    if (!this.open(kind)) {
      return false;
    }
    if (kind !== this.kind()) {
      this.model.set(newDecor(kind, 0, 0, 0));
      this.turned = false;
    }
    this.setTool(this.tool() === "sow" ? "sow" : "place");
    return true;
  }

  setCount(count: number) {
    const [min, max] = SOW_COUNT;
    this.count.set(Math.max(min, Math.min(max, Math.round(count))));
    this.refresh();
  }

  // ---- Régler un décor ----

  /** Le décor choisi (gardé par `release`), sinon le prochain posé */
  tune(change: DecorTuning) {
    const chosen = this.chosen();
    this.turned ||= change.dir !== undefined && !chosen;
    if (chosen) {
      this.reshape({ ...chosen, ...change });
    } else {
      this.model.update((model) => clampDecor({ ...model, ...change }));
      this.refresh();
    }
  }

  turn(way: 1 | -1 = 1) {
    this.step({ dir: degrees(this.tuned().dir + way * TURN_STEP) });
  }

  grow(way: 1 | -1) {
    this.step({ scale: this.tuned().scale * GROW_STEP ** way });
  }

  /** Sa variante suivante (une autre couleur, une autre façade) */
  nextVariant(way: 1 | -1 = 1) {
    const { kind, variant } = this.tuned();
    const count = decorInfo(kind).variants.length;
    this.step({ variant: (variant + way + count) % count });
  }

  removeChosen() {
    const id = this.chosenId();
    if (id !== null) {
      this.moving.set(null);
      this.pick(null);
      this.host.apply(this.decor().filter((one) => one.id !== id));
    }
  }

  // ---- Le pointeur ----

  /** Le pointeur bouge (null : hors de l'île, un bouton) */
  point(aim: Aim | null) {
    this.aim = aim;
    this.at = aim && this.ground(aim);
    this.refresh();
  }

  /** Un clic, un toucher : l'outil choisi, là. True : quelque chose a changé */
  use(aim: Aim): boolean {
    this.point(aim);
    const under = this.under(aim);
    switch (this.tool()) {
      case "place": {
        return this.place(under);
      }
      case "sow": {
        return !!this.at && this.dab(this.at);
      }
      case "pick": {
        this.pick(under);
        return false;
      }
      case "erase": {
        if (under) {
          this.host.apply(this.decor().filter((one) => one !== under));
        }
        return !!under;
      }
    }
  }

  /** Un doigt qui glisse depuis là : à l'outil (true), ou à la vue (false) */
  grab(aim: Aim): boolean {
    const at = this.active ? this.ground(aim) : null;
    const tool = this.tool();
    if (!at || tool === "place") {
      return false;
    }
    this.release();
    if (tool === "sow") {
      this.stroke = this.decor();
      this.sow(at);
      return true;
    }
    const under = this.under(aim);
    if (!under) {
      return false;
    }
    if (tool === "erase") {
      this.stroke = this.decor();
      this.wipe(aim);
    } else {
      this.pick(under);
      this.moving.set(under);
      this.grip = { x: under.x - at.x, y: under.y - at.y };
    }
    return true;
  }

  /** Le doigt tenu glisse jusque-là */
  pull(aim: Aim) {
    const at = this.ground(aim);
    if (!at) {
      return;
    }
    this.at = at;
    const moving = this.moving();
    if (moving) {
      const { grip } = this;
      this.reshape({ ...moving, x: at.x + grip.x, y: at.y + grip.y });
    } else if (this.stroke && this.tool() === "erase") {
      this.wipe(aim);
    } else if (this.stroke) {
      const away = Math.hypot(at.x - this.last.x, at.y - this.last.y);
      if (away > this.radius() * SOW_STEP) {
        this.sow(at);
      }
      this.brush();
    }
  }

  /** Le geste fini : gardé en une fois ; un décor mal placé revient où il était */
  release() {
    const { stroke } = this;
    const moving = this.moving();
    this.stroke = null;
    this.moving.set(null);
    if (stroke && stroke !== this.decor()) {
      this.host.apply(stroke);
    } else if (moving && !this.fault() && this.differs(moving)) {
      this.host.apply(
        this.decor().map((one) => (one.id === moving.id ? moving : one))
      );
    }
    this.fault.set(null);
    this.pick(this.chosen());
    this.settle();
  }

  // ---- ----

  private ground(aim: Aim): Place | null {
    const { land } = this.host.ground();
    return groundPoint(aim, (x, y) => heightOf(land, x, y));
  }

  private under(aim: Aim | null, decor = this.decor()): Decor | null {
    return aim && decorAt(decor, aim, this.host.ground().land);
  }

  private nextId(): number {
    return this.decor().reduce((top, { id }) => Math.max(top, id), 0) + 1;
  }

  /** Posé sous le pointeur ; sur un décor déjà là : c'est lui qu'on choisit */
  private place(under: Decor | null): boolean {
    const held = this.held();
    if (!held || this.fault()) {
      if (under && !held) {
        this.setTool("pick");
        this.pick(under);
      }
      return false;
    }
    this.host.apply([...this.decor(), held]);
    this.vary();
    this.refresh();
    return true;
  }

  /** Le prochain arbre ne regarde pas du même côté que celui-ci */
  private vary() {
    const { family, foot } = decorInfo(this.kind());
    const natural =
      family === "trees" || family === "rocks" || family === "flowers";
    if (natural && typeof foot === "number" && !this.turned) {
      this.model.update((model) => ({
        ...model,
        dir: Math.floor(Math.random() * 360),
      }));
    }
  }

  private radius(): number {
    const { kind, scale } = this.model();
    return sowingRadius(kind, scale, this.count());
  }

  /** Un coup de semoir, gardé aussitôt */
  private dab(at: Place): boolean {
    this.stroke = this.decor();
    this.sow(at);
    const sown = this.stroke !== this.decor();
    const fault = this.fault();
    this.release();
    // (rien n'a poussé : pourquoi, jusqu'au prochain geste)
    this.fault.set(sown ? null : fault);
    return sown;
  }

  private sow({ x, y }: Place) {
    const { stroke } = this;
    if (!stroke) {
      return;
    }
    const { kind, variant, scale } = this.model();
    const radius = this.radius();
    const ground = this.host.ground();
    const id = stroke.reduce((top, one) => Math.max(top, one.id), 0) + 1;
    const sown = scatter(
      {
        kind,
        variant,
        scale,
        x,
        y,
        radius,
        count: this.count(),
        seed: this.seed++,
      },
      stroke,
      ground,
      id
    );
    this.last = { x, y };
    if (sown.length === 0) {
      const one = newDecor(kind, x, y, id, { variant, scale });
      this.fault.set(decorFault(one, stroke, ground) ?? "tight");
      return;
    }
    this.fault.set(null);
    this.stroke = [...stroke, ...sown];
    this.display(this.stroke, null);
  }

  private wipe(aim: Aim) {
    const { stroke } = this;
    const under = stroke && this.under(aim, stroke);
    if (under) {
      this.stroke = stroke.filter((one) => one !== under);
      this.display(this.stroke, null);
    }
  }

  /** Un cran, gardé aussitôt ; refusé, son motif reste jusqu'au geste suivant */
  private step(change: DecorTuning) {
    this.tune(change);
    const fault = this.fault();
    // (en plein déplacement : le doigt tient encore le décor)
    if (this.chosen() && !this.stroke) {
      this.release();
      this.fault.set(fault);
    }
  }

  private differs(decor: Decor): boolean {
    const was = this.decor().find(({ id }) => id === decor.id);
    return (
      !!was &&
      (["x", "y", "dir", "scale", "variant"] as const).some(
        (key) => was[key] !== decor[key]
      )
    );
  }

  /** Le décor choisi, changé sur place ; en rouge tant qu'il ne va pas là */
  private reshape(change: Decor) {
    const decor = clampDecor(change);
    const fault = decorFault(decor, this.decor(), this.host.ground());
    this.moving.set(decor);
    this.fault.set(fault);
    this.display(
      this.decor().filter(({ id }) => id !== decor.id),
      decor
    );
    const view = this.host.view();
    const outline = decorOutline(decor);
    view?.holdDecor(fault ? outline : null, true);
    view?.chooseDecor(fault ? null : outline);
  }

  private pick(decor: Decor | null) {
    this.chosenId.set(decor?.id ?? null);
    this.host.view()?.chooseDecor(decor && decorOutline(decor));
  }

  private display(decor: readonly Decor[], held: Decor | null) {
    this.shown = true;
    this.host.show(decor, held);
  }

  /** L'île telle qu'elle est gardée, si elle se montrait autrement */
  private settle() {
    if (this.shown) {
      this.shown = false;
      this.host.show(this.decor(), null);
    }
    this.host.view()?.holdDecor(null);
  }

  /** Rien en main : le décor visé, entouré (en rouge, celui qu'on va effacer) */
  private hover(aim: Aim | null) {
    this.held.set(null);
    this.fault.set(null);
    this.settle();
    const under = this.active ? this.under(aim) : null;
    if (under && under.id !== this.chosenId()) {
      this.host.view()?.holdDecor(decorOutline(under), this.tool() === "erase");
    }
  }

  private brush() {
    const sowing = this.active && this.tool() === "sow";
    this.host.view()?.brushAt(sowing ? this.at : null, this.radius());
  }

  /** Ce qu'on tient suit le pointeur */
  private refresh() {
    const { at } = this;
    this.brush();
    if (this.stroke || this.moving()) {
      return;
    }
    const tool = this.tool();
    if (!this.active || !at || tool !== "place") {
      this.hover(tool === "pick" || tool === "erase" ? this.aim : null);
      return;
    }
    const held = clampDecor({
      ...this.model(),
      id: this.nextId(),
      x: Math.round(at.x),
      y: Math.round(at.y),
    });
    const fault = decorFault(held, this.decor(), this.host.ground());
    if (fault === "tight" && this.under(this.aim)) {
      // (un décor déjà là : c'est lui qu'on vise)
      this.hover(this.aim);
      return;
    }
    this.held.set(held);
    this.fault.set(fault);
    this.display(this.decor(), held);
    this.host.view()?.holdDecor(decorOutline(held), !!fault);
  }
}
