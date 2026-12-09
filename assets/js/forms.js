/* ==========================================================================
   MfiSerli Music — формы
   Заявка артиста и запрос дистрибуции. Проверка на клиенте, затем письмо
   через mailto. Точка расширения: sendToBackend() — если появится свой API,
   достаточно заменить его тело, не трогая разметку и валидацию.
   ========================================================================== */

(function () {
  'use strict';

  var d = document;
  var letters = {
    ru: {
      required: 'Заполните это поле',
      email: 'Укажите email или @username в Telegram',
      link: 'Добавьте ссылку на трек — файл, облако или плейлист',
      consent: 'Нужно согласие на обработку данных'
    },
    en: {
      required: 'This field is required',
      email: 'Enter an email or a Telegram @username',
      link: 'Add a link to the track — file, cloud or playlist',
      consent: 'Please accept the data processing terms'
    }
  };

  function lang() {
    return document.documentElement.lang === 'en' ? 'en' : 'ru';
  }

  function t(key) {
    return (letters[lang()] || letters.ru)[key] || letters.ru[key];
  }

  function showError(field, message) {
    var box = field.querySelector('.field-error');
    field.classList.add('has-error');
    if (box) box.textContent = message;
  }

  function clearError(field) {
    field.classList.remove('has-error');
  }

  var API = 'https://mfiserli.de5.net/api/music/lead';

  function buildMailto(payload) {
    var cfg = (window.MF && window.MF.config) || {};
    var lines = [];
    Object.keys(payload.fields).forEach(function (key) {
      if (payload.fields[key]) lines.push(payload.labels[key] + ': ' + payload.fields[key]);
    });
    var body = lines.join('\n');
    return 'mailto:' + cfg.email + '?subject=' + encodeURIComponent(payload.subject) + '&body=' + encodeURIComponent(body);
  }

  /* Заявка уходит на наш сервер (он кладёт её в почтовый ящик владельца).
     Если сервер недоступен — открываем почтовый клиент, чтобы заявка не потерялась. */
  function sendToBackend(payload, onDone) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 9000);
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject: payload.subject, fields: payload.fields, page: location.pathname, lang: lang() }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { return r.json(); }).then(function (d) {
      clearTimeout(timer);
      if (d && d.ok) { onDone(true); return; }
      window.location.href = buildMailto(payload); onDone(false);
    }).catch(function () {
      clearTimeout(timer);
      window.location.href = buildMailto(payload); onDone(false);
    });
  }

  function bind(form) {
    var ok = form.querySelector('.form-ok');
    var status = form.querySelector('[role="status"]');

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var valid = true;
      var payload = { subject: '', fields: {}, labels: {} };

      form.querySelectorAll('[data-field]').forEach(function (input) {
        var field = input.closest('.field') || input.closest('.check-row');
        if (!field) return;
        clearError(field);

        var value = (input.value || '').trim();
        var kind = input.getAttribute('data-field');
        var isRequired = input.hasAttribute('required');

        if (input.type === 'checkbox') {
          var consentError = form.querySelector('.consent-error');
          if (isRequired && !input.checked) {
            input.closest('.check-row').classList.add('has-error');
            if (consentError) { consentError.textContent = t('consent'); consentError.style.display = 'block'; }
            valid = false;
          } else if (consentError) {
            consentError.style.display = 'none';
          }
          return;
        }

        if (isRequired && !value) {
          showError(field, t('required'));
          valid = false;
          return;
        }

        if (kind === 'contact' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && !/^@[a-zA-Z0-9_]{4,}$/.test(value)) {
          showError(field, t('email'));
          valid = false;
          return;
        }

        if (kind === 'track' && value && !/^https?:\/\/\S+$/i.test(value) && value.length > 0) {
          showError(field, t('link'));
          valid = false;
          return;
        }

        payload.fields[kind] = value;
        payload.labels[kind] = input.getAttribute('data-label') || kind;
      });

      if (!valid) {
        var firstError = form.querySelector('.has-error input, .has-error textarea');
        if (firstError) firstError.focus();
        return;
      }

      payload.subject = (form.getAttribute('data-subject') || 'MfiSerli Music') +
        (payload.fields.name ? ' — ' + payload.fields.name : '');

      var submitBtn = form.querySelector('button[type="submit"]');
      if (ok) ok.classList.remove('is-visible');
      if (status) status.textContent = lang() === 'en' ? 'Sending…' : 'Отправляем…';
      if (submitBtn) submitBtn.disabled = true;

      sendToBackend(payload, function (sent) {
        if (submitBtn) submitBtn.disabled = false;
        if (sent) {
          if (ok) ok.classList.add('is-visible');
          if (status) status.textContent = status.getAttribute('data-ok-' + lang()) || '';
        } else if (status) {
          status.textContent = lang() === 'en'
            ? 'Could not reach the server. Your email client will open with a ready-made message.'
            : 'Не удалось связаться с сервером. Откроем почтовый клиент с готовым письмом.';
        }
      });
    });

    /* снимаем ошибку, как только человек начал править поле */
    form.querySelectorAll('[data-field]').forEach(function (input) {
      input.addEventListener('input', function () {
        var field = input.closest('.field');
        if (field) clearError(field);
        var check = input.closest('.check-row');
        if (check) {
          check.classList.remove('has-error');
          var ce = form.querySelector('.consent-error');
          if (ce) ce.style.display = 'none';
        }
      });
    });
  }

  if (d.body) {
    d.querySelectorAll('form[data-mf-form]').forEach(bind);
  } else {
    d.addEventListener('DOMContentLoaded', function () {
      d.querySelectorAll('form[data-mf-form]').forEach(bind);
    });
  }
})();
