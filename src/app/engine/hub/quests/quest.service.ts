import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { ChallengeService } from "../challenges/challenge.service";
import { themeNpcs } from "../challenges/hub-theme-courses";
import { forgeNpcs } from "../forges/forge-folk";
import { addHubDebug } from "../hub-debug-views";
import { TALK_FAR } from "../hub-talk";
import { HubService } from "../hub.service";
import type { IslandNpc } from "../island";
import { skyGardenNpcs } from "../sky-garden/sky-folk";
import { heardAt } from "../animal-sounds";
import { NoticeService } from "../notices/notice.service";
import { villageNpcs } from "../village/hub-village";
import { airportNpcs } from "../airport/airport-folk";
import { balloonNpcs } from "../balloons/balloon-folk";
import { bayouNpcs } from "../bayou/bayou-folk";
import { meteoriteNpcs } from "../meteorite/meteorite-folk";
import { STAR_CHALLENGES } from "../meteorite/star-catalog";
import type { QuestMarks } from "./hub-quests";
import { QUEST_FLIGHTS, QUEST_SPOTS } from "./quest-spots.data";
import {
  ALL_QUESTS_PAINT,
  CRATER_PAINT,
  CRATER_QUEST,
  SUITCASE_QUEST,
  DENTURE_QUEST,
  SULKER_QUEST,
  GROUND_QUESTS,
  QUESTS,
  QUEST_GIVERS,
  Quest,
  Said,
  questById,
} from "./quest-table";
import {
  CAUGHT,
  CLACKS,
  FLEES_OFF,
  FOUND,
  RETURNED,
  SIGHS,
  SOUP_OFF,
  TAKEN,
  TOUCHED,
  GIVEN,
  QuestCries,
  QuestVoice,
  RIDE_VOICES,
  SULKS,
} from "./quest-voices";

export const QUESTS_STORAGE_KEY = "retro-ng-kart.quests.v1";

/** Un objet se ramasse à cette distance du kart (px) */
export const QUEST_PICK = 34;
/** En deçà (px), la flèche s'efface : au joueur de chercher */
export const QUEST_SEARCH = 260;
/** Un farceur se sauve quand le kart arrive à cette distance (px) */
export const QUEST_FLEE = 62;
/** Une réplique reste affichée (ms) ; elle tombe à cette part du chemin du retour */
export const REMARK_TIME = 7000;
const HALFWAY = 0.55;
/** Le dentier qui claque, le ballon qui soupire : leur portée (px) */
const CLACK_REACH = 420;
const SIGH_REACH = 260;

export interface QuestSave {
  /** La quête en cours ; `got` : objet retrouvé, bête vue, lieu atteint, colis à bord */
  active: { id: string; got: boolean } | null;
  done: readonly string[];
}

/** Ce que propose l'habitant dont la bulle est affichée */
export interface QuestOffer {
  quest: Quest;
  /** `switch` : une autre est en cours, elle s'arrêterait ; `drop` : la sienne, à laisser */
  mode: "ask" | "switch" | "drop";
}

type Point = readonly [number, number];

const emptySave = (): QuestSave => ({ active: null, done: [] });

/** Une sauvegarde relue : seulement les quêtes connues */
function cleanQuests(data: unknown): QuestSave {
  if (!data || typeof data !== "object") {
    return emptySave();
  }
  const saved = data as { active?: unknown; done?: unknown };
  const list: readonly unknown[] = Array.isArray(saved.done) ? saved.done : [];
  const done = QUESTS.filter((q) => list.includes(q.id)).map((q) => q.id);
  const active = saved.active as { id?: unknown; got?: unknown } | null;
  const quest = questById(active?.id);
  return {
    active:
      quest && !done.includes(quest.id)
        ? { id: quest.id, got: quest.kind === "carry" || active?.got === true }
        : null,
    done,
  };
}

/**
 * LES PETITES QUÊTES (quest-table.ts) : une seule en cours, proposée par la bulle de
 * l'habitant (« Accepter » ou « Plus tard »), sans temps ni punition ; laissée, elle se
 * reprend chez lui. La récompense tombe toute seule, au retour (ou à la livraison).
 * En ligne, chacun les siennes : rien n'est envoyé.
 */
@Injectable({ providedIn: "root" })
export class QuestService {
  private readonly hub = inject(HubService);
  private readonly challenges = inject(ChallengeService);
  private readonly notices = inject(NoticeService);
  private readonly style = inject(StyleRewardsService);
  private readonly i18n = inject(I18nService);

  private readonly save = signal<QuestSave>(QuestService.load());

  readonly active = computed(() => questById(this.save().active?.id));
  readonly got = computed(() => this.save().active?.got === true);
  readonly done = computed(() => this.save().done);

  readonly offer = signal<QuestOffer | null>(null);
  /** Où aller ; `search` : tout près, à chercher des yeux (pas de flèche) */
  readonly aim = signal<{
    distance: number;
    bearing: number | null;
    search: boolean;
  } | null>(null);
  /** Une réplique en route, dans la pastille de la quête : le reste attend */
  readonly remark = signal<string | null>(null);
  /** Le but de la quête en cours, pour la petite carte (px de la carte) */
  readonly target = signal<{ x: number; y: number } | null>(null);

  /** Le dernier mot d'un habitant (son merci), tant que le kart reste près de lui */
  private saying: { npc: IslandNpc; text: string } | null = null;
  /** « Plus tard » : plus rien proposé tant que le kart ne l'a pas quitté */
  private putOff: IslandNpc | null = null;
  private frame = 0;
  private ticks = 0;
  /** Combien de fois l'objet cherché s'est sauvé (une page rechargée : il oublie) */
  private flown = 0;
  /** La réplique de mi-chemin : de quelle quête, de combien on est parti, dite ou non */
  private readonly way = { id: "", from: 0, said: false };
  private remarkEnd = 0;
  private readonly cries = new QuestCries();
  /** Ce que l'île dessine (hub-quests.ts) : le même objet, rempli à chaque image */
  private readonly marks: QuestMarks = {
    thing: null,
    x: 0,
    y: 0,
    follows: false,
    turn: 0,
    h: 0,
    sign: null,
  };

  constructor() {
    this.hub.questLines = (id) => this.lines(id);
    this.hub.onAnimals = (animals) => {
      const quest = this.active();
      if (
        quest?.kind === "spot" &&
        !this.got() &&
        !this.busy() &&
        animals.some((animal) => animal.species === quest.species)
      ) {
        this.reach(quest);
      }
    };
    effect(() => {
      const save = this.save();
      try {
        localStorage.setItem(QUESTS_STORAGE_KEY, JSON.stringify(save));
      } catch {
        // (navigation privée : gardées le temps de la page)
      }
    });
    // (dans n'importe quel ordre ; déjà fini avant cette version : gagnée au chargement)
    effect(() => {
      const medals = this.challenges.medals();
      if (
        this.done().includes(CRATER_QUEST) &&
        STAR_CHALLENGES.every(({ id }) => medals[id] >= 1)
      ) {
        untracked(() => this.craterWon());
      }
    });
    // (les essais : `hubDebug.quete()` les liste, `hubDebug.quete("balai-fugueur")`
    // emmène chez son habitant, `hubDebug.quete("balai-fugueur", "but")` la prend et
    // emmène là où elle mène)
    addHubDebug("quete", async (id?: string, where?: string) => {
      const quest = questById(id);
      if (!quest) {
        const done = this.done();
        return QUESTS.map(
          (q) =>
            `${done.includes(q.id) ? "✓" : "·"} ${q.id} : ${q.name[0]} (${this.npc(q.giver)?.name})`
        ).join("\n");
      }
      if (where) {
        this.take(quest);
      }
      const giver = this.npc(quest.giver);
      const at = where ? this.goalOf(quest, this.got()) : giver;
      const spot = at && (await this.hub.teleport(at.x, at.y + 70));
      return spot ? quest.ask[0] : "Pas possible ici (une course en cours ?)";
    });
  }

  // ---- Les textes ----

  say(said: Said): string {
    return said[this.i18n.language() === "en" ? 1 : 0];
  }

  npcName(id: string): string {
    const npc = this.npc(id);
    return (
      (this.i18n.language() === "en" ? npc?.nameEn : null) ?? npc?.name ?? ""
    );
  }

  /** La réplique d'un habitant quand une quête le concerne ; null : les siennes */
  private lines(id: string): readonly string[] | null {
    if (this.saying?.npc.id === id) {
      return [this.saying.text];
    }
    const active = this.active();
    if (active && this.receiver(active) === id) {
      return [this.say(active.thanks)];
    }
    if (active?.giver === id) {
      return [this.say(active.wait)];
    }
    const next = this.putOff?.id === id ? null : this.nextOf(id);
    return next ? [this.say(next.ask)] : null;
  }

  // ---- Les quêtes d'un habitant ----

  /** La prochaine quête d'un habitant (dans l'ordre) ; null : plus aucune */
  nextOf(giver: string): Quest | null {
    const { done } = this.save();
    return (
      QUESTS.find((q) => q.giver === giver && !done.includes(q.id)) ?? null
    );
  }

  /** Celui chez qui la quête en cours se finit maintenant ; null : pas encore */
  private receiver(quest: Quest): string | null {
    if (!this.got()) {
      return null;
    }
    return quest.kind === "carry" ? quest.to! : quest.giver;
  }

  private npc(id: string): IslandNpc | null {
    return (
      villageNpcs().find((npc) => npc.id === id) ??
      themeNpcs().find((npc) => npc.id === id) ??
      forgeNpcs().find((npc) => npc.id === id) ??
      skyGardenNpcs().find((npc) => npc.id === id) ??
      meteoriteNpcs().find((npc) => npc.id === id) ??
      airportNpcs().find((npc) => npc.id === id) ??
      balloonNpcs().find((npc) => npc.id === id) ??
      bayouNpcs().find((npc) => npc.id === id) ??
      null
    );
  }

  /** Où mène une quête : son objet, sa bête, son lieu, puis celui qui l'attend */
  private goalOf(quest: Quest, got: boolean): { x: number; y: number } | null {
    if (got) {
      return this.npc(quest.kind === "carry" ? quest.to! : quest.giver);
    }
    if (quest.kind === "visit") {
      return (
        CARNET_PLACES.find((place) => place.id === quest.place)?.points[0] ??
        null
      );
    }
    if (quest.kind === "catch") {
      const { x, y } = this.hub.kart() ?? { x: 0, y: 0 };
      return this.preyOf(quest).nearest(x, y);
    }
    const spot = this.spotOf(quest);
    return spot ? { x: spot[0], y: spot[1] } : null;
  }

  /** Ce qu'une quête fait attraper : le dîner qui flotte, la valise qui fuit, l'air chaud */
  private preyOf(quest: Quest) {
    const { suitcase, sulker, denture, soup } = this.hub;
    switch (quest.id) {
      case SUITCASE_QUEST:
        return suitcase;
      case SULKER_QUEST:
        return sulker;
      case DENTURE_QUEST:
        return denture;
      default:
        return soup;
    }
  }

  /** Où est son objet (là où il s'est sauvé), où vit sa bête */
  private spotOf(quest: Quest): Point | undefined {
    const flights: readonly Point[] = QUEST_FLIGHTS[quest.id] ?? [];
    return this.flown > 0 ? flights[this.flown - 1] : QUEST_SPOTS[quest.id];
  }

  // ---- Les boutons ----

  /** « Accepter » ; false : rien à accepter ici */
  accept(): boolean {
    const offer = this.offer();
    if (!offer || offer.mode === "drop") {
      return false;
    }
    this.take(offer.quest);
    return true;
  }

  /** Le second bouton : « Plus tard », ou « Laisser tomber » ; false : il n'y en a pas */
  other(): boolean {
    const offer = this.offer();
    if (!offer) {
      return false;
    }
    if (offer.mode === "drop") {
      this.save.update((save) => ({ ...save, active: null }));
    }
    this.putOff = this.npc(offer.quest.giver);
    this.changed();
    return true;
  }

  private take(quest: Quest) {
    this.save.update((save) => ({
      done: save.done.filter((id) => id !== quest.id),
      // (un colis : à bord tout de suite)
      active: { id: quest.id, got: quest.kind === "carry" },
    }));
    this.putOff = null;
    this.saying = null;
    this.flown = 0;
    this.changed();
  }

  /** L'objet se sauve encore ? Il file un peu plus loin, et se moque */
  private flees(quest: Quest): boolean {
    const line = quest.flees?.[this.flown];
    if (!line || !QUEST_FLIGHTS[quest.id]?.[this.flown]) {
      return false;
    }
    this.flown++;
    this.tell(this.say(line));
    this.play(FLEES_OFF);
    return true;
  }

  /** L'objet retrouvé, la bête vue, le lieu atteint : retour chez l'habitant */
  private reach(quest: Quest) {
    this.save.update((save) => ({
      ...save,
      active: { id: quest.id, got: true },
    }));
    const line = quest.thing === "sheep" ? "sheep" : quest.kind;
    this.notices.push({
      kind: "hint",
      eyebrow: this.say(quest.name),
      name: this.i18n.t(`quest.got.${line as "find" | "sheep"}`, {
        name: this.npcName(quest.giver),
      }),
      waiting: this.say(quest.name),
    });
    this.play(quest.thing && FOUND[quest.thing]);
    this.changed();
  }

  /** Rendue : le merci reste dans la bulle, les pièces tombent */
  private finish(quest: Quest, npc: IslandNpc) {
    this.saying = { npc, text: this.say(quest.thanks) };
    this.play(quest.thing && GIVEN[quest.thing]);
    if (quest.kind === "catch") {
      this.preyOf(quest).give();
      if (this.preyOf(quest) === this.hub.soup) {
        this.play(SOUP_OFF);
      }
      this.play(RETURNED[quest.id]);
    }
    const done = [...this.save().done, quest.id];
    this.save.set({ active: null, done });
    this.challenges.award(
      this.say(quest.name),
      quest.reward,
      this.i18n.t("quest.done")
    );
    if (
      GROUND_QUESTS.every(({ id }) => done.includes(id)) &&
      this.style.award(ALL_QUESTS_PAINT)
    ) {
      this.notices.push({
        kind: "success",
        eyebrow: this.i18n.t("quest.all.eyebrow"),
        name: this.i18n.t("quest.all.paint"),
        waiting: this.i18n.t("quest.all.eyebrow"),
      });
    }
    this.changed();
  }

  private craterWon() {
    if (this.style.award(CRATER_PAINT)) {
      this.notices.push({
        kind: "success",
        eyebrow: this.i18n.t("quest.crater.eyebrow"),
        name: this.i18n.t("quest.crater.paint"),
        waiting: this.i18n.t("quest.crater.eyebrow"),
      });
    }
  }

  private changed() {
    this.offer.set(null);
    this.remark.set(null);
    this.hub.refreshTalk();
  }

  // ---- L'horloge (la page de l'île la branche) ----

  attach() {
    this.detach();
    this.hub.questMarks = this.marks;
    const loop = () => {
      this.tick();
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  detach() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.hub.questMarks = null;
    this.offer.set(null);
    this.aim.set(null);
    this.target.set(null);
    this.remark.set(null);
    this.saying = this.putOff = null;
  }

  /** Une course, un défi, le grand fond : les quêtes attendent */
  private busy(): boolean {
    return (
      this.hub.racing() || !!this.challenges.run() || !!this.hub.inDeep?.()
    );
  }

  tick() {
    const kart = this.hub.kart();
    if (!kart || this.hub.loading() || this.hub.error()) {
      return;
    }
    const busy = this.busy();
    this.leave(kart.x, kart.y);
    this.meet(busy);
    const quest = this.active();
    const { soup, suitcase, sulker, denture } = this.hub;
    const [got, done] = [this.got(), this.done()];
    const chased = quest?.id === SUITCASE_QUEST;
    const sulks = quest?.id === SULKER_QUEST;
    const clacks = quest?.id === DENTURE_QUEST;
    soup.sync(quest?.kind === "catch" && !chased && !sulks && !clacks, got);
    suitcase.sync(chased, got, done.includes(SUITCASE_QUEST));
    sulker.sync(sulks, got, done.includes(SULKER_QUEST));
    denture.sync(clacks, got, done.includes(DENTURE_QUEST));
    if (quest?.kind === "catch" && !busy && !this.got()) {
      this.catches(quest, kart);
    }
    let goal = quest && this.goalOf(quest, this.got());
    const away = () =>
      goal ? Math.hypot(kart.x - goal.x, kart.y - goal.y) : 0;
    let distance = away();
    if (quest && goal && !busy && !this.got()) {
      const grounded = quest.kind === "find" && !kart.airborne;
      if (grounded && distance < QUEST_FLEE && this.flees(quest)) {
        goal = this.goalOf(quest, false);
        distance = away();
      } else if (grounded && distance < QUEST_PICK) {
        this.reach(quest);
      } else if (
        quest.kind === "visit" &&
        this.ticks % 10 === 0 &&
        this.visiting(quest, kart.x, kart.y, kart.h)
      ) {
        this.reach(quest);
      }
    }
    this.guide(busy ? null : goal, distance);
    this.chatter(busy ? null : quest, distance);
    this.marks.turn = kart.rotation;
    this.marks.h = kart.h;
    this.draw(kart.x, kart.y);
    this.ticks++;
  }

  /** Ce que le kart attrape en l'air ; tout pris : retour */
  private catches(quest: Quest, kart: { x: number; y: number; h: number }) {
    const prey = this.preyOf(quest);
    if (prey.grab(kart.x, kart.y, kart.h) < 0) {
      return;
    }
    const last = prey.left === 0 ? TAKEN[quest.id] : undefined;
    this.play(last ?? TOUCHED[quest.id] ?? CAUGHT);
    if (prey.left === 0) {
      this.reach(quest);
      return;
    }
    const line = quest.catches?.at(-prey.left);
    if (line) {
      this.tell(this.say(line));
    }
  }

  /** En route : une réplique à mi-chemin, et la voix de ce qu'on transporte */
  private chatter(quest: Quest | null, distance: number) {
    const now = performance.now();
    if (this.remark() && (now > this.remarkEnd || !quest)) {
      this.remark.set(null);
    }
    const got = !!quest && this.got();
    const thing = quest?.thing;
    let voice: QuestVoice | undefined;
    if (thing) {
      voice = got
        ? RIDE_VOICES[thing]
        : distance < QUEST_SEARCH
          ? SULKS[thing]
          : undefined;
    }
    let share = 1;
    const prey = quest?.kind === "catch" && !got ? this.murmur(quest) : null;
    if (prey) {
      ({ voice, share } = prey);
    }
    const cry = this.cries.update(now / 1000, voice ?? null);
    if (cry && share > 0.02) {
      cry.volume *= share;
      this.hub.playQuest(cry);
    }
    const { way } = this;
    if (!quest || !got) {
      way.id = "";
      return;
    }
    if (way.id !== quest.id) {
      way.id = quest.id;
      way.from = distance;
      way.said = false;
    }
    if (!way.said && distance < way.from * HALFWAY) {
      way.said = true;
      this.tell(this.say(quest.aside));
    }
  }

  /** Ce qu'on entend de ce qu'on cherche à attraper, plus fort de près ; null : rien */
  private murmur(quest: Quest): { voice: QuestVoice; share: number } | null {
    const kart = this.hub.kart();
    const { denture, sulker } = this.hub;
    const clacks = quest.id === DENTURE_QUEST;
    if (!kart || (!clacks && quest.id !== SULKER_QUEST)) {
      return null;
    }
    const { at } = clacks ? denture : sulker;
    const away = Math.hypot(at.x - kart.x, at.y - kart.y);
    if (!clacks) {
      const share = heardAt(away, SIGH_REACH);
      return share > 0.02 ? { voice: SIGHS, share } : null;
    }
    // (essoufflé, il se tait)
    const share = denture.tired ? 0 : heardAt(away, CLACK_REACH);
    return { voice: CLACKS, share };
  }

  private tell(text: string) {
    this.remark.set(text);
    this.remarkEnd = performance.now() + REMARK_TIME;
  }

  private play(voice: QuestVoice | null | undefined) {
    if (voice) {
      this.hub.playQuest(this.cries.say(voice));
    }
  }

  /** Parti de chez l'habitant : son merci, ou « plus tard », oublié */
  private leave(x: number, y: number) {
    const far = (npc: IslandNpc | null | undefined) =>
      !!npc && Math.hypot(npc.x - x, npc.y - y) > TALK_FAR;
    if (far(this.saying?.npc)) {
      this.saying = null;
    }
    if (far(this.putOff)) {
      this.putOff = null;
    }
  }

  /** La bulle affichée : la quête rendue, ou ce qu'il propose */
  private meet(busy: boolean) {
    const shown = busy ? null : this.hub.talk();
    const npc = shown?.on ? shown.npc : null;
    const active = this.active();
    if (npc && active && this.receiver(active) === npc.id) {
      this.finish(active, npc);
      return;
    }
    let offer: QuestOffer | null = null;
    if (npc && this.saying?.npc.id !== npc.id && this.putOff?.id !== npc.id) {
      if (active?.giver === npc.id) {
        offer = { quest: active, mode: "drop" };
      } else {
        const next = this.nextOf(npc.id);
        offer = next && { quest: next, mode: active ? "switch" : "ask" };
      }
    }
    const last = this.offer();
    if (last?.quest !== offer?.quest || last?.mode !== offer?.mode) {
      this.offer.set(offer);
    }
  }

  private visiting(quest: Quest, x: number, y: number, h: number): boolean {
    const place = CARNET_PLACES.find((p) => p.id === quest.place);
    return !!place?.points.some(
      (point) =>
        Math.hypot(point.x - x, point.y - y) <= place.radius &&
        h >= (point.min ?? -Infinity) &&
        h <= (point.max ?? Infinity)
    );
  }

  private guide(goal: { x: number; y: number } | null, distance: number) {
    const last = this.target();
    if (last?.x !== goal?.x || last?.y !== goal?.y) {
      this.target.set(goal && { x: goal.x, y: goal.y });
    }
    if (!goal) {
      if (this.aim()) {
        this.aim.set(null);
      }
      return;
    }
    const kind = this.active()?.kind;
    const search =
      !this.got() &&
      (kind === "find" || kind === "spot") &&
      distance < QUEST_SEARCH;
    this.aim.set({
      distance,
      bearing: search ? null : this.hub.bearingTo(goal.x, goal.y),
      search,
    });
  }

  /** L'objet à retrouver, celui qu'on transporte, le signe sur l'habitant qui attend */
  private draw(x: number, y: number) {
    const marks = this.marks;
    const quest = this.active();
    const got = this.got();
    const spot = quest && this.spotOf(quest);
    marks.thing = quest?.thing ?? null;
    marks.follows = got;
    marks.x = spot?.[0] ?? 0;
    marks.y = spot?.[1] ?? 0;
    if (this.ticks % 20 === 0) {
      marks.sign = this.waiting(x, y);
    }
  }

  /** L'habitant le plus proche qui a une quête à proposer, ou qui attend le joueur */
  private waiting(x: number, y: number): IslandNpc | null {
    const active = this.active();
    const receiver = active && this.receiver(active);
    if (receiver) {
      return this.npc(receiver);
    }
    if (active) {
      return null;
    }
    let near: IslandNpc | null = null;
    let best = Infinity;
    for (const id of QUEST_GIVERS) {
      const npc = this.nextOf(id) && this.npc(id);
      // (celui des Jardins suspendus : loin, vu du sol)
      const high = npc?.h === undefined ? 0 : npc.h - this.marks.h;
      const d = npc ? Math.hypot(npc.x - x, npc.y - y, high) : Infinity;
      if (d < best) {
        best = d;
        near = npc;
      }
    }
    return near;
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): QuestSave {
    return structuredClone(this.save());
  }

  import(data: unknown) {
    this.save.set(cleanQuests(data));
    this.saying = this.putOff = null;
    this.flown = 0;
  }

  reset() {
    this.import(null);
  }

  private static load(): QuestSave {
    try {
      return cleanQuests(
        JSON.parse(localStorage.getItem(QUESTS_STORAGE_KEY) ?? "null")
      );
    } catch {
      return emptySave();
    }
  }
}
