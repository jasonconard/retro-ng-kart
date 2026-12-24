import { ENGINE_LOOP_URLS } from "../../race/engine-loops";
import { gameSound, GameShot } from "../sounds/game-sounds";
import { Moissonneuse, MoissonneuseEvents } from "./moissonneuse";

/**
 * Les bruits de la Moissonneuse. EN ATTENDANT le choix du joueur (trois versions de chacun
 * l'attendent : tools/sfx/game-sounds-7.json), rien que des sons du jeu déjà validés, plus
 * graves ou plus aigus ; ses propres prises les remplaceront ici.
 */
export interface MoissonneuseShot extends GameShot {
  /** Joué si longtemps après (s) */
  delay?: number;
  /** Au kart, pas à elle : la distance n'y change rien */
  near?: boolean;
}

type Heard = readonly [keyof MoissonneuseEvents, readonly MoissonneuseShot[]];

const HEARD: readonly Heard[] = [
  ["loaded", [{ id: "lieu-porte", rate: 1.25, volume: 0.7 }]],
  ["lobbed", [{ id: "colosse-lance", rate: 0.9 }]],
  ["landed", [{ id: "kart-atterrit", rate: 0.8, volume: 0.8 }]],
  ["turned", [{ id: "lieu-porte", rate: 0.8 }]],
  ["rolled", [{ id: "colosse-glisse", rate: 0.75 }]],
  ["burst", [{ id: "kart-atterrit", rate: 1.1, volume: 0.6 }]],
  ["lit", [{ id: "colosse-feu", volume: 0.8 }]],
  ["aimed", [{ id: "colosse-vise", rate: 0.85 }]],
  ["charged", [{ id: "colosse-charge", rate: 0.9 }]],
  ["braked", [{ id: "colosse-glisse", rate: 1.2 }]],
  ["grazed", [{ id: "colosse-rocher", rate: 1.2 }]],
  ["crashed", [{ id: "colosse-ecroule", rate: 0.9 }]],
  ["stalled", [{ id: "kart-cale", rate: 0.7, delay: 0.35, near: true }]],
  [
    "hurt",
    [
      { id: "kart-karts", rate: 0.7, near: true },
      { id: "lieu-vapeur", delay: 0.12 },
    ],
  ],
  ["restarted", [{ id: "lieu-vapeur", rate: 0.8, volume: 0.8 }]],
  ["regrown", [{ id: "colosse-rocher", rate: 0.9 }]],
  // (sa corne, comme un beuglement)
  ["phaseUp", [{ id: "lieu-bateau", rate: 1.2 }]],
  ["died", [{ id: "colosse-meurt", rate: 0.8 }]],
];

/** Ce qu'on entend de ce pas */
export function harvestShots(events: MoissonneuseEvents): MoissonneuseShot[] {
  const shots = HEARD.flatMap(([name, list]) => (events[name] ? list : []));
  // (une lame qui casse : du métal, par-dessus le roc ; son rang peut être zéro)
  return events.blade < 0
    ? [...shots]
    : [...shots, { id: "dragon-ecaille", rate: 0.75, delay: 0.1 }];
}

/** À charger avant son combat */
export function harvestSounds(): string[] {
  const ids = HEARD.flatMap(([, list]) => list.map((shot) => shot.id));
  return [...new Set([...ids, "dragon-ecaille" as const])].flatMap(
    (id) => gameSound(id)?.url ?? []
  );
}

/** Au-delà, on n'entend plus son moteur (px) ; son volume tout près */
const ENGINE_HEARD = 520;
const ENGINE_LOUD = 0.3;

/** Son moteur tourne tant qu'elle n'a pas calé : la boucle grave d'un moteur du jeu */
export function harvestLoop(
  foe: unknown,
  kart: { x: number; y: number }
): [string, { url: string; volume: number; rate: number }][] {
  if (
    !(foe instanceof Moissonneuse) ||
    foe.state === "stalled" ||
    foe.state === "dead"
  ) {
    return [];
  }
  const near = 1 - Math.hypot(foe.x - kart.x, foe.y - kart.y) / ENGINE_HEARD;
  const revs =
    foe.state === "charge"
      ? 0.85
      : foe.state === "aim"
        ? 0.5 + 0.3 * foe.progress(foe.clock)
        : 0.5;
  return near > 0.02
    ? [
        [
          "moissonneuse-moteur",
          {
            url: ENGINE_LOOP_URLS.drakkar,
            volume: ENGINE_LOUD * near,
            rate: revs,
          },
        ],
      ]
    : [];
}

/** Ce qu'elle fait, en une ligne (hubDebug.bossState) */
export function harvestState(foe: Moissonneuse): string {
  const whole = foe.rocks.filter((one) => one.back === 0 && !one.cracked);
  const cracked = foe.rocks.filter((one) => one.cracked).length;
  const engine = foe.open(foe.clock) ? " · moteur à nu" : "";
  return `phase ${foe.phase + 1} · ${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)} · ${foe.hp} PV · lames cassées ${foe.bladesLost}${engine} · rocs entiers ${whole.length}, fendus ${cracked} · bottes ${foe.lobs.length + foe.rolls.length} · flammes ${foe.fires.length}`;
}
