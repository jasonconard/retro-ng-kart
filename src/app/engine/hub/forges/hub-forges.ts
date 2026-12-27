import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import { heardAt } from "../animal-sounds";
import { addLampRoom, removeLampRoom } from "../hub-kart3d";
import type { WildSpot } from "../oldtree/wild-places";
import type { GameSoundId } from "../sounds/game-sounds";
import {
  foundryBlocks,
  foundryLight,
  inFoundry,
  SITE,
  toMap,
} from "./foundry-layout";
import { FoundryView } from "./foundry-view";
import { SHOPS } from "./city.data";
import {
  cityBlocks,
  cityPlace,
  SHOP_IDS,
  type ShopId,
  shopLight,
  shopToMap,
} from "./city-layout";
import { CityView } from "./city-view";
import { forgeWarmth } from "./forge-sky";
import { LavaView } from "./lava-view";
import { kick, struck } from "./machines";
import { type Ride, Train, type TrainNews } from "./train";
import {
  inStation,
  railBlocks,
  STATION,
  STATION_BELL,
  stationToMap,
} from "./train-layout";
import { TrainView } from "./train-view";
import { SITES } from "./train.data";

/** Un pas de jeu (s) */
const STEP = 1 / 60;
/** D'où l'on entend le train, le marteau-pilon (px) */
const TRAIN_HEARD = 520;
const HAMMER_HEARD = 420;
/** La cloche du quai : le choc la fait sonner, pas plus d'une fois toutes les tant (s) */
const RING_AGAIN = 1.4;
/** Le même mot ne revient pas avant (s) */
const TOLD_AGAIN = 40;

export interface ForgeHost {
  play: (id: GameSoundId, volume: number, rate: number, delay?: number) => void;
  tell: (what: "aboard" | "brake") => void;
}

const BELL = stationToMap(STATION_BELL.u, STATION_BELL.v);
const STATION_TURN = (STATION.way * 180) / Math.PI;
const on = (u: number, v: number) => {
  const [x, y] = stationToMap(u, v);
  return { x, y };
};

/** La Vallée des forges tenue pour HubService : sa fonderie, sa cité, sa lave, son train */
export class HubForges {
  private view: FoundryView | null = null;
  private city: CityView | null = null;
  private lava: LavaView | null = null;
  private rails: TrainView | null = null;
  private train = new Train();
  /** Le temps des machines (s), et depuis quand il n'a pas avancé */
  private clock = 0;
  private idle = 0;
  private rung = -Infinity;
  private readonly told = { aboard: -Infinity, brake: -Infinity };

  constructor(private readonly host: ForgeHost | null = null) {}

  show(scene: Scene, farScene: Scene, reach: number, here: boolean) {
    if (here) {
      this.view = new FoundryView(scene, farScene, reach);
      this.city = new CityView(scene, farScene, reach);
      this.lava = new LavaView(scene, reach);
      this.rails = new TrainView(scene, farScene, reach);
      this.train = new Train();
      addLampRoom(foundryLight);
      addLampRoom(shopLight);
    }
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.city?.dispose();
    this.city = null;
    this.lava?.dispose();
    this.lava = null;
    this.rails?.dispose();
    this.rails = null;
    removeLampRoom(foundryLight);
    removeLampRoom(shopLight);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return (
      this.view !== null &&
      (foundryBlocks(racer, x, y) ||
        cityBlocks(racer, x, y) ||
        railBlocks(racer, x, y) ||
        this.train.blocks(racer, x, y))
    );
  }

  /** Où l'on est dans la vallée (le nom du lieu à l'écran) */
  place(
    x: number,
    y: number,
    h: number
  ): "foundry" | ShopId | "square" | "station" | null {
    if (!this.view) {
      return null;
    }
    if (inStation(x, y, h)) {
      return "station";
    }
    return inFoundry(x, y, h) ? "foundry" : cityPlace(x, y, h);
  }

  /** Le plancher d'un wagon plat sous un kart à cette hauteur, NaN : aucun */
  at(x: number, y: number, level: number): number {
    return this.view ? this.train.at(x, y, level) : Number.NaN;
  }

  /** Un pas de jeu : le train avance, le marteau frappe ; où le kart est emmené */
  tick(kart: Racer): Readonly<Ride> | null {
    if (!this.view) {
      return null;
    }
    const before = this.clock;
    this.clock += STEP;
    this.idle = 0;
    const { news, ride } = this.train.tick(kart);
    for (const one of news) {
      this.announce(one, kart);
    }
    if (struck(before, this.clock)) {
      this.strike(kart, ride?.aboard ?? false);
    }
    this.bump(kart);
    return ride;
  }

  private announce(news: TrainNews, kart: Racer) {
    const { x, y } = this.train.car(0);
    const near = heardAt(Math.hypot(kart.x - x, kart.y - y), TRAIN_HEARD);
    if (news === "call") {
      this.toll(kart);
    } else if (near > 0.02) {
      if (news === "leave" || news === "arrive") {
        this.host?.play("lieu-vapeur", near, news === "leave" ? 1.15 : 0.9);
      } else if (news === "brake") {
        this.host?.play("lieu-klaxon", near * 0.8, 1.35);
      }
    }
    if (
      (news === "aboard" || news === "brake") &&
      this.clock - this.told[news] > TOLD_AGAIN
    ) {
      this.told[news] = this.clock;
      this.host?.tell(news);
    }
  }

  /** Trois coups de cloche : le train va partir */
  private toll(kart: Racer) {
    this.rails?.ring();
    const [x, y] = BELL;
    const near = heardAt(Math.hypot(kart.x - x, kart.y - y), TRAIN_HEARD);
    if (near > 0.02) {
      for (const k of [0, 1, 2]) {
        this.host?.play("dragon-gong", near * 0.5, 1.7, k * 0.45);
      }
    }
  }

  /** Le marteau-pilon frappe : le kart posé tout près décolle */
  private strike(kart: Racer, aboard: boolean) {
    const [x, y, z] = SITES.hammer;
    const off = Math.hypot(kart.x - x, kart.y - y);
    const near = heardAt(off, HAMMER_HEARD);
    if (near > 0.02) {
      this.host?.play("lieu-forge", near, 0.62);
    }
    const lift = kick(off);
    if (lift > 0 && !kart.airborne && !aboard && Math.abs(kart.h - z) < 20) {
      kart.airborne = true;
      kart.airTicks = 0;
      kart.vz = lift;
    }
  }

  /** On cogne la cloche du quai : elle sonne */
  private bump(kart: Racer) {
    const [x, y] = BELL;
    if (
      Math.hypot(kart.x - x, kart.y - y) < STATION_BELL.r + 5 &&
      Math.abs(kart.h - STATION.top) < 12 &&
      this.clock - this.rung > RING_AGAIN
    ) {
      this.rung = this.clock;
      this.rails?.ring();
      this.host?.play("dragon-gong", 0.6, 1.7);
    }
  }

  /** Du kart au train quand il roule (px), null : on ne l'entend pas */
  rolling(x: number, y: number): number | null {
    if (!this.view || this.train.speed < 0.2) {
      return null;
    }
    const car = this.train.car(2);
    return Math.hypot(car.x - x, car.y - y);
  }

  render(
    dt: number,
    /** Où en est l'image entre le pas d'avant et celui-ci */
    alpha: number,
    cameraX: number,
    cameraY: number,
    kart: Pick<Racer, "x" | "y"> | null
  ) {
    const [x, y] = [kart?.x ?? 1e6, kart?.y ?? 1e6];
    this.view?.render(dt, cameraX, cameraY, x, y);
    this.city?.render(dt, cameraX, cameraY, x, y);
    this.lava?.render(dt, cameraX, cameraY);
    // (le jeu ne fait plus de pas, le kart repêché : le train attend sans trembler)
    this.idle += dt;
    const part = this.idle > 0.06 ? 1 : alpha;
    this.rails?.render(
      dt,
      part,
      this.train,
      this.clock + (part - 1) * STEP,
      cameraX,
      cameraY,
      kart
    );
  }

  /** 0 … 1 : la chaleur de la vallée où est la caméra (forge-sky.ts) */
  warmth(cameraX: number, cameraY: number): number {
    return this.view ? forgeWarmth(cameraX, cameraY) : 0;
  }

  /** Où poser le kart d'essai (hubDebug.lieu("forges", …)) ; `way` : degrés, 0 au sud */
  static spots(): Record<string, WildSpot> {
    const at = (u: number, v: number, turn = 0): WildSpot => {
      const [x, y] = toMap(u, v);
      const way = 90 - (SITE.way * 180) / Math.PI - turn;
      return { x, y, h: SITE.floor, way };
    };
    const shops = SHOP_IDS.map((id): [string, WildSpot] => {
      const { z, way } = SHOPS[id];
      const [x, y] = shopToMap(id, -44, 0);
      return [id, { x, y, h: z, way: 90 - (way * 180) / Math.PI }];
    });
    return {
      ...Object.fromEntries(shops),
      place: { x: 25_190, y: 7336, h: 70, way: 90 },
      quai: { x: 25_640, y: 6668, h: 54, way: 270 },
      pont2: { x: 25_440, y: 6950, h: 59, way: 215 },
      fonderie: at(-100, 0),
      nef: at(20, 0),
      passerelle: at(16, -86),
      fourneau: at(206, -36),
      sortie: at(262, 60),
      derriere: at(320, 60, 180),
      gare: { ...on(-96, 27), h: STATION.ground, way: 90 - STATION_TURN },
      depart: { ...on(-10, 27), h: STATION.top, way: 180 - STATION_TURN },
      pilon: { x: 25_345, y: 7480, h: 70, way: 85 },
      grue: { x: 25_410, y: 7050, h: 70, way: 290 },
      godets: { x: 25_075, y: 7215, h: 70, way: 225 },
      viaduc: { x: 24_900, y: 7260, h: 70, way: 150 },
      pont: { x: 25_455, y: 7370, h: 70, way: 158 },
    };
  }
}
