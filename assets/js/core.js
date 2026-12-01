/* ==========================================================================
   MfiSerli Music — общее поведение страниц
   Шапка, мобильное меню, подсветка текущей страницы, появление блоков,
   счётчики, аккордеоны, копирование, год в подвале.
   Никаких внешних библиотек: только vanilla JS, работает и без сборки.
   ========================================================================== */

(function () {
  'use strict';

  var d = document;

  /* ---------- шапка: фон после скролла ---------- */

  var header = d.getElementById('siteHeader');
  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 24);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- мобильное меню ---------- */

  var burger = d.getElementById('burger');
  var menu = d.getElementById('mobileMenu');
  if (burger && menu) {
    var closeMenu = function () {
      menu.classList.remove('is-open');
      burger.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
    };
    burger.addEventListener('click', function () {
      var open = !menu.classList.contains('is-open');
      menu.classList.toggle('is-open', open);
      burger.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', String(open));
    });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', closeMenu);
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });
  }

  /* ---------- подсветка активного пункта меню ---------- */

  var here = location.pathname.replace(/\/index\.html$/, '/');
  if (here === '') here = '/';
  d.querySelectorAll('.nav-links a, .mobile-menu a').forEach(function (a) {
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#') return;
    var target = href.replace(/index\.html$/, '');
    if (target === here || (target !== '/' && here.indexOf(target) === 0)) {
      a.setAttribute('aria-current', 'page');
    }
  });

  /* ---------- появление блоков при скролле ---------- */

  var revealables = d.querySelectorAll('.reveal');
  if (revealables.length) {
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      revealables.forEach(function (el) { io.observe(el); });
    } else {
      revealables.forEach(function (el) { el.classList.add('is-in'); });
    }
  }

  /* ---------- счётчики ---------- */

  var stats = d.querySelector('.stats');
  if (stats) {
    var done = false;
    var run = function () {
      if (done) return;
      done = true;
      stats.querySelectorAll('[data-count]').forEach(function (el) {
        var target = parseInt(el.getAttribute('data-count'), 10) || 0;
        var suffix = el.getAttribute('data-suffix') || '';
        var start = performance.now();
        var tick = function (now) {
          var p = Math.min((now - start) / 1400, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(target * eased) + suffix;
          if (p < 1) requestAnimationFrame(tick);
          else el.textContent = target + suffix;
        };
        requestAnimationFrame(tick);
      });
    };
    if ('IntersectionObserver' in window) {
      var io2 = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { run(); io2.disconnect(); }
        });
      }, { threshold: 0.4 });
      io2.observe(stats);
    } else {
      run();
    }
  }

  /* ---------- аккордеон ---------- */

  d.querySelectorAll('.acc-item').forEach(function (item) {
    var q = item.querySelector('.acc-q');
    var a = item.querySelector('.acc-a');
    if (!q || !a) return;
    q.addEventListener('click', function () {
      var willOpen = !item.classList.contains('is-open');
      d.querySelectorAll('.acc-item.is-open').forEach(function (other) {
        if (other === item) return;
        other.classList.remove('is-open');
        other.querySelector('.acc-q').setAttribute('aria-expanded', 'false');
        other.querySelector('.acc-a').style.maxHeight = '0px';
      });
      item.classList.toggle('is-open', willOpen);
      q.setAttribute('aria-expanded', String(willOpen));
      a.style.maxHeight = willOpen ? a.scrollHeight + 'px' : '0px';
    });
  });

  /* ---------- световой акцент на карточках ---------- */

  d.querySelectorAll('.card-hover').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* ---------- копирование ---------- */

  d.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var value = btn.getAttribute('data-copy');
      var label = btn.querySelector('[data-copy-label]');
      var original = label ? label.textContent : '';
      var finish = function (ok) {
        if (!label) return;
        label.textContent = ok ? 'Скопировано' : original;
        setTimeout(function () { label.textContent = original; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(function () { finish(true); }, function () { finish(false); });
      } else {
        finish(false);
      }
    });
  });

  /* ---------- год в подвале ---------- */

  d.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- герой главной: эквалайзер и свет от курсора ---------- */

  var wave = d.getElementById('heroWave');
  if (wave) {
    for (var i = 0; i < 46; i++) {
      var bar = d.createElement('i');
      var h = 14 + 60 * Math.abs(Math.sin(0.7 * i)) + 34 * Math.random();
      bar.style.height = Math.round(h) + '%';
      bar.style.animationDelay = (-2.6 * Math.random()).toFixed(2) + 's';
      bar.style.animationDuration = (1.7 + 1.9 * Math.random()).toFixed(2) + 's';
      wave.appendChild(bar);
    }
  }

  var hero = d.querySelector('.hero');
  var glow = d.getElementById('heroPointer');
  if (hero && glow && window.matchMedia('(pointer: fine)').matches) {
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      glow.style.left = (e.clientX - r.left) + 'px';
      glow.style.top = (e.clientY - r.top) + 'px';
      glow.style.opacity = '1';
    });
    hero.addEventListener('pointerleave', function () {
      glow.style.opacity = '0';
    });
  }
})();
