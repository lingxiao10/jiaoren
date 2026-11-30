// 首屏前套用已保存的主题，避免闪烁（纯引导脚本，不含业务）
(function () {
  try {
    var t = localStorage.getItem('theme');
    if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* 隐私模式下读不到就用默认 */ }
})();
