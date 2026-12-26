import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import { Solids } from "../eastcoast/solids";
import type { IslandNpc } from "../island";
import {
  MUSEUM,
  inMuseum,
  keepMuseumCamera,
  museumBlocks,
  onMuseum,
  plinthNear,
} from "../museum/museum-layout";
import { MuseumView } from "../museum/museum-view";
import {
  WING,
  inWing,
  keepWingCamera,
  onWing,
  wingBlocks,
  wingStand,
} from "../museum/cup-wing";
import type { CupWingService } from "../museum/cup-wing.service";
import { CupWingView } from "../museum/cup-wing-view";
import type { WildSpot } from "../oldtree/wild-places";
import { type HuntEvent, TreasureHunt, clueNear } from "./treasure-hunt";
import type { TreasureService } from "./treasure.service";
import {
  COLLECTION,
  COLLECTION_COINS,
  TREASURES,
  type Treasure,
  treasureOf,
} from "./treasures";
import { TreasuresView } from "./treasures-view";

/**
 * Les trésors légendaires et leur musée, tenus pour HubService, qui n'a ici que des appels
 * courts : la chasse (treasure-hunt.ts), la carte d'indice, les socles, les deux vues.
 */

export interface TreasuresHost {
  save: TreasureService;
  /** L'aile des coupes, contre le musée */
  wing: Pick<CupWingService, "card" | "place">;
  /** La lanterne spectrale brûle */
  lit(): boolean;
  /** Ce que la chasse raconte ; `last` : c'était le dernier */
  tell(event: HuntEvent, last: boolean): void;
  /** Entré au musée avec les treize : la fête, une seule fois */
  collected(coins: number): void;
}

/** Un indice et son support arrêtent le kart */
const PROP_R = 4.5;

export class HubTreasures {
  readonly hunt: TreasureHunt;
  private view: TreasuresView | null = null;
  private museum: MuseumView | null = null;
  private wing: CupWingView | null = null;
  private readonly solids = new Solids(
    [],
    TREASURES.map(({ clue }) => ({
      x: clue.x,
      y: clue.y,
      r: PROP_R,
      over: clue.z + 16,
    }))
  );
  private x = 0;
  private y = 0;
  private h = 0;

  readonly save: TreasureService;

  constructor(private readonly host: TreasuresHost) {
    this.save = host.save;
    this.hunt = new TreasureHunt((id) => host.save.has(id));
  }

  show(scene: Scene, farScene: Scene, reach: number) {
    const { save } = this.host;
    const has = (id: string) => save.has(id);
    this.view = new TreasuresView(scene, farScene, reach, this.hunt);
    this.museum = new MuseumView(scene, farScene, reach, has, () => save.all());
    this.wing = new CupWingView(scene, farScene, reach, (cup) =>
      this.host.wing.place(cup)
    );
  }

  hide() {
    this.view?.dispose();
    this.museum?.dispose();
    this.wing?.dispose();
    this.view = this.museum = this.wing = null;
    this.leave();
  }

  /** Emmené ailleurs (une course, le grand fond) : la carte se ferme, l'épreuve s'oublie */
  leave() {
    this.hunt.reset();
    this.card(null, false);
    this.host.wing.card.set(null);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return (
      this.view !== null &&
      (museumBlocks(racer, x, y) ||
        wingBlocks(racer, x, y) ||
        this.solids.blocks(racer, x, y))
    );
  }

  /** Le kart est dans la salle (le nom du lieu à l'écran) */
  get inside(): boolean {
    return this.view !== null && inMuseum(this.x, this.y, this.h);
  }

  /** Le kart est dans l'aile des coupes */
  get inCupWing(): boolean {
    return this.view !== null && inWing(this.x, this.y, this.h);
  }

  /** Un pas ; `free` : ni course ni défi */
  tick(kart: Racer, free: boolean) {
    this.x = kart.x;
    this.y = kart.y;
    this.h = kart.h;
    if (!this.view) {
      return;
    }
    if (!free) {
      this.leave();
      return;
    }
    const { host } = this;
    const event = this.hunt.tick(kart, host.lit());
    if (event) {
      const first =
        event.kind !== "found" || host.save.claim(event.treasure.id);
      if (first) {
        host.tell(event, event.kind === "found" && host.save.all());
      }
    }
    host.wing.card.set(this.inCupWing ? wingStand(kart.x, kart.y) : null);
    if (this.inside) {
      const k = plinthNear(kart.x, kart.y);
      this.card(k < 0 ? null : TREASURES[k], true);
      if (host.save.all() && host.save.claim(COLLECTION)) {
        host.collected(COLLECTION_COINS);
      }
      return;
    }
    const open = host.save.card();
    this.card(
      clueNear(kart, open && !open.museum ? open.treasure : null),
      false
    );
  }

  private card(one: Treasure | null, museum: boolean) {
    const { card } = this.host.save;
    const now = card();
    if (
      ((now?.treasure ?? null) !== (one?.id ?? null) ||
        now?.museum !== museum) &&
      (one || now)
    ) {
      card.set(one && { treasure: one.id, museum });
    }
  }

  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    if (this.view) {
      keepMuseumCamera(kart, eye);
      keepWingCamera(kart, eye);
    }
  }

  render(dt: number, cameraX: number, cameraY: number, facing: Quaternion) {
    this.view?.render(dt, cameraX, cameraY, facing, this.host.lit());
    this.museum?.render(dt, cameraX, cameraY, facing);
    this.wing?.render(dt, cameraX, cameraY, facing);
  }

  /** Où poser le kart d'essai (hubDebug.lieu("musee", …)) */
  static spots(): Record<string, WildSpot> {
    const at = (u: number, v: number, way: number): WildSpot => ({
      ...onMuseum(u, v),
      h: MUSEUM.floor,
      way,
    });
    return {
      entree: at(-215, 0, 90),
      salle: at(-58, 0, 90),
      sortie: at(290, 0, 270),
      coupes: { ...onWing(-46, 0), h: WING.floor, way: 90 },
    };
  }
}

/** Ceux qui donnent un indice, avec les autres personnages de l'île */
export const treasureNpcs = (): IslandNpc[] =>
  TREASURES.filter(({ clue }) => clue.kind === "habitant").map(
    ({ id, clue, clueText, clueTextEn }) => {
      const a = (clue.way * Math.PI) / 180;
      return {
        id: `tresor-${id}`,
        name: clue.from,
        nameEn: clue.fromEn,
        x: clue.x,
        y: clue.y,
        head: 8,
        view: [
          Math.round(clue.x + Math.sin(a) * 30),
          Math.round(clue.y + Math.cos(a) * 30),
        ],
        lines: [clueText],
        linesEn: [clueTextEn],
      };
    }
  );

/**
 * `hubDebug.tresor("ville")` : à l'indice ; `("ville", "cachette")` : devant la cachette,
 * capacités prêtées ; `("tout")` : tout trouvé ; `("rien")` : tout oublié
 */
export function treasureSpot(id: string, where: string): WildSpot | null {
  const one = treasureOf(id);
  if (!one) {
    return null;
  }
  const { clue } = one;
  if (where !== "cachette") {
    const a = (clue.way * Math.PI) / 180;
    return {
      x: clue.x + Math.sin(a) * 46,
      y: clue.y + Math.cos(a) * 46,
      h: clue.z,
      way: (clue.way + 180) % 360,
    };
  }
  return HIDEOUT_STARTS[one.id];
}

/** Devant chaque cachette, tourné vers elle : l'épreuve reste à faire */
export const HIDEOUT_STARTS: Readonly<Record<Treasure["id"], WildSpot>> = {
  ville: { x: 1558, y: 8498, h: 5, way: 270 },
  campagne: { x: 7930, y: 13_500, h: 66, way: 90 },
  sakura: { x: 6400, y: 7412, h: 72, way: 283 },
  bambou: { x: 2146, y: 6116, h: 12, way: 90 },
  nord: { x: 9726, y: 860, h: 9, way: 0 },
  toundra: { x: 13_352, y: 5268, h: 122, way: 135 },
  montagne: { x: 17_790, y: 5650, h: 380, way: 0 },
  volcan: { x: 25_776, y: 7180, h: 46, way: 180 },
  basalte: { x: 27_660, y: 11_120, h: 95, way: 180 },
  gres: { x: 24_120, y: 20_040, h: 222, way: 0 },
  desert: { x: 16_760, y: 14_520, h: 89, way: 180 },
  sud: { x: 9250, y: 16_250, h: 15, way: 60 },
  cote: { x: 17_150, y: 19_180, h: 2, way: 0 },
};
