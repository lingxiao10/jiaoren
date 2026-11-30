import './styles/base.css';
import './styles/landing.css';
import { renderLanding } from './ui/Landing';
import { Api } from './api/Api';
import { t, getLang } from './i18n/trans';
import type { PublicConfigView } from '../../shared/types';

import { captureRef } from './logic/Referral';

captureRef();
const root = document.getElementById('root')!;
let cfg: PublicConfigView | null = null;
const draw = () => { document.title = `${t('brand.name')} Jiaoren · ${t('brand.tagline')}`; document.documentElement.lang = getLang(); renderLanding(root, cfg); };
window.addEventListener('langchange', draw);
draw();
void Api.config().then((c) => { cfg = c; draw(); }).catch(() => undefined);
