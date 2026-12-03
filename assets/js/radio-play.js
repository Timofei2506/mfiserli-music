/* ==========================================================================
   MfiSerli Music — радио на странице площадки
   Плеер живёт в Music, потоки и метаданные отдаёт бэкенд основного сайта
   (/api/radio/*, проксируется через vercel.json — для браузера это свой домен).

   Задачи файла:
   • каталог станций приходит с сервера (одна правда для всех площадок);
   • воспроизведение: MP3 напрямую, HLS через hls.js, Safari — нативно;
   • «сейчас играет»: WebSocket издателя или ICY на сервере;
   • караоке по строкам и визуализация в такт;
   • честный переход на MP3-станцию, если браузер не тянет формат.
   ========================================================================== */

(function () {
  'use strict';

  var API = window.RD_API || '/api/radio';
  var META_WS = 'wss://meta.hostingradio.ru/emg/ws?format=native';
  var DELAY = { hls: 12, icy: 2 };          /* сколько секунд эфира отстаёт звук */

  var $ = function (id) { return document.getElementById(id); };

  var el = {
    root: $('rdPlayer'), canvas: $('rdCanvas'), cover: $('rdCover'), logo: $('rdLogo'),
    station: $('rdStationName'), artist: $('rdArtist'), title: $('rdTitle'), live: $('rdLiveText'),
    play: $('rdPlay'), playIcon: $('rdPlayIcon'), prev: $('rdPrev'), next: $('rdNext'),
    mute: $('rdMute'), volume: $('rdVolume'),
    karaoke: $('rdKaraoke'), karaokeState: $('rdKaraokeState'),
    syncMinus: $('rdSyncMinus'), syncPlus: $('rdSyncPlus'), syncLabel: $('rdSyncLabel'),
    vizToggle: $('rdVizToggle'), vizBars: $('rdVizBars'), vizAurora: $('rdVizAurora'), vizState: $('rdVizState'),
    groups: $('rdGroups'), toast: $('rdToast'), audio: $('rdAudio')
  };
  if (!el.root || !el.audio) return;         /* страница без плеера — ничего не делаем */

  var ICON_PLAY = 'M8 5.5v13l11-6.5z';
  var ICON_PAUSE = 'M7 5h4v14H7zM13 5h4v14h-4z';

  var store = {
    get: function (k, d) { try { return localStorage.getItem(k) || d || ''; } catch (e) { return d || ''; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  var st = {
    stations: [], idx: 0, audio: el.audio, hls: null, ws: null, viz: null, karaoke: null,
    playing: false, volume: 70, delay: DELAY.hls * 1000, manualDelay: 0,
    current: null, songStartAt: 0, lastKey: '', lyricsFor: '', lyricsState: '', lyricsData: null,
    audioTried: false, swapped: false, toastTimer: null
  };

  function station() { return st.stations[st.idx] || { code: '', name: '', group: '', mp3: false, meta: 'ws' }; }

  function toast(text, warn) {
    if (!el.toast) return;
    el.toast.textContent = text;
    el.toast.classList.toggle('warn', !!warn);
    el.toast.classList.add('show');
    clearTimeout(st.toastTimer);
    st.toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 4600);
  }

  function initials(name) {
    var w = String(name || '').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
    return ((w[0] || 'R')[0] + (w[1] ? w[1][0] : '')).toUpperCase();
  }

  /* ---------- каталог станций ---------- */

  function renderStations() {
    var byGroup = {};
    var order = [];
    st.stations.forEach(function (s) {
      var g = s.group || 'Другое';
      if (!byGroup[g]) { byGroup[g] = []; order.push(g); }
      byGroup[g].push(s);
    });
    el.groups.textContent = '';
    order.forEach(function (g) {
      var wrap = document.createElement('div');
      var head = document.createElement('div');
      head.className = 'rd-group-name';
      head.textContent = g;
      var chips = document.createElement('div');
      chips.className = 'rd-chips';
      byGroup[g].forEach(function (s) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'rd-chip';
        b.dataset.code = s.code;
        var dot = document.createElement('i');
        var label = document.createElement('span');
        label.textContent = s.name;
        b.appendChild(dot);
        b.appendChild(label);
        if (!s.mp3) b.title = 'Формат вещания — HLS; некоторые браузеры его не проигрывают';
        b.addEventListener('click', function () { playStation(st.stations.indexOf(s), true); });
        chips.appendChild(b);
      });
      wrap.appendChild(head);
      wrap.appendChild(chips);
      el.groups.appendChild(wrap);
    });
  }

  function markActive() {
    var code = station().code;
    [].forEach.call(el.groups.querySelectorAll('.rd-chip'), function (b) {
      b.classList.toggle('is-active', b.dataset.code === code);
    });
  }

  /* ---------- звук ---------- */

  function bindAudio(a) {
    a.addEventListener('playing', function () {
      st.playing = true; syncPlayUi(); if (st.viz) st.viz.resume();
      el.live.textContent = 'прямой эфир · ' + station().name;
      if (st.viz) el.vizState.textContent = st.viz.fallback ? 'мягкий режим' : 'живой спектр';
    });
    a.addEventListener('play', syncPlayUi);
    a.addEventListener('pause', syncPlayUi);
    a.addEventListener('ended', syncPlayUi);
    a.addEventListener('waiting', function () { if (!a.paused) el.live.textContent = 'буферизация…'; });
    a.addEventListener('stalled', function () { if (!a.paused) el.live.textContent = 'приём прервался…'; });
    a.addEventListener('timeupdate', function () {
      var want = 'прямой эфир · ' + station().name;
      if (!a.paused && el.live.textContent !== want) el.live.textContent = want;
    });
  }

  function syncPlayUi() {
    var a = st.audio;
    var live = !!a && !a.paused && !a.ended;
    st.playing = live;
    el.playIcon.innerHTML = '<path d="' + (live ? ICON_PAUSE : ICON_PLAY) + '"/>';
    el.play.setAttribute('aria-label', live ? 'Пауза' : 'Играть');
    el.play.title = live ? 'Пауза' : 'Играть';
    el.root.classList.toggle('is-playing', live);
  }

  /* новый <audio> на станцию: так накопленный буфер прошлой станции не мешает */
  function freshAudio() {
    var old = st.audio;
    var neu = old.cloneNode(false);
    neu.removeAttribute('src');
    try { old.pause(); } catch (e) {}
    old.removeAttribute('src');
    try { old.load(); } catch (e) {}
    if (old.parentNode) old.parentNode.replaceChild(neu, old);
    st.audio = neu;
    bindAudio(neu);
    st.audio.volume = st.volume / 100;
    st.swapped = true;
    return neu;
  }

  function stopStream() {
    if (st.ws) {
      try { st.ws.onclose = null; st.ws.onerror = null; } catch (e) {}
      try { st.ws.close(); } catch (e) {}
      st.ws = null;
    }
    if (st.hls) { try { st.hls.destroy(); } catch (e) {} st.hls = null; }
    if (st.audio) { try { st.audio.pause(); } catch (e) {} }
    st.audioTried = false;
  }

  function attachViz() {
    if (!st.viz) {
      st.viz = new window.RadioViz.Visualizer(el.canvas);
      st.viz.attach(st.audio);
      st.viz.start();
      el.vizState.textContent = st.viz.fallback ? 'мягкий режим' : 'живой спектр';
    }
    st.viz.theme = ['#d9b26a', '#e8894a'];     /* золото Music */
  }

  function onPlaying() { st.playing = true; syncPlayUi(); if (st.viz) st.viz.resume(); }

  function onPlayErr() {
    st.playing = false; syncPlayUi(); sayWaitingForTap();
  }

  function sayWaitingForTap() {
    if (st.audio && !st.audio.paused && st.audio.readyState >= 3) { syncPlayUi(); return; }
    el.live.textContent = 'нажмите 「 Играть 」';
    toast('Браузер ждёт нажатия — нажмите «Играть», и эфир пойдёт.');
  }

  /* Браузер не умеет формат станции (типичный случай — AAC в HLS без поддержки):
     переключаемся на ближайшую MP3-станцию и говорим об этом прямо. */
  function fallbackToMp3(fromCode) {
    var cur = station();
    if (cur.mp3) { sayWaitingForTap(); return; }
    var start = -1;
    st.stations.forEach(function (s, i) { if (s.code === fromCode) start = i; });
    if (start < 0) start = st.idx;
    var pick = null;
    for (var k = 1; k <= st.stations.length; k++) {
      var cand = st.stations[(start + k) % st.stations.length];
      if (!cand.mp3) continue;
      if (!pick) pick = cand;
      if (cand.group === cur.group) { pick = cand; break; }
    }
    if (!pick) { sayWaitingForTap(); return; }
    toast('«' + cur.name + '» вещает в формате, который этот браузер не проигрывает. Включаю «' + pick.name + '» — здесь MP3.', true);
    playStation(st.stations.indexOf(pick), true);
  }

  function startStream(s) {
    var url = API + '/' + encodeURIComponent(s.code);
    var nativeHls = st.audio.canPlayType('application/vnd.apple.mpegurl') !== '';
    var isHls = !s.mp3 && !nativeHls && !!window.Hls && window.Hls.isSupported();

    if (isHls) {
      attachViz();
      st.audioTried = false;
      var HlsLib = window.Hls;
      var EV = HlsLib.Events || {};
      var ET = HlsLib.ErrorTypes || {};
      st.hls = new HlsLib({ backBufferLength: 30, maxBufferLength: 20 });
      st.hls.loadSource(url);
      st.hls.attachMedia(st.audio);
      st.hls.on(EV.MANIFEST_PARSED, function () {
        if (st.audioTried) return;
        st.audioTried = true;
        st.audio.play().then(onPlaying).catch(function () {
          sayWaitingForTap();
          setTimeout(function () {
            if (st.audio.paused && station().code === s.code) fallbackToMp3(s.code);
          }, 4500);
        });
      });
      setTimeout(function () {
        if (st.hls && !st.audioTried && station().code === s.code) {
          st.audioTried = true;
          try { st.hls.destroy(); } catch (x) {}
          st.hls = null;
          st.audio.src = url;
          st.audio.play().then(onPlaying).catch(function () { fallbackToMp3(s.code); });
        }
      }, 8000);
      st.hls.on(EV.ERROR, function (e, data) {
        if (!data || !data.fatal) return;
        var details = String(data.details || '');
        var badCodec = /manifestIncompatible|codec/i.test(details);
        if (!badCodec && data.type === ET.NETWORK_ERROR) { try { st.hls.startLoad(); return; } catch (x) {} }
        if (!badCodec && data.type === ET.MEDIA_ERROR &&
            /bufferAppend|bufferStalled|bufferSeekOverHole/i.test(details)) {
          try { st.hls.recoverMediaError(); return; } catch (x) {}
        }
        try { st.hls.destroy(); } catch (x) {}
        st.hls = null;
        if (badCodec) { fallbackToMp3(s.code); return; }
        st.audio.src = url;
        st.audio.play().then(onPlaying).catch(function () { fallbackToMp3(s.code); });
      });
      return;
    }

    /* прямой MP3 (Icecast) или Safari с нативным HLS */
    attachViz();
    st.audio.src = url;
    st.audio.play().then(onPlaying).catch(onPlayErr);
  }

  /* ---------- переключение станций ---------- */

  function playStation(i, autoplay) {
    st.idx = ((i % st.stations.length) + st.stations.length) % st.stations.length;
    var s = station();
    store.set('mf_music_station', s.code);
    markActive();

    st.current = null; st.songStartAt = 0; st.lastKey = '';
    st.lyricsFor = ''; st.lyricsState = ''; st.lyricsData = null;
    el.logo.textContent = initials(s.name);
    el.station.textContent = s.name;
    el.artist.textContent = 'Подключаемся…';
    el.title.textContent = s.name;
    el.cover.src = '/assets/img/favicon.svg';
    el.live.textContent = 'настройка на волну…';
    el.karaokeState.textContent = 'ждём песню…';
    el.karaoke.innerHTML = '<div class="k-empty"><p>Слушаем эфир — текст подтянется к песне.</p></div>';
    st.delay = (s.mp3 || s.meta === 'icy' ? DELAY.icy : DELAY.hls) * 1000;

    stopStream();
    freshAudio();
    startStream(s);
    if (s.meta !== 'icy') openWs(s.code);
    startIcyPoll(s);
    syncPlayUi();
  }

  function togglePlay() {
    if (st.playing) { st.audio.pause(); st.playing = false; syncPlayUi(); return; }
    if (st.hls || st.audio.currentSrc || st.audio.src) {
      st.audio.play().then(onPlaying).catch(sayWaitingForTap);
      return;
    }
    startStream(station());
  }

  /* ---------- сейчас играет ---------- */

  function openWs(code) {
    if (!window.WebSocket) return;
    try {
      st.ws = new WebSocket(META_WS);
      st.ws.onopen = function () {
        try { st.ws.send(JSON.stringify({ fetch: { current: [code] }, subscribe: { current: [code] } })); } catch (e) {}
      };
      st.ws.onmessage = function (ev) {
        var d;
        try { d = JSON.parse(ev.data); } catch (e) { return; }
        var rec = d && d[code];
        if (rec && rec.current && rec.current.title) {
          applyTrack({
            artist: rec.current.artist || '', title: rec.current.title,
            cover: rec.current.coverImageUrl600 || rec.current.coverImageUrl300 || '',
            runtime: rec.current.runtime || 0, startTime: rec.current.startTime || ''
          });
        }
      };
      st.ws.onclose = function () {
        setTimeout(function () {
          /* переподключаемся, только если это по-прежнему наша станция и сокета нет */
          if (station().code === code && station().meta !== 'icy' && !st.ws) openWs(code);
        }, 4000);
      };
      st.ws.onerror = function () {};
    } catch (e) {}
  }

  function startIcyPoll(s) {
    if (st.icyTimer) { clearInterval(st.icyTimer); st.icyTimer = null; }
    if (s.meta !== 'icy') return;
    var code = s.code;
    var tick = function () {
      if (station().code !== code) return;
      fetch(API + '/now/' + encodeURIComponent(code)).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.ok || station().code !== code) return;
        applyTrack({ artist: d.artist || '', title: d.title || '' });
      }).catch(function () {});
    };
    tick();
    st.icyTimer = setInterval(tick, 20000);
  }

  function pollIcy(code) {
    fetch(API + '/now/' + encodeURIComponent(code)).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok) return;
      applyTrack({ artist: d.artist || '', title: d.title || '' });
    }).catch(function () {});
  }

  function applyTrack(t) {
    var key = (t.artist + '|' + t.title).toLowerCase();
    if (key === st.lastKey) return;
    st.lastKey = key;
    st.current = t;

    /* Точка отсчёта для текста: если известен момент выхода песни в эфир, ставим
       якорь в прошлое — подсветка попадает с первой секунды. Иначе срезаем буфер. */
    var started = 0;
    if (t.startTime) {
      var t0 = Date.parse(t.startTime);
      if (!isNaN(t0)) {
        var elapsed = Date.now() + 3 * 3600e3 - t0;         /* эфир по Москве */
        if (elapsed > 0 && elapsed < 40 * 60e3) started = Math.max(0, elapsed - 1200);
      }
    }
    st.songStartAt = performance.now() - started;

    el.artist.textContent = t.artist || 'Прямой эфир';
    el.title.textContent = t.title || station().name;
    el.live.textContent = 'прямой эфир · ' + station().name;
    if (t.cover) el.cover.src = t.cover;
    loadLyrics(t);
  }

  /* ---------- караоке ---------- */

  function loadLyrics(t) {
    var key = (t.artist + '|' + t.title).toLowerCase();
    if (st.lyricsFor === key) {
      if (st.lyricsState) el.karaokeState.textContent = st.lyricsState;
      if (st.lyricsData && st.karaoke) st.karaoke.set(st.lyricsData, st.songStartAt, st.delay + st.manualDelay);
      return;
    }
    st.lyricsFor = key;
    st.lyricsData = null;
    el.karaokeState.textContent = 'ищем текст…';
    var wait = document.createElement('div');
    wait.className = 'k-empty';
    var wp = document.createElement('p');
    wp.textContent = 'Ищем текст для «' + (t.title || '') + '»…';
    wait.appendChild(wp);
    el.karaoke.innerHTML = '';
    el.karaoke.appendChild(wait);

    var dur = (st.current && st.current.runtime ? st.current.runtime / 1000 : 0);
    window.RadioKaraoke.findLyrics({ artist: t.artist, title: t.title }, { durationSec: dur }).then(function (data) {
      if (st.lyricsFor !== key) return;
      if (!st.karaoke) st.karaoke = new window.RadioKaraoke.Player(el.karaoke);
      st.karaoke.set(data, st.songStartAt, st.delay + st.manualDelay);
      if (!data) { st.lyricsState = 'текста нет'; el.karaokeState.textContent = st.lyricsState; return; }
      st.lyricsData = data;
      st.lyricsState = data.instrumental ? 'инструментал' : (data.synced ? 'подсветка по строкам' : 'текст без таймкодов');
      el.karaokeState.textContent = st.lyricsState;
    }).catch(function () { el.karaokeState.textContent = 'текст недоступен'; });
  }

  function shiftSync(ms) {
    st.manualDelay += ms;
    if (st.karaoke) st.karaoke.setDelay(st.delay + st.manualDelay);
    el.syncLabel.textContent = st.manualDelay === 0
      ? 'Подпевать можно и без текста'
      : (st.manualDelay > 0 ? '+' : '') + (st.manualDelay / 1000).toFixed(1) + ' с к эфиру';
    toast(ms > 0 ? 'Текст сдвинут позже на 0.5 с' : 'Текст сдвинут раньше на 0.5 с');
  }

  /* ---------- элементы управления ---------- */

  function bind() {
    el.play.addEventListener('click', function () {
      if (!st.playing && !st.audio.src && !st.hls) startStream(station()); else togglePlay();
    });
    el.prev.addEventListener('click', function () { playStation(st.idx - 1, true); });
    el.next.addEventListener('click', function () { playStation(st.idx + 1, true); });
    el.mute.addEventListener('click', function () {
      st.audio.muted = !st.audio.muted;
      el.mute.setAttribute('aria-pressed', String(st.audio.muted));
    });
    el.volume.addEventListener('input', function () {
      var v = parseInt(el.volume.value, 10);
      st.volume = v;
      st.audio.volume = v / 100;
      el.volume.style.setProperty('--v', v + '%');
    });
    el.volume.addEventListener('change', function () { store.set('mf_music_volume', el.volume.value); });
    el.syncMinus.addEventListener('click', function () { shiftSync(-500); });
    el.syncPlus.addEventListener('click', function () { shiftSync(500); });

    el.vizToggle.addEventListener('click', function () {
      var on = el.vizToggle.getAttribute('aria-pressed') !== 'true';
      el.vizToggle.setAttribute('aria-pressed', String(on));
      if (st.viz) st.viz.showRings = on;
    });
    el.vizBars.addEventListener('click', function () {
      var on = el.vizBars.getAttribute('aria-pressed') !== 'true';
      el.vizBars.setAttribute('aria-pressed', String(on));
      if (st.viz) st.viz.showBars = on;
    });
    el.vizAurora.addEventListener('click', function () {
      var on = el.vizAurora.getAttribute('aria-pressed') !== 'true';
      el.vizAurora.setAttribute('aria-pressed', String(on));
      if (st.viz) el.canvas.style.opacity = on ? '.85' : '.15';
    });

    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.code === 'Space') { e.preventDefault(); el.play.click(); }
      if (e.altKey && e.code === 'ArrowRight') { e.preventDefault(); playStation(st.idx + 1, true); }
      if (e.altKey && e.code === 'ArrowLeft') { e.preventDefault(); playStation(st.idx - 1, true); }
    });

    /* если вкладку свернули — не держим лишние сокеты */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      var s = station();
      if (s.meta !== 'icy' && !st.ws) openWs(s.code);
    });
  }

  /* ---------- запуск ---------- */

  function init() {
    var vol = parseInt(store.get('mf_music_volume', '70'), 10);
    st.volume = isNaN(vol) ? 70 : vol;
    el.volume.value = String(st.volume);
    el.audio.volume = st.volume / 100;
    el.volume.style.setProperty('--v', st.volume + '%');
    bindAudio(el.audio);
    bind();

    st.viz = new window.RadioViz.Visualizer(el.canvas);
    st.viz.start();
    st.viz.showRings = true; st.viz.showBars = true;

    fetch(API + '/list').then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.ok || !d.stations || !d.stations.length) throw new Error('пустой каталог');
      st.stations = d.stations;
      renderStations();
      var saved = store.get('mf_music_station', '');
      var idx = 0;
      st.stations.forEach(function (s, i) { if (s.code === saved) idx = i; });
      playStation(idx, false);
    }).catch(function () {
      el.station.textContent = 'Эфир';
      el.artist.textContent = 'Станции сейчас недоступны';
      el.title.textContent = 'Попробуйте обновить страницу';
      el.live.textContent = 'нет связи с сервером радио';
      toast('Не удалось получить список станций. Проверьте соединение и обновите страницу.', true);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* доступ для отладки и тестов */
  window.__rd = st;
})();
