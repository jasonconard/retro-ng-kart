import { MusicNote } from "./music-director";

/**
 * Le synthé de l'île : un piano feutré, un Rhodes, un cristal, une nappe et une basse,
 * faits d'oscillateurs (aucun fichier), dans un filtre passe-bas et une réverbération à
 * convolution calculée. Chaque note fait ses nœuds et les rend à sa fin.
 */
export type VoiceId = MusicNote["voice"];

/** Une note jouée : ses sources, à arrêter ; elle entre dans `out` */
export type VoicePlayer = (
  ctx: BaseAudioContext,
  out: AudioNode,
  note: { frequency: number; midi: number; velocity: number },
  start: number,
  duration: number
) => AudioScheduledSourceNode[];

const hertz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Une enveloppe : l'attaque, puis une chute naturelle jusqu'au silence */
function strike(
  ctx: BaseAudioContext,
  out: AudioNode,
  start: number,
  attack: number,
  peak: number,
  fall: number
): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + attack);
  gain.gain.setTargetAtTime(0, start + attack, fall);
  gain.connect(out);
  return gain;
}

function tone(
  ctx: BaseAudioContext,
  out: AudioNode,
  type: OscillatorType,
  frequency: number,
  start: number,
  end: number,
  detune = 0
): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = frequency;
  osc.detune.value = detune;
  osc.connect(out);
  osc.start(start);
  osc.stop(end);
  return osc;
}

/** Une note s'arrête après tant de fois sa chute (-43 dB : on ne l'entend plus) */
const TAIL = 5;

/** Les aigus d'une corde s'éteignent plus vite que les graves */
const ring = (midi: number) => Math.pow(2, (60 - midi) / 24);

/** La chute de chaque timbre : par seconde de note, au plus (s, au do central) */
const FALLS = {
  piano: [0.32, 1.1],
  rhodes: [0.36, 1.2],
  cristal: [0.4, 1.3],
} as const;

const piano: VoicePlayer = (ctx, out, note, start, duration) => {
  const f = note.frequency;
  const fall =
    Math.min(FALLS.piano[1], FALLS.piano[0] * duration) * ring(note.midi);
  const end = start + fall * TAIL + 0.1;
  const v = note.velocity;
  const body = strike(ctx, out, start, 0.012, 0.3 * v, fall);
  // (les harmoniques tombent les premières : le feutre)
  const second = strike(ctx, out, start, 0.008, 0.09 * v * v, fall * 0.45);
  const third = strike(ctx, out, start, 0.006, 0.045 * v * v, fall * 0.25);
  return [
    tone(ctx, body, "sine", f, start, end, -2),
    tone(ctx, body, "sine", f, start, end, 3),
    tone(ctx, second, "sine", f * 2.001, start, end),
    tone(ctx, third, "sine", f * 3.004, start, end),
  ];
};

const rhodes: VoicePlayer = (ctx, out, note, start, duration) => {
  const f = note.frequency;
  const fall =
    Math.min(FALLS.rhodes[1], FALLS.rhodes[0] * duration) * ring(note.midi);
  const end = start + fall * TAIL + 0.1;
  const body = strike(ctx, out, start, 0.008, 0.42 * note.velocity, fall);
  const carrier = tone(ctx, body, "sine", f, start, end);
  // (la lame : une modulation qui s'adoucit, plus vive si l'on frappe fort)
  const bend = strike(
    ctx,
    carrier.frequency as unknown as AudioNode,
    start,
    0.004,
    f * 0.9 * note.velocity,
    fall * 0.3
  );
  const bell = strike(ctx, out, start, 0.003, 0.035 * note.velocity, 0.12);
  return [
    carrier,
    tone(ctx, bend, "sine", f, start, end),
    tone(ctx, bell, "sine", f * 7.01, start, start + 1),
  ];
};

const crystal: VoicePlayer = (ctx, out, note, start, duration) => {
  const f = note.frequency;
  const fall =
    Math.min(FALLS.cristal[1], FALLS.cristal[0] * duration) * ring(note.midi);
  const end = start + fall * TAIL + 0.1;
  const v = note.velocity;
  const body = strike(ctx, out, start, 0.02, 0.32 * v, fall);
  const glass = strike(ctx, out, start, 0.01, 0.06 * v, fall * 0.4);
  const spark = strike(ctx, out, start, 0.004, 0.025 * v, 0.15);
  return [
    tone(ctx, body, "sine", f, start, end),
    tone(ctx, glass, "sine", f * 2.76, start, end),
    tone(ctx, spark, "sine", f * 5.4, start, start + 1.2),
  ];
};

const pad: VoicePlayer = (ctx, out, note, start, duration) => {
  const rise = Math.min(1.8, duration * 0.4);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(0.16 * note.velocity, start + rise);
  gain.gain.setTargetAtTime(0, start + duration, 0.9);
  gain.connect(out);
  const end = start + duration + 6;
  const f = note.frequency;
  return [-7, 6].map((d) => tone(ctx, gain, "triangle", f, start, end, d));
};

const bass: VoicePlayer = (ctx, out, note, start, duration) => {
  const fall = duration * 0.35;
  const end = start + fall * TAIL;
  const body = strike(ctx, out, start, 0.03, 0.42 * note.velocity, fall);
  // (l'octave : entendue sur les petits haut-parleurs)
  const over = strike(ctx, out, start, 0.03, 0.12 * note.velocity, fall * 0.7);
  return [
    tone(ctx, body, "sine", note.frequency, start, end),
    tone(ctx, over, "triangle", note.frequency * 2, start, end),
  ];
};

/** Les timbres rendus : une hauteur sur six demi-tons, à cette force, à cette cadence */
const BAKED_EVERY = 6;
const BAKED_VELOCITY = 0.6;
const BAKED_RATE = 24_000;

/**
 * Un timbre calculé une fois par hauteur (une note longue), puis rejoué comme un son,
 * un peu plus vite ou plus lentement : un nœud au lieu de sept par note. La première
 * note d'une hauteur est jouée par les oscillateurs pendant qu'elle se calcule ; sans
 * OfflineAudioContext, toutes.
 */
export function bakedVoice(
  live: VoicePlayer,
  [share, longest]: readonly [number, number]
): VoicePlayer {
  const buffers = new Map<number, AudioBuffer | null>();
  const bake = async (midi: number) => {
    buffers.set(midi, null);
    try {
      const seconds = longest * ring(midi) * TAIL + 0.1;
      const ctx = new OfflineAudioContext(
        1,
        Math.ceil(seconds * BAKED_RATE),
        BAKED_RATE
      );
      const note = { frequency: hertz(midi), midi, velocity: BAKED_VELOCITY };
      live(ctx, ctx.destination, note, 0, longest / share);
      buffers.set(midi, await ctx.startRendering());
    } catch {
      // (pas de rendu ici : les oscillateurs restent)
    }
  };
  return (ctx, out, note, start, duration) => {
    const midi = Math.round(note.midi / BAKED_EVERY) * BAKED_EVERY;
    const buffer = buffers.get(midi);
    if (!buffer) {
      if (!buffers.has(midi)) {
        void bake(midi);
      }
      return live(ctx, out, note, start, duration);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(note.velocity / BAKED_VELOCITY, start);
    const fall = Math.min(longest, share * duration) * ring(note.midi);
    // (une note plus courte que la rendue : la chute qui manque)
    const missing = 1 / fall - 1 / (longest * ring(note.midi));
    if (missing > 0.01) {
      gain.gain.setTargetAtTime(0, start, 1 / missing);
    }
    gain.connect(out);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = Math.pow(2, (note.midi - midi) / 12);
    source.connect(gain);
    source.start(start);
    source.stop(start + fall * TAIL + 0.1);
    return [source];
  };
}

export const SYNTH_VOICES: Record<VoiceId, VoicePlayer> = {
  piano,
  rhodes,
  cristal: crystal,
  nappe: pad,
  basse: bass,
};

/**
 * Une voix faite d'un son enregistré (à la hauteur `midi`), jouée plus vite ou plus
 * lentement : pour remplacer un timbre par un fichier (`MusicSynth.voices`)
 */
export function sampledVoice(buffer: AudioBuffer, midi: number): VoicePlayer {
  return (ctx, out, note, start, duration) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(note.velocity, start);
    gain.gain.setTargetAtTime(0, start + duration, 0.4);
    gain.connect(out);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = Math.pow(2, (note.midi - midi) / 12);
    source.connect(gain);
    source.start(start);
    source.stop(start + duration + 3);
    return [source];
  };
}

/** Une salle : du bruit qui s'éteint, de plus en plus sourd (s) */
export function roomImpulse(ctx: BaseAudioContext, seconds = 3.2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let low = 0;
    for (let n = 0; n < length; n++) {
      const t = n / length;
      low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * t);
      data[n] = low * Math.pow(1 - t, 2.6) * Math.min(1, n / 400);
    }
  }
  return buffer;
}

/** Les lignes de la salle légère : leur retard (s, sans multiple commun) */
const LINES = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0689, 0.0797];
/** Son temps d'extinction (-60 dB, s), ce qu'elle garde des aigus (Hz), son niveau */
const ROOM_TIME = 4.2;
const ROOM_TONE = 15_000;
const ROOM_LEVEL = 0.125;

/** Une salle : où le son entre, d'où il sort */
export interface Room {
  input: AudioNode;
  output: AudioNode;
  nodes: AudioNode[];
}

/** La salle calculée (roomImpulse) : la plus belle, six fois plus chère */
function convolvedRoom(ctx: BaseAudioContext): Room {
  const room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx);
  return { input: room, output: room, nodes: [room] };
}

/**
 * La salle légère : huit retards qui se renvoient le son l'un à l'autre, plus sourds à
 * chaque tour, de part et d'autre de la tête ; deux passe-tout étalent l'attaque avant
 */
export function delayRoom(ctx: BaseAudioContext, seconds = ROOM_TIME): Room {
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };
  const gain = (value: number) => {
    const node = keep(ctx.createGain());
    node.gain.value = value;
    return node;
  };
  const input = gain(1);
  let spread: AudioNode = input;
  for (const time of [0.0113, 0.0059]) {
    // (un passe-tout : e = x + g d, d le retard de e, sortie d - g e)
    const g = 0.6;
    const enter = gain(1);
    const delay = keep(ctx.createDelay(0.1));
    delay.delayTime.value = time;
    const out = gain(1);
    const back = gain(g);
    const direct = gain(-g);
    spread.connect(enter);
    enter.connect(delay);
    delay.connect(back);
    back.connect(enter);
    enter.connect(direct);
    direct.connect(out);
    delay.connect(out);
    spread = out;
  }
  const output = keep(ctx.createChannelMerger(2));
  const sides = [gain(ROOM_LEVEL), gain(ROOM_LEVEL)];
  sides.forEach((side, n) => side.connect(output, 0, n));
  // (chaque ligne reçoit les autres : elle-même moins un quart de la somme)
  const shared = gain(-2 / LINES.length);
  LINES.forEach((time, n) => {
    const line = keep(ctx.createDelay(0.2));
    line.delayTime.value = time;
    const tone = keep(ctx.createBiquadFilter());
    tone.type = "lowpass";
    tone.frequency.value = ROOM_TONE;
    // (dB : sans bosse à la coupure)
    tone.Q.value = -3;
    const back = gain(Math.pow(10, (-3 * time) / seconds));
    spread.connect(line);
    line.connect(tone);
    tone.connect(back);
    back.connect(line);
    back.connect(shared);
    shared.connect(line);
    back.connect(sides[n % 2]);
  });
  return { input, output, nodes };
}

/** Le filtre, sourd et clair (Hz) */
const DULL = 700;
const CLEAR = 6500;
/** Le niveau général : derrière les moteurs et la nature */
const LEVEL = 0.5;

export class MusicSynth {
  /** Les timbres (remplaçables par des sons enregistrés : sampledVoice) */
  readonly voices: Record<VoiceId, VoicePlayer> = {
    ...SYNTH_VOICES,
    piano: bakedVoice(piano, FALLS.piano),
    rhodes: bakedVoice(rhodes, FALLS.rhodes),
    cristal: bakedVoice(crystal, FALLS.cristal),
  };
  private readonly input: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly wet: GainNode;
  private readonly room: Room;
  private readonly level: GainNode;
  private readonly playing = new Set<AudioScheduledSourceNode>();

  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode,
    /** La grande salle calculée (la page d'écoute, pour comparer) */
    grand = false
  ) {
    this.input = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.Q.value = 0.4;
    this.filter.frequency.value = 2000;
    this.room = grand ? convolvedRoom(ctx) : delayRoom(ctx);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.4;
    this.level = ctx.createGain();
    this.level.gain.value = LEVEL;
    this.input.connect(this.filter);
    this.filter.connect(this.level);
    this.filter.connect(this.room.input);
    this.room.output.connect(this.wet);
    this.wet.connect(this.level);
    this.level.connect(out);
  }

  /** La couleur : l'ouverture du filtre et la réverbération, 0 à 1, glissées */
  colour(brightness: number, reverb: number) {
    const now = this.ctx.currentTime;
    const hz =
      DULL * Math.pow(CLEAR / DULL, Math.min(1, Math.max(0, brightness)));
    this.filter.frequency.setTargetAtTime(hz, now, 0.8);
    this.wet.gain.setTargetAtTime(reverb, now, 0.8);
  }

  play(notes: readonly MusicNote[]) {
    const now = this.ctx.currentTime + 0.06;
    this.level.gain.cancelScheduledValues(now);
    this.level.gain.setTargetAtTime(LEVEL, now - 0.05, 0.02);
    for (const n of notes) {
      // (un nœud par note, détaché à la fin de sa dernière source)
      const out = this.ctx.createGain();
      out.connect(this.input);
      const sources = this.voices[n.voice](
        this.ctx,
        out,
        { frequency: hertz(n.midi), midi: n.midi, velocity: n.velocity },
        now + n.at,
        n.duration
      );
      let left = sources.length;
      for (const source of sources) {
        this.playing.add(source);
        source.onended = () => {
          this.playing.delete(source);
          if (--left === 0) {
            out.disconnect();
          }
        };
      }
    }
  }

  /** Le silence, en un fondu (une course commence, le menu s'ouvre) */
  hush(fade = 0.5) {
    const now = this.ctx.currentTime;
    this.level.gain.cancelScheduledValues(now);
    this.level.gain.setTargetAtTime(0, now, fade / 3);
    for (const source of this.playing) {
      source.stop(now + fade);
    }
  }

  dispose() {
    for (const source of this.playing) {
      source.onended = null;
      source.stop();
    }
    this.playing.clear();
    for (const node of [
      this.input,
      this.filter,
      ...this.room.nodes,
      this.wet,
      this.level,
    ]) {
      node.disconnect();
    }
  }
}
