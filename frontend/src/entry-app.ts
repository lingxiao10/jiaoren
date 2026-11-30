import './styles/base.css';
import './styles/app.css';
import { renderDashboard } from './ui/Dashboard';
import { Api } from './api/Api';
import { t, getLang } from './i18n/trans';
import type { PublicConfigView } from '../../shared/types';

import { captureRef } from './logic/Referral';

captureRef();
const root = document.getElementById('root')!;
let cfg: PublicConfigView | null = null;
const draw = () => { document.title = t('app.title'); document.documentElement.lang = getLang(); void renderDashboard(root, cfg); };
window.addEventListener('langchange', draw);
void Api.config().then((c) => { cfg = c; }).catch(() => undefined).finally(draw);
