import {
  AnimationAction,
  AnimationMixer,
  Bone,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  LoopOnce,
  LoopRepeat,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

/**
 * UN PERSONNAGE À SQUELETTE dans le matériau de l'île (design/hub/blender/singe.py) : ses
 * gestes viennent de Blender, fondus l'un dans l'autre ; ses sommets sont placés ici, à
 * chaque image, dans une géométrie comme celle des autres habitants. Ainsi aucun matériau
 * nouveau (rien à compiler), et la même lumière que tout le village.
 *
 * Le modèle : une matière par couleur, « …_glow » brille. Dans le jeu : debout en z, son
 * devant vers +y, comme les villageois (village/folk-models.ts).
 */
const GLOW = 2;

/** Un fondu entre deux gestes (s) */
const FADE = 0.2;

export class Puppet {
  readonly mesh: Mesh;
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private readonly skeleton: Skeleton;
  private readonly root: Object3D;
  /** Les sommets au repos, leurs os, leurs poids ; où chacun va dans la géométrie */
  private readonly rest: Float32Array;
  private readonly joints: Uint8Array;
  private readonly weights: Float32Array;
  private readonly corners: Uint16Array;
  private readonly placed: Float32Array;
  private readonly position: BufferAttribute;
  private playing = "";

  constructor(gltf: GLTF, material: Material) {
    this.root = SkeletonUtils.clone(gltf.scene);
    const pieces: SkinnedMesh[] = [];
    this.root.traverse((object) => {
      if ((object as SkinnedMesh).isSkinnedMesh) {
        pieces.push(object as SkinnedMesh);
      }
    });
    if (pieces.length === 0) {
      throw new Error("Pas de squelette dans ce modèle");
    }
    this.skeleton = pieces[0].skeleton;
    const rest: number[] = [];
    const joints: number[] = [];
    const weights: number[] = [];
    const corners: number[] = [];
    const colors: number[] = [];
    for (const { geometry, material: own } of pieces) {
      const { position, skinIndex, skinWeight } = geometry.attributes;
      const { color, name } = own as MeshStandardMaterial;
      // (les couleurs de l'île : telles qu'à l'écran)
      const shown = color.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
      const first = rest.length / 3;
      for (let i = 0; i < position.count; i++) {
        rest.push(position.getX(i), position.getY(i), position.getZ(i));
        for (let k = 0; k < 4; k++) {
          joints.push(skinIndex.getComponent(i, k));
          weights.push(skinWeight.getComponent(i, k));
        }
      }
      const { index } = geometry;
      const count = index?.count ?? position.count;
      const glow = name.endsWith("_glow") ? GLOW : 0;
      for (let i = 0; i < count; i++) {
        corners.push(first + (index ? index.getX(i) : i));
        colors.push(shown.r + glow, shown.g, shown.b);
      }
    }
    this.rest = new Float32Array(rest);
    this.joints = new Uint8Array(joints);
    this.weights = new Float32Array(weights);
    this.corners = new Uint16Array(corners);
    this.placed = new Float32Array(rest.length);
    this.position = new BufferAttribute(
      new Float32Array(corners.length * 3),
      3
    ).setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.position);
    geometry.setAttribute(
      "color",
      new BufferAttribute(new Float32Array(colors), 3)
    );
    this.mesh = new Mesh(geometry, material);
    // (ses bornes changent à chaque geste ; on le cache de loin)
    this.mesh.frustumCulled = false;
    this.mixer = new AnimationMixer(this.root);
    for (const clip of gltf.animations) {
      this.actions.set(clip.name, this.mixer.clipAction(clip));
    }
    this.pose();
  }

  get gestures(): readonly string[] {
    return [...this.actions.keys()];
  }

  /** La durée d'un geste (s) */
  length(name: string): number {
    return this.actions.get(name)?.getClip().duration ?? 0;
  }

  /**
   * Son geste, fondu depuis le précédent (rien, s'il le fait déjà) ; `speed` négative : à
   * l'envers ; `once` : une fois, puis il garde sa fin
   */
  play(name: string, speed = 1, once = false) {
    const next = this.actions.get(name);
    if (!next) {
      return;
    }
    if (name === this.playing) {
      next.timeScale = speed;
      return;
    }
    const last = this.actions.get(this.playing);
    this.playing = name;
    next.reset();
    next.setLoop(once ? LoopOnce : LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.timeScale = speed;
    next.time = speed < 0 ? next.getClip().duration : 0;
    next.play();
    if (last) {
      last.crossFadeTo(next, FADE, false);
    }
  }

  /** Une image : ses gestes avancent, ses sommets suivent ses os */
  step(dt: number) {
    this.mixer.update(dt);
    this.pose();
  }

  private pose() {
    this.root.updateMatrixWorld(true);
    this.skeleton.update();
    const bones = this.skeleton.boneMatrices!;
    const { rest, joints, weights, placed, corners } = this;
    for (let i = 0, j = 0; i < rest.length; i += 3, j += 4) {
      const [px, py, pz] = [rest[i], rest[i + 1], rest[i + 2]];
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = 0; k < 4; k++) {
        const w = weights[j + k];
        if (w === 0) {
          continue;
        }
        const m = joints[j + k] * 16;
        x +=
          w *
          (bones[m] * px +
            bones[m + 4] * py +
            bones[m + 8] * pz +
            bones[m + 12]);
        y +=
          w *
          (bones[m + 1] * px +
            bones[m + 5] * py +
            bones[m + 9] * pz +
            bones[m + 13]);
        z +=
          w *
          (bones[m + 2] * px +
            bones[m + 6] * py +
            bones[m + 10] * pz +
            bones[m + 14]);
      }
      // (debout en y, devant z → debout en z, devant y)
      placed[i] = -x;
      placed[i + 1] = z;
      placed[i + 2] = y;
    }
    const out = this.position.array as Float32Array;
    for (let i = 0, o = 0; i < corners.length; i++, o += 3) {
      const from = corners[i] * 3;
      out[o] = placed[from];
      out[o + 1] = placed[from + 1];
      out[o + 2] = placed[from + 2];
    }
    this.position.needsUpdate = true;
  }

  /** Où est cet os (repère du modèle dans le jeu) : les essais */
  boneAt(name: string): [number, number, number] | null {
    const bone = this.root.getObjectByName(name) as Bone | undefined;
    if (!bone) {
      return null;
    }
    const { elements: e } = bone.matrixWorld;
    return [-e[12], e[14], e[13]];
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.mesh.geometry.dispose();
    this.mesh.removeFromParent();
  }
}

const loader = new GLTFLoader();

/** Son modèle (assets/models) ; null : absent, il n'est pas montré */
export async function loadPuppet(
  file: string,
  material: Material
): Promise<Puppet | null> {
  try {
    return new Puppet(
      await loader.loadAsync(`assets/models/${file}.glb`),
      material
    );
  } catch (error) {
    console.error(error);
    return null;
  }
}
