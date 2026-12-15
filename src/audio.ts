import { fallInterval, type Action, type Impact } from "./game.js";
import type { World } from "./scenery.js";

const scores = {
  sunset: {
    tempo: 92,
    bass: [45, 41, 48, 43],
    pattern: [0, 7, 12, 15, 19, 22, 24, 19],
    wave: "triangle",
  },
  aurora: {
    tempo: 72,
    bass: [38, 41, 45, 43],
    pattern: [0, 12, 19, 26, 19, 24, 31, 26],
    wave: "sine",
  },
  orbit: {
    tempo: 112,
    bass: [40, 43, 38, 36],
    pattern: [0, 7, 10, 12, 15, 19, 22, 12],
    wave: "square",
  },
} as const;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// Gravity accelerates exponentially. Give each speed increase a similar musical step.
const speedRange = Math.log(fallInterval.initial / fallInterval.minimum);
export function musicTempo(theme: World["id"], interval: number) {
  const progress = Math.log(fallInterval.initial / interval) / speedRange;
  return Math.round(scores[theme].tempo * (1 + 0.5 * progress));
}

class Synth {
  ctx = new AudioContext();
  music = this.ctx.createGain();
  effects = this.ctx.createGain();
  private delay = this.ctx.createDelay();
  private noise = this.ctx.createBuffer(
    1,
    this.ctx.sampleRate * 0.08,
    this.ctx.sampleRate,
  );
  private step = 0;
  private time = 0;

  constructor() {
    const out = this.ctx.createDynamicsCompressor();
    out.connect(this.ctx.destination);
    this.music.connect(out);
    this.effects.connect(out);
    const echo = this.ctx.createGain();
    echo.gain.value = 0.18;
    this.delay.delayTime.value = 0.32;
    this.music.connect(this.delay).connect(echo).connect(out);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  private note(
    bus: GainNode,
    time: number,
    freq: number,
    length: number,
    volume: number,
    type: OscillatorType = "sine",
    end = freq,
  ) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(end, time + length);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(volume, time + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, time + length);
    osc.connect(env).connect(bus);
    osc.start(time);
    osc.stop(time + length + 0.01);
  }

  private hat(time: number) {
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 6000;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.045, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.069);
    hiss.connect(filter).connect(env).connect(this.music);
    hiss.start(time);
  }

  // Schedule on the audio clock ahead of the next animation frame.
  sequence(theme: World["id"], interval: number) {
    const track = scores[theme];
    const now = this.ctx.currentTime;
    if (this.time < now) this.time = now + 0.02;
    while (this.time < now + 0.14) {
      const beat = 30 / musicTempo(theme, interval);
      const i = this.step % 8;
      const root = track.bass[Math.floor(this.step / 8) % 4] ?? 45;
      const third =
        (theme === "sunset" && root !== 45) ||
        (theme === "orbit" && root !== 40)
          ? 4
          : 3;
      if (i === 0) {
        for (const offset of [0, third, 7, 14]) {
          this.note(
            this.music,
            this.time,
            hz(root + offset + 12),
            beat * 10,
            0.032,
          );
        }
      }
      if (i % 4 === 0 || i === 7)
        this.note(
          this.music,
          this.time,
          hz(root + (i === 7 ? 7 : 0)),
          beat * 4,
          0.115,
          "triangle",
        );
      if (i % 4 === 0)
        this.note(this.music, this.time, 140, 0.24, 0.17, "sine", 38);
      if (i % 2 === 1) this.hat(this.time);
      const offset =
        track.pattern[(i + (this.step % 64 >= 32 ? 3 : 0)) % 8] ?? 0;
      const pitch = offset === 15 ? 12 + third : offset;
      if (i !== 1 && i !== 6)
        this.note(
          this.music,
          this.time,
          hz(root + 12 + pitch),
          beat * 2.8,
          theme === "orbit" ? 0.014 : 0.068,
          track.wave,
        );
      this.step++;
      this.time += beat;
    }
  }

  sound(action: Action | "start" | "over", impact: Impact | null) {
    const now = this.ctx.currentTime;
    if (impact) this.note(this.effects, now, 172, 0.19, 0.24, "triangle", 42);
    let melody: number[] = [];
    if (action === "over") melody = [64, 60, 57, 52, 45];
    else if (action === "start") melody = [57, 64, 69];
    else if (impact?.points)
      melody = impact.beams.length
        ? [69, 76, 81, 85, 88, 93]
        : [69, 73, 76, 81];
    else if (action === "hold") melody = [76, 69];
    else if (!impact) {
      const turn = action === "reverse" || action === "rotate";
      this.note(
        this.effects,
        now,
        turn ? 580 : 245,
        turn ? 0.115 : 0.06,
        0.085,
        "triangle",
        turn ? 960 : 185,
      );
    }
    melody.forEach((pitch, i) =>
      this.note(
        this.effects,
        now + i * (action === "over" ? 0.14 : 0.072),
        hz(pitch),
        0.46,
        0.13,
        "triangle",
      ),
    );
  }
}

export class Audio {
  private synth?: Synth;
  private unavailable = false;
  music = true;
  effects = true;

  unlock() {
    if (this.unavailable) return;
    try {
      this.synth ??= new Synth();
    } catch {
      this.unavailable = true;
      return;
    }
    if (this.synth.ctx.state === "suspended") {
      // Playback is optional if the browser declines the gesture.
      void this.synth.ctx.resume().catch(() => {
        this.unavailable = true;
      });
    }
  }

  volume(playing: boolean) {
    const s = this.synth;
    if (!s) return;
    s.music.gain.setTargetAtTime(
      this.music && playing ? 0.8 : 0,
      s.ctx.currentTime,
      0.025,
    );
    s.effects.gain.setTargetAtTime(
      this.effects ? 0.88 : 0,
      s.ctx.currentTime,
      0.01,
    );
  }
  tick(theme: World["id"], interval: number) {
    if (this.music) this.synth?.sequence(theme, interval);
  }
  play(action: Action | "start" | "over", impact: Impact | null = null) {
    if (this.effects) this.synth?.sound(action, impact);
  }
}
