/** Everything you hear is synthesised, so there is nothing to download. Off until asked for. */
const N: Record<string, number> = { G3: 55, C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, Bb4: 70, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77, G5: 79 };

// Traditional carols, as [note, beats].
const TUNES = [
  "E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 1 E5 1 D5 1 D5 1 E5 1 D5 2 G5 2 E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 1 G5 1 G5 1 F5 1 D5 1 C5 4",
  "G5 1.5 F5 .5 E5 1 D5 1 C5 1 D5 1 E5 1 C5 1 D5 .5 E5 .5 F5 .5 D5 .5 E5 1.5 D5 .5 C5 1 B4 1 C5 2 G5 1.5 F5 .5 E5 1 D5 1 C5 1 D5 1 E5 1 C5 1 D5 .5 E5 .5 F5 .5 D5 .5 E5 1.5 D5 .5 C5 1 B4 1 C5 3",
  "C4 1 F4 1 F4 .5 G4 .5 F4 .5 E4 .5 D4 1 D4 1 D4 1 G4 1 G4 .5 A4 .5 G4 .5 F4 .5 E4 1 C4 1 C4 1 A4 1 A4 .5 Bb4 .5 A4 .5 G4 .5 F4 1 D4 1 C4 1 D4 1 G4 1 E4 1 F4 3",
].map((t) => {
  const parts = t.split(" ");
  return Array.from({ length: parts.length / 2 }, (_, i) => [N[parts[i * 2]], Number(parts[i * 2 + 1])]);
});
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class Sound {
  private ctx?: AudioContext;
  private music?: GainNode;
  private effects?: GainNode;
  private timer = 0;
  private tune = 0;
  private note = 0;
  private next = 0;
  on = false;

  set(on: boolean) {
    this.on = on;
    if (on && !this.ctx) {
      this.ctx = new AudioContext();
      this.music = this.ctx.createGain();
      this.effects = this.ctx.createGain();
      this.effects.gain.value = 0.35;
      this.music.gain.value = 0;
      this.music.connect(this.ctx.destination);
      this.effects.connect(this.ctx.destination);
    }
    window.clearInterval(this.timer);
    if (!this.ctx) return;
    if (on) {
      void this.ctx.resume();
      this.next = this.ctx.currentTime + 0.2;
      this.timer = window.setInterval(() => this.schedule(), 120);
    } else void this.ctx.suspend();
  }

  /** Carols play on 34th Street and fade as you walk away. */
  distance(metres: number) {
    if (this.on && this.music && this.ctx)
      this.music.gain.setTargetAtTime(0.16 / (1 + (metres / 22) ** 2), this.ctx.currentTime, 0.3);
  }

  private schedule() {
    while (this.next < this.ctx!.currentTime + 0.4) {
      const tune = TUNES[this.tune];
      const [midi, beats] = tune[this.note];
      this.bell(hz(midi), this.next, 1.3, this.music!);
      if (this.note % 2 === 0) this.bell(hz(midi - 12), this.next, 0.7, this.music!, 0.4);
      this.next += beats * 0.34;
      if (++this.note === tune.length) {
        this.note = 0;
        this.tune = (this.tune + 1) % TUNES.length;
        this.next += 1.6;
      }
    }
  }

  private bell(f: number, t: number, len: number, out: GainNode, level = 1, type: OscillatorType = "sine") {
    const c = this.ctx!;
    for (const [mult, g] of [[1, 0.6], [2.01, 0.22], [4.1, 0.1]]) {
      const o = c.createOscillator();
      const v = c.createGain();
      o.type = type;
      o.frequency.value = f * mult;
      v.gain.setValueAtTime(0, t);
      v.gain.linearRampToValueAtTime(g * level, t + 0.008);
      v.gain.exponentialRampToValueAtTime(0.0001, t + len / mult ** 0.5);
      o.connect(v).connect(out);
      o.start(t);
      o.stop(t + len);
    }
  }

  private noise(len: number, freq: number, level: number) {
    const c = this.ctx!;
    const buffer = c.createBuffer(1, c.sampleRate * len, c.sampleRate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const s = c.createBufferSource();
    s.buffer = buffer;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = level;
    s.connect(f).connect(g).connect(this.effects!);
    s.start();
  }

  play(name: "switch" | "flamingo" | "knock" | "pins" | "roll" | "boom" | "all" | "bike") {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this.effects!;
    if (name === "switch") {
      this.noise(0.08, 1800, 3);
      [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => this.bell(hz(m), t + 0.2 + i * 0.14, 1.6, out, 0.6));
    }
    if (name === "flamingo") [76, 79, 84].forEach((m, i) => this.bell(hz(m), t + i * 0.09, 0.8, out, 0.9));
    if (name === "all") [72, 76, 79, 84, 79, 84, 88].forEach((m, i) => this.bell(hz(m), t + i * 0.13, 1.4, out, 0.9));
    if (name === "bike") [0, 0.09, 0.18, 0.42, 0.51, 0.6].forEach((d) => this.bell(2350, t + d, 0.5, out, 0.5, "triangle"));
    if (name === "knock") [0, 140, 280].forEach((ms) => window.setTimeout(() => this.on && this.noise(0.09, 420, 5), ms));
    if (name === "pins") [0, 40, 90, 170].forEach((ms) => window.setTimeout(() => this.on && this.noise(0.12, 1300, 4), ms));
    if (name === "roll") this.noise(1.1, 160, 5);
    if (name === "boom") this.noise(0.9, 110, 7);
  }

  dispose() {
    window.clearInterval(this.timer);
    void this.ctx?.close();
  }
}
