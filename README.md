# MfiSerli Music

Сайт музыкального дистрибьютора и цифровой площадки.
Домен: **https://music.mfiserli.de5.net**

## Структура

| Путь | Назначение |
| --- | --- |
| `content/` | исходники страниц: только содержимое + блок `META` в начале |
| `partials/` | общие части: `head.html`, `header.html`, `footer.html` |
| `assets/css/` | `tokens.css` (переменные), `main.css` (база и компоненты), `pages.css` (блоки страниц) |
| `assets/js/` | `config.js`, `lang.js`, `core.js`, `platforms.js`, `forms.js` |
| `*.html` | собранные страницы (в репозитории лежат готовыми) |
| `build.js` | сборщик: склеивает partials + content в готовые страницы |

## Правка

```bash
# меняете файл в content/ или partials/, затем:
node build.js
```

Сборка не требует зависимостей — только Node.

## Где что менять

- **Контакты, почта, домен** — `assets/js/config.js`.
- **Список площадок** — `assets/js/platforms.js`. Счётчики «50+» пересчитываются сами.
- **Меню и подвал** — `partials/header.html`, `partials/footer.html`.
- **Тексты страниц** — `content/*.html`. Английский вариант лежит в атрибуте `data-en` рядом с русским текстом.

## Деплой

Vercel, проект `mfiserli-music`, автодеплой из ветки `main`.
