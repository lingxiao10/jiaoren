import { h, mount } from './Dom';
import { header } from './Header';
import { installBlock } from './Install';
import { t, TransKey } from '../i18n/trans';
import type { PublicConfigView } from '../../../shared/types';

// 官网：一屏说清楚是什么 → 三步怎么用 → 三个工具 → 接入 → 价格 → 常见问题
export function renderLanding(root: HTMLElement, cfg: PublicConfigView | null): void {
  const month = cfg?.items.find((i) => i.id === 'pro_month');
  const year = cfg?.items.find((i) => i.id === 'pro_year');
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
        h('div', { class: 'prices' },
          h('div', { class: 'price' }, h('h3', {}, t('price.free')), h('p', {}, t('price.free_desc', { n: cfg?.freeDailyLimit ?? 20 }))),
          h('div', { class: 'price pro' }, h('h3', {}, t('price.pro')), h('p', {}, t('price.pro_desc', { n: cfg?.proDailyLimit ?? 500 })),
            month ? h('p', { class: 'num' }, t('price.month', { cny: month.cny, usd: month.usd })) : null,
            year ? h('p', { class: 'num' }, t('price.year', { cny: year.cny, usd: year.usd })) : null),
        )),
      h('section', { class: 'card faq' }, h('h2', {}, t('faq.title')), ...faq),
    ),
    footer(),
  );
}

function demo(): HTMLElement {
  return h('div', { class: 'demo', 'aria-hidden': 'true' },
    h('div', { class: 'bubble ai' }, h('b', {}, 'Claude Code · ask'), h('span', {}, t('how.1'))),
    h('div', { class: 'bubble me' }, h('span', { class: 'chip on' }, '✓'), h('span', {}, t('how.3'))),
  );
}

export function footer(): HTMLElement {
  return h('footer', { class: 'foot' }, h('span', {}, t('footer.made')),
    h('a', { href: 'https://github.com/lingxiao10/jiaoren', target: '_blank', rel: 'noopener' }, t('footer.github')),
    h('a', { href: '/guide/' }, t('footer.guides')),
    h('a', { href: '/llms.txt' }, 'llms.txt'));
}
