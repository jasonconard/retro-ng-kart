import {
  BoxGeometry,
  BufferGeometry,
  Material,
  Mesh,
  PerspectiveCamera,
  Scene,
} from "three";
import {
  GLSLNodeBuilder,
  MeshBasicNodeMaterial,
  WGSLNodeBuilder,
  WebGPURenderer,
} from "three/webgpu";
import type { Node } from "three/webgpu";
import { ShaderBudget, shaderBudget } from "./tsl-budget";

/*
 * Tests only (never imported by the game: it pulls three/webgpu): a TSL graph turned
 * into GLSL (three's WebGL 2 backend) or WGSL (its WebGPU backend) without any GPU,
 * under vitest / jsdom. A WebGPURenderer is made but never initialised (no device, no
 * context): its node builder only needs to know the backend it writes for. What it
 * catches: the graph building (a wrong arity, a missing swizzle, a type the builder
 * can't convert, a node used in the wrong stage...), the functions and uniforms
 * really emitted, the bindings (textures, uniform buffers and their sizes). What it
 * can't: the driver's own compile (GLSL / WGSL validation, e.g. a type the builder
 * let through): only a real browser does (the island's experimental mode, step 2+).
 */

export type TslBackend = "glsl" | "wgsl";

export interface CompiledTsl {
  vertex: string;
  fragment: string;
  budget: ShaderBudget;
}

/** What the tests use of three's node builders (not in three's types) */
export interface BuilderLike {
  scene: Scene;
  camera: PerspectiveCamera;
  material: Material;
  vertexShader: string;
  fragmentShader: string;
  build(): void;
  buildAsync(pause: () => Promise<void>): Promise<unknown>;
  getBindings(): Parameters<typeof shaderBudget>[0];
}

/** A canvas good enough for a renderer that never draws */
function fakeCanvas(): HTMLCanvasElement {
  return {
    style: {},
    width: 1,
    height: 1,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getContext: () => null,
  } as unknown as HTMLCanvasElement;
}

/**
 * One renderer per backend, as the game has one: what its node system caches across
 * materials (a function's code built once) caught by the tests
 */
const renderers = new Map<TslBackend, WebGPURenderer>();

function fakeRenderer(backend: TslBackend): WebGPURenderer {
  const known = renderers.get(backend);
  if (known) {
    return known;
  }
  const renderer = new WebGPURenderer({
    canvas: fakeCanvas(),
    forceWebGL: backend === "glsl",
  });
  // (not initialised: no optional feature, no shared bind groups)
  const loose = renderer as unknown as Record<string, unknown>;
  loose["hasFeature"] = () => false;
  loose["_bindings"] = undefined;
  renderers.set(backend, renderer);
  return renderer;
}

/**
 * A basic node material's shaders with these nodes (its color, its position: the
 * vertex stage), written for a backend
 */
export function compileTsl(
  nodes: { color?: Node; position?: Node },
  backend: TslBackend = "glsl"
): CompiledTsl {
  const material = new MeshBasicNodeMaterial();
  if (nodes.color) {
    material.colorNode = nodes.color as never;
  }
  if (nodes.position) {
    material.positionNode = nodes.position as never;
  }
  return compileMaterial(material, new BoxGeometry(), backend);
}

/**
 * A whole material's shaders, written for a backend: a node material as it is, or a
 * classic one as WebGPURenderer converts it (its node slots copied:
 * NodeLibrary.fromMaterial), drawn on this geometry (its attributes)
 */
export function compileMaterial(
  material: Material,
  geometry: BufferGeometry = new BoxGeometry(),
  backend: TslBackend = "glsl"
): CompiledTsl {
  return compileObject(new Mesh(geometry, material), backend);
}

/** Three's own builder of a mesh's shaders, not run yet */
export function shaderBuilder(mesh: Mesh, backend: TslBackend): BuilderLike {
  const Builder = backend === "glsl" ? GLSLNodeBuilder : WGSLNodeBuilder;
  const builder = new Builder(
    mesh,
    fakeRenderer(backend)
  ) as unknown as BuilderLike;
  builder.scene = new Scene();
  builder.camera = new PerspectiveCamera();
  builder.material = mesh.material as Material;
  return builder;
}

/**
 * A mesh's material's shaders (an InstancedMesh: its instancing too), written for a
 * backend
 */
export function compileObject(
  mesh: Mesh,
  backend: TslBackend = "glsl"
): CompiledTsl {
  const builder = shaderBuilder(mesh, backend);
  builder.build();
  const bindings = builder.getBindings();
  return {
    vertex: builder.vertexShader,
    fragment: builder.fragmentShader,
    budget: shaderBudget(bindings),
  };
}
