import { Text } from './Text';
import { AppConfig } from '../config/AppConfig';
import type { Lang } from '../../../shared/types';

// 服务端直出的小页面（支付入口、PayPal 返回、微信授权结果）的统一外壳；样式在 /page.css 与主题文件里
export class Html {
  static page(lang: Lang, title: string, inner: string, script = ''): string {
    return `<!DOCTYPE html><html lang="${lang}" data-theme="light"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${Text.escape(title)}</title>
<link rel="stylesheet" href="${AppConfig.PUBLIC_BASE}/theme-light.css"><link rel="stylesheet" href="${AppConfig.PUBLIC_BASE}/theme-dark.css"><link rel="stylesheet" href="${AppConfig.PUBLIC_BASE}/page.css">
<script src="${AppConfig.PUBLIC_BASE}/theme-boot.js"></script></head>
<body class="srv"><main class="srv-card"><h1>${Text.escape(title)}</h1>${inner}</main>${script ? `<script>${script}</script>` : ''}</body></html>`;
  }
  static p(text: string, id = ''): string {
    return `<p class="srv-text"${id ? ` id="${id}"` : ''}>${Text.escape(text)}</p>`;
  }
  static img(src: string, alt: string): string {
    return `<img class="srv-qr" src="${Text.escape(src)}" alt="${Text.escape(alt)}">`;
  }
  static json(v: unknown): string {
    return JSON.stringify(v).replace(/</g, '\\u003c');
  }
}
