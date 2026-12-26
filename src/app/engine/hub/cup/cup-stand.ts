import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
} from "three";
import type { Racer } from "../../models/racer";
import { LowPolyBuilder } from "../../world/lowpoly";
import { forwardOf } from "../challenges/challenge-courses";
import { Solids } from "../eastcoast/solids";
import type { FixedCaster } from "../hub-shadows";
import { CUP_ORGANISER } from "./cup-hosts";
import { trackName } from "./custom-cup";
import type { CupNews } from "./custom-cup.service";

/**
 * Le grand tableau de l'organisateur (cup-hosts.ts), derrière lui : la dernière coupe
 * composée, ses courses, la place du joueur. Un modèle au matériau des habitants, et une
 * ardoise peinte sur une toile, redessinée seulement quand la coupe change.
 */

/** Derrière l'organisateur et à côté (px) : sa bulle ne cache pas l'ardoise */
const BEHIND = 13;
const ASIDE = 25;
const SEEN = 1800;
/** L'ardoise : sa largeur, sa hauteur, son bas au-dessus du sol (px) */
const SLATE = { wide: 30, tall: 17, low: 15 };
const CANVAS = { width: 768, height: 435 };

const [fx, fy] = forwardOf(CUP_ORGANISER.rotation);
/** Le milieu du tableau, et la direction de sa largeur (px de la carte) */
export const CUP_STAND = {
  x: CUP_ORGANISER.x - fx * BEHIND + fy * ASIDE,
  y: CUP_ORGANISER.y - fy * BEHIND - fx * ASIDE,
  wide: SLATE.wide + 5,
};

const half = CUP_STAND.wide / 2;
const solids = new Solids(
  [
    {
      a: [CUP_STAND.x + fy * half, CUP_STAND.y - fx * half],
      b: [CUP_STAND.x - fy * half, CUP_STAND.y + fx * half],
      half: 1.5,
      over: Infinity,
    },
  ],
  []
);

export const cupStandBlocks = (racer: Racer, x: number, y: number): boolean =>
  solids.blocks(racer, x, y);

/** Le bois, le fronton doré, le damier ; dans son repère : +y vers la place */
function standModel(b: LowPolyBuilder) {
  const { wide, tall, low } = SLATE;
  const top = low + tall;
  for (const s of [-1, 1]) {
    const x = s * (wide / 2 + 1.2);
    b.box([x, 0, -4], 2, 2, top + 9, 0, "#7a4a26", true);
    b.pyramid([x, 0, top + 5], 3, 3, 0, "#ffc83d");
    b.box([x, 0, -1], 4.4, 5, 2.4, 0, "#8d8577", true);
  }
  b.box([0, -0.4, low - 1.2], wide + 3, 1.4, tall + 2.4, 0, "#5b3216", true);
  b.box([0, 0, top + 1.2], wide + 5, 2.4, 2.2, 0, "#c0392b", true);
  const squares = 14;
  const step = (wide + 4) / squares;
  for (let k = 0; k < squares; k++) {
    for (const row of [0, 1]) {
      const x = -(wide + 4) / 2 + (k + 0.5) * step;
      const color = (k + row) % 2 === 0 ? "#f4efe2" : "#22242e";
      b.box([x, 0, top + 3.4 + row * 1.3], step, 1.2, 1.3, 0, color, true);
    }
  }
}

/** Ce qui est écrit sur l'ardoise */
function chalk(
  context: CanvasRenderingContext2D,
  news: CupNews | null,
  english: boolean
) {
  const { width, height } = CANVAS;
  const fit = (text: string, size: number, room: number, style = "") => {
    do {
      context.font = `${style} ${size}px "Exo 2", sans-serif`;
      size -= 2;
    } while (context.measureText(text).width > room && size > 14);
  };
  context.fillStyle = "#1d3a36";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#ffc83d";
  context.lineWidth = 6;
  context.strokeRect(12, 12, width - 24, height - 24);
  context.textBaseline = "middle";
  context.textAlign = "center";
  context.fillStyle = "#9fe8d8";
  const eyebrow = english ? "LAST CUP" : "DERNIÈRE COUPE";
  const inviting = english ? "YOUR OWN CUP" : "LA COUPE À COMPOSER";
  fit(news ? eyebrow : inviting, 30, width - 80, "800");
  context.fillText(news ? eyebrow : inviting, width / 2, 50);
  context.fillStyle = "#ffd257";
  const title = news?.name ?? (english ? "Build it here!" : "Compose-la ici !");
  fit(title, news ? 56 : 76, width - 80, "italic 900");
  context.fillText(title, width / 2, news ? 104 : 190);
  context.fillStyle = "#f4efe2";
  if (!news) {
    const line = english
      ? "2 to 8 races, your rules"
      : "2 à 8 courses, tes règles";
    fit(line, 40, width - 80, "700");
    context.fillText(line, width / 2, 300);
    return;
  }
  const placed = news.place > 0;
  const room = placed ? 520 : width - 80;
  const columns = news.races.length > 4 ? 2 : 1;
  const rows = Math.ceil(news.races.length / columns);
  const step = 256 / Math.max(4, rows);
  context.textAlign = "left";
  for (const [k, id] of news.races.entries()) {
    const text = `${k + 1}. ${trackName(id)}`;
    fit(text, 34, room / columns - 16, "700");
    context.fillText(
      text,
      44 + Math.floor(k / rows) * (room / columns),
      172 + (k % rows) * step
    );
  }
  if (placed) {
    context.textAlign = "center";
    context.fillStyle = "#ffd257";
    context.font = 'italic 900 110px "Exo 2", sans-serif';
    context.fillText(String(news.place), 650, 250);
    context.font = '700 28px "Exo 2", sans-serif';
    context.fillText("PLACE", 650, 330);
  }
}

export class CupStand {
  private readonly root = new Object3D();
  private readonly board: Mesh;
  private readonly slate: Mesh;
  private readonly canvas = document.createElement("canvas");
  private readonly texture: CanvasTexture;
  private placed = false;
  private written: CupNews | null | undefined;
  private english = false;
  /** Donnés par l'île : la dernière coupe, la langue */
  news: () => CupNews | null = () => null;
  inEnglish: () => boolean = () => false;

  constructor(
    parent: Object3D,
    material: MeshBasicMaterial,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    const b = new LowPolyBuilder(() => 0, 23);
    b.albedo = true;
    standModel(b);
    this.board = b.mesh() ?? new Mesh();
    (this.board.material as MeshBasicMaterial).dispose?.();
    this.board.material = material;
    this.canvas.width = CANVAS.width;
    this.canvas.height = CANVAS.height;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.anisotropy = 4;
    const geometry = new PlaneGeometry(SLATE.wide, SLATE.tall);
    // (debout, tournée vers +y)
    geometry.rotateX(Math.PI / 2);
    geometry.rotateZ(Math.PI);
    this.slate = new Mesh(
      geometry,
      new MeshBasicMaterial({ map: this.texture, fog: true })
    );
    this.slate.position.set(0, 0.45, SLATE.low + SLATE.tall / 2);
    this.root.name = "tableau-coupes";
    this.root.add(this.board, this.slate);
    this.root.position.set(CUP_STAND.x, -CUP_STAND.y, 0);
    this.root.rotation.z = this.turn;
    this.root.visible = false;
    parent.add(this.root);
    this.write(null);
  }

  private readonly turn = Math.PI + (CUP_ORGANISER.rotation * Math.PI) / 180;

  shadowCaster(): FixedCaster {
    const { x, y } = CUP_STAND;
    const { geometry } = this.board;
    return { geometry, x, y, rotation: this.turn, scale: 1 };
  }

  private write(news: CupNews | null) {
    this.written = news;
    this.english = this.inEnglish();
    const context = this.canvas.getContext("2d");
    if (context) {
      chalk(context, news, this.english);
      this.texture.needsUpdate = true;
    }
  }

  update(kartX: number, kartY: number) {
    const { x, y } = CUP_STAND;
    const near = Math.hypot(x - kartX, y - kartY) < SEEN;
    if (near && !this.placed && this.loaded(x, y)) {
      this.root.position.z = this.heightAt(x, y);
      this.placed = true;
    }
    this.root.visible = near && this.placed;
    if (!this.root.visible) {
      return;
    }
    const news = this.news();
    if (news !== this.written || this.english !== this.inEnglish()) {
      this.write(news);
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.board.geometry.dispose();
    this.slate.geometry.dispose();
    (this.slate.material as MeshBasicMaterial).dispose();
    this.texture.dispose();
  }
}
