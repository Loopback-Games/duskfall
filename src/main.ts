import { Game, width, type Action } from "./game.js";
import { paintScene, shimmer, worlds } from "./scenery.js";
import { context, icon, lettering, logo } from "./pixels.js";
import { preview, Renderer, resize } from "./render.js";
import { Audio } from "./audio.js";

function element<T extends HTMLElement>(id: string, type: { new (): T }) {
  const node = document.getElementById(id);
  if (!(node instanceof type)) throw Error("Missing " + id);
  return node;
}
const field = (id: string) => element(id, HTMLElement);
const canvas = (id: string) => element(id, HTMLCanvasElement);
const button = (id: string) => element(id, HTMLButtonElement);
const board = canvas("board"),
  next = canvas("next"),
  held = canvas("held");
const scene = canvas("scene"),
  lights = canvas("lights");
const instructions = element("instructions", HTMLDialogElement);
const themes = element("themes", HTMLDialogElement);
const renderer = new Renderer(board);
const audio = new Audio();
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const notice = field("notice");

function read(key: string) {
  try {
    return localStorage.getItem("duskfall." + key);
  } catch {
    return null;
  }
}
function save(key: string, value: number | boolean) {
  try {
    localStorage.setItem("duskfall." + key, String(value));
  } catch {
    /* Private browsing can disable storage. */
  }
}
let best = Number(read("best"));
if (!Number.isSafeInteger(best) || best < 0) best = 0;
let theme = Number(read("theme"));
if (!Number.isInteger(theme) || !worlds[theme]) theme = 0;
audio.music = read("music") !== "false";
audio.effects = read("effects") !== "false";
let game = new Game();
let mode: "ready" | "playing" | "paused" | "over" = "ready";
let dirty = true;

function updateStats() {
  if (game.score > best) {
    best = game.score;
    save("best", best);
  }
  for (const [id, n] of Object.entries({
    score: game.score,
    best,
    level: game.level,
    lines: game.lines,
  })) {
    lettering(
      field(id),
      String(n).padStart(id === "score" || id === "best" ? 6 : 2, "0"),
    );
  }
  preview(next, game.queue);
  preview(held, game.held ? [game.held] : [], !game.canHold);
}
function layout() {
  const world = worlds[theme] ?? worlds[0];
  document.documentElement.style.setProperty("--accent", world.accent);
  field("world").textContent = world.name;
  logo(canvas("title"), world.accent);
  for (const node of document.querySelectorAll<HTMLCanvasElement>(
    "[data-icon]",
  ))
    icon(node, world.accent);
  for (const item of [board, next, held]) resize(item);
  resize(scene, Math.max(0.36, Math.min(0.7, 390 / innerHeight)));
  lights.width = scene.width;
  lights.height = scene.height;
  paintScene(
    context(scene),
    world,
    board.getBoundingClientRect().top / innerHeight,
  );
  shimmer(context(lights), world, 0);
  dirty = true;
  updateStats();
}

let repeating: { action: Action; next: number; source: string } | undefined;
function state(value: typeof mode) {
  mode = value;
  repeating = undefined;
  const playing = mode === "playing";
  field("overlay").hidden = playing;
  button("pause").hidden = !playing;
  field("message").hidden = mode === "ready" || playing;
  field("prompt").hidden = mode !== "ready";
  lettering(field("message"), mode === "over" ? "Game over" : "Paused");
  lettering(
    field("play-label"),
    mode === "over" ? "Retry" : mode === "paused" ? "Resume" : "Play",
  );
  audio.volume(playing);
  if (playing) {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    audio.play("start");
  } else if (mode === "over") {
    audio.play("over");
    notice.textContent = "Game over. Score " + game.score;
  } else if (mode === "paused") notice.textContent = "Paused";
  dirty = true;
}

function start() {
  if (mode === "playing") return;
  audio.unlock();
  if (mode === "over") {
    game = new Game();
    updateStats();
  }
  state("playing");
  notice.textContent = "Playing";
}
function pause() {
  if (mode === "playing") state("paused");
}
function modal(dialog: HTMLDialogElement) {
  pause();
  dialog.showModal();
}
button("play").onclick = start;
button("pause").onclick = pause;
button("help").onclick = () => modal(instructions);
button("theme").onclick = () => modal(themes);
for (const dialog of [instructions, themes]) {
  dialog.onclick = (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.close();
  };
}
worlds.forEach((world, index) => {
  const option = document.createElement("button");
  const sample = document.createElement("canvas");
  sample.width = 164;
  sample.height = 88;
  sample.setAttribute("aria-hidden", "true");
  paintScene(context(sample), world);
  option.append(sample, world.name);
  option.setAttribute("aria-current", String(index === theme));
  option.onclick = () => {
    theme = index;
    save("theme", index);
    for (const item of field("options").children)
      item.setAttribute("aria-current", String(item === option));
    layout();
    themes.close();
  };
  field("options").append(option);
});
for (const key of ["music", "effects"] as const) {
  const control = button(key === "music" ? "music" : "sound");
  control.setAttribute("aria-pressed", String(audio[key]));
  control.onclick = () => {
    audio.unlock();
    audio[key] = !audio[key];
    save(key, audio[key]);
    control.setAttribute("aria-pressed", String(audio[key]));
    audio.volume(mode === "playing");
    if (key === "effects") audio.play("rotate");
  };
}
function respond(action: Action) {
  dirty = true;
  const hit = game.impact;
  if (hit) {
    renderer.hit(hit);
    if (hit.points)
      notice.textContent =
        hit.rows.length + " rows cleared. " + hit.points + " points.";
  }
  if (hit || action === "hold" || action === "down") updateStats();
  if (game.over) state("over");
  else audio.play(action, hit);
}

function act(action: Action) {
  if (mode === "playing" && game.act(action)) respond(action);
}

function press(action: Action, source: string) {
  if (mode === "ready") start();
  if (mode !== "playing") return;
  act(action);
  if (action === "left" || action === "right" || action === "down")
    repeating = {
      action,
      next: performance.now() + (action === "down" ? 65 : 155),
      source,
    };
}

const keys: Record<string, Action> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowDown: "down",
  ArrowUp: "rotate",
  KeyX: "rotate",
  KeyZ: "reverse",
  KeyC: "hold",
  Space: "drop",
};
window.addEventListener("keydown", (event) => {
  if (
    instructions.open ||
    themes.open ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  const key = event.code;
  if (
    (key === "Enter" || key === "Space") &&
    event.target instanceof HTMLButtonElement &&
    event.target.matches(":focus-visible")
  )
    return;
  if (key === "Escape" || key === "KeyP") {
    if (!event.repeat) {
      if (mode === "paused") start();
      else pause();
    }
    return;
  }
  if (key === "Enter" && mode !== "playing") {
    if (!event.repeat) start();
    return;
  }
  const action = keys[key];
  if (!action) return;
  event.preventDefault();
  if (!event.repeat) press(action, key);
});
window.addEventListener("keyup", (event) => {
  if (repeating?.source === event.code) repeating = undefined;
});
for (const control of document.querySelectorAll<HTMLButtonElement>(
  "[data-act]",
)) {
  const action = Object.values(keys).find((a) => a === control.dataset.act);
  if (!action) continue;
  control.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    control.setPointerCapture(e.pointerId);
    control.classList.add("pressed");
    press(action, String(e.pointerId));
  });
  control.addEventListener("lostpointercapture", (e) => {
    control.classList.remove("pressed");
    if (repeating?.source === String(e.pointerId)) repeating = undefined;
  });
  control.onclick = (e) => {
    if (!e.detail) {
      if (mode === "ready") start();
      act(action);
    }
  };
}
let swipe:
  | {
      x: number;
      y: number;
      stepX: number;
      stepY: number;
      time: number;
      id: number;
    }
  | undefined;
board.addEventListener("pointerdown", (e) => {
  if (mode !== "playing" || !e.isPrimary) return;
  board.setPointerCapture(e.pointerId);
  swipe = {
    x: e.clientX,
    y: e.clientY,
    stepX: 0,
    stepY: 0,
    time: e.timeStamp,
    id: e.pointerId,
  };
});
board.addEventListener("pointermove", (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  const cell = board.clientWidth / width;
  const x = Math.round((e.clientX - swipe.x) / cell);
  const y = Math.floor((e.clientY - swipe.y) / cell);
  while (swipe.stepX !== x) {
    const dir = Math.sign(x - swipe.stepX);
    act(dir === 1 ? "right" : "left");
    swipe.stepX += dir;
  }
  while (swipe.stepY < y) {
    act("down");
    swipe.stepY++;
  }
});
board.addEventListener("pointerup", (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  const dy = e.clientY - swipe.y,
    dx = e.clientX - swipe.x;
  const cell = board.clientWidth / width;
  if (dy > cell * 2 && dy > Math.abs(dx) && e.timeStamp - swipe.time < 285)
    act("drop");
  else if (dy < -cell * 1.5 && -dy > Math.abs(dx)) act("hold");
  else if (!swipe.stepX && !swipe.stepY && Math.hypot(dx, dy) < cell * 0.45)
    act("rotate");
  swipe = undefined;
});
board.addEventListener("lostpointercapture", () => {
  swipe = undefined;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
window.addEventListener("blur", pause);
window.addEventListener("resize", layout);
motion.addEventListener("change", layout);

let last = performance.now(),
  ambient = 0;
function frame(now: number) {
  const dt = Math.min(100, now - last);
  last = now;
  if (mode === "playing") {
    if (repeating && now >= repeating.next) {
      repeating.next = now + (repeating.action === "down" ? 35 : 55);
      act(repeating.action);
    }
    const y = game.y;
    game.tick(dt);
    if (game.impact) respond("down");
    if (y !== game.y) dirty = true;
    audio.tick(theme, game.level);
  }
  if (dirty || renderer.busy) {
    renderer.draw(game, now);
    dirty = false;
  }
  if (!motion.matches && now - ambient >= 66) {
    ambient = now;
    shimmer(context(lights), worlds[theme] ?? worlds[0], now / 1000);
  }
  requestAnimationFrame(frame);
}

for (const node of document.querySelectorAll<HTMLElement>(".label,dialog h2"))
  lettering(node, node.textContent.trim());
state("ready");
layout();
requestAnimationFrame(frame);
