import { Injectable, computed, inject, signal } from "@angular/core";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { CarnetService } from "../carnet/carnet.service";
import { HubService } from "../hub.service";
import { lineLevel } from "../race/hub-race-data";
import { forgetRecord } from "../race/race-rewards";
import {
  ARCHIPEL_BACKUP_KEY,
  ARCHIPEL_STORAGE_KEY,
  PlotSave,
  cleanPlotName,
  readArchipel,
  writeArchipel,
} from "./archipel-save";
import { Decor, standing } from "./decor";
import { DecorTools } from "./decor-tools";
import { History } from "./history";
import { Land, LandPlan, landFor } from "./land";
import { LandSave, LandTools } from "./land-tools";
import { PAINTS, Paint } from "./paint";
import {
  LEVEL_HEIGHT,
  LEVEL_TOP,
  Piece,
  PieceKind,
  Pose,
  Variant,
  degrees,
  variantsOf,
} from "./pieces";
import { PLOTS } from "./plot";
import {
  Aim,
  MAX_PIECES,
  PlaceFault,
  Run,
  linkFor,
  loopOf,
  pieceAt,
  placeFault,
  runsOf,
  snap,
  trackPath,
  turnedAbout,
} from "./track";
import type { TrackStyle } from "./track-decks";
import { lineOf } from "./track-line";

export type BuildTool = "place" | "pick" | "copy" | "erase";
export type ArchipelScreen = "build" | "race";
/** Les onglets de la construction */
export type BuildTab = "relief" | "biomes" | "track" | "decor";

const [PLOT] = PLOTS;
const NAME = "Mon île";
/** Posé à l'écart, une pièce tourne d'autant (degrés) */
const TURN_STEP = 45;
/** Le kart essaie la piste à ce point de son tracé (16 px chacun) */
const TRY_FROM = 4;

/** Sur une pièce, son bout visé d'aussi près (px) : on la prolonge ; sinon, elle */
const END_REACH = 60;
/** Le trou d'un raccord visé d'aussi près (px) */
const LINK_REACH = 90;
const over = (link: Piece, aim: Aim) =>
  trackPath(link).some((point) => {
    const at = aim(point.level);
    return !!at && Math.hypot(point.x - at.x, point.y - at.y) < LINK_REACH;
  });

/** Ce qui est posé en une fois (annulé, refait en une fois) */
interface Build extends LandSave {
  pieces: readonly Piece[];
  style: TrackStyle;
  decor: readonly Decor[];
}

const planOf = ({ shapes, soft, paint, pieces }: LandPlan): LandPlan => ({
  shapes,
  soft,
  paint,
  pieces,
});

/** Ces biomes-là se peignent dès l'arrivée ; les autres, une fois découverts */
const FIRST_PAINTS: readonly Paint[] = ["meadow", "beach"];

/**
 * L'île construite du joueur (cadrage du 2026-12-25) : ses pièces, les outils de la
 * construction, son enregistrement sur l'appareil. HubArchipel la dessine et la fait
 * rouler ; l'écran (pages/hub/archipel) la commande.
 */
@Injectable({ providedIn: "root" })
export class ArchipelService {
  private readonly hub = inject(HubService);
  private readonly carnet = inject(CarnetService);

  private readonly loaded = ArchipelService.load();
  private readonly plot = signal<PlotSave>(this.loaded.plot);
  private readonly history = new History<Build>({
    pieces: this.loaded.plot.pieces,
    style: this.loaded.plot.style,
    shapes: this.loaded.plot.shapes,
    soft: this.loaded.plot.soft,
    paint: this.loaded.plot.paint,
    decor: this.loaded.plot.decor,
  });
  /** Un enregistrement mal compris : copié à part avant d'être remplacé */
  private unread = !this.loaded.known;

  /** Le terrain gardé : celui d'avant un geste en cours (les cartes) */
  private readonly kept = signal<LandPlan>(planOf(this.plot()));

  readonly pieces = computed<readonly Piece[]>(() => this.plot().pieces);
  readonly style = computed(() => this.plot().style);
  readonly name = computed(() => this.plot().name);
  readonly circuit = computed(() => this.plot().circuit);
  readonly laps = computed(() => this.plot().laps);
  readonly opponents = computed(() => this.plot().opponents);
  readonly items = computed(() => this.plot().items);

  /** L'écran ouvert au-dessus de l'île : la construction, le départ d'une course */
  readonly screen = signal<ArchipelScreen | null>(null);
  readonly building = computed(() => this.screen() !== null);
  /** L'onglet de la construction ; il reste le même d'une fois à l'autre */
  readonly tab = signal<BuildTab>("track");
  readonly tool = signal<BuildTool>("place");
  readonly kind = signal<PieceKind>("straight");
  /** La variante de la pièce tenue (pieces.ts variantsOf) */
  private readonly variant = signal(0);
  readonly shape = computed(() => {
    const variants = variantsOf(this.kind());
    return variants[this.variant() % variants.length];
  });
  /** Posée à l'écart : son cap, son niveau */
  private readonly dir = signal(180);
  readonly level = signal(0);
  private readonly chosenId = signal<number | null>(null);
  readonly chosen = computed(
    () => this.pieces().find((piece) => piece.id === this.chosenId()) ?? null
  );
  /** La pièce tenue sous le pointeur ; pourquoi elle ne se pose pas là */
  readonly held = signal<Piece | null>(null);
  readonly fault = signal<PlaceFault | null>(null);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);

  readonly loop = computed(() => loopOf(this.pieces()));
  /** La piste vue de haut, pour les cartes : le milieu de chaque suite de pièces */
  readonly sketch = computed(() => ({
    lines: runsOf(this.pieces()).map(({ parts }) => lineOf(parts)),
    style: this.style(),
    land: landFor(this.kept()),
    decor: this.plot().decor,
  }));
  /** La longueur d'un tour (px), 0 : boucle ouverte */
  readonly length = computed(() => this.loop()?.length ?? 0);
  readonly levels = computed(
    () => new Set(this.pieces().map((piece) => piece.level)).size
  );
  /** Ce qui fermerait la boucle, ou ce qui l'empêche ; null : rien à dire */
  readonly link = computed(() =>
    // (la boucle fermée, il peut rester un raccourci à relier)
    this.loop() && !this.pieces().some(({ kind }) => kind === "fork")
      ? null
      : linkFor(this.pieces(), this.nextId())
  );
  /** Le raccord proposé, sa pièce ; null : aucun */
  readonly linkPiece = computed(() => {
    const link = this.link();
    return link && "piece" in link ? link.piece : null;
  });
  /** La boucle fermée, et une droite à plat assez longue pour son départ */
  readonly ready = signal(false);
  readonly limit = MAX_PIECES;

  /** Les biomes découverts : ils se peignent, leurs décors se posent */
  private readonly known = computed<ReadonlySet<Paint>>(() => {
    const found = this.carnet.places();
    const biomes = new Set<string>([
      ...FIRST_PAINTS,
      ...CARNET_PLACES.filter(({ id }) => found[id]).map(({ biome }) => biome),
    ]);
    return new Set(PAINTS.filter((paint) => biomes.has(paint)));
  });

  /** Les outils du relief et des biomes */
  readonly land = new LandTools({
    save: this.plot,
    land: () => this.shownLand(),
    view: () => this.hub.archipel ?? null,
    preview: (change) => {
      this.plot.update((plot) => ({ ...plot, ...change }) as PlotSave);
      this.hub.setPlotLand(planOf(this.plot()), true);
    },
    apply: (change) => this.apply(change),
    known: this.known,
  });

  /** Les outils du décor */
  readonly decor = new DecorTools({
    save: this.plot,
    ground: () => ({ land: this.shownLand(), pieces: this.pieces() }),
    view: () => this.hub.archipel ?? null,
    show: (decor, held) => this.hub.setPlotDecor(decor, held),
    apply: (decor) => this.apply({ decor }),
    known: this.known,
  });

  private aim: Aim | null = null;
  /** L'écran par lequel on est entré */
  private entry: ArchipelScreen = "build";

  /** La piste enregistrée posée sur l'île dès qu'elle est prête */
  attach() {
    const lay = () => {
      this.hub.setPlotLand(this.kept(), false);
      this.hub.setPlotDecor(this.plot().decor);
      this.lay();
    };
    this.hub.onArchipel = lay;
    lay();
  }

  async open(screen: ArchipelScreen = "build"): Promise<boolean> {
    if (!(await this.hub.startBuilding(this.pieces()))) {
      return false;
    }
    this.entry = screen;
    this.show(screen);
    return true;
  }

  /** Retour : du départ d'une course à la construction si on en vient, sinon au kart */
  back() {
    if (this.screen() === "race" && this.entry === "build") {
      this.show("build");
    } else {
      this.close();
    }
  }

  /** D'un écran à l'autre, la caméra du ciel gardée */
  show(screen: ArchipelScreen) {
    this.drop();
    this.screen.set(screen);
    this.tool.set("place");
    this.showTab();
  }

  /** Un onglet de la construction ; ce qu'on tenait est rangé */
  setTab(tab: BuildTab) {
    this.drop();
    this.tab.set(tab);
    this.showTab();
  }

  private showTab() {
    const building = this.screen() === "build";
    const tab = building ? this.tab() : null;
    this.land.show(tab === "relief" || tab === "biomes" ? tab : null);
    this.decor.show(tab === "decor");
    // (les bouts libres, le raccord : l'onglet Piste seulement)
    this.hub.archipel?.ends(tab === "track" ? this.pieces() : []);
    this.refresh();
  }

  close() {
    if (!this.building()) {
      return;
    }
    this.drop();
    this.screen.set(null);
    this.hub.stopBuilding();
  }

  // ---- Les outils ----

  setTool(tool: BuildTool) {
    this.tool.set(tool);
    this.pickUp(null);
    this.refresh();
  }

  /** Une pièce du tiroir, prête à poser */
  take(kind: PieceKind) {
    this.kind.set(kind);
    this.variant.set(0);
    this.setTool("place");
  }

  /** Le pointeur bouge (null : hors de l'île, un bouton) */
  point(aim: Aim | null) {
    const tools = this.tools();
    if (tools) {
      tools.point(aim);
      return;
    }
    this.aim = aim;
    this.refresh();
  }

  /** Un doigt qui glisse depuis là : à l'outil (true), sinon à la vue */
  grab(aim: Aim): boolean {
    return this.tools()?.grab(aim) ?? false;
  }

  /** Le doigt tenu par l'outil glisse jusque-là */
  pull(aim: Aim) {
    this.tools()?.pull(aim);
  }

  /** Ce doigt levé, un curseur lâché : le geste gardé, en une étape */
  release() {
    this.tools()?.release();
  }

  /** Les outils de l'onglet ouvert ; null : la piste, ici même */
  private tools(): LandTools | DecorTools | null {
    if (this.screen() !== "build" || this.tab() === "track") {
      return null;
    }
    return this.tab() === "decor" ? this.decor : this.land;
  }

  /**
   * Un clic, un toucher : l'outil choisi, là où vise le pointeur. Poser sur une pièce
   * déjà là (loin d'un bout libre) la choisit ; au doigt, le vide rend l'outil Poser
   */
  use(aim: Aim, touch = false) {
    const tools = this.tools();
    if (tools) {
      tools.use(aim);
      return;
    }
    this.point(aim);
    const piece = pieceAt(this.pieces(), aim);
    switch (this.tool()) {
      case "place": {
        if (piece && !this.held()) {
          this.tool.set("pick");
          this.pickUp(piece);
          this.refresh();
        } else {
          this.place();
        }
        return;
      }
      case "pick": {
        this.pickUp(piece);
        if (!piece && touch) {
          this.setTool("place");
          this.point(null);
        }
        return;
      }
      case "copy": {
        if (piece && piece.kind !== "link") {
          this.kind.set(piece.kind);
          this.variant.set(
            Math.max(
              0,
              variantsOf(piece.kind).findIndex(
                (one) =>
                  one.side === piece.side &&
                  one.rise === piece.rise &&
                  !!one.half === !!piece.half
              )
            )
          );
          this.setTool("place");
        }
        return;
      }
      case "erase": {
        if (piece) {
          this.erase(piece.id);
        }
      }
    }
  }

  /** La pièce tenue posée ; false : elle ne va pas là */
  place(): boolean {
    const piece = this.held();
    if (!piece || this.fault()) {
      return false;
    }
    this.apply({ pieces: [...this.pieces(), piece] });
    return true;
  }

  /** Le raccord proposé posé : la boucle fermée */
  placeLink(): boolean {
    const link = this.link();
    if (!link || !("piece" in link)) {
      return false;
    }
    this.apply({ pieces: [...this.pieces(), link.piece] });
    return true;
  }

  /**
   * Tourner : la pièce choisie, ou celle qu'on tient, prend sa variante suivante (de
   * l'autre côté, vers le bas) ; une pièce qui n'en a qu'une pivote
   */
  turn(way: 1 | -1 = 1) {
    const chosen = this.chosen();
    if (chosen) {
      this.change(this.turned(chosen, way));
      return;
    }
    const count = variantsOf(this.kind()).length;
    if (count > 1) {
      this.variant.update((at) => (at + way + count) % count);
      this.refresh();
    } else {
      this.pivot(way);
    }
  }

  /** La pièce tenue à l'écart pivote d'un cran */
  pivot(way: 1 | -1 = 1) {
    this.dir.update((dir) => degrees(dir + way * TURN_STEP));
    this.refresh();
  }

  /** Plus haut, plus bas : la pièce choisie, ou la prochaine posée à l'écart */
  raise(by: 1 | -1) {
    const chosen = this.chosen();
    if (chosen) {
      this.change({ ...chosen, level: chosen.level + by });
      return;
    }
    this.level.update((level) => Math.max(0, Math.min(LEVEL_TOP, level + by)));
    this.refresh();
  }

  removeChosen() {
    const id = this.chosenId();
    if (id !== null) {
      this.erase(id);
    }
  }

  clear() {
    if (this.pieces().length > 0) {
      this.apply({ pieces: [] });
    }
  }

  setStyle(style: TrackStyle) {
    if (style !== this.style()) {
      this.apply({ style });
    }
  }

  undo() {
    this.release();
    this.restore(this.history.undo());
  }

  redo() {
    this.release();
    this.restore(this.history.redo());
  }

  // ---- Le nom, la course ----

  rename(name: string) {
    this.update({ name: cleanPlotName(name) || NAME });
  }

  renameCircuit(circuit: string) {
    this.update({ circuit: cleanPlotName(circuit) || this.circuit() });
  }

  setRace(race: Partial<Pick<PlotSave, "laps" | "opponents" | "items">>) {
    this.update(race);
  }

  /** La course de la boucle prête (HubService.startRace) ; null : pas de boucle */
  prepareRace(): string | null {
    const ready = this.hub.archipel?.prepareRace(
      PLOT.id,
      this.circuit(),
      this.loop()
    );
    return ready ? PLOT.id : null;
  }

  /** Le kart sur la piste, au départ (boucle ouverte : au début de la plus longue suite) */
  tryTrack(): boolean {
    const pose = this.tryPose();
    if (!pose) {
      return false;
    }
    this.drop();
    this.screen.set(null);
    this.hub.tryTrack(pose);
    return true;
  }

  private tryPose(): Pose | null {
    const { archipel } = this.hub;
    if (!archipel) {
      return null;
    }
    if (this.prepareRace()) {
      const { start } = archipel.course;
      const back = archipel.course.heights.length - 1;
      const height = lineLevel(archipel.course, back) - archipel.base.h;
      return {
        x: start.x - archipel.base.x,
        y: start.y - archipel.base.y,
        dir: start.direction,
        level: Math.max(0, Math.round(height / LEVEL_HEIGHT)),
      };
    }
    let parts: Run["parts"] = [];
    for (const run of runsOf(this.pieces())) {
      parts = run.parts.length > parts.length ? run.parts : parts;
    }
    const line = lineOf(parts);
    return line[Math.min(TRY_FROM, line.length - 1)] ?? null;
  }

  // ---- ----

  private nextId(): number {
    return this.pieces().reduce((top, piece) => Math.max(top, piece.id), 0) + 1;
  }

  private pickUp(piece: Piece | null) {
    this.chosenId.set(piece?.id ?? null);
    this.hub.archipel?.choose(piece);
  }

  private erase(id: number) {
    this.apply({ pieces: this.pieces().filter((piece) => piece.id !== id) });
  }

  private turned(piece: Piece, way: 1 | -1): Piece {
    const variants = variantsOf(piece.kind);
    const count = variants.length;
    if (count === 1) {
      return piece.kind === "link"
        ? piece
        : { ...piece, dir: degrees(piece.dir + way * TURN_STEP) };
    }
    const at = variants.findIndex(
      (one) =>
        one.side === piece.side &&
        one.rise === piece.rise &&
        !!one.half === !!piece.half
    );
    // (une fourche : l'autre côté, puis son tronc à l'autre bout)
    if (piece.kind === "fork") {
      const next: Piece = { ...piece, side: piece.side < 0 ? 1 : -1 };
      return piece.side === way ? next : turnedAbout(next);
    }
    const { half, ...rest } = piece;
    void half;
    return { ...rest, ...variants[(at + way + count) % count] };
  }

  /** La pièce choisie changée sur place ; refusée, elle reste comme elle était */
  private change(piece: Piece) {
    const fault = placeFault(this.pieces(), piece);
    this.fault.set(fault);
    if (fault) {
      return;
    }
    this.apply({
      pieces: this.pieces().map((one) => (one.id === piece.id ? piece : one)),
    });
    this.pickUp(piece);
  }

  private wanted(): Variant & { kind: PieceKind; dir: number; level: number } {
    const variants = variantsOf(this.kind());
    return {
      kind: this.kind(),
      dir: this.dir(),
      level:
        this.kind() === "bridge" ? Math.max(1, this.level()) : this.level(),
      ...variants[this.variant() % variants.length],
    };
  }

  /** La pièce tenue suit le pointeur */
  private refresh() {
    const { archipel } = this.hub;
    const building = this.screen() === "build" && this.tab() === "track";
    const link = building ? this.linkPiece() : null;
    const placing = building && this.aim && this.tool() === "place";
    if (placing && link && this.aim && over(link, this.aim)) {
      // (le trou visé : c'est le raccord qui se pose)
      this.held.set(link);
      this.fault.set(null);
      archipel?.hold(link, "ok");
      return;
    }
    let found =
      placing && this.aim
        ? snap(this.pieces(), this.wanted(), this.aim, this.nextId())
        : null;
    let fault = found ? placeFault(this.pieces(), found.piece) : null;
    if (found && this.aim) {
      // (sur une pièce déjà là, loin de son bout : c'est elle qu'on vise)
      const under = pieceAt(this.pieces(), this.aim);
      const { to } = found;
      if (under && !(to && (to.piece !== under || this.near(to.pose)))) {
        found = null;
        fault = null;
      }
    }
    this.held.set(found?.piece ?? null);
    this.fault.set(fault);
    if (found) {
      archipel?.hold(found.piece, fault ? "bad" : "ok");
    } else {
      archipel?.hold(link, "link");
    }
  }

  /** Ce bout visé de près */
  private near(pose: Pose): boolean {
    const at = this.aim?.(pose.level);
    return !!at && Math.hypot(pose.x - at.x, pose.y - at.y) < END_REACH;
  }

  private drop() {
    this.land.show(null);
    this.decor.show(false);
    this.aim = null;
    this.pickUp(null);
    this.refresh();
  }

  private apply(change: Partial<Build>) {
    const build = { ...this.history.state, ...change };
    const plan = this.planFor(build);
    if (plan !== this.kept()) {
      // (un décor que la piste traverse, que l'eau recouvre s'en va avec ce geste :
      // annuler les ramène tous)
      build.decor = standing(build.decor, {
        land: landFor(plan),
        pieces: build.pieces,
      });
    }
    this.history.push(build);
    this.restore(build, plan);
  }

  private lay() {
    // (la course d'abord : son arrivée se dessine sur la piste)
    this.ready.set(this.prepareRace() !== null);
    this.hub.archipel?.setTrack(this.pieces(), this.style());
  }

  private restore(build: Build, plan = this.planFor(build)) {
    this.canUndo.set(this.history.canUndo);
    this.canRedo.set(this.history.canRedo);
    const { pieces, style } = build;
    const moved = pieces !== this.pieces();
    if (moved) {
      // (une autre piste : ses temps ne valent plus)
      forgetRecord(PLOT.id);
    }
    const track = moved || style !== this.style();
    this.update(build as Partial<PlotSave>);
    if (track) {
      this.lay();
    }
    this.kept.set(plan);
    this.hub.setPlotLand(plan, false);
    this.hub.setPlotDecor(build.decor);
    this.land.restored();
    this.decor.restored();
    this.pickUp(null);
    this.refresh();
  }

  /** Le terrain de cette construction : le même qu'avant s'il n'a pas changé */
  private planFor(build: Build): LandPlan {
    const kept = this.kept();
    const plan = planOf(build);
    return (["shapes", "soft", "paint", "pieces"] as const).every(
      (key) => kept[key] === plan[key]
    )
      ? kept
      : plan;
  }

  private shownLand(): Land {
    return this.hub.archipel?.land ?? landFor(this.kept());
  }

  private update(change: Partial<PlotSave>) {
    this.plot.update((plot) => ({ ...plot, ...change }));
    try {
      if (this.unread) {
        const old = localStorage.getItem(ARCHIPEL_STORAGE_KEY);
        if (old !== null) {
          localStorage.setItem(ARCHIPEL_BACKUP_KEY, old);
        }
        this.unread = false;
      }
      localStorage.setItem(ARCHIPEL_STORAGE_KEY, writeArchipel(this.plot()));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load() {
    try {
      return readArchipel(localStorage.getItem(ARCHIPEL_STORAGE_KEY), NAME);
    } catch {
      return readArchipel(null, NAME);
    }
  }
}
