/* Общий вход для приложений MfiSerli. Публичные лендинги этот скрипт не подключают. */
(function () {
  'use strict';
  var API = location.hostname === 'mfiserli.de5.net' ? '/api/auth/me' : 'https://mfiserli.de5.net/api/auth/me';
  var next = location.origin + location.pathname + location.search;

  function links() {
    return {
      login: 'https://mfiserli.de5.net/login/?next=' + encodeURIComponent(next),
      register: 'https://mfiserli.de5.net/register/?next=' + encodeURIComponent(next),
    };
  }

  function gate(message, retry) {
    var urls = links();
    var overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'mfi-gate-title');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#0a0a0c;color:#f6f6f7;font:15px/1.6 system-ui,-apple-system,Segoe UI,sans-serif';
    Array.prototype.forEach.call(document.body.children, function (child) {
      if (child !== overlay) { child.inert = true; child.style.pointerEvents = 'none'; }
    });
    overlay.innerHTML = '<section style="width:min(100%,460px);padding:36px;border:1px solid rgba(255,255,255,.1);border-radius:24px;background:#151518;box-shadow:0 24px 80px rgba(0,0,0,.4)">' +
      '<div style="font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#ff7a45">MfiSerli ID</div>' +
      '<h1 id="mfi-gate-title" style="margin:10px 0 12px;font-size:30px;line-height:1.15">Войдите, чтобы открыть приложение</h1>' +
      '<p style="margin:0 0 24px;color:#a1a1ac">' + String(message || 'Один аккаунт открывает все сервисы MfiSerli. Ученики Edu используют данные, выданные учителем.') + '</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px">' +
      '<a href="' + urls.login + '" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border-radius:12px;background:#ff5b24;color:#151518;font-weight:800;text-decoration:none">Войти</a>' +
      '<a href="' + urls.register + '" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border:1px solid rgba(255,255,255,.14);border-radius:12px;color:#f6f6f7;font-weight:800;text-decoration:none">Создать аккаунт</a>' +
      (retry ? '<button type="button" id="mfi-gate-retry" style="min-height:44px;padding:0 16px;border:0;background:transparent;color:#ff9a6d;font-weight:800;cursor:pointer">Повторить</button>' : '') +
      '</div></section>';
    document.body.appendChild(overlay);
    if (retry) document.getElementById('mfi-gate-retry').addEventListener('click', function () { overlay.remove(); check(); });
  }

  async function check() {
    try {
      var response = await fetch(API, { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } });
      if (response.status === 401) { gate('Для этого приложения нужен аккаунт MfiSerli.', false); return; }
      if (!response.ok) { gate('Не удалось проверить вход. Проверьте соединение и повторите попытку.', true); return; }
      var data = await response.json();
      if (!data || !data.user) { gate('Не удалось проверить вход. Повторите попытку.', true); return; }
      document.documentElement.setAttribute('data-mfi-session', 'authenticated');
    } catch (e) {
      gate('Нет связи с MfiSerli ID. Проверьте интернет и повторите попытку.', true);
    }
  }

  check();
})();
