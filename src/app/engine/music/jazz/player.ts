import { delayRoom } from "../music-synth";
import type { Hit } from "./arranger";
import type { JazzBar } from "./conductor";
import type { Instrument } from "./tunes";

/** La carte d'un instrument : [hauteur ou coup, début (s), durée (s)] */
interface Card {
  gain: number;
  notes: [number | Hit, number, number][];
}

/** Une note enregistrée, son attaque trouvée dans le fichier */
interface Slice {
  key: number | Hit;
  start: number;
  length: number;
}

interface Bank {
  buffer: AudioBuffer;
  gain: number;
  slices: Slice[];
}

/** La place de chaque instrument : sa force, son côté (-1 à 1), sa part de la salle */
const SEATS: Record<Instrument, { gain: number; pan: number; room: number }> = {
  basse: { gain: 0.62, pan: -0.05, room: 0.06 },
  batterie: { gain: 0.88, pan: 0.12, room: 0.3 },
  piano: { gain: 1.35, pan: 0.28, room: 0.35 },
  harpe: { gain: 1.45, pan: 0.3, room: 0.5 },
  vibraphone: { gain: 1.08, pan: -0.2, room: 0.45 },
  trompette: { gain: 1.25, pan: 0.1, room: 0.45 },
  sourdine: { gain: 1.5, pan: 0.05, room: 0.6 },
  clarinette: { gain: 1.6, pan: -0.1, room: 0.45 },
  flute: { gain: 1.22, pan: -0.1, room: 0.55 },
};
/** Toujours là ; les autres se chargent avec le morceau qui les demande */
const RHYTHM: readonly Instrument[] = [
  "basse",
  "batterie",
  "piano",
  "vibraphone",
];
/** Les solistes gardés en plus de l'orchestre de base (la mémoire de l'iPad) */
const SOLOISTS_KEPT = 3;
/** Le fondu quand elle se tait d'un coup, la montée quand elle reprend (s) */
const HUSH = 0.35;
/** La salle : petite, un club (s) */
const CLUB = 1.3;
/** La force de l'ensemble : derrière les moteurs et la nature, plus haut en course */
const LEVEL = 0.46;
const RACE_LEVEL = 0.62;
/** Ce qu'une note relâchée met à s'éteindre (s) */
const RELEASE: Partial<Record<Instrument, number>> = {
  vibraphone: 0.4,
  harpe: 0.6,
  piano: 0.14,
  basse: 0.05,
};
/** Les lames et les cordes sonnent plus longtemps que la note écrite */
const RINGS: Partial<Record<Instrument, number>> = {
  vibraphone: 1.5,
  harpe: 1,
};

/** Un son qui n'a pas pu se charger : redemandé après (s) */
const RETRY = 15;

const FOLDER = "assets/music/";

/**
 * L'attaque d'une note dans le son décodé : un mp3 peut se décaler de quelques centièmes
 * d'un navigateur à l'autre, et une note en retard ne swingue plus
 */
export function attackOf(
  data: Float32Array,
  rate: number,
  start: number,
  length: number
): number {
  const from = Math.max(0, Math.floor((start - 0.06) * rate));
  const to = Math.min(data.length, Math.floor((start + 0.07) * rate));
  const end = Math.min(
    data.length,
    Math.floor((start + Math.min(length, 0.4)) * rate)
  );
  let peak = 0;
  for (let n = from; n < end; n++) {
    peak = Math.max(peak, Math.abs(data[n]));
  }
  for (let n = from; n < to; n++) {
    if (Math.abs(data[n]) > peak * 0.04) {
      return Math.max(0, n / rate - 0.002);
    }
  }
  return start;
}

/** L'orchestre : charge les instruments, joue les mesures du chef à l'heure dite */
export class JazzPlayer {
  private cards: Promise<Record<string, Card>> | null = null;
  private readonly banks = new Map<Instrument, Bank | null>();
  /** Quand redemander un instrument qui n'est pas venu (s) */
  private readonly retryAt = new Map<Instrument, number>();
  /** L'ordre des derniers solistes entendus */
  private recent: Instrument[] = [];
  private readonly seats = new Map<Instrument, AudioNode>();
  private readonly master: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly nodes: AudioNode[] = [];
  private readonly sounding = new Set<AudioBufferSourceNode>();
  private closed = false;
  private quiet = false;
  private level = LEVEL;

  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode,
    private readonly fetchFile: (url: string) => Promise<Response> = (url) =>
      fetch(url)
  ) {
    this.master = this.keep(ctx.createGain());
    this.master.gain.value = LEVEL;
    this.tone = this.keep(ctx.createBiquadFilter());
    this.tone.type = "lowpass";
    this.tone.frequency.value = 16_000;
    this.tone.Q.value = -3;
    this.tone.connect(this.master);
    this.master.connect(out);
    const room = delayRoom(ctx, CLUB);
    this.nodes.push(...room.nodes);
    room.output.connect(this.tone);
    for (const [name, seat] of Object.entries(SEATS)) {
      const enter = this.keep(ctx.createGain());
      enter.gain.value = seat.gain;
      const pan = this.keep(ctx.createStereoPanner());
      pan.pan.value = seat.pan;
      const send = this.keep(ctx.createGain());
      send.gain.value = seat.room;
      enter.connect(pan);
      pan.connect(this.tone);
      enter.connect(send);
      send.connect(room.input);
      this.seats.set(name as Instrument, enter);
    }
  }

  /** L'heure du son (s) */
  get now(): number {
    return this.ctx.currentTime;
  }

  /** L'orchestre de base est-il prêt ? (sinon le demander) */
  ready(): boolean {
    let all = true;
    for (const name of RHYTHM) {
      all = this.has(name) && all;
    }
    return all;
  }

  /** Un instrument chargé ? Sinon son chargement part (et repart s'il a échoué) */
  has(name: Instrument): boolean {
    const bank = this.banks.get(name);
    if (
      bank === undefined ||
      (!bank && this.now >= (this.retryAt.get(name) ?? Infinity))
    ) {
      this.banks.set(name, null);
      this.retryAt.delete(name);
      void this.load(name);
    }
    return !!bank;
  }

  /** La nuit : un peu plus feutré ; une course : un peu plus fort */
  colour(night: number, race: boolean) {
    const level = race ? RACE_LEVEL : LEVEL;
    if (level !== this.level) {
      this.level = level;
      this.master.gain.setTargetAtTime(level, this.ctx.currentTime, 0.5);
    }
    this.tone.frequency.setTargetAtTime(
      16_000 - 9500 * night,
      this.ctx.currentTime,
      2
    );
  }

  play(bar: JazzBar) {
    this.wake(bar.time);
    for (const note of bar.notes) {
      let name = note.instrument;
      if (!this.has(name)) {
        // (pas encore là : le vibraphone parle à sa place)
        if (typeof note.pitch !== "number") {
          continue;
        }
        name = "vibraphone";
      } else if (!RHYTHM.includes(name)) {
        this.remember(name);
      }
      const bank = this.banks.get(name);
      const seat = this.seats.get(name);
      if (bank && seat) {
        this.note(
          bank,
          seat,
          note.pitch,
          bar.time + note.at * bar.beat,
          note.length * bar.beat * (RINGS[name] ?? 0.94),
          note.velocity,
          RELEASE[name] ?? 0.08
        );
      }
    }
  }

  /** Le silence en `seconds` : tout de suite, mais sans claquement */
  hush(seconds = HUSH) {
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0, now, seconds / 4);
    for (const source of this.sounding) {
      source.stop(now + seconds);
    }
    this.sounding.clear();
    this.quiet = true;
  }

  dispose() {
    this.closed = true;
    this.hush();
    for (const node of this.nodes) {
      node.disconnect();
    }
    this.banks.clear();
  }

  /** Le son revient juste avant la première note */
  private wake(at: number) {
    if (this.quiet) {
      this.quiet = false;
      const from = Math.max(this.ctx.currentTime, at - 0.03);
      this.master.gain.setTargetAtTime(this.level, from, 0.01);
    }
  }

  private keep<T extends AudioNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  private note(
    bank: Bank,
    seat: AudioNode,
    pitch: number | Hit,
    start: number,
    length: number,
    velocity: number,
    release: number
  ) {
    let slice: Slice | undefined;
    let rate = 1;
    if (typeof pitch === "number") {
      for (const one of bank.slices) {
        if (
          !slice ||
          Math.abs((one.key as number) - pitch) <
            Math.abs((slice.key as number) - pitch)
        ) {
          slice = one;
        }
      }
      if (slice) {
        rate = Math.pow(2, (pitch - (slice.key as number)) / 12);
      }
    } else {
      slice = bank.slices.find((one) => one.key === pitch);
    }
    if (!slice) {
      return;
    }
    const { ctx } = this;
    const at = Math.max(ctx.currentTime, start);
    const whole = slice.length / rate;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(velocity * bank.gain, at);
    const source = ctx.createBufferSource();
    source.buffer = bank.buffer;
    source.playbackRate.value = rate;
    source.connect(gain);
    gain.connect(seat);
    let end = whole;
    if (typeof pitch === "number" && length < whole) {
      gain.gain.setTargetAtTime(0, at + length, release);
      end = Math.min(whole, length + 6 * release);
    }
    source.start(at, slice.start, slice.length);
    source.stop(at + end);
    this.sounding.add(source);
    source.onended = () => {
      this.sounding.delete(source);
      source.disconnect();
      gain.disconnect();
    };
  }

  /** Les derniers solistes restent ; un plus ancien rend sa mémoire */
  private remember(name: Instrument) {
    if (this.recent[0] === name) {
      return;
    }
    this.recent = [name, ...this.recent.filter((one) => one !== name)];
    for (const old of this.recent.splice(SOLOISTS_KEPT)) {
      this.banks.delete(old);
    }
  }

  private async load(name: Instrument) {
    try {
      this.cards ??= this.fetchFile(FOLDER + "instruments.json").then((r) =>
        r.json()
      );
      const [cards, file] = await Promise.all([
        this.cards,
        this.fetchFile(`${FOLDER}${name}.mp3`).then((r) => r.arrayBuffer()),
      ]);
      const buffer = await this.ctx.decodeAudioData(file);
      if (this.closed) {
        return;
      }
      const card = cards[name];
      const data = buffer.getChannelData(0);
      const slices = card.notes.map(([key, start, length]) => ({
        key,
        start: attackOf(data, buffer.sampleRate, start, length),
        length,
      }));
      this.banks.set(name, { buffer, gain: card.gain, slices });
    } catch {
      // (sans réseau, sans décodeur : l'instrument se tait, l'île continue)
      this.cards = null;
      this.retryAt.set(name, this.ctx.currentTime + RETRY);
      console.warn(`Musique : ${name} n'a pas pu se charger`);
    }
  }
}
