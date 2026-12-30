import { MID, TRUCK_HOME, WALL, floorAt } from "./stadium-layout";

/** Ce que le stade regarde d'une partie de Destruction (arena/destruction.ts) */
export interface WreckWatch {
  /** La manche finie : la dépanneuse a la piste */
  readonly between: boolean;
  /** Les chocs du moment (0..1) : le public s'enflamme */
  readonly thrill: number;
  /** Une épave en piste (la première), null : aucune */
  wreckSpot(): { readonly x: number; readonly y: number } | null;
}

/** Par la porte de l'est */
const DOOR = { x: MID.x + WALL + 40, y: MID.y } as const;
/** Son allure (px/s) ; ce qu'elle laisse entre elle et l'épave */
const PACE = 215;
const HOOK = 40;
const HOOKING = 0.5;
interface Rolling {
  x: number;
  y: number;
  h: number;
  /** Tour du modèle (rad, monde) : π, le nez vers l'ouest */
  turn: number;
  pitch: number;
  speed: number;
  /** Une épave au crochet */
  loaded: boolean;
}
type Errand = "home" | "in" | "hook" | "out";

/**
 * Le spectacle du stade : le public, et la dépanneuse qui vient chercher une épave entre
 * deux manches et la ramène à la casse. Rien d'alloué par pas.
 */
export class StadiumShow {
  /** L'ardeur du public (0..1) */
  roar = 0;
  readonly truck: Rolling = {
    ...TRUCK_HOME,
    h: 60,
    turn: Math.PI,
    pitch: 0,
    speed: 0,
    loaded: false,
  };
  errand: Errand = "home";
  private readonly goal: { x: number; y: number } = { ...DOOR };
  private wait = 0;
  private seen = false;

  /** Un pas (s) ; `game` : la partie en cours, null : personne ne joue */
  tick(dt: number, game: WreckWatch | null) {
    const hot = game ? game.thrill : 0;
    this.roar = Math.max(hot, this.roar - dt * 0.55);
    const between = game?.between ?? false;
    if (between && !this.seen && this.errand === "home") {
      const spot = game?.wreckSpot();
      if (spot) {
        this.goal.x = spot.x;
        this.goal.y = spot.y;
        this.errand = "in";
      }
    }
    this.seen = between;
    this.drive(dt, between);
  }

  private drive(dt: number, between: boolean) {
    const { truck, goal } = this;
    switch (this.errand) {
      case "home": {
        truck.speed = 0;
        break;
      }
      case "in": {
        const inside = truck.x < DOOR.x + 2;
        const to = inside ? goal : DOOR;
        if (this.go(to.x, to.y, inside ? HOOK : 1, dt) && inside) {
          this.errand = "hook";
          this.wait = HOOKING;
        }
        break;
      }
      case "hook": {
        truck.speed = 0;
        this.wait -= dt;
        // (la vraie épave part avec la manche : pas deux au même endroit)
        if (this.wait <= 0 && !between) {
          truck.loaded = true;
          this.errand = "out";
        }
        break;
      }
      case "out": {
        const inside = truck.x < DOOR.x - 2;
        const to = inside ? DOOR : TRUCK_HOME;
        if (this.go(to.x, to.y, 1, dt) && !inside) {
          truck.loaded = false;
          truck.turn = Math.PI;
          this.errand = "home";
        }
        break;
      }
    }
    truck.h = floorAt(truck.x, truck.y);
    const ahead = 12;
    const [dx, dy] = [Math.cos(truck.turn), -Math.sin(truck.turn)];
    truck.pitch = Math.atan2(
      floorAt(truck.x + dx * ahead, truck.y + dy * ahead) -
        floorAt(truck.x - dx * ahead, truck.y - dy * ahead),
      2 * ahead
    );
  }

  /** Vers un point, en tournant ; vrai : arrivée à `near` de lui */
  private go(x: number, y: number, near: number, dt: number): boolean {
    const { truck } = this;
    const [dx, dy] = [x - truck.x, y - truck.y];
    const away = Math.hypot(dx, dy) - near;
    if (away <= 0) {
      return true;
    }
    const want = Math.atan2(-dy, dx);
    const off = Math.atan2(
      Math.sin(want - truck.turn),
      Math.cos(want - truck.turn)
    );
    truck.turn += Math.sign(off) * Math.min(Math.abs(off), dt * 6);
    truck.speed = PACE * Math.max(0.15, Math.cos(off));
    const step = Math.min(away, truck.speed * dt);
    truck.x += (dx / (away + near)) * step;
    truck.y += (dy / (away + near)) * step;
    return step >= away;
  }
}
