import { GameShot, gameSound } from "./game-sounds";
import { Ground, groundSoundId } from "./ground-sounds";

/** Le kart du joueur, tel qu'il est à cette image */
export interface KartState {
  /** Sa vitesse, en part de sa vitesse de pointe */
  speed: number;
  ground: Ground | null;
  airborne: boolean;
  airTicks: number;
  /** Une figure en cours */
  trick: boolean;
  /** Le petit saut (Racer.jumpStart : -1, aucun) */
  jumpStart: number;
  wallHits: number;
  /** Les pas passés à racler un mur, en tout */
  scrapes: number;
  miniTurbos: number;
  hearts: number;
  /** Ses bouées sorties (le kart amphibie) */
  floating: boolean;
}

/** Une boucle à jouer (AudioService.updateLoops) */
export interface KartLoop {
  url: string;
  volume: number;
  rate: number;
}

/** Un vol plus court (pas de la physique, 60 par seconde) : pas d'atterrissage à entendre */
const LANDING_MIN = 10;
/** Un vol aussi long : l'atterrissage au plus fort */
const LANDING_FULL = 60;
/** Deux chocs plus proches (s) : un seul s'entend */
const HIT_GAP = 0.25;
/** Une boucle entre ou s'en va en tant de temps (s) */
const FADE = 0.12;
/** En dessous de cette part de vitesse, les roues se taisent */
const ROLL_FROM = 0.06;
/** Le mur raclé s'entend encore un instant (s) : pas de hachures */
const SCRAPE_HOLD = 0.15;

/**
 * Les bruits du kart : ce qui a changé depuis l'image d'avant (un mur touché, un
 * atterrissage, un mini-turbo...), et les boucles du sol sous ses roues.
 */
export class KartSounds {
  private last: KartState | null = null;
  private readonly volumes = new Map<string, number>();
  private readonly held = new Map<string, KartLoop>();
  private clock = 0;
  private hitAt = -Infinity;
  private scrapedAt = -Infinity;

  constructor(private readonly random: () => number = Math.random) {}

  /** Un autre kart, un autre endroit : rien de ce qui a changé ne s'entend */
  reset() {
    this.last = null;
  }

  update(kart: KartState, dt: number): GameShot[] {
    this.clock += dt;
    const last = this.last;
    this.last = { ...kart };
    const shots: GameShot[] = [];
    if (last) {
      this.events(last, kart, shots);
    }
    this.roll(kart, dt);
    return shots;
  }

  /** Les boucles de cette image */
  loops(): ReadonlyMap<string, KartLoop> {
    return this.held;
  }

  /** Un choc entendu (un autre kart, un mur) : vrai s'il ne suit pas un autre de trop près */
  hit(): boolean {
    if (this.clock - this.hitAt < HIT_GAP) {
      return false;
    }
    this.hitAt = this.clock;
    return true;
  }

  private events(last: KartState, kart: KartState, shots: GameShot[]) {
    // (jamais deux fois tout à fait le même)
    const rate = 0.94 + this.random() * 0.12;
    if (kart.wallHits > last.wallHits && this.hit()) {
      // (sa vitesse d'avant : le choc l'a déjà arrêté)
      const volume = Math.min(1, 0.35 + Math.abs(last.speed) * 0.65);
      shots.push({ id: "kart-mur", volume, rate });
    }
    if (kart.jumpStart >= 0 && last.jumpStart < 0) {
      shots.push({ id: "kart-saut", rate });
    }
    if (kart.miniTurbos > last.miniTurbos) {
      shots.push({ id: "kart-mini-turbo" });
    }
    if (last.airborne && !kart.airborne && last.airTicks >= LANDING_MIN) {
      const volume = Math.min(1, 0.3 + (0.7 * last.airTicks) / LANDING_FULL);
      shots.push({ id: "kart-atterrit", volume, rate });
    }
    // (dès qu'elle part, pas à l'atterrissage)
    if (kart.trick && !last.trick) {
      shots.push({ id: "kart-figure" });
    }
    if (kart.hearts < last.hearts) {
      shots.push({ id: "course-coeur" });
    }
    if (kart.floating !== last.floating) {
      shots.push({
        id: kart.floating ? "kart-bouee-gonfle" : "kart-bouee-degonfle",
      });
    }
    if (kart.scrapes > last.scrapes) {
      this.scrapedAt = this.clock;
    }
  }

  private roll(kart: KartState, dt: number) {
    const speed = Math.min(1.3, Math.abs(kart.speed));
    const wanted = new Map<string, number>();
    if (kart.ground && !kart.airborne && kart.jumpStart < 0) {
      wanted.set(
        groundSoundId(kart.ground),
        speed < ROLL_FROM ? 0 : Math.min(1, 0.25 + 0.75 * speed)
      );
    }
    if (this.clock - this.scrapedAt < SCRAPE_HOLD && speed > ROLL_FROM) {
      wanted.set("kart-frotte", Math.min(1, 0.3 + speed));
    }
    const k = Math.min(1, dt / FADE);
    this.held.clear();
    for (const id of new Set([...this.volumes.keys(), ...wanted.keys()])) {
      const from = this.volumes.get(id) ?? 0;
      const to = wanted.get(id) ?? 0;
      const volume = from + (to - from) * k;
      const sound = gameSound(id as GameShot["id"]);
      if (!sound || (to === 0 && volume < 0.01)) {
        this.volumes.delete(id);
        continue;
      }
      this.volumes.set(id, volume);
      this.held.set(id, {
        url: sound.url,
        volume: volume * sound.volume,
        // (plus vite, plus serré)
        rate: 0.8 + 0.35 * speed,
      });
    }
  }
}
