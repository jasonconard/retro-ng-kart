/**
 * Le temps passé depuis la dernière image d'un combat (s), `most` au plus ; 0 à la
 * première (`last` < 0). JAMAIS négatif : une vue se dessine une fois à l'heure du GO dès
 * sa construction, puis la présentation la dessine quatre secondes plus tôt ; un pas de
 * −4 s faisait s'envoler les articulations, qui mettaient toute la présentation à revenir.
 */
export function frameStep(now: number, last: number, most = 0.05): number {
  return last < 0 ? 0 : Math.min(most, Math.max(0, now - last) / 1000);
}
