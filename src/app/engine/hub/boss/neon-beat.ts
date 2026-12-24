/**
 * L'horloge musicale du combat contre DJ Néon : une seule, à lui (jamais celle de l'audio,
 * le combat est juste sans le son). Tout s'y cale : les dalles, les vinyles, les lasers,
 * et la musique, qui la lit (neon-music.ts). Un temps fort tous les BAR temps. Pure.
 */

/** Une mesure (temps) */
export const BAR = 4;

export class NeonBeat {
  /** Un temps (ms) */
  private length: number;

  constructor(
    private from: number,
    private tempo: number
  ) {
    this.length = 60_000 / tempo;
  }

  get bpm(): number {
    return this.tempo;
  }

  /** La durée d'un temps (ms) */
  get beat(): number {
    return this.length;
  }

  /** Les temps écoulés depuis le début du morceau (négatif : pas commencé) */
  at(now: number): number {
    return (now - this.from) / this.length;
  }

  /** L'instant de ce temps (ms) */
  when(beat: number): number {
    return this.from + beat * this.length;
  }

  /** Le début de la prochaine mesure (en temps), `least` temps plus loin au moins */
  nextBar(now: number, least = 0): number {
    return Math.max(0, Math.ceil((this.at(now) + least) / BAR - 1e-6) * BAR);
  }

  /** Le battement, 1 sur le temps, qui retombe (0..1) : les lumières */
  pulse(now: number): number {
    const at = this.at(now);
    return at < 0 ? 0 : (1 - (at - Math.floor(at))) ** 2;
  }

  /** Un autre tempo, dès cet instant : le premier temps y tombe */
  change(now: number, bpm: number) {
    this.from = now;
    this.tempo = bpm;
    this.length = 60_000 / bpm;
  }

  shift(waited: number) {
    this.from += waited;
  }
}
