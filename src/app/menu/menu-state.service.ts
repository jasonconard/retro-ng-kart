import { pilotOpen } from "../engine/race/pilot-locks";
import { Injectable, computed, effect, inject, signal } from "@angular/core";
import { DriverService } from "../engine/services/driver.service";
import { Driver } from "../engine/models/driver";
import { DriverStats } from "../engine/models/driverStats";
import {
  ArenaGame,
  Difficulty,
  GameMode,
  RACE_RULES,
  Rules,
} from "../engine/models/rules";
import { STATS_MAX } from "../engine/kart.constants";
import { Kart3dLook } from "../engine/kart3d/kart3d";
import { isSticker } from "../engine/kart3d/stickers";
import type { KartLook } from "../engine/multi/multi-protocol";
import { ProgressService } from "./progress.service";
import { VehicleStoreService } from "./vehicle-store.service";
import { ShopStoreService } from "./shop-store.service";
import { StyleRewardsService } from "./style-rewards.service";
import { Outfit, outfitOf } from "./outfits";
import { Paint, isPrize, paintById } from "./paints";
import {
  ARENAS,
  ARENA_DURATIONS,
  PAINT_DURATIONS,
  ARENA_GAMES,
  ARENA_HEARTS,
  ARENA_RIVALS,
  ARENA_SETTINGS,
  CIRCUITS,
  COMBAT_GADGETS,
  CUPS,
  DIFFICULTIES,
  GaragePart,
  KART_GADGETS,
  EffectId,
  NO_PART,
  SANDBOX_SETTINGS,
  STATS,
  Setting,
  StatDeltas,
  TYRES,
  VEHICLES,
  WORLDS,
} from "./catalog";

/** Highest stat shown and applied (the gauges go from 1 to STATS_MAX - 1) */
export const STAT_LIMIT = STATS_MAX - 1;

/** An effect of the vehicle: shown or not, its colour */
export interface EffectChoice {
  on: boolean;
  color: string;
}

export type Effects = Record<EffectId, EffectChoice>;

export interface Loadout {
  vehicle: string;
  gadget: string;
  tyres: string;
  effects: Effects;
  /** Un autocollant d'animal rare (stickers.ts) ; absent : l'emblème du pilote */
  sticker?: string;
  /** La livrée légendaire (tous les animaux rares rencontrés) */
  legend?: boolean;
  /** Les roues runiques (le sanctuaire des Quatre Sceaux) */
  runes?: boolean;
  /** La lanterne spectrale cachée (elle marche quand même : progression/spectral.ts) */
  noLantern?: boolean;
  /** Une peinture (paints.ts), à la place des couleurs du pilote */
  paint?: string;
}

/** Ce qu'un aperçu change : des pièces, un autre pilote, une tenue (null : l'original) */
export type LookChange = Partial<Loadout> & {
  driver?: string;
  outfit?: string | null;
};

export const DEFAULT_EFFECTS: Effects = {
  flame: { on: true, color: "#3db8ff" },
  neon: { on: false, color: "#ff4fa0" },
  trail: { on: true, color: "#ffc83d" },
};

const DEFAULT_LOADOUT: Loadout = {
  vehicle: VEHICLES[0].id,
  gadget: NO_PART.id,
  tyres: "standard",
  effects: DEFAULT_EFFECTS,
};

const EFFECT_ORDER: EffectId[] = ["flame", "neon", "trail"];

/** The effects as the network sends them: "1#3db8ff,0#ff4fa0,1#ffc83d" */
export function encodeEffects(effects: Effects): string {
  return EFFECT_ORDER.map(
    (id) => `${effects[id].on ? 1 : 0}${effects[id].color}`
  ).join(",");
}

/** The effects from the network (the defaults where unreadable) */
export function decodeEffects(text: string | undefined): Effects {
  const parts = (text ?? "").split(",");
  const out = { ...DEFAULT_EFFECTS };
  EFFECT_ORDER.forEach((id, i) => {
    const m = /^([01])(#[\da-f]{6})$/i.exec(parts[i] ?? "");
    if (m) {
      out[id] = { on: m[1] === "1", color: m[2] };
    }
  });
  return out;
}

/** Another player's kart in 3D, from its look as the network sends it */
export function kart3dLookOf(look: KartLook): Kart3dLook {
  const part = (parts: GaragePart[], id: string) =>
    parts.find((p) => p.id === id);
  const outfit = outfitOf(look.driver, look.outfit);
  // (une peinture d'une version plus récente : les couleurs de son pilote)
  const paint = look.legend ? undefined : paintById(look.paint);
  return {
    driver: look.driver,
    vehicle: part(VEHICLES, look.vehicle)?.model ?? VEHICLES[0].model,
    wheel: part(TYRES, look.tyres)?.model ?? "classique",
    ...accessoryOf([...KART_GADGETS, ...COMBAT_GADGETS], look.gadget),
    effects: decodeEffects(look.effects),
    ...(isSticker(look.sticker) ? { sticker: look.sticker } : {}),
    ...(look.legend ? { legend: true } : {}),
    ...(look.runes ? { runes: true } : {}),
    ...(look.noLantern ? { noLantern: true } : {}),
    ...(outfit ? { outfit: outfit.model } : {}),
    ...(paint ? { paint: paint.id } : {}),
  };
}

/** An accessory on the kart: its model, its own tint if it has one (a zone's merchant's) */
function accessoryOf(
  gadgets: readonly GaragePart[],
  id: string
): Pick<Kart3dLook, "accessory" | "tint"> {
  const gadget = gadgets.find((part) => part.id === id);
  return {
    accessory: gadget?.model ?? null,
    ...(gadget?.tint ? { tint: gadget.tint } : {}),
  };
}

/** A driver's stats with the parts of a look (another player's, an AI's) */
export function lookStats(
  stats: DriverStats,
  look: Pick<KartLook, "vehicle" | "tyres" | "gadget">
): DriverStats {
  const parts = [
    VEHICLES.find((part) => part.id === look.vehicle),
    TYRES.find((part) => part.id === look.tyres),
    [...KART_GADGETS, ...COMBAT_GADGETS].find(
      (part) => part.id === look.gadget
    ),
  ];
  return applyDeltas(stats, sumDeltas(parts.filter((part) => !!part)));
}

/** Sum of the deltas of several parts */
export function sumDeltas(parts: GaragePart[]): StatDeltas {
  const total: StatDeltas = {};
  for (const part of parts) {
    for (const { key } of STATS) {
      const delta = part.deltas[key];
      if (delta) {
        total[key] = (total[key] ?? 0) + delta;
      }
    }
  }
  return total;
}

/** The stats with the deltas, kept between 1 and STAT_LIMIT */
export function applyDeltas(
  stats: DriverStats,
  deltas: StatDeltas
): DriverStats {
  const result = new DriverStats({ ...stats });
  for (const { key } of STATS) {
    if (deltas[key]) {
      result[key] = Math.min(STAT_LIMIT, Math.max(1, stats[key] + deltas[key]));
    }
  }
  return result;
}

/**
 * Is the part locked? Everything is free in the sandbox, the rest is won
 * in the challenges.
 */
export function isLocked(
  item: { unlock?: string },
  mode: GameMode,
  unlocked = false
): boolean {
  return !!item.unlock && mode !== GameMode.sandbox && !unlocked;
}

/** The cylinder class chosen last (the island's pause menu, the races' menus) */
export const DIFFICULTY_STORAGE_KEY = "retro-ng-kart.difficulty.v1";

/** The cylinder class kept in the browser (cc100 when none or unknown) */
function loadDifficultyId(): string {
  try {
    const saved = localStorage.getItem(DIFFICULTY_STORAGE_KEY);
    if (saved && DIFFICULTIES.some((info) => info.id === saved)) {
      return saved;
    }
  } catch {
    // (private browsing: the default)
  }
  return "cc100";
}

/** The player: the driver and the loadouts chosen, kept in the browser */
export const PLAYER_STORAGE_KEY = "retro-ng-kart.player.v1";

interface SavedPlayer {
  /** The driver's id */
  driver?: string;
  /** The garage passed once (the title screen then goes straight to the island) */
  known?: boolean;
  loadouts?: Partial<Record<GameMode, Loadout>>;
  /** The outfit each driver wears (driver's id → outfit's id; none: the original) */
  outfits?: Record<string, string>;
}

/** The player kept in the browser ({} when none or unreadable) */
function loadPlayer(): SavedPlayer {
  try {
    const saved = JSON.parse(
      localStorage.getItem(PLAYER_STORAGE_KEY) ?? "null"
    );
    return saved && typeof saved === "object" ? (saved as SavedPlayer) : {};
  } catch {
    return {};
  }
}

/** A saved loadout, its unknown parts replaced by the defaults */
function cleanLoadout(saved: unknown): Loadout | null {
  if (!saved || typeof saved !== "object") {
    return null;
  }
  const value = saved as Partial<Loadout>;
  const known = (list: GaragePart[], id: unknown, fallback: string) =>
    typeof id === "string" && list.some((part) => part.id === id)
      ? id
      : fallback;
  const effects = { ...DEFAULT_EFFECTS };
  for (const id of EFFECT_ORDER) {
    const effect = value.effects?.[id];
    if (
      effect &&
      typeof effect.on === "boolean" &&
      typeof effect.color === "string"
    ) {
      effects[id] = { on: effect.on, color: effect.color };
    }
  }
  return {
    vehicle: known(VEHICLES, value.vehicle, DEFAULT_LOADOUT.vehicle),
    gadget: known(
      [NO_PART, ...KART_GADGETS, ...COMBAT_GADGETS],
      value.gadget,
      DEFAULT_LOADOUT.gadget
    ),
    tyres: known(TYRES, value.tyres, DEFAULT_LOADOUT.tyres),
    effects,
    ...(isSticker(value.sticker) ? { sticker: value.sticker } : {}),
    ...(value.legend === true ? { legend: true } : {}),
    ...(value.runes === true ? { runes: true } : {}),
    ...(value.noLantern === true ? { noLantern: true } : {}),
    ...(paintById(value.paint) ? { paint: value.paint } : {}),
  };
}

/** The saved outfits, without those unknown or of another driver */
function cleanOutfits(saved: unknown): Record<string, string> {
  return saved && typeof saved === "object"
    ? Object.fromEntries(
        Object.entries(saved).filter(([driver, id]) => outfitOf(driver, id))
      )
    : {};
}

/**
 * Choices made in the menus, kept while the app runs; the cylinder class is also kept
 * in the browser (as the settings), for the island and the races started from it.
 */
@Injectable({ providedIn: "root" })
export class MenuStateService {
  private driverService = inject(DriverService);
  private progress = inject(ProgressService);
  private vehicles = inject(VehicleStoreService);
  private bought = inject(ShopStoreService);
  private rewards = inject(StyleRewardsService);

  private readonly saved = loadPlayer();
  readonly mode = signal<GameMode>(GameMode.race);
  readonly driver = signal<Driver>(
    this.findDriver(this.saved.driver ?? this.driverService.currentDriver?.id)
  );
  /** One loadout per mode */
  private readonly loadouts = signal<Partial<Record<GameMode, Loadout>>>(
    Object.fromEntries(
      Object.entries(this.saved.loadouts ?? {})
        .map(([mode, loadout]) => [mode, cleanLoadout(loadout)])
        .filter(([, loadout]) => loadout)
    )
  );
  /** The outfit each driver wears, whatever the mode (driver's id → outfit's id) */
  private readonly outfits = signal(cleanOutfits(this.saved.outfits));
  /** The player passed the garage once: the title screen goes to the island */
  readonly known = signal(
    !!this.saved.known &&
      this.driverService.drivers().some((d) => d.id === this.saved.driver)
  );
  readonly circuitId = signal(CIRCUITS[0].id);
  readonly arenaId = signal(ARENAS[0].id);
  readonly arenaGame = signal<ArenaGame>("battle");
  readonly arenaGameInfo = computed(
    () =>
      ARENA_GAMES.find((info) => info.id === this.arenaGame()) ?? ARENA_GAMES[0]
  );
  /** The steps done before the driver's (the arena: its game) */
  readonly doneBefore = computed(() =>
    this.mode() === GameMode.arena ? [this.arenaGameInfo().name] : []
  );
  readonly difficultyId = signal(loadDifficultyId());
  readonly worldId = signal(WORLDS[0].id);
  readonly challengeIndex = signal(0);
  readonly cupId = signal(CUPS[0].id);
  readonly sandboxSettings = signal(defaults(SANDBOX_SETTINGS, [1, 1, 0, 1]));
  readonly arenaSettings = signal(defaults(ARENA_SETTINGS, [0, 1, 2, 0, 1]));

  readonly loadout = computed(
    () => this.loadouts()[this.mode()] ?? DEFAULT_LOADOUT
  );
  readonly gadgets = computed(() =>
    this.mode() === GameMode.arena ? COMBAT_GADGETS : KART_GADGETS
  );
  readonly gadget = computed(
    () =>
      this.gadgets().find(
        (part) => part.id === this.loadout().gadget && this.isHeld(part)
      ) ?? NO_PART
  );
  readonly tyres = computed(
    () =>
      TYRES.find(
        (part) => part.id === this.loadout().tyres && this.isHeld(part)
      ) ?? TYRES[0]
  );
  /** (a locked one, its save erased meanwhile: the kart) */
  readonly vehicle = computed(
    () =>
      VEHICLES.find(
        (part) => part.id === this.loadout().vehicle && !this.isLocked(part)
      ) ?? VEHICLES[0]
  );
  readonly effects = computed(() => this.loadout().effects);
  /**
   * The paint on the kart (null: the driver's colours): one no longer the player's, not
   * shown until it is again; the legendary livery goes over it
   */
  readonly paint = computed(() => {
    const { paint, legend } = this.loadout();
    const worn = legend ? undefined : paintById(paint);
    return worn && this.ownsPaint(worn) ? worn : null;
  });
  /** The outfit the chosen driver wears (null: the original) */
  readonly outfit = computed(() => this.outfitWorn(this.driver()?.id));
  readonly deltas = computed(() =>
    sumDeltas([this.gadget(), this.tyres(), this.vehicle()])
  );
  /** The chosen driver in its vehicle, as the 3D garage shows it */
  readonly kartLook = computed(() => this.lookWith({}));
  /** The chosen driver with the garage's parts */
  readonly preparedDriver = computed(() => {
    const driver = this.driver();
    return new Driver({
      ...driver,
      stats: applyDeltas(driver.stats, this.deltas()),
    });
  });
  readonly difficulty = computed(
    () =>
      DIFFICULTIES.find((info) => info.id === this.difficultyId()) ??
      DIFFICULTIES[1]
  );
  readonly raceRules = computed<Rules>(() => ({
    ...RACE_RULES,
    difficulty: this.difficulty().value,
    // (the circuit's own number of laps: fewer on the long ones)
    laps:
      CIRCUITS.find((c) => c.id === this.circuitId())?.laps ?? RACE_RULES.laps,
  }));
  /** A battle in the arena, with its settings */
  readonly arenaRules = computed<Rules>(() => {
    const settings = this.arenaSettings();
    const game = this.arenaGameInfo();
    return {
      mode: GameMode.arena,
      laps: null,
      items: game.items,
      difficulty: game.difficulty ?? Difficulty.cc100,
      opponents: ARENA_RIVALS[settings["rivals"]] ?? 7,
      countdown: true,
      aiSkill: 0.92,
      battle: {
        game: game.id,
        hearts: ARENA_HEARTS[settings["hearts"]] ?? 3,
        // (the bomb: no time limit, it ends when it goes off; the Peinture: its own,
        // 2 min by default)
        duration: game.settings.includes("paintDuration")
          ? (PAINT_DURATIONS[settings["paintDuration"]] ?? 120_000)
          : game.settings.includes("duration")
            ? (ARENA_DURATIONS[settings["duration"]] ?? 180_000)
            : 0,
        crazy: game.items && settings["items"] === 1,
      },
    };
  });

  constructor() {
    effect(() => {
      const id = this.difficultyId();
      try {
        localStorage.setItem(DIFFICULTY_STORAGE_KEY, id);
      } catch {
        // (private browsing: kept for the session)
      }
    });
    effect(() => {
      const player: SavedPlayer = {
        driver: this.driver()?.id,
        known: this.known(),
        loadouts: this.loadouts(),
        outfits: this.outfits(),
      };
      try {
        localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(player));
      } catch {
        // (private browsing: kept for the session)
      }
    });
  }

  /** Locked for the current mode (see isLocked) */
  isLocked(item: {
    id?: string;
    unlock?: string;
    unlockKey?: string;
  }): boolean {
    return isLocked(
      item,
      this.mode(),
      (!!item.id && (this.vehicles.has(item.id) || this.bought.has(item.id))) ||
        (!!item.unlockKey && this.progress.isUnlocked(item.unlockKey))
    );
  }

  /** A part of the shop's: bought, still the player's (the others: as they were chosen) */
  private isHeld(part: GaragePart): boolean {
    return !part.price || !this.isLocked(part);
  }

  /**
   * The 3D look of the chosen driver with the loadout, changed by `change` (a locked
   * vehicle too: the garage shows it before it is won; an outfit or a paint not bought
   * yet, on any driver)
   */
  lookWith(change: LookChange): Kart3dLook {
    const loadout = {
      ...this.loadout(),
      vehicle: this.vehicle().id,
      tyres: this.tyres().id,
      gadget: this.gadget().id,
      ...change,
    };
    const part = (parts: GaragePart[], id: string) =>
      parts.find((p) => p.id === id);
    const driver = change.driver ?? this.driver().id;
    const outfit =
      change.outfit === undefined
        ? this.outfitWorn(driver)
        : outfitOf(driver, change.outfit);
    const paint = "paint" in change ? paintById(change.paint) : this.paint();
    return {
      driver,
      vehicle: part(VEHICLES, loadout.vehicle)?.model ?? VEHICLES[0].model,
      wheel: part(TYRES, loadout.tyres)?.model ?? "classique",
      ...accessoryOf(this.gadgets(), loadout.gadget),
      effects: loadout.effects,
      ...(loadout.sticker ? { sticker: loadout.sticker } : {}),
      // (a paint tried on: over the legendary livery too)
      ...(loadout.legend && !("paint" in change) ? { legend: true } : {}),
      ...(loadout.runes ? { runes: true } : {}),
      ...(loadout.noLantern ? { noLantern: true } : {}),
      ...(outfit ? { outfit: outfit.model } : {}),
      ...(paint ? { paint: paint.id } : {}),
    };
  }

  /** One effect switched on or off, or recoloured */
  setEffect(id: EffectId, change: Partial<EffectChoice>) {
    const effects = this.effects();
    this.setLoadout({
      effects: { ...effects, [id]: { ...effects[id], ...change } },
    });
  }

  setLoadout(change: Partial<Loadout>) {
    const mode = this.mode();
    this.loadouts.update((loadouts) => ({
      ...loadouts,
      [mode]: { ...this.loadout(), ...change },
    }));
  }

  /**
   * The outfit this driver wears (null: the original); one no longer the player's (the
   * game started again, another save loaded): the original, until it is bought again
   */
  outfitWorn(driverId: string): Outfit | null {
    const outfit = outfitOf(driverId, this.outfits()[driverId]);
    return outfit && this.bought.has(outfit.id) ? outfit : null;
  }

  /**
   * This driver puts on this outfit (its id; null: the original again), kept in the
   * browser. An unknown outfit, or another driver's: nothing changes; one not bought is
   * kept but not worn (outfitWorn)
   */
  wearOutfit(driverId: string, id: string | null) {
    if (id !== null && !outfitOf(driverId, id)) {
      return;
    }
    this.outfits.update((worn) => {
      const next = { ...worn };
      delete next[driverId];
      return id === null ? next : { ...next, [driverId]: id };
    });
  }

  /** Bought, or won (a champion's, the quests') */
  ownsPaint(paint: Paint): boolean {
    return isPrize(paint)
      ? this.rewards.has(paint.id)
      : this.bought.has(paint.id);
  }

  /** The kart in this paint (null: the driver's colours again), the legendary livery off */
  wearPaint(id: string | null) {
    this.setLoadout({
      paint: paintById(id)?.id,
      legend: undefined,
    });
  }

  selectDriver(driver: Driver) {
    this.driver.set(this.findDriver(driver.id));
  }

  /** The driver (with its parts) used by the next race */
  commitDriver() {
    this.driverService.selectDriver(this.preparedDriver());
  }

  /** The garage passed: the next launches go straight to the island */
  rememberPlayer() {
    this.known.set(true);
  }

  /** The original driver (without the parts) from its id */
  private findDriver(id: string | undefined): Driver {
    const drivers = this.driverService.drivers();
    // (un pilote à gagner, la progression remise à zéro : le premier)
    return (
      drivers.find((driver) => driver.id === id && pilotOpen(id)) ?? drivers[0]
    );
  }
}

function defaults(settings: Setting[], choices: number[]) {
  return Object.fromEntries(settings.map((s, i) => [s.id, choices[i] ?? 0]));
}
