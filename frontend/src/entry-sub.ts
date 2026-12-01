import './styles/base.css';
import './styles/reply.css';
import { renderSubscribe } from './ui/Subscribe';
import { t, getLang } from './i18n/trans';

// 扫码订阅页：上下文只来自地址 /s/<票据>
const root = document.getElementById('root')!;
const ticket = decodeURIComponent(location.pathname.split('/').pop() ?? '');
const link = document.createElement('link');
link.rel = 'manifest';
link.href = `/api/sub/${encodeURIComponent(ticket)}/manifest`;
document.head.append(link);
const draw = () => { document.title = t('sub.title'); document.documentElement.lang = getLang(); void renderSubscribe(root, ticket); };
window.addEventListener('langchange', draw);
draw();
