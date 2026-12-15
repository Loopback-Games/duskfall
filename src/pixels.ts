export function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("A Canvas 2D context is required.");
  return ctx;
}

const glyphs: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [15, 16, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [30, 1, 1, 14, 16, 16, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [18, 18, 18, 31, 2, 2, 2],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [14, 16, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 14],
};

function pixels(
  rows: number[],
  width: number,
  draw: (x: number, y: number) => void,
) {
  rows.forEach((bits, y) => {
    for (let x = 0; x < width; x++)
      if (bits & (1 << (width - 1 - x))) draw(x, y);
  });
}

// Keep real, selectable-by-assistive-technology text behind the custom lettering.
export function lettering(node: HTMLElement, value: string) {
  const previous = node.querySelector("span.sr");
  const oldValue = previous?.textContent;
  if (oldValue === value) return;
  let art = node.querySelector<HTMLCanvasElement>("canvas:not([data-icon])");
  if (!previous || !art) {
    const text = document.createElement("span");
    text.className = "sr";
    text.textContent = value;
    art = document.createElement("canvas");
    art.setAttribute("aria-hidden", "true");
    art.height = 14;
    art.style.height = "1em";
    art.style.maxWidth = "100%";
    const icon = node.querySelector("[data-icon]");
    node.replaceChildren(...(icon ? [icon] : []), text, art);
  } else previous.textContent = value;
  const ctx = context(art);
  const width = value.length * 14 - 2;
  const redraw = art.width !== width || !previous;
  if (redraw) {
    art.width = width;
    ctx.fillStyle = getComputedStyle(node).color;
  }
  [...value.toUpperCase()].forEach((char, i) => {
    if (!redraw) {
      if (oldValue?.[i] === char) return;
      ctx.clearRect(i * 14, 0, 14, 14);
    }
    pixels(glyphs[char] ?? [], 5, (x, y) =>
      ctx.fillRect(i * 14 + x * 2, y * 2, 3, 2),
    );
  });
}

export function logo(canvas: HTMLCanvasElement, accent: string) {
  const title = [
    [124, 126, 103, 103, 103, 103, 103, 126, 124],
    [99, 99, 99, 99, 99, 99, 99, 127, 62],
    [63, 127, 112, 126, 63, 7, 7, 127, 126],
    [119, 119, 118, 124, 120, 124, 118, 119, 119],
    [127, 127, 112, 126, 126, 112, 112, 112, 112],
    [28, 62, 119, 99, 127, 127, 99, 99, 99],
    [112, 112, 112, 112, 112, 112, 112, 127, 127],
    [112, 112, 112, 112, 112, 112, 112, 127, 127],
  ];
  canvas.width = 261;
  canvas.height = 40;
  const ctx = context(canvas);
  const grad = ctx.createLinearGradient(0, 2, 0, 29);
  grad.addColorStop(0, "#fffee7");
  grad.addColorStop(0.46, "#ffeabc");
  grad.addColorStop(0.47, accent);
  grad.addColorStop(1, accent);
  function layer(dy: number, pad: number, color: string | CanvasGradient) {
    ctx.fillStyle = color;
    title.forEach((rows, i) =>
      pixels(rows, 7, (x, y) =>
        ctx.fillRect(
          36 + i * 24 + x * 3 - pad,
          3 + y * 3 + dy - pad,
          3 + pad * 2,
          3 + pad * 2,
        ),
      ),
    );
  }
  layer(5, 3, "#110b2c");
  layer(0, 3, "#110b2c");
  layer(4, 1, "#883464");
  layer(2, 1, "#ed6373");
  layer(0, 0, grad);
  for (const x of [18, 242, 3, 257]) {
    const size = x === 18 || x === 242 ? 1 : 0.5;
    ctx.save();
    ctx.translate(x, size === 1 ? 19 : 10);
    ctx.scale(size, size);
    ctx.fillStyle = accent;
    pixels([16, 16, 16, 56, 56, 124, 511, 124, 56, 56, 16, 16, 16], 9, (a, b) =>
      ctx.fillRect((a - 4) * 2, (b - 6) * 2, 2, 2),
    );
    ctx.fillStyle = "#fff8bf";
    ctx.fillRect(-1, -3, 4, 8);
    ctx.restore();
  }
}

const icons: Record<string, number[]> = {
  music: [0, 62, 254, 254, 198, 198, 198, 222, 990, 990, 960, 384],
  sound: [0, 66, 198, 451, 475, 2011, 2011, 2011, 475, 451, 198, 66],
  help: [504, 1020, 1806, 1550, 28, 56, 112, 96, 0, 96, 96, 0],
  pause: [0, 924, 924, 924, 924, 924, 924, 924, 924, 924, 924, 0],
  play: [
    1536, 1920, 2016, 2040, 2046, 2047, 2047, 2046, 2040, 2016, 1920, 1536,
  ],
  sun: [96, 1638, 0, 240, 504, 3579, 3579, 504, 240, 0, 1638, 96],
  chevron: [0, 0, 0, 3075, 1542, 780, 408, 240, 96],
  trophy: [1020, 4095, 2553, 2553, 1530, 1020, 240, 96, 96, 240, 504],
  star: [96, 96, 96, 240, 504, 2046, 2046, 504, 240, 96, 96, 96],
  left: [0, 96, 192, 384, 768, 2046, 2046, 768, 384, 192, 96],
  right: [0, 96, 48, 24, 12, 2046, 2046, 12, 24, 48, 96],
  down: [0, 96, 96, 96, 96, 1638, 876, 504, 240, 96],
  drop: [96, 96, 96, 1638, 876, 504, 240, 96, 0, 2046, 2046],
  hold: [0, 16, 24, 2044, 2046, 24, 384, 2046, 1022, 384, 128],
  rotate: [0, 504, 1020, 1806, 1542, 6, 391, 966, 780, 504, 240],
};
export function icon(canvas: HTMLCanvasElement, accent: string) {
  const id = canvas.dataset.icon ?? "";
  canvas.width = canvas.height = 12;
  canvas.setAttribute("aria-hidden", "true");
  const ctx = context(canvas);
  ctx.fillStyle =
    id === "sun"
      ? accent
      : id === "trophy" || id === "star"
        ? "#ffce67"
        : "#fff1df";
  pixels(icons[id] ?? [], 12, (x, y) => ctx.fillRect(x, y, 1, 1));
}
