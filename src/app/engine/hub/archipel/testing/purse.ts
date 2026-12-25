/** Les pièces du joueur sans les défis (ChallengeService) : ce qu'il a, ce qu'il paie */
import { signal } from "@angular/core";

export function purse(having = 0) {
  const coins = signal(having);
  return {
    coins,
    spend: (price: number) => {
      if (!(price > 0) || coins() < price) {
        return false;
      }
      coins.update((n) => n - price);
      return true;
    },
  };
}
