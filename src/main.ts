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
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const renderer = new Renderer(board, canvas("stack"), motion);
const audio = new Audio();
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
let world = worlds[Number(read("theme"))] ?? worlds[0];
let game = new Game();
let mode: "ready" | "playing" | "paused" | "over" = "ready";
let dirty = true;

function updateStats(previews = true) {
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
  if (!previews) return;
  preview(next, game.queue);
  preview(held, game.held ? [game.held] : [], !game.canHold);
}
function setTheme() {
  document.documentElement.dataset.theme = world.id;
  document.documentElement.style.setProperty("--accent", world.accent);
  field("world").textContent = world.name;
  logo(canvas("title"), world.accent);
  for (const node of document.querySelectorAll<HTMLCanvasElement>(
    "[data-icon]",
  ))
    icon(node, world.accent);
  layout();
}

let viewWidth = 0,
  viewHeight = 0,
  scale = 0;
let sceneTimer = 0;
function layout(resizing = false) {
  viewWidth = innerWidth;
  viewHeight = innerHeight;
  scale = devicePixelRatio;
  renderer.layout(world);
  resize(next);
  resize(held);
  updateStats();
  dirty = true;
  wake();
  // Stretch the existing landscape during a resize, then paint the final size once.
  clearTimeout(sceneTimer);
  if (resizing) sceneTimer = window.setTimeout(landscape, 100);
  else landscape();
}

function landscape() {
  resize(scene, Math.min(0.7, 390 / innerHeight, 1100 / innerWidth));
  lights.width = scene.width;
  lights.height = scene.height;
  paintScene(
    context(scene),
    world,
    board.getBoundingClientRect().top / innerHeight,
  );
  drawLights();
}
function drawLights(seconds = 0) {
  shimmer(context(lights), world, seconds);
}

type Repeat = { action: Action; next: number; interval: number };
const repeats = new Map<string | number, Repeat>();
function state(value: typeof mode) {
  mode = value;
  repeats.clear();
  swipe = undefined;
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
  if (!playing) renderer.clearEffects();
  if (playing) {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    audio.play("start");
  } else if (mode === "over") {
    audio.play("over");
    notice.textContent = "Game over. Score " + game.score;
  } else if (mode === "paused") notice.textContent = "Paused";
  dirty = true;
  wake();
}

function start() {
  if (mode === "playing") return;
  audio.unlock();
  if (mode === "over") {
    game = new Game();
    updateStats();
  }
  last = performance.now();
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
// Leave Space and Enter available for gameplay after a pointer click.
// Keyboard users keep native focus and activation for tabbed controls.
for (const control of document.querySelectorAll<HTMLButtonElement>(
  "header button",
)) {
  control.addEventListener("click", (event) => {
    if (event.detail > 0) control.blur();
  });
}
button("play").onclick = start;
button("pause").onclick = pause;
button("help").onclick = () => modal(instructions);
button("theme").onclick = () => {
  if (!field("options").childElementCount) createOptions();
  modal(themes);
};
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
function createOptions() {
  const options = field("options");
  worlds.forEach((choice, index) => {
    const option = document.createElement("button");
    const sample = document.createElement("canvas");
    sample.width = 164;
    sample.height = 88;
    sample.setAttribute("aria-hidden", "true");
    paintScene(context(sample), choice);
    option.append(sample, choice.name);
    option.setAttribute("aria-current", String(choice === world));
    option.onclick = () => {
      world = choice;
      save("theme", index);
      for (const item of options.children)
        item.setAttribute("aria-current", String(item === option));
      setTheme();
      themes.close();
    };
    options.append(option);
  });
}
for (const key of ["music", "effects"] as const) {
  const control = button(key === "music" ? "music" : "sound");
  audio[key] = read(key) !== "false";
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
  if (hit || action === "hold") {
    swipe = undefined;
    updateStats();
  } else if (action === "down") updateStats(false);
  if (game.over) state("over");
  else audio.play(action, hit);
}

function act(action: Action, draggedCells = 0) {
  if (mode !== "playing" || !game.act(action, draggedCells)) return false;
  respond(action);
  return true;
}

function press(action: Action, source?: string | number) {
  if (mode === "ready") start();
  if (mode !== "playing") return;
  act(action);
  if (
    source !== undefined &&
    (action === "left" || action === "right" || action === "down")
  )
    repeats.set(source, {
      action,
      next: performance.now() + (action === "down" ? 65 : 155),
      interval: action === "down" ? 35 : 55,
    });
}

function repeatInputs(now: number) {
  // The most recently pressed direction wins on each axis.
  let horizontal: Repeat | undefined, vertical: Repeat | undefined;
  for (const input of repeats.values()) {
    if (input.action === "down") vertical = input;
    else horizontal = input;
  }
  for (const input of [horizontal, vertical]) {
    if (!input || now < input.next) continue;
    // Stay on the original schedule without replaying a backlog after a slow frame.
    input.next = now + input.interval - ((now - input.next) % input.interval);
    act(input.action);
  }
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
window.addEventListener("keyup", (event) => repeats.delete(event.code));
for (const control of document.querySelectorAll<HTMLButtonElement>(
  "[data-act]",
)) {
  const action = Object.values(keys).find((a) => a === control.dataset.act);
  if (!action) continue;
  control.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    control.setPointerCapture(e.pointerId);
    control.classList.add("pressed");
    press(action, e.pointerId);
  });
  control.addEventListener("lostpointercapture", (e) => {
    control.classList.remove("pressed");
    repeats.delete(e.pointerId);
  });
  control.onclick = (e) => {
    if (!e.detail) press(action);
  };
}
type Swipe = {
  x: number;
  y: number;
  stepX: number;
  stepY: number;
  time: number;
  id: number;
  cell: number;
  moved: boolean;
  dropped: number;
};
let swipe: Swipe | undefined;
board.addEventListener("pointerdown", (e) => {
  if (mode !== "playing" || !e.isPrimary || e.button !== 0) return;
  board.setPointerCapture(e.pointerId);
  swipe = {
    x: e.clientX,
    y: e.clientY,
    cell: board.clientWidth / width,
    moved: false,
    dropped: 0,
    stepX: 0,
    stepY: 0,
    time: e.timeStamp,
    id: e.pointerId,
  };
});
// Process the final coordinates too. A fast flick may end between move events.
function trackSwipe(e: PointerEvent) {
  const drag = swipe;
  if (!drag || drag.id !== e.pointerId) return;
  const dx = (e.clientX - drag.x) / drag.cell;
  const dy = (e.clientY - drag.y) / drag.cell;
  if (Math.hypot(dx, dy) >= 0.45) drag.moved = true;
  const target = Math.round(dx);
  while (drag.stepX !== target) {
    const dir = Math.sign(target - drag.stepX);
    act(dir === 1 ? "right" : "left");
    drag.stepX += dir;
  }
  while (drag.stepY < Math.floor(dy)) {
    if (act("down")) drag.dropped++;
    drag.stepY++;
  }
  if (e.type !== "pointerup") return;
  swipe = undefined;
  if (dy > 2 && dy > Math.abs(dx) && e.timeStamp - drag.time < 285)
    act("drop", drag.dropped);
  else if (dy < -1.5 && -dy > Math.abs(dx)) act("hold");
  else if (!drag.moved) act("rotate");
}
board.addEventListener("pointermove", trackSwipe);
board.addEventListener("pointerup", trackSwipe);
board.addEventListener("lostpointercapture", (event) => {
  if (swipe?.id === event.pointerId) swipe = undefined;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
window.addEventListener("blur", pause);
window.addEventListener("resize", () => {
  if (
    viewWidth !== innerWidth ||
    viewHeight !== innerHeight ||
    scale !== devicePixelRatio
  ) {
    swipe = undefined;
    layout(true);
  }
});
motion.addEventListener("change", () => {
  drawLights();
  wake();
});

let last = performance.now(),
  ambient = 0;
let pending = false;
let idleTimer = 0;
function wake() {
  clearTimeout(idleTimer);
  if (pending) return;
  pending = true;
  requestAnimationFrame(frame);
}
function frame(now: number) {
  pending = false;
  const dt = Math.max(0, Math.min(100, now - last));
  last = now;
  if (mode === "playing") {
    if (repeats.size) repeatInputs(now);
    const y = game.y;
    game.tick(dt);
    if (game.impact) respond("down");
    if (y !== game.y) dirty = true;
    audio.tick(world.id, game.interval);
  }
  if (dirty || renderer.busy) {
    renderer.draw(game, now);
    dirty = false;
  }
  if (mode === "paused" || mode === "over") return;
  if (!motion.matches && now - ambient >= 66) {
    ambient = now;
    drawLights(now / 1000);
  }
  if (mode === "playing") wake();
  else if (!motion.matches) idleTimer = window.setTimeout(wake, 66);
}

for (const node of document.querySelectorAll<HTMLElement>(".label,dialog h2"))
  lettering(node, node.textContent.trim());
state("ready");
setTheme();
