/**
 * La graine du combat simulé numéro `k` (les essais des boss, *-sim.spec.ts). Le hasard des
 * simulateurs (`sequence`) commence presque pareil pour deux petites graines voisines : des
 * combats numérotés 1, 2, 3 se ressemblaient tous, et leur taux de victoires s'éloignait du
 * vrai (75 % au lieu de 51 pour le Capitaine fantôme). Ici, bien mélangées
 */
export function fightSeed(k: number): number {
  let t = Math.imul(k + 1, 0x9e_37_79_b1) >>> 0;
  t = Math.imul(t ^ (t >>> 16), 0x85_eb_ca_6b) >>> 0;
  t = Math.imul(t ^ (t >>> 13), 0xc2_b2_ae_35) >>> 0;
  return (((t ^ (t >>> 16)) >>> 0) % 2_147_483_000) + 1;
}
