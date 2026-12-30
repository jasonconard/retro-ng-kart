import { computed, signal } from "@angular/core";
import type { TextKey } from "../../shared/i18n/i18n.service";
import type { KartLook, RaceMessage, RaceSetup } from "./multi-protocol";
import type { GridPlayer } from "./multi-race";
import { CupPlan, CupView, HostCup } from "./multi-cup";

/** L'hôte (HOST_ID, multi-session.ts) */
const HOST = "h";

/** Ce que la coupe demande à la partie (MultiService) */
export interface CupLink {
  role(): "none" | "host" | "guest";
  myId(): string;
  /** Tous les joueurs de la partie, l'hôte d'abord */
  players(): GridPlayer[];
  send(message: RaceMessage, to?: readonly string[]): void;
  /** Une course de coupe part, avec ces invités */
  launch(setup: RaceSetup, coming: string[]): void;
  /** La course de coupe courue s'arrête, sans rien dire */
  stopRace(): void;
  toast(key: TextKey, params: Record<string, string>, bad?: boolean): void;
  hostName(): string;
}

type AiPicker = (
  count: number,
  drivers: readonly string[]
) => { name: string; look: KartLook }[];

/**
 * La coupe en ligne d'une partie, de chaque côté : l'hôte la tient (HostCup) et envoie
 * à tous son image à chaque changement ; un invité la regarde, y entre, propose, dit
 * qu'il est prêt, s'en va. L'hôte parti, son dernier classement reste à l'écran.
 */
export class CupParty {
  private readonly shown = signal<CupView | null>(null);
  readonly view = this.shown.asReadonly();
  /** Ce joueur est dans la coupe */
  readonly inside = signal(false);
  /** L'id de ce joueur dans la coupe (gardé quand la partie est finie) */
  me = "";
  /** Entre deux courses : la suivante part au plus tard là (performance.now, ms) */
  readonly until = signal(0);
  private readonly refused = signal(false);

  readonly phase = computed(() =>
    this.inside() ? (this.shown()?.phase ?? null) : null
  );
  /** Une coupe se court sans ce joueur : il peut y entrer */
  readonly open = computed(() => {
    const phase = this.shown()?.phase;
    return (
      !this.inside() && !!phase && phase !== "final" && phase !== "stopped"
    );
  });
  /** L'invitation à l'écran : la coupe se compose, pas encore de réponse */
  readonly invited = computed(
    () => this.open() && !this.refused() && this.shown()?.phase === "compose"
  );

  private held: HostCup | null = null;
  private pickAis: AiPicker = () => [];
  private sent = "";
  /** Entré ou sorti, tant que l'hôte n'en a pas pris note */
  private wish: boolean | null = null;
  /** L'hôte a rangé la coupe : ce qui est à l'écran n'attend que d'être lu */
  private over = false;

  constructor(private readonly link: CupLink) {}

  private guests(): string[] {
    return this.link
      .players()
      .map(({ id }) => id)
      .filter((id) => id !== HOST);
  }

  // ---- L'hôte ----

  /** Il ouvre le salon de la coupe : ses amis y sont invités */
  start(plan: CupPlan, pickAis: AiPicker): boolean {
    if (this.link.role() !== "host" || this.held) {
      return false;
    }
    this.pickAis = pickAis;
    this.held = new HostCup(HOST, plan);
    this.share();
    return true;
  }

  compose(plan: CupPlan) {
    this.held?.compose(plan);
    this.share();
  }

  /** Une proposition prise, ou écartée */
  dismiss(id: string) {
    if (this.held?.ask(id, null)) {
      this.share();
    }
  }

  canLaunch(): boolean {
    return this.held?.canLaunch(this.guests()) ?? false;
  }

  launch(): boolean {
    return this.canLaunch() && this.nextRace();
  }

  private nextRace(): boolean {
    const setup = this.held?.next(this.link.players(), this.pickAis);
    if (!setup) {
      return false;
    }
    const coming = setup.grid
      .filter((slot) => !slot.ai && slot.id !== HOST)
      .map((slot) => slot.id);
    // (l'image d'abord : la course arrive chez un invité qui sait que c'est la coupe)
    this.share();
    this.link.launch(setup, coming);
    return true;
  }

  /** L'arrivée d'une course, dans l'ordre (les ids de la grille) */
  score(order: readonly string[]) {
    if (this.held?.score(order, performance.now())) {
      this.share();
    }
  }

  /** « Nouvelle coupe » */
  again() {
    if (this.held?.phase === "final") {
      this.held.again();
      this.link.stopRace();
      this.share();
    }
  }

  /** Ce joueur a quitté la coupe : son kart est à l'ordinateur, où qu'il roule */
  quit(id: string): boolean {
    return !!this.held && !this.held.has(id);
  }

  tick(now: number) {
    if (this.held?.due(this.guests(), now)) {
      this.nextRace();
    }
  }

  /** Les joueurs de la partie ont changé */
  changed() {
    this.share();
  }

  /** Un invité arrive, ou revient : la coupe lui est renvoyée */
  welcomed() {
    this.sent = "";
  }

  /** Son image à tous, et à l'écran de l'hôte ; rien si rien n'a changé */
  private share() {
    if (!this.held) {
      return;
    }
    const now = performance.now();
    const view = this.held.view(this.guests(), now);
    const key = JSON.stringify({ ...view, left: 0 });
    if (key === this.sent) {
      return;
    }
    this.sent = key;
    this.link.send({ t: "cup", c: view });
    this.show(view, true);
  }

  // ---- Un invité ----

  /** « Je viens », ou « Rejoindre la coupe » */
  join() {
    if (this.link.role() !== "guest" || !this.open()) {
      return;
    }
    this.wish = true;
    this.inside.set(true);
    this.link.send({ t: "cup-do", a: "join" });
    if (this.shown()?.phase === "race") {
      this.link.toast("online.cup.toast.next", {});
    }
  }

  /** « Rester sur l'île » : elle reste dans l'onglet En ligne */
  refuse() {
    this.refused.set(true);
  }

  ask(course: string | null) {
    if (this.link.role() === "guest" && this.phase() === "compose") {
      this.link.send(
        course ? { t: "cup-do", a: "ask", course } : { t: "cup-do", a: "unask" }
      );
    }
  }

  // ---- Tous ----

  ready() {
    if (this.held) {
      if (this.held.isReady(HOST)) {
        this.share();
      }
    } else if (this.link.role() === "guest") {
      this.link.send({ t: "cup-do", a: "ready" });
    }
  }

  /**
   * Ce joueur quitte la coupe. L'hôte : elle s'arrête pour tous, le classement du
   * moment à l'écran des autres s'il y en a un
   */
  leave() {
    const { held } = this;
    if (held) {
      if (held.phase === "race" || held.phase === "board") {
        held.stop();
        this.share();
      }
      this.link.send({ t: "cup", c: null });
      this.clear();
    } else {
      this.refused.set(true);
      this.inside.set(false);
      if (this.over || this.link.role() !== "guest") {
        this.clear();
      } else {
        this.wish = false;
        this.link.send({ t: "cup-do", a: "leave" });
      }
    }
    this.link.stopRace();
  }

  /** Un message de la coupe (`from` : l'invité, chez l'hôte) */
  received(from: string, message: RaceMessage) {
    if (message.t === "cup") {
      this.told(message.c);
      return;
    }
    const { held } = this;
    if (message.t !== "cup-do" || !held) {
      return;
    }
    let changed = false;
    switch (message.a) {
      case "join": {
        changed = held.join(from);
        break;
      }
      case "leave": {
        changed = held.leave(from);
        const name = this.link.players().find(({ id }) => id === from)?.name;
        if (changed && name) {
          this.link.toast("online.cup.toast.left", { name });
        }
        break;
      }
      case "ready": {
        changed = held.isReady(from);
        break;
      }
      default: {
        changed = held.ask(from, message.course ?? null);
      }
    }
    if (changed) {
      this.share();
    }
  }

  /** Un invité : ce que dit l'hôte */
  private told(view: CupView | null) {
    const phase = this.phase();
    if (!view) {
      // (un podium, un classement qu'on lit encore : il reste)
      if (phase === "final" || phase === "stopped") {
        this.over = true;
      } else {
        if (phase) {
          this.link.toast(
            "online.cup.toast.closed",
            { host: this.link.hostName() },
            true
          );
        }
        this.clear();
      }
      this.link.stopRace();
      return;
    }
    if (view.phase === "stopped" && (!phase || view.done === 0)) {
      // (rien à montrer : la fin de la coupe suit)
      return;
    }
    const again = view.phase === "compose" && this.shown()?.phase === "final";
    if (again) {
      this.refused.set(false);
    }
    this.over = false;
    if (view.phase === "final") {
      // (trop tard pour y entrer)
      this.wish = null;
    }
    this.show(view, view.members.includes(this.link.myId()));
    if (view.phase === "compose" || view.phase === "stopped") {
      this.link.stopRace();
    }
  }

  private show(view: CupView, member: boolean) {
    if (this.wish === member) {
      this.wish = null;
    }
    this.me = this.link.myId();
    this.shown.set(view);
    this.inside.set(this.wish ?? member);
    if (view.phase === "board") {
      this.until.set(performance.now() + view.left);
    }
  }

  /** La partie est finie : le classement du moment reste, s'il y en a un */
  ended() {
    const view = this.shown();
    const phase = this.phase();
    if (this.held || !view || !phase || phase === "compose" || !view.done) {
      this.clear();
      return;
    }
    this.over = true;
    if (phase !== "final") {
      this.shown.set({ ...view, phase: "stopped" });
    }
  }

  private clear() {
    this.held = null;
    this.sent = "";
    this.wish = null;
    this.over = false;
    this.shown.set(null);
    this.inside.set(false);
    this.refused.set(false);
  }
}
