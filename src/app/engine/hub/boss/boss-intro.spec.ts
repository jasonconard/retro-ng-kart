import {
  Color,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { node } from "../../ai/testing/circuit-files";
import { Bourbeux } from "./bourbeux";
import { BourbeuxView } from "./bourbeux-view";
import { Capitaine } from "./capitaine";
import { CapitaineView } from "./capitaine-view";
import { Carpe } from "./carpe";
import { CARPE_ARENA } from "./carpe-falls";
import { CarpeView } from "./carpe-view";
import { Colosse } from "./colosse";
import { ColosseView } from "./colosse-view";
import { DjNeon } from "./dj-neon";
import { DjNeonView } from "./dj-neon-view";
import { CAPITAINE_ARENA } from "./ghost-ship";
import { Kraken } from "./kraken";
import { KRAKEN_ARENA } from "./kraken-cove";
import { KrakenView } from "./kraken-view";
import { Moissonneuse } from "./moissonneuse";
import { MoissonneuseView } from "./moissonneuse-view";
import { NEON_ARENA } from "./neon-stage";
import { RoiChampignon } from "./roi-champignon";
import { RoiChampignonView } from "./roi-champignon-view";
import { TitanLave } from "./titan-lave";
import { TitanLaveView } from "./titan-lave-view";

/**
 * La présentation d'un boss : le combat est déjà dessiné, mais son horloge ne part qu'au
 * GO, quatre secondes plus tard. En attendant, il se tient tranquille.
 */
const ARENA = { x: 500, y: 300, radius: 300 };
const START = 14_000;
const FROM = 10_000;
const half = () => 0.5;
const flat = () => 70;

interface Drawn {
  render(now: number): void;
}

const BOSSES: Record<string, (scene: Scene) => Promise<Drawn>> = {
  "le Colosse de givre": async (scene) => {
    const foe = new Colosse(ARENA, START, half);
    const view = new ColosseView(scene, foe, (await ColosseView.load())!, flat);
    return { render: (now) => view.render(now, null, null) };
  },
  "le Capitaine fantôme": async (scene) => {
    const foe = new Capitaine(CAPITAINE_ARENA, START, half);
    const look = (await CapitaineView.load())!;
    const view = new CapitaineView(scene, foe, look, flat);
    return { render: (now) => view.render(now, null) };
  },
  "le Titan de lave": async (scene) => {
    const foe = new TitanLave(ARENA, START, half);
    const look = (await TitanLaveView.load())!;
    const view = new TitanLaveView(scene, foe, look, flat, new Color("red"));
    return { render: (now) => view.render(now, null) };
  },
  "la Moissonneuse": async (scene) => {
    const foe = new Moissonneuse(ARENA, START, half);
    const look = (await MoissonneuseView.load())!;
    const view = new MoissonneuseView(scene, foe, look, flat);
    return { render: (now) => view.render(now, null) };
  },
  "la Carpe céleste": async (scene) => {
    const foe = new Carpe(CARPE_ARENA, START, half);
    const look = (await CarpeView.load())!;
    const view = new CarpeView(scene, foe, look, CARPE_ARENA.floor!);
    return { render: (now) => view.render(now, null) };
  },
  "DJ Néon": async (scene) => {
    const foe = new DjNeon(NEON_ARENA, START, half);
    const view = new DjNeonView(scene, foe, (await DjNeonView.load())!);
    return { render: (now) => view.render(now) };
  },
  "le Kraken": async (scene) => {
    const foe = new Kraken(KRAKEN_ARENA, START, half);
    const look = (await KrakenView.load())!;
    const view = new KrakenView(scene, foe, look, new MeshBasicMaterial());
    return { render: (now) => view.render(now, null) };
  },
  "le Roi champignon": async (scene) => {
    const foe = new RoiChampignon(ARENA, START, half);
    const look = (await RoiChampignonView.load())!;
    const view = new RoiChampignonView(scene, foe, look, flat);
    return { render: (now) => view.render(now, null) };
  },
  Bourbeux: async (scene) => {
    const foe = new Bourbeux(ARENA, START, half);
    const look = (await BourbeuxView.load())!;
    const view = new BourbeuxView(scene, foe, look, flat, flat);
    return { render: (now) => view.render(now) };
  },
};

/** Le plus grand saut d'un de ses morceaux entre deux images : px, puis radians */
function wildest(scene: Scene, view: Drawn): { far: number; turn: number } {
  const last = new Map<Object3D, { at: Vector3; turn: Quaternion }>();
  const at = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const most = { far: 0, turn: 0 };
  for (let now = FROM; now < START; now += 1000 / 60) {
    view.render(now);
    scene.updateMatrixWorld(true);
    scene.traverseVisible((one) => {
      if (one instanceof InstancedMesh) {
        return;
      }
      one.matrixWorld.decompose(at, turn, size);
      const before = last.get(one);
      if (before) {
        const far = at.distanceTo(before.at);
        const angle = turn.angleTo(before.turn);
        most.far = far <= most.far ? most.far : far;
        most.turn = angle <= most.turn ? most.turn : angle;
        before.at.copy(at);
        before.turn.copy(turn);
      } else {
        last.set(one, { at: at.clone(), turn: turn.clone() });
      }
    });
  }
  return most;
}

describe("la présentation d'un boss, avant le GO", () => {
  beforeAll(async () => {
    const { fs } = await node();
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation((url) => {
      const raw = fs.readFileSync("src/" + url) as unknown as Uint8Array;
      const bytes = new Uint8Array(raw.length);
      bytes.set(raw);
      return new Promise<GLTF>((done, failed) =>
        new GLTFLoader().parse(bytes.buffer, "", done, failed)
      );
    });
  });

  afterAll(() => void vi.restoreAllMocks());

  it.each(Object.entries(BOSSES))(
    "%s se tient tranquille",
    async (_name, make) => {
      const scene = new Scene();
      const { far, turn } = wildest(scene, await make(scene));
      expect(far).toBeLessThan(6);
      expect(turn).toBeLessThan(0.25);
    }
  );
});
