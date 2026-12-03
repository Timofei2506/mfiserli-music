/* ==========================================================================
   MfiSerli Radio — караоке
   Тексты с таймкодами берём у lrclib.net (открытая база, CORS открыт).
   Эфир не отдаёт позицию трека, поэтому опорная точка — момент, когда страница
   узнала о смене песни, плюс поправка «отставания» (её подбирает слушатель
   кнопкой «синхронизировать»). Строки подсвечиваются по таймкодам.

   Если у трека нет синхронного текста — показываем обычный текст без подсветки,
   а если нет и его — честно говорим, что текста нет.
   ========================================================================== */

window.RadioKaraoke = (function () {
  'use strict';

  const API = 'https://lrclib.net/api';

  /* ---------- разбор LRC ---------- */
  function parseLrc(text) {
    const out = [];
    String(text || '').split('\n').forEach((line) => {
      const m = /^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\](.*)$/.exec(line.trim());
      if (!m) return;
      const ms = parseInt(m[1], 10) * 60000 + parseInt(m[2], 10) * 1000 + parseInt((m[3] || '0').padEnd(3, '0').slice(0, 3), 10);
      const body = m[4].replace(/^\s+/, '');
      if (!body) return;                       /* пустые строки не нужны */
      /* в одной строке может быть несколько таймкодов: [00:12.3][00:45.6] текст */
      out.push({ t: ms, text: body });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  /* у lrclib бывают строки с несколькими таймкодами в одной строке */
  function parseLrcMulti(text) {
    const out = [];
    String(text || '').split('\n').forEach((line) => {
      const times = [];
      let rest = line.trim();
      let m;
      while ((m = /^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/.exec(rest))) {
        times.push(parseInt(m[1], 10) * 60000 + parseInt(m[2], 10) * 1000 + parseInt((m[3] || '0').padEnd(3, '0').slice(0, 3), 10));
        rest = rest.slice(m[0].length);
      }
      const body = rest.replace(/^\s+/, '');
      if (!body) return;
      if (!times.length) return;
      times.forEach(function (t) { out.push({ t: t, text: body }); });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  /* ---------- поиск у lrclib ---------- */
  function cleanArtist(a) { return String(a || '').replace(/\s*(feat\.?|ft\.?|при уч\.).*$/i, '').split(/[,&]/)[0].trim(); }
  function cleanTitle(t) {
    return String(t || '')
      .replace(/\s*\((?:Record|Radio|Original|Official)[^)]*\)/ig, '')
      .replace(/\s*\[[^\]]*\]/g, '')
      .replace(/\s+[-–—]\s+(Record Mix|Radio Edit|Remix).*$/i, '')
      .trim();
  }

  function fetchJson(url, ms) {
    const ctrl = window.AbortController ? new AbortController() : null;
    const timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 7000);
    return fetch(url, { signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
      clearTimeout(timer);
      return r.ok ? r.json() : null;
    }).catch(function () { clearTimeout(timer); return null; });
  }

  /* похожесть названий: сравниваем по буквам и цифрам без регистра */
  function norm(s) { return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function sameTitle(a, b) {
    const A = norm(a), B = norm(b);
    if (!A || !B) return true;                      /* сверять нечего */
    if (A === B) return true;
    return A.indexOf(B) >= 0 || B.indexOf(A) >= 0;  /* «Dive Into Me» ⊂ «Dive Into Me (feat. X)» */
  }
  function sameArtist(a, b) {
    const A = norm(a), B = norm(b);
    if (!A || !B) return true;
    return A.indexOf(B) >= 0 || B.indexOf(A) >= 0;
  }

  function pickBest(list, wantDur, wantTitle, wantArtist) {
    if (!Array.isArray(list) || !list.length) return null;
    /* сначала отбрасываем явно чужие песни: важно, иначе на запрос с артистом
       без совпадений база вернёт случайный похожий результат */
    let pool = list.filter(function (x) { return sameTitle(x.trackName, wantTitle) && sameArtist(x.artistName, wantArtist); });
    if (!pool.length) pool = list.filter(function (x) { return sameTitle(x.trackName, wantTitle); });
    if (!pool.length) return null;
    const withSync = pool.filter(function (x) { return x.syncedLyrics; });
    if (withSync.length) pool = withSync;
    if (wantDur) {
      pool.sort(function (a, b) { return Math.abs((a.duration || 0) - wantDur) - Math.abs((b.duration || 0) - wantDur); });
    }
    return pool[0];
  }

  /* ищем текст: сначала точной парой артист+название, потом просто названием */
  function findLyrics(meta, opts) {
    opts = opts || {};
    const artist = cleanArtist(meta.artist);
    const title = cleanTitle(meta.title);
    if (!title) return Promise.resolve(null);
    const wantDur = opts.durationSec || 0;
    const exact = API + '/search?artist_name=' + encodeURIComponent(artist) + '&track_name=' + encodeURIComponent(title);
    return fetchJson(exact).then(function (r1) {
      const hit = pickBest(r1, wantDur, title, artist);
      if (hit) return hit;
      const loose = API + '/search?q=' + encodeURIComponent((artist ? artist + ' ' : '') + title);
      return fetchJson(loose).then(function (r2) { return pickBest(r2, wantDur, title, artist); });
    }).then(function (hit) {
      if (!hit) return null;
      const lines = hit.syncedLyrics ? parseLrcMulti(hit.syncedLyrics) : [];
      return {
        id: hit.id,
        synced: !!hit.syncedLyrics,
        lines: lines,
        plain: hit.plainLyrics || (hit.syncedLyrics ? hit.syncedLyrics.replace(/\[[^\]]*\]/g, '').trim() : ''),
        duration: hit.duration || 0,
        instrumental: !!hit.instrumental,
        title: hit.trackName,
        artist: hit.artistName,
      };
    });
  }

  /* ---------- состояние проигрывания текста ---------- */
  function Player(box) {
    this.box = box;
    this.lines = [];
    this.plain = '';
    this.synced = false;
    this.startedAt = 0;       /* performance.now(), когда песня, по нашей оценке, началась */
    this.delay = 0;           /* поправка на буфер HLS, мс */
    this.index = -1;
    this.raf = null;
    this.onIndex = null;
  }

  Player.prototype.set = function (data, startedAt, delay) {
    this.stop();
    this.lines = (data && data.lines) || [];
    this.plain = (data && data.plain) || '';
    this.synced = !!(data && data.synced && this.lines.length);
    this.title = (data && data.title) || '';
    this.artist = (data && data.artist) || '';
    this.startedAt = startedAt || performance.now();
    this.delay = delay || 0;
    this.index = -1;
    this.render();
    if (this.synced) this.loop();
  };

  Player.prototype.setDelay = function (ms) { this.delay = ms; };

  Player.prototype.timeMs = function () { return performance.now() - this.startedAt - this.delay; };

  Player.prototype.loop = function () {
    const self = this;
    function tick() {
      const t = self.timeMs();
      let idx = -1;
      for (let i = 0; i < self.lines.length; i++) { if (self.lines[i].t <= t) idx = i; else break; }
      if (idx !== self.index) { self.index = idx; self.highlight(); if (self.onIndex) self.onIndex(idx, self.lines[idx] || null); }
      self.raf = requestAnimationFrame(tick);
    }
    this.raf = requestAnimationFrame(tick);
  };

  Player.prototype.stop = function () {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  };

  Player.prototype.render = function () {
    const b = this.box;
    if (!b) return;
    const head = (this.artist || this.title)
      ? '<div class="k-head"><b>' + escapeHtml(this.title || '') + '</b>' +
        (this.artist ? '<span>' + escapeHtml(this.artist) + '</span>' : '') + '</div>'
      : '';
    if (this.synced) {
      b.innerHTML = head + '<div class="k-lines">' + this.lines.map(function (l, i) {
        return '<p class="k-line" data-i="' + i + '">' + escapeHtml(l.text) + '</p>';
      }).join('') + '</div>';
      this.highlight();
      return;
    }
    if (this.plain) {
      b.innerHTML = head + '<div class="k-plain">' + this.plain.split('\n').map(function (l) {
        return '<p>' + escapeHtml(l) + '</p>';
      }).join('') + '<p class="k-note">Текст без таймкодов — подсветка по строкам недоступна.</p></div>';
      return;
    }
    b.innerHTML = '<div class="k-empty"><p>Текста для этой песни в открытой базе нет.</p><p class="k-note">Можно подпеть по памяти — визуализатор всё равно в такт.</p></div>';
  };

  Player.prototype.highlight = function () {
    const b = this.box;
    if (!b) return;
    const rows = b.querySelectorAll('.k-line');
    if (!rows.length) return;
    for (let i = 0; i < rows.length; i++) rows[i].classList.remove('is-now', 'is-past');
    const cur = this.index;
    for (let i = 0; i < rows.length; i++) {
      if (i < cur) rows[i].classList.add('is-past');
      if (i === cur) rows[i].classList.add('is-now');
    }
    const now = rows[Math.max(0, cur)];
    if (now) {
      /* Прокручиваем только окно текста: scrollIntoView дёргал бы всю страницу
         и уводил экран вниз при каждой новой строке. */
      const box = b;
      const top = now.offsetTop - box.clientHeight / 2 + now.offsetHeight / 2;
      try { box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
      catch (e) { box.scrollTop = Math.max(0, top); }
    }
  };

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  return { findLyrics: findLyrics, Player: Player, parseLrcMulti: parseLrcMulti };
})();
