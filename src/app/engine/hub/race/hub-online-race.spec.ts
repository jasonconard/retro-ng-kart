import { describe, expect, it } from "vitest";
import type { RemotePlayer } from "../../multi/multi-session";
import type { Presence, RaceSetup } from "../../multi/multi-protocol";
import type { Racer } from "../../models/racer";
import { HubOnlineRace } from "./hub-online-race";
import type { HubRace } from "./hub-race";

/** Une course de l'hôte et d'un invité, sans three.js : ce que `watch` en lit */
function race(presence: Presence, waiting = true) {
  const guest = { id: "p1", presence } as RemotePlayer;
  const [mine, theirs] = [{}, {}] as Racer[];
  const setup = {
    settings: {},
    grid: [{ id: "h" }, { id: "p1" }],
  } as unknown as RaceSetup;
  const online = new HubOnlineRace(setup, "h", true, {
    buffer: () => undefined,
    progressOf: () => null,
    players: () => [guest],
  });
  online.ids.set(mine, "h").set(theirs, "p1");
  const run = {
    racers: [mine, theirs],
    player: mine,
    waiting,
    remotes: new Map([[theirs, {}]]),
  };
  /** Tant de secondes de course : les karts qui en sortent */
  const during = (seconds: number) =>
    Array.from({ length: seconds * 60 }, () =>
      online.watch(run as unknown as HubRace)
    ).flat();
  return { guest, theirs, run, during };
}

describe("un joueur dans une course en ligne", () => {
  it("dont l'île charge encore garde sa place sur la grille", () => {
    const { guest, run, during } = race("island");
    expect(during(12)).toEqual([]);
    run.waiting = false;
    expect(during(5)).toEqual([]);
    guest.presence = "race";
    expect(during(60)).toEqual([]);
  });

  it("jamais arrivé : retiré vingt secondes après le départ", () => {
    const { theirs, run, during } = race("away");
    run.waiting = false;
    expect(during(19)).toEqual([]);
    expect(during(2)).toContain(theirs);
  });

  it("revenu sur l'île : retiré tout de suite", () => {
    const { guest, theirs, during } = race("race", false);
    expect(during(1)).toEqual([]);
    guest.presence = "island";
    expect(during(0.25)).toEqual([theirs]);
  });
});
