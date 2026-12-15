import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, width, height } from "../dist/game.js";
import { musicTempo } from "../dist/audio.js";

const fresh = () => new Game(() => 0.42);

for (const [theme, base] of Object.entries({
  sunset: 92,
  aurora: 72,
  orbit: 112,
})) {
  test(
    theme + " music speeds up with gravity until both reach their cap",
    () => {
      const game = fresh();
      let tempo = musicTempo(theme, game.interval);
      assert.equal(tempo, base);
      for (let lines = 1; lines <= 120; lines++) {
        const before = game.interval;
        game.lines = lines;
        const next = musicTempo(theme, game.interval);
        if (game.interval < before)
          assert.ok(next > tempo, "level " + game.level);
        else assert.equal(next, tempo);
        tempo = next;
      }
      assert.equal(tempo, base * 1.5);
    },
  );
}

test("the opening drop scores three rows and a star beam exactly once", () => {
  const game = fresh();
  const distance = game.landing - game.y;

  game.act("drop");

  assert.deepEqual(game.impact.rows, [14, 15, 16]);
  assert.deepEqual(game.impact.beams, [1]);
  assert.equal(game.lines, 3);
  assert.equal(game.score, 900 + 250 + distance * 2);
  assert.ok(game.board.every((row) => row[1] === null));
  assert.equal(game.board.length, height);
  assert.equal(game.board.flat().filter(Boolean).length, 9);
  game.tick(1);
  assert.equal(game.impact, null);
});

test("holding restores the starting orientation and is limited to one swap per piece", () => {
  const game = fresh();
  const first = game.active;
  game.act("rotate");
  game.act("hold");
  assert.equal(game.held, first);
  assert.equal(game.act("hold"), false);
  game.act("drop");
  const second = game.active;
  const queue = [...game.queue];

  game.act("hold");

  assert.equal(game.active, first);
  assert.equal(game.held, second);
  assert.deepEqual(game.queue, queue);
});

test("movement at a wall stops and rotation stays in bounds", () => {
  const game = fresh();
  for (let i = 0; i < width; i++) game.act("left");
  assert.equal(game.act("left"), false);
  const cells = game.active.cells;

  game.act("rotate");
  game.act("reverse");

  assert.deepEqual(game.active.cells, cells);
  assert.equal(game.x, 0);
  assert.ok(game.landing < height);
});

test("a narrow piece kicks inward when turned at the right wall", () => {
  const game = fresh();
  game.act("drop");
  game.act("rotate");
  for (let i = 0; i < width; i++) game.act("right");
  assert.equal(game.x, width - 2);
  assert.ok(game.act("rotate"));
  assert.equal(game.x, width - 3);
});

test("gravity and the half-second landing grace period work across frame rates", () => {
  const a = fresh(),
    b = fresh();
  const duration = a.interval * (a.landing - a.y) + 459;
  a.tick(duration);
  for (let i = 0; i < duration; i += 10) b.tick(Math.min(10, duration - i));
  assert.equal(a.y, a.landing);
  assert.equal(a.y, b.y);
  assert.equal(a.lines, 0);

  a.tick(1);
  b.tick(1);

  assert.equal(a.lines, 3);
  assert.equal(a.score, 1150);
  assert.deepEqual(a.board, b.board);
});

test("a single ordinary row clears without a beam and advances the level at eight lines", () => {
  const game = fresh();
  game.lines = 7;
  game.board.forEach((row) => row.fill(null));
  game.board.at(-1).fill({ star: false, color: 1 });
  game.board.at(-1)[4] = null;
  const speed = game.interval;

  game.act("drop");

  assert.equal(game.impact.points, 100);
  assert.equal(game.level, 2);
  assert.ok(game.interval < speed);
  assert.equal(game.board.flat().filter(Boolean).length, 4);
});

test("the next piece receives the leftover time when a frame crosses a lock", () => {
  const a = fresh(),
    b = fresh();
  for (const game of [a, b]) {
    game.tick(game.interval * (game.landing - game.y));
  }
  a.tick(400);
  a.tick(100);
  b.tick(460);
  b.tick(40);
  for (const game of [a, b]) game.tick(860);

  assert.equal(a.y, 1);
  assert.equal(a.y, b.y);
});

test("repeated floor rotations cannot keep a piece airborne indefinitely", () => {
  const game = fresh();
  for (let i = 0; i < 3; i++) game.act("drop");
  game.board.forEach((row) => row.fill(null));
  game.tick(game.interval * game.landing);
  const bar = game.active;
  for (let i = 0; i < 15 && !game.impact; i++) {
    game.act("rotate");
    game.act("reverse");
    game.tick(2 * game.interval);
  }
  assert.equal(game.board.flat().filter(Boolean).length, bar.cells.length);
});

test("stacking to the top ends the game and freezes input and scoring", () => {
  const game = fresh();
  for (let i = 0; i < height * 2 && !game.over; i++) game.act("drop");
  assert.equal(game.over, true);
  const score = game.score;
  const board = structuredClone(game.board);
  game.tick(10000);
  assert.equal(game.act("hold"), false);
  assert.equal(game.act("drop"), false);
  assert.equal(game.score, score);
  assert.deepEqual(game.board, board);
});
