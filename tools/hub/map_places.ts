/**
 * Les lieux que le jeu construit lui-même (la foire, le barrage, Ixcalune...), pour la
 * grande carte (map_models.mjs) : montés comme dans hub.service.ts, sans rendu, leurs
 * triangles tournés vers le ciel à leur place sur l'île. Un nouveau lieu dessiné par le
 * code s'ajoute à `places`. Laissés de côté : les secrets (trésors, recoins, fantômes), ce
 * qui est sous terre, l'air et les lueurs.
 */
import {
  Color,
  Float32BufferAttribute,
  type InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  Vector3,
} from "three";
import { AloftView } from "../../src/app/engine/hub/aloft/aloft-view";
import { Airport } from "../../src/app/engine/hub/airport/airport";
import { Beach } from "../../src/app/engine/hub/beach/beach";
import { BrumevaseView } from "../../src/app/engine/hub/brumevase/brumevase-view";
import { Canopy } from "../../src/app/engine/hub/canopy/canopy";
import { CanyonView } from "../../src/app/engine/hub/canyon/canyon-view";
import { Dam } from "../../src/app/engine/hub/dam/dam";
import { EastCoast } from "../../src/app/engine/hub/eastcoast/east-coast";
import { HubFair } from "../../src/app/engine/hub/fair/hub-fair";
import { Frogs } from "../../src/app/engine/hub/frogs/frogs";
import { HubForges } from "../../src/app/engine/hub/forges/hub-forges";
import { HubGala } from "../../src/app/engine/hub/gala/hub-gala";
import { GolfRound } from "../../src/app/engine/hub/golf/golf-round";
import { GolfView } from "../../src/app/engine/hub/golf/golf-view";
import { IsletsView } from "../../src/app/engine/hub/islets/islets-view";
import { IxcaluneView } from "../../src/app/engine/hub/ixcalune/ixcalune-view";
import { CupWingView } from "../../src/app/engine/hub/museum/cup-wing-view";
import { MuseumView } from "../../src/app/engine/hub/museum/museum-view";
import { HubOldTree } from "../../src/app/engine/hub/oldtree/hub-oldtree";
import { Orrery } from "../../src/app/engine/hub/orrery/orrery";
import { ClimbSitesView } from "../../src/app/engine/hub/progression/climb-sites-view";
import { HubRelay } from "../../src/app/engine/hub/relay/hub-relay";
import { HubSanctuary } from "../../src/app/engine/hub/sanctuary/hub-sanctuary";
import { DuneRun } from "../../src/app/engine/hub/sandworm/sandworm-run";
import { HubRiviera } from "../../src/app/engine/hub/riviera/hub-riviera";
import { SandwormView } from "../../src/app/engine/hub/sandworm/sandworm-view";
import { HubTiny } from "../../src/app/engine/hub/tiny/hub-tiny";
import { HubToriis } from "../../src/app/engine/hub/torii/hub-toriis";

/** Le pont de l'aéroport : au-dessus de l'eau, la carte ne peint pas la route */
function airportBridge(): Mesh {
  const strip = (half: number, z: number, color: string) => {
    const shape = new PlaneGeometry(330, half * 2).toNonIndexed();
    shape.translate(1412, -13_496, z);
    const { r, g, b } = new Color(color);
    const tints = Array.from({ length: 6 }, () => [r, g, b]).flat();
    shape.setAttribute("color", new Float32BufferAttribute(tints, 3));
    return new Mesh(shape, new MeshBasicMaterial({ vertexColors: true }));
  };
  const rim = strip(27, 18, "#e9dcc0");
  rim.add(strip(21, 19, "#4b4552"));
  return rim;
}

type Raise = (near: Scene, far: Scene) => unknown;
type Ground = (x: number, y: number) => number;

const REACH = 1e6;
const no = () => false;
/** Un hôte muet : tout ce qu'on lui demande est vide */
const mute = (): never =>
  new Proxy(() => undefined, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : mute()),
    apply: () => mute(),
  }) as never;

type Decks = Parameters<HubRiviera["show"]>[3];
const places = (ground: Ground, decks: Decks): Record<string, Raise> => ({
  ilots: (n, f) => new IsletsView(n, f, REACH, no, ground, null),
  ciel: (n, f) => new AloftView(n, f, REACH, [], no, ground),
  grimpe: (n, f) => new ClimbSitesView(n, f, REACH),
  canyon: (n, f) => new CanyonView(n, f, REACH, no),
  brumevase: (n, f) => new BrumevaseView(n, f, REACH, no),
  golf: (n, f) => new GolfView(n, f, REACH, new GolfRound()),
  dormeur: (n, f) => new SandwormView(n, f, REACH, new DuneRun()),
  ixcalune: (n, f) => new IxcaluneView(n, f, REACH, no),
  "cote-est": (n, f) => new EastCoast().build(n, f, REACH, no),
  canopee: (n, f) => new Canopy().build(n, f, REACH),
  planetaire: (n, f) => new Orrery().build(n, f, REACH),
  barrage: (n, f) => new Dam().build(n, f, REACH),
  aeroport: (n, f) => {
    new Airport().build(n, f, REACH);
    n.add(airportBridge());
  },
  plage: (n, f) => new Beach().build(n, f, REACH),
  grenouilles: (n, f) => new Frogs().build(n, f, REACH),
  "chapeau-bas": (n, f) => new HubTiny(mute()).show(n, f, REACH),
  "vieil-arbre": (n, f) => new HubOldTree(mute()).show(n, f, REACH),
  sanctuaire: (n, f) => new HubSanctuary(mute()).show(n, f, REACH),
  riviera: (n, f) => new HubRiviera().show(n, f, REACH, decks),
  gala: (n, f) => new HubGala().show(n, f, REACH, true),
  forges: (n, f) => new HubForges().show(n, f, REACH, true),
  foire: (n, f) => new HubFair(mute()).show(n, f, REACH),
  toriis: (n, f) => new HubToriis(mute()).show(n, f, REACH),
  relais: (n, f) => new HubRelay(mute()).show(n, f, REACH),
  musee: (n, f) => new MuseumView(n, f, REACH, no, no),
  coupes: (n, f) => new CupWingView(n, f, REACH, () => 0),
});

export interface PlaceTops {
  name: string;
  /** Par triangle : 3 points (px de la carte : x, y ; z : la hauteur), une couleur linéaire */
  rows: number[];
}

/** Les triangles de chaque lieu vus du ciel */
export function placeTops(ground: Ground, decks: Decks): PlaceTops[] {
  return Object.entries(places(ground, decks)).map(([name, raise]) => {
    const scene = new Scene();
    raise(scene, new Scene());
    scene.updateMatrixWorld(true);
    const rows: number[] = [];
    const at = new Matrix4();
    const own = new Matrix4();
    const tint = new Color();
    const v = [new Vector3(), new Vector3(), new Vector3()];
    scene.traverse((o) => {
      const mesh = o as Mesh & Partial<InstancedMesh>;
      if (!mesh.isMesh) {
        return;
      }
      const material = mesh.material as MeshBasicMaterial;
      const p = mesh.geometry.getAttribute("position");
      const c = mesh.geometry.getAttribute("color");
      // (l'air, les lueurs, les vapeurs : pas des toits)
      if (Array.isArray(material) || material.transparent || !c) {
        return;
      }
      const index = mesh.geometry.getIndex();
      const count = index?.count ?? p.count;
      for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count! : 1); k++) {
        at.copy(mesh.matrixWorld);
        tint.set(1, 1, 1);
        if (mesh.isInstancedMesh) {
          mesh.getMatrixAt!(k, own);
          at.multiply(own);
          if (mesh.instanceColor) {
            mesh.getColorAt!(k, tint);
          }
        }
        for (let i = 0; i + 2 < count; i += 3) {
          const ids = [0, 1, 2].map((j) => index?.getX(i + j) ?? i + j);
          ids.forEach((id, j) =>
            v[j].fromBufferAttribute(p, id).applyMatrix4(at)
          );
          const [a, b, d] = v;
          const up = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
          // (pas encore posé par le jeu : resté à l'origine, en pleine mer)
          const lost = Math.abs(a.x) < 60 && Math.abs(a.y) < 60;
          if (up > 1e-3 && !lost) {
            rows.push(
              ...v.flatMap(({ x, y, z }) => [x, -y, z]),
              c.getX(ids[0]) * tint.r,
              c.getY(ids[0]) * tint.g,
              c.getZ(ids[0]) * tint.b
            );
          }
        }
      }
    });
    return { name, rows };
  });
}
