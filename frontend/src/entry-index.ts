import './styles/base.css';
import './styles/landing.css';
import { renderLanding } from './ui/Landing';
import { t, getLang } from './i18n/trans';

import { captureRef } from './logic/Referral';

captureRef();
const root = document.getElementById('root')!;
const draw = () => { document.title = `${t('brand.name')} Jiaoren · ${t('brand.tagline')}`; document.documentElement.lang = getLang(); renderLanding(root); };
window.addEventListener('langchange', draw);
draw();
