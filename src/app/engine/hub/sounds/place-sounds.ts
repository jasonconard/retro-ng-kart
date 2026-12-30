import { heardAt, propsAround } from "../animal-sounds";
import { SHOPS } from "../forges/city.data";
import { HALL, toMap } from "../forges/foundry-layout";
import { GORGE_STEAM, LAVA_WORKS, USINE } from "../hub-props";
import type { Island } from "../island";
import { GameShot, GameSoundId, gameSound } from "./game-sounds";
import { RideNoises, rideLoops } from "./ride-sounds";
import { SITE_CALLS, siteAhead, siteAway } from "./site-sounds";

/** Un décor qui s'entend : son type, ses variantes (bits de sa teinte), sa portée (px) */
interface PlaceProp {
  id: GameSoundId;
  type: string;
  bits?: number;
  reach: number;
  /** Un coup de temps en temps (s, au moins et au plus) ; absent : une boucle */
  every?: [number, number];
}

const STEAM = GORGE_STEAM.bits;

export const PLACE_PROPS: readonly PlaceProp[] = [
  { id: "lieu-moulin-eau", type: "watermill", reach: 380 },
  { id: "lieu-moulin-vent", type: "windmill", reach: 260 },
  { id: "lieu-feu", type: "torch", reach: 90 },
  { id: "lava-fonte", type: "lavafall", reach: 300 },
  {
    id: "lava-fonte",
    type: "lavaworks",
    bits: LAVA_WORKS.bits.ladle | LAVA_WORKS.bits.furnace,
    reach: 260,
  },
  { id: "lieu-forge", type: "forge", reach: 420, every: [7, 13] },
  {
    id: "lieu-vapeur",
    type: "gorgesteam",
    // (les jets et les fuites ; pas les fumées ni les sources chaudes)
    bits:
      STEAM.block |
      STEAM.gauge |
      STEAM.vent |
      STEAM.boiler |
      STEAM.engine |
      STEAM.gantry |
      STEAM.drop,
    reach: 240,
    every: [5, 11],
  },
  {
    id: "lieu-robot",
    type: "usineprop",
    bits: USINE.bits.line,
    reach: 200,
    every: [5, 10],
  },
  {
    id: "lieu-bateau",
    type: "harbourship",
    reach: 1900,
    every: [70, 150],
  },
];

/** Ce qui s'entend de temps en temps : des décors, la signature des lieux (site-sounds.ts) */
const CALLS: readonly { id: GameSoundId; every?: [number, number] }[] = [
  ...PLACE_PROPS,
  ...SITE_CALLS,
];
const TYPES = [...new Set(PLACE_PROPS.map((one) => one.type))];

/** Les ateliers de la Vallée des forges, dessinés par le jeu (forges/) : on y frappe aussi */
const FORGE_SPOTS = [
  toMap(HALL.long / 2, 0),
  ...Object.values(SHOPS).map(({ x, y }) => [x, y] as const),
];
/** La portée d'un décor proche : au-delà, seulement le bateau (sa seule prise au port) */
const NEAR = 420;

/** Un lieu entier : son rectangle, entendu un peu au-delà (px) */
interface PlaceBox {
  id: GameSoundId;
  box: [number, number, number, number];
  fade: number;
  level: number;
}

export const PLACE_BOXES: readonly PlaceBox[] = [
  // (l'usine de robots)
  { id: "lieu-usine", box: [6160, 15_020, 7720, 15_920], fade: 260, level: 1 },
  // (la mine de cristaux, la vieille mine de Gorge rouage)
  {
    id: "lieu-wagonnet",
    box: [25_948, 13_738, 27_260, 15_050],
    fade: 60,
    level: 0.6,
  },
  {
    id: "lieu-wagonnet",
    box: [19_680, 17_130, 20_090, 17_400],
    fade: 60,
    level: 1,
  },
  // (le village du hub, le labo toxique)
  {
    id: "amb-village",
    box: [10_595, 11_169, 11_195, 11_769],
    fade: 350,
    level: 1,
  },
  {
    id: "amb-labo",
    box: [9990, 17_750, 11_514, 18_506],
    fade: 200,
    level: 1,
  },
  // (les deux salles du gala, le restaurant de Visite Urbaine)
  { id: "amb-gala", box: [8900, 14_860, 9380, 15_280], fade: 220, level: 1 },
  { id: "amb-gala", box: [9620, 14_860, 10_100, 15_280], fade: 220, level: 1 },
  {
    id: "amb-restaurant",
    box: [4190, 14_314, 4440, 14_466],
    fade: 70,
    level: 1,
  },
];

/** La part d'un lieu entendue en (x, y) */
export function boxShare(place: PlaceBox, x: number, y: number): number {
  const [x0, y0, x1, y1] = place.box;
  const out = Math.hypot(
    Math.max(x0 - x, 0, x - x1),
    Math.max(y0 - y, 0, y - y1)
  );
  return Math.max(0, 1 - out / place.fade) * place.level;
}

const INDOORS: ReadonlySet<GameSoundId> = new Set([
  "lieu-usine",
  "amb-labo",
  "amb-gala",
  "amb-restaurant",
]);

/** À quel point (x, y) est dans un bâtiment (l'usine, le labo, le gala, le restaurant) : la rue s'y tait */
export function indoors(x: number, y: number): number {
  return Math.max(
    ...PLACE_BOXES.filter(({ id }) => INDOORS.has(id)).map((place) =>
      boxShare(place, x, y)
    )
  );
}

/** Le dirigeable s'entend d'aussi loin (px, en l'air compris) */
const AIRSHIP_REACH = 900;
/** Le petit train des forges : sa portée, sa part de volume */
const TRAIN_REACH = 380;
const TRAIN_LEVEL = 0.8;
/** Une voiture qui passe : aussi près (px), aussi vite (px/s) ; l'écart entre deux (s) */
const CAR_REACH = 75;
const CAR_SPEED = 35;
const CAR_GAP = 3.5;
/** La même voiture ne repasse pas avant (s) */
const CAR_AGAIN = 12;
/** On refait le tour des décors tous les tant (s) */
const LOOK_EVERY = 0.25;
/** Une boucle entre ou s'en va en tant de temps (s) */
const FADE = 0.6;

export interface PlaceCar {
  id: number;
  x: number;
  y: number;
  speed: number;
}

export interface PlaceView {
  x: number;
  y: number;
  /** Le kart est loin au-dessus de l'île (le vaisseau, la station) */
  apart: boolean;
  /** Du kart au dirigeable (px), null : aucun */
  airship: number | null;
  /** Du kart au petit train des forges qui roule (px), null : on ne l'entend pas */
  train?: number | null;
  cars: readonly PlaceCar[];
  /** Le kart est sur un tapis roulant */
  belt?: boolean;
  /** La lave de Lava Works monte bientôt (l'alarme, une fois) */
  lavaWarn?: boolean;
  /** L'avion, le bateau, la valise (ride-sounds.ts) */
  rides?: RideNoises;
}

/** Le cratère de Lava Works : son alarme s'entend dedans */
export const LAVA_BOWL = [22_147, 4265, 24_811, 6665] as const;

/**
 * Les lieux de l'île : les moulins, les feux, l'usine en boucle, la forge, la vapeur et la
 * corne du bateau de temps en temps, une voiture qui passe
 */
export class PlaceSounds {
  private clock = 0;
  private lookAt = -Infinity;
  private targets = new Map<GameSoundId, number>();
  private near = new Map<GameSoundId, number>();
  private readonly volumes = new Map<GameSoundId, number>();
  private readonly next = new Map<GameSoundId, number>();
  private readonly cars = new Map<number, number>();
  private carAt = -Infinity;
  private warned = false;
  private readonly held = new Map<string, { url: string; volume: number }>();
  private readonly known = new Set<string>();

  /** Les lieux dont le kart vient d'approcher : leurs sons à charger, une fois chacun */
  readonly arriving: string[] = [];

  constructor(private readonly random: () => number = Math.random) {}

  /** Une image : les coups à jouer (leur part de volume) */
  update(island: Island, view: PlaceView, dt: number): GameShot[] {
    this.clock += dt;
    if (this.clock - this.lookAt >= LOOK_EVERY) {
      this.lookAt = this.clock;
      this.look(island, view);
    }
    this.fade(dt);
    return [...this.calls(), ...this.passing(view), ...this.alarm(view)];
  }

  loops(): ReadonlyMap<string, { url: string; volume: number }> {
    return this.held;
  }

  private look(island: Island, view: PlaceView) {
    const { x, y } = view;
    this.targets = new Map();
    this.near = new Map();
    if (view.apart) {
      return;
    }
    const loud = (
      map: Map<GameSoundId, number>,
      id: GameSoundId,
      share: number
    ) => {
      if (share > (map.get(id) ?? 0.01)) {
        map.set(id, share);
      }
    };
    const names = island.info.propTypes;
    const ship = propsAround(island, ["harbourship"], x, y, 1900);
    const props = propsAround(island, TYPES, x, y, NEAR);
    for (const prop of [...props, ...ship]) {
      for (const one of PLACE_PROPS) {
        if (
          one.type !== names[prop.type] ||
          (one.bits && !((prop.hue ?? 0) & one.bits))
        ) {
          continue;
        }
        const share = heardAt(Math.hypot(prop.x - x, prop.y - y), one.reach);
        loud(one.every ? this.near : this.targets, one.id, share);
      }
    }
    for (const [fx, fy] of FORGE_SPOTS) {
      loud(this.near, "lieu-forge", heardAt(Math.hypot(fx - x, fy - y), NEAR));
    }
    for (const call of SITE_CALLS) {
      loud(this.near, call.id, heardAt(siteAway(call, x, y), call.reach));
      const family = siteAhead(call, x, y);
      if (family && !this.known.has(family)) {
        this.known.add(family);
        this.arriving.push(family);
      }
    }
    for (const place of PLACE_BOXES) {
      loud(this.targets, place.id, boxShare(place, x, y));
    }
    if (view.rides) {
      rideLoops(view.rides, x, y, (id, share) => loud(this.targets, id, share));
    }
    if (view.belt) {
      loud(this.targets, "lava-tapis", 1);
    }
    if (view.train !== undefined && view.train !== null) {
      loud(
        this.targets,
        "lieu-wagonnet",
        heardAt(view.train, TRAIN_REACH) * TRAIN_LEVEL
      );
    }
    if (view.airship !== null) {
      loud(
        this.targets,
        "lieu-dirigeable",
        heardAt(view.airship, AIRSHIP_REACH)
      );
    }
  }

  private fade(dt: number) {
    const k = Math.min(1, dt / FADE);
    this.held.clear();
    for (const id of new Set([
      ...this.volumes.keys(),
      ...this.targets.keys(),
    ])) {
      const from = this.volumes.get(id) ?? 0;
      const to = this.targets.get(id) ?? 0;
      const volume = from + (to - from) * k;
      const sound = gameSound(id);
      if (!sound || (to === 0 && volume < 0.01)) {
        this.volumes.delete(id);
        continue;
      }
      this.volumes.set(id, volume);
      this.held.set(id, { url: sound.url, volume: volume * sound.volume });
    }
  }

  /** Les coups des décors proches, chacun à son heure */
  private calls(): GameShot[] {
    const shots: GameShot[] = [];
    for (const { id, every } of CALLS) {
      const share = every ? this.near.get(id) : undefined;
      if (!every || share === undefined) {
        continue;
      }
      const wait = every[0] + (every[1] - every[0]) * this.random();
      const at = this.next.get(id);
      if (at === undefined) {
        // (en arrivant : bientôt, pas tout de suite)
        this.next.set(id, this.clock + wait * 0.3);
      } else if (this.clock >= at) {
        this.next.set(id, this.clock + wait);
        shots.push({ id, volume: share, rate: 0.95 + this.random() * 0.1 });
      }
    }
    return shots;
  }

  /** L'alarme de la lave : à chaque annonce, dans le cratère seulement */
  private alarm(view: PlaceView): GameShot[] {
    const before = this.warned;
    this.warned = !!view.lavaWarn;
    const [x0, y0, x1, y1] = LAVA_BOWL;
    const inside =
      !view.apart && view.x > x0 && view.x < x1 && view.y > y0 && view.y < y1;
    return this.warned && !before && inside ? [{ id: "lava-alarme" }] : [];
  }

  private passing(view: PlaceView): GameShot[] {
    if (view.apart || this.clock - this.carAt < CAR_GAP) {
      return [];
    }
    for (const car of view.cars) {
      const d = Math.hypot(car.x - view.x, car.y - view.y);
      if (
        d < CAR_REACH &&
        car.speed > CAR_SPEED &&
        this.clock - (this.cars.get(car.id) ?? -Infinity) > CAR_AGAIN
      ) {
        this.carAt = this.clock;
        this.cars.set(car.id, this.clock);
        return [{ id: "lieu-voiture", rate: 0.92 + this.random() * 0.16 }];
      }
    }
    return [];
  }
}
