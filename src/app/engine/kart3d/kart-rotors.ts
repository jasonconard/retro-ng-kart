import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshToonMaterial,
  Object3D,
  Texture,
  TorusGeometry,
} from "three";

/**
 * Les HÉLICES du vol (hub/progression/flight.ts) : chaque roue bascule à plat, s'écarte un
 * peu, et trois pales sortent de son moyeu dans un cerclage, comme un drone. Rangées,
 * elles sont cachées. La même matière que le reste du kart, un seul maillage par roue
 * (kart3d-merge.ts). Sans quatre roues sur ses côtés, un véhicule a quatre hélices à ses coins.
 */
const STEEL = "#cfd6df";
const DARK = "#3a4150";
const TIP = "#ffc83d";
const BLADES = 3;
/** Les tours par seconde, hélices lancées */
const SPIN = 5.2;
/** Le cerclage, en part du rayon de la roue */
const HOOP = 1.62;
/** Sans roues : le rayon de ses hélices (m) */
const CORNER = 0.24;
/** Rangée : si petite qu'elle ne compte pas dans la taille du kart */
const HIDDEN = 0.0001;

/** L'hélice d'une roue de rayon `r`, ses pales à `up` rayons du moyeu ; elle tourne autour de x, comme la roue */
function buildRotor(r: number, cloth: Texture, up: number): Group {
  const toon = (name: string, color: string) =>
    new MeshToonMaterial({ name, color, gradientMap: cloth });
  const steel = toon("rotor", STEEL);
  const dark = toon("rotor-dark", DARK);
  const tip = toon("rotor-tip", TIP);
  const rotor = new Group();
  const hub = new Mesh(
    new CylinderGeometry(r * 0.2, r * 0.26, r * 0.5, 8),
    dark
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.x = r * (up - 0.16);
  rotor.add(hub);
  for (let k = 0; k < BLADES; k++) {
    const a = (k / BLADES) * Math.PI * 2;
    for (const [from, to, material] of [
      [0.16, 1.24, steel],
      [1.24, 1.52, tip],
    ] as const) {
      const blade = new Mesh(
        new BoxGeometry(r * 0.05, r * (to - from), r * 0.3),
        material
      );
      const away = (r * (from + to)) / 2;
      blade.position.set(r * up, Math.cos(a) * away, Math.sin(a) * away);
      // (vrillée : elle brasse l'air)
      blade.rotation.set(a, 0.32, 0, "XYZ");
      blade.castShadow = true;
      rotor.add(blade);
    }
  }
  const hoop = new Mesh(new TorusGeometry(r * HOOP, r * 0.07, 5, 18), dark);
  hoop.rotation.y = Math.PI / 2;
  hoop.position.x = r * up;
  rotor.add(hoop);
  return rotor;
}

export interface RotorWheel {
  pivot: Object3D;
  wheel: Object3D;
  r: number;
}

/** Une hélice : son support (dans le kart), ce qui tourne, la roue qu'elle suit */
export interface Rotor {
  mount: Group;
  blades: Group;
  /** Sa roue, et où elle est au sol ; sans roue : au bout d'un bras */
  wheel: RotorWheel | null;
  x: number;
  y: number;
  side: 1 | -1;
}

/**
 * Les hélices d'un véhicule : une par roue s'il en a au moins quatre sur ses côtés, sinon
 * (la moto, la fusée, le traîneau, le nuage) quatre aux coins, chacune au bout d'un bras
 */
export function buildRotors(
  wheels: readonly RotorWheel[],
  bare: boolean,
  foot: { w: number; l: number },
  cloth: Texture
): Rotor[] {
  const sides = wheels.filter(({ pivot }) => Math.abs(pivot.position.x) > 0.1);
  if (!bare && sides.length >= 4) {
    return sides.map((wheel) => {
      const { x, y, z } = wheel.pivot.position;
      const rotor = mounted(wheel.r, x < 0 ? -1 : 1, cloth, wheel);
      rotor.mount.position.set(x, y, z);
      rotor.x = x;
      rotor.y = y;
      return rotor;
    });
  }
  const r = CORNER;
  return [1, -1].flatMap((end) =>
    ([1, -1] as const).map((side) => {
      const rotor = mounted(r, side, cloth, null);
      rotor.x = side * (foot.w / 2 + r * 0.9);
      rotor.y = r * 1.5;
      rotor.mount.position.set(rotor.x, rotor.y, end * foot.l * 0.33);
      // (le support est couché : son y va vers le véhicule ou vers le dehors)
      const arm = new Mesh(
        new BoxGeometry(r * 0.22, r * 1.9, r * 0.3),
        new MeshToonMaterial({
          name: "rotor-arm",
          color: DARK,
          gradientMap: cloth,
        })
      );
      arm.position.set(-side * r * 0.2, r * 0.95, 0);
      rotor.mount.add(arm);
      return rotor;
    })
  );
}

function mounted(
  r: number,
  side: 1 | -1,
  cloth: Texture,
  wheel: RotorWheel | null
): Rotor {
  const mount = new Group();
  const blades = buildRotor(r, cloth, wheel ? 0.62 : 0.16);
  // (sa face vers le dehors, donc vers le ciel une fois à plat)
  blades.scale.x = side;
  mount.add(blades);
  return { mount, blades, wheel, x: 0, y: 0, side };
}

/**
 * Les hélices sorties à `k` (0..1) : les roues des côtés à plat, dessus vers le ciel,
 * écartées ; lancées, elles tournent. `k` nul : les roues sont celles de la route
 */
export function setRotors(rotors: readonly Rotor[], k: number, t: number) {
  const out = MathUtils.smoothstep(k, 0, 0.7);
  const open = Math.max(HIDDEN, MathUtils.smoothstep(k, 0.35, 1));
  for (const [i, { mount, blades, wheel, x, y, side }] of rotors.entries()) {
    mount.visible = open > HIDDEN;
    mount.scale.setScalar(open);
    // (deux voisines tournent en sens contraire)
    const turn = t * SPIN * Math.PI * 2 * (i % 2 ? 1 : -1);
    blades.rotation.x = turn;
    mount.rotation.z = (side * Math.PI) / 2;
    if (!wheel) {
      continue;
    }
    const { pivot, r } = wheel;
    mount.rotation.z *= out;
    pivot.rotation.z = mount.rotation.z;
    pivot.position.x = x + side * out * r * 0.95;
    pivot.position.y = y + out * r * 0.35;
    mount.position.x = pivot.position.x;
    mount.position.y = pivot.position.y;
    if (out > 0) {
      wheel.wheel.rotation.x = turn;
    }
  }
}
