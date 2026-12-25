import { Injectable, computed, inject, signal } from "@angular/core";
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
import { History } from "./history";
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
} from "./track";
import type { TrackStyle } from "./track-decks";
import { lineOf } from "./track-line";

export type BuildTool = "place" | "pick" | "copy" | "erase";

const [PLOT] = PLOTS;
const NAME = "Mon île";
/** Posé à l'écart, une pièce tourne d'autant (degrés) */
const TURN_STEP = 45;
/** Le kart essaie la piste à ce point de son tracé (16 px chacun) */
const TRY_FROM = 4;

/** Ce qui est posé en une fois (annulé, refait en une fois) */
interface Build {
  pieces: readonly Piece[];
  style: TrackStyle;
}

/**
 * L'île construite du joueur (cadrage du 2026-12-25) : ses pièces, les outils de la
 * construction, son enregistrement sur l'appareil. HubArchipel la dessine et la fait
 * rouler ; l'écran (pages/hub/archipel) la commande.
 */
@Injectable({ providedIn: "root" })
export class ArchipelService {
  private readonly hub = inject(HubService);

  private readonly loaded = ArchipelService.load();
  private readonly plot = signal<PlotSave>(this.loaded.plot);
  private readonly history = new History<Build>({
    pieces: this.loaded.plot.pieces,
    style: this.loaded.plot.style,
  });
  /** Un enregistrement mal compris : copié à part avant d'être remplacé */
  private unread = !this.loaded.known;

  readonly pieces = computed<readonly Piece[]>(() => this.plot().pieces);
  readonly style = computed(() => this.plot().style);
  readonly name = computed(() => this.plot().name);
  readonly laps = computed(() => this.plot().laps);
  readonly opponents = computed(() => this.plot().opponents);
  readonly items = computed(() => this.plot().items);

  /** La construction ouverte */
  readonly building = signal(false);
  readonly tool = signal<BuildTool>("place");
  readonly kind = signal<PieceKind>("straight");
  /** La variante de la pièce tenue (pieces.ts variantsOf) */
  private readonly variant = signal(0);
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
  /** La longueur d'un tour (px), 0 : boucle ouverte */
  readonly length = computed(() => this.loop()?.length ?? 0);
  readonly levels = computed(
    () => new Set(this.pieces().map((piece) => piece.level)).size
  );
  /** Ce qui fermerait la boucle, ou ce qui l'empêche ; null : rien à dire */
  readonly link = computed(() =>
    this.loop() ? null : linkFor(this.pieces(), this.nextId())
  );
  readonly limit = MAX_PIECES;

  private aim: Aim | null = null;

  /** La piste enregistrée posée sur l'île dès qu'elle est prête */
  attach() {
    this.hub.onArchipel = (archipel) =>
      archipel.setTrack(this.pieces(), this.style());
    this.hub.archipel?.setTrack(this.pieces(), this.style());
  }

  async open(): Promise<boolean> {
    if (!(await this.hub.startBuilding(this.pieces()))) {
      return false;
    }
    this.building.set(true);
    this.tool.set("place");
    this.pickUp(null);
    return true;
  }

  close() {
    this.drop();
    this.building.set(false);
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
    this.aim = aim;
    this.refresh();
  }

  /** Un clic, un toucher : l'outil choisi, là où vise le pointeur */
  use(aim: Aim) {
    this.point(aim);
    const piece = pieceAt(this.pieces(), aim);
    switch (this.tool()) {
      case "place": {
        this.place();
        return;
      }
      case "pick": {
        this.pickUp(piece);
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
    this.show(this.history.undo());
  }

  redo() {
    this.show(this.history.redo());
  }

  // ---- Le nom, la course ----

  rename(name: string) {
    this.update({ name: cleanPlotName(name) || NAME });
  }

  setRace(race: Partial<Pick<PlotSave, "laps" | "opponents" | "items">>) {
    this.update(race);
  }

  /** La course de la boucle prête (HubService.startRace) ; null : pas de boucle */
  prepareRace(): string | null {
    const ready = this.hub.archipel?.prepareRace(
      PLOT.id,
      this.name(),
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
    this.building.set(false);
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
    const found =
      this.building() && this.aim && this.tool() === "place"
        ? snap(this.pieces(), this.wanted(), this.aim, this.nextId())
        : null;
    const fault = found ? placeFault(this.pieces(), found.piece) : null;
    this.held.set(found?.piece ?? null);
    this.fault.set(fault);
    this.hub.archipel?.hold(found?.piece ?? null, fault ? "bad" : "ok");
  }

  private drop() {
    this.aim = null;
    this.pickUp(null);
    this.refresh();
  }

  private apply(change: Partial<Build>) {
    const build = { ...this.history.state, ...change };
    this.history.push(build);
    this.show(build);
  }

  private show({ pieces, style }: Build) {
    this.canUndo.set(this.history.canUndo);
    this.canRedo.set(this.history.canRedo);
    if (pieces !== this.pieces()) {
      // (une autre piste : ses temps ne valent plus)
      forgetRecord(PLOT.id);
    }
    this.update({ pieces: pieces as Piece[], style });
    this.hub.archipel?.setTrack(pieces, style);
    this.pickUp(null);
    this.refresh();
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
