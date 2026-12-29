import {
  AnimationMixer,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshToonMaterial,
  Object3D,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { BossArena } from "./boss-catalog";
import { BODY_HEIGHT } from "./bourbeux";
import { WUKONG_HEIGHT } from "./wukong";
import { ramps, toonify } from "./wukong-view";
import { StepTurner } from "./boss-turn";
import { SerpentView } from "./serpent-view";
import { GuardianView } from "../prelude/guardian-view";

/**
 * Les boss qui attendent dans leur arène avant le combat (boss-markers.ts les tourne vers
 * le kart et les fait sautiller) : leur modèle de loin, au repos, d'un seul tenant. Le
 * Kraken, le Titan, DJ Néon et la Carpe ont déjà le leur (leurs vues, `loadFar`)
 */
export interface Waiting {
  /** Debout (haut en z), le devant vers -y du monde, ses pieds à z = 0 */
  model: Object3D;
  /** Il se tourne à petits pas (boss-turn.ts) ; absent : d'un seul tenant */
  turner?: StepTurner;
  /** Le kart ne le traverse pas (px) */
  radius: number;
  /** Au-dessus du sol (px) : il plane */
  lift?: number;
  /** Son geste, s'il a un squelette */
  mixer?: AnimationMixer;
}

interface Look {
  file: string;
  /** Les pièces de son modèle gardées */
  keep: RegExp;
  scale?: number;
  radius: number;
  lift?: number;
  clip?: string;
  /** Ses couleurs sont dans ses matériaux, pas dans ses sommets */
  named?: boolean;
}

const LOOKS: Readonly<Record<string, Look>> = {
  aigle: { file: "aigle-far", keep: /^Aigle/, radius: 26, lift: 38 },
  bourbeux: {
    file: "bourbeux",
    keep: /_(body|brows|crown|eyes|smile)$/,
    scale: BODY_HEIGHT / 1.31,
    radius: 17,
    named: true,
  },
  capitaine: { file: "capitaine", keep: /^Capitaine/, radius: 18 },
  colosse: { file: "colosse-far", keep: /^Colosse/, radius: 32 },
  moissonneuse: {
    file: "moissonneuse-far",
    keep: /^(Barre|Capot|Corps|Lames\d|Moteur|Oeil|Pupille|Rabatteur|Roue|Ventilateur|Vis)/,
    radius: 52,
  },
  "roi-champignon": {
    file: "roi-champignon-far",
    keep: /^Roi_(?!shut)/,
    radius: 18,
  },
  wukong: {
    file: "wukong-far",
    keep: /^Wukong(_far|_face_calm_far|_staff_far)?$/,
    scale: WUKONG_HEIGHT / 4.82,
    radius: 9,
    clip: "attente",
    named: true,
  },
};

const loader = new GLTFLoader();

export async function loadWaiting(arena: BossArena): Promise<Waiting | null> {
  if (arena.id === "gardien") {
    return { model: GuardianView.waiting(arena), radius: 24 };
  }
  if (arena.id === "sand-serpent") {
    return { model: SerpentView.waiting(arena), radius: 16 };
  }
  try {
    if (arena.id === "dragon-azur") {
      const file = await loader.loadAsync("assets/models/boss-dragon-azur.glb");
      return { model: dragon(file), radius: 22 };
    }
    const look = LOOKS[arena.id];
    return look
      ? standing(
          await loader.loadAsync(`assets/models/boss-${look.file}.glb`),
          look
        )
      : null;
  } catch (error) {
    // (sans son modèle : le cercle et l'invite restent)
    console.error(error);
    return null;
  }
}

/** Le modèle debout, ses pièces de trop cachées, en dessin animé */
function standing(gltf: GLTF, look: Look): Waiting {
  const model = SkeletonUtils.clone(gltf.scene);
  const meshes: Mesh[] = [];
  model.traverse((child) => {
    if ((child as Mesh).isMesh) {
      meshes.push(child as Mesh);
    }
  });
  if (look.named) {
    toonify(model, new Map<string, Material>());
  }
  const cloth = new MeshToonMaterial({
    vertexColors: true,
    gradientMap: ramps().cloth,
    side: DoubleSide,
  });
  for (const mesh of meshes) {
    // (une pièce à plusieurs matières : un groupe à son nom, ses morceaux dedans)
    if (
      !look.keep.test(mesh.name) &&
      !look.keep.test(mesh.parent?.name ?? "")
    ) {
      mesh.removeFromParent();
      continue;
    }
    if (!look.named) {
      mesh.material = cloth;
    }
    if (/^Roue/.test(mesh.name)) {
      // (une seule roue par essieu dans le modèle)
      const other = mesh.clone();
      other.position.x *= -1;
      mesh.parent?.add(other);
    }
  }
  model.scale.setScalar(look.scale ?? 1);
  const clip = gltf.animations.find(({ name }) => name === look.clip);
  let mixer: AnimationMixer | undefined;
  let turner: StepTurner | null = null;
  if (clip) {
    mixer = new AnimationMixer(model);
    mixer.clipAction(clip).play();
    mixer.update(0);
    turner = StepTurner.of(model, mixer, gltf.animations, clip);
  }
  return {
    model: upright(model),
    radius: look.radius,
    ...(look.lift ? { lift: look.lift } : {}),
    ...(mixer ? { mixer } : {}),
    ...(turner ? { turner } : {}),
  };
}

function upright(model: Object3D): Object3D {
  model.rotation.x = Math.PI / 2;
  const all = new Group();
  all.add(model);
  return all;
}

/** Le Dragon azur : sa tête haute, son corps en arc derrière elle, jusqu'à la terrasse */
function dragon(gltf: GLTF): Object3D {
  const { scene } = gltf;
  const shared = new Map<string, Material>();
  toonify(scene, shared);
  for (const material of shared.values()) {
    const toon = material as MeshToonMaterial;
    toon.emissive.copy(toon.color).multiplyScalar(0.16);
  }
  const body = new Group();
  const piece = (name: string, x: number, y: number, z: number) => {
    const one = scene.getObjectByName("Dragon_" + name)?.clone(true);
    if (one) {
      one.position.set(x, y, z);
      body.add(one);
    }
    return one;
  };
  // (haut en y, devant en z : la tête, puis les anneaux le long d'une courbe)
  const at = (t: number) => ({
    y: 5.2 * Math.cos(t * 1.75) - 0.6,
    z: -1.2 - 7.5 * t,
  });
  const RINGS = 9;
  piece("head", 0, at(0).y + 0.2, 1);
  piece("jaw", 0, at(0).y - 0.2, 1.75);
  piece("mane", 0, at(0).y + 0.2, 1);
  for (let k = 0; k < RINGS; k++) {
    const t = k / (RINGS - 1);
    const ring = piece("segment", 0, at(t).y, at(t).z + 1);
    const ahead = at(t - 0.05);
    const behind = at(t + 0.05);
    if (ring) {
      ring.rotation.x = -Math.atan2(ahead.y - behind.y, ahead.z - behind.z);
    }
  }
  body.scale.setScalar(8.5);
  return upright(body);
}
