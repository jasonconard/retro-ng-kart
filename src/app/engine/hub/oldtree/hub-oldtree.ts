import type { MeshBasicMaterial, Scene } from "three";
import type { Racer } from "../../models/racer";
import { HubTalk } from "../hub-talk";
import { SHRINK_FITS, TINY_WORLD } from "../progression/shrink";
import { tinyMaterial } from "../tiny/tiny-village-view";
import {
  AMBER_TREASURE,
  BRANCH,
  CRACK,
  FLOORS,
  MOUTH,
  OLD_TREE,
  OldTree,
  SHAFT,
  VILLAGE,
  fromTree,
  treeH,
} from "./old-tree";
import { OldTreeView } from "./old-tree-view";
import { rootNpcs } from "./tree-folk";

/**
 * Le vieil arbre tenu pour HubService : ses murs, ses étages, son trésor, son peuple, sa
 * vue. Le service n'a que des appels courts ici.
 */

/** On se parle de tout près, à cette taille (part des distances de hub-talk.ts) */
const TALK_REACH = 0.1 * TINY_WORLD;

export interface OldTreeHost {
  /** La larme d'ambre, trouvée une seule fois (vrai la première) */
  claim(): boolean;
  found(): boolean;
  award(name: string, coins: number): void;
  /** Trop grand pour la fente */
  refuse(): void;
  chest(): void;
}

export class HubOldTree {
  readonly tree = new OldTree();
  private readonly talks = {
    low: new HubTalk(rootNpcs(0), undefined, TALK_REACH),
    high: new HubTalk(rootNpcs(2), undefined, TALK_REACH),
  };
  private material: MeshBasicMaterial | null = null;
  private view: OldTreeView | null = null;
  /** Là où est le kart, pour ceux qui parlent */
  private within = false;
  private perched = false;
  private h: number = OLD_TREE.base;
  private told = false;

  constructor(private readonly host: OldTreeHost) {}

  get shown(): boolean {
    return this.view !== null;
  }

  show(scene: Scene, farScene: Scene, reach: number) {
    this.material = tinyMaterial();
    this.view = new OldTreeView(scene, farScene, reach, this.material, () =>
      this.host.found()
    );
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.material?.dispose();
    this.material = null;
    this.leave();
  }

  leave() {
    this.within = false;
    this.perched = false;
  }

  at(x: number, y: number, level: number): number {
    return this.tree.at(x, y, level);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.shown && this.tree.blocks(racer, x, y);
  }

  inside(x: number, y: number, h: number): boolean {
    return this.shown && this.tree.inside(x, y, h);
  }

  room(x: number, y: number, h: number): boolean {
    return !this.shown || this.tree.room(x, y, h);
  }

  /** Il roule sur le bois dessiné tel quel, sans herbe ni route dessous */
  bare(x: number, y: number, h: number): boolean {
    return (
      this.shown && (this.tree.inside(x, y, h) || this.tree.onBranch(x, y, h))
    );
  }

  keepCamera(
    kart: { x: number; y: number; h: number },
    eye: { x: number; y: number; z: number }
  ) {
    if (this.shown) {
      this.tree.keepCamera(kart, eye);
    }
  }

  /** Un pas de balade ; rend l'aide à l'entrée (px, sur l'île), null : aucune */
  tick(kart: Racer): { dx: number; dy: number } | null {
    if (!this.shown) {
      return null;
    }
    this.h = kart.h;
    this.within = this.tree.inside(kart.x, kart.y, kart.h);
    this.perched =
      (kart.size ?? 1) <= SHRINK_FITS &&
      this.tree.onBranch(kart.x, kart.y, kart.h);
    const refused = this.tree.refused(kart);
    if (refused && !this.told) {
      this.host.refuse();
    }
    this.told = refused;
    if (this.tree.treasureAt(kart) && this.host.claim()) {
      this.host.chest();
      this.host.award(AMBER_TREASURE.name, AMBER_TREASURE.coins);
    }
    return this.tree.aim(kart);
  }

  render(dt: number, cameraX: number, cameraY: number, height: number) {
    this.view?.render(dt, cameraX, cameraY, height);
  }

  get talker(): HubTalk | null {
    if (OldTree.level(this.h) === 2) {
      return this.perched || this.within ? this.talks.high : null;
    }
    return this.within && OldTree.level(this.h) === 0 ? this.talks.low : null;
  }

  /** Le sol à son étage */
  readonly groundAt = (x: number, y: number): number => {
    const h = this.tree.at(x, y, this.h);
    return Number.isNaN(h) ? OLD_TREE.base : h;
  };

  zoneName(english: boolean): string | null {
    if (!this.within && !this.perched) {
      return null;
    }
    return english ? OLD_TREE.nameEn : OLD_TREE.name;
  }

  /** Où poser le kart d'essai (hubDebug.lieu("arbre", …)) */
  static spots(): Record<
    string,
    { x: number; y: number; h: number; way: number }
  > {
    const { way, base } = OLD_TREE;
    const from = (r: number) =>
      fromTree(Math.sin(CRACK) * r, -Math.cos(CRACK) * r);
    return {
      dehors: { ...from(560), h: base, way: way - MOUTH.way },
      fente: { ...from(330), h: base, way: way - MOUTH.way },
      village: {
        ...fromTree(VILLAGE.u + 24, VILLAGE.v - 34),
        h: treeH(FLOORS[0]),
        way: way + 320,
      },
      puits: {
        ...fromTree(SHAFT.u - 22, SHAFT.v),
        h: treeH(FLOORS[0]),
        way: way + 90,
      },
      branche: {
        ...fromTree(BRANCH.points[1][0], BRANCH.points[1][1]),
        h: treeH(FLOORS[2]),
        way: way + 335,
      },
    };
  }
}
