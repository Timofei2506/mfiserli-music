/* ==========================================================================
   MfiSerli Music — каталог площадок
   Единственный источник правды о витрине: и главная, и страница площадок,
   и прайс считают числа отсюда. Добавили строку — счётчики пересчитались.
   order: 1 — СНГ, 2 — мир.
   ========================================================================== */

window.MF = window.MF || {};

MF.platforms = [
  /* ---------- СНГ ---------- */
  { name: 'Яндекс Музыка',    order: 1, tier: 'key' },
  { name: 'VK Музыка',        order: 1, tier: 'key' },
  { name: 'Звук',             order: 1, tier: 'key' },
  { name: 'МТС Music',        order: 1, tier: 'key' },
  { name: 'KION Music',       order: 1 },
  { name: 'Boom',             order: 1 },
  { name: 'ОК Музыка',        order: 1 },
  { name: 'Zaycev.net',       order: 1 },
  { name: 'Билайн Музыка',    order: 1 },
  { name: 'Яндекс Музыка KZ', order: 1 },
  { name: 'Яндекс Музыка BY', order: 1 },
  { name: 'VK Клипы',         order: 1 },
  { name: 'Rutube',           order: 1 },
  { name: 'Telegram-каналы',  order: 1 },
  { name: 'Операторские подписки', order: 1 },
  { name: 'Региональные сервисы СНГ', order: 1 },
  { name: 'SberZvuk',         order: 1 },
  { name: 'МТС Music KZ',     order: 1 },
  { name: 'Yandex Music UZ',  order: 1 },
  { name: 'Beeline KZ',       order: 1 },
  { name: 'Музвар',           order: 1 },
  { name: 'Zvonko',           order: 1 },
  { name: 'СмартТВ-сервисы СНГ', order: 1 },
  { name: 'Подкаст-платформы RU', order: 1 },
  { name: 'Нишевые магазины СНГ', order: 1 },

  /* ---------- мир ---------- */
  { name: 'Apple Music',      order: 2, tier: 'key' },
  { name: 'Spotify',          order: 2, tier: 'key' },
  { name: 'YouTube Music',    order: 2, tier: 'key' },
  { name: 'Amazon Music',     order: 2, tier: 'key' },
  { name: 'Deezer',           order: 2 },
  { name: 'Tidal',            order: 2 },
  { name: 'SoundCloud',       order: 2 },
  { name: 'Bandcamp',         order: 2 },
  { name: 'Pandora',          order: 2 },
  { name: 'iHeartRadio',      order: 2 },
  { name: 'Napster',          order: 2 },
  { name: 'TikTok',           order: 2 },
  { name: 'Instagram / Facebook', order: 2 },
  { name: 'Shazam',           order: 2 },
  { name: 'Beatport',         order: 2 },
  { name: 'JioSaavn',         order: 2 },
  { name: 'Boomplay',         order: 2 },
  { name: 'Anghami',          order: 2 },
  { name: 'KKBox',            order: 2 },
  { name: 'NetEase Cloud Music', order: 2 },
  { name: 'Tencent Music',    order: 2 },
  { name: 'LINE Music',       order: 2 },
  { name: 'Melon',            order: 2 },
  { name: 'Audiomack',        order: 2 },
  { name: 'AWA',              order: 2 },
  { name: 'Traxsource',       order: 2 }
];

MF.platformStats = (function () {
  var cis = MF.platforms.filter(function (p) { return p.order === 1; }).length;
  var world = MF.platforms.filter(function (p) { return p.order === 2; }).length;
  return { cis: cis, world: world, total: cis + world };
})();

/* Рендер чипов: на каждой странице достаточно пустого контейнера
   <div class="chips" data-platforms="1"></div> */
(function () {
  'use strict';

  function render(target) {
    var order = target.getAttribute('data-platforms') === '2' ? 2 : 1;
    var limit = parseInt(target.getAttribute('data-limit') || '0', 10);
    var list = MF.platforms.filter(function (p) { return p.order === order; });
    var shown = limit > 0 ? list.slice(0, limit) : list;

    target.innerHTML = '';
    shown.forEach(function (p) {
      var chip = document.createElement('span');
      chip.className = 'chip' + (p.tier === 'key' ? ' chip-hot' : '');
      chip.textContent = p.name;
      target.appendChild(chip);
    });

    var rest = list.length - shown.length;
    if (rest > 0) {
      var more = document.createElement('span');
      more.className = 'chip chip-more';
      more.textContent = '+ ещё ' + rest;
      target.appendChild(more);
    }
  }

  function init() {
    document.querySelectorAll('[data-platforms]').forEach(render);
    document.querySelectorAll('[data-platform-total]').forEach(function (el) {
      el.textContent = MF.platformStats.total + '+';
    });
    document.querySelectorAll('[data-platform-cis]').forEach(function (el) {
      el.textContent = MF.platformStats.cis + '+';
    });
    document.querySelectorAll('[data-platform-world]').forEach(function (el) {
      el.textContent = MF.platformStats.world + '+';
    });
  }

  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
