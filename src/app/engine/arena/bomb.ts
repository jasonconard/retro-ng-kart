import { ArenaMarker, BombHud, OVER_KART, hudKart, seconds } from "./arena-hud";
import { BufferGeometry, Mesh, MeshBasicMaterial, Object3D } from "three";
import { Point } from "../models/point";
import { Racer } from "../models/racer";
import { LowPolyBuilder } from "../world/lowpoly";
import { aboveObject } from "../world/antigravity-place";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  ArenaSyncLink,
  KartRings,
  MinimapMarker,
  ahead,
  fleePoint,
  nearestOf,
  randomPoint,
  shiftWander,
  startOf,
} from "./arena-mode";
import {
  readCounts,
  readKart,
  readTime,
  sentCounts,
  sentKart,
  sentTime,
  stateOf,
} from "./arena-sync";
import { Puffs } from "./fx";

/** Held this long without passing it (ms), the bomb goes off */
export const FUSE = 10_000;
/** Just passed: it can't be passed on before this (ms), nor back to the one who gave
 * it before this */
const PASS_IMMUNITY = 600;
const NO_RETURN = 2200;
/** The bomb over its holder (world units) */
const ABOVE = 6.5;
/** The AIs flee the holder closer than this (map pixels) */
const FLEE_RANGE = 140;
/** The holder this close to its prey goes right at it (map pixels) */
const CLOSE_IN = 40;
const WANDER_TIME = 2500;
/** The holder goes faster (it would never catch anyone), refreshed this often (ms) */
const HOLDER_BOOST = 1.3;
const BOOST_EVERY = 150;

/**
 * The bomb: one kart has it, it passes it on by bumping into another one (who can't
 * give it straight back). Held 10 s in a row, it goes off: its holder is out, the game
 * is over; the less time each one held it, the better. Online, the host decides who
 * has it (`snapshot`), the guests follow (`follow`).
 */
export class BombMode implements ArenaMode {
  private holder: Racer | null = null;
  private holdStart = 0;
  private passAt = -Infinity;
  /** Who gave the bomb to the holder */
  private from: Racer | null = null;
  private exploded: Racer | null = null;
  private readonly held = new Map<Racer, number>();
  private readonly bomb: Mesh;
  private readonly spark: Mesh;
  private readonly geometry: BufferGeometry;
  private readonly sparkGeometry: BufferGeometry;
  private readonly rings: KartRings;
  private readonly puffs: Puffs;
  private readonly wander = new Map<Racer, { point: Point; until: number }>();
  private boostAt = 0;
  /** The bombs the player passed on (counted only) */
  private passed = 0;

  constructor(private readonly host: ArenaHost) {
    const b = new LowPolyBuilder(() => 0, 23);
    b.blob([0, 0, 0], 2.6, 2.6, "#26222c", 0.12);
    b.blob([-0.9, -0.6, 1.2], 0.7, 0.6, "#6a6478", 0.1, true);
    b.box([0, 0, 2.2], 1.4, 1.4, 0.8, 0, "#8a8296");
    b.prism([0, 0, 2.9], [0.6, 0.3, 4], 0.25, 0.2, 4, "#c8a868");
    this.geometry = b.mesh()?.geometry ?? new BufferGeometry();
    const s = new LowPolyBuilder(() => 0, 29);
    s.blob([0, 0, 0], 0.7, 0.7, "#ffe36a", 0.4, true);
    this.sparkGeometry = s.mesh()?.geometry ?? new BufferGeometry();
    this.bomb = new Mesh(
      this.geometry,
      new MeshBasicMaterial({ vertexColors: true })
    );
    this.spark = new Mesh(
      this.sparkGeometry,
      new MeshBasicMaterial({ vertexColors: true })
    );
    this.spark.position.set(0.6, 0.3, 4.2);
    this.bomb.add(this.spark);
    this.bomb.visible = false;
    host.scene.add(this.bomb);
    this.rings = new KartRings(
      host.scene,
      host.heightAt,
      host.surface,
      host.player
    );
    this.puffs = new Puffs(host.scene);
  }

  /** Time the current holder has had it (ms) */
  private fuse(now: number): number {
    return this.holder ? now - this.holdStart : 0;
  }

  tick(now: number) {
    if (this.exploded) {
      return;
    }
    if (this.host.follower) {
      // (a guest: the host passes it, sets it off; its own kart holding it: faster)
      const holder = this.holder;
      if (holder === this.host.player && now - this.boostAt > BOOST_EVERY) {
        this.boostAt = now;
        this.host.boost(holder, HOLDER_BOOST, BOOST_EVERY * 2);
      }
      return;
    }
    if (!this.holder) {
      const active = this.host.active();
      this.give(active[Math.floor(Math.random() * active.length)], now);
      return;
    }
    if (now - this.boostAt > BOOST_EVERY) {
      this.boostAt = now;
      this.host.boost(this.holder, HOLDER_BOOST, BOOST_EVERY * 2);
    }
    if (this.fuse(now) >= FUSE) {
      const holder = this.holder;
      this.addHeld(holder, now);
      this.exploded = holder;
      this.holder = null;
      this.blow(holder, now);
      this.host.knockOut(holder, now);
    }
  }

  /** Gone off on its holder: its ring off, the blast */
  private blow(holder: Racer, now: number) {
    this.rings.set(holder, null);
    this.puffs.blast(
      now,
      holder.x,
      holder.y,
      this.host.heightAt(holder.x, holder.y),
      "fire",
      2
    );
    this.host.sound("boom");
  }

  private give(racer: Racer, now: number) {
    this.from = this.holder;
    if (this.holder) {
      this.addHeld(this.holder, now);
      this.rings.set(this.holder, null);
      this.host.boost(this.holder, 1, 0);
      if (this.holder.ai) {
        this.holder.ai.pace = 1;
      }
    }
    this.holder = racer;
    if (racer.ai) {
      racer.ai.pace = HOLDER_BOOST;
    }
    this.boostAt = 0;
    this.holdStart = now;
    this.passAt = now;
    this.rings.set(racer, "#ff3a2a");
  }

  private addHeld(racer: Racer, now: number) {
    this.held.set(racer, (this.held.get(racer) ?? 0) + (now - this.holdStart));
  }

  /** The holder bumps into a kart: it has the bomb now */
  contact(a: Racer, b: Racer, now: number) {
    const holder = this.holder;
    if (this.host.follower || !holder || (a !== holder && b !== holder)) {
      return;
    }
    if (now - this.passAt < PASS_IMMUNITY) {
      return;
    }
    const other = a === holder ? b : a;
    if (
      other.outAt >= 0 ||
      (other === this.from && now - this.passAt < NO_RETURN)
    ) {
      return;
    }
    this.give(other, now);
    if (other === this.host.player) {
      this.host.sound("bad");
    } else if (holder === this.host.player) {
      this.passed++;
      this.host.sound("good");
    }
  }

  render(now: number) {
    const holder = this.holder;
    const obj = holder?.design?.obj;
    this.bomb.visible = !!obj && !this.exploded;
    if (obj && holder) {
      const t = this.fuse(now) / FUSE;
      // Swells and beats faster as it is about to go off
      const beat =
        1 + 0.12 * t * Math.max(0, Math.sin(now / (40 + 160 * (1 - t))));
      this.bomb.scale.setScalar(beat);
      aboveObject(obj, ABOVE + Math.sin(now / 180) * 0.4, this.bomb.position);
      this.bomb.rotation.z = now / 700;
      this.spark.visible = Math.floor(now / (30 + 90 * (1 - t))) % 2 === 0;
    }
    this.rings.render(now);
    this.puffs.render(now);
  }

  /** The holder hunts the nearest kart, the others flee it */
  aiTarget(racer: Racer, now: number): Point {
    const holder = this.holder;
    const active = this.host.active();
    if (holder === racer) {
      // (not the one who just gave it: it can't take it back yet)
      const giver = now - this.passAt < NO_RETURN ? this.from : null;
      const prey = nearestOf(
        racer,
        active.filter((other) => other !== racer && other !== giver)
      );
      if (!prey) {
        return this.roam(racer, now);
      }
      // (close by: right at it, a lead would have it circle round its prey)
      const close = Math.hypot(prey.x - racer.x, prey.y - racer.y) < CLOSE_IN;
      return close ? { x: prey.x, y: prey.y } : ahead(prey);
    }
    if (
      holder &&
      Math.hypot(holder.x - racer.x, holder.y - racer.y) < FLEE_RANGE
    ) {
      return fleePoint(racer, holder, this.host.arena);
    }
    return this.roam(racer, now);
  }

  private roam(racer: Racer, now: number): Point {
    let wander = this.wander.get(racer);
    if (
      !wander ||
      now > wander.until ||
      Math.hypot(wander.point.x - racer.x, wander.point.y - racer.y) < 12
    ) {
      wander = {
        point: randomPoint(this.host.arena, 0.75),
        until: now + WANDER_TIME,
      };
      this.wander.set(racer, wander);
    }
    return wander.point;
  }

  minimapColor(racer: Racer): string | null {
    return racer === this.holder ? "#ff3a2a" : null;
  }

  /** The bomb over its holder */
  minimapMarkers(): MinimapMarker[] {
    const holder = this.holder;
    return holder
      ? [{ x: holder.x, y: holder.y, kind: "bomb", color: "#ff3a2a" }]
      : [];
  }

  status(now: number): string | null {
    const holder = this.holder;
    if (!holder) {
      return this.exploded ? "BOUM !" : null;
    }
    const left = Math.max(0, Math.ceil((FUSE - this.fuse(now)) / 1000));
    return holder === this.host.player
      ? `Tu as la bombe ! ${left}`
      : `Bombe : ${holder.name} · ${left}`;
  }

  hud(now: number): BombHud {
    const holder = this.holder;
    const times = this.ranking().map((racer) => {
      let ms = this.held.get(racer) ?? 0;
      if (racer === holder) {
        ms += this.fuse(now);
      }
      return {
        ...hudKart(racer, this.host.player),
        ms,
        holds: racer === holder,
      };
    });
    return {
      game: "bomb",
      holder: holder ? hudKart(holder, this.host.player) : null,
      fuseLeft: holder ? Math.max(0, FUSE - this.fuse(now)) : 0,
      fuse: FUSE,
      exploded: this.exploded?.name ?? null,
      times,
    };
  }

  /** The bomb over its holder, its fuse left */
  markers(now: number): ArenaMarker[] {
    const holder = this.holder;
    return holder
      ? [
          {
            kind: "bomb",
            x: holder.x,
            y: holder.y,
            // (the player's own: just over its head, the camera right behind)
            z: holder === this.host.player ? ABOVE - 2 : ABOVE + OVER_KART,
            label: seconds(FUSE - this.fuse(now)),
            mine: holder === this.host.player,
          },
        ]
      : [];
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((racer) => ({
      name: racer.name,
      isPlayer: racer === this.host.player,
      text: racer === this.holder ? "BOMBE" : this.score(racer),
      out: racer === this.exploded,
      color: racer === this.holder ? "#ff5a4a" : undefined,
    }));
  }

  over(): boolean {
    return this.exploded !== null;
  }

  /** The time it held the bomb, or the explosion */
  private score(racer: Racer): string {
    if (racer === this.exploded) {
      return "BOUM";
    }
    return `${((this.held.get(racer) ?? 0) / 1000).toFixed(1)} s`;
  }

  /** The less time with the bomb, the better; the one it went off on, last */
  private ranking(): Racer[] {
    return [...this.host.racers].sort((a, b) => {
      if (a === this.exploded || b === this.exploded) {
        return a === this.exploded ? 1 : -1;
      }
      return (this.held.get(a) ?? 0) - (this.held.get(b) ?? 0);
    });
  }

  outcome(): ArenaOutcome {
    const ranking = this.ranking();
    const player = this.host.player;
    let title = "Tu t'en sors !";
    if (player === this.exploded) {
      title = "Boum !";
    } else if (ranking[0] === player) {
      title = "Sang-froid !";
    }
    const scores = new Map(
      this.host.racers.map((racer) => [racer, this.score(racer)])
    );
    const facts = new Map(
      this.host.racers.map((racer) => [
        racer,
        {
          heldMs: this.held.get(racer) ?? 0,
          exploded: racer === this.exploded,
        },
      ])
    );
    return { title, ranking, scores, facts, stat: this.passed };
  }

  snapshot(link: ArenaSyncLink, now: number): unknown {
    const start = startOf(this.host, now);
    return {
      h: sentKart(link, this.holder),
      s: sentTime(this.holdStart, start),
      p: sentTime(this.passAt, start),
      f: sentKart(link, this.from),
      x: sentKart(link, this.exploded),
      t: sentCounts(link, this.held),
    };
  }

  follow(value: unknown, link: ArenaSyncLink, now: number) {
    const state = stateOf(value);
    const held = readCounts(link, state?.["t"]);
    if (!state || !held) {
      return;
    }
    const start = startOf(this.host, now);
    const player = this.host.player;
    const holder = readKart(link, state["h"]);
    const was = this.holder;
    if (holder !== was) {
      if (was) {
        this.rings.set(was, null);
        if (was === player) {
          this.host.boost(was, 1, 0);
        }
      }
      if (holder) {
        this.rings.set(holder, "#ff3a2a");
        this.boostAt = 0;
      }
      if (holder === player) {
        this.host.sound("bad");
      } else if (was === player && holder) {
        this.passed++;
        this.host.sound("good");
      }
    }
    this.holder = holder;
    this.holdStart = readTime(state["s"], start);
    this.passAt = readTime(state["p"], start);
    this.from = readKart(link, state["f"]);
    const exploded = readKart(link, state["x"]);
    if (exploded && !this.exploded) {
      this.blow(exploded, now);
    }
    this.exploded = exploded;
    this.held.clear();
    for (const [racer, ms] of held) {
      this.held.set(racer, ms);
    }
  }

  shift(_pausedAt: number, waited: number) {
    // (the fuse: as far from going off as before the pause)
    this.holdStart += waited;
    this.passAt += waited;
    this.boostAt += waited;
    shiftWander(this.wander, waited);
    this.puffs.shift(waited);
  }

  /** The ring under the holder, the blast (the bomb is in the scene from the start) */
  samples(): Object3D[] {
    return [this.rings.sample(), ...this.puffs.samples()];
  }

  dispose() {
    this.host.scene.remove(this.bomb);
    (this.bomb.material as MeshBasicMaterial).dispose();
    (this.spark.material as MeshBasicMaterial).dispose();
    this.geometry.dispose();
    this.sparkGeometry.dispose();
    this.rings.dispose();
    this.puffs.dispose();
  }
}
