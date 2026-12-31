import type { MusicOutput } from "../adaptive-music";
import { drive } from "../music-director";
import type { MusicState } from "../music-mood";
import { Conductor, JazzSnapshot, JazzState } from "./conductor";
import { JazzPlayer } from "./player";
import { zoneOf } from "./zones";

/** Le silence avant le leitmotiv de la victoire (s) : ce qui jouait s'éteint */
const BREATH = 0.12;

/**
 * L'orchestre, un seul pour l'île et pour le lecteur de musique : ses instruments
 * décodés prennent de la place. Seul le dernier qui y a joué le fait taire.
 */
export class JazzBand {
  player: JazzPlayer | null = null;
  owner: object | null = null;

  constructor(private readonly output: () => MusicOutput | null) {}

  /** L'orchestre s'il peut jouer (sinon ses instruments se chargent) */
  ready(): JazzPlayer | null {
    if (!this.player) {
      const output = this.output();
      if (output?.ctx.state === "running") {
        this.player = new JazzPlayer(output.ctx, output.out);
      }
    }
    return this.player?.ready() ? this.player : null;
  }

  dispose() {
    this.player?.dispose();
    this.player = null;
  }
}

/**
 * La musique jazz de l'île : un morceau par zone, le leitmotiv du jeu caché dans chacun,
 * un autre orchestre la nuit. À chaque image, l'état du jeu (`update`) ; une mesure de
 * temps en temps. L'orchestre ne se charge qu'une fois le son permis.
 */
export class JazzMusic {
  private readonly conductor: Conductor;
  private quiet = false;
  /** Demandé par le lecteur : entrer tout de suite, au début ou là où il en était */
  private entering: "start" | "again" | null = null;
  /** La fin de la dernière mesure jouée (s) */
  private until = 0;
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
    output: () => MusicOutput | null,
    random?: () => number,
    private readonly band = new JazzBand(output)
  ) {
    this.conductor = new Conductor(random);
  }

  /** `race` : une course ou un défi, le morceau s'emballe */
  update(dt: number, music: MusicState, race = false) {
    this.quiet = false;
    const player = this.band.ready();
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
    if (this.entering) {
      this.conductor.enter(player.now, state, this.entering === "start");
      this.entering = null;
    }
    const bar = this.conductor.step(player.now, state);
    if (bar) {
      this.take(player);
      this.until = bar.end;
      player.colour(music.night, race);
      player.play(bar);
    }
  }

  /** Sans attendre le silence d'entrée ; `again` : là où il en était */
  enter(again = false) {
    this.entering = again ? "again" : "start";
  }

  /** Le morceau est allé à son accord de fin */
  get finished(): boolean {
    const player = this.band.player;
    return (
      !!player &&
      !this.entering &&
      this.until > 0 &&
      this.conductor.resting &&
      player.now >= this.until
    );
  }

  /** Une victoire : le leitmotiv en grand, tout de suite (non : pas encore chargée) */
  win(): boolean {
    const player = this.band.ready();
    if (!player) {
      return false;
    }
    this.band.owner = this;
    player.hush(BREATH);
    for (const bar of this.conductor.win(player.now + BREATH, this.state)) {
      player.play(bar);
      this.fanfare = bar.end;
    }
    return true;
  }

  /** Une défaite : le silence, un moment */
  rest() {
    const { player } = this.band;
    if (player) {
      this.silence(player);
      this.conductor.rest(player.now);
    }
  }

  /** Le silence tant qu'`update` n'est pas rappelé */
  hush() {
    if (!this.quiet) {
      this.quiet = true;
      const { player } = this.band;
      if (player && player.now >= this.fanfare) {
        this.silence(player);
        this.conductor.hush();
      }
    }
  }

  snapshot(): JazzSnapshot | null {
    const { player } = this.band;
    return player && this.conductor.snapshot(player.now);
  }

  dispose() {
    this.band.dispose();
  }

  /** L'orchestre passe à celui-ci : l'autre se tait */
  private take(player: JazzPlayer) {
    if (this.band.owner !== this) {
      if (this.band.owner) {
        player.hush();
      }
      this.band.owner = this;
    }
  }

  private silence(player: JazzPlayer) {
    if (this.band.owner === this || !this.band.owner) {
      player.hush();
    }
  }
}
