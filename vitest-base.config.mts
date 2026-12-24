import { defineConfig } from "vitest/config";

// Les tests qui conduisent ou lancent des milliers de rayons : 1 à 4 s sur un ordinateur,
// plus de 5 s (la limite de Vitest) sur la machine de GitHub, qui publie le jeu.
export default defineConfig({
  test: { testTimeout: 20_000, hookTimeout: 30_000 },
});
