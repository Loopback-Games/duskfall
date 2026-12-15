export const width = 9;
export const height = 17;
export const fallInterval = { initial: 900, minimum: 85 } as const;
const lockDelay = 460;
const resetLimit = 10;

type Point = { x: number; y: number };
export type Shape = { cells: Point[]; color: number; star: boolean };
export type Block = { color: number; star: boolean };
export type Action =
  "left" | "right" | "down" | "rotate" | "reverse" | "drop" | "hold";
export type Impact = {
  distance: number;
  color: number;
  rows: number[];
  beams: number[];
  cells: Point[];
  points: number;
};

// Each drawing starts at its bounding box origin. Cell zero carries the star through rotation.
function shape(color: number, ...rows: string[]): Shape {
  const cells = rows.flatMap((row, y) =>
    [...row].flatMap((mark, x) => (mark === "#" ? [{ x, y }] : [])),
  );
  return { cells, color, star: false };
}

const shapes = [
  shape(0, "###", ".#.", ".#."),
  shape(1, "##.", ".##"),
  shape(2, "#..", "###"),
  shape(3, "###"),
  shape(4, "##", "##"),
  shape(5, "#.#", "###"),
  shape(6, "##"),
  shape(2, "##", "#."),
  shape(0, "###"),
  shape(3, ".##", "##."),
  shape(4, "###", ".##"),
  shape(6, "..#", "###"),
];

export function extent(cells: Point[]) {
  let w = 0,
    h = 0;
  for (const { x, y } of cells) {
    w = Math.max(w, x + 1);
    h = Math.max(h, y + 1);
  }
  return { w, h };
}

function rotate(piece: Shape, clockwise: boolean): Shape {
  const { w, h } = extent(piece.cells);
  const cells = piece.cells.map(({ x, y }) =>
    clockwise ? { x: h - 1 - y, y: x } : { x: y, y: w - 1 - x },
  );
  return { ...piece, cells };
}

function opening() {
  const rows = [
    "5........",
    "55.....22",
    "155...662",
    "111...662",
    "0033.4444",
    "0033.1111",
  ];
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x): Block | null => {
      const mark = rows[y - height + rows.length]?.[x] ?? ".";
      return mark === "."
        ? null
        : { color: Number(mark), star: y === height - 3 && x === 1 };
    }),
  );
}

export class Game {
  board = opening();
  score = 0;
  lines = 0;
  over = false;
  active: Shape;
  x = 0;
  y = 0;
  held?: Shape;
  canHold = true;
  queue: Shape[] = [];
  impact: Impact | null = null;
  private bag: Shape[] = [];
  private count = 0;
  private gravity = 0;
  private grounded = 0;
  private resets = 0;
  private original: Shape;
  private random: () => number;

  constructor(random = Math.random) {
    this.random = random;
    this.bag = shapes.slice(0, 4);
    this.active = this.original = this.draw();
    this.spawn(this.active);
    this.y = 2;
    this.queue = [this.draw(), this.draw(), this.draw()];
  }

  get level() {
    return 1 + Math.floor(this.lines / 8);
  }
  get interval() {
    return Math.max(
      fallInterval.minimum,
      fallInterval.initial * 0.83 ** (this.level - 1),
    );
  }
  get landing() {
    let y = this.y;
    while (this.fits(this.x, y + 1, this.active)) y++;
    return y;
  }

  private draw(): Shape {
    if (!this.bag.length) {
      this.bag = [...shapes];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        const a = this.bag[i],
          b = this.bag[j];
        if (a && b) {
          this.bag[i] = b;
          this.bag[j] = a;
        }
      }
    }
    const next = this.bag.shift();
    if (!next) throw Error("Empty piece bag");
    this.count++;
    return { ...next, star: this.count % 5 === 0 };
  }

  private takeNext() {
    this.queue.push(this.draw());
    const next = this.queue.shift();
    if (!next) throw Error("Empty preview queue");
    return next;
  }

  private spawn(piece: Shape) {
    this.active = this.original = piece;
    this.x = Math.floor((width - extent(piece.cells).w) / 2);
    this.y = this.gravity = this.grounded = this.resets = 0;
    this.over = !this.fits(this.x, this.y, piece);
  }

  private fits(x: number, y: number, piece: Shape) {
    return piece.cells.every((p) => this.board[y + p.y]?.[x + p.x] === null);
  }

  act(action: Action, draggedCells = 0): boolean {
    if (this.over) return false;
    this.impact = null;
    if (action === "hold") {
      if (!this.canHold) return false;
      const next = this.held ?? this.takeNext();
      this.held = this.original;
      this.canHold = false;
      this.spawn(next);
      return true;
    }
    if (action === "drop") {
      const end = this.landing;
      const distance = end - this.y;
      // A flick starts as a soft drop. Its first cells already earned one point each.
      this.score += 2 * distance + draggedCells;
      this.y = end;
      this.lock(distance + draggedCells);
      return true;
    }
    if (action === "down") {
      if (!this.fits(this.x, this.y + 1, this.active)) return false;
      this.y++;
      this.score++;
      this.gravity = 0;
      return true;
    }
    const turn = action === "rotate" || action === "reverse";
    const piece = turn ? rotate(this.active, action === "rotate") : this.active;
    const offsets = turn ? [0, -1, 1, -2, 2] : [action === "left" ? -1 : 1];
    for (const dy of turn ? [0, -1, -2] : [0]) {
      // Kicking off the floor also buys time, even before the first grounded tick.
      if (dy < 0 && this.resets >= resetLimit) break;
      for (const dx of offsets) {
        if (!this.fits(this.x + dx, this.y + dy, piece)) continue;
        if ((this.grounded || dy < 0) && this.resets < resetLimit) {
          this.grounded = 0;
          this.resets++;
        }
        this.active = piece;
        this.x += dx;
        this.y += dy;
        return true;
      }
    }
    return false;
  }

  tick(ms: number) {
    this.impact = null;
    // A frame may straddle a gravity step or the start of the next piece.
    let remaining = ms;
    while (remaining > 0 && !this.over) {
      if (!this.fits(this.x, this.y + 1, this.active)) {
        const untilLock = lockDelay - this.grounded;
        if (remaining < untilLock) {
          this.grounded += remaining;
          return;
        }
        remaining -= untilLock;
        this.lock();
        continue;
      }
      const dt = Math.min(remaining, this.interval - this.gravity);
      this.gravity += dt;
      remaining -= dt;
      if (this.gravity >= this.interval) {
        this.y++;
        this.gravity = 0;
      }
    }
  }

  private lock(distance = 0) {
    const cells = this.active.cells.map((p) => ({
      x: this.x + p.x,
      y: this.y + p.y,
    }));
    cells.forEach(({ x, y }, i) => {
      const row = this.board[y];
      if (row)
        row[x] = {
          color: this.active.color,
          star: i === 0 && this.active.star,
        };
    });
    const rows: number[] = [];
    const columns = new Set<number>();
    this.board.forEach((row, y) => {
      if (row.every(Boolean)) {
        rows.push(y);
        row.forEach((block, x) => {
          if (block?.star) columns.add(x);
        });
      }
    });
    const points = this.level * (100 * rows.length ** 2 + 250 * columns.size);
    if (rows.length) {
      const rest = this.board.filter((_, y) => !rows.includes(y));
      for (const row of rest) for (const x of columns) row[x] = null;
      this.board = [
        ...rows.map(() => Array<Block | null>(width).fill(null)),
        ...rest,
      ];
      this.score += points;
      this.lines += rows.length;
    }
    this.impact = {
      cells,
      rows,
      beams: [...columns],
      points,
      distance,
      color: this.active.color,
    };
    this.canHold = true;
    this.spawn(this.takeNext());
  }
}
