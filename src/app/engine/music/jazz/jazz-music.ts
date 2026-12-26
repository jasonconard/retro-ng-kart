import type { MusicOutput } from "../adaptive-music";
import { drive } from "../music-director";
import type { MusicState } from "../music-mood";
import { Conductor, JazzSnapshot, JazzState } from "./conductor";
import { JazzPlayer } from "./player";
import { zoneOf } from "./zones";

/** Le silence avant le leitmotiv de la victoire (s) : ce qui jouait s'éteint */
const BREATH = 0.12;

/**
 * La musique jazz de l'île : un morceau par zone, le leitmotiv du jeu caché dans chacun,
 * un autre orchestre la nuit. À chaque image, l'état du jeu (`update`) ; une mesure de
 * temps en temps. L'orchestre ne se charge qu'une fois le son permis.
 */
export class JazzMusic {
  private readonly conductor: Conductor;
  private player: JazzPlayer | null = null;
  private quiet = false;
  /** La fin du leitmotiv de la victoire (s) : un écran de résultat ne le coupe pas */
  private fanfare = 0;
  /** L'état donné au chef, toujours le même objet (rien d'alloué par image) */
  private readonly state: JazzState = {
    zone: "cote",
    night: 0,
    energy: 0,
    race: false,
  };

  constructor(
    private readonly output: () => MusicOutput | null,
    random?: () => number
  ) {
    this.conductor = new Conductor(random);
  }

  /** `race` : une course ou un défi, le morceau s'emballe */
  update(dt: number, music: MusicState, race = false) {
    this.quiet = false;
    const player = this.ready();
    if (!player) {
      return;
    }
    const { state } = this;
    // (l'élan monte en deux secondes, retombe en six)
    const target = drive(music);
    state.energy +=
      (target - state.energy) *
      Math.min(1, dt / (target > state.energy ? 2 : 6));
    state.zone = zoneOf(music.biome);
    state.night = music.night;
    state.race = race;
    const bar = this.conductor.step(player.now, state);
    if (bar) {
      player.colour(music.night, race);
      player.play(bar);
    }
  }

  /** Une victoire : le leitmotiv en grand, tout de suite (non : pas encore chargée) */
  win(): boolean {
    const player = this.ready();
    if (!player) {
      return false;
    }
    player.hush(BREATH);
    for (const bar of this.conductor.win(player.now + BREATH, this.state)) {
      player.play(bar);
      this.fanfare = bar.time + 4 * bar.beat;
    }
    return true;
  }

  /** Une défaite : le silence, un moment */
  rest() {
    if (this.player) {
      this.player.hush();
      this.conductor.rest(this.player.now);
    }
  }

  /** Le silence tant qu'`update` n'est pas rappelé */
  hush() {
    if (!this.quiet) {
      this.quiet = true;
      if (this.player && this.player.now >= this.fanfare) {
        this.player.hush();
        this.conductor.hush();
      }
    }
  }

  snapshot(): JazzSnapshot | null {
    return this.player && this.conductor.snapshot(this.player.now);
  }

  dispose() {
    this.player?.dispose();
    this.player = null;
  }

  private ready(): JazzPlayer | null {
    if (!this.player) {
      const output = this.output();
      if (output?.ctx.state === "running") {
        this.player = new JazzPlayer(output.ctx, output.out);
      }
    }
    return this.player?.ready() ? this.player : null;
  }
}
