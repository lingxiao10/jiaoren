import { h, mount } from './Dom';
import { header } from './Header';
import { installBlock } from './Install';
import { t, TransKey } from '../i18n/trans';

// 官网：一屏说清楚是什么 → 三步怎么用 → 三个工具 → 接入 → 价格 → 常见问题
export function renderLanding(root: HTMLElement): void {
  const faq = ([1, 2, 3, 4, 5] as const).map((n) =>
    h('details', {}, h('summary', {}, t(`faq.q${n}` as TransKey)), h('p', {}, t(`faq.a${n}` as TransKey))));
  mount(root,
    header([h('a', { class: 'btn primary sm', href: '/app' }, t('btn.get_key'))]),
    h('main', { class: 'landing' },
      h('section', { class: 'hero' },
        h('h1', {}, t('hero.title')),
        h('p', { class: 'lead' }, t('hero.lead')),
        h('div', { class: 'cta' }, h('a', { class: 'btn primary', href: '/app' }, t('btn.get_key')), h('a', { class: 'btn', href: '#install' }, t('btn.install'))),
        demo(),
      ),
      h('section', { class: 'card' }, h('h2', {}, t('how.title')),
        h('ol', { class: 'steps' }, h('li', {}, t('how.1')), h('li', {}, t('how.2')), h('li', {}, t('how.3')))),
      h('section', { class: 'card' }, h('h2', {}, t('tools.title')),
        h('ul', { class: 'tools' }, h('li', {}, t('tools.notify')), h('li', {}, t('tools.ask')), h('li', {}, t('tools.get_reply')))),
      h('section', { class: 'card', id: 'install' }, h('h2', {}, t('install.title')), installBlock('')),
      h('section', { class: 'card' }, h('h2', {}, t('price.title')),
        h('p', {}, t('price.free_desc'))),
      h('section', { class: 'card faq' }, h('h2', {}, t('faq.title')), ...faq),
    ),
    footer(),
  );
}

function demo(): HTMLElement {
  return h('div', { class: 'demo' },
    h('div', { class: 'bubble ai' }, h('strong', {}, t('demo.result')), h('span', {}, t('demo.summary'))),
    h('div', { class: 'bubble ai' }, h('strong', {}, t('demo.question')), h('span', {}, t('demo.prompt'))),
    h('div', { class: 'bubble me' }, t('demo.answer')));
}

export function footer(): HTMLElement {
  return h('footer', { class: 'foot' }, h('span', {}, t('footer.made')),
    h('a', { href: 'https://github.com/lingxiao10/jiaoren', target: '_blank', rel: 'noopener' }, t('footer.github')),
    h('a', { href: 'https://glama.ai/mcp/connectors/io.github.lingxiao10/jiaoren', target: '_blank', rel: 'noopener' }, t('footer.glama')),
    h('a', { href: '/guide/' }, t('footer.guides')),
    h('a', { href: '/llms.txt' }, 'llms.txt'));
}
