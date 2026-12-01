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

  /* Письмо собираем как mailto: работает без сервера и без ключей.
     Если появится API — отправляем туда и не открываем почтовый клиент. */
  function sendToBackend(payload) {
    var cfg = (window.MF && window.MF.config) || {};
    var subject = payload.subject;
    var lines = [];
    Object.keys(payload.fields).forEach(function (key) {
      if (payload.fields[key]) lines.push(payload.labels[key] + ': ' + payload.fields[key]);
    });
    var body = lines.join('\n');
    var url = 'mailto:' + cfg.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    return url;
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

      var url = sendToBackend(payload);
      if (ok) ok.classList.add('is-visible');
      if (status) status.textContent = status.getAttribute('data-ok-' + lang()) || '';

      window.location.href = url;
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
