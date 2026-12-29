import { ISLAND_FOLK } from "../village/hub-village";
import { FOLK_IDS, speciesOf } from "../village/folk-species";
import { FOLK_SPECIES, folkModel } from "../village/folk-models";
import { LowPolyBuilder } from "../../world/lowpoly";
import { VILLAGER } from "../hub-props";
import { CHALLENGES } from "./challenge-catalog";
import {
  CHALLENGE_HOSTS,
  ENDINGS,
  RECEIVERS,
  endingOf,
} from "./challenge-hosts";
import { HOST_SPOTS } from "./challenge-hosts.data";
import { CHALLENGE_SIGNS } from "./challenge-signs.data";
import { themeNpcs } from "./hub-theme-courses";
import { THIEF_NPC, THIEF_OF, thiefRest } from "./lantern-thief";
import { allThemes } from "./theme-courses";
import { courseIdOf } from "./rematch";
import { drivenPoints } from "./testing/driven-points";

describe("les habitants des défis", () => {
  const started = CHALLENGES.filter((c) => c.start);

  it("chaque défi a quelqu'un, et son mot de la fin, gagné ou raté", () => {
    for (const challenge of started) {
      const { id, theme } = challenge;
      for (const won of [true, false]) {
        const ending = endingOf(courseIdOf(challenge), won, theme?.entry.giver);
        expect(ending, id).not.toBeNull();
        for (const text of [...ending!.name, ...ending!.text]) {
          expect(text.length, `${id} ${text}`).toBeGreaterThan(1);
          expect(text.length, text).toBeLessThanOrEqual(120);
        }
      }
      expect(!!CHALLENGE_HOSTS[id] && !!ENDINGS[id], id).toBe(false);
    }
    const ids = new Set(started.map((c) => c.id));
    for (const id of [
      ...Object.keys(CHALLENGE_HOSTS),
      ...Object.keys(ENDINGS),
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("chacun est à sa place : près du départ, hors des parcours et du panneau", () => {
    const driven = drivenPoints();
    for (const id of Object.keys(CHALLENGE_HOSTS)) {
      const spot = HOST_SPOTS[`hote-${id}`];
      expect(spot, id).toBeDefined();
      const near = Math.min(
        ...driven.map(([x, y]) => Math.hypot(x - spot[0], y - spot[1]))
      );
      expect(near, id).toBeGreaterThan(24);
      const [sx, sy] = CHALLENGE_SIGNS[id];
      expect(Math.hypot(sx - spot[0], sy - spot[1]), id).toBeGreaterThan(24);
    }
    for (const id of Object.keys(RECEIVERS)) {
      const [x, y] = HOST_SPOTS[`attend-${id}`];
      const { finish } = allThemes().find((t) => t.id === id)!.route!;
      expect(Math.hypot(finish.x - x, finish.y - y), id).toBeLessThan(180);
    }
  });

  it("des identifiants et des noms uniques, des répliques courtes", () => {
    const npcs = themeNpcs();
    const ids = [...npcs, ...ISLAND_FOLK].map((npc) => npc.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = npcs.map((npc) => npc.name);
    expect(new Set(names).size).toBe(names.length);
    for (const npc of npcs) {
      for (const line of [...npc.lines, ...(npc.linesEn ?? [])]) {
        expect(line.length, line).toBeLessThanOrEqual(125);
      }
    }
  });

  it("le voleur de lanternes attend bien en vue du départ", () => {
    const { start } = allThemes().find((t) => t.id === THIEF_OF)!;
    const rest = thiefRest()!;
    const away = Math.hypot(rest.x - start.x, rest.y - start.y);
    expect(away).toBeGreaterThan(80);
    expect(away).toBeLessThan(200);
    expect(THIEF_NPC.lines.length).toBe(THIEF_NPC.linesEn!.length);
  });
});

describe("les peuples de l'île", () => {
  it("chacun a son modèle, à la taille du villageois, plus léger de loin", () => {
    for (const species of FOLK_SPECIES) {
      const build = (far: boolean) => {
        const b = new LowPolyBuilder(() => 0, 17);
        b.albedo = true;
        const colors = {
          tunic: "#aa4422",
          tunicDark: "#772211",
          hat: "#ddcc55",
          hatDark: "#998833",
        };
        folkModel(b, species, colors, far);
        return b.mesh()!.geometry;
      };
      const [near, far] = [build(false), build(true)];
      near.computeBoundingBox();
      const top = near.boundingBox!.max.z;
      expect(top, species).toBeLessThan(VILLAGER.top + 0.3);
      expect(top, species).toBeGreaterThan(7.5);
      const count = near.getAttribute("position").count / 3;
      expect(count, species).toBeLessThan(520);
      expect(far.getAttribute("position").count / 3, species).toBeLessThan(
        count * 0.55
      );
    }
  });

  it("tous ceux qui ont un peuple existent, tous les donneurs en ont un", () => {
    const known = new Set([
      ...ISLAND_FOLK.map((f) => f.id),
      ...allThemes().map((t) => t.id),
    ]);
    for (const id of FOLK_IDS) {
      expect(known.has(id), id).toBe(true);
    }
    expect(new Set(FOLK_IDS).size).toBe(FOLK_IDS.length);
    for (const theme of allThemes()) {
      expect(speciesOf(theme.id), theme.id).toBeDefined();
    }
    const without = ISLAND_FOLK.filter((f) => !speciesOf(f.id)).map(
      (f) => f.id
    );
    expect(without).toEqual(["coupe-galaxie-vaisseau"]);
  });
});
