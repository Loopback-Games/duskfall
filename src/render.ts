import {
  extent,
  height,
  width,
  type Game,
  type Shape,
  type Impact,
} from "./game.js";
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

function tile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: number,
  star: boolean,
  ghost = false,
) {
  const [face, top, edge, base] = colors[color] ?? colors[0];
  const s = Math.round(size) - 1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  const unit = Math.max(1, Math.round(s / 12));
  const square = (inset: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(inset, inset, s - inset * 2, s - inset * 2);
  };
  if (ghost) {
    square(0, face + "96");
    square(unit * 0.64, "#172944");
  } else {
    square(0, base);
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, s, unit);
    ctx.fillRect(0, unit, unit, s - unit * 2);
    ctx.fillStyle = edge;
    ctx.fillRect(s - unit, unit, unit, s - unit * 2);
    square(unit, face);
    ctx.fillStyle = edge;
    ctx.fillRect(unit, s - unit * 2, s - unit * 2, unit);
    ctx.fillStyle = "#ffffff97";
    ctx.fillRect(unit, unit, 2 * unit, unit);
    ctx.fillRect(unit, 2 * unit, unit, unit);
    if (star) {
      ctx.translate(s / 2, s / 2);
      ctx.scale(s / 14, s / 14);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 5 : 2;
        ctx.lineTo(
          Math.cos((i * Math.PI) / 4) * r,
          Math.sin((i * Math.PI) / 4) * r,
        );
      }
      ctx.closePath();
      ctx.strokeStyle = "#582349";
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.fillStyle = "#ffffc2";
      ctx.fill();
    }
  }
  ctx.restore();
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
  private flash?: { impact: Impact; start: number };
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = context(canvas);
  }

  hit(impact: Impact) {
    this.flash = { impact, start: performance.now() };
  }
  get busy() {
    return !!this.flash;
  }

  draw(game: Game, now: number) {
    const ctx = this.ctx;
    const w = ctx.canvas.width,
      h = ctx.canvas.height;
    const s = w / width;
    ctx.clearRect(0, 0, w, h);
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#141131");
    gradient.addColorStop(1, "#1c1539");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#a897f01a";
    const line = Math.max(1, Math.round(s / 35));
    for (let i = 1; i < width; i++) ctx.fillRect(Math.round(i * s), 0, line, h);
    for (let i = 1; i < height; i++)
      ctx.fillRect(0, Math.round(i * s), w, line);
    game.board.forEach((row, y) =>
      row.forEach((block, x) => {
        if (block) tile(ctx, x * s, y * s, s, block.color, block.star);
      }),
    );
    if (!game.over) {
      const { cells, color, star } = game.active;
      const end = game.landing;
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
      delete this.flash;
      return;
    }
    ctx.save();
    ctx.fillStyle = "#fffbb9";
    ctx.globalAlpha = Math.max(0, 0.65 - t * 1.8);
    for (const x of impact.beams) ctx.fillRect(x * s, 0, s, h);
    for (const y of impact.rows) ctx.fillRect(0, y * s, w, s);
    if (!impact.points)
      for (const p of impact.cells) ctx.fillRect(p.x * s, p.y * s, s, s);
    if (impact.points) {
      ctx.globalAlpha = Math.min(1, 3 * (1 - t));
      if (!this.reduced.matches) {
        for (const y of impact.rows) {
          for (let i = 0; i < 36; i++) {
            ctx.fillStyle = colors[i % colors.length]?.[1] ?? "#fff";
            ctx.fillRect(
              s * (i / 4 + t * Math.sin(i * 2) * 2),
              s * (y - 7 * t * (0.5 + 0.5 * Math.cos(i * 19)) + 5 * t * t),
              s * 0.16,
              s * 0.16,
            );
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
