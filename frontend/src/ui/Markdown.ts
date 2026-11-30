import { h } from './Dom';

// 安全的迷你 Markdown：段落、列表、代码块、**粗体**、`代码`、[链接](https://...)；全部走 DOM，不用 innerHTML
export function renderMarkdown(src: string): HTMLElement {
  const box = h('div', { class: 'md' });
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      box.append(h('pre', {}, h('code', {}, buf.join('\n'))));
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const ul = h('ul');
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) ul.append(inline(h('li'), lines[i++].replace(/^\s*[-*]\s+/, '')));
      box.append(ul);
      continue;
    }
    if (/^#{1,4}\s+/.test(line)) {
      box.append(inline(h('h3'), line.replace(/^#{1,4}\s+/, '')));
      i++;
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !lines[i].startsWith('```') && !/^\s*[-*]\s+/.test(lines[i])) buf.push(lines[i++]);
    const p = h('p');
    buf.forEach((b, j) => { if (j) p.append(h('br')); inline(p, b); });
    box.append(p);
  }
  return box;
}

function inline(el: HTMLElement, text: string): HTMLElement {
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    el.append(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) el.append(h('strong', {}, tok.slice(2, -2)));
    else if (tok.startsWith('`')) el.append(h('code', {}, tok.slice(1, -1)));
    else {
      const [, label, url] = /^\[([^\]]+)\]\((.+)\)$/.exec(tok)!;
      el.append(h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label));
    }
    last = (m.index ?? 0) + tok.length;
  }
  el.append(text.slice(last));
  return el;
}
