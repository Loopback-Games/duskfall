export const worlds = [
  {
    name: "Sunset Valley",
    id: "sunset",
    accent: "#ffb780",
    sky: ["#130f37", "#382277", "#9950a7", "#fa7482", "#ffba73", "#ffe493"],
    sun: ["#fffac0", "#ffb651"],
    ridges: ["#df657a", "#ae4e85", "#703e83", "#442e6d", "#281d51", "#120e2d"],
    lake: ["#f68392", "#854691", "#412869", "#181436"],
  },
  {
    name: "Aurora Lake",
    id: "aurora",
    accent: "#73ffcb",
    sky: ["#070f2e", "#142764", "#235b87", "#2c9aa5", "#61dbbd", "#b2fddd"],
    sun: ["#f2ffef", "#9effe7"],
    ridges: ["#56a7ac", "#31788f", "#245478", "#1b345d", "#0e2244", "#080f28"],
    lake: ["#51bdb4", "#196087", "#19335e", "#080e2b"],
  },
  {
    name: "Orbit Sands",
    id: "orbit",
    accent: "#ff977e",
    sky: ["#1a0b32", "#512260", "#a03162", "#f55b58", "#ff9358", "#ffd994"],
    sun: ["#ffdda7", "#ef5266"],
    ridges: ["#df6351", "#a43851", "#86224a", "#571b43", "#321336", "#180c29"],
    lake: ["#f76a53", "#a12d50", "#511944", "#210c2f"],
  },
] as const;
export type World = (typeof worlds)[number];

function seeded(seed: number) {
  let n = seed;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

export function paintScene(
  ctx: CanvasRenderingContext2D,
  world: World,
  boardTop?: number,
) {
  const { width: w, height: h } = ctx.canvas;
  const random = seeded(143);
  const night = world.id === "aurora",
    desert = world.id === "orbit";
  const water = Math.floor(h * 0.71);
  // In portrait, position the sky above the playfield so the board doesn't hide the sun.
  const portrait = w < h && boardTop !== undefined && boardTop > 0.18;
  const horizon = portrait ? h * boardTop : h * 0.508;
  const sunX = Math.floor(w * (portrait ? 0.074 : 0.155));
  const sunY = Math.floor(horizon - (portrait ? w * 0.022 : 0));
  const radius = Math.floor(
    Math.min(h * 0.104, w * (portrait ? 0.058 : 0.091)),
  );
  const { ridges, sky, sun, lake } = world;
  function gradient(y: number, end: number, colors: readonly string[]) {
    const fill = ctx.createLinearGradient(0, y, 0, end);
    colors.forEach((color, i) =>
      fill.addColorStop(i / (colors.length - 1), color),
    );
    return fill;
  }
  function rect(
    x: number,
    y: number,
    width: number,
    height: number,
    color: string | CanvasGradient,
  ) {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.floor(x),
      Math.floor(y),
      Math.ceil(width),
      Math.ceil(height),
    );
  }
  rect(0, 0, w, h, gradient(0, portrait ? horizon * 1.48 : h * 0.64, sky));
  if (night) {
    for (let x = 0; x < w; x++) {
      const y = h * (0.26 + 0.08 * Math.cos(x / 43) + 0.045 * Math.sin(x / 24));
      ctx.globalAlpha = 0.44 + 0.18 * Math.sin(x * 0.24) + random() * 0.2;
      rect(
        x,
        0,
        1,
        y,
        gradient(0, y, ["#23ffdc00", "#60ffcc42", "#3effc5aa", "#7bffeb00"]),
      );
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < (w * h) / 390; i++) {
    const x = random() * w,
      y = random() ** 1.5 * h * 0.53;
    ctx.globalAlpha = (0.3 + random() * 0.7) * (1 - (y / h) * 1.65);
    if (random() < 0.062) {
      rect(x - 1, y, 3, 1, "#ffd1ed");
      rect(x, y - 2, 1, 5, "#ffe5be");
    }
    rect(x, y, 1, 1, "#ffffff");
  }
  ctx.globalAlpha = 1;
  for (const [x, y, len] of [
    [0.11, 0.24, 18],
    [0.84, 0.16, 26],
    [0.91, 0.36, 12],
  ] as const) {
    for (let i = 0; i < len; i++) {
      ctx.globalAlpha = (1 - i / len) ** 2;
      rect(w * x + i, y * h - i * 0.52, 1, 1, "#ffe5db");
    }
    ctx.globalAlpha = 1;
    rect(w * x - 1, y * h, 2, 1, "#fff");
  }
  const halo = ctx.createRadialGradient(
    sunX,
    sunY,
    radius * 0.7,
    sunX,
    sunY,
    radius * 2.5,
  );
  halo.addColorStop(0, sun[0] + "85");
  halo.addColorStop(1, sun[1] + "00");
  rect(0, 0, w, h, halo);
  const disc = gradient(sunY - radius, sunY + radius, sun);
  for (let y = -radius; y <= radius; y++) {
    const r = Math.round(Math.sqrt(radius ** 2 - y ** 2));
    const cut = night
      ? Math.sqrt(Math.max(0, (radius * 0.89) ** 2 - (y + radius * 0.24) ** 2))
      : 0;
    if (!desert && !night && y > radius * 0.05 && y % 6 < 1 + (y / radius) * 2)
      continue;
    rect(
      sunX - r,
      sunY + y,
      night && cut ? Math.max(0, r + radius * 0.42 - cut) : 2 * r + 1,
      1,
      disc,
    );
  }
  if (desert) {
    for (let i = 0; i < 360; i++) {
      const a = (i * Math.PI) / 180,
        dx = Math.cos(a) * radius * 1.65,
        dy = Math.sin(a) * radius * 0.24 - dx * 0.32;
      if (i < 180 || Math.hypot(dx, dy) > radius)
        rect(sunX + dx, sunY + dy, 2, 2, "#ffeda0");
    }
  }

  // Build streaks of cloud out of stepped banks, with light catching their lower edges.
  for (let i = 0; i < 38; i++) {
    const x = random() * w,
      y = h * (0.26 + random() * 0.31);
    if (Math.abs(x - sunX) < radius * 1.25 && y < sunY + radius * 0.4) continue;
    const size = (0.35 + random()) * h * 0.055;
    ctx.globalAlpha = 0.15 + random() * 0.38;
    for (let j = 0; j < 11; j++) {
      const offset = random() * 2 - 1;
      const length = (0.3 + random()) * size;
      const rise = (1 - Math.abs(offset)) * (0.1 + random() * 0.4) * size;
      rect(
        x + offset * size * 1.6,
        y - rise,
        length,
        rise + 1,
        night ? "#67d7ca" : y < h * 0.4 ? "#d65ab2" : "#fa8190",
      );
      rect(
        x + offset * size * 1.6,
        y + random() * 4,
        length,
        1,
        night ? "#bbffe9" : y < h * 0.43 ? "#ff9bb3" : "#ffda86",
      );
    }
  }
  ctx.globalAlpha = 1;

  function tree(x: number, y: number, size: number, color: string) {
    const top = Math.floor(y - size);
    const trunk = Math.max(1, Math.round(size * 0.018));
    rect(x - Math.floor(trunk / 2), top, trunk, size + 1, color);
    // Tiers of branches form one stepped silhouette, even on the nearest pines.
    const tiers = Math.min(11, Math.ceil(size / 4));
    const step = Math.max(1, Math.floor(size / 65));
    ctx.beginPath();
    for (let side = -1; side <= 1; side += 2) {
      ctx.moveTo(x, top);
      for (let j = step; j < size * 0.91; j += step) {
        const t = j / size,
          band = (t * tiers) % 1;
        const spread = Math.round(
          t * size * (0.065 + 0.125 * band) * (0.7 + random() * 0.5),
        );
        const px = x + side * spread;
        ctx.lineTo(px, top + j);
        ctx.lineTo(px, top + j + step);
      }
      ctx.lineTo(x, top + size * 0.8);
      ctx.closePath();
    }
    ctx.fill();
  }
  function profile(points: readonly number[], x: number) {
    const id = (x / w) * (points.length - 1),
      i = Math.floor(id);
    const start = points[i] ?? 0;
    return start + ((points[i + 1] ?? start) - start) * (id - i);
  }
  const ranges = [
    [
      0.47, 0.54, 0.6, 0.49, 0.58, 0.47, 0.59, 0.58, 0.47, 0.53, 0.435, 0.56,
      0.48,
    ],
    [
      0.52, 0.605, 0.57, 0.62, 0.51, 0.56, 0.63, 0.51, 0.61, 0.58, 0.52, 0.46,
      0.535,
    ],
    [
      0.55, 0.59, 0.64, 0.59, 0.55, 0.64, 0.64, 0.64, 0.6, 0.64, 0.59, 0.56,
      0.51,
    ],
    [
      0.59, 0.65, 0.677, 0.66, 0.64, 0.69, 0.655, 0.67, 0.665, 0.68, 0.645,
      0.62, 0.565,
    ],
    [
      0.65, 0.69, 0.704, 0.695, 0.704, 0.73, 0.73, 0.73, 0.71, 0.694, 0.698,
      0.68, 0.64,
    ],
  ];
  ranges.forEach((points, layer) => {
    const color = ridges[layer] ?? ridges[4];
    const maxNoise = layer < 3 ? 1 : 0.24;
    let noise = 0;
    for (let x = 0; x < w; x++) {
      noise = noise * 0.88 + (random() - 0.5) * 1.55;
      const t = desert && layer < 3 ? (Math.floor(x / (w / 45)) * w) / 45 : x;
      const y = Math.floor(
        (portrait ? horizon * 2.16 : h) * profile(points, t) +
          maxNoise * (noise + 2 * Math.sin(x / 8) + 1.7 * Math.cos(x / 4)),
      );
      if (y >= water) continue;
      rect(x, y, 1, water - y, color);
      if (layer < 3) {
        const light = profile(points, t + 2) < profile(points, t);
        if (light || random() < 0.12) {
          const depth = Math.max(
            0,
            Math.sin(x * 0.32) + Math.sin(x * 0.13) + 0.35,
          );
          rect(
            x,
            y,
            1,
            depth * h * 0.024 + random() * 3,
            night ? "#cefff953" : "#ffbf9e37",
          );
        }
      } else if (!desert && random() < 0.7) {
        tree(
          x,
          y + 1,
          h * (0.006 + random() * 0.032) * (layer === 3 ? 0.64 : 1),
          color,
        );
      }
    }
  });

  rect(0, water, w, h - water, gradient(water, h, lake));
  for (let i = 0; i < w * h * 0.014; i++) {
    const y = random() * (h - water),
      x = random() * w;
    const delta = Math.abs(x - sunX);
    const light = delta < (radius * 0.28 + y * 0.55) * random() ** 0.65;
    ctx.globalAlpha = 0.12 + random() * (light ? 0.83 : 0.32);
    rect(
      x,
      water + y,
      1 + random() * (light ? 10 : 16),
      1,
      light ? sun[0] : random() > 0.48 ? ridges[4] : sky[4],
    );
  }
  ctx.globalAlpha = 1;

  for (const side of [-1, 1]) {
    const size = side < 0 ? 0.125 : 0.285;
    for (let i = 0; i < w * size; i++) {
      const x = side < 0 ? i : w - 1 - i;
      const fraction = i / (w * size);
      const y = h * (0.745 + fraction * 0.073 + Math.sin(i * 0.05) * 0.006);
      rect(x, y, 1, 1 + (1 - fraction) * h * 0.084, ridges[4]);
      if (!desert && random() < 0.24)
        tree(x, y + 2, (1 - fraction) * h * (0.06 + 0.2 * random()), ridges[4]);
    }
  }

  for (let x = 0; x < w; x++) {
    const edge = Math.min(x, w - x) / w;
    const y =
      h *
      (0.8 +
        Math.min(0.105, edge * 0.39) +
        0.012 * Math.sin(x / 16) +
        0.007 * Math.cos(x / 4));
    rect(x, y, 1, h - y, ridges[5]);
    for (let k = 0; k < 4; k++) {
      const size = 1 + random() * 7;
      rect(x + k, y - size, 1, size + 2, ridges[5]);
    }
    if (random() < 0.18)
      rect(x, y + random() * 8, 2, 1, night ? "#3c729c" : "#743478");
  }
  if (!desert) {
    for (const [x, y, size] of [
      [0.05, 0.86, 0.32],
      [0.008, 0.84, 0.48],
      [0.93, 0.88, 0.34],
      [0.976, 0.86, 0.54],
      [0.89, 0.92, 0.22],
      [0.11, 0.93, 0.19],
    ] as const) {
      tree(w * x, h * y, h * size, ridges[5]);
    }
  }
}

export function shimmer(
  ctx: CanvasRenderingContext2D,
  world: World,
  seconds: number,
) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  const random = seeded(887);
  // Draw narrow ripples under the sun, leaving the still landscape cached.
  if (w >= h) {
    ctx.fillStyle = world.sun[0];
    for (let i = 0; i < 34; i++) {
      const depth = random();
      const phase = seconds * (1 + random()) + i;
      const x = w * 0.155 + (random() - 0.5) * h * (0.045 + depth * 0.115);
      const y = h * (0.713 + depth * 0.127);
      ctx.globalAlpha = 0.25 + 0.24 * Math.sin(phase);
      ctx.fillRect(
        Math.round(x + Math.sin(phase) * 2),
        Math.floor(y),
        1 + Math.floor(random() * 7),
        1,
      );
    }
  }
  for (let i = 0; i < 120; i++) {
    const x = random() * w,
      phase = seconds * (0.4 + random()) + i * 3;
    const y = i < 60 ? random() * h * 0.4 : h * (0.68 + random() * 0.32);
    ctx.globalAlpha = Math.max(0, Math.sin(phase));
    if (ctx.globalAlpha === 0) continue;
    ctx.fillStyle = i < 60 ? "#fff" : world.sun[0];
    const px = Math.round(x + (i < 60 ? 0 : 7 * Math.cos(phase * 0.5)));
    const py = Math.round(y + (i < 60 ? 0 : 4 * Math.sin(phase * 0.7)));
    ctx.fillRect(px, py, 1, 1);
    if (i % 5 === 0) {
      ctx.fillRect(px - 1, py, 3, 1);
      ctx.fillRect(px, py - 1, 1, 3);
    }
  }
  ctx.globalAlpha = 1;
}
