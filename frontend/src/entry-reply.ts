import './styles/base.css';
import './styles/reply.css';
import { renderReply } from './ui/Reply';
import { t, getLang } from './i18n/trans';

// 回复页的上下文只来自地址：/r/<token>
const root = document.getElementById('root')!;
const token = decodeURIComponent(location.pathname.split('/').pop() ?? '');
const draw = () => { document.title = t('reply.title'); document.documentElement.lang = getLang(); void renderReply(root, token); };
window.addEventListener('langchange', draw);
draw();
