import { Injectable, computed, inject, signal } from "@angular/core";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { CarnetService } from "../carnet/carnet.service";
import { ChallengeService } from "../challenges/challenge.service";
import { HubService } from "../hub.service";
import { lineLevel } from "../race/hub-race-data";
import {
  RaceRecord,
  loadRecords,
  onTrack,
  signRecord,
} from "../race/race-rewards";
import {
  ARCHIPEL_BACKUP_KEY,
  ARCHIPEL_STORAGE_KEY,
  PlotSave,
  cleanPlotName,
  newPlot,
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
  PathPoint,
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
  trackKey,
  trackPath,
  turnedAbout,
} from "./track";
import type { TrackStyle } from "./track-decks";
import { lineOf } from "./track-line";

export type BuildTool = "place" | "pick" | "copy" | "erase";
/** L'accueil (les cinq emplacements), la construction, le départ d'une course */
export type ArchipelScreen = "home" | "build" | "race";
/** Les onglets de la construction */
export type BuildTab = "relief" | "biomes" | "track" | "decor";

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

const planOf = (
  coast: number,
  { shapes, soft, paint, pieces }: Omit<LandPlan, "coast">
): LandPlan => ({
  coast,
  shapes,
  soft,
  paint,
  pieces,
});

const buildOf = ({
  pieces,
  style,
  shapes,
  soft,
  paint,
  decor,
}: PlotSave): Build => ({ pieces, style, shapes, soft, paint, decor });

/** Le milieu de chaque suite de pièces d'une piste, gardé tant qu'elle ne change pas */
const lines = new WeakMap<readonly Piece[], PathPoint[][]>();
function linesOf(pieces: readonly Piece[]): PathPoint[][] {
  const known =
    lines.get(pieces) ?? runsOf(pieces).map(({ parts }) => lineOf(parts));
  lines.set(pieces, known);
  return known;
}

/** Une île pour les cartes : où elle est, ce qu'elle montre */
export interface PlotSketch {
  /** Son rang (plot.ts) */
  at: number;
  /** Le milieu de chaque suite de pièces (px depuis le milieu de l'île) */
  lines: readonly (readonly { x: number; y: number }[])[];
  style: TrackStyle;
  land: Land;
  decor: readonly Decor[];
}

/** Ces biomes-là se peignent dès l'arrivée ; les autres, une fois découverts */
const FIRST_PAINTS: readonly Paint[] = ["meadow", "beach"];

/**
 * Les îles construites du joueur (cadrage du 2026-12-25) : celles qu'il possède, leur
 * achat, leur enregistrement sur l'appareil ; et l'île de maintenant (`at`), ses pièces,
 * les outils de sa construction. HubArchipel les dessine et les fait rouler ; les écrans
 * (pages/hub/archipel) les commandent.
 */
@Injectable({ providedIn: "root" })
export class ArchipelService {
  private readonly hub = inject(HubService);
  private readonly carnet = inject(CarnetService);
  private readonly challenges = inject(ChallengeService);
  private readonly i18n = inject(I18nService);

  private readonly loaded = this.load();
  /** Les îles à soi ; celle de maintenant y attend d'être quittée (`plots`) */
  private readonly owned = signal<readonly PlotSave[]>(this.loaded.plots);
  /** L'île de maintenant, son rang (plot.ts) */
  readonly at = signal(0);
  private readonly plot = signal<PlotSave>(this.loaded.plots[0]);
  private history = new History<Build>(buildOf(this.plot()));
  /** Un enregistrement mal compris : copié à part avant d'être remplacé */
  private unread = !this.loaded.known;

  /** Le terrain gardé de chaque île : celui d'avant un geste en cours (les cartes) */
  private readonly plans: LandPlan[] = this.loaded.plots.map((plot, k) =>
    planOf(k, plot)
  );
  private readonly kept = signal<LandPlan>(this.plans[0]);

  /**
   * Chez qui on est : l'ami dont on voit les îles à la place des siennes, le temps d'une
   * partie en ligne (archipel-party.service.ts) ; null : chez soi. Rien ne s'y construit,
   * ne s'y achète ni ne s'enregistre
   */
  readonly host = signal<string | null>(null);
  /** Les siennes pendant ce temps, l'île de maintenant et leurs terrains */
  private home: { plots: readonly PlotSave[]; at: number } | null = null;
  /** « Mon archipel », ou « Chez Max » */
  readonly title = computed(() => {
    const host = this.host();
    return host === null
      ? this.i18n.t("arch.mine")
      : this.i18n.t("arch.of", { name: host });
  });
  /** Une boucle prête à courir sur cette île */
  raceable(at: number): boolean {
    return !!this.hub.archipel?.courseOf(PLOTS[at].id);
  }

  /** Ses îles telles qu'enregistrées la dernière fois : ce que voient ses amis */
  readonly saved = signal<readonly PlotSave[]>(this.loaded.plots);

  /** Les îles à soi, toutes à jour */
  readonly plots = computed<readonly PlotSave[]>(() =>
    this.owned().map((plot, k) => (k === this.at() ? this.plot() : plot))
  );
  readonly count = computed(() => this.owned().length);
  readonly id = computed(() => PLOTS[this.at()].id);
  /** Le prochain emplacement à acheter ; null : on les a tous */
  readonly next = computed(() => {
    const at = this.count();
    if (at >= PLOTS.length || this.host() !== null) {
      return null;
    }
    const { price } = PLOTS[at];
    return {
      at,
      price,
      missing: Math.max(0, price - this.challenges.coins()),
    };
  });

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
  /** Ses îles vues de haut, pour les cartes */
  readonly sketches = computed<PlotSketch[]>(() => {
    const kept = this.kept();
    return this.plots().map(({ pieces, style, decor }, at) => ({
      at,
      lines: linesOf(pieces),
      style,
      land: landFor(at === this.at() ? kept : this.plans[at]),
      decor,
    }));
  });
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
      : linkFor(this.pieces(), this.nextId(), this.at())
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
    coast: () => this.at(),
    land: () => this.shownLand(),
    view: () => this.hub.archipel ?? null,
    preview: (change) => {
      this.plot.update((plot) => ({ ...plot, ...change }) as PlotSave);
      this.hub.setPlotLand(this.at(), planOf(this.at(), this.plot()), true);
    },
    apply: (change) => this.apply(change),
    known: this.known,
  });

  /** Les outils du décor */
  readonly decor = new DecorTools({
    save: this.plot,
    ground: () => ({ land: this.shownLand(), pieces: this.pieces() }),
    view: () => this.hub.archipel ?? null,
    show: (decor, held) => this.hub.setPlotDecor(this.at(), decor, held),
    apply: (decor) => this.apply({ decor }),
    known: this.known,
  });

  private aim: Aim | null = null;
  /** L'écran par lequel on est entré */
  private entry: ArchipelScreen = "build";
  /** Cet écran vient de l'accueil : « Retour » y ramène */
  private fromHome = false;

  /** Les îles enregistrées posées dès que l'île est prête */
  attach() {
    const lay = () => {
      this.hub.archipel?.select(this.at());
      this.plots().forEach((plot, k) => this.put(plot, k));
      this.hub.ownPlots(this.count());
      this.lay();
    };
    this.hub.onArchipel = lay;
    this.hub.plotName = (at) => this.plots()[at]?.name ?? "";
    lay();
  }

  /** Une île dans le monde : son sol, ses décors, sa piste et sa course */
  private put({ pieces, style, decor, circuit }: PlotSave, at: number) {
    this.hub.setPlotLand(at, this.plans[at], false);
    this.hub.setPlotDecor(at, decor);
    // (la course d'abord : son arrivée se dessine sur la piste)
    this.hub.archipel?.prepareRace(circuit, loopOf(pieces), at);
    this.hub.archipel?.setTrack(pieces, style, at);
  }

  /**
   * Les îles d'un ami à la place des siennes ; appelé de nouveau quand il en a changé
   * une (les autres : les mêmes objets, laissées comme elles sont)
   */
  visit(host: string, plots: readonly PlotSave[]) {
    if (plots.length === 0) {
      return;
    }
    if (!this.home) {
      this.close();
      this.home = { plots: this.plots(), at: this.at() };
    }
    this.host.set(host);
    this.replace(plots, Math.min(this.at(), plots.length - 1));
  }

  /** La partie finie : ses îles à soi, comme on les avait laissées */
  leave() {
    const { home } = this;
    if (home) {
      this.home = null;
      this.host.set(null);
      this.replace(home.plots, home.at);
    }
  }

  private replace(plots: readonly PlotSave[], at: number) {
    this.drop();
    const was = this.plots();
    const changed = plots.flatMap((plot, k) => (plot === was[k] ? [] : [k]));
    this.plans.length = Math.min(this.plans.length, plots.length);
    for (const k of changed) {
      this.plans[k] = planOf(k, plots[k]);
    }
    this.owned.set(plots);
    this.now(at);
    for (const k of changed) {
      this.put(plots[k], k);
    }
    this.hub.ownPlots(plots.length);
    this.lay();
  }

  /** Cette île devient celle de maintenant, sa construction telle qu'enregistrée */
  private now(at: number) {
    const plot = this.owned()[at];
    this.at.set(at);
    this.plot.set(plot);
    this.kept.set(this.plans[at]);
    this.history = new History<Build>(buildOf(plot));
    this.canUndo.set(false);
    this.canRedo.set(false);
    this.hub.archipel?.select(at);
    this.land.restored();
    this.decor.restored();
  }

  /** L'île de maintenant : celle où l'on arrive, celle qu'on choisit */
  select(at: number) {
    if (at === this.at() || !PLOTS[at] || at >= this.count()) {
      return;
    }
    this.drop();
    this.owned.set(this.plots());
    this.now(at);
    this.lay();
  }

  /** Le prochain emplacement payé : une île neuve, à soi ; false : pas assez de pièces */
  buy(): boolean {
    const next = this.next();
    if (!next || next.missing > 0) {
      return false;
    }
    const plot = newPlot(this.nameAt(next.at));
    const before = this.plots();
    this.owned.set([...before, plot]);
    // (l'île d'abord : jamais payée sans être gardée)
    if (!this.save() || !this.challenges.spend(next.price)) {
      this.owned.set(before);
      this.save();
      return false;
    }
    this.plans.push(planOf(next.at, plot));
    this.hub.setPlotLand(next.at, this.plans[next.at], false);
    this.hub.setPlotDecor(next.at, plot.decor);
    this.hub.ownPlots(this.count());
    this.hub.risePlot(next.at);
    return true;
  }

  /** L'accueil de l'archipel : ses cinq emplacements vus du ciel */
  async openHome(): Promise<boolean> {
    if (!(await this.hub.openPlots())) {
      return false;
    }
    this.entry = "home";
    this.fromHome = false;
    this.show("home");
    return true;
  }

  async open(screen: "build" | "race" = "build"): Promise<boolean> {
    const fromHome = this.screen() === "home";
    // (chez un ami : lui seul construit)
    if (
      this.host() !== null ||
      !(await this.hub.startBuilding(this.pieces()))
    ) {
      return false;
    }
    // (ses îles à lui, arrivées pendant l'attente)
    if (this.host() !== null) {
      this.hub.stopBuilding();
      return false;
    }
    this.fromHome = fromHome;
    this.entry = screen;
    this.show(screen);
    return true;
  }

  /** Retour : du départ d'une course à la construction si on en vient, sinon au kart */
  back() {
    if (this.screen() === "race" && this.entry === "build") {
      this.show("build");
    } else if (this.fromHome) {
      this.drop();
      void this.openHome();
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
    this.update({ name: cleanPlotName(name) || this.nameAt(this.at()) });
  }

  renameCircuit(circuit: string) {
    this.update({ circuit: cleanPlotName(circuit) || this.circuit() });
  }

  setRace(race: Partial<Pick<PlotSave, "laps" | "opponents" | "items">>) {
    this.update(race);
  }

  /** La course de la boucle prête (HubService.startRace) ; null : pas de boucle */
  prepareRace(): string | null {
    const ready = this.hub.archipel?.prepareRace(this.circuit(), this.loop());
    return ready ? this.id() : null;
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
    const fault = placeFault(this.pieces(), piece, this.at());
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
    let fault = found
      ? placeFault(this.pieces(), found.piece, this.at())
      : null;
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
      // (une autre piste : ses temps ne valent plus, sauf si elle redevient la même)
      signRecord(this.id(), trackKey(this.pieces()));
    }
    const track = moved || style !== this.style();
    this.update(build as Partial<PlotSave>);
    if (track) {
      this.lay();
    }
    this.plans[this.at()] = plan;
    this.kept.set(plan);
    this.hub.setPlotLand(this.at(), plan, false);
    this.hub.setPlotDecor(this.at(), build.decor);
    this.land.restored();
    this.decor.restored();
    this.pickUp(null);
    this.refresh();
  }

  /** Le terrain de cette construction : le même qu'avant s'il n'a pas changé */
  private planFor(build: Build): LandPlan {
    const kept = this.kept();
    const plan = planOf(this.at(), build);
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
    this.save();
  }

  /** false : rien n'a pu être gardé sur l'appareil */
  private save(): boolean {
    if (this.home) {
      return false;
    }
    this.saved.set(this.plots());
    try {
      if (this.unread) {
        const old = localStorage.getItem(ARCHIPEL_STORAGE_KEY);
        if (old !== null) {
          localStorage.setItem(ARCHIPEL_BACKUP_KEY, old);
        }
        this.unread = false;
      }
      localStorage.setItem(ARCHIPEL_STORAGE_KEY, writeArchipel(this.plots()));
      return true;
    } catch {
      // (pas de stockage : gardé le temps de la page)
      return false;
    }
  }

  // ---- Le fichier de sauvegarde (Options › Données) ----

  /** Ses îles telles qu'elles s'écrivent (chez un ami : les siennes, pas celles qu'on voit) */
  snapshot(): unknown {
    return JSON.parse(writeArchipel(this.home?.plots ?? this.plots()));
  }

  /**
   * Les îles du fichier à la place des siennes, copiées à part avant. Un fichier d'avant
   * l'archipel, ou qu'on ne sait pas lire : les siennes restent, rien n'est effacé
   */
  import(data: unknown) {
    if (data === undefined || data === null) {
      return;
    }
    const { plots, known } = readArchipel(JSON.stringify(data), (at) =>
      this.nameAt(at)
    );
    if (known) {
      this.exchange(plots);
    }
  }

  /** Une nouvelle partie : une seule île, nue ; les anciennes copiées à part */
  reset() {
    this.exchange([newPlot(this.nameAt(0))]);
  }

  private exchange(plots: readonly PlotSave[]) {
    this.leave();
    this.close();
    this.replace(plots, 0);
    this.unread = true;
    this.save();
  }

  /** Le tracé d'une de ses pistes (son `id`), pour ses temps */
  trackOf(id: string): string {
    const at = PLOTS.findIndex((plot) => plot.id === id);
    return trackKey(this.plots()[at]?.pieces ?? []);
  }

  /** Ses temps sur sa piste telle qu'elle est ; chez un ami, aucun */
  recordOf(at: number): RaceRecord | undefined {
    const { id } = PLOTS[at];
    return this.host() === null
      ? onTrack(loadRecords()[id], this.trackOf(id))
      : undefined;
  }

  /** « Île n° 2 » */
  plotTitle(at: number): string {
    return this.i18n.t("arch.home.plot", { n: at + 1 });
  }

  /** Le nom d'une île qui n'en a pas */
  private nameAt(at: number): string {
    return at === 0
      ? this.i18n.t("arch.new.first")
      : this.i18n.t("arch.new.other", { n: at + 1 });
  }

  private load() {
    const name = (at: number) => this.nameAt(at);
    try {
      return readArchipel(localStorage.getItem(ARCHIPEL_STORAGE_KEY), name);
    } catch {
      return readArchipel(null, name);
    }
  }
}
