import {
  extent,
  height,
  width,
  type Game,
  type Shape,
  type Impact,
} from "./game.js";
import type { World } from "./scenery.js";
import { context } from "./pixels.js";

const colors = [
  ["#60e4ee", "#a7fffc", "#2bbccd", "#16769d"],
  ["#ff709d", "#ffb6cd", "#ea497e", "#aa3059"],
  ["#ffb24c", "#ffdf8b", "#ee8138", "#b65039"],
  ["#bf86ff", "#e5beff", "#9d5ae5", "#6435ad"],
  ["#67dc9a", "#bbffa1", "#36ba84", "#257674"],
  ["#778bff", "#b4caff", "#5660df", "#393b9b"],
  ["#ffda5c", "#fff5a3", "#ffad33", "#cc692d"],
] as const;

export function resize(
  canvas: HTMLCanvasElement,
  scale = Math.min(2, devicePixelRatio),
) {
  const box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * scale));
  canvas.height = Math.max(1, Math.round(box.height * scale));
}

// Bake the facets and highlights once at a fixed pixel-art resolution.
const unit = 24;
const sprites = document.createElement("canvas");
sprites.width = unit * colors.length;
sprites.height = unit * 3;
const brush = context(sprites);
colors.forEach(([face, top, edge, base], index) => {
  brush.save();
  brush.translate(index * unit, 0);
  function rect(x: number, y: number, w: number, h: number, color: string) {
    brush.fillStyle = color;
    brush.fillRect(x, y, w, h);
  }
  for (const row of [0, 1]) {
    brush.save();
    brush.translate(0, row * unit);
    rect(1, 0, 21, 23, base);
    rect(0, 1, 23, 21, base);
    rect(1, 0, 21, 20, top);
    rect(0, 1, 22, 19, top);
    rect(2, 2, 21, 19, edge);
    rect(2, 2, 19, 16, face);
    rect(3, 18, 17, 1, face);
    rect(2, 2, 19, 7, "#ffffff29");
    rect(2, 9, 13, 2, "#ffffff19");
    rect(2, 11, 7, 2, "#ffffff19");
    rect(3, 2, 6, 1, "#ffffffcb");
    rect(2, 3, 2, 3, "#ffffffcb");
    rect(20, 17, 2, 2, "#ffffff50");
    if (row === 1) {
      // A high-contrast four-point star stays readable in the smaller previews.
      const rays = [10, 10, 8, 6, 5, 4, 3, 3, 2, 2, 1];
      for (const [i, half] of rays.entries()) {
        for (const y of [11 - i, 11 + i]) {
          rect(11 - half, y, 2 * half + 1, 1, "#481e50");
          if (half > 1) rect(13 - half, y, 2 * half - 3, 1, "#fff69b");
        }
      }
      rect(10, 8, 3, 7, "#fff");
      rect(8, 10, 7, 3, "#fff");
    }
    brush.restore();
  }
  brush.translate(0, unit * 2);
  rect(0, 0, 23, 23, face + "25");
  for (const offset of [0, 21]) {
    rect(0, offset, 23, 2, face + "a0");
    rect(offset, 0, 2, 23, face + "a0");
    for (const start of [0, 18]) {
      rect(offset, start, 2, 5, top);
      rect(start, offset, 5, 2, top);
    }
  }
  brush.restore();
});

function tile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: number,
  star: boolean,
  ghost = false,
) {
  const row = ghost ? 2 : star ? 1 : 0;
  ctx.drawImage(
    sprites,
    color * unit,
    row * unit,
    unit,
    unit,
    Math.round(x),
    Math.round(y),
    size,
    size,
  );
}

export function preview(
  canvas: HTMLCanvasElement,
  pieces: Shape[],
  dim = false,
) {
  const ctx = context(canvas);
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = dim ? 0.45 : 1;
  if (!pieces.length) {
    ctx.fillStyle = "#665584";
    ctx.fillRect(w * 0.42, h * 0.46, w * 0.16, h * 0.08);
  }
  const slot = h / pieces.length;
  const size = Math.floor(Math.min(w * 0.215, slot * 0.32));
  pieces.forEach(({ cells, star, color }, i) => {
    const box = extent(cells);
    cells.forEach((p, j) =>
      tile(
        ctx,
        (w - box.w * size) / 2 + p.x * size,
        (slot - box.h * size) / 2 + slot * i + p.y * size,
        size,
        color,
        j === 0 && star,
      ),
    );
  });
  ctx.globalAlpha = 1;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private stack: CanvasRenderingContext2D;
  private settled?: Game;
  private tint = "#703e83";
  private flash?: { impact: Impact; start: number };
  private reduced: MediaQueryList;
  constructor(
    canvas: HTMLCanvasElement,
    stack: HTMLCanvasElement,
    motion: MediaQueryList,
  ) {
    this.reduced = motion;
    this.ctx = context(canvas);
    this.stack = context(stack);
  }

  layout(world: World) {
    const canvas = this.ctx.canvas;
    const size = Math.max(
      1,
      Math.round(
        (canvas.getBoundingClientRect().width / width) *
          Math.min(2, devicePixelRatio),
      ),
    );
    for (const layer of [canvas, this.stack.canvas]) {
      layer.width = size * width;
      layer.height = size * height;
    }
    this.ctx.imageSmoothingEnabled = this.stack.imageSmoothingEnabled = false;
    this.tint = world.ridges[2];
    delete this.settled;
  }
  hit(impact: Impact) {
    delete this.settled;
    this.flash = { impact, start: performance.now() };
  }
  get busy() {
    return !!this.flash;
  }
  clearEffects() {
    delete this.flash;
  }

  private paintStack(game: Game) {
    const ctx = this.stack;
    const w = ctx.canvas.width,
      h = ctx.canvas.height;
    const s = w / width;

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#0e102a");
    gradient.addColorStop(1, "#181433");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.5, h, 0, w * 0.5, h, h * 0.88);
    glow.addColorStop(0, this.tint + "68");
    glow.addColorStop(1, this.tint + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#a897f01c";
    const line = Math.max(1, Math.round(s / 35));
    for (let i = 1; i < width; i++) ctx.fillRect(Math.round(i * s), 0, line, h);
    for (let i = 1; i < height; i++)
      ctx.fillRect(0, Math.round(i * s), w, line);
    game.board.forEach((row, y) =>
      row.forEach((block, x) => {
        if (block) tile(ctx, x * s, y * s, s, block.color, block.star);
      }),
    );
    this.settled = game;
  }

  draw(game: Game, now: number) {
    if (this.settled !== game) this.paintStack(game);
    const ctx = this.ctx;
    const { width: w, height: h } = ctx.canvas;
    const s = w / width;
    ctx.clearRect(0, 0, w, h);
    if (!game.over) {
      const { cells, color, star } = game.active;
      const end = game.landing;
      const face = colors[color]?.[0] ?? "#fff";
      const box = extent(cells);
      const cx = (game.x + box.w / 2) * s,
        cy = (game.y + box.h / 2) * s;
      const halo = ctx.createRadialGradient(cx, cy, s * 0.4, cx, cy, s * 2.9);
      halo.addColorStop(0, face + "44");
      halo.addColorStop(1, face + "00");
      ctx.fillStyle = halo;
      ctx.fillRect(cx - s * 3, cy - s * 3, s * 6, s * 6);
      if (end !== game.y)
        for (const p of cells)
          tile(ctx, (game.x + p.x) * s, (end + p.y) * s, s, color, false, true);
      for (const [i, p] of cells.entries())
        tile(
          ctx,
          (game.x + p.x) * s,
          (game.y + p.y) * s,
          s,
          color,
          star && i === 0,
        );
    }
    if (!this.flash) return;
    const { impact, start } = this.flash;
    const t = Math.max(0, (now - start) / (impact.points ? 620 : 150));
    if (t >= 1) {
      this.clearEffects();
      return;
    }
    ctx.save();
    const fade = Math.min(1, Math.max(0, 1 - (now - start) / 180));
    if (fade > 0 && impact.distance > 1 && !this.reduced.matches) {
      ctx.globalAlpha = fade;
      const color = colors[impact.color]?.[0] ?? "#fff";
      for (const { x, y } of impact.cells) {
        if (impact.cells.some((p) => p.x === x && p.y < y)) continue;
        const to = (y + 1) * s,
          from = to - impact.distance * s * fade;
        const trail = ctx.createLinearGradient(0, from, 0, to);
        trail.addColorStop(0, color + "00");
        trail.addColorStop(1, color + "85");
        ctx.fillStyle = trail;
        ctx.fillRect(x * s, from, s, to - from);
      }
    }
    ctx.globalAlpha = Math.max(0, 0.75 - t * 2);
    for (const scale of [1, 0.55, 0.15]) {
      ctx.fillStyle =
        scale === 1 ? "#ffbd52" : scale > 0.2 ? "#fff587" : "#ffffff";
      const inset = (1 - scale) * 0.5;
      for (const x of impact.beams)
        ctx.fillRect((x + inset) * s, 0, scale * s, h);
      for (const y of impact.rows)
        ctx.fillRect(0, (y + inset) * s, w, scale * s);
    }
    if (!impact.points)
      for (const p of impact.cells) ctx.fillRect(p.x * s, p.y * s, s, s);
    if (impact.points) {
      ctx.globalAlpha = Math.min(1, 3 * (1 - t));
      if (!this.reduced.matches) {
        for (const y of impact.rows) {
          for (let i = 0; i < 24; i++) {
            ctx.fillStyle = colors[i % colors.length]?.[1] ?? "#fff";
            const seed = y * 31 + i;
            const px = Math.round(
              s * (((i + 0.5) * width) / 24 + t * Math.sin(seed * 2) * 1.8),
            );
            const py = Math.round(
              s *
                (y +
                  0.5 -
                  9 * t * (0.6 + 0.4 * Math.cos(seed * 2.4)) +
                  7 * t * t),
            );
            const r = Math.max(1, Math.round(s * (1 - t) * 0.11));
            ctx.fillRect(px - r, py - r, r * 2, r * 2);
            if (i % 4 === 0) {
              ctx.fillRect(px - r * 2, py, r * 5, r);
              ctx.fillRect(px, py - r * 2, r, r * 5);
            }
          }
        }
      }
      ctx.textAlign = "center";
      ctx.font = "bold " + Math.round(0.8 * s) + "px monospace";
      const y = s * (8 - (this.reduced.matches ? 0 : t * 2));
      ctx.strokeStyle = "#281033";
      ctx.lineWidth = s * 0.16;
      ctx.strokeText("+" + impact.points, w / 2, y);
      ctx.fillStyle = "#fff5bc";
      ctx.fillText("+" + impact.points, w / 2, y);
    }
    ctx.restore();
  }
}
