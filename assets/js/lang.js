/* ==========================================================================
   MfiSerli Music — переключение RU / EN
   Текст берётся из атрибута data-en у элемента (в разметке — русский).
   Страницы, у которых есть отдельная EN-версия (например /en/), ставят
   на <html data-lang-lock="en"> и переключатель сам себя отключает.
   ========================================================================== */

(function () {
  'use strict';

  var d = document;
  var KEY = 'mf_lang';
  var root = d.documentElement;
  var locked = root.getAttribute('data-lang-lock');

  var store = {
    get: function () {
      try { return localStorage.getItem(KEY); } catch (e) { return null; }
    },
    set: function (v) {
      try { localStorage.setItem(KEY, v); } catch (e) { /* приватный режим */ }
    }
  };

  var originals = new WeakMap();
  var current = 'ru';

  function apply(lang) {
    current = lang;
    root.lang = lang;

    d.querySelectorAll('[data-en]').forEach(function (el) {
      if (!originals.has(el)) originals.set(el, el.innerHTML);
      el.innerHTML = lang === 'en' ? el.getAttribute('data-en') : originals.get(el);
    });

    d.querySelectorAll('[data-ph-ru]').forEach(function (el) {
      var value = lang === 'en' ? el.getAttribute('data-ph-en') : el.getAttribute('data-ph-ru');
      if (value !== null) el.setAttribute('placeholder', value);
    });

    d.querySelectorAll('[data-title-en]').forEach(function (el) {
      if (!el.dataset.titleRu) el.dataset.titleRu = el.getAttribute('title') || '';
      el.setAttribute('title', lang === 'en' ? el.getAttribute('data-title-en') : el.dataset.titleRu);
    });

    var titleEn = d.body.getAttribute('data-title-en');
    if (titleEn) {
      if (!d.body.dataset.titleRu) d.body.dataset.titleRu = d.title;
      d.title = lang === 'en' ? titleEn : d.body.dataset.titleRu;
    }

    var desc = d.querySelector('meta[name="description"]');
    var descEn = d.body.getAttribute('data-desc-en');
    if (desc && descEn) {
      if (!d.body.dataset.descRu) d.body.dataset.descRu = desc.getAttribute('content');
      desc.setAttribute('content', lang === 'en' ? descEn : d.body.dataset.descRu);
    }

    d.querySelectorAll('[data-lang-btn]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-lang-btn') === lang));
    });

    store.set(lang);
    d.dispatchEvent(new CustomEvent('mf:lang', { detail: { lang: lang } }));
  }

  function init() {
    if (locked) {
      // страница имеет жёстко заданный язык: переключатель неактивен
      d.querySelectorAll('[data-lang-btn]').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-lang-btn') === locked));
        btn.setAttribute('disabled', 'disabled');
      });
      return;
    }
    var saved = store.get();
    var start = saved === 'en' || saved === 'ru' ? saved : (d.body.getAttribute('data-lang') || 'ru');
    apply(start);
    d.querySelectorAll('[data-lang-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        apply(btn.getAttribute('data-lang-btn'));
      });
    });
  }

  // Скрипт подключён в конце body, поэтому разметка уже разобрана:
  // применяем язык сразу, чтобы не было вспышки русского текста.
  if (d.body) {
    init();
  } else {
    d.addEventListener('DOMContentLoaded', init);
  }

  window.MF = window.MF || {};
  window.MF.translate = apply;
  window.MF.currentLang = function () { return current; };
})();
