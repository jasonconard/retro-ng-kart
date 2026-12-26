import {
  Bone,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Skeleton,
  SkinnedMesh,
  Texture,
} from "three";
import { flipWinding, mergeSkinned, mergeStatic } from "./kart3d-merge";

const toon = (color: number) => new MeshToonMaterial({ color });

function meshes(root: Group): Mesh[] {
  const found: Mesh[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh) {
      found.push(o as Mesh);
    }
  });
  return found;
}

describe("kart3d merge", () => {
  it("merges the still pieces alike but for their colour, their colour in their vertices", () => {
    const root = new Group();
    const body = new Group();
    root.add(body);
    const red = new Mesh(new BoxGeometry(1, 1, 1), toon(0xff_00_00));
    const blue = new Mesh(new BoxGeometry(1, 1, 1), toon(0x00_00_ff));
    blue.position.x = 3;
    body.add(red, blue);
    const made = mergeStatic(root, [body]);
    expect(made.length).toBe(1);
    expect(meshes(root)).toEqual(made);
    const merged = made[0];
    expect(merged.parent).toBe(body);
    expect((merged.material as MeshToonMaterial).vertexColors).toBe(true);
    const color = merged.geometry.getAttribute("color");
    const position = merged.geometry.getAttribute("position");
    // (36 vertices each: the red ones first, then the blue ones moved by 3)
    expect(position.count).toBe(72);
    expect(color.getX(0)).toBeCloseTo(1);
    expect(color.getZ(0)).toBeCloseTo(0);
    expect(color.getZ(71)).toBeCloseTo(1);
    expect(position.getX(71)).toBeGreaterThan(2);
  });

  it("keeps apart what moves on its own, what differs, what is hidden or textured", () => {
    const root = new Group();
    const body = new Group();
    const wheel = new Group();
    root.add(body, wheel);
    body.add(
      new Mesh(new BoxGeometry(), toon(0xff_00_00)),
      new Mesh(new BoxGeometry(), toon(0x00_ff_00))
    );
    wheel.add(
      new Mesh(new BoxGeometry(), toon(0xff_00_00)),
      new Mesh(new BoxGeometry(), toon(0x00_ff_00))
    );
    const glass = new Mesh(
      new BoxGeometry(),
      new MeshToonMaterial({ transparent: true, opacity: 0.5 })
    );
    const hidden = new Mesh(new BoxGeometry(), toon(0));
    hidden.visible = false;
    const flame = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    body.add(glass, hidden, flame);
    const made = mergeStatic(root, [body, wheel]);
    expect(made.map((m) => m.parent)).toEqual([body, wheel]);
    expect(glass.parent).toBe(body);
    expect(hidden.parent).toBe(body);
    expect(flame.parent).toBe(body);
  });

  it("never takes its anchor away, a piece holding others no more drawn", () => {
    const root = new Group();
    const steer = new Mesh(new BoxGeometry(), toon(0xff_00_00));
    steer.add(new Mesh(new BoxGeometry(), toon(0x00_ff_00)));
    root.add(steer);
    const made = mergeStatic(root, [steer]);
    expect(made.length).toBe(1);
    expect(steer.parent).toBe(root);
    expect((steer.material as MeshToonMaterial).visible).toBe(false);
    expect(made[0].parent).toBe(steer);
  });

  it("turns a mirrored piece's faces back out", () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3)
    );
    flipWinding(geometry);
    expect([...geometry.getAttribute("position").array]).toEqual([
      0, 0, 0, 0, 1, 0, 1, 0, 0,
    ]);
    const root = new Group();
    const wheel = new Group();
    const side = new Group();
    side.scale.x = -1;
    side.add(
      new Mesh(new BoxGeometry(), toon(0xff_00_00)),
      new Mesh(new BoxGeometry(), toon(0x00_ff_00))
    );
    wheel.add(side);
    root.add(wheel);
    const [merged] = mergeStatic(root, [wheel]);
    // (each face's normal still out of the box: the turn of its corners as before)
    const p = merged.geometry.getAttribute("position");
    const n = merged.geometry.getAttribute("normal");
    for (let v = 0; v < 12; v += 3) {
      const ax = p.getX(v + 1) - p.getX(v);
      const ay = p.getY(v + 1) - p.getY(v);
      const az = p.getZ(v + 1) - p.getZ(v);
      const bx = p.getX(v + 2) - p.getX(v);
      const by = p.getY(v + 2) - p.getY(v);
      const bz = p.getZ(v + 2) - p.getZ(v);
      const cross = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const dot =
        cross[0] * n.getX(v) + cross[1] * n.getY(v) + cross[2] * n.getZ(v);
      expect(dot).toBeGreaterThan(0);
    }
  });

  function pilot() {
    const root = new Group();
    const bones = [new Bone(), new Bone()];
    bones[0].add(bones[1]);
    const skeleton = new Skeleton(bones);
    const piece = (color: number, gradientMap: Texture | null = null) => {
      const geometry = new BoxGeometry();
      const count = geometry.getAttribute("position").count;
      geometry.setAttribute(
        "skinIndex",
        new BufferAttribute(new Uint16Array(count * 4), 4)
      );
      geometry.setAttribute(
        "skinWeight",
        new BufferAttribute(new Float32Array(count * 4).fill(0.25), 4)
      );
      const mesh = new SkinnedMesh(
        geometry,
        new MeshToonMaterial({ color, gradientMap })
      );
      mesh.bind(new Skeleton(skeleton.bones), mesh.bindMatrix);
      return mesh;
    };
    root.add(bones[0]);
    return { root, bones, piece };
  }

  it("merges a pilot's skinned pieces onto one skeleton", () => {
    const { root, bones, piece } = pilot();
    root.add(piece(0xff_00_00), piece(0x00_ff_00), piece(0x00_00_ff));
    const made = mergeSkinned(root);
    expect(made.length).toBe(1);
    expect(meshes(root)).toEqual(made);
    expect(made[0].skeleton.bones).toEqual(bones);
    expect(made[0].geometry.getAttribute("skinWeight")).toBeTruthy();
  });

  it("keeps every look of a pilot in the scene: its cloth, and its metals too", () => {
    const { root, piece } = pilot();
    const metal = new Texture();
    root.add(
      piece(0xff_00_00),
      piece(0x00_ff_00),
      piece(0xc0_c0_c0, metal),
      piece(0xff_d0_00, metal)
    );
    const made = mergeSkinned(root);
    expect(made.length).toBe(2);
    expect(made.every((mesh) => mesh.parent === root)).toBe(true);
    expect(meshes(root)).toEqual(made);
  });
});
