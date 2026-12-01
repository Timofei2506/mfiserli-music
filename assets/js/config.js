/* ==========================================================================
   MfiSerli Music — конфигурация
   Единственное место, где лежат адреса, почта и тексты писем.
   Меняете контакт — правите только здесь.
   ========================================================================== */

window.MF = window.MF || {};

MF.config = {
  brand: 'MfiSerli Music',

  /* куда уходят заявки */
  email: 'hello@mfiserlimusic.com',
  telegram: 'mfiserlimusic',
  vk: 'mfiserlimusic',
  youtube: 'mfiserlimusic',
  instagram: 'mfiserlimusic',

  /* домены */
  domain: 'music.mfiserli.de5.net',

  /* внешние сервисы лейбла */
  portalUrl: 'https://music.mfiserli.de5.net/app/',

  /* сроки, которые обещаем в текстах */
  replyDays: 14,
  minReleaseDays: 5,

  /* языки */
  defaultLang: 'ru',
  langs: ['ru', 'en'],

  /* форма: включать ли проверку ссылки на трек */
  requireTrackLink: true
};
