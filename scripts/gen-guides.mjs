// 由 guides/guides.json 生成静态教程页到 frontend/public/guide/，并刷新 sitemap.xml（构建前执行）
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const B = 'https://jiaoren.xfeixie.com';
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const guides = JSON.parse(readFileSync(path.join(ROOT, 'guides/guides.json'), 'utf8'));
const out = path.join(ROOT, 'frontend/public/guide');
mkdirSync(out, { recursive: true });
const L = {
  zh: { cta: '免费获取 Key', home: '叫人 Jiaoren 首页', more: '其他接入教程', price: '免费每天 20 条；Pro 9.9 元/月，每天 500 条。', faq: '消息只发给 Key 的主人本人；服务看不到你的代码，只看到 AI 决定发给你的话。' },
  en: { cta: 'Get a free key', home: 'Jiaoren home', more: 'More setup guides', price: 'Free: 20 messages/day. Pro: $1.99/month for 500/day.', faq: 'Messages go only to the key owner; we never see your code, only the text your agent chooses to send.' },
};
for (const g of guides) {
  const l = L[g.lang];
  const steps = g.steps.map(([t, code], i) => `<li><p>${esc(t)}${i === 0 ? ` → <a href="${B}/app?utm_source=guide&utm_campaign=${g.slug}">${B}/app</a>` : ''}</p>${code ? `<pre><code>${esc(code)}</code></pre>` : ''}</li>`).join('');
  const others = guides.filter((x) => x.lang === g.lang && x.slug !== g.slug).map((x) => `<li><a href="/guide/${x.slug}">${esc(x.title)}</a></li>`).join('');
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'HowTo', name: g.title, description: g.desc, step: g.steps.map(([t]) => ({ '@type': 'HowToStep', text: t })) });
  writeFileSync(path.join(out, `${g.slug}.html`), `<!DOCTYPE html><html lang="${g.lang === 'zh' ? 'zh-CN' : 'en'}" data-theme="light"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(g.title)}</title><meta name="description" content="${esc(g.desc)}">
<link rel="canonical" href="${B}/guide/${g.slug}"><link rel="stylesheet" href="/theme-light.css"><link rel="stylesheet" href="/theme-dark.css"><link rel="stylesheet" href="/guide.css">
<script src="/theme-boot.js"></script><script type="application/ld+json">${ld}</script></head><body class="guide"><main>
<p><a href="/">${l.home}</a></p><h1>${esc(g.title)}</h1><p class="lead">${esc(g.intro)}</p>
<p><a class="cta" href="${B}/app?utm_source=guide&utm_campaign=${g.slug}">${l.cta}</a></p>
<ol class="steps">${steps}</ol><p>${l.price}</p><p class="muted">${l.faq}</p>
<h2>${l.more}</h2><ul>${others}</ul></main></body></html>\n`);
}
const list = (lang) => guides.filter((g) => g.lang === lang).map((g) => `<li><a href="/guide/${g.slug}">${esc(g.title)}</a></li>`).join('');
writeFileSync(path.join(out, 'index.html'), `<!DOCTYPE html><html lang="zh-CN" data-theme="light"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>叫人 Jiaoren 接入教程 · Setup guides</title><link rel="stylesheet" href="/theme-light.css"><link rel="stylesheet" href="/theme-dark.css"><link rel="stylesheet" href="/guide.css"><script src="/theme-boot.js"></script></head>
<body class="guide"><main><p><a href="/">叫人 Jiaoren</a></p><h1>接入教程</h1><ul>${list('zh')}</ul><h2>Setup guides</h2><ul>${list('en')}</ul></main></body></html>\n`);
const urls = ['/', '/guide/', '/llms.txt', ...guides.map((g) => `/guide/${g.slug}`)];
writeFileSync(path.join(ROOT, 'frontend/public/sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${B}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`guides: ${guides.length}`);
