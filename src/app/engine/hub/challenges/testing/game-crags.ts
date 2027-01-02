import { aerieCrags, aerieOf } from "../../boss/aerie";
import { islandBossArenas } from "../../boss/kraken-cove";
import { type CragGround } from "../../progression/climber";
import { KartClimb } from "../../progression/kart-climb";

/**
 * Tous les rochers que le jeu ajoute au sol de l'île : ceux de chaque lieu (KartClimb) et
 * l'aire de l'aigle (HubService.raiseAerie). Les données de l'île ne les connaissent pas :
 * un grand tour passait dans le nid de l'aigle, un autre dans un tremplin des
 * montgolfières.
 */
export function gameCrags(
  info: Parameters<typeof islandBossArenas>[0],
  heightAt: (x: number, y: number) => number
): CragGround {
  const climb = new KartClimb();
  const eagle = islandBossArenas(info).find((arena) => arena.id === "aigle");
  if (eagle) {
    const aerie = aerieOf(eagle, heightAt);
    climb.setArena([aerie.wall], aerieCrags(aerie));
  }
  return climb.crags;
}
