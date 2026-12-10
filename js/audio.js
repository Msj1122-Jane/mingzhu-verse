/* 声音：优先放 config.js 里 AUDIO 列的音频文件；文件缺失或还没载好时，退回现场合成的音效。 */
import { AUDIO, SYS } from './config.js';

/* 摇盒录音里每一下碰撞的起点（秒），长按时随机抽着放 */
const HITS = [0.13, 0.25, 0.45, 0.87, 0.98, 1.13, 1.23, 1.49, 1.81, 2.13, 2.45];
const small = matchMedia('(max-width: 760px)').matches;

export class Sound {
  constructor() {
    this.ctx = null;
    this.world = 'cyber';
    this.muted = false;
    this.current = null;
    this.want = null;          // 现在该放哪首配乐
    this.tracks = {};
    this.bufs = {};
    this.live = {};
    this.lastHit = 0;
    this.pulse = 0; this.slow = 0;
    // 音效很小，先下载；配乐等真正要放时再下载
    const dec = window.OfflineAudioContext && new OfflineAudioContext(1, 1, 44100);   // 不用等点击就能先解码
    if (dec) new Set(Object.values(AUDIO.sfx).map((c) => c.src)).forEach(async (src) => {
      const data = await this._fetch(src);
      if (data) this.bufs[src] = await dec.decodeAudioData(data).catch(() => null);
    });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  _fetch(src, left = 2) {
    return fetch(src).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .catch((e) => {
        if (left && e.message !== '404') return new Promise((r) => setTimeout(r, 1500)).then(() => this._fetch(src, left - 1));   // 网络抖一下就再试
        console.warn('[MINGZHU] 音频载入失败，改用合成声：', src, e.message); return null; });
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.verb = ctx.createConvolver();
    this.verb.buffer = this._impulse(2.4, 2.6);
    this.verbSend = ctx.createGain();
    this.verbSend.gain.value = 0.22;
    this.verbSend.connect(this.verb).connect(this.master);
    this.noise = this._noiseBuffer();
    this.duckBus = ctx.createGain();
    this.duckBus.connect(this.master);
    this.ana = ctx.createAnalyser();
    this.ana.fftSize = 1024; this.ana.smoothingTimeConstant = 0.2;
    this.bins = new Uint8Array(5);
    this.duckBus.connect(this.ana);
    if (this.want) this._startMusic(this.want);
  }

  /* ---------- 音频文件 ---------- */
  _play(name, o = {}) {
    const c = { ...AUDIO.sfx[name], ...o }, buf = this.bufs[c.src];
    if (!buf) return null;
    const ctx = this.ctx, t = ctx.currentTime + (c.at ?? 0), s = ctx.createBufferSource(), g = ctx.createGain();
    const len = Math.min(c.len ?? 9, buf.duration - c.from), fade = Math.min(c.fade ?? 0.05, len);
    s.buffer = buf;
    g.gain.setValueAtTime(c.vol, t);
    g.gain.setValueAtTime(c.vol, t + len - fade);
    g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(g).connect(this.master);
    s.start(t, c.from, len);
    if (c.solo) {                                  // 同名的只留最新一个，不叠在一起
      const old = this.live[name];
      if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, 0.03); }
      this.live[name] = { g };
    }
    this.played?.(name);
    return s;
  }

  /* 切换配乐：两首都在循环，只是此起彼伏地调音量 */
  music(name) {
    if (this.want === name) return;
    this.want = name;
    if (!this.ctx) return;
    Object.entries(this.tracks).forEach(([k, tr]) => { if (k !== name) tr.g?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); });
    if (name) this._startMusic(name);
  }
  async _startMusic(name) {
    const c = AUDIO.music[name], ctx = this.ctx;
    const tr = this.tracks[name] ??= {};
    if (!tr.job) tr.job = (async () => {
      const data = await this._fetch(c.src);
      if (!data) { tr.job = null; return; }
      // 手机上用低一档采样率解码，省内存
      const dec = small ? new OfflineAudioContext(2, 1, 32000) : ctx;
      const buf = await dec.decodeAudioData(data).catch(() => null);
      if (!buf) return;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; s.loopStart = 0.05; s.loopEnd = Math.min((c.end ?? buf.duration) + 0.05, buf.duration);   // 跳过 mp3 开头那一小截空白
      g.gain.value = 0;
      s.connect(g).connect(this.duckBus);
      s.start();
      tr.g = g;
    })();
    await tr.job;
    if (this.want === name) tr.g?.gain.setTargetAtTime(c.vol, ctx.currentTime, 0.5);
  }
  /* 关键时刻把配乐压低几秒，让音效站到前面 */
  duck(sec, to = 0.25) {
    if (!this.ctx) return;
    const g = this.duckBus.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    if (sec > 0) g.setTargetAtTime(to, t, 0.07);
    g.setTargetAtTime(1, t + sec, 0.4);
  }
  /* 配乐低频的鼓点，0~1；首页标题和人物跟着它动 */
  beat() {
    if (!this.ana || !this.want) return 0;
    this.ana.getByteFrequencyData(this.bins);
    const e = (this.bins[1] + this.bins[2] + this.bins[3]) / 765;
    this.pulse = Math.max(this.pulse * 0.88, Math.min(1, Math.max(0, (e - this.slow - 0.03) * 7)));
    this.slow += (e - this.slow) * 0.06;
    return this.pulse;
  }
  setWorld(w) { this.world = w; }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.7; }
  get ok() { return this.ctx && !this.muted; }

  _impulse(sec, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }
  _noiseBuffer() {
    const ctx = this.ctx, n = ctx.sampleRate;
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _out(node, wet = 0.3) {
    node.connect(this.master);
    if (wet > 0) { const s = this.ctx.createGain(); s.gain.value = wet; node.connect(s).connect(this.verbSend); }
  }
  _tone({ type = 'sine', f = 440, f2 = null, t = 0, a = 0.003, d = 0.15, v = 0.2, wet = 0.25, filter = null, detune = 0 }) {
    const ctx = this.ctx, now = ctx.currentTime + t;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, now);
    o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + a + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + a);
    g.gain.exponentialRampToValueAtTime(0.0001, now + a + d);
    let n = o;
    if (filter) { const fl = ctx.createBiquadFilter(); Object.assign(fl, { type: filter.type }); fl.frequency.value = filter.f; fl.Q.value = filter.q ?? 1; n = o.connect(fl); }
    n.connect(g);
    this._out(g, wet);
    o.start(now); o.stop(now + a + d + 0.05);
  }
  _noise({ t = 0, a = 0.002, d = 0.08, v = 0.3, type = 'bandpass', f = 2000, f2 = null, q = 1, wet = 0.2 }) {
    const ctx = this.ctx, now = ctx.currentTime + t;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.frequency.setValueAtTime(f, now); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + a + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + a);
    g.gain.exponentialRampToValueAtTime(0.0001, now + a + d);
    s.connect(fl).connect(g);
    this._out(g, wet);
    s.start(now, Math.random() * 0.5); s.stop(now + a + d + 0.05);
  }

  /* ---------- 界面 ---------- */
  tick() {
    if (!this.ok || this._play('tick')) return;
    if (this.world === 'cyber') this._tone({ type: 'square', f: 2600, d: 0.012, v: 0.05, wet: 0, filter: { type: 'highpass', f: 1500 } });
    else this._noise({ f: 2400, q: 6, d: 0.018, v: 0.12, wet: 0.1 });
  }
  hover(i = 0) {
    if (!this.ok || this._play('hover', { solo: true })) return;
    const notes = this.world === 'cyber' ? [880, 988, 1175, 1319] : [523, 587, 659, 784];
    if (this.world === 'cyber') this._tone({ type: 'triangle', f: notes[i % 4] * 2, d: 0.05, v: 0.04, wet: 0.1 });
    else this._tone({ type: 'sine', f: notes[i % 4], d: 0.25, v: 0.05, wet: 0.35 });
  }
  toggle() {
    if (!this.ok || this._play('flip', { solo: true })) return;
    this._noise({ f: 900, q: 2, d: 0.03, v: 0.35, wet: 0.05 });
    this._tone({ type: 'sine', f: 140, f2: 70, d: 0.08, v: 0.25, wet: 0 });
  }
  whoosh(to) {
    if (!this.ok) return;
    if (to === 'cyber') {
      this._noise({ type: 'bandpass', f: 300, f2: 6000, q: 3, a: 0.25, d: 0.35, v: 0.25 });
      this._tone({ type: 'sawtooth', f: 55, f2: 220, a: 0.2, d: 0.4, v: 0.08, filter: { type: 'lowpass', f: 900 } });
      this._tone({ type: 'square', f: 1760, t: 0.5, d: 0.08, v: 0.04 });
    } else {
      this._noise({ type: 'lowpass', f: 4000, f2: 400, q: 0.7, a: 0.15, d: 0.6, v: 0.22, wet: 0.5 });
      [392, 494, 587].forEach((f, k) => this._tone({ f, t: 0.35 + k * 0.07, d: 1.2, v: 0.06, wet: 0.6 }));
    }
  }

  /* ---------- 盲盒 ---------- */
  shake() {
    if (!this.ok || this._play('shake', { solo: true })) return;
    this.rattle(0.9);
  }
  rattle(p = 0.6) {
    if (!this.ok) return;
    if (this.bufs[AUDIO.sfx.shake.src]) {
      if (this.ctx.currentTime - this.lastHit < 0.06) return;
      this.lastHit = this.ctx.currentTime;
      this._play('shake', { from: HITS[Math.floor(Math.random() * HITS.length)], len: 0.13, fade: 0.05, vol: AUDIO.sfx.shake.vol * (0.35 + p * 0.65) });
      return;
    }
    const n = 2 + Math.round(p * 4);
    for (let k = 0; k < n; k++) {
      const t = k * (0.03 + Math.random() * 0.04);
      if (this.world === 'cyber') this._noise({ t, f: 3200 + Math.random() * 2000, q: 8, d: 0.025, v: 0.18 * p, wet: 0.05 });
      else this._noise({ t, f: 700 + Math.random() * 500, q: 3, d: 0.05, v: 0.3 * p, wet: 0.1 });
    }
  }
  charge(dur = 1, ssr = false) {
    if (!this.ok) return;
    this.duck(ssr ? 6 : dur + 2, ssr ? 0.12 : 0.3);
    if (this.world === 'cyber') {
      this._tone({ type: 'sawtooth', f: 60, f2: ssr ? 900 : 600, a: dur * 0.9, d: 0.1, v: 0.09, filter: { type: 'lowpass', f: 1400, q: 6 } });
      this._noise({ type: 'highpass', f: 2000, f2: 9000, a: dur, d: 0.05, v: 0.1 });
    } else {
      for (let k = 0; k < dur * 12; k++) this._noise({ t: k / 12, f: 900, q: 2, d: 0.04, v: 0.05 + 0.2 * (k / (dur * 12)), wet: 0.1 });
      this._tone({ f: 196, f2: 392, a: dur, d: 0.2, v: 0.05, wet: 0.4 });
    }
  }
  ssrPause() {
    if (!this.ok || this._play('revealSsr')) return;
    this._tone({ f: 55, d: 1.6, a: 0.05, v: 0.25, wet: 0.6 });
    [1318, 1760, 2093, 2637].forEach((f, k) => this._tone({ f, t: 0.1 + k * 0.12, d: 1.4, v: 0.04, wet: 0.8 }));
  }
  burst(ssr = false) {
    if (!this.ok) return;
    if (this._play('lidPop')) {
      if (!ssr) this._play('reveal');
      this._tone({ type: 'sine', f: 120, f2: 36, d: 0.4, v: 0.35, wet: 0.05 });   // 垫一下低频，爆开更有分量
      return;
    }
    if (this.world === 'cyber') {
      this._tone({ type: 'sine', f: 120, f2: 32, d: 0.5, v: 0.6, wet: 0.1 });
      this._noise({ type: 'highpass', f: 1200, d: 0.5, v: 0.35, wet: 0.4 });
      const chord = ssr ? [523, 659, 784, 1047, 1319] : [440, 554, 659, 880];
      chord.forEach((f, k) => this._tone({ type: 'square', f, t: 0.02 + k * 0.025, d: ssr ? 1.6 : 0.7, v: 0.035, wet: 0.5, filter: { type: 'lowpass', f: 3200 } }));
    } else {
      this._noise({ type: 'bandpass', f: 1500, f2: 400, q: 1.2, d: 0.25, v: 0.45, wet: 0.2 });
      this._tone({ f: 90, f2: 50, d: 0.3, v: 0.3, wet: 0.1 });
      const chord = ssr ? [392, 523, 659, 784, 1047, 1319] : [392, 494, 587, 784];
      chord.forEach((f, k) => this._tone({ type: 'sine', f, t: 0.08 + k * 0.07, d: 1.4, v: 0.09, wet: 0.6 }));
      chord.forEach((f, k) => this._tone({ type: 'sine', f: f * 4, t: 0.08 + k * 0.07, d: 0.15, v: 0.02, wet: 0.3 }));
    }
  }
  shutter() {
    if (!this.ok || this._play('shutter', { solo: true })) return;
    this.unlock001();
  }
  unlock001() {
    if (!this.ok) return;
    [659, 880, 1319].forEach((f, k) => this._tone({ type: this.world === 'cyber' ? 'triangle' : 'sine', f, t: k * 0.09, d: 0.9, v: 0.07, wet: 0.6 }));
  }

  /* ---------- 语音：有 mp3 播放 mp3，没有就用“小人说话”的合成声 ---------- */
  /* pre / post 的素材：AUDIO.sfx 里的音效，或 SYS 里的系统播报。返回 { len, start(秒后) } */
  async _side(name) {
    if (!name) return null;
    const def = SYS[name], fx = AUDIO.sfx[def ? def.sfx : name] && (def ? def.sfx : name);
    if (fx) return { len: AUDIO.sfx[fx].len, start: (t) => this._play(fx, { at: t }) };
    const buf = def?.src && await this.loadVoice(def.src);
    return buf ? { len: buf.duration, start: (t) => this._say(buf, t) } : null;
  }
  _say(buf, t = 0) {
    const g = this.ctx.createGain(), s = this.ctx.createBufferSource();
    g.gain.value = 0.95;
    s.buffer = buf; s.connect(g).connect(this.master); s.start(this.ctx.currentTime + t);
    return s;
  }
  /* 依次放 pre（警报或播报）→ 她的声音 → post。返回每一段多少毫秒 { lead, main, tail } */
  async speak(text, src, pre, post) {
    this.stopVoice();
    const id = this.voiceId = {};
    if (src && this.ctx) {
      // 网慢时最多等 1.2 秒，等不到就先出字幕，点了不能没反应
      const soon = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 1200))]);
      const [a, buf, b] = await Promise.all([this._side(pre), this.loadVoice(src), this._side(post)].map(soon));
      if (this.voiceId !== id) return null;        // 等文件的时候已经点了别的
      if (buf) {
        const lead = a ? a.len + 0.1 : 0, tail = b ? b.len + 0.15 : 0, all = lead + buf.duration + tail;
        this.current = [a?.start(0), this._say(buf, lead), b?.start(lead + buf.duration + 0.15)];
        this.busyTo = this.ctx.currentTime + all;
        this.duck(all, 0.45);                      // 说话时配乐压低，说完自动恢复
        this.played?.(src.split('/').pop());
        return { voiced: true, lead: lead * 1000, main: buf.duration * 1000, tail: tail * 1000 };
      }
    }
    if (!this.ok) return { lead: 0, main: 0, tail: 0 };
    const chars = [...text].filter((c) => !/[\s，。、！？：（）“”…,.!?]/.test(c));
    const step = this.world === 'cyber' ? 0.062 : 0.078;
    const baseF = this.world === 'cyber' ? 620 : 440;
    chars.slice(0, 26).forEach((c, k) => {
      const code = c.charCodeAt(0);
      const f = baseF * Math.pow(2, ((code % 7) - 3) / 12) * (k === chars.length - 1 ? 0.84 : 1);
      if (this.world === 'cyber') this._tone({ type: 'square', f, t: k * step, d: 0.045, v: 0.03, wet: 0.08, filter: { type: 'bandpass', f: 1400, q: 2 } });
      else this._tone({ type: 'triangle', f, t: k * step, a: 0.01, d: 0.07, v: 0.07, wet: 0.25 });
    });
    return { lead: 0, main: Math.min(chars.length, 26) * step * 1000, tail: 0 };
  }
  /* 单独放一条系统播报，返回毫秒数；她正在说话时不插嘴，返回 0 */
  async sys(line) {
    if (!this.ok || !line?.src || this.talking) return 0;
    const id = this.voiceId = {};
    const buf = await Promise.race([this.loadVoice(line.src), new Promise((r) => setTimeout(r, 800))]);
    if (!buf || this.voiceId !== id || this.muted) return 0;
    this.current?.forEach((s) => { try { s?.stop(); } catch { /* 已经放完 */ } });
    this.current = [this._say(buf)];
    this.busyTo = this.ctx.currentTime + buf.duration;
    this.duck(buf.duration, 0.5);
    this.played?.(line.src.split('/').pop());
    return buf.duration * 1000;
  }
  get talking() { return !!this.current && this.ctx.currentTime < this.busyTo; }
  stopVoice() {
    this.voiceId = null;
    if (!this.current) return;
    this.current.forEach((s) => { try { s?.stop(); } catch { /* 已经放完 */ } });
    this.current = null;
    this.duck(0);
  }
  /* 配音提前取回来，点的时候不用等 */
  loadVoice(src) {
    this.voices ??= {};
    return this.voices[src] ??= this._fetch(src).then((d) => d && new OfflineAudioContext(1, 1, 44100).decodeAudioData(d)).catch(() => null)
      .then((b) => { if (!b) delete this.voices[src]; return b; });
  }
}
