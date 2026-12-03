/* ==========================================================================
   MfiSerli Radio — визуализатор в такт музыке
   AnalyserNode → общий спектр: низкие (бас), средние, высокие полосы,
   «уровень» громкости и «бит» (всплеск низов). На этом строится вся красота:
   кольца, спектр, свечение обложки, пульс обложки и фон.
   Если браузер не даёт аналог (кросс-доменный поток без CORS) — визуализатор
   переходит в «рифмованный» режим: плавные волны по времени, чтобы страница
   не выглядела мёртвой.
   ========================================================================== */

window.RadioViz = (function () {
  'use strict';

  const BANDS = 64;

  function Visualizer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = null;
    this.ctxAudio = null;
    this.analyser = null;
    this.source = null;
    this.freq = new Uint8Array(0);
    this.time = new Uint8Array(0);
    this.bands = new Float32Array(BANDS);
    this.smooth = new Float32Array(BANDS);
    this.level = 0;
    this.beat = 0;            /* 1 в момент удара, гаснет */
    this.bass = 0;
    this.mids = 0;
    this.treble = 0;
    this.fallback = false;    /* без анализатора */
    this.running = false;
    this.hueBase = 0;
    this.theme = ['#e0b566', '#c8102e'];
    this.showRings = true;
    this.showBars = true;
    this._lastAmp = 0;
    this._beatLock = 0;
    this._raf = null;
    this._t0 = performance.now();
  }

  Visualizer.prototype.attach = function (audioEl) {
    this.audio = audioEl;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { this.fallback = true; return false; }
      if (!this.ctxAudio) this.ctxAudio = new Ctx();
      if (this.source) { try { this.source.disconnect(); } catch (e) {} }
      this.source = this.ctxAudio.createMediaElementSource(audioEl);
      this.analyser = this.ctxAudio.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.72;
      this.analyser.minDecibels = -92;
      this.analyser.maxDecibels = -12;
      this.source.connect(this.analyser);
      this.analyser.connect(this.ctxAudio.destination);
      this.freq = new Uint8Array(this.analyser.frequencyBinCount);
      this.time = new Uint8Array(this.analyser.fftSize);
      this.fallback = false;
      return true;
    } catch (e) {
      /* типичный случай: поток без CORS-заголовков — Web Audio его не пустит.
         Тогда визуализатор работает по «сетке метронома», а музыка играет как обычно. */
      this.fallback = true;
      return false;
    }
  };

  Visualizer.prototype.resume = function () {
    if (this.ctxAudio && this.ctxAudio.state === 'suspended') this.ctxAudio.resume().catch(function () {});
  };

  Visualizer.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    const self = this;
    let last = performance.now();
    function loop(now) {
      if (!self.running) return;
      const dt = Math.min(64, now - last); last = now;
      self.frame(dt, now);
      self._raf = requestAnimationFrame(loop);
    }
    this._raf = requestAnimationFrame(loop);
  };

  Visualizer.prototype.stop = function () {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  };

  /* ---------- снять показания ---------- */
  Visualizer.prototype.sample = function () {
    const n = this.bands.length;
    if (this.analyser && !this.fallback) {
      this.analyser.getByteFrequencyData(this.freq);
      this.analyser.getByteTimeDomainData(this.time);
      /* логарифмическая шкала: больше низов и середины, как слышит человек */
      const bins = this.freq.length;
      for (let i = 0; i < n; i++) {
        const lo = Math.floor(Math.pow(i / n, 1.8) * bins * 0.72);
        const hi = Math.max(lo + 1, Math.floor(Math.pow((i + 1) / n, 1.8) * bins * 0.72));
        let sum = 0;
        for (let j = lo; j < hi && j < bins; j++) sum += this.freq[j];
        this.bands[i] = (sum / Math.max(1, hi - lo)) / 255;
      }
      let peak = 0, sumAll = 0;
      for (let i = 0; i < this.time.length; i++) {
        const v = Math.abs(this.time[i] - 128) / 128;
        if (v > peak) peak = v;
        sumAll += v;
      }
      this.level = Math.min(1, peak * 1.15);
      this.bass = this.avg(0, 6);
      this.mids = this.avg(6, 26);
      this.treble = this.avg(26, 64);
      /* бит: резкий рост низов на фоне общей громкости */
      const amp = this.bass * (0.55 + sumAll / this.time.length);
      if (amp > this._lastAmp * 1.22 && amp > 0.055 && performance.now() - this._beatLock > 190) {
        this.beat = 1;
        this._beatLock = performance.now();
      }
      this._lastAmp = this._lastAmp * 0.82 + amp * 0.18;
    } else {
      /* запасной режим: мягкие волны, чтобы страница дышала, когда анализа нет */
      const t = (performance.now() - this._t0) / 1000;
      for (let i = 0; i < n; i++) {
        const w = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 0.28) * Math.sin(t * 0.53 + i * 0.11);
        this.bands[i] = 0.12 + w * 0.35;
      }
      this.level = 0.32 + 0.2 * Math.sin(t * 1.3);
      this.bass = 0.3 + 0.2 * Math.sin(t * 1.9);
      this.mids = 0.28 + 0.16 * Math.sin(t * 1.1 + 1);
      this.treble = 0.22 + 0.12 * Math.sin(t * 0.9 + 2);
      if (Math.sin(t * 3.4) > 0.94) this.beat = 1;
    }
    this.beat *= 0.9;
    for (let i = 0; i < n; i++) {
      const target = this.bands[i];
      this.smooth[i] = this.smooth[i] * 0.62 + target * 0.38;      /* сглаживание «на глаз» */
    }
  };

  Visualizer.prototype.avg = function (a, b) {
    let s = 0, n = 0;
    for (let i = a; i < b && i < this.bands.length; i++) { s += this.bands[i]; n++; }
    return n ? s / n : 0;
  };

  Visualizer.prototype.frame = function (dt, now) {
    this.sample();
    const c = this.canvas, ctx = this.ctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || 1, h = c.clientHeight || 1;
    if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
      c.width = Math.floor(w * dpr); c.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2, cy = h / 2;
    const R = Math.min(w, h) * 0.235;
    const [c1, c2] = this.theme;

    /* 1. мягкое свечение позади обложки */
    const glowR = R * (1.35 + this.bass * 0.55 + this.beat * 0.1);
    const g = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, glowR * 1.35);
    g.addColorStop(0, hexA(c1, 0.30 + this.bass * 0.25));
    g.addColorStop(0.55, hexA(c2, 0.13 + this.mids * 0.12));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, glowR * 1.35, 0, Math.PI * 2); ctx.fill();

    /* 2. кольца, которые «расходятся» на удар */
    if (this.showRings) {
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 3; k++) {
      const phase = (now / 1000 + k * 0.33) % 1;
      const rr = R * (1.06 + phase * (0.85 + this.bass * 0.7));
      ctx.strokeStyle = hexA(k % 2 ? c2 : c1, (1 - phase) * (0.32 + this.beat * 0.45));
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    }

    /* 3. радиальный спектр вокруг обложки */
    const N = this.smooth.length;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    const inner = R * 1.035;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 - Math.PI / 2;
      const v = this.smooth[i];
      const len = 2 + v * Math.min(w, h) * 0.22 + this.beat * 4;
      const x1 = cx + Math.cos(a) * inner, y1 = cy + Math.sin(a) * inner;
      const x2 = cx + Math.cos(a) * (inner + len), y2 = cy + Math.sin(a) * (inner + len);
      const mix = i / N;
      ctx.strokeStyle = hexA(mixColor(c1, c2, mix), 0.35 + v * 0.6);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    /* 4. «капли» по кругу: большие кружки на сильных полосах */
    for (let i = 0; i < N; i += 4) {
      const v = this.smooth[i];
      if (v < 0.42) continue;
      const a = (i / N) * Math.PI * 2 - Math.PI / 2;
      const r0 = inner + v * Math.min(w, h) * 0.22 + 12;
      const x = cx + Math.cos(a) * r0, y = cy + Math.sin(a) * r0;
      ctx.fillStyle = hexA(mixColor(c1, c2, i / N), (v - 0.4) * 1.1);
      ctx.beginPath(); ctx.arc(x, y, 1.6 + v * 4, 0, Math.PI * 2); ctx.fill();
    }
    }

    /* 5. горизонтальный спектр внизу — для «клубного» ощущения */
    if (!this.showBars) return;
    const baseY = h - 1;
    const bw = w / BANDS;
    for (let i = 0; i < BANDS; i++) {
      const v = this.smooth[i];
      const bh = v * Math.min(h * 0.2, 118);
      const x = i * bw;
      const grd = ctx.createLinearGradient(0, baseY - bh, 0, baseY);
      grd.addColorStop(0, hexA(mixColor(c1, c2, i / BANDS), 0.85));
      grd.addColorStop(1, hexA(c2, 0.12));
      ctx.fillStyle = grd;
      ctx.fillRect(x + bw * 0.16, baseY - bh, Math.max(1, bw * 0.68), bh);
    }
  };

  /* ---------- утилиты цвета ---------- */
  function hexA(hex, a) {
    const c = parseHex(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
  }
  function parseHex(hex) {
    const h = String(hex || '#e0b566').replace('#', '');
    const v = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    return [parseInt(v.slice(0, 2), 16) || 0, parseInt(v.slice(2, 4), 16) || 0, parseInt(v.slice(4, 6), 16) || 0];
  }
  function mixColor(a, b, t) {
    const A = parseHex(a), B = parseHex(b);
    const r = Math.round(A[0] + (B[0] - A[0]) * t);
    const g = Math.round(A[1] + (B[1] - A[1]) * t);
    const bl = Math.round(A[2] + (B[2] - A[2]) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  return { Visualizer: Visualizer, hexA: hexA, mixColor: mixColor };
})();
