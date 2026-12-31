import type { CarnetRegionId } from "../../hub/carnet/carnet-catalog";
import { Arranger, BarPlan, JazzNote, LeadPart } from "./arranger";
import { Chord } from "./theory";
import {
  Instrument,
  MOTIF_ROOT,
  MelodyNote,
  MusicRegion,
  Tune,
  TuneBar,
  ZONE_TUNES,
  beatsOf,
  motifAt,
} from "./tunes";

/** Ce que la musique sait du jeu */
export interface JazzState {
  zone: CarnetRegionId;
  /** 0 le jour, 1 la nuit */
  night: number;
  /** L'élan, 0 à 1 (music-director.ts, drive) */
  energy: number;
  /** Une course ou un défi : le morceau s'emballe */
  race: boolean;
}

export type JazzPhase = "silence" | "entree" | "jeu" | "pont" | "fin" | "fete";

/** Une mesure prête à jouer */
export interface JazzBar {
  /** Son début (s, l'horloge du son) et la durée d'un temps (s) */
  time: number;
  beat: number;
  /** Sa fin : la mesure suivante commence là (s) */
  end: number;
  notes: JazzNote[];
  phase: JazzPhase;
  tune: string;
}

export interface JazzSnapshot {
  phase: JazzPhase;
  zone: CarnetRegionId;
  tune: string;
  part: string;
  bar: number;
  bpm: number;
  energy: number;
  night: number;
  /** Secondes de silence restantes */
  wait: number;
}

/** Une mesure se prépare tant de secondes avant de sonner */
export const LOOK_AHEAD = 0.3;
/** Joué si longtemps (s), le morceau finit sa grille puis se tait un moment (s) */
export const PLAYS_FOR = 190;
export const RESTS_FOR = [28, 48] as const;
/** La première entrée après l'arrivée sur l'île (s) */
const FIRST_REST = 2.5;
/** Une zone doit durer (s) avant que l'orchestre y aille : longer une frontière */
export const SETTLES = 3.5;
/** Le tempo ne change pas de plus que ça d'une mesure à l'autre */
const GLIDE = 0.035;
const GLIDE_BRIDGE = 0.12;
const GLIDE_RACE = 0.09;
/** En course : le tempo du jour, tant de fois plus vite */
export const RACE_PACE = 1.24;
const RACE_ENERGY = 0.9;
/** Hors du Cœur de l'île : un morceau sur trois finit sur le leitmotiv du jeu, tout bas */
export const WINKS = 1 / 3;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Le deux-cinq qui mène à une tonique : le pont entre deux morceaux, l'entrée */
export function turnaround(tonic: number, minor: boolean): [Chord, Chord] {
  return [
    { root: (tonic + 2) % 12, kind: minor ? "m7b5" : "m7" },
    { root: (tonic + 7) % 12, kind: minor ? "7b9" : "9" },
  ];
}

/** Un motif sur ce deux-cinq : de combien le monter (entre -6 et 5) */
export function motifShift(root: number): number {
  return ((((root - MOTIF_ROOT + 6) % 12) + 12) % 12) - 6;
}

const EMPTY: readonly MelodyNote[] = [];

/**
 * Le chef : quel morceau, quelle mesure, à quelle vitesse. Il suit le joueur sans jamais
 * couper une mesure : une zone nouvelle passe par un pont de deux mesures, la nuit vient
 * peu à peu, et tout finit par un accord avant un silence. Sans son : l'heure lui est
 * donnée.
 */
export class Conductor {
  private phase: JazzPhase = "silence";
  private current: Tune | null = null;
  private zone: CarnetRegionId = "campagne";
  /** La zone où le joueur est, et depuis quand */
  private wanted: CarnetRegionId | null = null;
  private since = 0;
  /** La mesure suivante commence là (s) */
  private at: number | null = null;
  private bpm = 100;
  /** Le rang de la mesure dans la grille, dans l'entrée, le pont ou la fin */
  private bar = 0;
  private chorus = 0;
  private started = 0;
  private energy = 0;
  private night = 0;
  private racing = false;
  /** Cette fin-ci cite le leitmotiv */
  private winks = false;
  private readonly arranger: Arranger;

  constructor(private readonly random: () => number = Math.random) {
    this.arranger = new Arranger(random);
  }

  /** La prochaine mesure si son heure approche, sinon rien */
  step(now: number, state: JazzState): JazzBar | null {
    if (state.zone !== this.wanted) {
      this.wanted = state.zone;
      this.since = now;
    }
    if (this.at === null) {
      this.at = now + FIRST_REST;
    }
    if (state.race && !this.racing && this.phase === "silence") {
      // (une course n'attend pas la fin d'un silence)
      this.at = Math.min(this.at, now + 0.1);
    }
    this.racing = state.race;
    if (this.at > now + LOOK_AHEAD) {
      return null;
    }
    if (this.at < now) {
      // (l'onglet dormait : on reprend maintenant, sans rattraper)
      this.at = now + 0.05;
    }
    this.night += (clamp(state.night) - this.night) * 0.35;
    const energy = state.race
      ? Math.max(RACE_ENERGY, state.energy)
      : clamp(state.energy);
    this.energy += (energy - this.energy) * (energy > this.energy ? 0.7 : 0.35);
    return this.next(now, state);
  }

  /** Une victoire : le leitmotiv en grand à partir de `at`, un accord, puis le silence */
  win(at: number, state: JazzState): JazzBar[] {
    this.zone = state.zone;
    this.current = ZONE_TUNES[state.zone];
    this.phase = "fete";
    this.bar = 0;
    // (la course finie n'en est pas une nouvelle : rien ne recouvre le leitmotiv)
    this.racing = state.race;
    this.energy = 1;
    this.bpm = this.pace(state);
    this.at = at;
    return [this.fanfare(), this.fanfare(), this.fanfare()];
  }

  /**
   * Le lecteur de musique : le morceau entre tout de suite, du début ou (`fresh` faux)
   * de la partie où il s'était tu
   */
  enter(now: number, state: JazzState, fresh: boolean) {
    if (fresh || state.zone !== this.zone || !this.current) {
      this.phase = "silence";
      this.night = clamp(state.night);
      this.energy = clamp(state.energy);
    }
    this.wanted = state.zone;
    this.since = now;
    this.at = now + 0.1;
  }

  /** Entre deux morceaux */
  get resting(): boolean {
    return this.phase === "silence";
  }

  /** Une défaite : un silence comme après un morceau */
  rest(now: number) {
    this.phase = "silence";
    this.pause(now);
  }

  /** La musique s'est tue d'un coup (une pause, un boss) : elle reprendra une partie */
  hush() {
    if (this.phase === "silence") {
      // (un silence déjà commencé va à son terme)
      return;
    }
    this.at = null;
    if (this.phase === "jeu" || this.phase === "pont") {
      this.bar -= this.bar % 8;
    } else {
      this.phase = "silence";
    }
  }

  snapshot(now: number): JazzSnapshot | null {
    if (!this.current) {
      return null;
    }
    const tune = this.current;
    return {
      phase: this.phase,
      zone: this.zone,
      tune: tune.name,
      part: tune.form[Math.floor(this.bar / 8) % tune.form.length],
      bar: (this.bar % 8) + 1,
      bpm: Math.round(this.bpm),
      energy: this.energy,
      night: this.night,
      wait: this.phase === "silence" ? Math.max(0, (this.at ?? now) - now) : 0,
    };
  }

  private next(now: number, state: JazzState): JazzBar | null {
    const wanted = this.wanted ?? state.zone;
    const moved =
      wanted !== this.zone && now - this.since >= (state.race ? 0 : SETTLES);
    if (this.phase === "silence" || !this.current) {
      this.zone = wanted;
      this.current = ZONE_TUNES[wanted];
      this.bpm = this.pace(state);
      this.phase = "entree";
      this.bar = 0;
      this.chorus = 0;
      this.started = now;
    } else if (this.phase === "jeu" && this.bar % 2 === 0 && moved) {
      this.zone = wanted;
      this.current = ZONE_TUNES[wanted];
      this.phase = "pont";
      this.chorus = 0;
      this.bar = 0;
    }
    switch (this.phase) {
      case "entree":
        return this.entrance(state);
      case "pont":
        return this.bridge(state);
      case "fin":
        return this.ending(state);
      default:
        return this.playing(now, state);
    }
  }

  /** Le tempo voulu : l'heure, l'élan, la course */
  private pace(state: JazzState): number {
    const tune = this.current!;
    if (state.race) {
      return tune.bpm * RACE_PACE;
    }
    const base = tune.bpm + (tune.nightBpm - tune.bpm) * this.night;
    return base * (0.96 + 0.08 * this.energy);
  }

  private glide(state: JazzState, most: number) {
    const target = this.pace(state);
    const step = Math.max(
      -most,
      Math.min(most, (target - this.bpm) / this.bpm)
    );
    this.bpm *= 1 + step;
  }

  /** La mesure jouée à son heure, et l'heure de la suivante */
  private sound(plan: Omit<BarPlan, "tune" | "night" | "energy">): JazzBar {
    const tune = this.current!;
    const beat = 60 / this.bpm;
    const time = this.at!;
    const notes = this.arranger.arrange({
      ...plan,
      tune,
      night: this.night,
      energy: this.energy,
    });
    const end = time + beatsOf(tune.feel) * beat;
    this.at = end;
    return { time, beat, end, notes, phase: this.phase, tune: tune.id };
  }

  /** Un motif, celui de la région ou un autre, sur le deux-cinq du morceau : sa mesure */
  private motif(
    index: number,
    tune: Tune,
    region: MusicRegion = tune.region
  ): TuneBar {
    // (l'air de Retro City commence par le sien : sur sa propre tonique)
    const root = tune.minor
      ? (tune.tonic + (tune.id === "filature" ? 0 : 5)) % 12
      : (tune.tonic + 2) % 12;
    return motifAt(region, motifShift(root), beatsOf(tune.feel))[index];
  }

  private firstChord(): Chord {
    const tune = this.current!;
    return tune.parts[tune.form[0]][0].chords[0];
  }

  /** L'entrée : le motif de la région presque seul, deux mesures, puis l'orchestre */
  private entrance(state: JazzState): JazzBar {
    const tune = this.current!;
    const index = this.bar;
    this.glide(state, GLIDE);
    const bar = this.sound({
      bar: this.motif(index, tune),
      next: index ? this.firstChord() : this.motif(1, tune).chords[0],
      index,
      lead: "theme",
      bare: index === 0,
      fill: index === 1,
    });
    this.bar++;
    if (this.bar >= 2) {
      this.phase = "jeu";
      this.bar = 0;
    }
    return bar;
  }

  /** Le pont : le deux-cinq du morceau qui vient, son tempo, puis son début */
  private bridge(state: JazzState): JazzBar {
    const tune = this.current!;
    const pair = turnaround(tune.tonic, tune.minor);
    const index = this.bar;
    this.glide(state, GLIDE_BRIDGE);
    const bar = this.sound({
      bar: { chords: [pair[index]], melody: EMPTY },
      next: index ? this.firstChord() : pair[1],
      index,
      lead: index ? "improvise" : "silence",
      fill: index === 1,
    });
    this.bar++;
    if (this.bar >= 2) {
      this.phase = "jeu";
      this.bar = 0;
    }
    return bar;
  }

  /** La victoire : le leitmotiv par tout l'orchestre, puis l'accord de la fin */
  private fanfare(): JazzBar {
    const tune = this.current!;
    const index = this.bar;
    if (index >= 2) {
      return this.closing(tune);
    }
    const bar = this.sound({
      bar: this.motif(index, tune, "coeur"),
      next: index ? this.home(tune) : this.motif(1, tune).chords[0],
      index,
      lead: "theme",
      fill: true,
    });
    // (la trompette et le vibraphone doublent le soliste)
    for (const instrument of ["trompette", "vibraphone"] as Instrument[]) {
      for (const note of this.motif(index, tune, "coeur").melody) {
        bar.notes.push({
          instrument,
          pitch: note.midi + (instrument === "vibraphone" ? 12 : 0),
          at: note.beat,
          length: note.length,
          velocity: 0.8,
        });
      }
    }
    if (index === 0) {
      bar.notes.push({
        instrument: "batterie",
        pitch: "crash",
        at: 0,
        length: 2,
        velocity: 0.5,
      });
    }
    this.bar++;
    return bar;
  }

  /**
   * La fin d'une grille : deux mesures de deux-cinq, un accord, le silence. Loin du Cœur,
   * de temps en temps, celui qui répond y cite le leitmotiv du jeu, tout bas
   */
  private ending(state: JazzState): JazzBar {
    const tune = this.current!;
    const pair = turnaround(tune.tonic, tune.minor);
    const index = this.bar;
    this.glide(state, GLIDE);
    if (index >= 2) {
      return this.closing(tune);
    }
    if (index === 0) {
      this.winks = tune.region !== "coeur" && this.random() < WINKS;
    }
    const wink = this.winks ? this.motif(index, tune, "coeur") : null;
    const bar = this.sound(
      wink
        ? {
            bar: {
              chords: wink.chords,
              melody: wink.melody.map((note) => ({ ...note, soft: true })),
            },
            next: index
              ? this.home(tune)
              : this.motif(1, tune, "coeur").chords[0],
            index,
            lead: "reponse",
          }
        : {
            bar: { chords: [pair[index]], melody: EMPTY },
            next: index ? this.home(tune) : pair[1],
            index,
            lead: index ? "silence" : "improvise",
          }
    );
    this.bar++;
    return bar;
  }

  private home(tune: Tune): Chord {
    return { root: tune.tonic, kind: tune.minor ? "m6" : "6" };
  }

  private closing(tune: Tune): JazzBar {
    const home = this.home(tune);
    const bar = this.sound({
      bar: { chords: [home], melody: EMPTY },
      next: home,
      index: 7,
      lead: "silence",
      final: true,
    });
    this.phase = "silence";
    this.pause(this.at!);
    return bar;
  }

  private pause(from: number) {
    const [a, b] = RESTS_FOR;
    this.at = from + a + (b - a) * this.random();
    this.bar = 0;
  }

  private playing(now: number, state: JazzState): JazzBar {
    const tune = this.current!;
    const { form } = tune;
    const length = form.length * 8;
    const place = this.bar % length;
    const part = Math.floor(place / 8);
    const index = place % 8;
    const bars = tune.parts[form[part]];
    const following =
      index < 7
        ? bars[index + 1]
        : tune.parts[form[(part + 1) % form.length]][0];
    this.glide(state, state.race ? GLIDE_RACE : GLIDE);
    const bar = this.sound({
      bar: bars[index],
      next: following.chords[0],
      index,
      lead: this.role(part, index, state),
      fill: index === 7 || (index === 3 && this.energy > 0.7),
    });
    this.bar++;
    if (this.bar % length === 0) {
      this.chorus++;
      if (!state.race && now - this.started > PLAYS_FOR) {
        this.phase = "fin";
        this.bar = 0;
      }
    }
    return bar;
  }

  /**
   * Qui parle : d'abord l'air entier ; ensuite des tournures par-ci par-là dans les
   * parties A, l'air revient au milieu ; puis l'air par l'autre soliste
   */
  private role(part: number, index: number, state: JazzState): LeadPart {
    const turn = this.chorus % 3;
    if (turn === 0) {
      return "theme";
    }
    if (turn === 2) {
      return part === 3 ? "theme" : "reponse";
    }
    if (part >= 2) {
      return "theme";
    }
    // (à l'arrêt, le soliste se tait plus souvent)
    const talks =
      state.race || this.energy > 0.35 ? index % 4 !== 3 : index % 2 === 0;
    return talks ? "improvise" : "silence";
  }
}
