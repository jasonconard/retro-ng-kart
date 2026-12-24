import type { GameShot } from "../sounds/game-sounds";
import type { DragonEvents } from "./azure-dragon";

/**
 * Les bruitages d'un tick du combat du Dragon azur, dans l'ordre d'importance : quatre au
 * plus à la fois, le plus fort couvre les petits
 */
export function dragonShots(events: DragonEvents): GameShot[] {
  if (events.died) {
    return [{ id: "dragon-meurt" }, { id: "dragon-eclat" }];
  }
  const shots: GameShot[] = [];
  if (events.phaseUp) {
    shots.push({ id: "dragon-rugit" }, { id: "dragon-eclat" });
  } else if (events.hurt) {
    shots.push({ id: "dragon-blesse" }, { id: "dragon-eclat", volume: 0.8 });
  }
  if (events.returned) {
    shots.push({ id: "dragon-renvoi" });
  }
  if (events.gong) {
    shots.push({ id: "dragon-gong" });
  }
  switch (events.landed?.kind) {
    case "bolt": {
      shots.push({ id: "dragon-foudre" });
      break;
    }
    case "low":
    case "side": {
      shots.push({ id: "dragon-queue" });
      break;
    }
    default: {
      break;
    }
  }
  switch (events.announced?.kind) {
    case "bolt": {
      shots.push({ id: "dragon-charge" });
      break;
    }
    case "gap":
    case "hole": {
      shots.push({ id: "dragon-rail" });
      break;
    }
    case "pearl": {
      shots.push({ id: "dragon-perle" });
      break;
    }
    case "spikes":
    case "crest": {
      shots.push({ id: "dragon-ecaille", rate: 0.8 });
      break;
    }
    default: {
      break;
    }
  }
  if (events.blocked) {
    shots.push({ id: "dragon-ecaille" });
  }
  if (events.shot) {
    shots.push({ id: "dragon-fusee" });
  }
  if (events.crate) {
    shots.push({ id: "dragon-prise" });
  }
  if (events.switched) {
    shots.push({ id: "dragon-nuage" });
  } else if (events.hopped) {
    shots.push({ id: "dragon-nuage", rate: 1.2 });
  }
  return shots.slice(0, 4);
}
