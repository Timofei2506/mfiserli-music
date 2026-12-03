#!/usr/bin/env node
/* ==========================================================================
   MfiSerli Music — сборщик статики
   Склеивает partials/head.html + partials/header.html + content/<page>.html
   + partials/footer.html в готовые страницы в корне сайта.
   Запуск: node build.js
   Зачем: одна шапка, один подвал, один набор метаданных на весь сайт.
   ========================================================================== */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CONTENT = path.join(ROOT, 'content');
const OUT = ROOT;

const read = (p) => fs.readFileSync(p, 'utf8');
const head = read(path.join(ROOT, 'partials', 'head.html'));
const header = read(path.join(ROOT, 'partials', 'header.html'));
const footer = read(path.join(ROOT, 'partials', 'footer.html'));

const META_RE = /^<!--META([\s\S]*?)-->\s*/;

const files = fs.readdirSync(CONTENT).filter((f) => f.endsWith('.html')).sort();
const built = [];

for (const file of files) {
  const raw = read(path.join(CONTENT, file));
  const match = raw.match(META_RE);
  if (!match) {
    console.warn('! нет блока META, пропускаю:', file);
    continue;
  }

  let meta;
  try {
    meta = JSON.parse(match[1]);
  } catch (err) {
    console.error('! битый JSON в META:', file, err.message);
    process.exitCode = 1;
    continue;
  }

  const body = raw.replace(META_RE, '');

  const pageHead = head
    .replace(/\{\{TITLE\}\}/g, meta.title)
    .replace(/\{\{DESC\}\}/g, meta.desc)
    .replace(/\{\{TITLE_EN\}\}/g, meta.titleEn || meta.title)
    .replace(/\{\{DESC_EN\}\}/g, meta.descEn || meta.desc)
    .replace(/\{\{CANONICAL\}\}/g, meta.canonical || '')
    .replace(/\{\{BODY_CLASS\}\}/g, meta.bodyClass || '')
    .replace(/\{\{LANG_LOCK\}\}/g, meta.langLock ? ` data-lang-lock="${meta.langLock}"` : '')
    .replace(/\{\{LANG_ATTR\}\}/g, meta.langLock ? ` lang="${meta.langLock}"` : ' lang="ru"')
    .replace(/\{\{SCHEMA\}\}/g, meta.schema ? `<script type="application/ld+json">${JSON.stringify(meta.schema)}</script>` : '')
    .replace(/\{\{PAGE_CSS\}\}/g, (meta.extraCss || []).map((h) => `<link rel="stylesheet" href="${h}">`).join('\n'));

  const pageJs = (meta.extraJs || []).map((h) => `<script src="${h}"></script>`).join('\n');
  const html = [pageHead, header, body, footer.replace(/\{\{PAGE_JS\}\}/g, pageJs)].join('\n');
  const outPath = path.join(OUT, file);
  fs.writeFileSync(outPath, html);
  built.push(file);
}

console.log(`Собрано страниц: ${built.length}`);
built.forEach((f) => console.log('  ✓', f));
