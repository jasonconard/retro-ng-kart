import { Scene } from "three";
import { createArenaMode } from "../../arena/arena-games";
import { ArenaHost, ArenaMode } from "../../arena/arena-mode";
import { Racer } from "../../models/racer";
import type { PowerHost, Powers } from "../../world/powers";
import type { PowerId } from "../../models/power";
import { HubBattle } from "./hub-battle";

/**
 * The arenas' games played on the island (the player asked: Survie, Bombe, Épidémie,
 * Zone, Drapeau and Peinture in the island's arenas, as the Bataille): the games of
 * engine/arena (their rules, their objects, their HUD, their AIs' goals, their
 * scores), given the island's arena (hub-arena-data.ts: its floor,
 * its places, its bases) and its battle (hub-battle.ts: its karts in play, its
 * knock-outs, its clock). The common ground a new game plugs into (Peinture: one more
 * ArenaMode in arena-games.ts, nothing more here).
 */

/** What the island gives an arena's game beyond its battle */
export interface IslandArenaDeps {
  /** The race's scene (the game's objects drawn there) */
  scene: Scene;
  /** The ground's height (the arena's floor, at its level: the roof of Toit Néon's tower) */
  heightAt(x: number, y: number): number;
  /** A kart can drive there (no wall, in the dome) */
  open(x: number, y: number): boolean;
  /** A game's sound: a good news, a bad one, a blast */
  sound(kind: "good" | "bad" | "boom"): void;
  /** Faster (a speed factor) for a while (ms): the bomb's holder */
  boost(racer: Racer, amount: number, duration: number): void;
  /** Destruction : un kart en épave s'entend (il reste en piste) */
  wrecked?(racer: Racer, now: number): void;
  /** A hit: spins out a moment (true: hit, not protected) */
  spin?(racer: Racer, now: number): boolean;
}

/** What an arena's game needs, on the island: its battle's karts, its arena's places */
export function islandArenaHost(
  battle: HubBattle,
  deps: IslandArenaDeps
): ArenaHost {
  const arena = battle.arena;
  return {
    scene: deps.scene,
    racers: battle.racers,
    player: battle.player,
    active: () => battle.active,
    heightAt: (x, y) => deps.heightAt(x, y),
    // (no anti-gravity wall in an island's dome: the Toit Néon is played on its roof)
    surface: null,
    open: (x, y) => deps.open(x, y),
    arena: arena.arena,
    // (a zone's places: the boxes' and the starts')
    spots: [...arena.itemSpots, ...arena.spawns.map(({ x, y }) => ({ x, y }))],
    wallSpots: [],
    bases: arena.bases,
    knockOut: (racer, now) => battle.knockOut(racer, now),
    spin: (racer, now) => deps.spin?.(racer, now) ?? false,
    wrecked: (racer, now) => deps.wrecked?.(racer, now),
    push: (racer, dx, dy) => battle.push(racer, dx, dy),
    replace: (racer, place) => battle.replace(racer, place),
    sound: (kind) => deps.sound(kind),
    boost: (racer, amount, duration) => deps.boost(racer, amount, duration),
    elapsed: (now) => Math.max(0, now - battle.startTime),
    grip: arena.grip,
    rescue: (racer, now) => battle.rescue(racer, now),
    // (the objects set on the battle after its game: read when asked)
    boxes: (now) => battle.boxes?.(now) ?? [],
    things: (visit) => {
      const items = battle.items as Partial<Pick<Powers, "eachThing">> | null;
      items?.eachThing?.(visit);
    },
    // (online: a guest's side follows the host's game, read as it is now: the party
    // over, it plays on alone)
    get follower() {
      return battle.follower;
    },
    remote: (racer) => battle.remotes.has(racer),
    ...(battle.order ? { order: battle.order } : {}),
  };
}

/**
 * The battle's game plugged in (its rules' game; the Bataille: none, its hearts):
 * made now, its objects in the scene (compiled with the race's), before the start
 */
export function playIslandGame(
  battle: HubBattle,
  deps: IslandArenaDeps
): ArenaMode | null {
  const rules = battle.rules.battle;
  const game = rules
    ? createArenaMode(rules, islandArenaHost(battle, deps))
    : null;
  battle.play(game);
  return game;
}

/**
 * What the arena's objects ask its game (world/powers.ts PowerHost): a box's object
 * (the game's, else `fallback`'s, else the usual draw), an AI's use of its own, a
 * kart in a potion's puddle; the game read when asked (plugged in after the objects)
 */
export function islandGamePowers(
  battle: HubBattle,
  fallback?: () => PowerId
): Pick<PowerHost, "draw" | "aiAim" | "puddle"> {
  return {
    draw: (racer) => battle.game?.draw?.(racer) ?? fallback?.() ?? null,
    aiAim: (racer, now) => battle.game?.aiItem?.(racer, now),
    puddle: (racer, owner, now) =>
      battle.game?.puddle?.(racer, owner, now) ?? false,
  };
}
