import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { AdaptiveMusicEngine } from "../../engine/music/adaptive-music";
import { JazzSnapshot } from "../../engine/music/jazz/conductor";
import { JazzMusic } from "../../engine/music/jazz/jazz-music";
import { MusicSnapshot } from "../../engine/music/music-director";
import { MusicState } from "../../engine/music/music-mood";
import { AudioService } from "../../engine/services/audio.service";
import { MenuMusicService } from "../../shared/services/menu-music.service";
import { MusicStyle } from "../../shared/services/settings.service";

/** Un pas de la musique (ms) */
const STEP = 50;

const START: MusicState = {
  speed: 0.3,
  drifting: false,
  boosting: false,
  airborne: false,
  near: 0,
  biome: "meadow",
  night: 0,
  rain: 0,
  altitude: 0,
  cave: false,
};

type Slider = "speed" | "near" | "night" | "rain" | "altitude";
type Toggle = "drifting" | "boosting" | "airborne" | "cave";

/**
 * Page cachée /debug/musique (un outil de travail, liée nulle part) : la musique de
 * l'île (engine/music) sans le jeu, sa conduite et son lieu réglés à la main, ce
 * qu'elle joue écrit à l'écran.
 */
@Component({
  selector: "app-debug-music",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: "./debug-music.component.html",
  styleUrl: "./debug-music.component.scss",
})
export class DebugMusicComponent implements OnDestroy {
  private readonly audio = inject(AudioService);
  private readonly menuMusic = inject(MenuMusicService);
  private engine = this.make(false);
  private readonly jazz = new JazzMusic(() => this.audio.musicOutput());
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly state = signal<MusicState>(START);
  readonly style = signal<MusicStyle>("jazz");
  /** Une course ou un défi : le jazz s'emballe */
  readonly race = signal(false);
  readonly jazzNow = signal<JazzSnapshot | null>(null);
  /** La grande réverbération calculée, au lieu de celle du jeu */
  readonly grand = signal(false);
  readonly playing = signal(false);
  readonly now = signal<MusicSnapshot | null>(null);
  readonly percent = computed(() =>
    Math.round((this.now()?.intensity ?? 0) * 100)
  );

  readonly sliders: { key: Slider; name: string }[] = [
    { key: "speed", name: "Vitesse" },
    { key: "near", name: "Kart proche" },
    { key: "night", name: "Nuit" },
    { key: "rain", name: "Pluie" },
    { key: "altitude", name: "Altitude" },
  ];
  readonly toggles: { key: Toggle; name: string }[] = [
    { key: "drifting", name: "Dérapage" },
    { key: "boosting", name: "Turbo" },
    { key: "airborne", name: "En l'air" },
    { key: "cave", name: "Grotte" },
  ];
  readonly biomes: { id: string; name: string }[] = [
    { id: "meadow", name: "Prairie" },
    { id: "forest", name: "Forêt" },
    { id: "taiga", name: "Taïga" },
    { id: "tundra", name: "Toundra" },
    { id: "beach", name: "Plage" },
    { id: "sea", name: "Mer" },
    { id: "city", name: "Ville" },
    { id: "sakura", name: "Collines sakura" },
    { id: "bamboo", name: "Bambouseraie" },
    { id: "snow", name: "Neige" },
    { id: "rock", name: "Roche" },
    { id: "jungle", name: "Jungle" },
    { id: "swamp", name: "Marais" },
    { id: "mushroom", name: "Champignons" },
    { id: "crystalwaste", name: "Désert de cristaux" },
    { id: "desert", name: "Désert" },
    { id: "gorge", name: "Gorge" },
    { id: "sandstone", name: "Piliers de grès" },
    { id: "volcano", name: "Volcan" },
    { id: "basalt", name: "Basalte" },
  ];

  constructor() {
    this.menuMusic.pause(true);
  }

  toggle() {
    if (this.playing()) {
      this.halt();
      return;
    }
    this.playing.set(true);
    void this.audio.resume();
    this.timer = setInterval(() => {
      if (this.style() === "jazz") {
        this.jazz.update(STEP / 1000, this.state(), this.race());
        this.jazzNow.set(this.jazz.snapshot());
        return;
      }
      this.engine.update(STEP / 1000, this.state());
      this.now.set(this.engine.snapshot());
    }, STEP);
  }

  /** L'autre style : celui qui jouait se tait */
  choose(style: MusicStyle) {
    this.style.set(style);
    this.engine.hush();
    this.jazz.hush();
  }

  /** Le leitmotiv de la victoire */
  win() {
    this.jazz.win();
  }

  /** L'autre réverbération, pour comparer à l'oreille */
  swapRoom() {
    this.engine.dispose();
    this.grand.update((g) => !g);
    this.engine = this.make(this.grand());
  }

  next() {
    this.engine.playNext();
  }

  set(key: keyof MusicState, value: string | boolean) {
    const number = typeof value === "string" && key !== "biome";
    this.state.update((s) => ({ ...s, [key]: number ? +value : value }));
  }

  ngOnDestroy() {
    this.halt();
    this.engine.dispose();
    this.jazz.dispose();
    this.menuMusic.pause(false);
  }

  private make(grand: boolean): AdaptiveMusicEngine {
    return new AdaptiveMusicEngine(
      () => this.audio.musicOutput(),
      undefined,
      grand
    );
  }

  private halt() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.playing.set(false);
    this.jazz.hush();
    this.engine.hush();
  }
}
