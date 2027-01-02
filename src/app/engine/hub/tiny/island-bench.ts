import { TestBed } from "@angular/core/testing";
import { Driver } from "../../models/driver";
import { DriverJson } from "../../models/gameData";
import { AudioService } from "../../services/audio.service";
import { RacerService } from "../../services/racer.service";
import { decodeBossArenas } from "../boss/boss-catalog";
import { CARNET_PLACES } from "../carnet/carnet-catalog";
import { CHALLENGES } from "../challenges/challenge-catalog";
import { duringRun } from "../challenges/course-treats";
import { CLIMB_WALLS } from "../progression/climb-places";
import { NOOKS } from "../progression/nooks";
import { Island } from "../island";

/*
 * La vraie île pour les tests du petit monde (rien du jeu ne l'importe) : lue sur le
 * disque, avec tout ce qu'un lieu nouveau ne doit pas toucher
 */

const DIR = "src/assets/hub/island1/";

export async function readIsland(
  spots: readonly { x: number; y: number; r: number }[]
) {
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
    readFileSync(path: string): Uint8Array;
    readFileSync(path: string, encoding: string): string;
  };
  const read = (name: string): unknown =>
    JSON.parse(fs.readFileSync(DIR + name, "utf8"));
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    try {
      return new Response(fs.readFileSync(String(url)) as unknown as BodyInit);
    } catch {
      return new Response(null, { status: 404 });
    }
  }) as typeof fetch;
  const island = await Island.load(DIR);
  for (const { x, y, r } of spots) {
    await island.ensureAround(x, y, r);
  }
  globalThis.fetch = original;
  return { island, read };
}

/** Les décors posés à moins de `r` */
export function propsAround(island: Island, x: number, y: number, r: number) {
  const size = island.info.region * island.info.cell;
  const out: { x: number; y: number; type: string }[] = [];
  for (let i = Math.floor((x - r) / size); i <= (x + r) / size; i++) {
    for (let j = Math.floor((y - r) / size); j <= (y + r) / size; j++) {
      for (const prop of island.region(i, j)?.props ?? []) {
        if (Math.hypot(prop.x - x, prop.y - y) < r) {
          out.push({
            x: prop.x,
            y: prop.y,
            type: island.info.propTypes[prop.type],
          });
        }
      }
    }
  }
  return out;
}

const holds = (p: number[], x: number, y: number) => {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (
      p[i + 1] > y !== p[j + 1] > y &&
      x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]
    ) {
      inside = !inside;
    }
  }
  return inside;
};

/** Ce qu'un lieu de rayon `r` en (x, y) touche déjà sur l'île (vide : la place est libre) */
export function clashes(
  island: Island,
  read: (name: string) => unknown,
  o: { x: number; y: number; r: number; own: readonly string[] }
): string[] {
  const { x, y, r } = o;
  const out: string[] = [];
  const domes: number[][] = [];
  const walk = (value: unknown) => {
    if (value && typeof value === "object") {
      const { dome } = value as { dome?: number[] | number[][] };
      if (Array.isArray(dome)) {
        domes.push(dome.flat());
      }
      Object.values(value).forEach(walk);
    }
  };
  walk(read("races.json"));
  if (domes.length === 0) {
    out.push("aucun domaine lu");
  }
  for (let k = 0; k < 40; k++) {
    const a = k * 2.4;
    const d = r * Math.sqrt(k / 39);
    const [px, py] = [x + Math.sin(a) * d, y + Math.cos(a) * d];
    if (domes.some((dome) => holds(dome, px, py))) {
      out.push("domaine d'un circuit");
    }
    if (
      (island.info.halls ?? []).some(
        ([x0, y0, x1, y1]: readonly number[]) =>
          px >= x0 && px <= x1 && py >= y0 && py <= y1
      )
    ) {
      out.push("toit");
    }
  }
  const near = (name: string, px: number, py: number, gap: number) => {
    if (Math.hypot(px - x, py - y) < r + gap) {
      out.push(name);
    }
  };
  for (const boss of decodeBossArenas(island.info.bosses)) {
    near(boss.id, boss.x, boss.y, boss.radius);
  }
  const { arenas } = read("arenas.json") as {
    arenas: { arena: { x: number; y: number; radius: number } }[];
  };
  for (const { arena } of arenas) {
    near("arène", arena.x, arena.y, arena.radius);
  }
  for (const npc of island.info.npcs ?? []) {
    near(npc.id, npc.x, npc.y, 60);
  }
  for (const wall of CLIMB_WALLS) {
    near("paroi", wall.x, wall.y, 150);
  }
  for (const nook of NOOKS) {
    near(nook.id, nook.x, nook.y, 100);
  }
  for (const { id, start, finish, trial, theme } of CHALLENGES) {
    // (le grand tour d'un duel est dans son thème)
    const tour = duringRun(id) ? theme?.course.route : null;
    const gates = (trial ?? tour)?.gates ?? [];
    for (const one of [start, finish, ...gates]) {
      if (one) {
        near(id, one.x, one.y, 60);
      }
    }
  }
  for (const place of CARNET_PLACES) {
    if (!o.own.includes(place.id)) {
      for (const point of place.points) {
        near(place.id, point.x, point.y, 60);
      }
    }
  }
  return [...new Set(out)];
}

/** La vraie conduite, sans le son, et un pilote */
export function driving(read: (name: string) => unknown) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AudioService,
        useValue: { playSound: () => undefined, stopSound: () => undefined },
      },
    ],
  });
  const data = read("../../json/gamedata.json") as { drivers: DriverJson[] };
  return {
    service: TestBed.inject(RacerService),
    drivers: data.drivers.map((one) => Driver.fromJson(one)),
  };
}
